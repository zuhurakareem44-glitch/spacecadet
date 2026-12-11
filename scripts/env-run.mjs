/**
 * Run a command with .env.local loaded into the environment.
 * Usage: node scripts/env-run.mjs <command...>
 * Example: node scripts/env-run.mjs pnpm --filter @spacecadet/database db:migrate
 * (node scripts/env-run.mjs npx neonctl psql …) also works.
 */
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim();
  }
  break;
}

const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error('Usage: node scripts/env-run.mjs <command...>');
  process.exit(2);
}
// Windows: pnpm/npx are .cmd shims — spawn through cmd.exe.
const result =
  process.platform === 'win32'
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', [cmd, ...args].join(' ')], { stdio: 'inherit', env: process.env })
    : spawnSync(cmd, args, { stdio: 'inherit', env: process.env });
process.exit(result.status ?? 1);
