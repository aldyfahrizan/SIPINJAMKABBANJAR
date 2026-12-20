/**
 * SIPAKAT — lapisan data di atas Google Sheets.
 * Kolom dipetakan menurut urutan SIPAKAT.HEADERS (bukan dengan membaca baris header);
 * baris header hanya dicek sekali per sheet per eksekusi.
 * Semua tulis lewat repoWithLock_ supaya nomor id dan nomor baris tidak bertabrakan
 * dengan eksekusi lain.
 */

/** Keadaan per eksekusi. tabel[kunci] = { sheet, kolom, baris } dengan baris[i] = baris sheet ke i+2 (null = baris kosong). */
var REPO_ = { tabel: {}, kedalaman: 0, kotor: false };

function repoInvalidate_() {
  REPO_.tabel = {};
}

function repoAdalahTanggal_(v) {
  return Object.prototype.toString.call(v) === '[object Date]';
}

/** Teks angka yang nilainya tidak berubah bila dijadikan angka (bukan '0812', bukan NIP 18 digit). */
function repoAngkaSah_(v) {
  return /^-?\d+(\.\d+)?$/.test(v) && String(Number(v)) === v && v.replace(/\D/g, '').length <= 15;
}

/**
 * Nilai yang disimpan, disamakan dengan yang nanti dibaca ulang dari sheet: kosong = '',
 * Date = teks 'yyyy-MM-dd', teks angka sah = angka (agar tidak ditafsir menurut locale
 * spreadsheet, mis. '114.849' menjadi 114849), selain teks/angka/boolean dijadikan teks.
 */
function repoNilai_(v) {
  if (v === null || v === undefined) return '';
  if (repoAdalahTanggal_(v)) return fmtTanggal_(v);
  var jenis = typeof v;
  if (jenis === 'string') return repoAngkaSah_(v) ? Number(v) : v;
  return jenis === 'number' || jenis === 'boolean' ? v : String(v);
}

/**
 * Nilai yang aman dikirim ke sel. Awalan kutip tunggal membuat Sheets menyimpan isi sel
 * sebagai teks apa adanya (kutipnya sendiri tidak ikut tersimpan):
 * - teks berawalan = + - @ (setelah spasi/tab/CR) agar tidak dijalankan sebagai rumus;
 * - teks mirip angka yang akan rusak bila dijadikan angka oleh Sheets (nol di depan pada
 *   nomor telepon, NIP 18 digit yang melampaui ketelitian angka).
 * Angka sah seperti -3.4135 dikirim sebagai angka, tanpa kutip.
 */
function repoAmanSel_(v) {
  v = repoNilai_(v);
  if (typeof v !== 'string') return v;
  return /^\s*[=+\-@]/.test(v) || /^-?\d+(\.\d+)?$/.test(v) ? "'" + v : v;
}

function repoGalatStruktur_(nama) {
  return new Error('Struktur tabel "' + nama + '" belum sesuai versi aplikasi. ' +
    'Jalankan menu SIPAKAT > Setup awal untuk memperbarui.');
}

/** Memuat satu sheet ke cache (sekali per eksekusi) dan mengecek baris header. */
function repoTabel_(kunci) {
  var t = REPO_.tabel[kunci];
  if (t) return t;
  var nama = SIPAKAT.SHEETS[kunci];
  var kolom = SIPAKAT.HEADERS[kunci];
  if (!nama || !kolom) throw new Error('Tabel tidak dikenal: ' + kunci);
  var sheet = getSpreadsheet_().getSheetByName(nama);
  if (!sheet) throw repoGalatStruktur_(nama);
  var nilai = sheet.getDataRange().getValues();
  var kepala = nilai[0] || [];
  var i, r;
  for (i = 0; i < kolom.length; i++) {
    if (String(kepala[i] === undefined || kepala[i] === null ? '' : kepala[i]).trim() !== kolom[i]) {
      throw repoGalatStruktur_(nama);
    }
  }
  var baris = [];
  for (r = 1; r < nilai.length; r++) {
    var obj = {};
    var berisi = false;
    for (i = 0; i < kolom.length; i++) {
      var v = nilai[r][i];
      if (v === undefined || v === null) v = '';
      if (repoAdalahTanggal_(v)) v = fmtTanggal_(v);
      if (v !== '') berisi = true;
      obj[kolom[i]] = v;
    }
    baris.push(berisi ? obj : null);
  }
  t = { sheet: sheet, kolom: kolom, baris: baris };
  REPO_.tabel[kunci] = t;
  return t;
}

function repoSalin_(t, obj) {
  var salinan = {};
  for (var i = 0; i < t.kolom.length; i++) salinan[t.kolom[i]] = obj[t.kolom[i]];
  return salinan;
}

/** Indeks baris (dalam t.baris) yang kolom `kolom`-nya sama dengan `nilai`, atau -1. */
function repoCari_(t, kolom, nilai) {
  var dicari = String(nilai);
  for (var i = 0; i < t.baris.length; i++) {
    if (t.baris[i] && String(t.baris[i][kolom]) === dicari) return i;
  }
  return -1;
}

function repoNilaiBaris_(t, obj) {
  return t.kolom.map(function (k) { return repoAmanSel_(obj[k]); });
}

/** Menulis ulang satu baris yang sudah ada dengan satu setValues. */
function repoTulisBaris_(t, i) {
  t.sheet.getRange(i + 2, 1, 1, t.kolom.length).setValues([repoNilaiBaris_(t, t.baris[i])]);
  REPO_.kotor = true;
}

function repoGetAll_(kunci) {
  var t = repoTabel_(kunci);
  var hasil = [];
  for (var i = 0; i < t.baris.length; i++) {
    if (t.baris[i]) hasil.push(repoSalin_(t, t.baris[i]));
  }
  return hasil;
}

function repoGetById_(kunci, id) {
  var t = repoTabel_(kunci);
  if (id === undefined || id === null || id === '') return null;
  var i = repoCari_(t, 'id', id);
  return i === -1 ? null : repoSalin_(t, t.baris[i]);
}

/** Nomor id berikutnya. Panggil di dalam repoWithLock_ (repoInsert_ sudah melakukannya). */
function repoNextId_(kunci) {
  var awalan = SIPAKAT.ID_PREFIX[kunci];
  if (!awalan) throw new Error('Tabel ' + kunci + ' tidak memakai id.');
  var t = repoTabel_(kunci);
  var pola = new RegExp('^' + awalan + '-(\\d+)$');
  var maks = 0;
  for (var i = 0; i < t.baris.length; i++) {
    var cocok = t.baris[i] ? pola.exec(String(t.baris[i].id)) : null;
    if (cocok && Number(cocok[1]) > maks) maks = Number(cocok[1]);
  }
  var nomor = String(maks + 1);
  while (nomor.length < 6) nomor = '0' + nomor;
  return awalan + '-' + nomor;
}

function repoInsert_(kunci, obj) {
  return repoWithLock_(function () {
    var t = repoTabel_(kunci);
    var baru = {};
    var punya = {};
    t.kolom.forEach(function (k) {
      punya[k] = true;
      baru[k] = repoNilai_(obj ? obj[k] : '');
    });
    if (punya.id) {
      if (baru.id === '') baru.id = repoNextId_(kunci);
      else if (repoCari_(t, 'id', baru.id) !== -1) {
        throw new Error('ID ' + baru.id + ' sudah dipakai di tabel ' + SIPAKAT.SHEETS[kunci] + '.');
      }
    }
    var kini = nowIso_();
    if (punya.dibuat && baru.dibuat === '') baru.dibuat = kini;
    if (punya.diubah) baru.diubah = kini;
    t.sheet.appendRow(repoNilaiBaris_(t, baru));
    REPO_.kotor = true;
    t.baris.push(baru);
    return repoSalin_(t, baru);
  });
}

function repoUpdate_(kunci, id, patch) {
  return repoWithLock_(function () {
    var t = repoTabel_(kunci);
    var i = id === undefined || id === null || id === '' ? -1 : repoCari_(t, 'id', id);
    if (i === -1) throw new Error('Data ' + SIPAKAT.SHEETS[kunci] + ' dengan id "' + id + '" tidak ditemukan.');
    var baris = t.baris[i];
    t.kolom.forEach(function (k) {
      if (k !== 'id' && patch && patch[k] !== undefined) baris[k] = repoNilai_(patch[k]);
    });
    if (t.kolom.indexOf('diubah') !== -1) baris.diubah = nowIso_();
    repoTulisBaris_(t, i);
    return repoSalin_(t, baris);
  });
}

function repoDelete_(kunci, id) {
  return repoWithLock_(function () {
    var t = repoTabel_(kunci);
    var i = id === undefined || id === null || id === '' ? -1 : repoCari_(t, 'id', id);
    if (i === -1) return false;
    t.sheet.deleteRow(i + 2);
    REPO_.kotor = true;
    t.baris.splice(i, 1);
    return true;
  });
}

/**
 * Menjalankan fn sambil memegang kunci skrip. Boleh bersarang: hanya panggilan terluar
 * yang mengunci, membuang cache (agar membaca data terbaru), dan melepas kunci.
 */
function repoWithLock_(fn) {
  if (REPO_.kedalaman > 0) {
    REPO_.kedalaman++;
    try {
      return fn();
    } finally {
      REPO_.kedalaman--;
    }
  }
  var kunci = LockService.getScriptLock();
  try {
    kunci.waitLock(20000);
  } catch (e) {
    throw new Error('Sistem sedang sibuk memproses data lain. Coba lagi beberapa saat.');
  }
  REPO_.kedalaman = 1;
  try {
    repoInvalidate_();
    return fn();
  } finally {
    REPO_.kedalaman = 0;
    try {
      // Tulisan Sheets ditunda; pastikan terkirim sebelum eksekusi lain mendapat kunci.
      if (REPO_.kotor && typeof SpreadsheetApp.flush === 'function') SpreadsheetApp.flush();
      REPO_.kotor = false;
    } finally {
      kunci.releaseLock();
    }
  }
}

/** Jejak audit; hanya menambah baris dan tidak pernah melempar. */
function logAksi_(aksi, entitas, id, ringkasan) {
  try {
    var pengguna = '';
    try {
      pengguna = Session.getActiveUser().getEmail() || '';
    } catch (e) {
      pengguna = '';
    }
    var teks = function (v) { return v === undefined || v === null ? '' : String(v); };
    var kolom = SIPAKAT.HEADERS.LOG;
    var nilai = [nowIso_(), pengguna || 'publik', teks(aksi), teks(entitas), teks(id), teks(ringkasan).slice(0, 500)];
    var t = REPO_.tabel.LOG;
    var sheet = t ? t.sheet : getSpreadsheet_().getSheetByName(SIPAKAT.SHEETS.LOG);
    sheet.appendRow(nilai.map(repoAmanSel_));
    REPO_.kotor = true;
    if (t) {
      var obj = {};
      kolom.forEach(function (k, i) { obj[k] = nilai[i]; });
      t.baris.push(obj);
    }
  } catch (e) {
    try {
      console.error('logAksi_ gagal: ' + e);
    } catch (e2) { /* tidak ada yang bisa dilakukan */ }
  }
}

function pengaturanGet_(kunci, bawaan) {
  var t = repoTabel_('PENGATURAN');
  var i = repoCari_(t, 'kunci', kunci);
  var v = i === -1 ? '' : t.baris[i].nilai;
  if (v === true) v = 'TRUE';
  if (v === false) v = 'FALSE';
  if (v === '' || v === undefined || v === null) return bawaan === undefined || bawaan === null ? '' : String(bawaan);
  return String(v);
}

function pengaturanSet_(kunci, nilai) {
  repoWithLock_(function () {
    var t = repoTabel_('PENGATURAN');
    var i = repoCari_(t, 'kunci', kunci);
    if (i === -1) {
      repoInsert_('PENGATURAN', { kunci: kunci, nilai: nilai, keterangan: '' });
      return;
    }
    t.baris[i].nilai = repoNilai_(nilai);
    repoTulisBaris_(t, i);
  });
}
