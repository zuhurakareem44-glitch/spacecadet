/**
 * Load + concurrency test (SPEC §13.1/§15.2 case 1 under pressure).
 * Against the live API on :4000 with embedded Postgres:
 *  A) Search: 300 requests, concurrency 20 → latency percentiles.
 *  B) Booking contention: 20 parallel hold attempts on the SAME dates for
 *     one offer → exactly one 201, rest 409 (no double-booking under load).
 *  C) Booking spread: 20 parallel holds on distinct dates → all succeed.
 * Exits non-zero if the overlap invariant breaks.
 */
const BASE = process.env.API_BASE_URL ?? 'http://localhost:4000/api/v1';

function percentiles(samples) {
  const s = [...samples].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] ?? 0;
  return { p50: at(50), p95: at(95), p99: at(99), max: s[s.length - 1] ?? 0, mean: Math.round(s.reduce((a, b) => a + b, 0) / Math.max(1, s.length)) };
}

async function timed(fn) {
  const t0 = performance.now();
  const res = await fn();
  return { ms: performance.now() - t0, status: res.status };
}

async function runConcurrent(tasks, concurrency) {
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < tasks.length) {
      const task = tasks[idx++];
      results.push(await task());
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

async function login(email) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'demo-password-123' }),
    });
    const body = await res.json().catch(() => ({}));
    if (body.accessToken) return body.accessToken;
    // dev rate limiter (10/min) may be hot from the security suite — wait it out
    await new Promise((r) => setTimeout(r, 8000));
  }
  throw new Error('login failed after retries (rate limiter?)');
}

const seed = await fetch(`${BASE}/demo/seed`, { method: 'POST' });
console.log(`seed: ${seed.status}`);
const token = await login('zuhura@spacecadet.example');
const listingsRes = await (await fetch(`${BASE}/listings?category=stays&limit=1`)).json();
const offerId = listingsRes.items[0].offers[0].id;
console.log(`offer under test: ${offerId}`);

// A) Search load
const searchTasks = Array.from({ length: 300 }, () => () =>
  timed(() => fetch(`${BASE}/listings?category=stays&sort=newest&limit=24`)),
);
const tA0 = performance.now();
const searchResults = await runConcurrent(searchTasks, 20);
const wallA = performance.now() - tA0;
const searchMs = searchResults.map((r) => r.ms);
const okSearch = searchResults.filter((r) => r.status === 200).length;
console.log(`A) search: ${okSearch}/300 ok in ${Math.round(wallA)}ms (${(300 / (wallA / 1000)).toFixed(1)} req/s)`);
console.log(`   latency ms:`, percentiles(searchMs));

// B) Contention: same dates, 20 parallel — fresh window per run so prior
// diagnostic holds (and previous load runs) don't pre-own the dates.
const runMark = Date.now() % 100000;
const contentionStart = new Date(Date.UTC(2028, 0, 1 + (runMark % 20), 14));
const contentionEnd = new Date(contentionStart.getTime() + 2 * 24 * 60 * 60 * 1000 - 3 * 60 * 60 * 1000);
const contentTasks = Array.from({ length: 20 }, (_, i) => () =>
  timed(() =>
    fetch(`${BASE}/offers/${offerId}/booking-holds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': `load-contention-${Date.now()}-${i}`,
      },
      body: JSON.stringify({ startsAt: contentionStart.toISOString(), endsAt: contentionEnd.toISOString() }),
    }),
  ),
);
const contentResults = await runConcurrent(contentTasks, 20);
const wins = contentResults.filter((r) => r.status === 201).length;
const conflicts = contentResults.filter((r) => r.status === 409).length;
const sampleStatuses = [...new Set(contentResults.map((r) => r.status))].join(',');
console.log(`B) contention: ${wins} created, ${conflicts} conflicts, others=${20 - wins - conflicts} (statuses: ${sampleStatuses})`);
console.log(`   latency ms:`, percentiles(contentResults.map((r) => r.ms)));

// C) Spread: distinct weeks (offset by runMark so re-runs don't self-collide)
const spreadTasks = Array.from({ length: 20 }, (_, i) => () => {
  const start = new Date(Date.UTC(2029, 0, 1 + (runMark % 10) + i * 7, 14));
  const end = new Date(start.getTime() + 2 * 24 * 60 * 60 * 1000 - 3 * 60 * 60 * 1000);
  return timed(() =>
    fetch(`${BASE}/offers/${offerId}/booking-holds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': `load-spread-${Date.now()}-${i}`,
      },
      body: JSON.stringify({ startsAt: start.toISOString(), endsAt: end.toISOString() }),
    }),
  );
});
const spreadResults = await runConcurrent(spreadTasks, 10);
const spreadOk = spreadResults.filter((r) => r.status === 201).length;
console.log(`C) spread: ${spreadOk}/20 created`);
console.log(`   latency ms:`, percentiles(spreadResults.map((r) => r.ms)));

let failures = 0;
if (okSearch !== 300) { console.log('FAIL: search errors under load'); failures++; }
if (wins !== 1) { console.log(`FAIL: expected exactly 1 winning hold, got ${wins}`); failures++; }
if (conflicts !== 19) { console.log(`FAIL: expected 19 conflicts, got ${conflicts}`); failures++; }
if (spreadOk !== 20) { console.log(`FAIL: expected 20 spread holds created, got ${spreadOk}`); failures++; }
console.log(failures === 0 ? '\nLOAD TEST: PASS (overlap invariant held under concurrency)' : `\nLOAD TEST: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
