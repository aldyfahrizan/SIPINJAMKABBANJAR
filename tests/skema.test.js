'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { muatGs } = require('./helpers/muatGs.js');

const g = muatGs(['Config.gs', 'Skema.gs']);
const S = g.SIPAKAT;
// Objek dari konteks vm punya prototipe lain; samakan dulu sebelum deepStrictEqual.
const polos = (x) => JSON.parse(JSON.stringify(x));

const PP = 'Pinjam Pakai';
const PS = 'Penggunaan Sementara';
const PDO = 'Penempatan Dukungan Operasional';

test('skemaDaftarKategori: semua kategori, skema berupa nilai SKEMA', () => {
  const daftar = polos(g.skemaDaftarKategori());
  assert.deepEqual(daftar.map((k) => [k.kunci, k.skema]), [
    ['PUSAT', PP], ['PEMDA_LAIN', PP], ['OPD_BANJAR', PS], ['DESA', PDO], ['MASYARAKAT', PDO], ['BADAN_USAHA', '']
  ]);
  for (const k of daftar) {
    assert.equal(k.label, S.KATEGORI_PEMINJAM[k.kunci].label);
    assert.deepEqual(Object.keys(k), ['kunci', 'label', 'skema']);
  }
});

test('skemaTentukan: tiap kategori dengan nama yang wajar', () => {
  const kasus = [
    ['PUSAT', 'Balai Pengendalian Perubahan Iklim, Manggala Agni Daops Banjar', PP, true],
    ['PEMDA_LAIN', 'BPBD Kabupaten Tapin', PP, true],
    ['OPD_BANJAR', 'Dinas Lingkungan Hidup Kabupaten Banjar', PS, true],
    ['OPD_BANJAR', 'Kecamatan Gambut', PS, true],
    ['OPD_BANJAR', 'Kelurahan Keraton', PS, true],
    ['DESA', 'Pemerintah Desa Contoh', PDO, true],
    ['MASYARAKAT', 'Masyarakat Peduli Api Desa Contoh', PDO, true],
    ['OPD_BANJAR', '', PS, true],
    ['PUSAT', undefined, PP, true]
  ];
  for (const [kategori, instansi, skema, dilayani] of kasus) {
    const h = g.skemaTentukan(kategori, instansi);
    assert.deepEqual(Object.keys(h), ['skema', 'dilayani', 'alasan', 'perlu_verifikasi', 'catatan'], kategori);
    assert.equal(h.skema, skema, kategori + ' | ' + instansi);
    assert.equal(h.dilayani, dilayani);
    assert.equal(h.perlu_verifikasi, false, kategori + ' | ' + instansi);
    assert.equal(h.catatan, '');
    assert.ok(h.alasan.length > 20);
  }
});

test('skemaTentukan: alasan memuat dasar hukum skema', () => {
  const pp = g.skemaTentukan('PUSAT', 'BNPB').alasan;
  assert.match(pp, /PP 27\/2014 jo\. PP 28\/2020 Pasal 30 ayat \(1\)/);
  assert.match(pp, /Perda Kabupaten Banjar 6\/2020 Pasal 48 ayat \(1\)/);
  assert.equal(g.skemaTentukan('PEMDA_LAIN', 'BPBD Kabupaten Tapin').alasan, pp);
  const ps = g.skemaTentukan('OPD_BANJAR', 'Dinas Sosial Kabupaten Banjar').alasan;
  assert.match(ps, /penggunaan sementara/i);
  assert.match(ps, /Permendagri 19\/2016 Pasal 61/);
  const pdo = g.skemaTentukan('DESA', 'Pemerintah Desa Contoh').alasan;
  assert.match(pdo, /dikuasai, dioperasikan, dan diawasi petugas BPBD/);
  assert.equal(g.skemaTentukan('MASYARAKAT', 'Relawan Contoh').alasan, pdo);
});

test('skemaTentukan: badan usaha tidak dilayani', () => {
  const h = polos(g.skemaTentukan('BADAN_USAHA', 'PT Contoh'));
  assert.equal(h.skema, '');
  assert.equal(h.dilayani, false);
  assert.equal(h.perlu_verifikasi, false);
  assert.match(h.alasan, /pemanfaatan/);
  assert.match(h.alasan, /sewa/);
  assert.match(h.alasan, /Pengelola Barang/);
  assert.match(h.alasan, /bukan melalui portal ini/);
});

test('skemaTentukan: kategori tidak dikenal', () => {
  for (const kategori of ['', 'TIDAK_ADA', 'opd_banjar', undefined, null, 42, {}, 'constructor', '__proto__', 'toString']) {
    const h = polos(g.skemaTentukan(kategori, 'Apa saja'));
    assert.equal(h.skema, '', String(kategori));
    assert.equal(h.dilayani, false);
    assert.equal(h.perlu_verifikasi, true);
    assert.equal(typeof h.alasan, 'string');
    assert.equal(h.catatan, '');
  }
});

test('skemaTentukan: OPD_BANJAR dengan nama daerah lain perlu verifikasi', () => {
  const kasus = [
    'Dinas Kehutanan Kabupaten Tapin',
    'BPBD KABUPATEN TANAH LAUT',
    'bpbd kab. barito kuala',
    'Dinas Pemadam Kebakaran Kota Banjarbaru',
    'BPBD Banjarbaru',
    'BPBD Kota Banjar Baru',
    'Damkar Banjarmasin',
    'BPBD Provinsi Kalimantan Selatan',
    'Dinas Kehutanan Provinsi',
    'Dishut Kalimantan Selatan',
    'BPBD Prov. Kalsel',
    'BPBD Kota Banjar',
    'BPBD Kabupaten Banjarnegara',
    'Pemkab Tapin',
    'Pemkot Banjarbaru'
  ];
  for (const instansi of kasus) {
    const h = g.skemaTentukan('OPD_BANJAR', instansi);
    assert.equal(h.perlu_verifikasi, true, instansi);
    assert.equal(h.skema, PS, instansi);
    assert.equal(h.dilayani, true);
    assert.match(h.catatan, /Pemerintah daerah lain/, instansi);
  }
});

test('skemaTentukan: OPD_BANJAR dengan nama instansi pusat perlu verifikasi', () => {
  const kasus = [
    'Kementerian Kehutanan', 'BNPB', 'TNI AD', 'Polri', 'Polres Banjar', 'Polda Kalsel', 'Kodim 1006/Banjar',
    'Korem 101/Antasari', 'Manggala Agni Daops Banjar', 'Balai KLHK', 'Basarnas Banjarmasin', 'Stasiun BMKG',
    'Polsek Gambut', 'Koramil Martapura', 'kodim 1006 banjar'
  ];
  for (const instansi of kasus) {
    const h = g.skemaTentukan('OPD_BANJAR', instansi);
    assert.equal(h.perlu_verifikasi, true, instansi);
    assert.equal(h.skema, PS);
    assert.match(h.catatan, /Instansi pemerintah pusat/, instansi);
  }
});

test('skemaTentukan: OPD_BANJAR yang benar tidak ditandai', () => {
  const kasus = [
    'Dinas PUPR Kabupaten Banjar',
    'DINAS KESEHATAN KAB. BANJAR',
    'Pemkab Banjar',
    'Sekretariat Daerah Kabupaten Banjar',
    'Kecamatan Martapura Kota',
    'Kecamatan Beruntung Baru',
    'Dinas Pertanian',
    // kata pendek hanya cocok sebagai kata utuh
    'Dinas Ketahanan Pangan dan Pertanian Kabupaten Banjar',
    'Satpol PP Kabupaten Banjar',
    'BPKPAD Kabupaten Banjar'
  ];
  for (const instansi of kasus) {
    const h = g.skemaTentukan('OPD_BANJAR', instansi);
    assert.equal(h.perlu_verifikasi, false, instansi);
    assert.equal(h.catatan, '', instansi);
  }
});

test('skemaTentukan: PUSAT/PEMDA_LAIN dengan nama desa atau kelompok masyarakat perlu verifikasi', () => {
  const kasus = [
    ['Desa Contoh Kecamatan Gambut', /Pemerintah desa/],
    ['Pemerintah Desa Contoh', /Pemerintah desa/],
    ['Pambakal Contoh', /Pemerintah desa/],
    ['Kelurahan Contoh', /Perangkat daerah Pemkab Banjar/],
    ['Panitia Haul Contoh', /Kelompok masyarakat/],
    ['Yayasan Contoh', /Kelompok masyarakat/],
    ['Masyarakat Peduli Api Contoh', /Kelompok masyarakat/],
    ['MPA Contoh', /Kelompok masyarakat/],
    ['Relawan Contoh', /Kelompok masyarakat/],
    ['BPK Contoh', /Kelompok masyarakat/],
    ['PMK Contoh', /Kelompok masyarakat/],
    ['Karang Taruna Contoh', /Kelompok masyarakat/],
    ['Pengurus Masjid Contoh', /Kelompok masyarakat/],
    ['Majelis Taklim Contoh', /Kelompok masyarakat/],
    ['YAYASAN CONTOH', /Kelompok masyarakat/]
  ];
  for (const kategori of ['PUSAT', 'PEMDA_LAIN']) {
    for (const [instansi, pola] of kasus) {
      const h = g.skemaTentukan(kategori, instansi);
      assert.equal(h.perlu_verifikasi, true, kategori + ' | ' + instansi);
      assert.equal(h.skema, PP);
      assert.equal(h.dilayani, true);
      assert.match(h.catatan, pola, instansi);
    }
  }
});

test('skemaTentukan: PUSAT/PEMDA_LAIN yang wajar tidak ditandai; DESA/MASYARAKAT tidak diuji silang', () => {
  const kasus = [
    ['PUSAT', 'Kementerian Kehutanan'],
    ['PUSAT', 'Kodim 1006/Banjar'],
    ['PUSAT', 'BNPB'],
    ['PEMDA_LAIN', 'BPBD Kota Banjarbaru'],
    ['PEMDA_LAIN', 'BPBD Provinsi Kalimantan Selatan'],
    // 'mpa', 'bpk', 'pmk' hanya sebagai kata utuh
    ['PEMDA_LAIN', 'BPKAD Kabupaten Tapin'],
    ['PEMDA_LAIN', 'Dinas Kesehatan Kabupaten Kampar'],
    ['DESA', 'Kementerian Kehutanan'],
    ['DESA', 'BPBD Kabupaten Tapin'],
    ['MASYARAKAT', 'Polres Banjar'],
    ['MASYARAKAT', 'Dinas Sosial Kota Banjarmasin']
  ];
  for (const [kategori, instansi] of kasus) {
    const h = g.skemaTentukan(kategori, instansi);
    assert.equal(h.perlu_verifikasi, false, kategori + ' | ' + instansi);
    assert.equal(h.catatan, '');
  }
});

function ringkas(syarat) {
  return polos(syarat).dokumen.map((d) => [d.jenis_dok, d.wajib, d.tahap]);
}

test('skemaSyarat: Pinjam Pakai', () => {
  const s = polos(g.skemaSyarat(PP, 30));
  assert.deepEqual(Object.keys(s), ['dokumen', 'penandatangan', 'batas_hari', 'peringatan']);
  assert.deepEqual(ringkas(s), [
    ['', true, 'sebelum_serah'],
    ['', true, 'sebelum_serah'],
    ['PERJANJIAN_PINJAM_PAKAI', true, 'sebelum_serah'],
    ['BAST', true, 'saat_serah'],
    ['BA_PENGEMBALIAN', true, 'saat_kembali']
  ]);
  assert.match(s.dokumen[0].label, /Surat permohonan/);
  assert.match(s.dokumen[1].label, /Persetujuan Bupati/);
  assert.match(s.dokumen[1].label, /Permendagri 19\/2016 Pasal 153 ayat \(3\)/);
  assert.equal(s.dokumen[2].label, 'Perjanjian Pinjam Pakai');
  assert.equal(s.dokumen[3].label, 'Berita Acara Serah Terima');
  assert.equal(s.dokumen[4].label, 'Berita Acara Pengembalian');
  assert.equal(s.penandatangan.length, 2);
  assert.match(s.penandatangan[0], /Pengelola Barang/);
  assert.match(s.penandatangan[0], /Sekretaris Daerah/);
  assert.equal(s.batas_hari, 1826);
  assert.deepEqual(s.peringatan, []);
});

test('skemaSyarat: Pinjam Pakai melewati batas memberi peringatan', () => {
  assert.deepEqual(polos(g.skemaSyarat(PP, 1826).peringatan), []);
  const lewat = polos(g.skemaSyarat(PP, 1827));
  assert.equal(lewat.peringatan.length, 1);
  assert.match(lewat.peringatan[0], /1827/);
  assert.match(lewat.peringatan[0], /1826/);
  assert.equal(lewat.dokumen.length, 5);
});

test('skemaSyarat: Penggunaan Sementara dan batas 180 hari', () => {
  const pendek = polos(g.skemaSyarat(PS, 179));
  assert.deepEqual(ringkas(pendek), [
    ['', true, 'sebelum_serah'],
    ['KESEPAKATAN_PENGGUNAAN_SEMENTARA', true, 'sebelum_serah'],
    ['BAST', true, 'saat_serah'],
    ['BA_PENGEMBALIAN', true, 'saat_kembali']
  ]);
  assert.equal(pendek.dokumen[1].label, 'Kesepakatan Penggunaan Sementara');
  assert.equal(pendek.batas_hari, 180);
  assert.deepEqual(pendek.peringatan, []);
  assert.equal(pendek.penandatangan.length, 2);

  for (const lama of [180, 181, 400]) {
    const panjang = polos(g.skemaSyarat(PS, lama));
    assert.equal(panjang.dokumen.length, 5, String(lama));
    const persetujuan = panjang.dokumen.filter((d) => /Persetujuan Bupati/.test(d.label));
    assert.deepEqual(persetujuan.map((d) => [d.jenis_dok, d.wajib, d.tahap]), [['', true, 'sebelum_serah']]);
    assert.equal(panjang.peringatan.length, 1);
    assert.match(panjang.peringatan[0], /6 bulan atau lebih/);
    assert.match(panjang.peringatan[0], /persetujuan Bupati/);
    assert.match(panjang.peringatan[0], /Permendagri 19\/2016 Pasal 61 ayat \(3\)/);
    assert.equal(panjang.batas_hari, 180);
  }
});

test('skemaSyarat: Penempatan Dukungan Operasional', () => {
  const s = polos(g.skemaSyarat(PDO, 30));
  assert.deepEqual(ringkas(s), [
    ['', true, 'sebelum_serah'],
    ['BA_PENEMPATAN', true, 'saat_serah'],
    ['SURAT_PERNYATAAN', true, 'saat_serah'],
    ['BA_PENGEMBALIAN', true, 'saat_kembali']
  ]);
  assert.equal(s.dokumen[1].label, 'Berita Acara Penempatan');
  assert.equal(s.dokumen[2].label, 'Surat Pernyataan Penerima Dukungan');
  assert.equal(s.batas_hari, 30);
  assert.deepEqual(s.peringatan, []);
  assert.ok(s.penandatangan.length >= 2);

  const lewat = polos(g.skemaSyarat(PDO, 31));
  assert.equal(lewat.peringatan.length, 1);
  assert.match(lewat.peringatan[0], /30 hari/);
  assert.match(lewat.peringatan[0], /kebijakan internal/);
  assert.match(lewat.peringatan[0], /usulan/);
});

test('skemaSyarat: opsi.maksHariPenempatan', () => {
  const kasus = [
    [{ maksHariPenempatan: 14 }, 14, 15, 1],
    [{ maksHariPenempatan: '14' }, 14, 14, 0],
    [{ maksHariPenempatan: 60 }, 60, 45, 0],
    [{ maksHariPenempatan: '' }, 30, 31, 1],
    [{ maksHariPenempatan: 0 }, 30, 30, 0],
    [{ maksHariPenempatan: -5 }, 30, 30, 0],
    [{ maksHariPenempatan: 'abc' }, 30, 30, 0],
    [{}, 30, 30, 0],
    [undefined, 30, 30, 0],
    [null, 30, 30, 0]
  ];
  for (const [opsi, batas, lama, nPeringatan] of kasus) {
    const s = g.skemaSyarat(PDO, lama, opsi);
    assert.equal(s.batas_hari, batas, JSON.stringify(opsi));
    assert.equal(s.peringatan.length, nPeringatan, JSON.stringify(opsi));
  }
  // opsi tidak memengaruhi skema lain
  assert.equal(g.skemaSyarat(PP, 10, { maksHariPenempatan: 14 }).batas_hari, 1826);
  assert.equal(g.skemaSyarat(PS, 10, { maksHariPenempatan: 14 }).batas_hari, 180);
});

test('skemaSyarat: tidak pernah melempar', () => {
  for (const skema of ['', 'Sewa', undefined, null, 42, 'PINJAM_PAKAI']) {
    const s = polos(g.skemaSyarat(skema, 10));
    assert.deepEqual(s.dokumen, [], String(skema));
    assert.deepEqual(s.penandatangan, []);
    assert.equal(s.batas_hari, 0);
    assert.equal(s.peringatan.length, 1);
  }
  for (const lama of [undefined, null, '', 'abc', -5, NaN]) {
    for (const skema of [PP, PS, PDO]) {
      const s = polos(g.skemaSyarat(skema, lama));
      assert.deepEqual(s.peringatan, [], skema + ' ' + String(lama));
    }
  }
  assert.equal(g.skemaSyarat(PS, '180').peringatan.length, 1);
});

test('skemaSyarat: label dokumen sistem selalu dari JENIS_DOK', () => {
  for (const skema of [PP, PS, PDO]) {
    for (const d of polos(g.skemaSyarat(skema, 400)).dokumen) {
      if (d.jenis_dok) assert.equal(d.label, S.JENIS_DOK[d.jenis_dok], d.jenis_dok);
      assert.ok(['sebelum_serah', 'saat_serah', 'saat_kembali'].includes(d.tahap));
      assert.ok(d.label.length > 0);
    }
  }
});

test('skemaInfo: tanpa DASAR_HUKUM', () => {
  assert.equal(typeof g.DASAR_HUKUM, 'undefined');
  assert.deepEqual(polos(g.skemaInfo(PP)), { judul: PP, ringkas: '', dasar: [] });
  assert.deepEqual(polos(g.skemaInfo('')), { judul: '', ringkas: '', dasar: [] });
  assert.deepEqual(polos(g.skemaInfo(undefined)), { judul: '', ringkas: '', dasar: [] });
});

test('skemaInfo: membaca DASAR_HUKUM bila ada', () => {
  const butir = { peraturan: 'CONTOH', pasal: 'Pasal X', isi: 'isi contoh', status: 'V' };
  const g2 = muatGs(['Config.gs', 'Skema.gs'], {
    DASAR_HUKUM: {
      'Pinjam Pakai': { judul: 'Judul contoh', ringkas: 'Ringkas contoh', dasar: [butir] },
      'Penggunaan Sementara': { judul: 'Tanpa dasar' },
      umum: [butir]
    }
  });
  assert.deepEqual(polos(g2.skemaInfo(PP)), { judul: 'Judul contoh', ringkas: 'Ringkas contoh', dasar: [butir] });
  assert.deepEqual(polos(g2.skemaInfo(PS)), { judul: 'Tanpa dasar', ringkas: '', dasar: [] });
  assert.deepEqual(polos(g2.skemaInfo(PDO)), { judul: PDO, ringkas: '', dasar: [] });
  // hanya nilai SKEMA yang dibaca
  assert.deepEqual(polos(g2.skemaInfo('umum')), { judul: 'umum', ringkas: '', dasar: [] });
  assert.deepEqual(polos(g2.skemaInfo('constructor')), { judul: 'constructor', ringkas: '', dasar: [] });
});
