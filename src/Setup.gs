/**
 * SIPAKAT — penyiapan awal: spreadsheet, sheet + header, folder Drive, pengaturan bawaan,
 * data contoh, dan pemicu otomatis. Semua aman dijalankan berulang.
 */

var SS_SIPAKAT_ = null;

/** Spreadsheet basis data: dari Script Property SPREADSHEET_ID, atau spreadsheet aktif (lalu id-nya disimpan). */
function getSpreadsheet_() {
  if (SS_SIPAKAT_) return SS_SIPAKAT_;
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(SIPAKAT.PROP.SPREADSHEET_ID);
  if (id) {
    SS_SIPAKAT_ = SpreadsheetApp.openById(id);
    return SS_SIPAKAT_;
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Spreadsheet SIPAKAT belum terhubung. Buka Google Sheets SIPAKAT, lalu jalankan menu SIPAKAT > Setup awal.');
  }
  props.setProperty(SIPAKAT.PROP.SPREADSHEET_ID, ss.getId());
  SS_SIPAKAT_ = ss;
  return ss;
}

/** Id folder Drive untuk kunci SIPAKAT.FOLDERS (mis. 'DOKUMEN'). */
function getFolderId_(kunciFolder) {
  var id = PropertiesService.getScriptProperties().getProperty(SIPAKAT.PROP.FOLDER_PREFIX + kunciFolder);
  if (!id) {
    throw new Error('Folder Drive "' + kunciFolder + '" belum disiapkan. Jalankan menu SIPAKAT > Setup awal.');
  }
  return id;
}

/** Isi baris 1 sebuah sheet sebagai teks yang sudah dipangkas. */
function headerSheet_(sheet) {
  if (sheet.getLastRow() === 0) return [];
  return sheet.getDataRange().getValues()[0].map(function (v) {
    return String(v === undefined || v === null ? '' : v).trim();
  });
}

/**
 * Membuat sheet bila belum ada. Pada sheet yang sudah ada hanya sel header yang kosong
 * yang diisi, tepat di kolomnya; data dan header lain tidak digeser atau ditimpa.
 */
function pastikanSheet_(kunci) {
  var nama = SIPAKAT.SHEETS[kunci];
  var kolom = SIPAKAT.HEADERS[kunci];
  if (!nama || !kolom) throw new Error('Tabel tidak dikenal: ' + kunci);
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(nama) || ss.insertSheet(nama);
  // Sheet baru di Google hanya 26 kolom; getRange di luar itu melempar galat.
  var kurang = kolom.length - sheet.getMaxColumns();
  if (kurang > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), kurang);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(kolom);
  } else {
    var ada = headerSheet_(sheet);
    for (var i = 0; i < kolom.length; i++) {
      if (!ada[i]) sheet.getRange(1, i + 1, 1, 1).setValue(kolom[i]);
    }
  }
  sheet.setFrozenRows(1);
  repoInvalidate_();
  return sheet;
}

function folderTersimpan_(props, kunci) {
  var id = props.getProperty(SIPAKAT.PROP.FOLDER_PREFIX + kunci);
  if (!id) return null;
  try {
    return DriveApp.getFolderById(id);
  } catch (e) {
    return null;
  }
}

/** Folder akar + anak-anaknya; yang sudah ada (id tersimpan atau nama sama) dipakai ulang. */
function pastikanFolder_() {
  var props = PropertiesService.getScriptProperties();
  var akar = folderTersimpan_(props, 'ROOT');
  if (!akar) {
    // Drive memberi galat yang sama untuk "dihapus" dan "tidak punya akses". Membuat folder baru di sini
    // akan memutus folder milik pemilik, jadi berhenti dan minta orang yang memutuskan.
    if (props.getProperty(SIPAKAT.PROP.FOLDER_PREFIX + 'ROOT')) {
      throw new Error('Folder Drive "' + SIPAKAT.FOLDERS.ROOT + '" sudah tercatat tetapi tidak bisa dibuka dari akun ini. ' +
        'Minta pemilik membagikan folder itu sebagai Editor, lalu ulangi. Bila folder memang sudah dihapus permanen, ' +
        'hapus properti ' + SIPAKAT.PROP.FOLDER_PREFIX + 'ROOT di Script Properties, lalu ulangi.');
    }
    var drive = DriveApp.getRootFolder();
    var ketemu = drive.getFoldersByName(SIPAKAT.FOLDERS.ROOT);
    akar = ketemu.hasNext() ? ketemu.next() : drive.createFolder(SIPAKAT.FOLDERS.ROOT);
  }
  props.setProperty(SIPAKAT.PROP.FOLDER_PREFIX + 'ROOT', akar.getId());
  Object.keys(SIPAKAT.FOLDERS).forEach(function (k) {
    if (k === 'ROOT') return;
    var folder = folderTersimpan_(props, k);
    if (!folder) {
      var anak = akar.getFoldersByName(SIPAKAT.FOLDERS[k]);
      folder = anak.hasNext() ? anak.next() : akar.createFolder(SIPAKAT.FOLDERS[k]);
    }
    props.setProperty(SIPAKAT.PROP.FOLDER_PREFIX + k, folder.getId());
  });
  return akar;
}

/** [kunci, nilai, keterangan] sesuai kontrak bagian 7. Nama dan NIP pejabat sengaja kosong. */
function pengaturanBawaan_(emailAdmin) {
  var kosongTtd = ' Kosong = dicetak titik-titik.';
  var daftar = [
    ['NAMA_INSTANSI', 'Badan Penanggulangan Bencana Daerah Kabupaten Banjar', 'Nama instansi pada portal dan kepala dokumen.'],
    ['ALAMAT_KANTOR', '', 'Alamat kantor untuk kepala dokumen. Isi sesuai alamat resmi.'],
    ['KONTAK_PUBLIK', '', 'Kontak kantor yang ditampilkan di portal publik. Jangan isi nomor pribadi.'],
    ['EMAIL_ADMIN', emailAdmin || '', 'Alamat email penerima pemberitahuan permohonan baru dan pengingat jatuh tempo.'],
    ['PORTAL_AKTIF', 'TRUE', 'TRUE = portal menerima permohonan. FALSE = portal ditutup sementara.'],
    ['URL_PORTAL', '', 'Alamat portal publik (berakhiran /exec) dari hasil penerapan Web App. Dipakai di email ke pemohon.'],
    ['STATUS_SIAGA_KARHUTLA', SIPAKAT.STATUS_SIAGA[0], 'Pilihan: ' + SIPAKAT.STATUS_SIAGA.join(', ') +
      '. Selain Normal, cadangan siaga alat kritis karhutla ditahan di gudang.'],
    ['HARI_PENGINGAT', '3', 'Pengingat dikirim sekian hari sebelum tanggal selesai peminjaman.'],
    ['MAKS_HARI_PENEMPATAN', '30', 'Batas lama penempatan dukungan operasional, dalam hari. Kebijakan internal, masih usulan.'],
    ['MAKS_PERMOHONAN_PER_JAM', '20', 'Batas jumlah permohonan dari portal per jam, untuk mencegah penyalahgunaan.'],
    ['NAMA_KEPALA_PELAKSANA', '', 'Nama Kepala Pelaksana BPBD pada dokumen.' + kosongTtd],
    ['NIP_KEPALA_PELAKSANA', '', 'NIP Kepala Pelaksana BPBD pada dokumen.' + kosongTtd],
    ['NAMA_PENGELOLA_BARANG', '', 'Nama Pengelola Barang pada perjanjian pinjam pakai.' + kosongTtd],
    ['NIP_PENGELOLA_BARANG', '', 'NIP Pengelola Barang pada perjanjian pinjam pakai.' + kosongTtd],
    ['JABATAN_PENGELOLA_BARANG', 'Sekretaris Daerah Kabupaten Banjar selaku Pengelola Barang Milik Daerah',
      'Jabatan Pengelola Barang pada perjanjian pinjam pakai.'],
    ['NAMA_PETUGAS_BPBD', '', 'Nama petugas BPBD pada berita acara.' + kosongTtd],
    ['NIP_PETUGAS_BPBD', '', 'NIP petugas BPBD pada berita acara.' + kosongTtd],
    ['JABATAN_PETUGAS_BPBD', '', 'Jabatan petugas BPBD pada berita acara.' + kosongTtd]
  ];
  Object.keys(SIPAKAT.FORMAT_NOMOR).forEach(function (k) {
    daftar.push(['FORMAT_NOMOR_' + k, SIPAKAT.FORMAT_NOMOR[k],
      'Format nomor ' + SIPAKAT.JENIS_DOK[k] + '. {seq} = nomor urut, {romawi} = bulan, {tahun} = tahun. ' +
      (k === 'PERJANJIAN_PINJAM_PAKAI' ? '' : 'Usulan, sesuaikan dengan tata naskah yang berlaku. ') +
      'Kosong = dokumen tanpa nomor.']);
  });
  return daftar;
}

/** Menu "Setup awal": melengkapi sheet, folder, pengaturan bawaan, dan garam tiket. */
function setupSipakat() {
  var email = requireAdmin_();
  return repoWithLock_(function () {
    var ss = getSpreadsheet_();
    var peringatan = [];
    Object.keys(SIPAKAT.SHEETS).forEach(function (kunci) {
      var ada = headerSheet_(pastikanSheet_(kunci));
      SIPAKAT.HEADERS[kunci].forEach(function (judul, i) {
        if (ada[i] !== judul) {
          peringatan.push('Sheet ' + SIPAKAT.SHEETS[kunci] + ' kolom ke-' + (i + 1) + ' berjudul "' + ada[i] +
            '", seharusnya "' + judul + '". Perbaiki judul kolom itu di baris 1, lalu jalankan Setup awal lagi.');
        }
      });
    });

    var akar = pastikanFolder_();

    var pengaturanBaru = 0;
    if (!peringatan.some(function (p) { return p.indexOf('Sheet ' + SIPAKAT.SHEETS.PENGATURAN + ' ') === 0; })) {
      var sudahAda = {};
      repoGetAll_('PENGATURAN').forEach(function (b) { sudahAda[b.kunci] = true; });
      pengaturanBawaan_(email).forEach(function (b) {
        if (sudahAda[b[0]]) return;
        repoInsert_('PENGATURAN', { kunci: b[0], nilai: b[1], keterangan: b[2] });
        pengaturanBaru++;
      });
    }

    var props = PropertiesService.getScriptProperties();
    if (!props.getProperty(SIPAKAT.PROP.GARAM)) {
      props.setProperty(SIPAKAT.PROP.GARAM, Utilities.getUuid() + Utilities.getUuid());
    }

    logAksi_('SETUP', 'SISTEM', '', 'Setup awal versi ' + SIPAKAT.VERSI + '; pengaturan baru: ' + pengaturanBaru +
      '; peringatan: ' + peringatan.length);
    var pesan = peringatan.length === 0
      ? 'Setup selesai. Sheet, folder Drive, dan pengaturan bawaan sudah siap.'
      : 'Setup selesai dengan ' + peringatan.length + ' peringatan struktur tabel.';
    console.log('SETUP SIPAKAT: ' + pesan); // satu-satunya tanda bila dijalankan dari editor
    return {
      ok: peringatan.length === 0,
      pesan: pesan,
      url_spreadsheet: ss.getUrl(),
      url_folder: akar.getUrl(),
      pengaturan_baru: pengaturanBaru,
      peringatan: peringatan
    };
  });
}

/** Data contoh kecil untuk mencoba aplikasi. Semua bertanda CONTOH; hapus sebelum dipakai sungguhan. */
function seedContoh() {
  requireAdmin_();
  return repoWithLock_(function () {
    var sudah = repoGetAll_('ASET').some(function (a) { return String(a.keterangan).indexOf('CONTOH') === 0; });
    if (sudah) return { ok: true, dilewati: true, pesan: 'Data contoh sudah ada. Tidak ada yang ditambahkan.' };

    var catatanLokasi = 'CONTOH: koordinat perkiraan, bukan lokasi sebenarnya.';
    var gudang = repoInsert_('LOKASI', {
      nama_lokasi: 'Gudang Contoh', jenis_lokasi: 'Gudang', kecamatan: 'Martapura',
      lat: SIPAKAT.PETA.LAT, lng: SIPAKAT.PETA.LNG, publik: true, keterangan: catatanLokasi
    });
    var pos = repoInsert_('LOKASI', {
      nama_lokasi: 'Pos Lapangan Contoh', jenis_lokasi: 'Pos Lapangan', kecamatan: 'Gambut',
      lat: -3.4, lng: 114.67, publik: true, keterangan: catatanLokasi
    });

    // [nama_barang, kategori, jenis, satuan, jumlah, kondisi, lokasi, kritis_karhutla, cadangan_siaga]
    var daftar = [
      ['Pompa pemadam jinjing', 'Karhutla', 'Pompa', 'unit', 4, 'Baik', gudang, true, 1],
      ['Pompa punggung', 'Karhutla', 'Pompa', 'unit', 10, 'Baik', gudang, true, 2],
      ['Selang pemadam', 'Karhutla', 'Selang', 'gulung', 20, 'Baik', gudang, true, 6],
      ['Selang hisap', 'Karhutla', 'Selang', 'gulung', 4, 'Baik', gudang, true, 1],
      ['Nozzle pemadam', 'Karhutla', 'Nozzle', 'buah', 8, 'Baik', gudang, true, 2],
      ['Tandon air portabel', 'Karhutla', 'Tandon', 'unit', 3, 'Rusak Ringan', gudang, true, 1],
      ['Tenda pengungsi', 'Pengungsian', 'Tenda', 'unit', 2, 'Baik', gudang, false, 0],
      ['Pompa pemadam jinjing', 'Karhutla', 'Pompa', 'unit', 1, 'Baik', pos, true, 0]
    ];
    var aset = daftar.map(function (b, i) {
      return repoInsert_('ASET', {
        kode_barang: 'CONTOH-' + (i < 9 ? '0' : '') + (i + 1), nama_barang: b[0], kategori: b[1], jenis: b[2],
        satuan: b[3], jumlah: b[4], kondisi: b[5], lokasi_id: b[6].id, dapat_dipinjam: true,
        kritis_karhutla: b[7], cadangan_siaga: b[8], keterangan: 'CONTOH'
      });
    });

    var paket = repoInsert_('PAKET', {
      nama_paket: 'Paket pompa jinjing (CONTOH)', kategori: 'Karhutla',
      deskripsi: 'CONTOH: satu pompa jinjing dengan selang hisap, selang pemadam, dan nozzle.', aktif: true
    });
    [[0, 1], [3, 1], [2, 5], [4, 1]].forEach(function (isi) {
      repoInsert_('PAKET_ITEM', { paket_id: paket.id, aset_id: aset[isi[0]].id, jumlah: isi[1] });
    });

    logAksi_('SEED_CONTOH', 'SISTEM', '', 'Data contoh: 2 lokasi, ' + aset.length + ' aset, 1 paket');
    return {
      ok: true, dilewati: false, lokasi: 2, aset: aset.length, paket: 1,
      pesan: 'Data contoh ditambahkan: 2 lokasi, ' + aset.length + ' aset, 1 paket. Semua bertanda CONTOH.'
    };
  });
}

/** Pemicu berkala: scan BA tiap 15 menit, pengingat jatuh tempo tiap hari jam 07 (zona waktu proyek). */
function pasangPemicuOtomatis() {
  var email = requireAdmin_();
  // getProjectTriggers hanya memuat pemicu akun ini; pemicu akun lain tidak terlihat dan akan menjadi ganda.
  var props = PropertiesService.getScriptProperties();
  var pemasang = props.getProperty(SIPAKAT.PROP.PEMASANG_PEMICU);
  if (pemasang && pemasang !== email) {
    throw new Error('Pemicu otomatis sudah dipasang oleh ' + pemasang + '. Minta akun itu yang memasang ulang. ' +
      'Bila akun itu tidak dipakai lagi, hapus pemicunya dari akun tersebut dan hapus properti ' +
      SIPAKAT.PROP.PEMASANG_PEMICU + ' di Script Properties, lalu ulangi.');
  }
  var penangan = ['scanBaFolder', 'pengingatHarian'];
  ScriptApp.getProjectTriggers().forEach(function (pemicu) {
    if (penangan.indexOf(pemicu.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(pemicu);
  });
  ScriptApp.newTrigger('scanBaFolder').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('pengingatHarian').timeBased().everyDays(1).atHour(7).create();
  props.setProperty(SIPAKAT.PROP.PEMASANG_PEMICU, email);
  logAksi_('PASANG_PEMICU', 'SISTEM', '', penangan.join(', '));
  return { ok: true, pesan: 'Pemicu otomatis terpasang: scan BA tiap 15 menit dan pengingat harian jam 07.00 WITA.' };
}
