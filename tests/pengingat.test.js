'use strict';
// Tes S7: pengingat jatuh tempo dan notifikasi email (src/Pengingat.gs).
// Hanya memuat Config.gs + Pengingat.gs; semua yang lain tiruan tulisan tangan.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { muatGs, tiruanUtilities } = require('./helpers/muatGs.js');

const HARI_INI = '2026-12-19';
const polos = (x) => JSON.parse(JSON.stringify(x));

/** Nilai penanda yang TIDAK boleh muncul di email mana pun. */
const RAHASIA = {
  pin: '481516',
  pin_hash: 'HASHRAHASIA0123456789abcdef',
  telepon: '080000000002',
  nip_pj: '000000000000000002',
  email: 'pemohon@desa-contoh.id',
  catatan: 'CATATAN-INTERNAL-JANGAN-BOCOR',
  catatan_tindak_lanjut: 'TINDAK-LANJUT-INTERNAL-JANGAN-BOCOR'
};

const KONTEKS = {
  nama_instansi: 'BPBD Kabupaten Banjar',
  kontak_publik: 'Posko BPBD (CONTOH kontak publik)',
  url_portal: 'https://script.google.com/macros/s/CONTOH/exec'
};

function pinjam(tambahan) {
  return Object.assign({
    id: 'PJM-000001',
    kode_tiket: 'SPK-2612-ABCDE',
    pin_hash: RAHASIA.pin_hash,
    sumber: 'Portal',
    status: 'Diserahkan',
    skema: 'Penempatan Dukungan Operasional',
    kategori_peminjam: 'DESA',
    instansi_peminjam: 'Pemerintah Desa CONTOH',
    nama_pj: 'Penanggung Jawab CONTOH',
    nip_pj: RAHASIA.nip_pj,
    telepon: RAHASIA.telepon,
    email: RAHASIA.email,
    keperluan: 'Pemadaman lahan gambut CONTOH',
    jenis_kejadian: 'Karhutla',
    tanggal_mulai: '2026-12-10',
    tanggal_selesai: '2026-12-22',
    tanggal_serah: '2026-12-10',
    tanggal_kembali: '',
    alasan_tolak: '',
    catatan: RAHASIA.catatan,
    catatan_tindak_lanjut: RAHASIA.catatan_tindak_lanjut,
    tindak_lanjut: '',
    pengingat_terakhir: ''
  }, tambahan || {});
}

/** Konteks .gs dengan tiruan API Google dan Repo; `catat` merekam semua efek samping. */
function buat(opsi) {
  const o = Object.assign({
    emailAktif: 'admin@contoh.go.id',
    pemilik: 'admin@contoh.go.id',
    daftarPinjam: [],
    daftarItem: [],
    pengaturan: { EMAIL_ADMIN: 'gudang@contoh.go.id', HARI_PENGINGAT: '3',
      NAMA_INSTANSI: KONTEKS.nama_instansi, KONTAK_PUBLIK: KONTEKS.kontak_publik },
    kuota: 100,
    pemicu: [],
    gagalKirim: null,
    repoRusak: false
  }, opsi || {});
  const catat = { surat: [], pembaruan: [], log: [], galat: [], peringatan: [], dalamKunci: false, kunci: 0 };
  const tiruan = Object.assign(tiruanUtilities(new Date('2026-12-19T02:00:00Z')), {
    console: {
      log() {},
      warn(m) { catat.peringatan.push(String(m)); },
      error(m) { catat.galat.push(String(m)); }
    },
    Session: {
      getActiveUser: () => ({ getEmail: () => o.emailAktif }),
      getEffectiveUser: () => ({ getEmail: () => o.pemilik })
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => '' }) },
    ScriptApp: {
      EventType: { CLOCK: 'CLOCK', ON_OPEN: 'ON_OPEN' },
      getProjectTriggers: () => o.pemicu.map((p) => ({
        getUniqueId: () => p.id,
        getHandlerFunction: () => p.fungsi,
        getEventType: () => p.jenis
      })),
      getService: () => ({ getUrl: () => KONTEKS.url_portal })
    },
    MailApp: {
      getRemainingDailyQuota: () => o.kuota,
      sendEmail(surat) {
        if (o.gagalKirim && o.gagalKirim(surat)) throw new Error('Invalid email: ' + surat.to);
        o.kuota -= 1;
        catat.surat.push(surat);
      }
    },
    repoGetAll_(kunci) {
      if (o.repoRusak) throw new Error('Sheet tidak ditemukan');
      if (kunci === 'PEMINJAMAN') return o.daftarPinjam;
      if (kunci === 'PINJAM_ITEM') return o.daftarItem;
      throw new Error('repoGetAll_ tak terduga: ' + kunci);
    },
    repoUpdate_(kunci, id, patch) {
      assert.equal(kunci, 'PEMINJAMAN');
      assert.equal(catat.dalamKunci, true, 'repoUpdate_ harus di dalam repoWithLock_');
      catat.pembaruan.push({ id, patch });
      const baris = o.daftarPinjam.find((p) => p.id === id);
      Object.assign(baris, patch);
      return baris;
    },
    repoWithLock_(fn) {
      catat.kunci += 1;
      catat.dalamKunci = true;
      try { return fn(); } finally { catat.dalamKunci = false; }
    },
    logAksi_(aksi, entitas, id, ringkasan) { catat.log.push({ aksi, entitas, id, ringkasan }); },
    pengaturanGet_(kunci, bawaan) {
      return Object.prototype.hasOwnProperty.call(o.pengaturan, kunci) ? o.pengaturan[kunci] : bawaan;
    },
    getSpreadsheet_: () => ({ getUrl: () => 'https://docs.google.com/spreadsheets/d/CONTOH/edit' })
  });
  const g = muatGs(['Config.gs', 'Pengingat.gs'], tiruan);
  return { g, catat, o };
}

const murni = buat().g;

function tanpaRahasia(pesan, label) {
  const teks = pesan.subjek + '\n' + pesan.isi;
  for (const [nama, nilai] of Object.entries(RAHASIA)) {
    assert.equal(teks.includes(nilai), false, `${label}: memuat ${nama}`);
  }
  assert.equal(teks.includes('Penanggung Jawab CONTOH'), false, `${label}: memuat nama_pj`);
  assert.equal(teks.includes('\u2014'), false, `${label}: memuat em dash`);
  assert.equal(/[\r\n]/.test(pesan.subjek), false, `${label}: subjek lebih dari satu baris`);
  assert.ok(pesan.subjek.startsWith('[SIPAKAT] '), `${label}: awalan subjek`);
}

// ---------------------------------------------------------------- pengingatHitung

test('pengingatHitung: tabel tanggal untuk barang yang berada di luar', () => {
  const tabel = [
    // [tanggal_selesai, jenis yang diharapkan | null, hari]
    ['2026-12-23', null],
    ['2026-12-22', 'AKAN_JATUH_TEMPO', 3],
    ['2026-12-21', null],
    ['2026-12-20', null],
    ['2026-12-19', 'JATUH_TEMPO', 0],
    ['2026-12-18', 'TERLAMBAT', 1],
    ['2026-12-17', null],
    ['2026-12-16', 'TERLAMBAT', 3],
    ['2026-12-15', null],
    ['2026-12-14', null],
    ['2026-12-13', null],
    ['2026-12-12', 'TERLAMBAT', 7],
    ['2026-12-11', null],
    ['2026-12-06', null],
    ['2026-12-05', 'TERLAMBAT', 14],
    ['2026-12-04', null],
    ['2026-11-28', 'TERLAMBAT', 21],
    ['2026-11-21', 'TERLAMBAT', 28]
  ];
  for (const status of ['Diserahkan', 'Kembali Sebagian']) {
    for (const [selesai, jenis, hari] of tabel) {
      const hasil = polos(murni.pengingatHitung([pinjam({ status, tanggal_selesai: selesai })], HARI_INI, 3));
      const harap = jenis ? [{ pinjam_id: 'PJM-000001', jenis, hari }] : [];
      assert.deepEqual(hasil, harap, `${status} selesai ${selesai}`);
    }
  }
});

test('pengingatHitung: melintasi batas bulan dan tahun', () => {
  const a = polos(murni.pengingatHitung([pinjam({ tanggal_selesai: '2026-12-31' })], '2027-01-01', 3));
  assert.deepEqual(a, [{ pinjam_id: 'PJM-000001', jenis: 'TERLAMBAT', hari: 1 }]);
  const b = polos(murni.pengingatHitung([pinjam({ tanggal_selesai: '2027-01-01' })], '2026-12-29', 3));
  assert.deepEqual(b, [{ pinjam_id: 'PJM-000001', jenis: 'AKAN_JATUH_TEMPO', hari: 3 }]);
  const c = polos(murni.pengingatHitung([pinjam({ tanggal_selesai: '2028-02-29' })], '2028-03-01', 3));
  assert.deepEqual(c, [{ pinjam_id: 'PJM-000001', jenis: 'TERLAMBAT', hari: 1 }]);
});

test('pengingatHitung: hariSebelum mengikuti pengaturan; 0 tidak menggandakan JATUH_TEMPO', () => {
  const tujuh = polos(murni.pengingatHitung([pinjam({ tanggal_selesai: '2026-12-26' })], HARI_INI, 7));
  assert.deepEqual(tujuh, [{ pinjam_id: 'PJM-000001', jenis: 'AKAN_JATUH_TEMPO', hari: 7 }]);
  const nol = polos(murni.pengingatHitung([pinjam({ tanggal_selesai: HARI_INI })], HARI_INI, 0));
  assert.deepEqual(nol, [{ pinjam_id: 'PJM-000001', jenis: 'JATUH_TEMPO', hari: 0 }]);
});

test('pengingatHitung: status selain di luar gudang diabaikan untuk jatuh tempo', () => {
  for (const status of ['Diajukan', 'Diverifikasi', 'Selesai', 'Ditolak', 'Dibatalkan']) {
    for (const selesai of ['2026-12-22', '2026-12-19', '2026-12-18']) {
      const hasil = murni.pengingatHitung(
        [pinjam({ status, tanggal_selesai: selesai, tanggal_mulai: '2026-12-01', tanggal_serah: '' })], HARI_INI, 3);
      assert.equal(hasil.length, 0, `${status} ${selesai}`);
    }
  }
  // Disetujui yang periodenya belum mulai juga diam.
  const belum = murni.pengingatHitung(
    [pinjam({ status: 'Disetujui', tanggal_mulai: '2026-12-20', tanggal_selesai: '2026-12-22', tanggal_serah: '' })],
    HARI_INI, 3);
  assert.equal(belum.length, 0);
});

test('pengingatHitung: tanggal_selesai kosong atau rusak dilewati, tanggal berwaktu tetap terbaca', () => {
  assert.equal(murni.pengingatHitung([pinjam({ tanggal_selesai: '' })], HARI_INI, 3).length, 0);
  assert.equal(murni.pengingatHitung([pinjam({ tanggal_selesai: 'besok' })], HARI_INI, 3).length, 0);
  assert.equal(murni.pengingatHitung([pinjam({ tanggal_selesai: null })], HARI_INI, 3).length, 0);
  const berwaktu = polos(murni.pengingatHitung([pinjam({ tanggal_selesai: '2026-12-19T00:00:00' })], HARI_INI, 3));
  assert.deepEqual(berwaktu, [{ pinjam_id: 'PJM-000001', jenis: 'JATUH_TEMPO', hari: 0 }]);
  assert.equal(murni.pengingatHitung(null, HARI_INI, 3).length, 0);
});

test('pengingatHitung: pengingat_terakhir yang sama hari dan jenis dilewati', () => {
  const sudah = pinjam({ tanggal_selesai: HARI_INI, pengingat_terakhir: HARI_INI + '|JATUH_TEMPO' });
  assert.equal(murni.pengingatHitung([sudah], HARI_INI, 3).length, 0);
  const kemarin = pinjam({ tanggal_selesai: HARI_INI, pengingat_terakhir: '2026-12-18|JATUH_TEMPO' });
  assert.equal(murni.pengingatHitung([kemarin], HARI_INI, 3).length, 1);
  const jenisLain = pinjam({ tanggal_selesai: HARI_INI, pengingat_terakhir: HARI_INI + '|AKAN_JATUH_TEMPO' });
  assert.equal(murni.pengingatHitung([jenisLain], HARI_INI, 3).length, 1);
  const terlambat = pinjam({ tanggal_selesai: '2026-12-18', pengingat_terakhir: HARI_INI + '|TERLAMBAT' });
  assert.equal(murni.pengingatHitung([terlambat], HARI_INI, 3).length, 0);
});

test('pengingatHitung: Disetujui yang sudah waktunya tetapi belum diserahkan', () => {
  const dasar = { status: 'Disetujui', tanggal_serah: '', tanggal_selesai: '2026-12-30' };
  const hariIni = polos(murni.pengingatHitung([pinjam(Object.assign({}, dasar, { tanggal_mulai: HARI_INI }))], HARI_INI, 3));
  assert.deepEqual(hariIni, [{ pinjam_id: 'PJM-000001', jenis: 'BELUM_DISERAHKAN', hari: 0 }]);
  const lewat = polos(murni.pengingatHitung([pinjam(Object.assign({}, dasar, { tanggal_mulai: '2026-12-15' }))], HARI_INI, 3));
  assert.deepEqual(lewat, [{ pinjam_id: 'PJM-000001', jenis: 'BELUM_DISERAHKAN', hari: 4 }]);
  const besok = murni.pengingatHitung([pinjam(Object.assign({}, dasar, { tanggal_mulai: '2026-12-20' }))], HARI_INI, 3);
  assert.equal(besok.length, 0);
  const sudahSerah = murni.pengingatHitung(
    [pinjam(Object.assign({}, dasar, { tanggal_mulai: '2026-12-15', tanggal_serah: '2026-12-15' }))], HARI_INI, 3);
  assert.equal(sudahSerah.length, 0);
  const sudahDiingatkan = murni.pengingatHitung(
    [pinjam(Object.assign({}, dasar, { tanggal_mulai: '2026-12-15', pengingat_terakhir: HARI_INI + '|BELUM_DISERAHKAN' }))],
    HARI_INI, 3);
  assert.equal(sudahDiingatkan.length, 0);
});

test('pengingatHitung: urutan mengikuti masukan dan satu peminjaman paling banyak satu pengingat', () => {
  const daftar = [
    pinjam({ id: 'PJM-000003', tanggal_selesai: '2026-12-18' }),
    pinjam({ id: 'PJM-000001', tanggal_selesai: '2026-12-22' }),
    pinjam({ id: 'PJM-000002', status: 'Selesai', tanggal_selesai: '2026-12-19' }),
    pinjam({ id: 'PJM-000004', status: 'Disetujui', tanggal_mulai: HARI_INI, tanggal_selesai: HARI_INI, tanggal_serah: '' })
  ];
  const hasil = polos(murni.pengingatHitung(daftar, HARI_INI, 3));
  assert.deepEqual(hasil.map((r) => r.pinjam_id + ':' + r.jenis),
    ['PJM-000003:TERLAMBAT', 'PJM-000001:AKAN_JATUH_TEMPO', 'PJM-000004:BELUM_DISERAHKAN']);
});

// ---------------------------------------------------------------- isi pesan

test('pengingatPesan: tiap jenis menyebut tiket, tanggal, langkah berikut, kontak; tanpa data sensitif', () => {
  const p = pinjam();
  const akan = murni.pengingatPesan('AKAN_JATUH_TEMPO', p, 3, KONTEKS);
  const tempo = murni.pengingatPesan('JATUH_TEMPO', p, 0, KONTEKS);
  const telat = murni.pengingatPesan('TERLAMBAT', p, 7, KONTEKS);
  const belum = murni.pengingatPesan('BELUM_DISERAHKAN', pinjam({ status: 'Disetujui', tanggal_serah: '' }), 2, KONTEKS);
  for (const [label, pesan] of Object.entries({ akan, tempo, telat, belum })) {
    tanpaRahasia(pesan, label);
    assert.ok(pesan.subjek.includes('SPK-2612-ABCDE'), label + ': kode tiket di subjek');
    assert.ok(pesan.isi.includes('SPK-2612-ABCDE'), label + ': kode tiket di isi');
    assert.ok(pesan.isi.includes(KONTEKS.nama_instansi), label + ': nama instansi');
  }
  for (const [label, pesan] of Object.entries({ akan, tempo, telat })) {
    assert.ok(pesan.isi.includes('22 Desember 2026'), label + ': tanggal selesai');
    assert.ok(pesan.isi.includes('10 Desember 2026'), label + ': tanggal mulai');
    assert.ok(pesan.isi.includes(KONTEKS.kontak_publik), label + ': kontak');
    assert.ok(pesan.isi.includes(KONTEKS.url_portal), label + ': portal');
    assert.ok(pesan.isi.includes('Pemerintah Desa CONTOH'), label + ': instansi');
  }
  assert.match(akan.isi, /3 hari lagi/);
  assert.match(akan.isi, /perpanjangan/i);
  assert.match(tempo.isi, /hari ini/i);
  assert.match(telat.isi, /terlambat 7 hari/i);
  assert.match(telat.subjek, /terlambat 7 hari/i);
  assert.match(belum.isi, /belum/i);
  assert.equal(new Set([akan.isi, tempo.isi, telat.isi, belum.isi]).size, 4);
});

test('pengingatPesan: konteks kosong tidak mengarang kontak atau tautan', () => {
  const pesan = murni.pengingatPesan('JATUH_TEMPO', pinjam(), 0, {});
  tanpaRahasia(pesan, 'konteks kosong');
  assert.equal(/undefined|null|https?:/.test(pesan.isi), false);
  assert.ok(pesan.isi.includes('BPBD Kabupaten Banjar'));
  const tanpaKonteks = murni.pengingatPesan('TERLAMBAT', pinjam(), 1);
  assert.equal(/undefined|null/.test(tanpaKonteks.isi), false);
});

test('notifPesanStatus: satu varian per nilai STATUS, tanpa data sensitif', () => {
  const semua = Object.values(murni.SIPAKAT.STATUS);
  const isi = new Set();
  const subjek = new Set();
  for (const status of semua) {
    const pesan = murni.notifPesanStatus(
      pinjam({ status, alasan_tolak: 'Stok pompa sedang ditahan untuk siaga', tanggal_kembali: '2026-12-18' }), KONTEKS);
    tanpaRahasia(pesan, status);
    assert.ok(pesan.subjek.includes('SPK-2612-ABCDE'), status + ': kode tiket di subjek');
    assert.ok(pesan.isi.includes('SPK-2612-ABCDE'), status + ': kode tiket di isi');
    assert.ok(pesan.isi.includes(KONTEKS.kontak_publik), status + ': kontak');
    assert.ok(pesan.isi.includes(KONTEKS.nama_instansi), status + ': nama instansi');
    assert.equal(/undefined|null/.test(pesan.isi), false, status + ': nilai kosong bocor');
    isi.add(pesan.isi);
    subjek.add(pesan.subjek);
  }
  assert.equal(isi.size, semua.length);
  assert.equal(subjek.size, semua.length);
});

test('notifPesanStatus: Diajukan mengingatkan menyimpan PIN tanpa mengulang PIN', () => {
  const p = pinjam({ status: 'Diajukan', pin: RAHASIA.pin });
  const pesan = murni.notifPesanStatus(p, KONTEKS);
  assert.match(pesan.isi, /PIN/);
  assert.match(pesan.isi, /simpan/i);
  assert.equal(pesan.isi.includes(RAHASIA.pin), false);
  assert.ok(pesan.isi.includes(KONTEKS.url_portal));
  assert.ok(pesan.isi.includes('10 Desember 2026') && pesan.isi.includes('22 Desember 2026'));
  // Permohonan yang dicatat petugas tidak pernah menampilkan PIN kepada pemohon.
  const olehAdmin = murni.notifPesanStatus(pinjam({ status: 'Diajukan', sumber: 'Admin' }), KONTEKS);
  assert.equal(/PIN yang ditampilkan/.test(olehAdmin.isi), false);
});

test('notifPesanStatus: Ditolak memuat alasan_tolak; status lain tidak', () => {
  const alasan = 'Stok pompa sedang ditahan untuk siaga';
  const tolak = murni.notifPesanStatus(pinjam({ status: 'Ditolak', alasan_tolak: alasan }), KONTEKS);
  assert.ok(tolak.isi.includes(alasan));
  const tanpaAlasan = murni.notifPesanStatus(pinjam({ status: 'Ditolak', alasan_tolak: '' }), KONTEKS);
  assert.equal(/undefined|Alasan: *\n/.test(tanpaAlasan.isi), false);
  const setuju = murni.notifPesanStatus(pinjam({ status: 'Disetujui', alasan_tolak: alasan }), KONTEKS);
  assert.equal(setuju.isi.includes(alasan), false);
});

test('notifPesanStatus: Diserahkan menyebut tanggal serah dan batas kembali; Selesai menandai rusak/hilang', () => {
  const serah = murni.notifPesanStatus(pinjam({ status: 'Diserahkan' }), KONTEKS);
  assert.ok(serah.isi.includes('10 Desember 2026'));
  assert.ok(serah.isi.includes('22 Desember 2026'));
  const bersih = murni.notifPesanStatus(pinjam({ status: 'Selesai', tanggal_kembali: '2026-12-18' }), KONTEKS);
  const perlu = murni.notifPesanStatus(
    pinjam({ status: 'Selesai', tanggal_kembali: '2026-12-18', tindak_lanjut: 'Perlu' }), KONTEKS);
  assert.ok(bersih.isi.includes('18 Desember 2026'));
  assert.equal(/rusak|hilang/i.test(bersih.isi), false);
  assert.match(perlu.isi, /rusak atau hilang/i);
  tanpaRahasia(perlu, 'Selesai perlu tindak lanjut');
});

// ---------------------------------------------------------------- penjaga header email

test('penjaga header: CR/LF dibuang dari subjek, alamat divalidasi ketat', () => {
  const jahat = pinjam({ status: 'Disetujui', kode_tiket: 'SPK-1\r\nBcc: korban@contoh.id' });
  const pesan = murni.notifPesanStatus(jahat, KONTEKS);
  assert.equal(/[\r\n]/.test(pesan.subjek), false);
  const telat = murni.pengingatPesan('TERLAMBAT', jahat, 1, KONTEKS);
  assert.equal(/[\r\n]/.test(telat.subjek), false);

  assert.equal(murni.pengingatSatuBaris_('a\u0000b\u001bc\r\nd \u2028 e'), 'a b c d e');
  assert.equal(murni.pengingatSatuBaris_(null), '');

  assert.equal(murni.pengingatAlamat_('  petugas@desa-contoh.id '), 'petugas@desa-contoh.id');
  assert.equal(murni.pengingatAlamat_('nama.depan+uji@sub.contoh.go.id'), 'nama.depan+uji@sub.contoh.go.id');
  for (const buruk of ['', null, undefined, 'tanpa-at', 'a@b', 'a@b.id\r\nBcc: x@y.id', 'a@b.id\nBcc: x@y.id',
    'a@b.id, x@y.id', 'a b@c.id', 'a@b.id;x@y.id', '<a@b.id>', 'Nama <a@b.id>', 'a@@b.id', '@b.id', 'a@.id',
    'a@b..id', 'a@b.id.', 'a@-b.id', 42]) {
    assert.equal(murni.pengingatAlamat_(buruk), '', JSON.stringify(buruk));
  }
});

test('penjaga header: notifStatus_ tidak mengirim ke alamat yang disusupi baris baru', () => {
  const { g, catat } = buat();
  g.notifStatus_(pinjam({ status: 'Disetujui', email: 'a@b.id\r\nBcc: korban@contoh.id' }));
  assert.equal(catat.surat.length, 0);
  g.notifStatus_(pinjam({ status: 'Disetujui', kode_tiket: 'SPK-1\r\nBcc: korban@contoh.id' }));
  assert.equal(catat.surat.length, 1);
  assert.equal(/[\r\n]/.test(catat.surat[0].subject), false);
  assert.equal(catat.surat[0].to, RAHASIA.email);
});

// ---------------------------------------------------------------- otorisasi pengingatHarian

const PEMICU_SAH = [
  { id: '111', fungsi: 'scanBaFolder', jenis: 'CLOCK' },
  { id: '222', fungsi: 'pengingatHarian', jenis: 'CLOCK' },
  { id: '333', fungsi: 'pengingatHarian', jenis: 'ON_OPEN' }
];

test('pengingatHarian: admin boleh menjalankan tanpa event', () => {
  const { g, catat } = buat({ daftarPinjam: [pinjam()] });
  const hasil = polos(g.pengingatHarian());
  assert.equal(hasil.daftar.length, 1);
  assert.equal(catat.surat.length, 2);
});

test('pengingatHarian: pemicu CLOCK asli boleh jalan tanpa sesi pengguna', () => {
  const { g, catat } = buat({ emailAktif: '', pemicu: PEMICU_SAH, daftarPinjam: [pinjam()] });
  const hasil = polos(g.pengingatHarian({ triggerUid: '222' }));
  assert.equal(hasil.dikirim, 2);
  assert.equal(catat.surat.length, 2);
});

test('pengingatHarian: pengunjung anonim dan event palsu ditolak sebelum membaca data', () => {
  const kasus = [
    undefined,
    {},
    { triggerUid: '' },
    { triggerUid: '999' },            // tidak ada pemicu seperti itu
    { triggerUid: '111' },            // pemicu fungsi lain
    { triggerUid: '333' },            // handler benar tetapi bukan CLOCK
    { triggerUid: { toString: () => '222' }, parameter: {} }
  ];
  for (const e of kasus) {
    const { g, catat, o } = buat({ emailAktif: '', pemicu: PEMICU_SAH, daftarPinjam: [pinjam()] });
    let dibaca = false;
    const asli = o.daftarPinjam;
    Object.defineProperty(o, 'daftarPinjam', { get() { dibaca = true; return asli; } });
    assert.throws(() => g.pengingatHarian(e), /Akses ditolak/, JSON.stringify(e));
    assert.equal(catat.surat.length, 0);
    assert.equal(dibaca, false, 'data terbaca sebelum otorisasi');
  }
});

test('pengingatHarian: pengguna masuk yang bukan admin ditolak', () => {
  const { g, catat } = buat({ emailAktif: 'orang@lain.id', daftarPinjam: [pinjam()] });
  assert.throws(() => g.pengingatHarian(), /Akses ditolak/);
  assert.equal(catat.surat.length, 0);
});

test('pengingatHarian: getProjectTriggers yang gagal tidak membuka akses', () => {
  const { g } = buat({ emailAktif: '', pemicu: PEMICU_SAH });
  g.ScriptApp.getProjectTriggers = () => { throw new Error('tidak berwenang'); };
  assert.throws(() => g.pengingatHarian({ triggerUid: '222' }), /Akses ditolak/);
});

// ---------------------------------------------------------------- perilaku pengingatHarian

function daftarCampuran() {
  return [
    pinjam({ id: 'PJM-000001', kode_tiket: 'SPK-2612-AAAAA', tanggal_selesai: '2026-12-22', email: 'satu@desa-contoh.id' }),
    pinjam({ id: 'PJM-000002', kode_tiket: 'SPK-2612-BBBBB', tanggal_selesai: '2026-12-19', email: '' }),
    pinjam({ id: 'PJM-000003', kode_tiket: 'SPK-2612-CCCCC', tanggal_selesai: '2026-12-16', email: 'bukan-email' }),
    pinjam({ id: 'PJM-000004', kode_tiket: 'SPK-2612-DDDDD', status: 'Disetujui', tanggal_mulai: '2026-12-18',
      tanggal_selesai: '2026-12-30', tanggal_serah: '', email: 'empat@desa-contoh.id' }),
    pinjam({ id: 'PJM-000005', kode_tiket: 'SPK-2612-EEEEE', status: 'Selesai', tanggal_selesai: '2026-12-19',
      email: 'lima@desa-contoh.id' }),
    pinjam({ id: 'PJM-000006', kode_tiket: 'SPK-2612-FFFFF', status: 'Kembali Sebagian', tanggal_selesai: '2026-12-18',
      email: 'enam@desa-contoh.id' })
  ];
}

test('pengingatHarian: satu ringkasan ke admin, email perorangan ke pemohon beralamat sah', () => {
  const { g, catat, o } = buat({ daftarPinjam: daftarCampuran() });
  const hasil = polos(g.pengingatHarian());

  assert.deepEqual(hasil.daftar.map((r) => r.pinjam_id + ':' + r.jenis + ':' + r.hari), [
    'PJM-000001:AKAN_JATUH_TEMPO:3', 'PJM-000002:JATUH_TEMPO:0', 'PJM-000003:TERLAMBAT:3',
    'PJM-000004:BELUM_DISERAHKAN:1', 'PJM-000006:TERLAMBAT:1']);
  assert.equal(hasil.dikirim, 3);
  assert.equal(hasil.dilewati, 0);

  const kepada = catat.surat.map((s) => s.to);
  assert.deepEqual(kepada, ['gudang@contoh.go.id', 'satu@desa-contoh.id', 'enam@desa-contoh.id']);
  for (const s of catat.surat) {
    assert.ok(s.subject.startsWith('[SIPAKAT] '));
    assert.equal(/[\r\n]/.test(s.subject), false);
    assert.equal(typeof s.body, 'string');
    assert.deepEqual(Object.keys(s).sort(), ['body', 'name', 'subject', 'to']);
    for (const [nama, nilai] of Object.entries(RAHASIA)) {
      if (nama === 'email') continue;
      assert.equal((s.subject + s.body).includes(nilai), false, 'email memuat ' + nama);
    }
  }

  // Ringkasan admin: semua tiket yang diingatkan, dikelompokkan per jenis, tanpa alamat email pemohon.
  const ringkas = catat.surat[0].body;
  for (const kode of ['SPK-2612-AAAAA', 'SPK-2612-BBBBB', 'SPK-2612-CCCCC', 'SPK-2612-DDDDD', 'SPK-2612-FFFFF']) {
    assert.ok(ringkas.includes(kode), kode);
  }
  assert.equal(ringkas.includes('SPK-2612-EEEEE'), false);
  assert.equal(/@desa-contoh\.id/.test(ringkas), false);
  assert.ok(ringkas.includes('https://docs.google.com/spreadsheets/d/CONTOH/edit'));
  const urut = ['Terlambat', 'Jatuh tempo hari ini', 'Akan jatuh tempo', 'Disetujui tetapi belum diserahkan']
    .map((judul) => ringkas.indexOf(judul));
  assert.ok(urut.every((i) => i >= 0), 'judul kelompok: ' + urut);
  assert.deepEqual(urut.slice().sort((a, b) => a - b), urut);
  assert.ok(ringkas.indexOf('SPK-2612-CCCCC') > urut[0] && ringkas.indexOf('SPK-2612-CCCCC') < urut[1]);
  assert.ok(ringkas.indexOf('SPK-2612-FFFFF') > urut[0] && ringkas.indexOf('SPK-2612-FFFFF') < urut[1]);
  assert.ok(ringkas.indexOf('SPK-2612-DDDDD') > urut[3]);

  // Email pemohon hanya tentang tiketnya sendiri.
  assert.ok(catat.surat[1].body.includes('SPK-2612-AAAAA'));
  assert.equal(catat.surat[1].body.includes('SPK-2612-FFFFF'), false);

  // pengingat_terakhir ditulis di dalam kunci untuk semua yang diingatkan.
  assert.equal(catat.kunci, 1);
  assert.deepEqual(polos(catat.pembaruan), [
    { id: 'PJM-000001', patch: { pengingat_terakhir: '2026-12-19|AKAN_JATUH_TEMPO' } },
    { id: 'PJM-000002', patch: { pengingat_terakhir: '2026-12-19|JATUH_TEMPO' } },
    { id: 'PJM-000003', patch: { pengingat_terakhir: '2026-12-19|TERLAMBAT' } },
    { id: 'PJM-000004', patch: { pengingat_terakhir: '2026-12-19|BELUM_DISERAHKAN' } },
    { id: 'PJM-000006', patch: { pengingat_terakhir: '2026-12-19|TERLAMBAT' } }
  ]);
  assert.equal(o.daftarPinjam[4].pengingat_terakhir, '');

  assert.equal(catat.log.length, 1);
  assert.match(catat.log[0].ringkasan, /5 pengingat/);
  assert.match(catat.log[0].ringkasan, /3 email terkirim/);

  // Jalan kedua di hari yang sama: tidak ada yang dikirim ulang.
  const kedua = polos(g.pengingatHarian());
  assert.deepEqual(kedua, { dikirim: 0, dilewati: 0, daftar: [] });
  assert.equal(catat.surat.length, 3);
  assert.equal(catat.pembaruan.length, 5);
});

test('pengingatHarian: memakai HARI_PENGINGAT dari pengaturan, bawaan 3 bila tidak sah', () => {
  const tujuh = buat({ daftarPinjam: [pinjam({ tanggal_selesai: '2026-12-26' })] });
  tujuh.o.pengaturan.HARI_PENGINGAT = '7';
  assert.equal(polos(tujuh.g.pengingatHarian()).daftar[0].jenis, 'AKAN_JATUH_TEMPO');
  const rusak = buat({ daftarPinjam: [pinjam({ tanggal_selesai: '2026-12-22' })] });
  rusak.o.pengaturan.HARI_PENGINGAT = 'tiga';
  assert.equal(polos(rusak.g.pengingatHarian()).daftar[0].jenis, 'AKAN_JATUH_TEMPO');
});

test('pengingatHarian: EMAIL_ADMIN kosong dilewati diam-diam, pemohon tetap diingatkan', () => {
  const { g, catat, o } = buat({ daftarPinjam: daftarCampuran() });
  o.pengaturan.EMAIL_ADMIN = '';
  const hasil = polos(g.pengingatHarian());
  assert.deepEqual(catat.surat.map((s) => s.to), ['satu@desa-contoh.id', 'enam@desa-contoh.id']);
  assert.equal(hasil.dikirim, 2);
  assert.equal(hasil.dilewati, 0);
  assert.equal(catat.galat.length, 0);
  // Hanya yang benar-benar terkirim yang ditandai.
  assert.deepEqual(catat.pembaruan.map((u) => u.id), ['PJM-000001', 'PJM-000006']);
});

test('pengingatHarian: EMAIL_ADMIN boleh beberapa alamat dipisah koma, yang tidak sah dibuang', () => {
  const { g, catat, o } = buat({ daftarPinjam: [pinjam({ email: '' })] });
  o.pengaturan.EMAIL_ADMIN = 'gudang@contoh.go.id; piket@contoh.go.id, rusak\r\nBcc: x@y.id';
  g.pengingatHarian();
  assert.equal(catat.surat.length, 1);
  assert.equal(catat.surat[0].to, 'gudang@contoh.go.id,piket@contoh.go.id');
});

test('pengingatHarian: tidak ada pengingat berarti tidak ada email, kunci, atau log', () => {
  const { g, catat } = buat({ daftarPinjam: [pinjam({ tanggal_selesai: '2026-12-25' })] });
  assert.deepEqual(polos(g.pengingatHarian()), { dikirim: 0, dilewati: 0, daftar: [] });
  assert.equal(catat.surat.length, 0);
  assert.equal(catat.kunci, 0);
  assert.equal(catat.log.length, 0);
});

test('pengingatHarian: berhenti mengirim saat sisa kuota email tinggal 5', () => {
  const daftar = [1, 2, 3, 4].map((n) => pinjam({
    id: 'PJM-00000' + n, kode_tiket: 'SPK-2612-0000' + n, tanggal_selesai: '2026-12-19', email: 'p' + n + '@desa-contoh.id'
  }));
  daftar.push(pinjam({ id: 'PJM-000009', kode_tiket: 'SPK-2612-00009', tanggal_selesai: '2026-12-19', email: '' }));
  const { g, catat, o } = buat({ daftarPinjam: daftar, kuota: 7 });
  const hasil = polos(g.pengingatHarian());
  // 7 -> ringkasan admin (6) -> pemohon pertama (5) -> berhenti.
  assert.deepEqual(catat.surat.map((s) => s.to), ['gudang@contoh.go.id', 'p1@desa-contoh.id']);
  assert.equal(o.kuota, 5);
  assert.equal(hasil.dikirim, 2);
  assert.equal(hasil.dilewati, 3);
  assert.equal(hasil.daftar.length, 5);
  assert.ok(catat.peringatan.some((m) => /3 email/.test(m)), 'jumlah yang dilewati tercatat di log konsol');
  assert.match(catat.log[0].ringkasan, /3 dilewati/);
  // Yang emailnya belum terkirim tidak ditandai, supaya bisa diulang.
  assert.deepEqual(catat.pembaruan.map((u) => u.id), ['PJM-000001', 'PJM-000009']);
});

test('pengingatHarian: kuota sudah di ambang sejak awal, tidak ada yang dikirim atau ditandai', () => {
  const { g, catat } = buat({ daftarPinjam: daftarCampuran(), kuota: 5 });
  const hasil = polos(g.pengingatHarian());
  assert.equal(catat.surat.length, 0);
  assert.equal(hasil.dikirim, 0);
  assert.equal(hasil.dilewati, 3);
  assert.equal(catat.pembaruan.length, 0);
  assert.equal(catat.log.length, 1);
});

test('pengingatHarian: satu email gagal tidak menghentikan yang lain', () => {
  const { g, catat } = buat({
    daftarPinjam: daftarCampuran(),
    gagalKirim: (s) => s.to === 'satu@desa-contoh.id'
  });
  const hasil = polos(g.pengingatHarian());
  assert.deepEqual(catat.surat.map((s) => s.to), ['gudang@contoh.go.id', 'enam@desa-contoh.id']);
  assert.equal(hasil.dikirim, 2);
  assert.equal(hasil.dilewati, 1);
  assert.equal(catat.galat.length, 1);
  assert.equal(catat.galat[0].includes('satu@desa-contoh.id'), false, 'alamat pemohon tidak masuk log galat');
  assert.equal(catat.pembaruan.some((u) => u.id === 'PJM-000001'), false);
  assert.equal(catat.pembaruan.some((u) => u.id === 'PJM-000006'), true);
});

// ---------------------------------------------------------------- notifPermohonanBaru_ dan notifStatus_

test('notifPermohonanBaru_: ringkasan ke admin dan tanda terima ke pemohon', () => {
  const baru = pinjam({ id: 'PJM-000010', status: 'Diajukan', tanggal_serah: '' });
  const { g, catat } = buat({
    daftarItem: [{ pinjam_id: 'PJM-000010' }, { pinjam_id: 'PJM-000010' }, { pinjam_id: 'PJM-000011' }]
  });
  g.notifPermohonanBaru_(baru);
  assert.equal(catat.surat.length, 2);
  const [admin, pemohon] = catat.surat;

  assert.equal(admin.to, 'gudang@contoh.go.id');
  assert.ok(admin.subject.startsWith('[SIPAKAT] '));
  assert.ok(admin.subject.includes('SPK-2612-ABCDE'));
  for (const wajib of ['Pemerintah Desa CONTOH', 'Pemadaman lahan gambut CONTOH', '10 Desember 2026',
    '22 Desember 2026', '2 baris barang', 'https://docs.google.com/spreadsheets/d/CONTOH/edit']) {
    assert.ok(admin.body.includes(wajib), 'admin: ' + wajib);
  }

  assert.equal(pemohon.to, RAHASIA.email);
  assert.match(pemohon.body, /PIN/);
  assert.ok(pemohon.body.includes('SPK-2612-ABCDE'));
  assert.equal(pemohon.body.includes('docs.google.com'), false, 'tautan spreadsheet tidak untuk pemohon');

  for (const s of catat.surat) {
    for (const [nama, nilai] of Object.entries(RAHASIA)) {
      assert.equal((s.subject + s.body).includes(nilai), false, 'memuat ' + nama);
    }
  }
});

test('notifPermohonanBaru_: jumlah baris barang dari pinjam.items bila disertakan', () => {
  const { g, catat } = buat({ repoRusak: true });
  g.notifPermohonanBaru_(pinjam({ status: 'Diajukan', email: '', items: [{}, {}, {}] }));
  assert.equal(catat.surat.length, 1);
  assert.ok(catat.surat[0].body.includes('3 baris barang'));
  assert.equal(catat.galat.length, 0);
});

test('notifPermohonanBaru_: tanpa EMAIL_ADMIN dan tanpa email pemohon tidak mengirim apa pun', () => {
  const { g, catat, o } = buat();
  o.pengaturan.EMAIL_ADMIN = '';
  g.notifPermohonanBaru_(pinjam({ status: 'Diajukan', email: '' }));
  assert.equal(catat.surat.length, 0);
  assert.equal(catat.galat.length, 0);
});

test('notifStatus_: hanya ke pemohon yang punya email sah', () => {
  const { g, catat } = buat();
  g.notifStatus_(pinjam({ status: 'Disetujui' }));
  assert.equal(catat.surat.length, 1);
  assert.equal(catat.surat[0].to, RAHASIA.email);
  assert.match(catat.surat[0].subject, /^\[SIPAKAT\] .*SPK-2612-ABCDE/);
  assert.equal(catat.surat[0].name, 'SIPAKAT BPBD Banjar');
  g.notifStatus_(pinjam({ status: 'Disetujui', email: '' }));
  g.notifStatus_(pinjam({ status: 'Disetujui', email: 'bukan-email' }));
  assert.equal(catat.surat.length, 1);
});

test('notif: galat MailApp ditelan dan dicatat, tidak pernah melempar', () => {
  const { g, catat } = buat({ gagalKirim: () => true });
  assert.doesNotThrow(() => g.notifStatus_(pinjam({ status: 'Ditolak', alasan_tolak: 'x' })));
  assert.doesNotThrow(() => g.notifPermohonanBaru_(pinjam({ status: 'Diajukan' })));
  assert.equal(catat.surat.length, 0);
  assert.ok(catat.galat.length >= 2);
  assert.equal(catat.galat.join('\n').includes(RAHASIA.email), false, 'alamat pemohon tidak masuk log galat');

  // Admin gagal dikirimi tidak boleh membatalkan tanda terima untuk pemohon.
  const sebagian = buat({ gagalKirim: (s) => s.to === 'gudang@contoh.go.id' });
  sebagian.g.notifPermohonanBaru_(pinjam({ status: 'Diajukan' }));
  assert.deepEqual(sebagian.catat.surat.map((s) => s.to), [RAHASIA.email]);
});

test('notif: masukan rusak, Repo gagal, atau MailApp tidak ada tetap tidak melempar', () => {
  const rusak = buat({ repoRusak: true });
  rusak.o.pengaturan = null;
  assert.doesNotThrow(() => rusak.g.notifStatus_(null));
  assert.doesNotThrow(() => rusak.g.notifPermohonanBaru_(undefined));
  assert.doesNotThrow(() => rusak.g.notifStatus_(pinjam()));
  assert.doesNotThrow(() => rusak.g.notifPermohonanBaru_(pinjam()));
  assert.equal(rusak.catat.surat.length, 0);

  const tanpaMail = buat();
  tanpaMail.g.MailApp = undefined;
  assert.doesNotThrow(() => tanpaMail.g.notifStatus_(pinjam()));
  assert.doesNotThrow(() => tanpaMail.g.notifPermohonanBaru_(pinjam()));
});

test('notif: kuota email habis berarti tidak mengirim apa pun', () => {
  const { g, catat } = buat({ kuota: 0 });
  g.notifStatus_(pinjam({ status: 'Disetujui' }));
  g.notifPermohonanBaru_(pinjam({ status: 'Diajukan' }));
  assert.equal(catat.surat.length, 0);
  // Sisa satu: admin dapat, pemohon tidak.
  const satu = buat({ kuota: 1 });
  satu.g.notifPermohonanBaru_(pinjam({ status: 'Diajukan' }));
  assert.deepEqual(satu.catat.surat.map((s) => s.to), ['gudang@contoh.go.id']);
});

test('Pengingat.gs: tidak memuat em dash dan tidak memakai API di luar kontrak', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const kode = fs.readFileSync(path.join(__dirname, '..', 'src', 'Pengingat.gs'), 'utf8');
  assert.equal(kode.includes('\u2014'), false);
  assert.equal(/GmailApp|UrlFetchApp|MailApp\.sendEmail\([^{]/.test(kode), false);
  assert.match(kode, /function pengingatHarian\(e\) \{\n  if \(!pengingatDariPemicu_\(e\)\) requireAdmin_\(\);/);
});
