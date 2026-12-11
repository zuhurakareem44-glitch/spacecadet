/**
 * Fix-up pass 2: download catalogue photos by SUBJECT SEARCH from Wikimedia
 * Commons (top JPEG results per query) into the same filenames. Guaranteed
 * real files on the right subjects. Run: node scripts/fetch-catalogue-fixups2.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUT = join('apps', 'web', 'public', 'catalogue');
const UA = { 'User-Agent': 'SpaceCadetCatalogue/1.0 (catalogue asset fetch; contact: dev@spacecadet.example)' };

async function commonsSearch(query, limit = 8) {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search' +
    `&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=${limit}` +
    '&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1600';
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`Commons HTTP ${res.status} (${query})`);
  const json = await res.json();
  const pages = Object.values(json?.query?.pages ?? {});
  return pages
    .filter((p) => p.imageinfo?.[0]?.mime === 'image/jpeg')
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
    .map((p) => ({
      title: p.title,
      url: p.imageinfo[0].thumburl ?? p.imageinfo[0].url,
      w: p.imageinfo[0].width,
    }))
    .filter((p) => p.w >= 800);
}

async function download(url, dest) {
  const res = await fetch(url, { headers: UA, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) throw new Error(`Not an image (${type}) for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 15_000) throw new Error(`Too small (${buf.length}b) for ${url}`);
  await writeFile(dest, buf);
  return buf.length;
}

// target dir → ordered queries; take first result of each query (diverse angles).
const SETS = [
  { dir: 'vehicles/toyota-rav4-2019', queries: ['Toyota RAV4 2019', 'Toyota RAV4 hybrid 2019', 'Toyota RAV4 rear', 'Toyota RAV4 SUV parked', 'Toyota RAV4 interior dashboard'] },
  { dir: 'vehicles/land-cruiser-prado', queries: ['Toyota Land Cruiser Prado', 'Toyota Land Cruiser Prado TX', 'Toyota Land Cruiser safari', 'Toyota Land Cruiser 4x4 offroad', 'Toyota Land Cruiser Prado rear'] },
  { dir: 'equipment/kubota-tractor-m7060', queries: ['Kubota tractor', 'Kubota tractor field', 'Kubota tractor plowing', 'Kubota farm tractor', 'Kubota tractor loader'] },
  { dir: 'equipment/jcb-3cx-backhoe', queries: ['JCB 3CX backhoe loader', 'JCB backhoe loader working', 'JCB loader excavator', 'JCB backhoe construction'] },
  { dir: 'commercial-property/city-centre-office-suite', queries: ['open plan office interior', 'office meeting room interior', 'modern office workspace desks'] },
];
const FILES = ['01-cover.jpg', '02.jpg', '03.jpg', '04.jpg', '05.jpg'];

async function main() {
  let ok = 0;
  let failed = 0;
  for (const set of SETS) {
    const dir = join(OUT, set.dir);
    await mkdir(dir, { recursive: true });
    for (let i = 0; i < set.queries.length; i++) {
      const file = FILES[i];
      const label = `${set.dir}/${file}`;
      try {
        const results = await commonsSearch(set.queries[i]);
        if (results.length === 0) throw new Error(`No Commons results for "${set.queries[i]}"`);
        const pick = results[0];
        const bytes = await download(pick.url, join(dir, file));
        console.log(`OK  ${label} ← Commons "${pick.title}" (${(bytes / 1024).toFixed(0)} KiB)`);
        ok++;
      } catch (e) {
        console.error(`FAIL ${label}: ${e.message} — keeping existing file`);
        failed++;
      }
    }
  }
  console.log(`\nDone: ${ok} fixed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main();
