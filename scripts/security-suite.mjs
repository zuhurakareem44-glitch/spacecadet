/**
 * Live security test suite (Directive §9/§14, SPEC §15.1).
 * Runs against a booted API on :4000. Each check prints PASS/FAIL with the
 * observed status; exits non-zero if any FAIL. Checks:
 *  1. Security headers present
 *  2. Unauthenticated access to protected routes → 401
 *  3. Forged/expired-looking bearer tokens → 401
 *  4. IDOR: stranger cannot read another user's booking (404)
 *  5. Webhook forgery: bad signature → 403; missing signature → 403
 *  6. Injection-shaped inputs → 400/404, never 500 with SQL text
 *  7. Oversized body → rejected (413/400), server stays healthy
 *  8. Auth rate-limit: hammer login → eventually 503/429 (limiter engages)
 *  9. Error bodies: correlationId present, no stack/SQL leakage
 * 10. CORS preflight from disallowed origin is not granted
 */
const BASE = process.env.API_BASE_URL ?? 'http://localhost:4000/api/v1';
let failures = 0;
let passed = 0;

function check(name, ok, detail = '') {
  if (ok) {
    passed++;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures++;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function req(path, init = {}) {
  const res = await fetch(`${BASE}${path}`, init);
  const text = await res.text();
  let body = {};
  try { body = JSON.parse(text); } catch { /* non-json */ }
  return { status: res.status, headers: res.headers, body, text };
}

async function login(email) {
  const r = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'demo-password-123' }),
  });
  return r.body.accessToken ?? null;
}

const seed = await req('/demo/seed', { method: 'POST' });
check('demo seed (precondition)', seed.status === 201 || seed.status === 200, `status ${seed.status}`);

const customer = await login('zuhura@spacecadet.example');
const seller = await login('seller@spacecadet.example');
check('demo logins issued', Boolean(customer && seller));

// 1. Headers
const health = await req('/health');
check('X-Content-Type-Options: nosniff', health.headers.get('x-content-type-options') === 'nosniff');
check('X-Frame-Options DENY', (health.headers.get('x-frame-options') ?? '').includes('DENY'));
check('Referrer-Policy present', Boolean(health.headers.get('referrer-policy')));

// 2. Unauthenticated protected routes
for (const p of ['/auth/me', '/me/bookings', '/me/enquiries', '/ops/audit-logs', '/listings/mine/saved']) {
  const r = await req(p);
  check(`401 without token: ${p}`, r.status === 401, `got ${r.status}`);
}

// 3. Forged tokens
for (const fake of ['garbage', 'a.b.c', '', 'Bearer x.y.z']) {
  const r = await req('/auth/me', { headers: fake.startsWith('Bearer') ? { Authorization: fake } : { Authorization: `Bearer ${fake}` } });
  check(`forged token rejected (${JSON.stringify(fake.slice(0, 12))}…)`, r.status === 401, `got ${r.status}`);
}

// 4. IDOR on bookings
const listingsRes = await req('/listings?category=stays&limit=1');
const offerId = listingsRes.body.items?.[0]?.offers?.[0]?.id;
let bookingId = null;
if (offerId && customer) {
  const hold = await req(`/offers/${offerId}/booking-holds`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customer}`, 'Idempotency-Key': `sec-suite-${Date.now()}` },
    body: JSON.stringify({ startsAt: '2027-03-01T14:00:00.000Z', endsAt: '2027-03-03T11:00:00.000Z' }),
  });
  bookingId = hold.body.id ?? null;
}
check('hold created for IDOR test (precondition)', Boolean(bookingId), bookingId ? '' : 'no booking');
if (bookingId && seller) {
  const sneak = await req(`/bookings/${bookingId}`, { headers: { Authorization: `Bearer ${seller}` } });
  check('stranger booking read → 404', sneak.status === 404, `got ${sneak.status}`);
  const owner = await req(`/bookings/${bookingId}`, { headers: { Authorization: `Bearer ${customer}` } });
  check('owner booking read → 200', owner.status === 200, `got ${owner.status}`);
}

// 5. Webhook forgery
const forged = await req('/webhooks/sandbox', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-sandbox-signature': 'deadbeef'.repeat(8) },
  body: JSON.stringify({ id: 'evt_forged', type: 'payment.captured', paymentIntentId: 'whatever' }),
});
check('forged webhook signature → 403', forged.status === 403, `got ${forged.status}`);
const unsigned = await req('/webhooks/sandbox', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ id: 'evt_unsigned', type: 'payment.captured' }),
});
check('unsigned webhook → 403', unsigned.status === 403, `got ${unsigned.status}`);

// 6. Injection-shaped inputs
const injections = [
  `/listings?q=' OR '1'='1`,
  `/listings?category=stays'; DROP TABLE listings; --`,
  `/listings/%27%20OR%201%3D1--`,
];
for (const p of injections) {
  const r = await req(p);
  const leaked = /insert into|syntax error|pg_|column .* does not exist/i.test(r.text);
  check(`injection input handled safely: ${p.slice(0, 40)}…`, [200, 400, 404].includes(r.status) && !leaked, `got ${r.status}`);
}

// 7. Oversized body
const big = 'x'.repeat(2 * 1024 * 1024);
const bigRes = await fetch(`${BASE}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'a@b.c', password: big }),
}).catch((e) => ({ status: 0, text: async () => String(e) }));
check('oversized body rejected', [400, 413].includes(bigRes.status), `got ${bigRes.status}`);
const alive = await req('/health');
check('server healthy after oversized body', alive.status === 200);

// 8. Rate limit engagement (best effort: limiter is 10/min in dev)
let limited = false;
for (let i = 0; i < 14; i++) {
  const r = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ratelimit-probe@example.com', password: 'nope-nope-nope' }),
  });
  if (r.status === 503 || r.status === 429) { limited = true; break; }
}
check('auth rate limiter engages', limited, '503/429 observed within 14 attempts');

// 9. Error shape
const notFound = await req('/listings/this-id-does-not-exist-12345');
const errBody = JSON.stringify(notFound.body);
check('error has correlationId', Boolean(notFound.body?.correlationId || notFound.body?.error?.correlationId));
check('error leaks no internals', !/stack|at .*\(.*:\d+:\d+\)|insert into|select .* from/i.test(errBody), errBody.slice(0, 120));

// 10. CORS disallowed origin
const cors = await fetch(`${BASE}/health`, { headers: { Origin: 'https://evil.example' } });
const acao = cors.headers.get('access-control-allow-origin');
check('CORS does not grant arbitrary origin', acao !== '*' && acao !== 'https://evil.example', `ACAO=${acao}`);

console.log(`\nSecurity suite: ${passed} passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
