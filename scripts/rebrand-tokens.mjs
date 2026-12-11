#!/usr/bin/env node
/**
 * One-time SpaceCadet token rebrand: orange/red -> lime/emerald/forest.
 * Rewrites hex values, Tailwind token class names and mobile theme keys
 * across apps/web and apps/mobile (design tokens are then refined by hand
 * in globals.css / theme.ts). Semantic danger/warning hues are functional
 * error/warning colours, not brand accents, and are left intact.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');

const HEX_MAP = {
  'FFF4EC': 'F5FBE3', // orange-50  -> lime-50
  'FFE5D3': 'EAF8C3', // orange-100 -> lime-100
  'FFAB72': '77CF5B', // orange-300 -> bright green
  'F97316': '77CF5B', // orange-500 -> bright green
  'E85D20': '159B63', // orange-600 -> emerald
  'FFF0EF': 'EDF7EE', // red-50     -> soft green tint
  'FFDAD6': 'E4F3E6', // red-100    -> soft green tint
  'F36B62': '77CF5B', // red-400    -> bright green
  'E44745': '159B63', // red-500    -> emerald
  'B9362A': '075C3B', // red-700    -> forest
  'C94326': '075C3B', // primary    -> forest
  'AD351F': '05402A', // primary hover -> deep forest
  'FCFBFA': 'F8FAF7', // neutral-25 -> soft bg
  'F8F7F5': 'F8FAF7', // neutral-50 -> soft bg
  'F1EFEC': 'EEF2EE', // neutral-100
  'E7E4E0': 'E5E9E5', // neutral-200 (borders)
  'D6D1CB': 'D3DBD3', // neutral-300
  '827C76': '626B64', // neutral-500 (secondary text)
  '68625D': '4A534C', // neutral-600
  '48433F': '2F3831', // neutral-700
  '302C29': '1D2420', // neutral-800
  '211E1C': '111512', // neutral-900 (primary text)
  '16845B': '12805C', // success
  'EAF6F0': 'EAF6EE', // success-soft
  '356C9A': '14665A', // info -> deep teal-green
  'EDF5FB': 'EAF4F0', // info-soft
  '8A3418': '075C3B', // badge-offer text on lime tint
  '245F9E': '159B63', // focus blue -> emerald
};

const CLASS_MAP = [
  ['sc-brand-orange-50', 'sc-brand-lime-50'],
  ['sc-brand-orange-100', 'sc-brand-lime-100'],
  ['sc-brand-orange-300', 'sc-brand-lime-300'],
  ['sc-brand-orange-500', 'sc-brand-bright'],
  ['sc-brand-orange-600', 'sc-brand-emerald'],
  ['sc-brand-red-50', 'sc-brand-lime-50'],
  ['sc-brand-red-100', 'sc-brand-lime-100'],
  ['sc-brand-red-400', 'sc-brand-bright'],
  ['sc-brand-red-500', 'sc-brand-emerald'],
  ['sc-brand-red-700', 'sc-brand-forest'],
  ['brand.orange50', 'brand.lime50'],
  ['brand.orange100', 'brand.lime100'],
  ['brand.orange300', 'brand.lime300'],
  ['brand.orange500', 'brand.bright'],
  ['brand.orange600', 'brand.emerald'],
  ['brand.red400', 'brand.bright'],
  ['brand.red500', 'brand.emerald'],
  ['brand.red700', 'brand.forest'],
];

// Mobile theme.ts definition keys only.
const THEME_KEY_MAP = [
  ['orange50:', 'lime50:'],
  ['orange100:', 'lime100:'],
  ['orange300:', 'lime300:'],
  ['orange500:', 'bright:'],
  ['orange600:', 'emerald:'],
  ['red50:', 'lime50soft:'],
  ['red100:', 'lime100soft:'],
  ['red400:', 'bright:'],
  ['red500:', 'emerald:'],
  ['red700:', 'forest:'],
];

const SKIP_DIRS = new Set(['node_modules', '.next', 'cache', '.expo', 'dist']);
const SKIP_FILES = new Set(['tsconfig.tsbuildinfo', 'next-env.d.ts']);
const EXTS = new Set(['.ts', '.tsx', '.css', '.svg', '.json', '.webmanifest', '.mjs']);

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (SKIP_DIRS.has(entry)) continue;
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

function rebrand(text, path) {
  for (const [oldHex, newHex] of Object.entries(HEX_MAP)) {
    text = text.split('#' + oldHex).join('#' + newHex);
    text = text.split('#' + oldHex.toLowerCase()).join('#' + newHex.toLowerCase());
  }
  text = text.split('rgba(33, 30, 28').join('rgba(17, 21, 18');
  text = text.split('rgba(33,30,28').join('rgba(17,21,18');
  text = text.split('rgba(36, 95, 158').join('rgba(21, 155, 99');
  text = text.split('rgba(36,95,158').join('rgba(21,155,99');
  for (const [oldC, newC] of CLASS_MAP) text = text.split(oldC).join(newC);
  if (path.endsWith(join('mobile', 'lib', 'theme.ts'))) {
    for (const [oldK, newK] of THEME_KEY_MAP) text = text.split(oldK).join(newK);
  }
  return text;
}

let changed = 0;
for (const base of [join(ROOT, 'apps', 'web'), join(ROOT, 'apps', 'mobile')]) {
  for (const path of walk(base)) {
    const name = path.split(/[\\/]/).pop();
    if (SKIP_FILES.has(name) || !EXTS.has(extname(path))) continue;
    const original = readFileSync(path, 'utf8');
    const updated = rebrand(original, path);
    if (updated !== original) {
      writeFileSync(path, updated, 'utf8');
      changed += 1;
      console.log(`rebranded ${relative(ROOT, path)}`);
    }
  }
}
console.log(`done: ${changed} files`);
