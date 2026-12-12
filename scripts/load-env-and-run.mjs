/**
 * Load .env.local into this process, then spawn a command inheriting it.
 * Needed on Windows where scripts/env-run.mjs passes through cmd.exe and
 * quoting of `pnpm run db:migrate` breaks (env silently lost).
 * Usage: node scripts/load-env-and-run.mjs <cmd...>  (run from repo root;
 *        relative script paths in <cmd> are resolved from repo root)
 */
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
for (const file of [join(root, '.env.local'), join(root, '.env')]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (m) process.env[m[1]] = m[2].trim().replace(/^"(.*)"$/, '$1');
  }
  break;
}

let cwd = join(root, 'packages', 'database');
if (process.argv[2] === '--cwd') {
  cwd = resolve(root, process.argv[3]);
  process.argv.splice(2, 2);
}
const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error('Usage: node scripts/load-env-and-run.mjs [--cwd <dir>] <command...>');
  process.exit(2);
}
// Windows: pnpm/node are .cmd shims or absolute — spawn via cmd.exe with
// the loaded env inherited (spawnSync env option passes through).
const isWin = process.platform === 'win32';
const result = isWin
  ? spawnSync('cmd.exe', ['/d', '/s', '/c', [cmd, ...args].join(' ')], { stdio: 'inherit', env: process.env, cwd })
  : spawnSync(cmd, args, { stdio: 'inherit', env: process.env, cwd });
process.exit(result.status ?? 1);
