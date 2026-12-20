/**
 * SIPAKAT BPBD Banjar: menu Google Sheets, panel admin, ringkasan, dan pengaturan (pemilik: A0).
 * Semua fungsi tanpa akhiran `_` di file ini memanggil requireAdmin_() di baris pertama, kecuali onOpen.
 * include_ TIDAK didefinisikan di sini (milik PublicApi.gs).
 */

/** Kunci pengaturan yang nilainya bilangan bulat positif. */
var MENU_KUNCI_ANGKA_ = ['HARI_PENGINGAT', 'MAKS_HARI_PENEMPATAN', 'MAKS_PERMOHONAN_PER_JAM'];
var MENU_PANJANG_NILAI_ = 300;
var MENU_ANGKA_MAKS_ = 9999;
var MENU_PERINGATAN_MAKS_ = 8;
var MENU_HARI_PENGINGAT_BAWAAN_ = 3;
var MENU_LABEL_PENGINGAT_ = {
  AKAN_JATUH_TEMPO: 'akan jatuh tempo',
  JATUH_TEMPO: 'jatuh tempo hari ini',
  TERLAMBAT: 'terlambat',
  BELUM_DISERAHKAN: 'disetujui tetapi belum diserahkan'
};

// ------------------------------------------------------------------ menu

/** Pemicu sederhana: membangun menu SIPAKAT. Tidak menyentuh data, jadi tanpa requireAdmin_. */
function onOpen(e) {
  SpreadsheetApp.getUi().createMenu('SIPAKAT')
    .addItem('Buka panel admin', 'bukaAdmin')
    .addSeparator()
    .addItem('Setup awal', 'menuSetupAwal')
    .addItem('Isi data contoh', 'menuIsiDataContoh')
    .addItem('Pasang pemicu otomatis', 'menuPasangPemicu')
    .addSeparator()
    .addItem('Pindai folder BA sekarang', 'menuPindaiBa')
    .addItem('Jalankan pengingat sekarang', 'menuJalankanPengingat')
    .addSeparator()
    .addItem('Buka portal publik', 'menuBukaPortal')
    .addItem('Bantuan', 'menuBantuan')
    .addToUi();
}

/** Panel admin sebagai dialog modal 1100 x 700 di Google Sheets. */
function bukaAdmin() {
  requireAdmin_();
  var html = HtmlService.createTemplateFromFile('admin/App').evaluate()
    .setWidth(1100)
    .setHeight(700);
  SpreadsheetApp.getUi().showModalDialog(html, 'Panel admin SIPAKAT');
}

function menuSetupAwal() {
  requireAdmin_();
  menuJalankan_('Setup awal', function () { return setupSipakat(); }, menuRingkasHasil_);
}

function menuIsiDataContoh() {
  requireAdmin_();
  menuJalankan_('Isi data contoh', function () { return seedContoh(); }, menuRingkasHasil_);
}

function menuPasangPemicu() {
  requireAdmin_();
  menuJalankan_('Pasang pemicu otomatis', function () { return pasangPemicuOtomatis(); }, menuRingkasHasil_);
}

function menuPindaiBa() {
  requireAdmin_();
  menuJalankan_('Pindai folder BA sekarang', function () {
    if (typeof scanBaFolder !== 'function') {
      throw new Error('Pemindai BA belum terpasang di proyek ini. Pastikan BaScanner.gs ikut diunggah, lalu coba lagi.');
    }
    return scanBaFolder();
  }, menuRingkasPindai_);
}

function menuJalankanPengingat() {
  requireAdmin_();
  menuJalankan_('Jalankan pengingat sekarang', function () { return pengingatHarian(); }, menuRingkasPengingat_);
}

function menuBukaPortal() {
  requireAdmin_();
  var url = menuUrlPortal_();
  var teks = url
    ? 'Buka portal publik\n\nAlamat portal publik:\n' + url + '\n\nSalin alamat ini ke peramban, atau bagikan ke pemohon.'
    : 'Buka portal publik\n\nPortal publik belum punya alamat. Terbitkan dulu lewat Apps Script: Terapkan, Penerapan baru, ' +
      'jenis Aplikasi web (jalankan sebagai Saya, akses Siapa saja). Setelah itu pilih menu ini lagi.';
  SpreadsheetApp.getUi().alert(teks);
}

function menuBantuan() {
  requireAdmin_();
  SpreadsheetApp.getUi().alert([
    'Bantuan',
    '',
    SIPAKAT.NAMA + ' versi ' + SIPAKAT.VERSI + ' (' + SIPAKAT.KEPANJANGAN + ').',
    '',
    'Langkah pertama:',
    '1. Setup awal: membuat sheet, folder Drive, dan pengaturan bawaan.',
    '2. Isi data contoh (boleh dilewati): menambah aset bertanda CONTOH untuk mencoba aplikasi.',
    '3. Buka panel admin, tab Pengaturan: isi nama pejabat, email admin, dan kontak publik.',
    '4. Pasang pemicu otomatis: pengingat jatuh tempo harian dan pindai folder BA tiap 15 menit.',
    '5. Buka portal publik: alamat portal untuk pemohon.',
    '',
    'Menu ini hanya bisa dipakai akun admin SIPAKAT. Akun admin tambahan diatur di Script Properties dengan kunci ' +
      SIPAKAT.PROP.ADMIN_EMAILS + ' (pisahkan dengan koma).'
  ].join('\n'));
}

/** Menjalankan fn, lalu menampilkan hasil atau galatnya dalam satu alert. Tidak melempar. */
function menuJalankan_(judul, fn, ringkas) {
  var ui = SpreadsheetApp.getUi();
  var teks;
  try {
    teks = judul + '\n\n' + ringkas(fn());
  } catch (e) {
    console.error('Menu "' + judul + '" gagal: ' + (e && e.stack ? e.stack : e));
    teks = judul + ' tidak berhasil.\n\n' + menuPesanGalat_(e) +
      '\n\nPerbaiki penyebabnya, lalu pilih menu ini lagi.';
  }
  ui.alert(teks);
}

function menuPesanGalat_(e) {
  var p = e && e.message ? String(e.message) : String(e || '');
  return p || 'Terjadi kesalahan yang tidak dikenal. Lihat log eksekusi Apps Script.';
}

function menuDaftarPeringatan_(daftar) {
  if (!daftar || !daftar.length) return '';
  var tampil = daftar.slice(0, MENU_PERINGATAN_MAKS_).map(function (p) { return '- ' + p; });
  if (daftar.length > MENU_PERINGATAN_MAKS_) tampil.push('dan ' + (daftar.length - MENU_PERINGATAN_MAKS_) + ' lainnya.');
  return '\n\nPeringatan:\n' + tampil.join('\n');
}

/** Hasil {ok, pesan, peringatan} dari Setup.gs menjadi teks alert. */
function menuRingkasHasil_(h) {
  if (h === null || h === undefined) return 'Selesai.';
  if (typeof h !== 'object') return String(h);
  return (h.pesan ? String(h.pesan) : 'Selesai.') + menuDaftarPeringatan_(h.peringatan);
}

/** Hasil scanBaFolder {diproses, gagal, detail:[{nama, hasil, alasan}]} menjadi teks alert. */
function menuRingkasPindai_(h) {
  if (h === null || h === undefined || typeof h !== 'object') return h ? String(h) : 'Pemindaian selesai.';
  var diproses = Number(h.diproses) || 0;
  var gagal = Number(h.gagal) || 0;
  if (!diproses && !gagal) {
    return 'Tidak ada berkas BA baru di folder ' + SIPAKAT.FOLDERS.BA_MASUK + '.';
  }
  var baris = ['Berkas diproses: ' + diproses + '.', 'Berkas gagal: ' + gagal + '.'];
  var galat = (h.detail || []).filter(function (d) { return d && d.hasil === 'Gagal'; });
  if (galat.length) {
    var tampil = galat.slice(0, MENU_PERINGATAN_MAKS_).map(function (d) { return '- ' + d.nama + ': ' + d.alasan; });
    if (galat.length > MENU_PERINGATAN_MAKS_) tampil.push('dan ' + (galat.length - MENU_PERINGATAN_MAKS_) + ' lainnya.');
    baris.push('', 'Yang gagal:', tampil.join('\n'));
  }
  if (gagal) {
    baris.push('', 'Berkas yang gagal dipindah ke folder ' + SIPAKAT.FOLDERS.BA_GAGAL + '. Periksa berkasnya, lalu taruh lagi di ' +
      SIPAKAT.FOLDERS.BA_MASUK + ' atau catat manual di tab Permohonan.');
  }
  if (diproses) {
    baris.push('', 'BA yang terbaca menjadi draf permohonan berstatus Diajukan di tab Permohonan. ' +
      'BA pengembalian hanya ditempel sebagai catatan pada peminjaman yang dirujuk.');
  }
  return baris.join('\n');
}

/** Hasil pengingatHarian {dikirim, dilewati, daftar} menjadi teks alert. */
function menuRingkasPengingat_(h) {
  h = h || {};
  var daftar = h.daftar || [];
  if (!daftar.length) return 'Tidak ada peminjaman yang perlu diingatkan hari ini.';
  var perJenis = {};
  daftar.forEach(function (r) { perJenis[r.jenis] = (perJenis[r.jenis] || 0) + 1; });
  var rincian = Object.keys(perJenis).map(function (j) {
    return perJenis[j] + ' ' + (MENU_LABEL_PENGINGAT_[j] || j.toLowerCase().replace(/_/g, ' '));
  }).join(', ');
  var dikirim = Number(h.dikirim) || 0;
  var dilewati = Number(h.dilewati) || 0;
  var baris = [
    daftar.length + ' pengingat dihitung (' + rincian + ').',
    'Email terkirim: ' + dikirim + '.',
    'Email tidak terkirim: ' + dilewati + '.'
  ];
  if (dilewati) baris.push('Email yang tidak terkirim dicoba lagi saat pengingat berikutnya berjalan.');
  if (!dikirim) baris.push('Bila tidak ada email terkirim, periksa EMAIL_ADMIN di tab Pengaturan panel admin.');
  return baris.join('\n');
}

/** Alamat Web App bila sudah diterbitkan dan berupa http(s); selain itu ''. */
function menuUrlPortal_() {
  var url = '';
  try {
    url = ScriptApp.getService().getUrl() || '';
  } catch (e) {
    url = '';
  }
  url = String(url);
  return /^https?:\/\/[^\s]+$/i.test(url) ? url : '';
}

// ------------------------------------------------------------------ data panel admin

/** Konfigurasi untuk klien admin. Salinan, jadi klien tidak bisa mengubah SIPAKAT. */
function adminAwal() {
  var pengguna = requireAdmin_();
  var kunci = ['STATUS', 'TRANSISI', 'SKEMA', 'KATEGORI_PEMINJAM', 'KATEGORI_ASET', 'KONDISI', 'JENIS_LOKASI',
    'JENIS_KEJADIAN', 'KECAMATAN', 'JENIS_DOK', 'STATUS_SIAGA'];
  var konfig = {};
  kunci.forEach(function (k) { konfig[k] = JSON.parse(JSON.stringify(SIPAKAT[k])); });
  return { konfig: konfig, pengguna: pengguna || '', url_portal: menuUrlPortal_() };
}

/** 'yyyy-MM-dd' atau Date -> 'yyyy-MM-dd'; selain itu ''. */
function menuTanggal_(v) {
  if (!v) return '';
  var t = fmtTanggal_(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
}

/** Bulan 'yyyy-MM' dari kolom dibuat (teks WITA atau Date); selain itu ''. */
function menuBulan_(v) {
  if (!v) return '';
  var t = Object.prototype.toString.call(v) === '[object Date]'
    ? Utilities.formatDate(v, SIPAKAT.TZ, 'yyyy-MM-dd') : String(v);
  return /^\d{4}-(0[1-9]|1[0-2])/.test(t) ? t.slice(0, 7) : '';
}

/** 12 bulan berurutan yang berakhir di bulan hariIni ('yyyy-MM-dd'). Murni. */
function menuDuaBelasBulan_(hariIni) {
  var th = +hariIni.slice(0, 4);
  var bl = +hariIni.slice(5, 7);
  var daftar = [];
  for (var i = 11; i >= 0; i--) {
    var b = bl - i;
    var t = th;
    while (b < 1) { b += 12; t -= 1; }
    daftar.push(t + '-' + (b < 10 ? '0' : '') + b);
  }
  return daftar;
}

function menuBarisTenggat_(p, selesai, hari) {
  return {
    id: p.id, kode_tiket: String(p.kode_tiket || ''), instansi_peminjam: String(p.instansi_peminjam || ''),
    tanggal_selesai: selesai, status: p.status, skema: String(p.skema || ''), hari: hari
  };
}

/**
 * Ringkasan panel admin: kesiapsiagaan karhutla, antrean kerja, tenggat, dan angka dasbor (kontrak 4 dan 10).
 * Hanya membaca. Tidak memuat data pribadi pemohon.
 */
function adminRingkasan() {
  requireAdmin_();
  var hariIni = hariIni_();
  var statusSiaga = pengaturanGet_('STATUS_SIAGA_KARHUTLA', SIPAKAT.STATUS_SIAGA[0]);
  if (SIPAKAT.STATUS_SIAGA.indexOf(statusSiaga) === -1) statusSiaga = SIPAKAT.STATUS_SIAGA[0];
  var teksHari = String(pengaturanGet_('HARI_PENGINGAT', String(MENU_HARI_PENGINGAT_BAWAAN_))).trim();
  var hariPengingat = /^\d{1,4}$/.test(teksHari) ? parseInt(teksHari, 10) : MENU_HARI_PENGINGAT_BAWAAN_;

  var aset = repoGetAll_('ASET');
  var pinjam = repoGetAll_('PEMINJAMAN');
  var item = repoGetAll_('PINJAM_ITEM');
  var perpanjangan = repoGetAll_('PERPANJANGAN');

  var kesiapan = kesiapanKarhutla(aset, pinjam, item, hariIni, statusSiaga);
  var S = SIPAKAT.STATUS;
  var menunggu = { diajukan: 0, diverifikasi: 0, disetujui: 0 };
  var tindakLanjut = 0;
  var terlambat = [];
  var jatuhTempo = [];
  var bulan = menuDuaBelasBulan_(hariIni);
  var perBulan = {};
  bulan.forEach(function (b) { perBulan[b] = 0; });
  var skemaNilai = Object.keys(SIPAKAT.SKEMA).map(function (k) { return SIPAKAT.SKEMA[k]; });
  var perSkema = {};
  skemaNilai.forEach(function (s) { perSkema[s] = 0; });

  pinjam.forEach(function (p) {
    if (p.status === S.DIAJUKAN) menunggu.diajukan++;
    else if (p.status === S.DIVERIFIKASI) menunggu.diverifikasi++;
    else if (p.status === S.DISETUJUI) menunggu.disetujui++;
    if (p.tindak_lanjut === 'Perlu') tindakLanjut++;

    var b = menuBulan_(p.dibuat);
    if (b && Object.prototype.hasOwnProperty.call(perBulan, b)) perBulan[b]++;

    if (SIPAKAT.STATUS_DI_LUAR.indexOf(p.status) === -1) return;
    if (Object.prototype.hasOwnProperty.call(perSkema, p.skema)) perSkema[p.skema]++;
    var selesai = menuTanggal_(p.tanggal_selesai);
    if (!selesai) return;
    var sisa = selisihHari_(hariIni, selesai);
    if (sisa < 0) terlambat.push(menuBarisTenggat_(p, selesai, -sisa));
    else if (sisa <= hariPengingat) jatuhTempo.push(menuBarisTenggat_(p, selesai, sisa));
  });

  terlambat.sort(function (a, b) { return b.hari - a.hari || (a.id < b.id ? -1 : 1); });
  jatuhTempo.sort(function (a, b) { return a.hari - b.hari || (a.id < b.id ? -1 : 1); });

  var perpanjanganMenunggu = perpanjangan.filter(function (x) {
    return x.status === SIPAKAT.STATUS_PERPANJANGAN.DIAJUKAN;
  }).length;

  return {
    kesiapan: kesiapan,
    menunggu: menunggu,
    jatuh_tempo: jatuhTempo,
    terlambat: terlambat,
    perpanjangan_menunggu: perpanjanganMenunggu,
    tindak_lanjut: tindakLanjut,
    komposisi: {
      di_gudang: Math.max(0, kesiapan.total_unit - kesiapan.di_luar - kesiapan.tidak_layak),
      di_luar: kesiapan.di_luar,
      tidak_layak: kesiapan.tidak_layak
    },
    per_bulan: bulan.map(function (b) { return { bulan: b, jumlah: perBulan[b] }; }),
    per_skema: skemaNilai.map(function (s) { return { skema: s, berjalan: perSkema[s] }; })
  };
}

// ------------------------------------------------------------------ pengaturan

function menuTeksNilai_(v) {
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  if (v === null || v === undefined) return '';
  return String(v);
}

/** Semua baris PENGATURAN, urutan sheet, nilai selalu teks. */
function pengaturanList() {
  requireAdmin_();
  return repoGetAll_('PENGATURAN').filter(function (b) {
    return b.kunci !== null && b.kunci !== undefined && String(b.kunci).trim() !== '';
  }).map(function (b) {
    return { kunci: String(b.kunci), nilai: menuTeksNilai_(b.nilai), keterangan: menuTeksNilai_(b.keterangan) };
  });
}

/** Membersihkan dan memeriksa nilai untuk satu kunci. Melempar galat berpesan jelas. Murni. */
function menuValidasiPengaturan_(kunci, nilai) {
  if (nilai !== null && typeof nilai === 'object') throw new Error('Nilai pengaturan harus berupa teks.');
  var v = menuTeksNilai_(nilai).replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/ {2,}/g, ' ').trim();
  if (v.length > MENU_PANJANG_NILAI_) {
    throw new Error('Nilai ' + kunci + ' terlalu panjang (' + v.length + ' karakter). Batasnya ' + MENU_PANJANG_NILAI_ + ' karakter.');
  }

  if (kunci === 'STATUS_SIAGA_KARHUTLA') {
    if (SIPAKAT.STATUS_SIAGA.indexOf(v) === -1) {
      throw new Error('Status siaga harus salah satu dari: ' + SIPAKAT.STATUS_SIAGA.join(', ') + '.');
    }
    return v;
  }
  if (MENU_KUNCI_ANGKA_.indexOf(kunci) !== -1) {
    var n = /^\d+$/.test(v) ? parseInt(v, 10) : NaN;
    if (!(n >= 1 && n <= MENU_ANGKA_MAKS_)) {
      throw new Error(kunci + ' harus bilangan bulat dari 1 sampai ' + MENU_ANGKA_MAKS_ + ', tanpa koma atau titik.');
    }
    return String(n);
  }
  if (kunci === 'PORTAL_AKTIF') {
    var u = v.toUpperCase();
    if (u !== 'TRUE' && u !== 'FALSE') throw new Error('PORTAL_AKTIF harus TRUE atau FALSE.');
    return u;
  }
  if (kunci === 'EMAIL_ADMIN') {
    if (!v) return '';
    var alamat = v.split(/[,;]/).map(function (s) { return s.trim(); }).filter(String);
    var salah = alamat.filter(function (a) { return !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(a); });
    if (salah.length || !alamat.length) {
      throw new Error('Alamat email tidak sah: ' + (salah.join(', ') || v) + '. Pisahkan beberapa email dengan koma.');
    }
    return alamat.join(',');
  }
  if (/^FORMAT_NOMOR_/.test(kunci)) {
    if (v && v.indexOf('{seq}') === -1) {
      throw new Error('Format nomor harus memuat {seq} (nomor urut), mis. 300.2.1/{seq}/BAST/KL/BPBD/{tahun}. ' +
        'Kosongkan bila dokumen ini tanpa nomor.');
    }
    return v;
  }
  return v;
}

/** Menyimpan satu pengaturan yang kuncinya sudah ada. -> {ok, kunci, nilai}. */
function pengaturanSimpan(kunci, nilai) {
  requireAdmin_();
  var k = (typeof kunci === 'string') ? kunci.trim() : '';
  if (!k) throw new Error('Kunci pengaturan tidak dikenal. Muat ulang daftar pengaturan, lalu coba lagi.');
  var bersih = menuValidasiPengaturan_(k, nilai);

  var lama = repoWithLock_(function () {
    var baris = null;
    repoGetAll_('PENGATURAN').forEach(function (b) { if (!baris && String(b.kunci) === k) baris = b; });
    if (!baris) throw new Error('Kunci pengaturan "' + k + '" tidak dikenal. Jalankan Setup awal bila kunci bawaan hilang.');
    var sebelum = menuTeksNilai_(baris.nilai);
    pengaturanSet_(k, bersih);
    return sebelum;
  });

  logAksi_('UBAH_PENGATURAN', 'PENGATURAN', k, '"' + lama.slice(0, 120) + '" menjadi "' + bersih.slice(0, 120) + '"');
  if (typeof petaHapusCache_ === 'function') {
    try { petaHapusCache_(); } catch (e) { console.error('petaHapusCache_ gagal: ' + e); }
  }
  return { ok: true, kunci: k, nilai: bersih };
}
