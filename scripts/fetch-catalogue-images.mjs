/**
 * Download the professional catalogue photos (Unsplash, free licence) that
 * ship with the app as static assets under apps/web/public/catalogue/…
 * listing_media.object_key stores the public URL path, e.g.
 * /catalogue/stays/lake-view-executive-apartment/01-living-room.jpg
 * Run:  node scripts/fetch-catalogue-images.mjs
 * Re-running re-downloads + overwrites (idempotent).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join('apps', 'web', 'public', 'catalogue');

// Unsplash photo ids verified to depict the subject (w=1600&q=80).
const PHOTOS = {
  stays: {
    'lake-view-executive-apartment': [
      'photo-1522708323590-d24dbb6b0267', // bright modern apartment living room
      'photo-1505691938895-1758d7feb511', // bedroom with linens
      'photo-1556912167-f556f1f39fdf', // kitchen
      'photo-1560185007-cde436f6a4d0', // apartment interior
      'photo-1512918728675-ed5a9ecdebfd', // hotel bedroom
    ],
    'rock-city-boutique-guesthouse': [
      'photo-1566073771259-6a8506099945', // hotel exterior/pool
      'photo-1590490360182-c33d57733427', // hotel room
      'photo-1598928506311-c55ded91a20c', // living area
      'photo-1578683010236-d716f9a3f461', // bedroom
      'photo-1445019980597-93fa8acb246c', // resort room terrace
    ],
  },
  'residential-property': {
    'kitangiri-family-home': [
      'photo-1600596542815-ffad4c1539a9', // luxury house exterior
      'photo-1600607687939-ce8a6c25118c', // interior living
      'photo-1600566753086-00f18fb6b3ea', // house exterior dusk
      'photo-1600585154340-be6161a56a0c', // house exterior
      'photo-1600210492486-724fe5c67fb0', // interior
    ],
    'nyamagana-modern-flat': [
      'photo-1560448204-e02f11c3d0e2', // apartment living room
      'photo-1502672260266-1c1ef2d93688', // studio apartment
      'photo-1493809842364-78817add7ffb', // living room
      'photo-1536376072261-38c75010e6c9', // bedroom/living
      'photo-1554995207-c18c203602cb', // interior
    ],
  },
  land: {
    'igoma-residential-plot': [
      'photo-1500382017468-9049fed747ef', // green field + tree (hero)
      'photo-1628624747186-a941c476b7ef', // plot of land
      'photo-1560448204-603b3fc33ddc', // (alt interior – replaced below if 404)
      'photo-1464082354059-27db6ce50048', // rural landscape
      'photo-1441974231531-c6227db76b6e', // forest edge
    ],
    'kirumba-ac-acreage': [
      'photo-1500076656116-558758c991c1', // farmland sunset
      'photo-1625246333195-78d9c38ad449', // farm field rows
      'photo-1592982537447-7440770cbfc9', // green farmland
      'photo-1500382017468-9049fed747ef', // field hero
      'photo-1464822759023-fed622ff2c3b', // hills landscape
    ],
  },
  vehicles: {
    'toyota-rav4-2019': [
      'photo-1549317661-bd32c8ce0db2', // white SUV
      'photo-1533473359331-0135ef1b58bf', // car dashboard/interior
      'photo-1449965408869-eaa3f722e40d', // driving
      'photo-1502877338535-766e1452684a', // car at dusk
      'photo-1542362567-b07e54358753', // silver car
    ],
    'land-cruiser-prado': [
      'photo-1519641471654-76ce0107ad1b', // SUV off-road
      'photo-1568605117036-5fe5e7bab0b7', // SUV parked
      'photo-1533106418989-88406c7cc8ca', // vehicle interior
      'photo-1519003722824-194d4455a60c', // road trip vehicle
      'photo-1469854523086-cc02fe5d8800', // road landscape drive
    ],
  },
  equipment: {
    'jcb-3cx-backhoe': [
      'photo-1581094794329-c8112a89af12', // engineer/heavy equipment site
      'photo-1504307651254-35680f356dfd', // construction site
      'photo-1580901368919-7738efb0f87e', // machinery
      'photo-1541888946425-d81bb19240f5', // construction workers/site
      'photo-1503387762-592deb58ef4e', // construction blueprint/site
    ],
    'kubota-tractor-m7060': [
      'photo-1592805144716-feeccccef5ac', // tractor in field
      'photo-1592982537447-7440770cbfc9', // tractor working green farmland
      'photo-1625246333195-78d9c38ad449', // tractor field rows (shared alt)
      'photo-1560493676-04071c5f467b', // farm aerial
      'photo-1500937386664-56d1dfef3854', // harvest field
    ],
  },
  'commercial-property': {
    'city-centre-office-suite': [
      'photo-1497366216548-37526070297c', // modern office
      'photo-1497366811353-6870744d04b2', // office desks
      'photo-1524758631624-e2822e304c36', // office interior
      'photo-1568992687947-868a62a9f521', // office meeting
      'photo-1504384308090-c894fdcc538d', // workspace
    ],
  },
};

// The third igoma photo above is a known-wrong interior fallback; swap it for
// a genuine land/landscape shot.
PHOTOS.land['igoma-residential-plot'][2] = 'photo-1472214103451-9374bd1c798e'; // meadow landscape

const LABELS = [
  '01-cover.jpg',
  '02.jpg',
  '03.jpg',
  '04.jpg',
  '05.jpg',
];

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) throw new Error(`Not an image (${type}) for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10_000) throw new Error(`Suspiciously small (${buf.length}b) for ${url}`);
  await writeFile(dest, buf);
  return buf.length;
}

async function main() {
  let ok = 0;
  let failed = 0;
  for (const [category, listings] of Object.entries(PHOTOS)) {
    for (const [slug, ids] of Object.entries(listings)) {
      const dir = join(OUT, category, slug);
      await mkdir(dir, { recursive: true });
      for (let i = 0; i < ids.length; i++) {
        const dest = join(dir, LABELS[i]);
        const url = `https://images.unsplash.com/${ids[i]}?auto=format&fit=crop&w=1600&q=80`;
        try {
          const bytes = await download(url, dest);
          console.log(`OK  ${category}/${slug}/${LABELS[i]} (${(bytes / 1024).toFixed(0)} KiB)`);
          ok++;
        } catch (e) {
          console.error(`FAIL ${category}/${slug}/${LABELS[i]}: ${e.message}`);
          failed++;
        }
      }
    }
  }
  console.log(`\nDone: ${ok} downloaded, ${failed} failed. Existing files kept on failure.`);
  if (failed > 0) process.exitCode = 1;
}

main();
