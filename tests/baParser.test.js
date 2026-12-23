'use strict';
// Tes S8: parser teks OCR Berita Acara (src/BaParser.gs) dan pemindai folder Drive (src/BaScanner.gs).
// Hanya memuat Config.gs + BaParser.gs (+ BaScanner.gs); semua yang lain tiruan tulisan tangan.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { muatGs } = require('./helpers/muatGs.js');

const FIX = path.join(__dirname, 'fixtures');
const bacaFix = (nama) => fs.readFileSync(path.join(FIX, nama), 'utf8');
const HARAPAN = JSON.parse(bacaFix('ba-expected.json'));
const polos = (x) => JSON.parse(JSON.stringify(x));

const P = muatGs(['Config.gs', 'BaParser.gs']);

// ---------------------------------------------------------------- parseBaText per fixture

for (const nama of Object.keys(HARAPAN)) {
  test('parseBaText ' + nama + ' sesuai ba-expected.json', () => {
    const hasil = polos(P.parseBaText(bacaFix(nama)));
    assert.deepEqual(hasil, HARAPAN[nama]);
  });
}

test('parseBaText: ganti baris \\r (gaya DocumentApp) memberi hasil yang sama', () => {
  for (const nama of Object.keys(HARAPAN)) {
    assert.deepEqual(polos(P.parseBaText(bacaFix(nama).replace(/\r?\n/g, '\r'))), HARAPAN[nama], nama);
  }
});

test('fixture 5 (scan rusak) dan 6 (bukan BA) berkeyakinan rendah', () => {
  assert.ok(P.parseBaText(bacaFix('ba-5.txt')).keyakinan < 0.5);
  const undangan = P.parseBaText(bacaFix('ba-6.txt'));
  assert.equal(undangan.jenis_ba, '');
  assert.ok(undangan.keyakinan < 0.3);
});

test('parseBaText tidak melempar untuk masukan kosong', () => {
  for (const v of ['', null, undefined, 42]) {
    const h = P.parseBaText(v);
    assert.equal(h.jenis_ba, '');
    assert.equal(h.keyakinan, 0);
    assert.deepEqual(polos(h.items), []);
  }
});

test('judul memuat pengembalian dan penempatan dibaca PENGEMBALIAN', () => {
  const h = P.parseBaText('BERITA ACARA PENGEMBALIAN BARANG PENEMPATAN\nNomor : 1/BA/2026\n');
  assert.equal(h.jenis_ba, 'PENGEMBALIAN');
  assert.equal(P.parseBaText('BERITA ACARA SERAH TERIMA BARANG\nNo. : 2/BAST/2026').jenis_ba, 'SERAH_TERIMA');
});

test('nomor toleran spasi di sekitar titik dua dan garis miring', () => {
  assert.equal(P.parseBaText('BERITA ACARA PENEMPATAN\nNomor:300.2.1 / 0O5 /BA-PNP/ KL/BPBD /2026').nomor_ba,
    '300.2.1/005/BA-PNP/KL/BPBD/2026');
});

test('angka jumlah tidak diambil dari ribuan di nama barang', () => {
  const h = P.parseBaText('BERITA ACARA PENEMPATAN\n1  Tandon Air 1.200 liter   3  unit  Baik\n');
  assert.deepEqual(polos(h.items), [{ nama_barang: 'Tandon Air 1.200 liter', jumlah: 3, satuan: 'unit', kondisi_kembali: 'Baik' }]);
});

test('kalimat bernomor dalam ketentuan bukan baris barang', () => {
  const h = P.parseBaText('2. PIHAK KEDUA menjaga keamanan 4 unit tandon air tersebut.\nLampiran : 1 (satu) lembar');
  assert.deepEqual(polos(h.items), []);
});

// ---------------------------------------------------------------- helper angka dan tanggal

test('baAngkaKata_ membaca bilangan dalam kata', () => {
  const kasus = {
    'satu': 1, 'sepuluh': 10, 'sebelas': 11, 'empat belas': 14, 'Dua Puluh': 20, 'tiga puluh satu': 31,
    'seratus dua puluh lima': 125, 'dua ribu dua puluh enam': 2026, 'Dua Ribu Dua Puluh Tujuh': 2027,
    'seribu sembilan ratus lima puluh': 1950
  };
  for (const [kata, angka] of Object.entries(kasus)) assert.equal(P.baAngkaKata_(kata), angka, kata);
  assert.equal(P.baAngkaKata_('desember'), null);
  assert.equal(P.baAngkaKata_(''), null);
});

test('baBulan_ mengenal nama bulan, singkatan, dan ejaan lama', () => {
  assert.equal(P.baBulan_('Januari'), 1);
  assert.equal(P.baBulan_('Pebruari'), 2);
  assert.equal(P.baBulan_('Agt'), 8);
  assert.equal(P.baBulan_('0ktober'), 10);
  assert.equal(P.baBulan_('Nopember'), 11);
  assert.equal(P.baBulan_('DESEMBER'), 12);
  assert.equal(P.baBulan_('Desa'), 0);
});

test('baTanggalTeks_ membaca tanggal angka dan nama bulan', () => {
  assert.equal(P.baTanggalTeks_('Martapura, 19 Desember 2026'), '2026-12-19');
  assert.equal(P.baTanggalTeks_('tanggal 07-01-2027'), '2027-01-07');
  assert.equal(P.baTanggalTeks_('17/12/2026'), '2026-12-17');
  assert.equal(P.baTanggalTeks_('1 Nopember 2026'), '2026-11-01');
  assert.equal(P.baTanggalTeks_('31 Februari 2026'), '');
  assert.equal(P.baTanggalTeks_('tidak ada tanggal'), '');
});

test('tanggal BA dalam kata lengkap', () => {
  const h = P.parseBaText('Pada hari ini Jumat tanggal Satu bulan Januari tahun Dua Ribu Dua Puluh Tujuh, kami');
  assert.equal(h.tanggal_ba, '2027-01-01');
});

test('periode "1 s.d. 7 Januari 2027" dan "mulai ... sampai dengan ..."', () => {
  let h = P.parseBaText('dipakai pada tanggal 1 s.d. 7 Januari 2027.');
  assert.equal(h.tanggal_mulai, '2027-01-01');
  assert.equal(h.tanggal_selesai, '2027-01-07');
  h = P.parseBaText('terhitung mulai tanggal 20 Desember 2026 sampai dengan tanggal 3 Januari 2027.');
  assert.equal(h.tanggal_mulai, '2026-12-20');
  assert.equal(h.tanggal_selesai, '2027-01-03');
  h = P.parseBaText('Waktu : 09.00 WITA s.d. selesai');
  assert.equal(h.tanggal_mulai, '');
});

// ---------------------------------------------------------------- cocokkanAset

const ASET = [
  { id: 'AST-001', nama_barang: 'Tandon Air 1200 Liter' },
  { id: 'AST-002', nama_barang: 'Pompa Air Alkon 5,5 PK' },
  { id: 'AST-003', nama_barang: 'Selang Pemadam 1,5 inci' },
  { id: 'AST-004', nama_barang: 'Selang Pemadam 2,5 inci' },
  { id: 'AST-005', nama_barang: 'Pompa Jinjing Tohatsu' },
  { id: 'AST-006', nama_barang: 'Pompa Jinjing Honda' },
  { id: 'AST-007', nama_barang: 'Nozzle Pemadam' }
];

test('cocokkanAset: sama persis setelah normalisasi', () => {
  assert.equal(P.cocokkanAset('TANDON AIR 1.200 liter', ASET), 'AST-001');
  assert.equal(P.cocokkanAset('Nozzle  Pemadam (buah)', ASET), 'AST-007');
  assert.equal(P.cocokkanAset('unit Pompa Air Alkon 5,5 PK', ASET), 'AST-002');
});

test('cocokkanAset: mirip dengan kandidat terbaik tunggal', () => {
  assert.equal(P.cocokkanAset('Pompa Alkon 5,5 PK', ASET), 'AST-002');
  assert.equal(P.cocokkanAset('Selang Pemadam 1,5 inci 20 meter', ASET), 'AST-003');
  assert.equal(P.cocokkanAset('Tandon Air 1.200 Ltr', ASET), 'AST-001');
});

test('cocokkanAset: ambigu atau lemah menghasilkan kosong', () => {
  assert.equal(P.cocokkanAset('Pompa Jinjing', ASET), '');
  assert.equal(P.cocokkanAset('Selang Pemadam', ASET), '');
  assert.equal(P.cocokkanAset('Tenda Pleton', ASET), '');
  assert.equal(P.cocokkanAset('', ASET), '');
  assert.equal(P.cocokkanAset('Tandon Air', []), '');
});

test('cocokkanAset: baris aset kembar (lokasi berbeda) bukan ambigu', () => {
  const daftar = ASET.concat([{ id: 'AST-101', nama_barang: 'Tandon Air 1200 Liter' }]);
  assert.equal(P.cocokkanAset('Tandon Air 1.200 Liter', daftar), 'AST-001');
});

// ---------------------------------------------------------------- scanBaFolder dengan tiruan

/** Dunia tiruan: Drive, Docs, ScriptApp, Session, repo. `opsi.langkahMs` memajukan jam tiap Date.now(). */
function dunia(berkas, opsi) {
  opsi = opsi || {};
  const folder = { BA_MASUK: [], BA_DIPROSES: [], BA_GAGAL: [] };
  const tabel = {
    PEMINJAMAN: (opsi.pinjam || []).map((x) => Object.assign({}, x)),
    PINJAM_ITEM: [],
    DOKUMEN: (opsi.dokumen || []).map((x) => Object.assign({}, x)),
    ASET: opsi.aset || [
      { id: 'AST-001', nama_barang: 'Tandon Air 1200 Liter', satuan: 'unit', kondisi: 'Baik', dapat_dipinjam: true },
      { id: 'AST-002', nama_barang: 'Pompa Air Alkon 5,5 PK', satuan: 'unit', kondisi: 'Baik', dapat_dipinjam: true },
      { id: 'AST-003', nama_barang: 'Selang Pemadam 1,5 inci', satuan: 'roll', kondisi: 'Baik', dapat_dipinjam: true },
      { id: 'AST-007', nama_barang: 'Nozzle Pemadam', satuan: 'buah', kondisi: 'Baik', dapat_dipinjam: 'TRUE' },
      { id: 'AST-009', nama_barang: 'Pompa Jinjing Karhutla', satuan: 'unit', kondisi: 'Rusak Berat', dapat_dipinjam: true }
    ]
  };
  const catatan = { copy: [], dibuang: [], log: [], update: [] };
  const semuaBerkas = {};
  berkas.forEach((b) => {
    const f = {
      id: b.id, nama: b.nama, mime: b.mime || 'application/pdf', teks: b.teks, gagal: b.gagal, di: 'BA_MASUK',
      getId() { return this.id; },
      getName() { return this.nama; },
      getMimeType() { return this.mime; },
      getUrl() { return 'https://drive.contoh/' + this.id; },
      moveTo(tujuan) {
        folder[this.di] = folder[this.di].filter((x) => x !== this);
        this.di = tujuan.kunci;
        folder[tujuan.kunci].push(this);
        return this;
      }
    };
    semuaBerkas[b.id] = f;
    folder.BA_MASUK.push(f);
  });
  const objFolder = (kunci) => ({
    kunci,
    getId() { return kunci; },
    getFiles() {
      const isi = folder[kunci].slice();
      let i = 0;
      return { hasNext: () => i < isi.length, next: () => isi[i++] };
    }
  });
  let jam = 1000000;
  const tiruan = {
    Session: {
      getActiveUser: () => ({ getEmail: () => (opsi.email === undefined ? 'admin@contoh.id' : opsi.email) }),
      getEffectiveUser: () => ({ getEmail: () => 'admin@contoh.id' })
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => '' }) },
    ScriptApp: {
      EventType: { CLOCK: 'CLOCK' },
      getProjectTriggers: () => [
        { getUniqueId: () => 'PMC-SCAN', getHandlerFunction: () => 'scanBaFolder', getEventType: () => 'CLOCK' },
        { getUniqueId: () => 'PMC-LAIN', getHandlerFunction: () => 'pengingatHarian', getEventType: () => 'CLOCK' }
      ]
    },
    DriveApp: {
      getFolderById: (id) => objFolder(id),
      getFileById: (id) => ({ setTrashed: (v) => { if (v) catatan.dibuang.push(id); } })
    },
    Drive: {
      Files: {
        copy(resource, fileId, o) {
          catatan.copy.push({ resource, fileId, o });
          if (semuaBerkas[fileId].gagal) throw new Error('OCR gagal');
          return { id: 'OCR-' + fileId };
        }
      }
    },
    DocumentApp: {
      openById: (id) => ({ getBody: () => ({ getText: () => semuaBerkas[id.replace('OCR-', '')].teks }) })
    },
    Date: class extends Date {
      static now() { jam += opsi.langkahMs || 1; return jam; }
    },
    getFolderId_: (k) => k,
    repoGetAll_: (k) => tabel[k].map((x) => Object.assign({}, x)),
    repoInsert_: (k, obj) => {
      const prefix = { PEMINJAMAN: 'PJM-', PINJAM_ITEM: 'ITM-' }[k];
      const baru = Object.assign({}, obj, { id: prefix + String(tabel[k].length + 1).padStart(6, '0') });
      tabel[k].push(baru);
      return Object.assign({}, baru);
    },
    repoUpdate_: (k, id, patch) => {
      catatan.update.push({ k, id, patch: Object.assign({}, patch) });
      const r = tabel[k].find((x) => x.id === id);
      Object.assign(r, patch);
      return Object.assign({}, r);
    },
    repoWithLock_: (fn) => fn(),
    logAksi_: (aksi, entitas, id, ringkasan) => catatan.log.push({ aksi, entitas, id, ringkasan }),
    skemaTentukan: (kategori, _instansi) => {
      const k = {
        PUSAT: 'Pinjam Pakai', PEMDA_LAIN: 'Pinjam Pakai', OPD_BANJAR: 'Penggunaan Sementara',
        DESA: 'Penempatan Dukungan Operasional', MASYARAKAT: 'Penempatan Dukungan Operasional'
      }[kategori] || '';
      return { skema: k, dilayani: k !== '', alasan: '', perlu_verifikasi: k === '', catatan: '' };
    }
  };
  const ctx = muatGs(['Config.gs', 'BaParser.gs', 'BaScanner.gs'], tiruan);
  return { ctx, folder, tabel, catatan, semuaBerkas };
}

const PEMICU_SAH = { triggerUid: 'PMC-SCAN' };

test('scan: BA penempatan menjadi draf PEMINJAMAN + PINJAM_ITEM, berkas pindah ke BA_DIPROSES', () => {
  const d = dunia([{ id: 'F1', nama: 'ba haul.pdf', teks: bacaFix('ba-1.txt') }]);
  const hasil = polos(d.ctx.scanBaFolder());
  assert.equal(hasil.diproses, 1);
  assert.equal(hasil.gagal, 0);
  assert.equal(hasil.detail[0].nama, 'ba haul.pdf');

  assert.deepEqual(polos(d.catatan.copy[0]), {
    resource: { name: 'ba haul.pdf', mimeType: 'application/vnd.google-apps.document' },
    fileId: 'F1', o: { ocrLanguage: 'id' }
  });
  assert.deepEqual(d.catatan.dibuang, ['OCR-F1']);

  assert.equal(d.tabel.PEMINJAMAN.length, 1);
  const p = d.tabel.PEMINJAMAN[0];
  assert.equal(p.sumber, 'Scan BA');
  assert.equal(p.status, 'Diajukan');
  assert.equal(p.kategori_peminjam, '');
  assert.equal(p.skema, 'Penempatan Dukungan Operasional');
  assert.equal(p.instansi_peminjam, 'Panitia Pelaksana Haul Akbar Sekumpul CONTOH');
  assert.equal(p.nama_pj, 'NAMA PENANGGUNG JAWAB CONTOH');
  assert.equal(p.tanggal_mulai, '2026-12-20');
  assert.equal(p.tanggal_selesai, '2026-12-28');
  assert.equal(p.lokasi_penggunaan, 'Posko Induk Panitia, Kelurahan Sekumpul, Kecamatan Martapura');
  assert.equal(p.file_scan_url, 'https://drive.contoh/F1');
  assert.equal(p.nomor_surat_permohonan, '');
  assert.ok(p.catatan.indexOf('300.2.1/017/BA-PNP/KL/BPBD/2026') !== -1);
  assert.ok(p.catatan.indexOf('Selang Air 1 inci') !== -1, 'barang tak cocok dicatat');
  assert.ok(p.catatan.indexOf('\u2014') === -1);

  assert.equal(d.tabel.PINJAM_ITEM.length, 1);
  const it = d.tabel.PINJAM_ITEM[0];
  assert.equal(it.pinjam_id, p.id);
  assert.equal(it.aset_id, 'AST-001');
  assert.equal(it.jumlah_diminta, 4);
  assert.equal(it.nama_barang, 'Tandon Air 1200 Liter');
  assert.equal(it.satuan, 'unit');

  assert.equal(d.semuaBerkas.F1.di, 'BA_DIPROSES');
  assert.equal(d.catatan.log.length, 1);
});

test('scan: aset rusak berat tidak dicocokkan; skema pinjam pakai sejalan untuk BPBD kabupaten lain', () => {
  const d = dunia([{ id: 'F3', nama: 'bast.jpg', mime: 'image/jpeg', teks: bacaFix('ba-3.txt') }]);
  d.ctx.scanBaFolder();
  const p = d.tabel.PEMINJAMAN[0];
  assert.equal(p.skema, 'Pinjam Pakai');
  assert.deepEqual(d.tabel.PINJAM_ITEM.map((x) => [x.aset_id, x.jumlah_diminta]),
    [['AST-002', 2], ['AST-003', 10], ['AST-007', 4]]);
});

test('scan: judul BA tidak sejalan dengan skema kategori, skema dikosongkan dan diberi catatan VERIFIKASI', () => {
  const teks = bacaFix('ba-4.txt').replace('Masyarakat Peduli Api (MPA) Desa Sungai Contoh', 'BPBD Kabupaten Sungai Contoh');
  const d = dunia([{ id: 'F4', nama: 'pnp.png', mime: 'image/png', teks }]);
  d.ctx.scanBaFolder();
  const p = d.tabel.PEMINJAMAN[0];
  assert.equal(p.skema, '');
  assert.match(p.catatan, /\[VERIFIKASI: skema/);
  // pompa jinjing di daftar aset hanya yang rusak berat: tidak dicocokkan, dicatat
  assert.ok(p.catatan.indexOf('Pompa Jinjing Karhutla') !== -1);
});

test('scan: nomor BA yang sudah ada di catatan atau DOKUMEN tidak diimpor dua kali', () => {
  let d = dunia([{ id: 'F1', nama: 'ulang.pdf', teks: bacaFix('ba-1.txt') }], {
    pinjam: [{ id: 'PJM-000009', catatan: 'Impor scan BA nomor 300.2.1/017/BA-PNP/KL/BPBD/2026.' }]
  });
  let hasil = d.ctx.scanBaFolder();
  assert.equal(d.tabel.PEMINJAMAN.length, 1);
  assert.equal(hasil.gagal, 1);
  assert.equal(d.semuaBerkas.F1.di, 'BA_GAGAL');
  assert.match(hasil.detail[0].alasan, /PJM-000009/);

  d = dunia([{ id: 'F1', nama: 'ulang.pdf', teks: bacaFix('ba-1.txt') }], {
    dokumen: [{ id: 'DOK-1', pinjam_id: 'PJM-000003', jenis_dok: 'BA_PENEMPATAN', nomor: '300.2.1/017/BA-PNP/KL/BPBD/2026' }]
  });
  hasil = d.ctx.scanBaFolder();
  assert.equal(d.tabel.PEMINJAMAN.length, 0);
  assert.equal(d.semuaBerkas.F1.di, 'BA_GAGAL');

  // nomor lain yang hanya berawalan sama bukan duplikat
  d = dunia([{ id: 'F1', nama: 'baru.pdf', teks: bacaFix('ba-1.txt') }], {
    pinjam: [{ id: 'PJM-000009', catatan: 'Impor scan BA nomor 300.2.1/017/BA-PNP/KL/BPBD/20261.' }]
  });
  d.ctx.scanBaFolder();
  assert.equal(d.tabel.PEMINJAMAN.length, 2);
});

test('scan: BA pengembalian hanya menempel catatan + file_scan_url pada peminjaman yang dirujuk', () => {
  const awal = {
    id: 'PJM-000005', status: 'Diserahkan', file_scan_url: '',
    catatan: 'Impor scan BA nomor 300.2.1/017/BA-PNP/KL/BPBD/2026.'
  };
  const d = dunia([{ id: 'F2', nama: 'kembali.pdf', teks: bacaFix('ba-2.txt') }], { pinjam: [awal] });
  const hasil = d.ctx.scanBaFolder();
  assert.equal(hasil.diproses, 1);
  assert.equal(d.tabel.PEMINJAMAN.length, 1);
  assert.equal(d.tabel.PINJAM_ITEM.length, 0);
  assert.equal(d.catatan.update.length, 1);
  const u = d.catatan.update[0];
  assert.equal(u.id, 'PJM-000005');
  assert.deepEqual(Object.keys(u.patch).sort(), ['catatan', 'file_scan_url']);
  assert.equal(u.patch.file_scan_url, 'https://drive.contoh/F2');
  assert.ok(u.patch.catatan.startsWith(awal.catatan));
  assert.ok(u.patch.catatan.indexOf('300.2.1/009/BA-PGB/KL/BPBD/2026') !== -1);
  assert.equal(d.tabel.PEMINJAMAN[0].status, 'Diserahkan');
  assert.equal(d.semuaBerkas.F2.di, 'BA_DIPROSES');
});

test('scan: pengembalian dirujuk lewat nomor DOKUMEN; file_scan_url lama tidak ditimpa', () => {
  const d = dunia([{ id: 'F2', nama: 'kembali.pdf', teks: bacaFix('ba-2.txt') }], {
    pinjam: [{ id: 'PJM-000007', status: 'Diserahkan', file_scan_url: 'https://drive.contoh/LAMA', catatan: '' }],
    dokumen: [{ id: 'DOK-2', pinjam_id: 'PJM-000007', jenis_dok: 'BA_PENEMPATAN', nomor: '300.2.1/017/BA-PNP/KL/BPBD/2026' }]
  });
  d.ctx.scanBaFolder();
  const u = d.catatan.update[0];
  assert.equal(u.id, 'PJM-000007');
  assert.deepEqual(Object.keys(u.patch), ['catatan']);
  assert.ok(u.patch.catatan.indexOf('https://drive.contoh/F2') !== -1);
});

test('scan: pengembalian tanpa peminjaman cocok atau yang sudah ditempel pindah ke BA_GAGAL', () => {
  let d = dunia([{ id: 'F2', nama: 'kembali.pdf', teks: bacaFix('ba-2.txt') }]);
  let hasil = d.ctx.scanBaFolder();
  assert.equal(hasil.gagal, 1);
  assert.equal(d.semuaBerkas.F2.di, 'BA_GAGAL');
  assert.equal(d.catatan.update.length, 0);

  d = dunia([{ id: 'F2', nama: 'kembali lagi.pdf', teks: bacaFix('ba-2.txt') }], {
    pinjam: [{ id: 'PJM-000005', catatan: 'Impor scan BA nomor 300.2.1/017/BA-PNP/KL/BPBD/2026.\nScan BA Pengembalian nomor 300.2.1/009/BA-PGB/KL/BPBD/2026: https://drive.contoh/F0' }]
  });
  hasil = d.ctx.scanBaFolder();
  assert.equal(hasil.gagal, 1);
  assert.equal(d.catatan.update.length, 0);
  assert.equal(d.semuaBerkas.F2.di, 'BA_GAGAL');
});

test('scan: keyakinan rendah, bukan BA, dan OCR gagal ke BA_GAGAL tanpa menghentikan berkas lain', () => {
  const d = dunia([
    { id: 'F5', nama: 'buram.jpg', mime: 'image/jpeg', teks: bacaFix('ba-5.txt') },
    { id: 'F6', nama: 'undangan.pdf', teks: bacaFix('ba-6.txt') },
    { id: 'F7', nama: 'rusak.pdf', gagal: true },
    { id: 'F8', nama: 'catatan.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    { id: 'F1', nama: 'ba haul.pdf', teks: bacaFix('ba-1.txt') }
  ]);
  const hasil = polos(d.ctx.scanBaFolder());
  assert.equal(hasil.diproses, 1);
  assert.equal(hasil.gagal, 3);
  assert.equal(hasil.detail.length, 4);
  for (const id of ['F5', 'F6', 'F7']) assert.equal(d.semuaBerkas[id].di, 'BA_GAGAL', id);
  assert.equal(d.semuaBerkas.F8.di, 'BA_MASUK', 'berkas bukan PDF/JPEG/PNG dibiarkan');
  assert.equal(d.semuaBerkas.F1.di, 'BA_DIPROSES');
  assert.equal(d.tabel.PEMINJAMAN.length, 1);
  hasil.detail.forEach((x) => {
    assert.deepEqual(Object.keys(x).sort(), ['alasan', 'hasil', 'nama']);
  });
  assert.ok(hasil.detail.filter((x) => x.hasil !== 'Diimpor').every((x) => x.alasan !== ''));
  assert.equal(d.catatan.log.length, 4);
  assert.equal(d.catatan.dibuang.length, 3, 'dokumen OCR sementara dibuang (OCR gagal tidak membuat dokumen)');
});

test('scan: berhenti sebelum batas waktu SCAN_BA_MS, sisa berkas tetap di BA_MASUK', () => {
  const berkas = [1, 2, 3, 4].map((i) => ({ id: 'F' + i, nama: 'ba' + i + '.pdf', teks: bacaFix('ba-6.txt') }));
  const d = dunia(berkas, { langkahMs: 100000 });
  const hasil = d.ctx.scanBaFolder();
  assert.ok(hasil.detail.length >= 1 && hasil.detail.length < 4, 'diproses ' + hasil.detail.length);
  assert.ok(d.folder.BA_MASUK.length >= 1);
});

test('scan: pemicu CLOCK asli boleh tanpa admin; pemicu palsu atau handler lain ditolak', () => {
  let d = dunia([{ id: 'F1', nama: 'a.pdf', teks: bacaFix('ba-1.txt') }], { email: '' });
  assert.equal(d.ctx.scanBaFolder(PEMICU_SAH).diproses, 1);

  d = dunia([{ id: 'F1', nama: 'a.pdf', teks: bacaFix('ba-1.txt') }], { email: '' });
  assert.throws(() => d.ctx.scanBaFolder({ triggerUid: 'PALSU' }), /Akses ditolak/);
  assert.throws(() => d.ctx.scanBaFolder({ triggerUid: 'PMC-LAIN' }), /Akses ditolak/);
  assert.throws(() => d.ctx.scanBaFolder(), /Akses ditolak/);
  assert.equal(d.catatan.copy.length, 0);

  d = dunia([], { email: 'orang@luar.id' });
  assert.throws(() => d.ctx.scanBaFolder(), /Akses ditolak/);
});
