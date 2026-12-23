// Mengunduh berkas huruf Public Sans (latin) ke public/fonts/. Alamat diambil dari @remotion/google-fonts.
// Jalankan: node scripts/unduh-huruf.mjs
import fs from 'node:fs';
import {getInfo} from '@remotion/google-fonts/PublicSans';

const url = getInfo().fonts.normal['400'].latin;
const r = await fetch(url);
if (!r.ok) throw new Error(`Gagal ${r.status}`);
const b = Buffer.from(await r.arrayBuffer());
if (b.subarray(0, 4).toString('latin1') !== 'wOF2') throw new Error('Bukan woff2');
fs.mkdirSync('public/fonts', {recursive: true});
fs.writeFileSync('public/fonts/PublicSans-latin.woff2', b);
console.log(`public/fonts/PublicSans-latin.woff2 ${b.length} B dari ${url}`);
