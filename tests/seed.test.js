'use strict';
// Tes src/SeedAset2026.gs dan knowledge/seed-aset-2026.json. Repo ditiru di memori.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { muatGs, tiruanUtilities } = require('./helpers/muatGs');

const JSON_SEED = require(path.join(__dirname, '..', 'knowledge', 'seed-aset-2026.json'));

function siapkan(awal, opsi) {
  opsi = opsi || {};
  const db = { ASET: [], LOKASI: [] };
  Object.keys(awal || {}).forEach((k) => { db[k] = awal[k].map((b) => Object.assign({}, b)); });
  const catat = { urutan: [] };
  let c;
  c = muatGs(['Config.gs', 'SeedAset2026.gs'], Object.assign(tiruanUtilities(), {
    repoWithLock_(fn) { catat.urutan.push('kunci'); return fn(); },
    repoGetAll_(k) { catat.urutan.push('baca'); return db[k].map((b) => Object.assign({}, b)); },
    repoInsert_(k, o) { const b = Object.assign({ id: 'AST-' + (db[k].length + 1) }, o); db[k].push(b); return b; },
    logAksi_() {}
  }));
  // Config.gs mendefinisikan requireAdmin_ asli; ganti dengan tiruan setelah dimuat.
  c.requireAdmin_ = function () { catat.urutan.push('admin'); if (opsi.tolak) throw new Error('Akses ditolak'); return 'a@x'; };
  return { c, db, catat };
}

const total = (re) => JSON_SEED.filter((r) => re.test(r.nama_barang)).reduce((s, r) => s + r.jumlah, 0);

test('JSON dan literal .gs identik, 42 baris, kode unik', () => {
  const { c } = siapkan();
  assert.deepEqual(JSON.parse(JSON.stringify(c.asetAwal2026Data_())), JSON_SEED);
  assert.equal(JSON_SEED.length, 42);
  assert.equal(new Set(JSON_SEED.map((r) => r.kode_barang)).size, 42);
});

test('kategori, kondisi, jumlah, kolom sah', () => {
  const { c } = siapkan();
  const H = c.SIPAKAT.HEADERS.ASET;
  JSON_SEED.forEach((r) => {
    assert.ok(c.SIPAKAT.KATEGORI_ASET.includes(r.kategori), r.kode_barang);
    assert.ok(c.SIPAKAT.KONDISI.includes(r.kondisi), r.kode_barang);
    assert.ok(Number.isInteger(r.jumlah) && r.jumlah > 0, r.kode_barang);
    Object.keys(r).forEach((k) => assert.ok(H.includes(k), k));
    assert.equal(r.sumber_dana, 'BTT APBD Kab. Banjar TA 2026');
    assert.equal(r.lokasi_id, '');
  });
});

test('total kunci sesuai keputusan pengguna', () => {
  assert.equal(total(/alkon\)/), 180);
  assert.equal(total(/canvas/), 270);
  assert.equal(total(/tangki/), 3);
  const drone = JSON_SEED.filter((r) => /Drone/.test(r.nama_barang));
  assert.equal(drone.reduce((s, r) => s + r.jumlah, 0), 2);
  drone.forEach((r) => { assert.equal(r.dapat_dipinjam, false); assert.match(r.keterangan, /Damkar/); assert.notEqual(r.kondisi, 'Hilang'); });
});

test('impor idempoten, memakai gudang', () => {
  const { c, db } = siapkan({ LOKASI: [{ id: 'LOK-1', jenis_lokasi: 'Kantor' }, { id: 'LOK-2', jenis_lokasi: 'Gudang' }] });
  assert.deepEqual({ ...c.imporAsetAwal2026() }, { ditambah: 42, dilewati: 0, total: 42 });
  assert.ok(db.ASET.every((a) => a.lokasi_id === 'LOK-2'));
  assert.deepEqual({ ...c.imporAsetAwal2026() }, { ditambah: 0, dilewati: 42, total: 42 });
  assert.equal(db.ASET.length, 42);
});

test('tanpa lokasi ditolak; tanpa gudang pakai lokasi pertama', () => {
  assert.throws(() => siapkan().c.imporAsetAwal2026(), /lokasi/i);
  const s = siapkan({ LOKASI: [{ id: 'LOK-9', jenis_lokasi: 'Kantor' }] });
  s.c.imporAsetAwal2026();
  assert.equal(s.db.ASET[0].lokasi_id, 'LOK-9');
});

test('requireAdmin_ dipanggil pertama', () => {
  const s = siapkan({ LOKASI: [{ id: 'L', jenis_lokasi: 'Gudang' }] }, { tolak: true });
  assert.throws(() => s.c.imporAsetAwal2026(), /ditolak/);
  assert.deepEqual(s.catat.urutan, ['admin']);
});
