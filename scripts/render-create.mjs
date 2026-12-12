/**
 * Create the SpaceCadet Render services (API web service + worker) wired to
 * Neon, using env values from .env.local. Idempotent-ish: prints the created
 * service JSON; if a service with the name already exists, creation errors
 * and we fall back to listing services.
 * Usage: node scripts/render-create.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const env = {};
for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  break;
}
const need = ['DATABASE_URL', 'DIRECT_URL', 'AUTH_DEV_SECRET'];
for (const k of need) if (!env[k]) { console.error(`Missing ${k} in .env.local`); process.exit(2); }

// NOTE: Render can only fetch this repo if (a) it's public, or (b) Render's
// GitHub App is installed on it. Private + unconnected = "invalid or
// unfetchable" 400 from the API (hit 2026-12-12).
const REPO = 'https://github.com/zuhurakareem44-glitch/spacecadet';
const REGION = 'frankfurt';

function run(args) {
  const r = spawnSync('render.exe', args, { encoding: 'utf8', env: process.env });
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

const apiEnv = [
  'NODE_ENV=production',
  'PORT=10000',
  `DATABASE_URL=${env.DATABASE_URL}`,
  `DIRECT_URL=${env.DIRECT_URL}`,
  'DB_SSL=true',
  'AUTH_DEV_ADAPTER_ENABLED=true',
  'ALLOW_DEV_ADAPTER_IN_PRODUCTION=true',
  `AUTH_DEV_SECRET=${env.AUTH_DEV_SECRET}`,
  // Production alias is spacecadet-sigma.vercel.app (Vercel renames it);
  // main.ts also allows any https://*.vercel.app origin, so this list is
  // belt-and-braces for non-Vercel hosts + localhost.
  'CORS_ORIGINS=https://spacecadet-sigma.vercel.app,https://spacecadet-reg-a939.vercel.app,https://spacecadet.vercel.app,http://localhost:3000',
  'PAYMENT_PROVIDER=sandbox',
];

const apiArgs = [
  'services', 'create',
  '--name', 'spacecadet-api',
  '--type', 'web_service',
  '--repo', REPO,
  '--branch', 'main',
  '--runtime', 'node',
  '--region', REGION,
  '--plan', 'starter',
  '--root-directory', '.',
  // NOTE: no `corepack enable` — Render's build image has a read-only
  // /usr/bin (EROFS unlink '/usr/bin/pnpm') and pnpm is preinstalled.
  '--build-command', 'pnpm install --frozen-lockfile && pnpm --filter @spacecadet/domain build && pnpm --filter @spacecadet/database build && pnpm --filter @spacecadet/api build',
  '--start-command', 'node apps/api/dist/main.js',
  '--health-check-path', '/api/v1/health',
  '--confirm',
  '-o', 'json',
];
for (const e of apiEnv) apiArgs.push('--env-var', e);

console.log('Creating spacecadet-api …');
let res = run(apiArgs);
if (res.status !== 0) {
  console.error('API create (starter) failed, retrying with free plan:\n', res.stderr, res.stdout);
  const idx = apiArgs.indexOf('starter');
  apiArgs[idx] = 'free';
  res = run(apiArgs);
}
console.log(res.stdout);
if (res.stderr) console.error(res.stderr);
if (res.status !== 0) { console.error('API creation failed.'); process.exit(1); }

const workerEnv = [
  'NODE_ENV=production',
  `DATABASE_URL=${env.DATABASE_URL}`,
  'DB_SSL=true',
];
const workerArgs = [
  'services', 'create',
  '--name', 'spacecadet-worker',
  '--type', 'worker',
  '--repo', REPO,
  '--branch', 'main',
  '--runtime', 'node',
  '--region', REGION,
  '--plan', 'starter',
  '--root-directory', '.',
  '--build-command', 'pnpm install --frozen-lockfile && pnpm --filter @spacecadet/domain build && pnpm --filter @spacecadet/database build && pnpm --filter @spacecadet/worker build',
  '--start-command', 'node apps/worker/dist/main.js',
  '--confirm',
  '-o', 'json',
];
for (const e of workerEnv) workerArgs.push('--env-var', e);

console.log('\nCreating spacecadet-worker …');
let wres = run(workerArgs);
if (wres.status !== 0) {
  console.error('Worker create (starter) failed, retrying with free plan:\n', wres.stderr, wres.stdout);
  const idx = workerArgs.indexOf('starter');
  workerArgs[idx] = 'free';
  wres = run(workerArgs);
}
console.log(wres.stdout);
if (wres.stderr) console.error(wres.stderr);
console.log(wres.status === 0 ? '\nWorker created.' : '\nWorker creation failed (API is the critical path; worker can be added later).');
