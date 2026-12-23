'use strict';
// Tes src/Menu.gs. Dimuat: Config.gs + Stok.gs (kesiapanKarhutla asli, murni) + Menu.gs.
// Repo, Setup, Pengingat, pemindai BA, dan API Google ditiru di memori.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { muatGs, tiruanUtilities, SRC } = require('./helpers/muatGs');

const HARI_INI = '2026-12-19';
const SEKARANG = new Date('2026-12-19T03:00:00Z'); // 11.00 WITA
const SUMBER = fs.readFileSync(path.join(SRC, 'Menu.gs'), 'utf8');

/** Nama fungsi top-level Menu.gs tanpa akhiran `_` (bisa dipanggil klien dan menu). */
const FUNGSI_PUBLIK = (SUMBER.match(/^function\s+([A-Za-z0-9_]+)\s*\(/gm) || [])
  .map((b) => b.replace(/^function\s+/, '').replace(/\s*\($/, ''))
  .filter((n) => !/_$/.test(n));

const PENGATURAN_AWAL = [
  { kunci: 'NAMA_INSTANSI', nilai: 'Badan Penanggulangan Bencana Daerah Kabupaten Banjar', keterangan: 'Nama instansi.' },
  { kunci: 'KONTAK_PUBLIK', nilai: '', keterangan: 'Kontak kantor.' },
  { kunci: 'EMAIL_ADMIN', nilai: 'admin@contoh.test', keterangan: 'Email admin.' },
  { kunci: 'PORTAL_AKTIF', nilai: true, keterangan: 'TRUE atau FALSE.' },
  { kunci: 'STATUS_SIAGA_KARHUTLA', nilai: 'Normal', keterangan: 'Status siaga.' },
  { kunci: 'HARI_PENGINGAT', nilai: 3, keterangan: 'Hari pengingat.' },
  { kunci: 'MAKS_HARI_PENEMPATAN', nilai: 30, keterangan: 'Batas hari penempatan.' },
  { kunci: 'MAKS_PERMOHONAN_PER_JAM', nilai: 20, keterangan: 'Batas permohonan per jam.' },
  { kunci: 'NAMA_KEPALA_PELAKSANA', nilai: '', keterangan: 'Nama Kepala Pelaksana.' },
  { kunci: 'FORMAT_NOMOR_BAST', nilai: '300.2.1/{seq}/BAST/KL/BPBD/{tahun}', keterangan: 'Format nomor BAST.' },
  { kunci: 'FORMAT_NOMOR_SURAT_PERNYATAAN', nilai: '', keterangan: 'Format nomor surat pernyataan.' }
];

/**
 * Konteks baru. `awal` = isi tabel. opsi: {peta, tanpaPindai, urlGagal, url, hasil:{nama: nilai|Error}}.
 * catat.urutan mencatat SETIAP panggilan ke tiruan, berurutan, untuk memeriksa "requireAdmin_ dulu".
 */
function siapkan(awal, opsi) {
  opsi = opsi || {};
  const db = { ASET: [], PEMINJAMAN: [], PINJAM_ITEM: [], PERPANJANGAN: [], PENGATURAN: PENGATURAN_AWAL };
  Object.keys(awal || {}).forEach((k) => { db[k] = awal[k]; });
  Object.keys(db).forEach((k) => { db[k] = db[k].map((b) => Object.assign({}, b)); });
  const catat = {
    urutan: [], tolakAdmin: false, log: [], alert: [], menu: null, dialog: null, templat: [],
    set: [], petaHapus: 0, kedalaman: 0, tulisDiLuarKunci: 0, dipanggil: {}
  };
  const jejak = (apa) => { catat.urutan.push(apa); };
  const hasil = Object.assign({
    setupSipakat: { ok: true, pesan: 'Setup selesai. Sheet, folder Drive, dan pengaturan bawaan sudah siap.', peringatan: [] },
    seedContoh: { ok: true, dilewati: false, pesan: 'Data contoh ditambahkan: 2 lokasi, 8 aset, 1 paket. Semua bertanda CONTOH.' },
    pasangPemicuOtomatis: { ok: true, pesan: 'Pemicu otomatis terpasang: scan BA tiap 15 menit dan pengingat harian jam 07.00 WITA.' },
    scanBaFolder: { diproses: 2, gagal: 1 },
    pengingatHarian: { dikirim: 3, dilewati: 1, daftar: [{ pinjam_id: 'PJM-1', jenis: 'TERLAMBAT', hari: 3 }, { pinjam_id: 'PJM-2', jenis: 'JATUH_TEMPO', hari: 0 }] }
  }, opsi.hasil || {});
  const tiruServer = (nama) => function () {
    jejak(nama);
    catat.dipanggil[nama] = (catat.dipanggil[nama] || 0) + 1;
    if (hasil[nama] instanceof Error) throw hasil[nama];
    return hasil[nama];
  };

  const ui = {
    createMenu(nama) {
      jejak('ui.createMenu');
      const m = { nama, butir: [], ditambahkan: false };
      catat.menu = m;
      const pembangun = {
        addItem(judul, fungsi) { m.butir.push({ judul, fungsi }); return pembangun; },
        addSeparator() { m.butir.push(null); return pembangun; },
        addToUi() { m.ditambahkan = true; }
      };
      return pembangun;
    },
    alert(teks) { jejak('ui.alert'); catat.alert.push(String(teks)); },
    showModalDialog(html, judul) { jejak('ui.showModalDialog'); catat.dialog = { html, judul }; }
  };

  const tiruan = Object.assign(tiruanUtilities(SEKARANG), {
    SpreadsheetApp: { getUi() { jejak('getUi'); return ui; } },
    HtmlService: {
      createTemplateFromFile(nama) {
        jejak('templat');
        catat.templat.push(nama);
        return {
          evaluate() {
            const keluaran = {
              nama, lebar: 0, tinggi: 0, judul: '',
              setWidth(n) { keluaran.lebar = n; return keluaran; },
              setHeight(n) { keluaran.tinggi = n; return keluaran; },
              setTitle(t) { keluaran.judul = t; return keluaran; }
            };
            return keluaran;
          }
        };
      }
    },
    ScriptApp: {
      getService() {
        jejak('ScriptApp.getService');
        return { getUrl() { if (opsi.urlGagal) throw new Error('belum diterbitkan'); return 'url' in opsi ? opsi.url : 'https://script.google.com/macros/s/CONTOH/exec'; } };
      }
    },
    repoGetAll_(kunci) {
      jejak('repoGetAll_:' + kunci);
      if (!db[kunci]) throw new Error('Struktur tabel "' + kunci + '" belum sesuai versi aplikasi. Jalankan menu SIPAKAT > Setup awal untuk memperbarui.');
      return db[kunci].map((b) => Object.assign({}, b));
    },
    repoWithLock_(fn) {
      jejak('repoWithLock_');
      catat.kedalaman++;
      try { return fn(); } finally { catat.kedalaman--; }
    },
    pengaturanGet_(kunci, bawaan) {
      jejak('pengaturanGet_:' + kunci);
      const b = db.PENGATURAN.find((x) => x.kunci === kunci);
      let v = b ? b.nilai : '';
      if (v === true) v = 'TRUE';
      if (v === false) v = 'FALSE';
      return (v === '' || v === undefined || v === null) ? (bawaan === undefined || bawaan === null ? '' : String(bawaan)) : String(v);
    },
    pengaturanSet_(kunci, nilai) {
      jejak('pengaturanSet_:' + kunci);
      if (catat.kedalaman === 0) catat.tulisDiLuarKunci++;
      catat.set.push({ kunci, nilai });
      const b = db.PENGATURAN.find((x) => x.kunci === kunci);
      if (b) b.nilai = nilai; else db.PENGATURAN.push({ kunci, nilai, keterangan: '' });
    },
    logAksi_(aksi, entitas, id, ringkasan) { jejak('logAksi_'); catat.log.push({ aksi, entitas, id, ringkasan }); },
    setupSipakat: tiruServer('setupSipakat'),
    seedContoh: tiruServer('seedContoh'),
    pasangPemicuOtomatis: tiruServer('pasangPemicuOtomatis'),
    pengingatHarian: tiruServer('pengingatHarian')
  });
  if (!opsi.tanpaPindai) tiruan.scanBaFolder = tiruServer('scanBaFolder');
  if (opsi.peta) tiruan.petaHapusCache_ = () => { jejak('petaHapusCache_'); catat.petaHapus++; };

  const c = muatGs(['Config.gs', 'Stok.gs', 'Menu.gs'], tiruan);
  // Config.gs mendefinisikan requireAdmin_ asli; ganti setelah dimuat.
  c.requireAdmin_ = () => {
    jejak('requireAdmin_');
    if (catat.tolakAdmin) throw new Error('Akses ditolak: harus masuk sebagai admin SIPAKAT.');
    return 'admin@contoh.test';
  };
  return { c, db, catat };
}

/** Argumen yang sah untuk tiap fungsi publik, supaya jalur "admin lolos" tidak berhenti di validasi. */
function argumenSah(nama) {
  return nama === 'pengaturanSimpan' ? ['HARI_PENGINGAT', '5'] : [];
}

function pinjam(id, tambahan) {
  return Object.assign({
    id, kode_tiket: 'SPK-2612-' + id.slice(-5).replace(/-/g, 'X'), sumber: 'Portal', status: 'Diajukan', skema: '',
    kategori_peminjam: 'DESA', instansi_peminjam: 'Pemerintah Desa Contoh ' + id, tanggal_mulai: '2026-12-01',
    tanggal_selesai: '2026-12-25', tindak_lanjut: '', dibuat: '2026-12-01T08:00:00'
  }, tambahan || {});
}

// ---------------------------------------------------------------- daftar fungsi

test('Menu.gs: fungsi publik yang diwajibkan kontrak ada, include_ tidak didefinisikan di sini', () => {
  ['onOpen', 'bukaAdmin', 'adminAwal', 'adminRingkasan', 'pengaturanList', 'pengaturanSimpan'].forEach((n) => {
    assert.ok(FUNGSI_PUBLIK.includes(n), n + ' harus ada di Menu.gs');
  });
  assert.equal(/^function\s+include_\s*\(/m.test(SUMBER), false, 'include_ milik PublicApi.gs');
  assert.equal(SUMBER.includes('\u2014'), false, 'tanpa tanda pisah panjang');
});

// ---------------------------------------------------------------- penjaga akses

test('setiap fungsi publik selain onOpen: requireAdmin_ dipanggil paling dulu dan penolakan menghentikan semuanya', () => {
  const diuji = FUNGSI_PUBLIK.filter((n) => n !== 'onOpen');
  assert.ok(diuji.length >= 12, 'jumlah fungsi publik: ' + diuji.join(', '));
  diuji.forEach((nama) => {
    const { c, catat } = siapkan({}, { peta: true });
    catat.tolakAdmin = true;
    assert.throws(() => c[nama].apply(null, argumenSah(nama)), /Akses ditolak/, nama);
    assert.deepEqual(catat.urutan, ['requireAdmin_'], nama + ': tidak boleh ada panggilan lain sebelum atau sesudah penolakan');
    assert.deepEqual(catat.alert, [], nama);
    assert.deepEqual(catat.set, [], nama);
  });
});

test('setiap fungsi publik selain onOpen: saat admin lolos, panggilan pertama tetap requireAdmin_', () => {
  FUNGSI_PUBLIK.filter((n) => n !== 'onOpen').forEach((nama) => {
    const { c, catat } = siapkan({}, { peta: true });
    c[nama].apply(null, argumenSah(nama));
    assert.equal(catat.urutan[0], 'requireAdmin_', nama);
    assert.ok(catat.urutan.length > 1, nama + ' harus melakukan sesuatu setelah lolos');
  });
});

test('setiap fungsi publik selain onOpen: pernyataan pertama di badan fungsi adalah requireAdmin_()', () => {
  FUNGSI_PUBLIK.filter((n) => n !== 'onOpen').forEach((nama) => {
    const pola = new RegExp('^function\\s+' + nama + '\\s*\\([^)]*\\)\\s*\\{\\s*\\n\\s*(?:var\\s+\\w+\\s*=\\s*)?requireAdmin_\\(\\);', 'm');
    assert.ok(pola.test(SUMBER), nama);
  });
});

// ---------------------------------------------------------------- onOpen dan menu

test('onOpen: menu SIPAKAT berisi delapan butir sesuai urutan, tanpa requireAdmin_', () => {
  const { c, catat } = siapkan();
  c.onOpen({});
  assert.equal(catat.urutan.includes('requireAdmin_'), false);
  assert.equal(catat.menu.nama, 'SIPAKAT');
  assert.equal(catat.menu.ditambahkan, true);
  assert.deepEqual(catat.menu.butir.filter(Boolean).map((b) => b.judul), [
    'Buka panel admin', 'Setup awal', 'Isi data contoh', 'Pasang pemicu otomatis', 'Pindai folder BA sekarang',
    'Jalankan pengingat sekarang', 'Buka portal publik', 'Bantuan'
  ]);
  catat.menu.butir.filter(Boolean).forEach((b) => {
    assert.equal(typeof c[b.fungsi], 'function', b.fungsi + ' harus fungsi global');
    assert.ok(FUNGSI_PUBLIK.includes(b.fungsi), b.fungsi + ' harus didefinisikan di Menu.gs');
    assert.equal(/_$/.test(b.fungsi), false, b.fungsi + ' tidak boleh berakhiran _');
  });
  assert.equal(catat.menu.butir[0].fungsi, 'bukaAdmin');
});

function penangan(c, catat, judul) {
  c.onOpen({});
  const butir = catat.menu.butir.filter(Boolean).find((b) => b.judul === judul);
  assert.ok(butir, judul);
  catat.urutan.length = 0;
  return c[butir.fungsi];
}

test('penangan menu: memanggil fungsi yang dituju sekali dan menampilkan hasilnya lewat alert', () => {
  const tabel = [
    ['Setup awal', 'setupSipakat', /Setup selesai/],
    ['Isi data contoh', 'seedContoh', /Data contoh ditambahkan/],
    ['Pasang pemicu otomatis', 'pasangPemicuOtomatis', /Pemicu otomatis terpasang/],
    ['Pindai folder BA sekarang', 'scanBaFolder', /diproses: 2[\s\S]*gagal: 1/],
    ['Jalankan pengingat sekarang', 'pengingatHarian', /2 pengingat[\s\S]*terkirim: 3[\s\S]*tidak terkirim: 1/i]
  ];
  tabel.forEach(([judul, fungsi, pola]) => {
    const { c, catat } = siapkan();
    penangan(c, catat, judul)();
    assert.equal(catat.dipanggil[fungsi], 1, judul);
    assert.equal(catat.alert.length, 1, judul);
    assert.match(catat.alert[0], pola, judul);
    assert.ok(catat.alert[0].startsWith(judul), judul + ': alert diawali nama menu');
    assert.ok(catat.urutan.indexOf('requireAdmin_') < catat.urutan.indexOf(fungsi), judul);
  });
});

test('penangan menu: galat dari fungsi yang dituju ditampilkan lewat alert, tidak dilempar', () => {
  const tabel = [
    ['Setup awal', 'setupSipakat'], ['Isi data contoh', 'seedContoh'], ['Pasang pemicu otomatis', 'pasangPemicuOtomatis'],
    ['Pindai folder BA sekarang', 'scanBaFolder'], ['Jalankan pengingat sekarang', 'pengingatHarian']
  ];
  tabel.forEach(([judul, fungsi]) => {
    const hasil = {};
    hasil[fungsi] = new Error('Sistem sedang sibuk memproses data lain. Coba lagi beberapa saat.');
    const { c, catat } = siapkan({}, { hasil });
    assert.doesNotThrow(() => penangan(c, catat, judul)(), judul);
    assert.equal(catat.alert.length, 1, judul);
    assert.match(catat.alert[0], /tidak berhasil/, judul);
    assert.match(catat.alert[0], /Sistem sedang sibuk/, judul);
  });
});

test('penangan menu: peringatan Setup awal ikut ditampilkan, dipotong bila sangat banyak', () => {
  const peringatan = Array.from({ length: 12 }, (_, i) => 'Sheet ASET kolom ke-' + (i + 1) + ' salah judul.');
  const { c, catat } = siapkan({}, { hasil: { setupSipakat: { ok: false, pesan: 'Setup selesai dengan 12 peringatan struktur tabel.', peringatan } } });
  penangan(c, catat, 'Setup awal')();
  assert.match(catat.alert[0], /12 peringatan/);
  assert.match(catat.alert[0], /kolom ke-1 salah judul/);
  assert.match(catat.alert[0], /dan 4 lainnya/);
  assert.equal(catat.alert[0].includes('kolom ke-12 salah'), false);
});

test('penangan menu: pengingat tanpa daftar memberi tahu bahwa tidak ada yang diingatkan', () => {
  const { c, catat } = siapkan({}, { hasil: { pengingatHarian: { dikirim: 0, dilewati: 0, daftar: [] } } });
  penangan(c, catat, 'Jalankan pengingat sekarang')();
  assert.match(catat.alert[0], /Tidak ada peminjaman yang perlu diingatkan/);
});

test('penangan menu: pindai BA merinci berkas gagal dan memberi tahu bila folder kosong', () => {
  const detail = [{ nama: 'ba-1.pdf', hasil: 'Diimpor', alasan: '' }, { nama: 'ba-2.pdf', hasil: 'Gagal', alasan: 'Nomor BA tidak terbaca.' }];
  let s = siapkan({}, { hasil: { scanBaFolder: { diproses: 1, gagal: 1, detail } } });
  penangan(s.c, s.catat, 'Pindai folder BA sekarang')();
  assert.match(s.catat.alert[0], /ba-2\.pdf: Nomor BA tidak terbaca\./);
  assert.match(s.catat.alert[0], /03_BA_Gagal/);
  assert.equal(s.catat.alert[0].includes('ba-1.pdf'), false);

  s = siapkan({}, { hasil: { scanBaFolder: { diproses: 0, gagal: 0, detail: [] } } });
  penangan(s.c, s.catat, 'Pindai folder BA sekarang')();
  assert.match(s.catat.alert[0], /Tidak ada berkas BA baru di folder 01_BA_Masuk/);
});

test('penangan menu: pindai BA saat BaScanner belum terpasang memberi pesan yang jelas', () => {
  const { c, catat } = siapkan({}, { tanpaPindai: true });
  assert.doesNotThrow(() => penangan(c, catat, 'Pindai folder BA sekarang')());
  assert.match(catat.alert[0], /tidak berhasil/);
  assert.match(catat.alert[0], /belum terpasang/);
});

test('penangan menu: Buka portal publik menampilkan alamat, atau petunjuk bila belum diterbitkan', () => {
  let s = siapkan();
  penangan(s.c, s.catat, 'Buka portal publik')();
  assert.match(s.catat.alert[0], /https:\/\/script\.google\.com\/macros\/s\/CONTOH\/exec/);

  s = siapkan({}, { urlGagal: true });
  assert.doesNotThrow(() => penangan(s.c, s.catat, 'Buka portal publik')());
  assert.match(s.catat.alert[0], /belum punya alamat/);
  assert.equal(/https?:\/\//.test(s.catat.alert[0]), false);

  s = siapkan({}, { url: 'javascript:alert(1)' });
  penangan(s.c, s.catat, 'Buka portal publik')();
  assert.match(s.catat.alert[0], /belum punya alamat/);
});

test('penangan menu: Bantuan menampilkan versi dan langkah pertama', () => {
  const { c, catat } = siapkan();
  penangan(c, catat, 'Bantuan')();
  assert.equal(catat.alert.length, 1);
  assert.match(catat.alert[0], /2\.0\.0/);
  assert.match(catat.alert[0], /Setup awal/);
  assert.equal(catat.alert[0].includes('\u2014'), false);
});

test('bukaAdmin: templat admin/App sebagai dialog modal 1100 x 700', () => {
  const { c, catat } = siapkan();
  c.bukaAdmin();
  assert.deepEqual(catat.templat, ['admin/App']);
  assert.equal(catat.dialog.html.lebar, 1100);
  assert.equal(catat.dialog.html.tinggi, 700);
  assert.equal(typeof catat.dialog.judul, 'string');
  assert.ok(catat.dialog.judul.length > 3);
});

test('urlPortal_: URL_PORTAL menang atas alamat dari Apps Script', () => {
  const { c } = siapkan({}, { url: 'https://script.google.com/macros/s/LAIN/exec' });
  c.pengaturanSet_('URL_PORTAL', 'https://script.google.com/macros/s/RESMI/exec');
  assert.equal(c.urlPortal_(), 'https://script.google.com/macros/s/RESMI/exec');
});

// ---------------------------------------------------------------- adminAwal

test('adminAwal: konfig persis sebelas kunci kontrak, pengguna, dan url_portal', () => {
  const { c } = siapkan();
  const awal = JSON.parse(JSON.stringify(c.adminAwal()));
  assert.deepEqual(Object.keys(awal).sort(), ['konfig', 'pengguna', 'url_portal']);
  assert.deepEqual(Object.keys(awal.konfig).sort(), ['JENIS_DOK', 'JENIS_KEJADIAN', 'JENIS_LOKASI', 'KATEGORI_ASET',
    'KATEGORI_PEMINJAM', 'KECAMATAN', 'KONDISI', 'SKEMA', 'STATUS', 'STATUS_SIAGA', 'TRANSISI']);
  const S = JSON.parse(JSON.stringify(c.SIPAKAT));
  Object.keys(awal.konfig).forEach((k) => assert.deepEqual(awal.konfig[k], S[k], k));
  assert.equal(awal.pengguna, 'admin@contoh.test');
  assert.equal(awal.url_portal, 'https://script.google.com/macros/s/CONTOH/exec');
});

test('adminAwal: url_portal kosong bila layanan web belum diterbitkan atau alamatnya bukan http(s)', () => {
  assert.equal(siapkan({}, { urlGagal: true }).c.adminAwal().url_portal, '');
  assert.equal(siapkan({}, { url: null }).c.adminAwal().url_portal, '');
  assert.equal(siapkan({}, { url: 'javascript:alert(1)' }).c.adminAwal().url_portal, '');
  assert.equal(siapkan({}, { url: 'https://script.google.com/macros/s/CONTOH/dev' }).c.adminAwal().url_portal, '', '/dev hanya terbuka bagi editor');
});

test('adminAwal: mengubah hasil tidak mengubah konstanta SIPAKAT', () => {
  const { c } = siapkan();
  const awal = c.adminAwal();
  awal.konfig.STATUS_SIAGA.push('Karangan');
  awal.konfig.STATUS.DIAJUKAN = 'Lain';
  assert.equal(c.SIPAKAT.STATUS_SIAGA.length, 3);
  assert.equal(c.SIPAKAT.STATUS.DIAJUKAN, 'Diajukan');
});

// ---------------------------------------------------------------- pengaturanList

test('pengaturanList: [{kunci, nilai, keterangan}] dengan nilai selalu teks', () => {
  const { c } = siapkan();
  const daftar = JSON.parse(JSON.stringify(c.pengaturanList()));
  assert.equal(daftar.length, PENGATURAN_AWAL.length);
  daftar.forEach((b) => {
    assert.deepEqual(Object.keys(b), ['kunci', 'nilai', 'keterangan']);
    assert.equal(typeof b.nilai, 'string', b.kunci);
    assert.equal(typeof b.keterangan, 'string', b.kunci);
  });
  const peta = {};
  daftar.forEach((b) => { peta[b.kunci] = b.nilai; });
  assert.equal(peta.PORTAL_AKTIF, 'TRUE');
  assert.equal(peta.HARI_PENGINGAT, '3');
  assert.equal(peta.KONTAK_PUBLIK, '');
  assert.deepEqual(daftar.map((b) => b.kunci), PENGATURAN_AWAL.map((b) => b.kunci), 'urutan sheet dipertahankan');
});

test('pengaturanList: baris tanpa kunci dilewati, FALSE boolean menjadi teks', () => {
  const { c } = siapkan({ PENGATURAN: [{ kunci: '', nilai: 'x', keterangan: '' }, { kunci: 'PORTAL_AKTIF', nilai: false, keterangan: null }] });
  assert.deepEqual(JSON.parse(JSON.stringify(c.pengaturanList())), [{ kunci: 'PORTAL_AKTIF', nilai: 'FALSE', keterangan: '' }]);
});

// ---------------------------------------------------------------- pengaturanSimpan

const TABEL_SAH = [
  // [kunci, masukan, nilai tersimpan]
  ['NAMA_INSTANSI', '  BPBD Kabupaten Banjar  ', 'BPBD Kabupaten Banjar'],
  ['NAMA_INSTANSI', 'a'.repeat(300), 'a'.repeat(300)],
  ['KONTAK_PUBLIK', '', ''],
  ['KONTAK_PUBLIK', null, ''],
  ['KONTAK_PUBLIK', 'Baris satu\nBaris dua\u0007', 'Baris satu Baris dua'],
  ['STATUS_SIAGA_KARHUTLA', 'Normal', 'Normal'],
  ['STATUS_SIAGA_KARHUTLA', 'Siaga Darurat', 'Siaga Darurat'],
  ['STATUS_SIAGA_KARHUTLA', ' Tanggap Darurat ', 'Tanggap Darurat'],
  ['HARI_PENGINGAT', '5', '5'],
  ['HARI_PENGINGAT', 7, '7'],
  ['HARI_PENGINGAT', ' 007 ', '7'],
  ['MAKS_HARI_PENEMPATAN', '14', '14'],
  ['MAKS_PERMOHONAN_PER_JAM', '1', '1'],
  ['PORTAL_AKTIF', 'TRUE', 'TRUE'],
  ['PORTAL_AKTIF', 'false', 'FALSE'],
  ['PORTAL_AKTIF', true, 'TRUE'],
  ['PORTAL_AKTIF', false, 'FALSE'],
  ['EMAIL_ADMIN', '', ''],
  ['EMAIL_ADMIN', ' logistik@contoh.test ', 'logistik@contoh.test'],
  ['EMAIL_ADMIN', 'a@contoh.test; b@contoh.test', 'a@contoh.test,b@contoh.test'],
  ['FORMAT_NOMOR_BAST', '300.2.1/{seq}/BAST/BPBD/{tahun}', '300.2.1/{seq}/BAST/BPBD/{tahun}'],
  ['FORMAT_NOMOR_BAST', '{seq}', '{seq}'],
  ['FORMAT_NOMOR_SURAT_PERNYATAAN', '', '']
];

const TABEL_TOLAK = [
  // [kunci, masukan, pola pesan]
  ['KUNCI_BARU', 'x', /tidak dikenal|tidak ada/i],
  ['', 'x', /tidak dikenal|tidak ada/i],
  [null, 'x', /tidak dikenal|tidak ada/i],
  ['__proto__', 'x', /tidak dikenal|tidak ada/i],
  ['NAMA_INSTANSI', 'a'.repeat(301), /300/],
  ['NAMA_INSTANSI', { a: 1 }, /teks/i],
  ['NAMA_INSTANSI', ['a'], /teks/i],
  ['STATUS_SIAGA_KARHUTLA', 'Siaga', /Normal, Siaga Darurat, Tanggap Darurat/],
  ['STATUS_SIAGA_KARHUTLA', '', /Normal, Siaga Darurat, Tanggap Darurat/],
  ['STATUS_SIAGA_KARHUTLA', 'normal', /Normal, Siaga Darurat, Tanggap Darurat/],
  ['HARI_PENGINGAT', '0', /bilangan bulat/],
  ['HARI_PENGINGAT', '-1', /bilangan bulat/],
  ['HARI_PENGINGAT', '1.5', /bilangan bulat/],
  ['HARI_PENGINGAT', 'tiga', /bilangan bulat/],
  ['HARI_PENGINGAT', '', /bilangan bulat/],
  ['HARI_PENGINGAT', '1e3', /bilangan bulat/],
  ['HARI_PENGINGAT', '10000', /bilangan bulat/],
  ['MAKS_HARI_PENEMPATAN', '0', /bilangan bulat/],
  ['MAKS_HARI_PENEMPATAN', 'x', /bilangan bulat/],
  ['MAKS_PERMOHONAN_PER_JAM', '', /bilangan bulat/],
  ['MAKS_PERMOHONAN_PER_JAM', '2,5', /bilangan bulat/],
  ['PORTAL_AKTIF', 'ya', /TRUE atau FALSE/],
  ['PORTAL_AKTIF', '', /TRUE atau FALSE/],
  ['PORTAL_AKTIF', '1', /TRUE atau FALSE/],
  ['EMAIL_ADMIN', 'bukan-email', /email/i],
  ['EMAIL_ADMIN', 'a@b', /email/i],
  ['EMAIL_ADMIN', 'a@contoh.test, salah', /email/i],
  ['EMAIL_ADMIN', 'a b@contoh.test', /email/i],
  ['FORMAT_NOMOR_BAST', '300.2.1/BAST/{tahun}', /\{seq\}/],
  ['FORMAT_NOMOR_BAST', '{SEQ}', /\{seq\}/],
  ['FORMAT_NOMOR_SURAT_PERNYATAAN', 'SP/{tahun}', /\{seq\}/]
];

test('pengaturanSimpan: tabel nilai yang diterima', () => {
  TABEL_SAH.forEach(([kunci, masukan, tersimpan]) => {
    const { c, catat, db } = siapkan();
    const label = kunci + ' <- ' + JSON.stringify(masukan);
    const hasil = JSON.parse(JSON.stringify(c.pengaturanSimpan(kunci, masukan)));
    assert.deepEqual(hasil, { ok: true, kunci, nilai: tersimpan }, label);
    assert.deepEqual(catat.set, [{ kunci, nilai: tersimpan }], label);
    assert.equal(db.PENGATURAN.find((b) => b.kunci === kunci).nilai, tersimpan, label);
    assert.equal(db.PENGATURAN.length, PENGATURAN_AWAL.length, label + ': tidak menambah baris');
  });
});

test('pengaturanSimpan: tabel nilai yang ditolak, tanpa menulis dan tanpa log', () => {
  TABEL_TOLAK.forEach(([kunci, masukan, pola]) => {
    const { c, catat } = siapkan({}, { peta: true });
    const label = String(kunci) + ' <- ' + JSON.stringify(masukan);
    assert.throws(() => c.pengaturanSimpan(kunci, masukan), pola, label);
    assert.deepEqual(catat.set, [], label);
    assert.deepEqual(catat.log, [], label);
    assert.equal(catat.petaHapus, 0, label);
  });
});

test('pengaturanSimpan: kunci yang lolos pola tetapi belum ada di sheet ditolak', () => {
  const { c, catat } = siapkan({ PENGATURAN: [{ kunci: 'NAMA_INSTANSI', nilai: 'x', keterangan: '' }] });
  assert.throws(() => c.pengaturanSimpan('HARI_PENGINGAT', '5'), /tidak dikenal|tidak ada/i);
  assert.throws(() => c.pengaturanSimpan('STATUS_SIAGA_KARHUTLA', 'Normal'), /tidak dikenal|tidak ada/i);
  assert.deepEqual(catat.set, []);
});

test('pengaturanSimpan: menulis di dalam kunci, mencatat LOG, dan menghapus cache peta bila ada', () => {
  const { c, catat } = siapkan({}, { peta: true });
  c.pengaturanSimpan('STATUS_SIAGA_KARHUTLA', 'Siaga Darurat');
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.equal(catat.log.length, 1);
  assert.equal(catat.log[0].entitas, 'PENGATURAN');
  assert.equal(catat.log[0].id, 'STATUS_SIAGA_KARHUTLA');
  assert.match(catat.log[0].ringkasan, /Normal/);
  assert.match(catat.log[0].ringkasan, /Siaga Darurat/);
  assert.equal(catat.petaHapus, 1);
  const urut = catat.urutan;
  assert.ok(urut.indexOf('pengaturanSet_:STATUS_SIAGA_KARHUTLA') < urut.indexOf('petaHapusCache_'));
});

test('pengaturanSimpan: tetap berhasil bila petaHapusCache_ belum ada', () => {
  const { c, catat } = siapkan();
  assert.equal(c.pengaturanSimpan('PORTAL_AKTIF', 'FALSE').ok, true);
  assert.equal(catat.petaHapus, 0);
  assert.equal(catat.log.length, 1);
});

// ---------------------------------------------------------------- adminRingkasan

const ASET_RINGKASAN = [
  { id: 'AST-1', nama_barang: 'Pompa pemadam jinjing', jumlah: 4, kondisi: 'Baik', dapat_dipinjam: 'TRUE', kritis_karhutla: 'TRUE', cadangan_siaga: 2 },
  { id: 'AST-2', nama_barang: 'Selang pemadam', jumlah: 20, kondisi: 'Baik', dapat_dipinjam: 'TRUE', kritis_karhutla: 'TRUE', cadangan_siaga: 6 },
  { id: 'AST-3', nama_barang: 'Pompa punggung', jumlah: 3, kondisi: 'Rusak Berat', dapat_dipinjam: 'FALSE', kritis_karhutla: 'TRUE', cadangan_siaga: 0 },
  { id: 'AST-4', nama_barang: 'Tenda pengungsi', jumlah: 2, kondisi: 'Baik', dapat_dipinjam: 'TRUE', kritis_karhutla: 'FALSE', cadangan_siaga: 0 }
];

function dataRingkasan() {
  return {
    ASET: ASET_RINGKASAN,
    PEMINJAMAN: [
      pinjam('PJM-01', { status: 'Diajukan', dibuat: '2026-12-10T08:00:00' }),
      pinjam('PJM-02', { status: 'Diajukan', dibuat: '2026-12-11T08:00:00' }),
      pinjam('PJM-03', { status: 'Diverifikasi', skema: 'Penempatan Dukungan Operasional', dibuat: '2026-11-30T23:59:59' }),
      pinjam('PJM-04', { status: 'Disetujui', skema: 'Pinjam Pakai', tanggal_selesai: '2026-12-10', dibuat: '2026-11-02T08:00:00' }),
      // Di luar gudang:
      pinjam('PJM-05', { status: 'Diserahkan', skema: 'Penempatan Dukungan Operasional', tanggal_selesai: '2026-12-09', dibuat: '2026-10-01T08:00:00' }), // terlambat 10
      pinjam('PJM-06', { status: 'Kembali Sebagian', skema: 'Penggunaan Sementara', tanggal_selesai: '2026-12-18', tindak_lanjut: 'Perlu', dibuat: '2026-10-15T08:00:00' }), // terlambat 1
      pinjam('PJM-07', { status: 'Diserahkan', skema: 'Penempatan Dukungan Operasional', tanggal_selesai: '2026-12-19', dibuat: '2026-12-01T08:00:00' }), // hari ini
      pinjam('PJM-08', { status: 'Diserahkan', skema: 'Pinjam Pakai', tanggal_selesai: '2026-12-22', dibuat: '2026-01-05T08:00:00' }), // 3 hari lagi (batas)
      pinjam('PJM-09', { status: 'Diserahkan', skema: 'Pinjam Pakai', tanggal_selesai: '2026-12-23', dibuat: '2025-12-31T08:00:00' }), // 4 hari lagi: di luar rentang
      pinjam('PJM-10', { status: 'Diserahkan', skema: 'Pinjam Pakai', tanggal_selesai: '', dibuat: '2026-06-01T08:00:00' }), // tanpa batas: dilewati
      // Selesai atau tutup:
      pinjam('PJM-11', { status: 'Selesai', skema: 'Pinjam Pakai', tanggal_selesai: '2026-12-01', tindak_lanjut: 'Perlu', dibuat: '2026-06-20T08:00:00' }),
      pinjam('PJM-12', { status: 'Selesai', skema: 'Pinjam Pakai', tanggal_selesai: '2026-12-01', tindak_lanjut: 'Selesai', dibuat: '' }),
      pinjam('PJM-13', { status: 'Ditolak', tanggal_selesai: '2026-12-01', dibuat: '2026-12-19T10:59:00' }),
      pinjam('PJM-14', { status: 'Dibatalkan', tanggal_selesai: '2026-12-20', dibuat: 'bukan tanggal' })
    ],
    PINJAM_ITEM: [
      { id: 'ITM-1', pinjam_id: 'PJM-05', aset_id: 'AST-1', jumlah_diminta: 2, jumlah_disetujui: 2, jumlah_serah: 2, jumlah_kembali: 0, jumlah_hilang: 0 },
      { id: 'ITM-2', pinjam_id: 'PJM-06', aset_id: 'AST-2', jumlah_diminta: 10, jumlah_disetujui: 10, jumlah_serah: 10, jumlah_kembali: 4, jumlah_hilang: 1 },
      { id: 'ITM-3', pinjam_id: 'PJM-04', aset_id: 'AST-1', jumlah_diminta: 1, jumlah_disetujui: 1, jumlah_serah: 0, jumlah_kembali: 0, jumlah_hilang: 0 },
      { id: 'ITM-4', pinjam_id: 'PJM-07', aset_id: 'AST-4', jumlah_diminta: 1, jumlah_disetujui: 1, jumlah_serah: 1, jumlah_kembali: 0, jumlah_hilang: 0 }
    ],
    PERPANJANGAN: [
      { id: 'PPJ-1', pinjam_id: 'PJM-05', status: 'Diajukan' },
      { id: 'PPJ-2', pinjam_id: 'PJM-06', status: 'Diajukan' },
      { id: 'PPJ-3', pinjam_id: 'PJM-07', status: 'Disetujui' },
      { id: 'PPJ-4', pinjam_id: 'PJM-08', status: 'Ditolak' }
    ]
  };
}

test('adminRingkasan: bentuk hasil sesuai kontrak bagian 4 dan 10', () => {
  const { c } = siapkan(dataRingkasan());
  const r = JSON.parse(JSON.stringify(c.adminRingkasan()));
  assert.deepEqual(Object.keys(r).sort(), ['jatuh_tempo', 'kesiapan', 'komposisi', 'menunggu', 'per_bulan', 'per_skema',
    'perpanjangan_menunggu', 'terlambat', 'tindak_lanjut']);
  assert.deepEqual(Object.keys(r.menunggu).sort(), ['diajukan', 'disetujui', 'diverifikasi']);
  assert.deepEqual(Object.keys(r.komposisi).sort(), ['di_gudang', 'di_luar', 'tidak_layak']);
  assert.deepEqual(Object.keys(r.kesiapan).sort(), ['di_luar', 'per_aset', 'peringatan', 'persen_siap', 'siap', 'status_siaga',
    'tidak_layak', 'total_unit']);
});

test('adminRingkasan: antrean kerja dihitung dari PEMINJAMAN dan PERPANJANGAN', () => {
  const { c } = siapkan(dataRingkasan());
  const r = c.adminRingkasan();
  assert.deepEqual(JSON.parse(JSON.stringify(r.menunggu)), { diajukan: 2, diverifikasi: 1, disetujui: 1 });
  assert.equal(r.perpanjangan_menunggu, 2);
  assert.equal(r.tindak_lanjut, 2);
});

test('adminRingkasan: terlambat diurutkan dari yang paling lama, hanya barang yang masih di luar', () => {
  const { c } = siapkan(dataRingkasan());
  const r = JSON.parse(JSON.stringify(c.adminRingkasan()));
  assert.deepEqual(r.terlambat.map((b) => [b.id, b.hari]), [['PJM-05', 10], ['PJM-06', 1]]);
  const b = r.terlambat[0];
  assert.equal(b.kode_tiket, pinjam('PJM-05').kode_tiket);
  assert.equal(b.instansi_peminjam, 'Pemerintah Desa Contoh PJM-05');
  assert.equal(b.tanggal_selesai, '2026-12-09');
  assert.equal(b.status, 'Diserahkan');
  assert.equal(b.skema, 'Penempatan Dukungan Operasional');
});

test('adminRingkasan: jatuh tempo = hari ini sampai HARI_PENGINGAT hari ke depan, terdekat di atas', () => {
  const { c } = siapkan(dataRingkasan());
  const r = JSON.parse(JSON.stringify(c.adminRingkasan()));
  assert.deepEqual(r.jatuh_tempo.map((b) => [b.id, b.hari]), [['PJM-07', 0], ['PJM-08', 3]]);
  assert.deepEqual(Object.keys(r.jatuh_tempo[0]).sort(), ['hari', 'id', 'instansi_peminjam', 'kode_tiket', 'skema', 'status', 'tanggal_selesai']);
});

test('adminRingkasan: rentang jatuh tempo mengikuti pengaturan HARI_PENGINGAT; nilai rusak kembali ke 3', () => {
  const data = dataRingkasan();
  data.PENGATURAN = PENGATURAN_AWAL.map((b) => (b.kunci === 'HARI_PENGINGAT' ? Object.assign({}, b, { nilai: 4 }) : b));
  let r = JSON.parse(JSON.stringify(siapkan(data).c.adminRingkasan()));
  assert.deepEqual(r.jatuh_tempo.map((b) => b.id), ['PJM-07', 'PJM-08', 'PJM-09']);

  data.PENGATURAN = PENGATURAN_AWAL.map((b) => (b.kunci === 'HARI_PENGINGAT' ? Object.assign({}, b, { nilai: 'abc' }) : b));
  r = JSON.parse(JSON.stringify(siapkan(data).c.adminRingkasan()));
  assert.deepEqual(r.jatuh_tempo.map((b) => b.id), ['PJM-07', 'PJM-08']);
});

test('adminRingkasan: tidak pernah memuat data pribadi pemohon', () => {
  const data = dataRingkasan();
  data.PEMINJAMAN.forEach((p) => { p.telepon = '0000-RAHASIA'; p.email = 'rahasia@contoh.test'; p.nip_pj = 'NIP-RAHASIA'; p.pin_hash = 'HASH-RAHASIA'; });
  const teks = JSON.stringify(siapkan(data).c.adminRingkasan());
  ['0000-RAHASIA', 'rahasia@contoh.test', 'NIP-RAHASIA', 'HASH-RAHASIA'].forEach((s) => assert.equal(teks.includes(s), false, s));
});

test('adminRingkasan: kesiapan = kesiapanKarhutla dengan status siaga dari pengaturan', () => {
  const data = dataRingkasan();
  let s = siapkan(data);
  let r = JSON.parse(JSON.stringify(s.c.adminRingkasan()));
  const langsung = JSON.parse(JSON.stringify(
    s.c.kesiapanKarhutla(data.ASET, data.PEMINJAMAN, data.PINJAM_ITEM, HARI_INI, 'Normal')));
  assert.deepEqual(r.kesiapan, langsung);
  assert.equal(r.kesiapan.status_siaga, 'Normal');
  assert.equal(r.kesiapan.total_unit, 27);
  assert.equal(r.kesiapan.di_luar, 7);       // 2 pompa + (10 - 4 - 1) selang
  assert.equal(r.kesiapan.tidak_layak, 3);
  assert.deepEqual(r.kesiapan.peringatan, []);

  data.PENGATURAN = PENGATURAN_AWAL.map((b) => (b.kunci === 'STATUS_SIAGA_KARHUTLA' ? Object.assign({}, b, { nilai: 'Siaga Darurat' }) : b));
  s = siapkan(data);
  r = s.c.adminRingkasan();
  assert.equal(r.kesiapan.status_siaga, 'Siaga Darurat');
  // Pompa jinjing: 4 layak - 2 di luar - 1 dipesan (PJM-04 mencakup hari ini? tidak: selesai 10 Des) = 2, cadangan 2: cukup.
  assert.equal(r.kesiapan.per_aset.find((a) => a.aset_id === 'AST-1').cadangan, 2);
});

test('adminRingkasan: komposisi konsisten dengan kesiapan', () => {
  const r = siapkan(dataRingkasan()).c.adminRingkasan();
  assert.deepEqual(JSON.parse(JSON.stringify(r.komposisi)), { di_gudang: 17, di_luar: 7, tidak_layak: 3 });
  assert.equal(r.komposisi.di_gudang + r.komposisi.di_luar + r.komposisi.tidak_layak, r.kesiapan.total_unit);
});

test('adminRingkasan: per_bulan 12 entri berurutan sampai bulan ini, nol disertakan, dihitung dari kolom dibuat', () => {
  const r = JSON.parse(JSON.stringify(siapkan(dataRingkasan()).c.adminRingkasan()));
  assert.deepEqual(r.per_bulan.map((b) => b.bulan), ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06',
    '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  const peta = {};
  r.per_bulan.forEach((b) => { peta[b.bulan] = b.jumlah; });
  assert.equal(peta['2026-01'], 1);
  assert.equal(peta['2026-02'], 0);
  assert.equal(peta['2026-06'], 2);
  assert.equal(peta['2026-10'], 2);
  assert.equal(peta['2026-11'], 2);
  assert.equal(peta['2026-12'], 4);          // PJM-01, 02, 07, 13
  // PJM-09 (2025-12), PJM-12 (kosong), PJM-14 (bukan tanggal) tidak masuk.
  assert.equal(r.per_bulan.reduce((n, b) => n + b.jumlah, 0), 11);
});

test('adminRingkasan: per_skema memuat ketiga skema, berjalan = barang masih di luar gudang', () => {
  const r = JSON.parse(JSON.stringify(siapkan(dataRingkasan()).c.adminRingkasan()));
  assert.deepEqual(r.per_skema, [
    { skema: 'Pinjam Pakai', berjalan: 3 },
    { skema: 'Penggunaan Sementara', berjalan: 1 },
    { skema: 'Penempatan Dukungan Operasional', berjalan: 2 }
  ]);
});

test('adminRingkasan: sistem kosong menghasilkan nol dan daftar kosong, bukan galat', () => {
  const r = JSON.parse(JSON.stringify(siapkan().c.adminRingkasan()));
  assert.deepEqual(r.menunggu, { diajukan: 0, diverifikasi: 0, disetujui: 0 });
  assert.deepEqual(r.jatuh_tempo, []);
  assert.deepEqual(r.terlambat, []);
  assert.equal(r.perpanjangan_menunggu, 0);
  assert.equal(r.tindak_lanjut, 0);
  assert.equal(r.kesiapan.total_unit, 0);
  assert.equal(r.kesiapan.persen_siap, 0);
  assert.deepEqual(r.komposisi, { di_gudang: 0, di_luar: 0, tidak_layak: 0 });
  assert.equal(r.per_bulan.length, 12);
  assert.equal(r.per_bulan.every((b) => b.jumlah === 0), true);
  assert.equal(r.per_skema.every((b) => b.berjalan === 0), true);
});

test('adminRingkasan: galat struktur tabel diteruskan apa adanya (menyuruh Setup awal)', () => {
  const data = dataRingkasan();
  const { c, db } = siapkan(data);
  delete db.PERPANJANGAN;
  assert.throws(() => c.adminRingkasan(), /Setup awal/);
});

test('adminRingkasan: tidak menulis apa pun', () => {
  const { c, catat } = siapkan(dataRingkasan(), { peta: true });
  c.adminRingkasan();
  assert.deepEqual(catat.set, []);
  assert.deepEqual(catat.log, []);
  assert.equal(catat.petaHapus, 0);
});

test('adminRingkasan: tanggal_selesai berupa Date dari sheet tetap terbaca', () => {
  const data = dataRingkasan();
  data.PEMINJAMAN = [pinjam('PJM-20', { status: 'Diserahkan', skema: 'Pinjam Pakai', tanggal_selesai: new Date('2026-12-16T16:00:00Z') })]; // 17 Des WITA
  const { c, db } = siapkan(data);
  db.PEMINJAMAN[0].tanggal_selesai = new Date('2026-12-16T16:00:00Z');
  const r = JSON.parse(JSON.stringify(c.adminRingkasan()));
  assert.deepEqual(r.terlambat.map((b) => [b.id, b.hari, b.tanggal_selesai]), [['PJM-20', 2, '2026-12-17']]);
});
