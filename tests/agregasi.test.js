'use strict';
// Tes Agregasi.gs (murni) dan Peta.gs (cache). Batas privasi peta publik:
// tiap titik HANYA nama_lokasi, jenis_lokasi, kecamatan, lat, lng, total_unit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { muatGs, tiruanUtilities } = require('./helpers/muatGs.js');

const g = muatGs(['Config.gs', 'Agregasi.gs']);
// Objek dari konteks vm punya prototipe lain; samakan dulu sebelum deepStrictEqual.
const polos = (x) => JSON.parse(JSON.stringify(x));
const ENAM_KUNCI = ['jenis_lokasi', 'kecamatan', 'lat', 'lng', 'nama_lokasi', 'total_unit'];

function lok(id, tambahan) {
  return Object.assign({
    id, nama_lokasi: 'Gudang ' + id, jenis_lokasi: 'Gudang', kecamatan: 'Martapura',
    lat: -3.41, lng: 114.85, publik: true
  }, tambahan || {});
}
function aset(id, lokasiId, jumlah, tambahan) {
  return Object.assign({
    id, lokasi_id: lokasiId, jumlah, kondisi: 'Baik', dapat_dipinjam: true
  }, tambahan || {});
}
function pinjam(id, tambahan) {
  return Object.assign({
    id, status: 'Diserahkan', jenis_kejadian: 'Karhutla', kecamatan: 'Gambut',
    lat: -3.4, lng: 114.7, lokasi_id: '', tampil_peta: true
  }, tambahan || {});
}
function item(pinjamId, asetId, serah, kembali, hilang) {
  return {
    pinjam_id: pinjamId, aset_id: asetId, jumlah_diminta: serah, jumlah_disetujui: serah,
    jumlah_serah: serah, jumlah_kembali: kembali || 0, jumlah_hilang: hilang || 0
  };
}
function agregasi(l, a, p, i) {
  return polos(g.agregasiPetaPublik(l, a, p, i));
}
function titikBernama(hasil, nama) {
  return hasil.filter((t) => t.nama_lokasi === nama);
}

// ---------- Titik LOKASI ----------

test('lokasi: total = jumlah semua aset layak di lokasi itu', () => {
  const hasil = agregasi(
    [lok('LOK-1')],
    [aset('AST-1', 'LOK-1', 10), aset('AST-2', 'LOK-1', '5', { kondisi: 'Rusak Ringan' }), aset('AST-3', 'LOK-2', 99)],
    [], []
  );
  assert.deepEqual(hasil, [{
    nama_lokasi: 'Gudang LOK-1', jenis_lokasi: 'Gudang', kecamatan: 'Martapura',
    lat: -3.41, lng: 114.85, total_unit: 15
  }]);
});

test('lokasi: aset Rusak Berat dan Hilang tidak dihitung', () => {
  const hasil = agregasi(
    [lok('LOK-1')],
    [aset('AST-1', 'LOK-1', 4), aset('AST-2', 'LOK-1', 7, { kondisi: 'Rusak Berat' }),
      aset('AST-3', 'LOK-1', 9, { kondisi: 'Hilang' }), aset('AST-4', 'LOK-1', 3, { kondisi: '' })],
    [], []
  );
  assert.equal(hasil.length, 1);
  assert.equal(hasil[0].total_unit, 4);
});

test('lokasi: yang dilihat hanya kondisi, bukan dapat_dipinjam', () => {
  const hasil = agregasi([lok('LOK-1')], [aset('AST-1', 'LOK-1', 6, { dapat_dipinjam: false })], [], []);
  assert.equal(hasil[0].total_unit, 6);
});

test('lokasi: jumlah kosong, bukan angka, atau negatif dihitung 0', () => {
  const hasil = agregasi(
    [lok('LOK-1')],
    [aset('AST-1', 'LOK-1', ''), aset('AST-2', 'LOK-1', 'abc'), aset('AST-3', 'LOK-1', -5), aset('AST-4', 'LOK-1', 2)],
    [], []
  );
  assert.equal(hasil[0].total_unit, 2);
});

test('lokasi: dikurangi unit yang sedang di luar, hanya status di luar', () => {
  const l = [lok('LOK-1')];
  const a = [aset('AST-1', 'LOK-1', 10)];
  const kasus = [
    ['Diajukan', 10], ['Diverifikasi', 10], ['Disetujui', 10], ['Diserahkan', 7],
    ['Kembali Sebagian', 7], ['Selesai', 10], ['Ditolak', 10], ['Dibatalkan', 10]
  ];
  for (const [status, harap] of kasus) {
    const hasil = agregasi(l, a, [pinjam('PJM-1', { status, tampil_peta: false })], [item('PJM-1', 'AST-1', 3)]);
    assert.equal(titikBernama(hasil, 'Gudang LOK-1')[0].total_unit, harap, status);
  }
});

test('lokasi: pengembalian sebagian dan hilang mengurangi unit di luar', () => {
  const hasil = agregasi(
    [lok('LOK-1')], [aset('AST-1', 'LOK-1', 10)],
    [pinjam('PJM-1', { status: 'Kembali Sebagian', tampil_peta: false })],
    [item('PJM-1', 'AST-1', 5, 2, 1)]
  );
  // di luar = 5 - 2 - 1 = 2
  assert.equal(hasil[0].total_unit, 8);
});

test('lokasi: unit di luar dijumlah lintas peminjaman dan tidak pernah negatif', () => {
  const l = [lok('LOK-1')];
  const hasil = agregasi(
    l, [aset('AST-1', 'LOK-1', 10), aset('AST-2', 'LOK-1', 4)],
    [pinjam('PJM-1', { tampil_peta: false }), pinjam('PJM-2', { tampil_peta: false })],
    [item('PJM-1', 'AST-1', 8), item('PJM-2', 'AST-1', 9), item('PJM-2', 'AST-2', 1)]
  );
  // AST-1: 10 - 17 dijepit ke 0 (tidak memakan AST-2); AST-2: 4 - 1 = 3
  assert.equal(hasil[0].total_unit, 3);

  // kembali + hilang melebihi serah: di luar dijepit 0, bukan menambah stok
  const lebih = agregasi(
    l, [aset('AST-1', 'LOK-1', 10)],
    [pinjam('PJM-1', { tampil_peta: false })], [item('PJM-1', 'AST-1', 2, 5, 3)]
  );
  assert.equal(lebih[0].total_unit, 10);
});

test('lokasi: total 0 dibuang', () => {
  assert.deepEqual(agregasi([lok('LOK-1')], [], [], []), []);
  assert.deepEqual(agregasi(
    [lok('LOK-1')], [aset('AST-1', 'LOK-1', 3)],
    [pinjam('PJM-1', { tampil_peta: false })], [item('PJM-1', 'AST-1', 3)]
  ), []);
});

test('lokasi: yang tidak publik dibuang, publik teks TRUE diterima', () => {
  const a = [aset('AST-1', 'LOK-1', 5), aset('AST-2', 'LOK-2', 6), aset('AST-3', 'LOK-3', 7), aset('AST-4', 'LOK-4', 8)];
  const hasil = agregasi(
    [lok('LOK-1', { publik: false }), lok('LOK-2', { publik: 'TRUE' }), lok('LOK-3', { publik: 'FALSE' }), lok('LOK-4', { publik: '' })],
    a, [], []
  );
  assert.deepEqual(hasil.map((t) => t.nama_lokasi), ['Gudang LOK-2']);
});

test('lokasi: koordinat kosong, tidak sah, atau di luar kotak dibuang', () => {
  const buruk = [
    { lat: '', lng: '' }, { lat: null, lng: null }, { lat: undefined, lng: undefined },
    { lat: -3.41, lng: '' }, { lat: '', lng: 114.85 }, { lat: 'abc', lng: 114.85 },
    { lat: NaN, lng: 114.85 }, { lat: -3.41, lng: Infinity }, { lat: true, lng: 114.85 },
    { lat: 0, lng: 0 }, { lat: -4.51, lng: 114.85 }, { lat: -0.99, lng: 114.85 },
    { lat: 3.41, lng: 114.85 }, { lat: -3.41, lng: 113.99 }, { lat: -3.41, lng: 117.01 },
    { lat: 114.85, lng: -3.41 }, { lat: '-3.41 OR 1=1', lng: 114.85 }, { lat: [-3.41], lng: 114.85 },
    { lat: {}, lng: 114.85 }
  ];
  buruk.forEach((k, n) => {
    const hasil = agregasi([lok('LOK-1', k)], [aset('AST-1', 'LOK-1', 5)], [], []);
    assert.deepEqual(hasil, [], 'kasus ' + n + ' ' + JSON.stringify(k));
  });
});

test('lokasi: batas kotak inklusif, teks angka (titik atau koma) diterima sebagai angka', () => {
  const baik = [
    [{ lat: -4.5, lng: 114.0 }, -4.5, 114], [{ lat: -1.0, lng: 117.0 }, -1, 117],
    [{ lat: '-3.4135', lng: '114.849' }, -3.4135, 114.849], [{ lat: ' -3,4135 ', lng: '114,849' }, -3.4135, 114.849]
  ];
  for (const [k, lat, lng] of baik) {
    const hasil = agregasi([lok('LOK-1', k)], [aset('AST-1', 'LOK-1', 5)], [], []);
    assert.equal(hasil.length, 1, JSON.stringify(k));
    assert.equal(hasil[0].lat, lat);
    assert.equal(hasil[0].lng, lng);
    assert.equal(typeof hasil[0].lat, 'number');
    assert.equal(typeof hasil[0].lng, 'number');
  }
});

// ---------- Titik Dukungan ----------

test('dukungan: satu titik per peminjaman di luar, unit yang masih di luar', () => {
  const hasil = agregasi(
    [], [],
    [pinjam('PJM-1', { status: 'Kembali Sebagian' })],
    [item('PJM-1', 'AST-1', 5, 2, 1), item('PJM-1', 'AST-2', 3), item('PJM-9', 'AST-1', 50)]
  );
  assert.deepEqual(hasil, [{
    nama_lokasi: 'Dukungan peralatan Karhutla', jenis_lokasi: 'Titik Dukungan', kecamatan: 'Gambut',
    lat: -3.4, lng: 114.7, total_unit: 5
  }]);
});

test('dukungan: hanya status di luar dan tampil_peta benar', () => {
  const it = [item('PJM-1', 'AST-1', 2)];
  for (const status of ['Diajukan', 'Diverifikasi', 'Disetujui', 'Selesai', 'Ditolak', 'Dibatalkan', '']) {
    assert.deepEqual(agregasi([], [], [pinjam('PJM-1', { status })], it), [], status);
  }
  for (const tampil of [false, 'FALSE', '', null, undefined, 0]) {
    assert.deepEqual(agregasi([], [], [pinjam('PJM-1', { tampil_peta: tampil })], it), [], String(tampil));
  }
  assert.equal(agregasi([], [], [pinjam('PJM-1', { tampil_peta: 'TRUE' })], it).length, 1);
});

test('dukungan: koordinat tidak sah atau di luar kotak dibuang', () => {
  const it = [item('PJM-1', 'AST-1', 2)];
  const buruk = [
    { lat: 'abc', lng: 114.7 }, { lat: -3.4, lng: '' }, { lat: '', lng: 114.7 }, { lat: -5, lng: 114.7 },
    { lat: -3.4, lng: 120 }, { lat: 0, lng: 0 }, { lat: NaN, lng: NaN }, { lat: '', lng: '' }
  ];
  buruk.forEach((k, n) => {
    assert.deepEqual(agregasi([], [], [pinjam('PJM-1', k)], it), [], 'kasus ' + n);
  });
});

test('dukungan: koordinat dibulatkan 3 desimal', () => {
  const hasil = agregasi(
    [], [], [pinjam('PJM-1', { lat: -3.41356789, lng: '114.84949' })], [item('PJM-1', 'AST-1', 2)]
  );
  assert.equal(hasil[0].lat, -3.414);
  assert.equal(hasil[0].lng, 114.849);
});

test('dukungan: nama tanpa jenis kejadian, kecamatan hanya dari daftar resmi', () => {
  const it = [item('PJM-1', 'AST-1', 2)];
  const kosong = agregasi([], [], [pinjam('PJM-1', { jenis_kejadian: '  ' })], it);
  assert.equal(kosong[0].nama_lokasi, 'Dukungan peralatan');

  const banjir = agregasi([], [], [pinjam('PJM-1', { jenis_kejadian: ' Banjir ' })], it);
  assert.equal(banjir[0].nama_lokasi, 'Dukungan peralatan Banjir');

  for (const kec of ['Rumah Pak Fulan RT 3', '', null, undefined, 'gambut', 42]) {
    const hasil = agregasi([], [], [pinjam('PJM-1', { kecamatan: kec })], it);
    assert.equal(hasil[0].kecamatan, '', String(kec));
  }
  assert.equal(agregasi([], [], [pinjam('PJM-1', { kecamatan: ' Sungai Tabuk ' })], it)[0].kecamatan, 'Sungai Tabuk');
});

test('dukungan: jenis kejadian di luar daftar resmi tidak ikut tampil (teks bebas bisa memuat data pribadi)', () => {
  const hasil = agregasi(
    [], [], [pinjam('PJM-1', { jenis_kejadian: 'Kebakaran rumah Pak Fulan 0812000' })], [item('PJM-1', 'AST-1', 2)]
  );
  assert.equal(hasil[0].nama_lokasi, 'Dukungan peralatan');
});

test('dukungan: total 0 dibuang', () => {
  assert.deepEqual(agregasi([], [], [pinjam('PJM-1')], []), []);
  assert.deepEqual(agregasi([], [], [pinjam('PJM-1', { status: 'Kembali Sebagian' })], [item('PJM-1', 'AST-1', 4, 3, 1)]), []);
});

test('dukungan: koordinat bulat dan nama yang sama digabung', () => {
  const hasil = agregasi(
    [], [],
    [
      pinjam('PJM-1', { lat: -3.40004, lng: 114.70004 }),
      pinjam('PJM-2', { lat: -3.39996, lng: 114.69996, kecamatan: '' }),
      pinjam('PJM-3', { lat: -3.4, lng: 114.7, jenis_kejadian: 'Banjir' }),
      pinjam('PJM-4', { lat: -3.401, lng: 114.7 })
    ],
    [item('PJM-1', 'AST-1', 2), item('PJM-2', 'AST-2', 3), item('PJM-3', 'AST-1', 4), item('PJM-4', 'AST-1', 5)]
  );
  assert.equal(hasil.length, 3);
  const gabung = hasil.filter((t) => t.nama_lokasi === 'Dukungan peralatan Karhutla' && t.lat === -3.4);
  assert.equal(gabung.length, 1);
  assert.equal(gabung[0].total_unit, 5);
  assert.equal(gabung[0].kecamatan, 'Gambut');
  assert.equal(titikBernama(hasil, 'Dukungan peralatan Banjir')[0].total_unit, 4);
  assert.equal(hasil.filter((t) => t.lat === -3.401)[0].total_unit, 5);
});

test('dukungan: tidak digabung dengan titik LOKASI walau koordinat sama', () => {
  const hasil = agregasi(
    [lok('LOK-1', { lat: -3.4, lng: 114.7 })], [aset('AST-1', 'LOK-1', 10)],
    [pinjam('PJM-1')], [item('PJM-1', 'AST-1', 4)]
  );
  assert.equal(hasil.length, 2);
  assert.equal(titikBernama(hasil, 'Gudang LOK-1')[0].total_unit, 6);
  assert.equal(titikBernama(hasil, 'Dukungan peralatan Karhutla')[0].total_unit, 4);
});

// ---------- Peminjaman tanpa koordinat yang ditempatkan di LOKASI ----------

test('penempatan: koordinat kosong + lokasi_id publik menambah total lokasi itu', () => {
  const hasil = agregasi(
    [lok('LOK-1'), lok('LOK-2', { nama_lokasi: 'Pos Lapangan Gambut', jenis_lokasi: 'Pos Lapangan', kecamatan: 'Gambut', lat: -3.4, lng: 114.7 })],
    [aset('AST-1', 'LOK-1', 10)],
    [pinjam('PJM-1', { lat: '', lng: '', lokasi_id: 'LOK-2' })],
    [item('PJM-1', 'AST-1', 4, 1)]
  );
  assert.deepEqual(hasil, [
    { nama_lokasi: 'Pos Lapangan Gambut', jenis_lokasi: 'Pos Lapangan', kecamatan: 'Gambut', lat: -3.4, lng: 114.7, total_unit: 3 },
    { nama_lokasi: 'Gudang LOK-1', jenis_lokasi: 'Gudang', kecamatan: 'Martapura', lat: -3.41, lng: 114.85, total_unit: 7 }
  ]);
});

test('penempatan: koordinat null/undefined juga dianggap kosong', () => {
  for (const kosong of [null, undefined, '  ']) {
    const hasil = agregasi(
      [lok('LOK-2')], [],
      [pinjam('PJM-1', { lat: kosong, lng: kosong, lokasi_id: 'LOK-2' })], [item('PJM-1', 'AST-1', 4)]
    );
    assert.equal(hasil.length, 1, String(kosong));
    assert.equal(hasil[0].total_unit, 4);
    assert.equal(hasil[0].nama_lokasi, 'Gudang LOK-2');
  }
});

test('penempatan: lokasi tidak publik, tanpa koordinat, atau tidak ada tidak memunculkan apa pun', () => {
  const it = [item('PJM-1', 'AST-1', 4)];
  const p = [pinjam('PJM-1', { lat: '', lng: '', lokasi_id: 'LOK-2' })];
  assert.deepEqual(agregasi([lok('LOK-2', { publik: false })], [], p, it), []);
  assert.deepEqual(agregasi([lok('LOK-2', { lat: '', lng: '' })], [], p, it), []);
  assert.deepEqual(agregasi([lok('LOK-3')], [], p, it), []);
  assert.deepEqual(agregasi([lok('LOK-2')], [], [pinjam('PJM-1', { lat: '', lng: '', lokasi_id: '' })], it), []);
});

test('penempatan: tampil_peta salah atau status bukan di luar tidak menambah lokasi', () => {
  const it = [item('PJM-1', 'AST-1', 4)];
  const dasar = { lat: '', lng: '', lokasi_id: 'LOK-2' };
  assert.deepEqual(agregasi([lok('LOK-2')], [], [pinjam('PJM-1', Object.assign({ tampil_peta: false }, dasar))], it), []);
  assert.deepEqual(agregasi([lok('LOK-2')], [], [pinjam('PJM-1', Object.assign({ status: 'Disetujui' }, dasar))], it), []);
});

test('penempatan: koordinat sendiri yang sah lebih diutamakan daripada lokasi_id', () => {
  const hasil = agregasi([lok('LOK-2')], [], [pinjam('PJM-1', { lokasi_id: 'LOK-2' })], [item('PJM-1', 'AST-1', 4)]);
  assert.deepEqual(hasil.map((t) => t.nama_lokasi), ['Dukungan peralatan Karhutla']);
});

test('penempatan: koordinat terisi tetapi tidak sah tidak dialihkan ke lokasi_id', () => {
  const hasil = agregasi(
    [lok('LOK-2')], [],
    [pinjam('PJM-1', { lat: 'abc', lng: 114.7, lokasi_id: 'LOK-2' })], [item('PJM-1', 'AST-1', 4)]
  );
  assert.deepEqual(hasil, []);
});

// ---------- Keluaran ----------

test('keluaran: urut kecamatan lalu nama_lokasi, tidak tergantung urutan masukan', () => {
  const l = [
    lok('LOK-1', { nama_lokasi: 'Pos B', kecamatan: 'Martapura' }),
    lok('LOK-2', { nama_lokasi: 'Pos A', kecamatan: 'Martapura' }),
    lok('LOK-3', { nama_lokasi: 'Pos Z', kecamatan: 'Aranio' }),
    lok('LOK-4', { nama_lokasi: 'Pos Tanpa Kecamatan', kecamatan: '' })
  ];
  const a = [aset('AST-1', 'LOK-1', 1), aset('AST-2', 'LOK-2', 2), aset('AST-3', 'LOK-3', 3), aset('AST-4', 'LOK-4', 4)];
  const p = [pinjam('PJM-1'), pinjam('PJM-2', { lat: -3.3, lng: 114.6, kecamatan: 'Aranio' })];
  const it = [item('PJM-1', 'AST-9', 2), item('PJM-2', 'AST-9', 2)];
  const urut = [
    ['', 'Pos Tanpa Kecamatan'], ['Aranio', 'Dukungan peralatan Karhutla'], ['Aranio', 'Pos Z'],
    ['Gambut', 'Dukungan peralatan Karhutla'], ['Martapura', 'Pos A'], ['Martapura', 'Pos B']
  ];
  const maju = agregasi(l, a, p, it);
  const mundur = agregasi(l.slice().reverse(), a.slice().reverse(), p.slice().reverse(), it.slice().reverse());
  assert.deepEqual(maju.map((t) => [t.kecamatan, t.nama_lokasi]), urut);
  assert.equal(JSON.stringify(mundur), JSON.stringify(maju));
});

test('keluaran: masukan kosong atau bukan array menghasilkan array kosong, masukan tidak diubah', () => {
  assert.deepEqual(agregasi(), []);
  assert.deepEqual(agregasi(null, null, null, null), []);
  assert.deepEqual(agregasi([null, undefined], [null], [null], [null]), []);
  assert.equal(Array.isArray(g.agregasiPetaPublik([], [], [], [])), true);

  const l = [lok('LOK-1')];
  const a = [aset('AST-1', 'LOK-1', 5)];
  const p = [pinjam('PJM-1')];
  const it = [item('PJM-1', 'AST-1', 2)];
  const sebelum = JSON.stringify([l, a, p, it]);
  g.agregasiPetaPublik(l, a, p, it);
  assert.equal(JSON.stringify([l, a, p, it]), sebelum);
});

test('keluaran: nilai teks LOKASI selalu string, kosong menjadi string kosong', () => {
  const hasil = agregasi(
    [lok('LOK-1', { nama_lokasi: null, jenis_lokasi: undefined, kecamatan: 7 })], [aset('AST-1', 'LOK-1', 5)], [], []
  );
  assert.deepEqual(hasil, [{ nama_lokasi: '', jenis_lokasi: '', kecamatan: '7', lat: -3.41, lng: 114.85, total_unit: 5 }]);
});

// ---------- Batas privasi (gaya properti) ----------

/** PRNG kecil berbiji supaya kegagalan bisa diulang. */
function acak(biji) {
  let s = biji >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('privasi: tiap titik persis enam kunci dan tidak ada isian lain yang bocor', () => {
  const kolom = g.SIPAKAT.HEADERS;
  const bolehLokasi = ['id', 'nama_lokasi', 'jenis_lokasi', 'kecamatan', 'lat', 'lng', 'publik'];
  const kecamatan = g.SIPAKAT.KECAMATAN;
  const kejadian = g.SIPAKAT.JENIS_KEJADIAN;
  const status = Object.keys(g.SIPAKAT.TRANSISI);
  const kondisi = g.SIPAKAT.KONDISI;

  for (let biji = 1; biji <= 60; biji++) {
    const r = acak(biji);
    const pilih = (arr) => arr[Math.floor(r() * arr.length)];
    const bulat = (n) => Math.floor(r() * n);
    const rahasia = [];
    // Tiap nilai rahasia unik per baris supaya kebocoran apa pun terlihat di JSON.
    const isi = (baris, daftar, lewati, tanda) => {
      daftar.forEach((k) => {
        if (lewati.indexOf(k) !== -1) return;
        const nilai = 'RAHASIA~' + tanda + '~' + k + '~' + rahasia.length;
        rahasia.push(nilai);
        baris[k] = nilai;
      });
      return baris;
    };
    const koordinat = () => (r() < 0.2 ? ['', ''] : r() < 0.1 ? [12, 300] : [-4.5 + r() * 3.5, 114 + r() * 3]);

    const lokasi = [];
    for (let n = 0; n < 6; n++) {
      const [lat, lng] = koordinat();
      lokasi.push(isi({
        id: 'LOK-' + n, nama_lokasi: 'Lokasi ' + n, jenis_lokasi: pilih(g.SIPAKAT.JENIS_LOKASI),
        kecamatan: pilih(kecamatan), lat, lng, publik: r() < 0.7,
        penanggung_jawab: '', telepon: '', nomor_dokumen: ''
      }, kolom.LOKASI.concat(['penanggung_jawab', 'telepon', 'nomor_dokumen']), bolehLokasi, 'LOK' + n));
    }
    const asetList = [];
    for (let n = 0; n < 12; n++) {
      asetList.push(isi({
        id: 'AST-' + n, lokasi_id: 'LOK-' + bulat(7), jumlah: bulat(40), kondisi: pilih(kondisi),
        dapat_dipinjam: r() < 0.8
      }, kolom.ASET.concat(['nomor_register', 'nama_pj', 'telepon']),
      ['id', 'lokasi_id', 'jumlah', 'kondisi', 'dapat_dipinjam'], 'AST' + n));
    }
    const pinjamList = [];
    const itemList = [];
    for (let n = 0; n < 10; n++) {
      const [lat, lng] = koordinat();
      const p = isi({
        id: 'PJM-' + n, status: pilih(status), lat, lng, tampil_peta: r() < 0.8,
        lokasi_id: r() < 0.5 ? 'LOK-' + bulat(7) : ''
      }, kolom.PEMINJAMAN.concat(['nomor_perjanjian', 'nomor_bast', 'nik']),
      ['id', 'status', 'lat', 'lng', 'tampil_peta', 'lokasi_id', 'jenis_kejadian', 'kecamatan'], 'PJM' + n);
      // Kadang sah, kadang teks bebas yang memuat data pribadi.
      p.jenis_kejadian = r() < 0.7 ? pilih(kejadian) : isi({}, ['jenis_kejadian'], [], 'PJM' + n).jenis_kejadian;
      p.kecamatan = r() < 0.7 ? pilih(kecamatan) : isi({}, ['kecamatan'], [], 'PJM' + n).kecamatan;
      pinjamList.push(p);
      for (let m = 0; m < 3; m++) {
        const serah = bulat(8);
        itemList.push(isi({
          id: 'ITM-' + n + '-' + m, pinjam_id: p.id, aset_id: 'AST-' + bulat(13),
          jumlah_diminta: serah, jumlah_disetujui: serah, jumlah_serah: serah,
          jumlah_kembali: bulat(serah + 1), jumlah_rusak: 0, jumlah_hilang: bulat(2)
        }, kolom.PINJAM_ITEM.concat(['merk', 'instansi_peminjam', 'nama_pj', 'telepon']),
        ['id', 'pinjam_id', 'aset_id', 'jumlah_diminta', 'jumlah_disetujui', 'jumlah_serah', 'jumlah_kembali',
          'jumlah_rusak', 'jumlah_hilang'], 'ITM' + n + m));
      }
    }
    // Pastikan isian yang disebut tugas benar-benar ada di masukan.
    for (const k of ['nama_barang', 'merk']) assert.ok(String(asetList[0][k]).startsWith('RAHASIA~'), k);
    for (const k of ['instansi_peminjam', 'nama_pj', 'telepon', 'email', 'nip_pj', 'pin_hash', 'kode_tiket',
      'nomor_surat_permohonan', 'nomor_perjanjian', 'catatan']) {
      assert.ok(String(pinjamList[0][k]).startsWith('RAHASIA~'), k);
    }

    const mentah = g.agregasiPetaPublik(lokasi, asetList, pinjamList, itemList);
    const hasil = polos(mentah);
    const json = JSON.stringify(mentah);
    assert.ok(json.indexOf('RAHASIA') === -1, 'biji ' + biji + ': ada isian rahasia di keluaran');
    for (const nilai of rahasia) assert.ok(json.indexOf(nilai) === -1, 'biji ' + biji + ': bocor ' + nilai);
    assert.ok(!/AST-|PJM-|ITM-|LOK-/.test(json), 'biji ' + biji + ': id baris ikut keluar');

    const namaLokasiPublik = lokasi.filter((x) => x.publik).map((x) => x.nama_lokasi);
    for (const t of hasil) {
      assert.deepEqual(Object.keys(t).sort(), ENAM_KUNCI, 'biji ' + biji);
      assert.equal(typeof t.nama_lokasi, 'string');
      assert.equal(typeof t.jenis_lokasi, 'string');
      assert.equal(typeof t.kecamatan, 'string');
      assert.ok(Number.isFinite(t.lat) && t.lat >= -4.5 && t.lat <= -1.0, 'lat ' + t.lat);
      assert.ok(Number.isFinite(t.lng) && t.lng >= 114.0 && t.lng <= 117.0, 'lng ' + t.lng);
      assert.ok(Number.isFinite(t.total_unit) && t.total_unit > 0, 'total ' + t.total_unit);
      assert.ok(g.SIPAKAT.JENIS_LOKASI.indexOf(t.jenis_lokasi) !== -1);
      assert.ok(t.kecamatan === '' || kecamatan.indexOf(t.kecamatan) !== -1);
      if (t.jenis_lokasi === 'Titik Dukungan' && t.nama_lokasi.indexOf('Dukungan peralatan') === 0) {
        const sisa = t.nama_lokasi.slice('Dukungan peralatan'.length).trim();
        assert.ok(sisa === '' || kejadian.indexOf(sisa) !== -1, t.nama_lokasi);
      } else {
        assert.ok(namaLokasiPublik.indexOf(t.nama_lokasi) !== -1, t.nama_lokasi);
      }
    }
    // Objek keluaran bukan objek masukan.
    for (const t of mentah) {
      assert.ok(lokasi.indexOf(t) === -1 && pinjamList.indexOf(t) === -1);
    }
  }
});

// ---------- ringkasanPublik ----------

test('ringkasanPublik: jumlah titik dan total unit', () => {
  assert.deepEqual(polos(g.ringkasanPublik([{ total_unit: 3 }, { total_unit: 4.5 }, { total_unit: '2' }])),
    { jumlah_titik: 3, total_unit: 9.5 });
  assert.deepEqual(polos(g.ringkasanPublik([])), { jumlah_titik: 0, total_unit: 0 });
  assert.deepEqual(polos(g.ringkasanPublik()), { jumlah_titik: 0, total_unit: 0 });
  assert.deepEqual(polos(g.ringkasanPublik([{ total_unit: 'abc' }, null, { total_unit: -3 }])),
    { jumlah_titik: 3, total_unit: 0 });
  assert.deepEqual(Object.keys(polos(g.ringkasanPublik([]))).sort(), ['jumlah_titik', 'total_unit']);
});

// ---------- Peta.gs: cache ----------

function tiruanCache(awal) {
  const isi = new Map(Object.entries(awal || {}));
  const catat = { get: [], put: [], remove: [] };
  const cache = {
    get(k) { catat.get.push(k); return isi.has(k) ? isi.get(k) : null; },
    put(k, v, detik) { catat.put.push([k, v, detik]); isi.set(k, v); },
    remove(k) { catat.remove.push(k); isi.delete(k); }
  };
  return { cache, isi, catat };
}

function muatPeta(opsi) {
  opsi = opsi || {};
  const tc = opsi.tc || tiruanCache(opsi.awal);
  const dibaca = [];
  const data = opsi.data || {
    LOKASI: [lok('LOK-1', { alamat: 'RAHASIA alamat', keterangan: 'RAHASIA keterangan' })],
    ASET: [aset('AST-1', 'LOK-1', 10, { nama_barang: 'RAHASIA pompa', merk: 'RAHASIA merk' })],
    PEMINJAMAN: [pinjam('PJM-1', { instansi_peminjam: 'RAHASIA desa', nama_pj: 'RAHASIA orang', telepon: 'RAHASIA 0812' })],
    PINJAM_ITEM: [item('PJM-1', 'AST-1', 4)]
  };
  const tiruan = Object.assign(tiruanUtilities(new Date('2026-12-19T04:05:06Z')), {
    CacheService: opsi.CacheService || { getScriptCache: () => tc.cache },
    repoGetAll_(kunci) {
      dibaca.push(kunci);
      if (!(kunci in data)) throw new Error('kunci tak dikenal: ' + kunci);
      return data[kunci];
    },
    console: { log() {}, warn() {}, error() {} }
  });
  const ctx = muatGs(['Config.gs', 'Agregasi.gs', 'Peta.gs'], tiruan);
  return { ctx, tc, dibaca };
}

const HARAP_PETA = {
  titik: [
    { nama_lokasi: 'Dukungan peralatan Karhutla', jenis_lokasi: 'Titik Dukungan', kecamatan: 'Gambut', lat: -3.4, lng: 114.7, total_unit: 4 },
    { nama_lokasi: 'Gudang LOK-1', jenis_lokasi: 'Gudang', kecamatan: 'Martapura', lat: -3.41, lng: 114.85, total_unit: 6 }
  ],
  ringkasan: { jumlah_titik: 2, total_unit: 10 },
  diperbarui: '2026-12-19T12:05:06'
};

test('petaDataPublik_: cache kosong, membaca empat sheet, menyimpan JSON dengan masa berlaku', () => {
  const { ctx, tc, dibaca } = muatPeta();
  const hasil = polos(ctx.petaDataPublik_());
  assert.deepEqual(hasil, HARAP_PETA);
  assert.deepEqual(dibaca.slice().sort(), ['ASET', 'LOKASI', 'PEMINJAMAN', 'PINJAM_ITEM']);
  assert.deepEqual(tc.catat.get, ['SIPAKAT_PETA_V2']);
  assert.equal(tc.catat.put.length, 1);
  const [kunci, nilai, detik] = tc.catat.put[0];
  assert.equal(kunci, 'SIPAKAT_PETA_V2');
  assert.equal(detik, 600);
  assert.equal(typeof nilai, 'string');
  assert.deepEqual(JSON.parse(nilai), HARAP_PETA);
  assert.ok(nilai.indexOf('RAHASIA') === -1);
  assert.deepEqual(Object.keys(hasil).sort(), ['diperbarui', 'ringkasan', 'titik']);
});

test('petaDataPublik_: cache berisi, dipakai tanpa membaca sheet', () => {
  const tersimpan = {
    titik: [{ nama_lokasi: 'Dari cache', jenis_lokasi: 'Gudang', kecamatan: 'Aranio', lat: -3.2, lng: 115.1, total_unit: 2 }],
    ringkasan: { jumlah_titik: 1, total_unit: 2 },
    diperbarui: '2026-12-19T11:00:00'
  };
  const { ctx, tc, dibaca } = muatPeta({ awal: { SIPAKAT_PETA_V2: JSON.stringify(tersimpan) } });
  assert.deepEqual(polos(ctx.petaDataPublik_()), tersimpan);
  assert.deepEqual(dibaca, []);
  assert.deepEqual(tc.catat.put, []);
});

test('petaDataPublik_: panggilan kedua memakai hasil panggilan pertama', () => {
  const { ctx, tc, dibaca } = muatPeta();
  const satu = polos(ctx.petaDataPublik_());
  const jumlahBaca = dibaca.length;
  const dua = polos(ctx.petaDataPublik_());
  assert.deepEqual(dua, satu);
  assert.equal(dibaca.length, jumlahBaca);
  assert.equal(tc.catat.put.length, 1);
});

test('petaDataPublik_: cache rusak atau berbentuk salah diabaikan dan dibangun ulang', () => {
  const rusak = ['{bukan json', '', 'null', '[]', '"teks"', '42', '{"titik":"x","ringkasan":{}}',
    '{"titik":[]}', '{"ringkasan":{"jumlah_titik":0,"total_unit":0}}', '{"titik":[],"ringkasan":null,"diperbarui":"x"}'];
  for (const teks of rusak) {
    const { ctx, tc, dibaca } = muatPeta({ awal: { SIPAKAT_PETA_V2: teks } });
    assert.deepEqual(polos(ctx.petaDataPublik_()), HARAP_PETA, teks);
    assert.equal(dibaca.length, 4, teks);
    assert.equal(tc.catat.put.length, 1, teks);
    assert.deepEqual(JSON.parse(tc.isi.get('SIPAKAT_PETA_V2')), HARAP_PETA, teks);
  }
});

test('petaDataPublik_: hasil di atas kira-kira 90 KB tidak disimpan ke cache', () => {
  const lokasi = [];
  const asetBanyak = [];
  for (let n = 0; n < 900; n++) {
    lokasi.push(lok('LOK-' + n, { nama_lokasi: 'Pos lapangan bernama panjang sekali nomor ' + n + ' ' + 'x'.repeat(80) }));
    asetBanyak.push(aset('AST-' + n, 'LOK-' + n, 1));
  }
  const { ctx, tc } = muatPeta({ data: { LOKASI: lokasi, ASET: asetBanyak, PEMINJAMAN: [], PINJAM_ITEM: [] } });
  const hasil = ctx.petaDataPublik_();
  assert.equal(hasil.titik.length, 900);
  assert.ok(JSON.stringify(hasil).length > 100 * 1024);
  assert.deepEqual(tc.catat.put, []);

  // Nama berhuruf non-ASCII: dihitung dalam byte UTF-8, bukan jumlah karakter.
  const lebar = [];
  const asetLebar = [];
  for (let n = 0; n < 300; n++) {
    lebar.push(lok('LOK-' + n, { nama_lokasi: 'Pos ' + n + ' ' + '\u00e9\u00e9\u00e9\u4e2d'.repeat(30) }));
    asetLebar.push(aset('AST-' + n, 'LOK-' + n, 1));
  }
  const dua = muatPeta({ data: { LOKASI: lebar, ASET: asetLebar, PEMINJAMAN: [], PINJAM_ITEM: [] } });
  const hasilLebar = dua.ctx.petaDataPublik_();
  const teks = JSON.stringify(hasilLebar);
  assert.ok(teks.length < 90 * 1024 && Buffer.byteLength(teks, 'utf8') > 90 * 1024, 'fixture: ' + teks.length);
  assert.deepEqual(dua.tc.catat.put, []);
});

test('petaDataPublik_: CacheService yang gagal tidak menggagalkan peta', () => {
  const gagal = { getScriptCache() { return { get() { throw new Error('cache mati'); }, put() { throw new Error('cache mati'); }, remove() { throw new Error('cache mati'); } }; } };
  const { ctx } = muatPeta({ CacheService: gagal });
  assert.deepEqual(polos(ctx.petaDataPublik_()), HARAP_PETA);
  const tanpaLayanan = { getScriptCache() { throw new Error('layanan mati'); } };
  assert.deepEqual(polos(muatPeta({ CacheService: tanpaLayanan }).ctx.petaDataPublik_()), HARAP_PETA);
});

test('petaHapusCache_: menghapus kunci peta dan tidak pernah melempar', () => {
  const { ctx, tc } = muatPeta({ awal: { SIPAKAT_PETA_V2: '{"x":1}', LAIN: 'tetap' } });
  ctx.petaHapusCache_();
  assert.deepEqual(tc.catat.remove, ['SIPAKAT_PETA_V2']);
  assert.equal(tc.isi.has('SIPAKAT_PETA_V2'), false);
  assert.equal(tc.isi.get('LAIN'), 'tetap');

  const gagal = { getScriptCache() { return { remove() { throw new Error('cache mati'); } }; } };
  assert.doesNotThrow(() => muatPeta({ CacheService: gagal }).ctx.petaHapusCache_());
  const tanpaLayanan = { getScriptCache() { throw new Error('layanan mati'); } };
  assert.doesNotThrow(() => muatPeta({ CacheService: tanpaLayanan }).ctx.petaHapusCache_());
});

test('petaHapusCache_: setelah dihapus, peta dibangun ulang dari sheet', () => {
  const { ctx, dibaca } = muatPeta();
  ctx.petaDataPublik_();
  ctx.petaHapusCache_();
  ctx.petaDataPublik_();
  assert.equal(dibaca.length, 8);
});

test('berkas sumber: tanpa tanda pisah panjang dan tanpa fungsi global yang bisa dipanggil klien di Peta.gs', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { SRC } = require('./helpers/muatGs.js');
  for (const nama of ['Agregasi.gs', 'Peta.gs']) {
    const kode = fs.readFileSync(path.join(SRC, nama), 'utf8');
    assert.ok(kode.indexOf('\u2014') === -1, nama + ' memuat tanda pisah panjang');
  }
  const peta = fs.readFileSync(path.join(SRC, 'Peta.gs'), 'utf8');
  const fungsi = (peta.match(/^function\s+([A-Za-z0-9_]+)/gm) || []).map((s) => s.replace(/^function\s+/, ''));
  assert.ok(fungsi.length >= 2);
  for (const f of fungsi) assert.ok(/_$/.test(f), f + ' harus berakhiran _ (membaca data tanpa requireAdmin_)');
});
