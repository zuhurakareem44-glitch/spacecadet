#!/usr/bin/env node
/**
 * Visual sweep: focus-outline token, sharp avatars, checkbox accent,
 * squared icon wells, search radius, step pills. Behaviour-identical
 * class-name substitutions across the web app only.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const WEB = join(ROOT, 'apps', 'web');

const PAIRS = [
  ['outline-sc-info', 'outline-sc-brand-emerald'],
  ['text-sc-brand-primary-hover', 'text-sc-brand-forest'],
  ['hover:text-sc-brand-primary-hover', 'hover:text-sc-brand-forest'],
  ['bg-sc-brand-lime-50 text-sc-brand-primary', 'border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest'],
  ['accent-sc-brand-primary', 'accent-sc-brand-emerald'],
  ['rounded-sc-lg border border-sc-danger/30', 'border border-sc-danger/30'],
  ['rounded-sc-md bg-sc-danger-soft', 'bg-sc-danger-soft'],
  ['rounded-sc-md bg-sc-success-soft', 'bg-sc-success-soft'],
  ['rounded-sc-md bg-sc-warning-soft', 'bg-sc-warning-soft'],
  ['rounded-sc-md bg-sc-info-soft', 'bg-sc-info-soft'],
  ['rounded-sc-lg bg-sc-brand-lime-50', 'bg-sc-brand-lime-50'],
  ['rounded-sc-lg border', 'border'],
  // Icon wells: circular -> squared (sc-badge spans keep their 2px radius)
  ['flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sc-success-soft text-sc-success', 'flex h-11 w-11 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-success-soft text-sc-success'],
  ['flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sc-brand-lime-50 text-sc-brand-primary', 'flex h-10 w-10 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest'],
  ['flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sc-success-soft text-sc-success', 'flex h-10 w-10 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-success-soft text-sc-success'],
  ['flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sc-info-soft text-sc-info', 'flex h-10 w-10 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-info-soft text-sc-info'],
  ['flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sc-brand-lime-50 text-sc-brand-primary', 'flex h-12 w-12 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest'],
  ['flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sc-success-soft text-sc-success', 'flex h-8 w-8 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-success-soft text-sc-success'],
  ['flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sc-brand-lime-50 text-sc-brand-primary', 'flex h-8 w-8 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest'],
  ['flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sc-info-soft text-sc-info', 'flex h-9 w-9 shrink-0 items-center justify-center border border-sc-neutral-200 bg-sc-info-soft text-sc-info'],
  ['flex h-8 w-8 items-center justify-center rounded-full bg-sc-info-soft text-sc-info', 'flex h-8 w-8 items-center justify-center border border-sc-neutral-200 bg-sc-info-soft text-sc-info'],
  ['flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${', 'flex h-10 w-10 shrink-0 items-center justify-center border border-sc-neutral-200 ${'],
];

const SKIP_DIRS = new Set(['node_modules', '.next', 'cache', 'dist']);
const EXTS = new Set(['.ts', '.tsx', '.css']);

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (SKIP_DIRS.has(entry)) continue;
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

let changed = 0;
for (const path of walk(WEB)) {
  if (!EXTS.has(extname(path))) continue;
  const name = path.split(/[\\/]/).pop();
  if (name === 'globals.css') continue;
  const original = readFileSync(path, 'utf8');
  let updated = original;
  for (const [oldS, newS] of PAIRS) updated = updated.split(oldS).join(newS);
  if (updated !== original) {
    writeFileSync(path, updated, 'utf8');
    changed += 1;
    console.log(`restyled ${relative(ROOT, path)}`);
  }
}
console.log(`done: ${changed} files`);
