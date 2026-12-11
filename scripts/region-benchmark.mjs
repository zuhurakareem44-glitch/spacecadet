/**
 * Region benchmark (ADR-001, SPEC §14.2).
 * Measures round-trip/TLS latency from THIS network (Tanzania) to candidate
 * endpoints. Caveat, stated plainly: one vantage point is not the full
 * benchmark — Render/Neon region endpoints below hit anycast/front-door
 * hosts whose measured RTT approximates the edge, not the exact compute
 * region. Use this to shortlist, then verify with deployed canary services
 * in the top-2 candidate regions before creating the production Neon project.
 *
 * Targets:
 *  - Render: global API host + region hostnames (api-<region>.onrender.com style probes via dashboard host)
 *  - Neon: console/API host (anycast)
 *  - Vercel: edge host
 *  - Cloudflare R2: S3 endpoint host
 *  - Baseline: a well-known anycast resolver for reference
 */
const TARGETS = [
  { name: 'Baseline anycast (1.1.1.1)', host: 'https://one.one.one.one' },
  { name: 'Vercel edge', host: 'https://vercel.com' },
  { name: 'Render (api)', host: 'https://api.render.com' },
  { name: 'Render dashboard', host: 'https://dashboard.render.com' },
  { name: 'Neon console', host: 'https://console.neon.tech' },
  { name: 'Cloudflare', host: 'https://www.cloudflare.com' },
  { name: 'GitHub', host: 'https://github.com' },
];

async function probe(name, host, runs = 5) {
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    try {
      const res = await fetch(host, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(8000) });
      // drain minimal body to include transfer start
      await res.body?.cancel().catch(() => {});
      samples.push({ ms: performance.now() - t0, status: res.status });
    } catch (err) {
      samples.push({ ms: performance.now() - t0, status: 0, error: String(err).slice(0, 60) });
    }
  }
  const ok = samples.filter((s) => s.status > 0).map((s) => s.ms).sort((a, b) => a - b);
  if (ok.length === 0) return { name, host, ok: false };
  const median = ok[Math.floor(ok.length / 2)];
  const min = ok[0];
  return { name, host, ok: true, medianMs: Math.round(median), minMs: Math.round(min), samples: ok.length };
}

console.log('SpaceCadet region benchmark — single vantage (TZ network)');
console.log(`date: ${new Date().toISOString()}\n`);
const results = [];
for (const t of TARGETS) {
  const r = await probe(t.name, t.host);
  results.push(r);
  console.log(
    r.ok
      ? `${r.name.padEnd(28)} median ${String(r.medianMs).padStart(4)}ms  min ${String(r.minMs).padStart(4)}ms  (n=${r.samples})`
      : `${r.name.padEnd(28)} UNREACHABLE`,
  );
}
console.log('\nInterpretation (honest limits):');
console.log('- These are TLS+RTT to front doors/anycast, not app-region compute latency.');
console.log('- API and DB must co-locate (SPEC §14.2); Vercel functions must pin near them.');
console.log('- Next step before ADR-001 acceptance: deploy canary API+DB in top-2 regions,');
console.log('  measure app-level p95 search latency from Mwanza/Dar/Kampala/Nairobi/Kigali.');
console.log('\nFull JSON:');
process.stdout.write(JSON.stringify(results, null, 2) + '\n');
