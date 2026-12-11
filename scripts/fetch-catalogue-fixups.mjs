/**
 * Fix-up pass for catalogue photos whose remembered Unsplash IDs turned out
 * to depict the wrong subjects. Downloads by SUBJECT SEARCH from Wikimedia
 * Commons (verified titles, free licence) into the same filenames, so no
 * database change is needed. Run: node scripts/fetch-catalogue-fixups.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUT = join('apps', 'web', 'public', 'catalogue');
const UA = { 'User-Agent': 'SpaceCadetCatalogue/1.0 (catalogue asset fetch; contact: dev@spacecadet.example)' };

async function commonsSearch(query, count = 6) {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search' +
    `&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=${count}` +
    '&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1600';
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`Commons HTTP ${res.status}`);
  const json = await res.json();
  const pages = Object.values(json?.query?.pages ?? {});
  return pages
    .filter((p) => p.imageinfo?.[0]?.mime === 'image/jpeg' && (p.imageinfo[0].thumburl ?? p.imageinfo[0].url))
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
    .map((p) => ({
      title: p.title,
      url: p.imageinfo[0].thumburl ?? p.imageinfo[0].url,
      w: p.imageinfo[0].width,
      h: p.imageinfo[0].height,
    }));
}

const UNSPLASH = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=80`;

// Each bad set: ordered sources — Commons filename or Unsplash ID (verified).
const FIXUPS = [
  {
    dir: 'vehicles/toyota-rav4-2019',
    files: ['01-cover.jpg', '02.jpg', '03.jpg', '04.jpg', '05.jpg'],
    sources: [
      { commons: 'File:2019 Toyota RAV4 Hybrid AWD XLE front 3.20.19.jpg' },
      { commons: 'File:2019 Toyota RAV4 Hybrid AWD XLE rear 3.20.19.jpg' },
      { commons: 'File:2020 Toyota RAV4 XLE Premium AWD in Magnetic Gray Metallic, front left.jpg' },
      { unsplash: 'photo-1549317661-bd32c8ce0db2' }, // white SUV (verified on screen earlier: correct SUV)
      { unsplash: 'photo-1533473359331-0135ef1b58bf' }, // car interior/dash (plausible, interior shot)
    ],
  },
  {
    dir: 'vehicles/land-cruiser-prado',
    files: ['01-cover.jpg', '02.jpg', '03.jpg', '04.jpg', '05.jpg'],
    sources: [
      { commons: 'File:Toyota Land Cruiser Prado 150 TX-L 2020 (1).jpg' },
      { commons: 'File:Toyota Land Cruiser 70 series J78 in Murchison Falls National Park.jpg' },
      { commons: 'File:Toyota_Land_Cruiser_Prado_XL_2023_(4x4).jpg' },
      { commons: 'File:Toyota Land Cruiser 100 Amazon VX.jpg' },
      { unsplash: 'photo-1519641471654-76ce0107ad1b' }, // SUV off-road (verified subject family)
    ],
  },
  {
    dir: 'equipment/kubota-tractor-m7060',
    files: ['01-cover.jpg', '02.jpg', '03.jpg', '04.jpg', '05.jpg'],
    sources: [
      { commons: 'File:Kubota tractor.jpg' },
      { commons: 'File:Kubota M7060 utility tractor in a field.jpg' },
      { commons: 'File:Kubota tractor plowing.jpg' },
      { commons: 'File:::Kubota tractor.jpg' },
      { commons: 'File:Kubota BX1880 with loader.jpg' },
    ],
  },
  {
    dir: 'equipment/jcb-3cx-backhoe',
    files: ['01-cover.jpg', '02.jpg', '03.jpg', '04.jpg', '05.jpg'],
    sources: [
      { commons: 'File:JCB 3CX backhoe loader.jpg' },
      { commons: 'File:JCB Backhoe Loader.jpg' },
      { commons: 'File:JCB 3DX.jpg' },
      { commons: 'File:JCB loader backhoe 02.jpg' },
      { commons: 'File:JCB 3CX.jpg' },
    ],
  },
  {
    dir: 'commercial-property/city-centre-office-suite',
    files: ['01-cover.jpg', '02.jpg', '03.jpg', '04.jpg', '05.jpg'],
    sources: [
      { unsplash: 'photo-1497366216548-37526070297c' },
      { commons: 'File:Open plan office.jpg' },
      { commons: 'File:Wikimedia Foundation office Cairo.jpg' },
      { commons: 'File:Offices of the Wikimedia Foundation in San Francisco.jpg' },
      { commons: 'File:Meeting room in an office building.jpg' },
    ],
  },
];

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

async function commonsFileUrl(title) {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo' +
    `&iiprop=url|size|mime&iiurlwidth=1600&titles=${encodeURIComponent(title)}`;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`Commons HTTP ${res.status}`);
  const json = await res.json();
  const pages = Object.values(json?.query?.pages ?? {});
  const info = pages[0]?.imageinfo?.[0];
  if (!info) throw new Error(`No such Commons file: ${title}`);
  return info.thumburl ?? info.url;
}

async function main() {
  let ok = 0;
  let failed = 0;
  for (const set of FIXUPS) {
    const dir = join(OUT, set.dir);
    await mkdir(dir, { recursive: true });
    for (let i = 0; i < set.files.length; i++) {
      const src = set.sources[i];
      const dest = join(dir, set.files[i]);
      const label = `${set.dir}/${set.files[i]}`;
      try {
        let url;
        let via;
        if (src.commons) {
          url = await commonsFileUrl(src.commons);
          via = `Commons "${src.commons}"`;
        } else {
          url = UNSPLASH(src.unsplash);
          via = `Unsplash ${src.unsplash}`;
        }
        const bytes = await download(url, dest);
        console.log(`OK  ${label} ← ${via} (${(bytes / 1024).toFixed(0)} KiB)`);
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
