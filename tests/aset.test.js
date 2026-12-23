'use strict';
// Tes src/Aset.gs. Hanya Config.gs + Aset.gs yang dimuat; Repo dan Stok ditiru di memori.
const test = require('node:test');
const assert = require('node:assert/strict');
const { muatGs, tiruanUtilities } = require('./helpers/muatGs');

const HARI_INI = '2026-12-19';
const SEKARANG = new Date('2026-12-19T03:00:00Z'); // 11.00 WITA

/** Konteks baru dengan repo tiruan. `awal` = isi tabel, `opsi.peta` = sediakan petaHapusCache_. */
function siapkan(awal, opsi) {
  opsi = opsi || {};
  const db = { ASET: [], LOKASI: [], PAKET: [], PAKET_ITEM: [], PEMINJAMAN: [], PINJAM_ITEM: [] };
  Object.keys(awal || {}).forEach((k) => { db[k] = awal[k].map((b) => Object.assign({}, b)); });
  const catat = {
    admin: 0, tolakAdmin: false, repo: 0, log: [], kunciLuar: 0, kedalaman: 0, tulisDiLuarKunci: 0,
    petaHapus: 0, stok: [], pengaturan: { STATUS_SIAGA_KARHUTLA: 'Siaga Darurat' }
  };
  let c;
  const tulis = () => { catat.repo++; if (catat.kedalaman === 0) catat.tulisDiLuarKunci++; };
  const tiruan = Object.assign(tiruanUtilities(SEKARANG), {
    repoGetAll_(kunci) { catat.repo++; return db[kunci].map((b) => Object.assign({}, b)); },
    repoInsert_(kunci, obj) {
      tulis();
      const baru = {};
      c.SIPAKAT.HEADERS[kunci].forEach((k) => { baru[k] = obj[k] === undefined ? '' : obj[k]; });
      if (!baru.id) baru.id = c.SIPAKAT.ID_PREFIX[kunci] + '-' + String(db[kunci].length + 101);
      if ('dibuat' in baru && !baru.dibuat) baru.dibuat = 'KINI';
      if ('diubah' in baru) baru.diubah = 'KINI';
      db[kunci].push(baru);
      return Object.assign({}, baru);
    },
    repoUpdate_(kunci, id, patch) {
      tulis();
      const baris = db[kunci].find((b) => b.id === id);
      if (!baris) throw new Error('Data ' + kunci + ' tidak ditemukan.');
      c.SIPAKAT.HEADERS[kunci].forEach((k) => { if (k !== 'id' && patch[k] !== undefined) baris[k] = patch[k]; });
      if ('diubah' in baris) baris.diubah = 'KINI';
      return Object.assign({}, baris);
    },
    repoDelete_(kunci, id) {
      tulis();
      const i = db[kunci].findIndex((b) => b.id === id);
      if (i === -1) return false;
      db[kunci].splice(i, 1);
      return true;
    },
    repoWithLock_(fn) {
      if (catat.kedalaman === 0) catat.kunciLuar++;
      catat.kedalaman++;
      try { return fn(); } finally { catat.kedalaman--; }
    },
    logAksi_(aksi, entitas, id, ringkasan) { catat.log.push({ aksi, entitas, id, ringkasan }); },
    pengaturanGet_(kunci, bawaan) { return catat.pengaturan[kunci] || bawaan; },
    stokTahanan(pinjam, item) {
      if (!pinjam) return 0;
      if (pinjam.status === 'Disetujui') return Number(item.jumlah_disetujui) || 0;
      if (pinjam.status === 'Diserahkan' || pinjam.status === 'Kembali Sebagian') {
        return Math.max(0, (Number(item.jumlah_serah) || 0) - (Number(item.jumlah_kembali) || 0) - (Number(item.jumlah_hilang) || 0));
      }
      return 0;
    },
    stokTersediaPeriode(asetList, pinjamList, itemList, mulai, selesai, o) {
      catat.stok.push({ aset: asetList.length, pinjam: pinjamList.length, item: itemList.length, mulai, selesai, opsi: o });
      const hasil = {};
      asetList.forEach((a) => { hasil[a.id] = { jumlah_layak: 9, terpakai: 2, tersedia: 7, cadangan: 3, boleh_dipinjam: 4 }; });
      return hasil;
    }
  });
  if (opsi.peta) tiruan.petaHapusCache_ = () => { catat.petaHapus++; };
  c = muatGs(['Config.gs', 'Aset.gs'], tiruan);
  // Config.gs mendefinisikan requireAdmin_ asli; ganti setelah dimuat.
  c.requireAdmin_ = () => {
    catat.admin++;
    if (catat.tolakAdmin) throw new Error('Akses ditolak: harus masuk sebagai admin SIPAKAT.');
    return 'admin@contoh.test';
  };
  return { c, db, catat };
}

function asetSah(tambahan) {
  return Object.assign({
    kode_barang: 'KRH-01', nama_barang: 'Pompa jinjing', kategori: 'Karhutla', jenis: 'Pompa', merk: 'Contoh',
    tipe: 'X1', satuan: 'unit', jumlah: 10, kondisi: 'Baik', lokasi_id: 'LOK-1', sumber_dana: 'APBD',
    tahun_perolehan: 2024, dapat_dipinjam: true, kritis_karhutla: true, cadangan_siaga: 2, foto_url: '',
    keterangan: ''
  }, tambahan || {});
}

const LOKASI_AWAL = [
  { id: 'LOK-1', nama_lokasi: 'Gudang Logistik', jenis_lokasi: 'Gudang', kecamatan: 'Martapura', lat: -3.41, lng: 114.85, publik: 'TRUE' },
  { id: 'LOK-2', nama_lokasi: 'Pos Gambut', jenis_lokasi: 'Pos Lapangan', kecamatan: 'Gambut', lat: '', lng: '', publik: 'FALSE' }
];

function asetBaris(id, tambahan) {
  return Object.assign(asetSah(), { id, dapat_dipinjam: 'TRUE', kritis_karhutla: 'TRUE', dibuat: 'LAMA', diubah: 'LAMA' }, tambahan || {});
}

// ---------------------------------------------------------------- asetValidasi_

test('asetValidasi_: objek lengkap lolos', () => {
  const { c } = siapkan();
  const v = c.asetValidasi_(asetSah());
  assert.equal(v.ok, true);
  assert.deepEqual(Object.keys(v.galat), []);
});

test('asetValidasi_: masukan kosong tidak melempar dan melaporkan semua field wajib', () => {
  const { c } = siapkan();
  [null, undefined, {}].forEach((masukan) => {
    const v = c.asetValidasi_(masukan);
    assert.equal(v.ok, false);
    ['nama_barang', 'kategori', 'kondisi', 'jumlah', 'satuan', 'lokasi_id'].forEach((f) => {
      assert.equal(typeof v.galat[f], 'string', f);
      assert.ok(v.galat[f].length > 5, f);
    });
  });
});

test('asetValidasi_: nama_barang wajib dan dibatasi BATAS.TEKS_PENDEK', () => {
  const { c } = siapkan();
  const batas = c.SIPAKAT.BATAS.TEKS_PENDEK;
  assert.ok(c.asetValidasi_(asetSah({ nama_barang: '   ' })).galat.nama_barang);
  assert.ok(c.asetValidasi_(asetSah({ nama_barang: 'a'.repeat(batas + 1) })).galat.nama_barang);
  assert.equal(c.asetValidasi_(asetSah({ nama_barang: 'a'.repeat(batas) })).ok, true);
});

test('asetValidasi_: kategori, kondisi, satuan, lokasi_id', () => {
  const { c } = siapkan();
  assert.ok(c.asetValidasi_(asetSah({ kategori: 'Kebakaran' })).galat.kategori);
  assert.ok(c.asetValidasi_(asetSah({ kondisi: 'Bagus' })).galat.kondisi);
  assert.ok(c.asetValidasi_(asetSah({ satuan: ' ' })).galat.satuan);
  assert.ok(c.asetValidasi_(asetSah({ lokasi_id: '' })).galat.lokasi_id);
  c.SIPAKAT.KATEGORI_ASET.forEach((k) => assert.equal(c.asetValidasi_(asetSah({ kategori: k })).ok, true, k));
  c.SIPAKAT.KONDISI.forEach((k) => assert.equal(c.asetValidasi_(asetSah({ kondisi: k })).ok, true, k));
});

test('asetValidasi_: jumlah harus bilangan bulat >= 0', () => {
  const { c } = siapkan();
  ['', -1, 1.5, 'abc', '1e3', null, '5 unit'].forEach((j) => {
    assert.ok(c.asetValidasi_(asetSah({ jumlah: j, cadangan_siaga: 0 })).galat.jumlah, String(j));
  });
  [0, '12', 7].forEach((j) => {
    assert.equal(c.asetValidasi_(asetSah({ jumlah: j, cadangan_siaga: 0 })).ok, true, String(j));
  });
});

test('asetValidasi_: cadangan_siaga bulat >= 0, tidak melebihi jumlah, kosong = 0', () => {
  const { c } = siapkan();
  assert.ok(c.asetValidasi_(asetSah({ jumlah: 3, cadangan_siaga: 4 })).galat.cadangan_siaga);
  assert.ok(c.asetValidasi_(asetSah({ cadangan_siaga: -1 })).galat.cadangan_siaga);
  assert.ok(c.asetValidasi_(asetSah({ cadangan_siaga: 1.5 })).galat.cadangan_siaga);
  assert.equal(c.asetValidasi_(asetSah({ jumlah: 3, cadangan_siaga: 3 })).ok, true);
  assert.equal(c.asetValidasi_(asetSah({ cadangan_siaga: '' })).ok, true);
  assert.equal(c.asetValidasi_(asetSah({ cadangan_siaga: undefined })).ok, true);
});

test('asetValidasi_: tahun_perolehan kosong atau 1990..tahun ini + 1', () => {
  const { c } = siapkan();
  const tahunIni = 2026; // jam tiruan
  assert.equal(c.asetValidasi_(asetSah({ tahun_perolehan: '' })).ok, true);
  assert.equal(c.asetValidasi_(asetSah({ tahun_perolehan: 1990 })).ok, true);
  assert.equal(c.asetValidasi_(asetSah({ tahun_perolehan: String(tahunIni + 1) })).ok, true);
  assert.ok(c.asetValidasi_(asetSah({ tahun_perolehan: 1989 })).galat.tahun_perolehan);
  assert.ok(c.asetValidasi_(asetSah({ tahun_perolehan: tahunIni + 2 })).galat.tahun_perolehan);
  assert.ok(c.asetValidasi_(asetSah({ tahun_perolehan: 'dua ribu' })).galat.tahun_perolehan);
});

test('asetValidasi_: foto_url kosong atau https', () => {
  const { c } = siapkan();
  assert.ok(c.asetValidasi_(asetSah({ foto_url: 'javascript:alert(1)' })).galat.foto_url);
  assert.ok(c.asetValidasi_(asetSah({ foto_url: 'http://contoh.test/a.jpg' })).galat.foto_url);
  assert.equal(c.asetValidasi_(asetSah({ foto_url: 'https://contoh.test/a.jpg' })).ok, true);
});

// ---------------------------------------------------------------- asetSave

test('asetSave: data tidak sah ditolak dengan pesan dan tidak menulis apa pun', () => {
  const { c, db, catat } = siapkan({ LOKASI: LOKASI_AWAL });
  assert.throws(() => c.asetSave(asetSah({ nama_barang: '', kondisi: 'Bagus' })), (e) => {
    assert.match(e.message, /Nama barang/);
    assert.match(e.message, /Kondisi/);
    return true;
  });
  assert.equal(db.ASET.length, 0);
  assert.equal(catat.log.length, 0);
});

test('asetSave: lokasi_id harus ada di LOKASI', () => {
  const { c, db } = siapkan({ LOKASI: LOKASI_AWAL });
  assert.throws(() => c.asetSave(asetSah({ lokasi_id: 'LOK-99' })), /Lokasi/);
  assert.equal(db.ASET.length, 0);
});

test('asetSave: tambah baru menormalkan boolean, angka, teks; dalam kunci; dicatat di LOG', () => {
  const { c, db, catat } = siapkan({ LOKASI: LOKASI_AWAL }, { peta: true });
  const hasil = c.asetSave(asetSah({
    nama_barang: '  Selang 1,5 inci ', jumlah: '12', cadangan_siaga: '', tahun_perolehan: '2025',
    dapat_dipinjam: 'true', kritis_karhutla: false, dibuat: '1999-01-01T00:00:00', kolom_asing: 'x'
  }));
  assert.equal(db.ASET.length, 1);
  const baris = db.ASET[0];
  assert.equal(hasil.id, baris.id);
  assert.match(baris.id, /^AST-/);
  assert.equal(baris.nama_barang, 'Selang 1,5 inci');
  assert.strictEqual(baris.jumlah, 12);
  assert.strictEqual(baris.cadangan_siaga, 0);
  assert.strictEqual(baris.tahun_perolehan, 2025);
  assert.strictEqual(baris.dapat_dipinjam, 'TRUE');
  assert.strictEqual(baris.kritis_karhutla, 'FALSE');
  assert.equal(baris.dibuat, 'KINI', 'dibuat tidak boleh dikirim klien');
  assert.equal('kolom_asing' in baris, false);
  assert.equal(catat.kunciLuar, 1);
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.equal(catat.log.length, 1);
  assert.equal(catat.log[0].entitas, 'ASET');
  assert.equal(catat.log[0].id, baris.id);
  assert.equal(catat.petaHapus, 1);
});

test('asetSave: tetap jalan bila petaHapusCache_ belum ada', () => {
  const { c, db } = siapkan({ LOKASI: LOKASI_AWAL });
  c.asetSave(asetSah());
  assert.equal(db.ASET.length, 1);
});

test('asetSave: ubah baris yang ada; boolean yang tidak dikirim tidak berubah', () => {
  const { c, db, catat } = siapkan({ LOKASI: LOKASI_AWAL, ASET: [asetBaris('AST-1')] }, { peta: true });
  const masukan = asetSah({ id: 'AST-1', nama_barang: 'Pompa apung', jumlah: 8, kondisi: 'Rusak Ringan', dapat_dipinjam: false });
  delete masukan.kritis_karhutla;
  const hasil = c.asetSave(masukan);
  assert.equal(db.ASET.length, 1);
  assert.equal(hasil.id, 'AST-1');
  assert.equal(db.ASET[0].nama_barang, 'Pompa apung');
  assert.strictEqual(db.ASET[0].jumlah, 8);
  assert.equal(db.ASET[0].kondisi, 'Rusak Ringan');
  assert.strictEqual(db.ASET[0].dapat_dipinjam, 'FALSE');
  assert.strictEqual(db.ASET[0].kritis_karhutla, 'TRUE');
  assert.equal(db.ASET[0].dibuat, 'LAMA');
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.equal(catat.log.length, 1);
  assert.equal(catat.petaHapus, 1);
});

test('asetSave: id yang tidak dikenal ditolak', () => {
  const { c, db } = siapkan({ LOKASI: LOKASI_AWAL, ASET: [asetBaris('AST-1')] });
  assert.throws(() => c.asetSave(asetSah({ id: 'AST-404' })), /tidak ditemukan/);
  assert.equal(db.ASET.length, 1);
});

test('asetSave: jumlah tidak boleh diturunkan di bawah unit yang sedang ditahan peminjaman', () => {
  const awal = {
    LOKASI: LOKASI_AWAL,
    ASET: [asetBaris('AST-1', { jumlah: 10, cadangan_siaga: 0 })],
    PEMINJAMAN: [
      { id: 'PJM-1', status: 'Disetujui' }, { id: 'PJM-2', status: 'Diserahkan' },
      { id: 'PJM-3', status: 'Selesai' }, { id: 'PJM-4', status: 'Diajukan' }
    ],
    PINJAM_ITEM: [
      { id: 'ITM-1', pinjam_id: 'PJM-1', aset_id: 'AST-1', jumlah_disetujui: 3 },
      { id: 'ITM-2', pinjam_id: 'PJM-2', aset_id: 'AST-1', jumlah_serah: 4, jumlah_kembali: 1 },
      { id: 'ITM-3', pinjam_id: 'PJM-3', aset_id: 'AST-1', jumlah_serah: 9, jumlah_kembali: 9 },
      { id: 'ITM-4', pinjam_id: 'PJM-4', aset_id: 'AST-1', jumlah_diminta: 9 },
      { id: 'ITM-5', pinjam_id: 'PJM-2', aset_id: 'AST-2', jumlah_serah: 50 }
    ]
  };
  // Ditahan: 3 (disetujui) + 3 (di luar) = 6.
  let s = siapkan(awal);
  assert.throws(() => s.c.asetSave(asetSah({ id: 'AST-1', jumlah: 5, cadangan_siaga: 0 })), (e) => {
    assert.match(e.message, /6/);
    assert.match(e.message, /peminjaman/i);
    return true;
  });
  assert.strictEqual(s.db.ASET[0].jumlah, 10);
  assert.equal(s.catat.log.length, 0);

  s = siapkan(awal);
  s.c.asetSave(asetSah({ id: 'AST-1', jumlah: 6, cadangan_siaga: 0 }));
  assert.strictEqual(s.db.ASET[0].jumlah, 6);

  s = siapkan(awal);
  s.c.asetSave(asetSah({ id: 'AST-1', jumlah: 20, cadangan_siaga: 0 }));
  assert.strictEqual(s.db.ASET[0].jumlah, 20);
});

// ---------------------------------------------------------------- asetList

function awalDaftar() {
  return {
    LOKASI: LOKASI_AWAL,
    ASET: [
      asetBaris('AST-1', { nama_barang: 'Pompa jinjing', kategori: 'Karhutla', jenis: 'Pompa', merk: 'Tohatsu', tipe: 'V20', kode_barang: 'KRH-01', lokasi_id: 'LOK-1', kondisi: 'Baik' }),
      asetBaris('AST-2', { nama_barang: 'Perahu karet', kategori: 'Banjir', jenis: 'Perahu', merk: 'Zebec', tipe: 'R380', kode_barang: 'BJR-07', lokasi_id: 'LOK-2', kondisi: 'Rusak Ringan' }),
      asetBaris('AST-3', { nama_barang: 'Tenda regu', kategori: 'Pengungsian', jenis: 'Tenda', merk: '', tipe: '', kode_barang: 'PGS-02', lokasi_id: 'LOK-9', kondisi: 'Baik' })
    ],
    PEMINJAMAN: [{ id: 'PJM-1', status: 'Disetujui' }],
    PINJAM_ITEM: [{ id: 'ITM-1', pinjam_id: 'PJM-1', aset_id: 'AST-1', jumlah_disetujui: 2 }]
  };
}

test('asetList: menambah nama_lokasi dan tersedia_sekarang untuk hari ini dengan status siaga', () => {
  const { c, catat } = siapkan(awalDaftar());
  const daftar = c.asetList();
  assert.equal(daftar.length, 3);
  assert.equal(daftar[0].nama_lokasi, 'Gudang Logistik');
  assert.equal(daftar[1].nama_lokasi, 'Pos Gambut');
  assert.equal(daftar[2].nama_lokasi, '');
  daftar.forEach((a) => assert.strictEqual(a.tersedia_sekarang, 7));
  assert.equal(daftar[0].nama_barang, 'Pompa jinjing');
  assert.equal(catat.stok.length, 1);
  assert.deepEqual(
    { aset: catat.stok[0].aset, pinjam: catat.stok[0].pinjam, item: catat.stok[0].item, mulai: catat.stok[0].mulai, selesai: catat.stok[0].selesai },
    { aset: 3, pinjam: 1, item: 1, mulai: HARI_INI, selesai: HARI_INI }
  );
  assert.equal(catat.stok[0].opsi.hariIni, HARI_INI);
  assert.equal(catat.stok[0].opsi.statusSiaga, 'Siaga Darurat');
});

test('asetList: status siaga bawaan Normal bila pengaturan kosong', () => {
  const { c, catat } = siapkan(awalDaftar());
  catat.pengaturan = {};
  c.asetList({});
  assert.equal(catat.stok[0].opsi.statusSiaga, 'Normal');
});

test('asetList: filter kategori, lokasi_id, kondisi', () => {
  const { c } = siapkan(awalDaftar());
  const id = (f) => Array.from(c.asetList(f), (a) => a.id);
  assert.deepEqual(id({ kategori: 'Banjir' }), ['AST-2']);
  assert.deepEqual(id({ lokasi_id: 'LOK-1' }), ['AST-1']);
  assert.deepEqual(id({ kondisi: 'Baik' }), ['AST-1', 'AST-3']);
  assert.deepEqual(id({ kondisi: 'Baik', kategori: 'Pengungsian' }), ['AST-3']);
  assert.deepEqual(id({ kategori: '', lokasi_id: '', kondisi: '', cari: '' }), ['AST-1', 'AST-2', 'AST-3']);
});

test('asetList: cari tanpa peduli huruf besar di nama, jenis, merk, tipe, kode', () => {
  const { c } = siapkan(awalDaftar());
  const id = (cari) => Array.from(c.asetList({ cari }), (a) => a.id);
  assert.deepEqual(id('POMPA'), ['AST-1']);
  assert.deepEqual(id('perahu'), ['AST-2']);
  assert.deepEqual(id('zebec'), ['AST-2']);
  assert.deepEqual(id('v20'), ['AST-1']);
  assert.deepEqual(id(' pgs-02 '), ['AST-3']);
  assert.deepEqual(id('tidak ada'), []);
  assert.deepEqual(id('gudang'), [], 'nama lokasi bukan bidang pencarian');
});

// ---------------------------------------------------------------- asetRekap

test('asetRekap: hitungan per kategori, kondisi, lokasi, dan total', () => {
  const { c } = siapkan({
    LOKASI: LOKASI_AWAL,
    ASET: [
      asetBaris('AST-1', { nama_barang: 'Pompa jinjing', kategori: 'Karhutla', kondisi: 'Baik', jumlah: 10, lokasi_id: 'LOK-1' }),
      asetBaris('AST-2', { nama_barang: 'pompa jinjing', kategori: 'Karhutla', kondisi: 'Rusak Berat', jumlah: '2', lokasi_id: 'LOK-1' }),
      asetBaris('AST-3', { nama_barang: 'Selang', kategori: 'Karhutla', kondisi: 'Rusak Ringan', jumlah: 30, lokasi_id: 'LOK-2' }),
      asetBaris('AST-4', { nama_barang: 'Perahu karet', kategori: 'Banjir', kondisi: 'Baik', jumlah: 4, lokasi_id: 'LOK-2', dapat_dipinjam: 'FALSE' }),
      asetBaris('AST-5', { nama_barang: 'Radio HT', kategori: 'Komunikasi', kondisi: 'Hilang', jumlah: 1, lokasi_id: 'LOK-9' }),
      asetBaris('AST-6', { nama_barang: 'Genset', kategori: 'Lainnya', kondisi: 'Baik', jumlah: '', lokasi_id: 'LOK-1' })
    ]
  });
  const r = JSON.parse(JSON.stringify(c.asetRekap()));
  assert.equal(r.total_unit, 47);
  assert.deepEqual(r.per_kategori, [
    { kategori: 'Karhutla', jenis_barang: 2, total_unit: 42, layak: 40 },
    { kategori: 'Banjir', jenis_barang: 1, total_unit: 4, layak: 4 },
    { kategori: 'Komunikasi', jenis_barang: 1, total_unit: 1, layak: 0 },
    { kategori: 'Lainnya', jenis_barang: 1, total_unit: 0, layak: 0 }
  ]);
  assert.deepEqual(r.per_kondisi, [
    { kondisi: 'Baik', total_unit: 14 },
    { kondisi: 'Rusak Ringan', total_unit: 30 },
    { kondisi: 'Rusak Berat', total_unit: 2 },
    { kondisi: 'Hilang', total_unit: 1 }
  ]);
  assert.deepEqual(r.per_lokasi, [
    { lokasi_id: 'LOK-1', nama_lokasi: 'Gudang Logistik', total_unit: 12 },
    { lokasi_id: 'LOK-2', nama_lokasi: 'Pos Gambut', total_unit: 34 },
    { lokasi_id: 'LOK-9', nama_lokasi: '', total_unit: 1 }
  ]);
  const jumlah = (daftar) => daftar.reduce((n, x) => n + x.total_unit, 0);
  assert.equal(jumlah(r.per_kategori), r.total_unit);
  assert.equal(jumlah(r.per_kondisi), r.total_unit);
  assert.equal(jumlah(r.per_lokasi), r.total_unit);
});

test('asetRekap: tanpa aset mengembalikan daftar kosong dan total 0', () => {
  const { c } = siapkan();
  assert.deepEqual(JSON.parse(JSON.stringify(c.asetRekap())), { per_kategori: [], per_kondisi: [], per_lokasi: [], total_unit: 0 });
});

// ---------------------------------------------------------------- asetDelete

test('asetDelete: ditolak bila dirujuk peminjaman yang menahan stok', () => {
  ['Disetujui', 'Diserahkan', 'Kembali Sebagian'].forEach((status) => {
    const { c, db, catat } = siapkan({
      ASET: [asetBaris('AST-1')],
      PEMINJAMAN: [{ id: 'PJM-1', kode_tiket: 'SPK-2612-ABCDE', status }],
      PINJAM_ITEM: [{ id: 'ITM-1', pinjam_id: 'PJM-1', aset_id: 'AST-1', jumlah_disetujui: 1 }]
    });
    assert.throws(() => c.asetDelete('AST-1'), /SPK-2612-ABCDE/, status);
    assert.equal(db.ASET.length, 1, status);
    assert.equal(catat.log.length, 0, status);
  });
});

test('asetDelete: boleh bila hanya dirujuk peminjaman yang tidak menahan stok', () => {
  const { c, db, catat } = siapkan({
    ASET: [asetBaris('AST-1'), asetBaris('AST-2')],
    PEMINJAMAN: [{ id: 'PJM-1', status: 'Selesai' }, { id: 'PJM-2', status: 'Disetujui' }],
    PINJAM_ITEM: [
      { id: 'ITM-1', pinjam_id: 'PJM-1', aset_id: 'AST-1' },
      { id: 'ITM-2', pinjam_id: 'PJM-2', aset_id: 'AST-2' }
    ]
  }, { peta: true });
  assert.equal(c.asetDelete('AST-1'), true);
  assert.deepEqual(db.ASET.map((a) => a.id), ['AST-2']);
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.equal(catat.log.length, 1);
  assert.equal(catat.log[0].id, 'AST-1');
  assert.equal(catat.petaHapus, 1);
});

test('asetDelete: ditolak bila dirujuk paket, pesan menyebut nama paket', () => {
  const { c, db } = siapkan({
    ASET: [asetBaris('AST-1')],
    PAKET: [{ id: 'PKT-1', nama_paket: 'Paket pompa jinjing' }, { id: 'PKT-2', nama_paket: 'Paket lain' }],
    PAKET_ITEM: [{ id: 'PKI-1', paket_id: 'PKT-1', aset_id: 'AST-1', jumlah: 1 }, { id: 'PKI-2', paket_id: 'PKT-2', aset_id: 'AST-7', jumlah: 1 }]
  });
  assert.throws(() => c.asetDelete('AST-1'), (e) => {
    assert.match(e.message, /Paket pompa jinjing/);
    assert.doesNotMatch(e.message, /Paket lain/);
    return true;
  });
  assert.equal(db.ASET.length, 1);
});

test('asetDelete: id tidak dikenal ditolak', () => {
  const { c } = siapkan({ ASET: [asetBaris('AST-1')] });
  assert.throws(() => c.asetDelete('AST-404'), /tidak ditemukan/);
  assert.throws(() => c.asetDelete(''), /tidak ditemukan/);
});

// ---------------------------------------------------------------- lokasi

function lokasiSah(tambahan) {
  return Object.assign({
    nama_lokasi: 'Pos Lapangan Cintapuri', jenis_lokasi: 'Pos Lapangan', kecamatan: 'Cintapuri Darussalam',
    desa: '', alamat: '', lat: -3.35, lng: 115.01, publik: true, keterangan: ''
  }, tambahan || {});
}

test('lokasiList: mengembalikan semua lokasi', () => {
  const { c } = siapkan({ LOKASI: LOKASI_AWAL });
  assert.deepEqual(Array.from(c.lokasiList(), (l) => l.id), ['LOK-1', 'LOK-2']);
});

test('lokasiSave: cabang validasi', () => {
  const gagal = (tambahan, pola) => {
    const { c, db } = siapkan({ LOKASI: LOKASI_AWAL });
    assert.throws(() => c.lokasiSave(lokasiSah(tambahan)), pola, JSON.stringify(tambahan));
    assert.equal(db.LOKASI.length, 2);
  };
  gagal({ nama_lokasi: ' ' }, /Nama lokasi/);
  gagal({ nama_lokasi: 'a'.repeat(151) }, /Nama lokasi/);
  gagal({ jenis_lokasi: 'Rumah' }, /Jenis lokasi/);
  gagal({ kecamatan: 'Banjarbaru' }, /Kecamatan/);
  gagal({ lat: 'abc' }, /Lintang/);
  gagal({ lng: 'abc' }, /Bujur/);
  gagal({ lat: -4.6 }, /Lintang/);
  gagal({ lat: -0.9 }, /Lintang/);
  gagal({ lng: 113.9 }, /Bujur/);
  gagal({ lng: 117.1 }, /Bujur/);
  gagal({ lat: '', lng: 115 }, /Lintang/);
  gagal({ lat: -3.4, lng: '' }, /Bujur/);
  const { c } = siapkan();
  assert.throws(() => c.lokasiSave(null), /Nama lokasi/);
});

test('lokasiSave: tambah baru; batas kotak koordinat inklusif; koma desimal; boolean dinormalkan', () => {
  const { c, db, catat } = siapkan({ LOKASI: LOKASI_AWAL }, { peta: true });
  const hasil = c.lokasiSave(lokasiSah({ nama_lokasi: ' Pos A ', lat: '-3,35', lng: '115,01', publik: 'true' }));
  assert.equal(db.LOKASI.length, 3);
  const baris = db.LOKASI[2];
  assert.equal(hasil.id, baris.id);
  assert.match(baris.id, /^LOK-/);
  assert.equal(baris.nama_lokasi, 'Pos A');
  assert.strictEqual(baris.lat, -3.35);
  assert.strictEqual(baris.lng, 115.01);
  assert.strictEqual(baris.publik, 'TRUE');
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.equal(catat.log.length, 1);
  assert.equal(catat.log[0].entitas, 'LOKASI');
  assert.equal(catat.petaHapus, 1);

  c.lokasiSave(lokasiSah({ lat: -4.5, lng: 114 }));
  c.lokasiSave(lokasiSah({ lat: -1, lng: 117 }));
  c.lokasiSave(lokasiSah({ lat: '', lng: '', kecamatan: '', publik: false }));
  assert.equal(db.LOKASI.length, 6);
  assert.strictEqual(db.LOKASI[5].lat, '');
  assert.strictEqual(db.LOKASI[5].lng, '');
  assert.strictEqual(db.LOKASI[5].publik, 'FALSE');
});

test('lokasiSave: ubah lokasi yang ada; id tidak dikenal ditolak', () => {
  const { c, db } = siapkan({ LOKASI: LOKASI_AWAL });
  c.lokasiSave(lokasiSah({ id: 'LOK-2', nama_lokasi: 'Pos Gambut Baru', jenis_lokasi: 'Titik Dukungan', kecamatan: 'Gambut' }));
  assert.equal(db.LOKASI.length, 2);
  assert.equal(db.LOKASI[1].nama_lokasi, 'Pos Gambut Baru');
  assert.equal(db.LOKASI[1].jenis_lokasi, 'Titik Dukungan');
  assert.throws(() => c.lokasiSave(lokasiSah({ id: 'LOK-404' })), /tidak ditemukan/);
});

test('lokasiDelete: ditolak bila masih dirujuk aset; berhasil bila tidak', () => {
  const { c, db, catat } = siapkan({ LOKASI: LOKASI_AWAL, ASET: [asetBaris('AST-1', { lokasi_id: 'LOK-1' })] }, { peta: true });
  assert.throws(() => c.lokasiDelete('LOK-1'), /aset/i);
  assert.equal(db.LOKASI.length, 2);
  assert.equal(catat.log.length, 0);
  assert.equal(c.lokasiDelete('LOK-2'), true);
  assert.deepEqual(db.LOKASI.map((l) => l.id), ['LOK-1']);
  assert.equal(catat.log.length, 1);
  assert.equal(catat.petaHapus, 1);
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.throws(() => c.lokasiDelete('LOK-404'), /tidak ditemukan/);
});

// ---------------------------------------------------------------- paket

function awalPaket() {
  return {
    ASET: [
      asetBaris('AST-1', { nama_barang: 'Pompa jinjing', satuan: 'unit' }),
      asetBaris('AST-2', { nama_barang: 'Selang 1,5 inci', satuan: 'rol' }),
      asetBaris('AST-3', { nama_barang: 'Nozzle', satuan: 'buah' })
    ],
    PAKET: [{ id: 'PKT-1', nama_paket: 'Paket pompa jinjing', kategori: 'Karhutla', deskripsi: '', aktif: 'TRUE', dibuat: 'LAMA', diubah: 'LAMA' }],
    PAKET_ITEM: [
      { id: 'PKI-1', paket_id: 'PKT-1', aset_id: 'AST-1', jumlah: 1 },
      { id: 'PKI-2', paket_id: 'PKT-1', aset_id: 'AST-2', jumlah: 4 },
      { id: 'PKI-3', paket_id: 'PKT-9', aset_id: 'AST-3', jumlah: 2 }
    ]
  };
}

test('paketList: menggabungkan nama_barang dan satuan dari ASET', () => {
  const { c } = siapkan(awalPaket());
  const daftar = JSON.parse(JSON.stringify(c.paketList()));
  assert.equal(daftar.length, 1);
  assert.equal(daftar[0].nama_paket, 'Paket pompa jinjing');
  assert.deepEqual(daftar[0].items, [
    { aset_id: 'AST-1', nama_barang: 'Pompa jinjing', satuan: 'unit', jumlah: 1 },
    { aset_id: 'AST-2', nama_barang: 'Selang 1,5 inci', satuan: 'rol', jumlah: 4 }
  ]);
});

test('paketSave: cabang validasi', () => {
  const paket = { nama_paket: 'Paket selang', kategori: 'Karhutla', deskripsi: '' };
  const gagal = (obj, items, pola) => {
    const { c, db, catat } = siapkan(awalPaket());
    assert.throws(() => c.paketSave(obj, items), pola, JSON.stringify([obj, items]));
    assert.equal(db.PAKET.length, 1);
    assert.equal(db.PAKET_ITEM.length, 3);
    assert.equal(catat.log.length, 0);
  };
  gagal(Object.assign({}, paket, { nama_paket: ' ' }), [{ aset_id: 'AST-1', jumlah: 1 }], /Nama paket/);
  gagal(Object.assign({}, paket, { kategori: 'Api' }), [{ aset_id: 'AST-1', jumlah: 1 }], /Kategori/);
  gagal(paket, [], /minimal satu/);
  gagal(paket, undefined, /minimal satu/);
  gagal(paket, [{ aset_id: 'AST-404', jumlah: 1 }], /AST-404|tidak ditemukan/);
  gagal(paket, [{ aset_id: 'AST-1', jumlah: 0 }], /Jumlah/);
  gagal(paket, [{ aset_id: 'AST-1', jumlah: 1.5 }], /Jumlah/);
  gagal(paket, [{ aset_id: 'AST-1', jumlah: '' }], /Jumlah/);
  gagal(paket, [{ aset_id: 'AST-1', jumlah: 1 }, { aset_id: 'AST-1', jumlah: 2 }], /lebih dari satu kali/);
  gagal(null, [{ aset_id: 'AST-1', jumlah: 1 }], /Nama paket/);
  gagal(Object.assign({ id: 'PKT-404' }, paket), [{ aset_id: 'AST-1', jumlah: 1 }], /tidak ditemukan/);
});

test('paketSave: paket baru menulis PAKET dan PAKET_ITEM dalam satu kunci', () => {
  const { c, db, catat } = siapkan(awalPaket());
  const hasil = c.paketSave({ nama_paket: ' Paket selang ', kategori: 'Karhutla', deskripsi: 'Selang dan nozzle' },
    [{ aset_id: 'AST-2', jumlah: '3' }, { aset_id: 'AST-3', jumlah: 2 }]);
  assert.equal(db.PAKET.length, 2);
  const paket = db.PAKET[1];
  assert.equal(hasil.id, paket.id);
  assert.equal(paket.nama_paket, 'Paket selang');
  assert.strictEqual(paket.aktif, 'TRUE');
  const isi = db.PAKET_ITEM.filter((i) => i.paket_id === paket.id);
  assert.deepEqual(isi.map((i) => [i.aset_id, i.jumlah]), [['AST-2', 3], ['AST-3', 2]]);
  assert.equal(db.PAKET_ITEM.length, 5);
  assert.equal(catat.kunciLuar, 1);
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.equal(catat.log.length, 1);
  assert.equal(catat.log[0].entitas, 'PAKET');
  assert.deepEqual(JSON.parse(JSON.stringify(hasil.items)), [
    { aset_id: 'AST-2', nama_barang: 'Selang 1,5 inci', satuan: 'rol', jumlah: 3 },
    { aset_id: 'AST-3', nama_barang: 'Nozzle', satuan: 'buah', jumlah: 2 }
  ]);
});

test('paketSave: mengubah paket mengganti seluruh PAKET_ITEM miliknya saja, dalam satu kunci', () => {
  const { c, db, catat } = siapkan(awalPaket());
  c.paketSave({ id: 'PKT-1', nama_paket: 'Paket pompa lengkap', kategori: 'Karhutla', deskripsi: '', aktif: false },
    [{ aset_id: 'AST-3', jumlah: 2 }]);
  assert.equal(db.PAKET.length, 1);
  assert.equal(db.PAKET[0].nama_paket, 'Paket pompa lengkap');
  assert.strictEqual(db.PAKET[0].aktif, 'FALSE');
  assert.equal(db.PAKET[0].dibuat, 'LAMA');
  assert.deepEqual(db.PAKET_ITEM.filter((i) => i.paket_id === 'PKT-1').map((i) => [i.aset_id, i.jumlah]), [['AST-3', 2]]);
  assert.deepEqual(db.PAKET_ITEM.filter((i) => i.paket_id === 'PKT-9').map((i) => i.id), ['PKI-3'], 'item paket lain tidak tersentuh');
  assert.equal(catat.kunciLuar, 1);
  assert.equal(catat.tulisDiLuarKunci, 0);
});

test('paketSave: aktif yang tidak dikirim saat mengubah tidak berubah', () => {
  const awal = awalPaket();
  awal.PAKET[0].aktif = 'FALSE';
  const { c, db } = siapkan(awal);
  c.paketSave({ id: 'PKT-1', nama_paket: 'Paket pompa jinjing', kategori: 'Karhutla' }, [{ aset_id: 'AST-1', jumlah: 1 }]);
  assert.strictEqual(db.PAKET[0].aktif, 'FALSE');
});

test('paketDelete: menghapus paket beserta itemnya saja', () => {
  const { c, db, catat } = siapkan(awalPaket());
  assert.equal(c.paketDelete('PKT-1'), true);
  assert.equal(db.PAKET.length, 0);
  assert.deepEqual(db.PAKET_ITEM.map((i) => i.id), ['PKI-3']);
  assert.equal(catat.kunciLuar, 1);
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.equal(catat.log.length, 1);
  assert.throws(() => c.paketDelete('PKT-404'), /tidak ditemukan/);
});

// ---------------------------------------------------------------- penjaga akses

test('semua fungsi tanpa akhiran _ memanggil requireAdmin_ lebih dulu', () => {
  const dasar = Object.keys(muatGs(['Config.gs'], tiruanUtilities(SEKARANG)));
  const { c } = siapkan();
  const ekspor = Object.keys(c).filter((k) => typeof c[k] === 'function' && !/_$/.test(k) && dasar.indexOf(k) === -1 &&
    /^(aset|lokasi|paket)/.test(k));
  assert.deepEqual(ekspor.slice().sort(), ['asetDelete', 'asetList', 'asetRekap', 'asetSave', 'lokasiDelete',
    'lokasiList', 'lokasiSave', 'paketDelete', 'paketList', 'paketSave']);

  const argumen = {
    asetSave: [asetSah()], asetDelete: ['AST-1'], lokasiSave: [lokasiSah()], lokasiDelete: ['LOK-2'],
    paketSave: [{ nama_paket: 'P', kategori: 'Karhutla' }, [{ aset_id: 'AST-1', jumlah: 1 }]], paketDelete: ['PKT-1']
  };
  ekspor.forEach((nama) => {
    // Ditolak: tidak ada satu pun panggilan ke repo.
    let s = siapkan(awalPaket());
    s.catat.tolakAdmin = true;
    assert.throws(() => s.c[nama].apply(null, argumen[nama] || []), /Akses ditolak/, nama);
    assert.equal(s.catat.admin, 1, nama);
    assert.equal(s.catat.repo, 0, nama + ' menyentuh repo sebelum requireAdmin_');
    assert.equal(s.catat.log.length, 0, nama);
    assert.equal(s.catat.stok.length, 0, nama);

    // Diizinkan: requireAdmin_ dipanggil sebelum panggilan repo pertama.
    s = siapkan(Object.assign(awalPaket(), { LOKASI: LOKASI_AWAL }));
    const asli = s.c.requireAdmin_;
    let repoSaatAdmin = -1;
    s.c.requireAdmin_ = () => { if (repoSaatAdmin === -1) repoSaatAdmin = s.catat.repo; return asli(); };
    try { s.c[nama].apply(null, argumen[nama] || []); } catch (e) { /* hasil tidak penting di sini */ }
    assert.equal(repoSaatAdmin, 0, nama);
  });
});

test('tidak ada fungsi internal Aset.gs yang terbuka tanpa akhiran _', () => {
  const dasar = Object.keys(muatGs(['Config.gs'], tiruanUtilities(SEKARANG)));
  const hanyaAset = Object.keys(muatGs(['Config.gs', 'Aset.gs'], tiruanUtilities(SEKARANG))).filter((k) => dasar.indexOf(k) === -1);
  const terbuka = hanyaAset.filter((k) => !/_$/.test(k)).sort();
  assert.deepEqual(terbuka, ['asetDelete', 'asetList', 'asetRekap', 'asetSave', 'lokasiDelete', 'lokasiList',
    'lokasiSave', 'paketDelete', 'paketList', 'paketSave']);
});
