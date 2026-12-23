#!/usr/bin/env node
// Unduh ulang petak peta luring untuk video SIPAKAT.
//
// Tanpa dependensi (Node 18 ke atas, memakai fetch bawaan).
//
//   node scripts/unduh-data.mjs                 semua sumber, hanya petak yang belum ada
//   node scripts/unduh-data.mjs --hanya=terrarium
//   node scripts/unduh-data.mjs --hanya=omt
//   node scripts/unduh-data.mjs --paksa         unduh ulang walau berkas sudah ada
//   node scripts/unduh-data.mjs --kering        hanya hitung rentang petak, tanpa jaringan
//
// Sumber:
//   1. Elevasi Terrarium (PNG 256 px) dari bucket publik elevation-tiles-prod.
//   2. Petak vektor skema OpenMapTiles dari OpenFreeMap (data OpenStreetMap, ODbL).
//      Kredit wajib di video: "© OpenStreetMap contributors, OpenMapTiles, OpenFreeMap".
//
// Keluaran: public/tiles/terrarium/{z}/{x}/{y}.png dan public/tiles/omt/{z}/{x}/{y}.pbf,
// masing-masing dengan metadata.json di akar foldernya.
//
// Catatan gzip: berkas .pbf selalu disimpan TANPA kompresi gzip. Server berkas statis
// tidak mengirim header Content-Encoding, dan MapLibre tidak membuka gzip sendiri.
// OpenFreeMap mengirim petak dengan header Content-Encoding: gzip (diperiksa 2026-12-19);
// fetch bawaan Node membukanya otomatis. Bila sumber mengirim badan ber-gzip mentah
// tanpa header itu, skrip ini membukanya sebelum menyimpan.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';

const AKAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR_PETAK = path.join(AKAR, 'public', 'tiles');

// Kotak batas [barat, selatan, timur, utara] dalam derajat.
const BBOX = [113.9, -4.4, 116.2, -2.3];
// Zoom 7 sampai 9 dipakai di bidikan lebar; cakupannya diperlebar agar tepi layar tidak kosong.
const BBOX_LUAS = [112.9, -5.2, 117.9, -1.3];
const ZOOM_LUAS_MAKS = 9;
const ZOOM_MIN = 7;
const ZOOM_MAKS = 11;
const PARALEL = 4;
const PERCOBAAN = 3;
const JEDA_MS = 60;
// Bila elevasi sampai zoom tertinggi melewati batas ini, zoom tertinggi dibuang.
const BATAS_TERRARIUM_BYTE = 60 * 1024 * 1024;

const TERRARIUM_TEMPLAT = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const OMT_TILEJSON = 'https://tiles.openfreemap.org/planet';
const OMT_HOST = 'tiles.openfreemap.org';
const KREDIT_OMT = '© OpenStreetMap contributors, OpenMapTiles, OpenFreeMap';
const AGEN = 'unduh-petak-peta/1.0 (skrip unduh sekali jalan, 4 koneksi)';

const MAGIC_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const argumen = new Map(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v === undefined ? true : v];
  }),
);
const HANYA = argumen.get('hanya') || 'semua';
const PAKSA = argumen.has('paksa');
const KERING = argumen.has('kering');

const tidur = (ms) => new Promise((selesai) => setTimeout(selesai, ms));

function lonKeX(lon, z) {
  return Math.floor(((lon + 180) / 360) * 2 ** z);
}

function latKeY(lat, z) {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * 2 ** z);
}

/** Rentang petak XYZ yang menutup BBOX pada satu zoom. */
export function rentangPetak(z, bbox = z <= ZOOM_LUAS_MAKS ? BBOX_LUAS : BBOX) {
  const [barat, selatan, timur, utara] = bbox;
  const maks = 2 ** z - 1;
  const jepit = (n) => Math.min(maks, Math.max(0, n));
  const xMin = jepit(lonKeX(barat, z));
  const xMaks = jepit(lonKeX(timur, z));
  const yMin = jepit(latKeY(utara, z));
  const yMaks = jepit(latKeY(selatan, z));
  return {z, xMin, xMaks, yMin, yMaks, jumlah: (xMaks - xMin + 1) * (yMaks - yMin + 1)};
}

function daftarPetak(z) {
  const r = rentangPetak(z);
  const daftar = [];
  for (let x = r.xMin; x <= r.xMaks; x++) {
    for (let y = r.yMin; y <= r.yMaks; y++) daftar.push({z, x, y});
  }
  return daftar;
}

function isiTemplat(templat, {z, x, y}) {
  return templat.replace('{z}', z).replace('{x}', x).replace('{y}', y);
}

class HostMenolak extends Error {}

/**
 * Ambil satu URL sebagai Buffer. Mengembalikan null bila sumber menjawab 204 atau 404
 * (petak memang tidak ada). 403 dan 407 dianggap penolakan host: tidak dicoba ulang.
 */
async function ambil(url) {
  let galat;
  for (let ke = 1; ke <= PERCOBAAN; ke++) {
    try {
      const jawab = await fetch(url, {headers: {'user-agent': AGEN}});
      if (jawab.status === 204 || jawab.status === 404) return null;
      if (jawab.status === 403 || jawab.status === 407) {
        throw new HostMenolak(`HTTP ${jawab.status} untuk ${url}`);
      }
      if (!jawab.ok) throw new Error(`HTTP ${jawab.status} untuk ${url}`);
      return Buffer.from(await jawab.arrayBuffer());
    } catch (e) {
      if (e instanceof HostMenolak) throw e;
      galat = e;
      await tidur(800 * ke * ke);
    }
  }
  throw galat;
}

/** Jalankan tugas dengan paling banyak PARALEL permintaan sekaligus. */
async function antre(daftar, kerja) {
  let indeks = 0;
  let batal = null;
  const pekerja = Array.from({length: PARALEL}, async () => {
    while (indeks < daftar.length && !batal) {
      const butir = daftar[indeks++];
      try {
        await kerja(butir);
      } catch (e) {
        if (e instanceof HostMenolak) batal = e;
        else throw e;
      }
      await tidur(JEDA_MS);
    }
  });
  await Promise.all(pekerja);
  if (batal) throw batal;
}

function tulisAtomik(berkas, isi) {
  fs.mkdirSync(path.dirname(berkas), {recursive: true});
  const sementara = `${berkas}.unduh`;
  fs.writeFileSync(sementara, isi);
  fs.renameSync(sementara, berkas);
}

function pngSah(buf) {
  return buf.length > 60 && buf.subarray(0, 8).equals(MAGIC_PNG);
}

/** Petak vektor polos selalu diawali tag 0x1a (field 3, layers). */
function pbfSah(buf) {
  return buf.length > 0 && buf[0] === 0x1a;
}

function berGzip(buf) {
  return buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b;
}

function ringkas(perZoom) {
  let jumlah = 0;
  let byte = 0;
  for (const z of Object.keys(perZoom)) {
    jumlah += perZoom[z].jumlah;
    byte += perZoom[z].byte;
  }
  return {jumlah, byte};
}

async function unduhKelompok({nama, dir, ekstensi, zoomList, urlUntuk, sahkan, olah}) {
  const perZoom = {};
  const kosong = [];
  let gzipAsal = 0;
  for (const z of zoomList) {
    const r = rentangPetak(z);
    perZoom[z] = {x: [r.xMin, r.xMaks], y: [r.yMin, r.yMaks], jumlah: 0, byte: 0};
    let baru = 0;
    await antre(daftarPetak(z), async (p) => {
      const berkas = path.join(dir, String(p.z), String(p.x), `${p.y}.${ekstensi}`);
      if (!PAKSA && fs.existsSync(berkas)) {
        const ada = fs.readFileSync(berkas);
        if (sahkan(ada)) {
          perZoom[z].jumlah++;
          perZoom[z].byte += ada.length;
          return;
        }
      }
      let buf = await ambil(urlUntuk(p));
      if (buf === null || buf.length === 0) {
        kosong.push(`${p.z}/${p.x}/${p.y}`);
        return;
      }
      if (olah) {
        const hasil = olah(buf);
        if (hasil.gzip) gzipAsal++;
        buf = hasil.buf;
      }
      if (!sahkan(buf)) throw new Error(`${nama}: isi tidak sah untuk petak ${p.z}/${p.x}/${p.y}`);
      tulisAtomik(berkas, buf);
      perZoom[z].jumlah++;
      perZoom[z].byte += buf.length;
      baru++;
    });
    const mb = (perZoom[z].byte / 1048576).toFixed(2);
    console.log(`${nama} z${z}: ${perZoom[z].jumlah} dari ${r.jumlah} petak, ${mb} MB (${baru} baru diunduh)`);
  }
  return {perZoom, kosong, gzipAsal};
}

async function unduhTerrarium() {
  const dir = path.join(DIR_PETAK, 'terrarium');
  const zoomList = [];
  for (let z = ZOOM_MIN; z <= ZOOM_MAKS; z++) zoomList.push(z);
  const {perZoom, kosong} = await unduhKelompok({
    nama: 'terrarium',
    dir,
    ekstensi: 'png',
    zoomList,
    urlUntuk: (p) => isiTemplat(TERRARIUM_TEMPLAT, p),
    sahkan: pngSah,
  });
  let zoomMaks = ZOOM_MAKS;
  let catatan = '';
  if (ringkas(perZoom).byte > BATAS_TERRARIUM_BYTE) {
    fs.rmSync(path.join(dir, String(ZOOM_MAKS)), {recursive: true, force: true});
    delete perZoom[ZOOM_MAKS];
    zoomMaks = ZOOM_MAKS - 1;
    catatan = `Zoom ${ZOOM_MAKS} dibuang karena total melewati ${BATAS_TERRARIUM_BYTE / 1048576} MB.`;
    console.log(`terrarium: ${catatan}`);
  }
  const total = ringkas(perZoom);
  const meta = {
    sumber: 'Terrain Tiles (Mapzen, Registry of Open Data on AWS), bucket elevation-tiles-prod',
    templat_asal: TERRARIUM_TEMPLAT,
    templat_lokal: 'tiles/terrarium/{z}/{x}/{y}.png',
    encoding: 'terrarium',
    rumus_meter: '(R * 256 + G + B / 256) - 32768',
    ukuran_petak: 256,
    skema: 'xyz',
    bbox: BBOX,
    zoom_min: ZOOM_MIN,
    zoom_maks: zoomMaks,
    rentang: perZoom,
    jumlah: total.jumlah,
    byte: total.byte,
    petak_kosong: kosong,
    catatan,
    diunduh: new Date().toISOString(),
  };
  tulisAtomik(path.join(dir, 'metadata.json'), `${JSON.stringify(meta, null, 2)}\n`);
  console.log(`terrarium: total ${total.jumlah} petak, ${(total.byte / 1048576).toFixed(2)} MB, zoom ${ZOOM_MIN} sampai ${zoomMaks}`);
}

async function unduhOmt() {
  const dir = path.join(DIR_PETAK, 'omt');
  const mentah = await ambil(OMT_TILEJSON);
  if (mentah === null) throw new Error('TileJSON OpenFreeMap tidak tersedia');
  const tilejson = JSON.parse(mentah.toString('utf8'));
  const templat = tilejson.tiles && tilejson.tiles[0];
  if (typeof templat !== 'string' || new URL(templat.replace(/[{}]/g, '')).host !== OMT_HOST) {
    throw new Error(`Templat petak tidak terduga: ${templat}`);
  }
  const versi = (templat.match(/planet\/([^/]+)\//) || [])[1] || '';
  console.log(`omt: templat ${templat}`);
  const zoomList = [];
  for (let z = ZOOM_MIN; z <= ZOOM_MAKS; z++) zoomList.push(z);
  const {perZoom, kosong, gzipAsal} = await unduhKelompok({
    nama: 'omt',
    dir,
    ekstensi: 'pbf',
    zoomList,
    urlUntuk: (p) => isiTemplat(templat, p),
    sahkan: pbfSah,
    olah: (buf) => (berGzip(buf) ? {buf: zlib.gunzipSync(buf), gzip: true} : {buf, gzip: false}),
  });
  const total = ringkas(perZoom);
  const meta = {
    sumber: 'OpenFreeMap, petak vektor skema OpenMapTiles dari data OpenStreetMap',
    tilejson_asal: OMT_TILEJSON,
    templat_asal: templat,
    versi_planet: versi,
    templat_lokal: 'tiles/omt/{z}/{x}/{y}.pbf',
    lisensi: 'Data OpenStreetMap, ODbL 1.0. Skema OpenMapTiles, CC BY 4.0.',
    kredit_wajib: KREDIT_OMT,
    atribusi_tilejson: tilejson.attribution || '',
    format: 'pbf (Mapbox Vector Tile)',
    gzip: false,
    gzip_catatan:
      'Berkas disimpan tanpa gzip (bait pertama 0x1a), siap dilayani server berkas statis tanpa ' +
      'header Content-Encoding. Sumber mengirim petak dengan Content-Encoding: gzip di tingkat HTTP; ' +
      'fetch bawaan Node membukanya otomatis. ' +
      `Badan ber-gzip mentah tambahan yang dibuka skrip: ${gzipAsal}.`,
    skema: 'xyz',
    bbox: BBOX,
    zoom_min: ZOOM_MIN,
    zoom_maks: ZOOM_MAKS,
    zoom_maks_sumber: tilejson.maxzoom,
    lapisan: (tilejson.vector_layers || []).map((l) => l.id),
    rentang: perZoom,
    jumlah: total.jumlah,
    byte: total.byte,
    petak_kosong: kosong,
    diunduh: new Date().toISOString(),
  };
  tulisAtomik(path.join(dir, 'metadata.json'), `${JSON.stringify(meta, null, 2)}\n`);
  console.log(`omt: total ${total.jumlah} petak, ${(total.byte / 1048576).toFixed(2)} MB, petak kosong ${kosong.length}`);
}

async function utama() {
  if (KERING) {
    for (let z = ZOOM_MIN; z <= ZOOM_MAKS; z++) console.log(JSON.stringify(rentangPetak(z)));
    return;
  }
  const kerja = [];
  if (HANYA === 'semua' || HANYA === 'terrarium') kerja.push(['terrarium', unduhTerrarium]);
  if (HANYA === 'semua' || HANYA === 'omt') kerja.push(['omt', unduhOmt]);
  if (kerja.length === 0) throw new Error(`Nilai --hanya tidak dikenal: ${HANYA}`);
  let gagal = false;
  for (const [nama, fungsi] of kerja) {
    try {
      await fungsi();
    } catch (e) {
      gagal = true;
      if (e instanceof HostMenolak) {
        console.error(`${nama}: host menolak permintaan, langkah ini dilewati dan tidak dicoba ulang. ${e.message}`);
      } else {
        console.error(`${nama}: gagal. ${e && e.message}`);
      }
    }
  }
  if (gagal) process.exitCode = 1;
}

const dijalankanLangsung = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (dijalankanLangsung) await utama();
