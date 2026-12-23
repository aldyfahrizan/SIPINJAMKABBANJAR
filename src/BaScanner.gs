/**
 * SIPAKAT: pemindai folder Drive berisi scan Berita Acara (BA).
 * Tiap PDF/JPEG/PNG di folder BA_MASUK di-OCR (Drive.Files.copy), dibaca parseBaText, lalu:
 * BA penempatan/pinjam pakai/serah terima menjadi draf PEMINJAMAN (sumber Scan BA, status Diajukan);
 * BA pengembalian hanya ditempel sebagai catatan pada peminjaman yang dirujuk (stok tidak berubah).
 * Berkas pindah ke BA_DIPROSES atau BA_GAGAL. Dites di tests/baParser.test.js dengan tiruan.
 */

var BA_KEYAKINAN_MIN_ = 0.5;

/** Skema yang sejalan dengan judul BA (kunci SKEMA). */
var BA_SKEMA_JUDUL_ = {
  PENEMPATAN: ['PENEMPATAN'],
  PINJAM_PAKAI: ['PINJAM_PAKAI'],
  SERAH_TERIMA: ['PINJAM_PAKAI', 'PENGGUNAAN_SEMENTARA']
};

var BA_LABEL_JENIS_ = {
  PENEMPATAN: 'BA Penempatan', PINJAM_PAKAI: 'BA Serah Terima Pinjam Pakai', SERAH_TERIMA: 'BA Serah Terima',
  PENGEMBALIAN: 'BA Pengembalian'
};

/** Benar hanya bila `e` berasal dari pemicu CLOCK proyek ini yang menjalankan scanBaFolder. */
function baDariPemicu_(e) {
  if (!e || !e.triggerUid) return false;
  try {
    return ScriptApp.getProjectTriggers().some(function (t) {
      return String(t.getUniqueId()) === String(e.triggerUid) &&
        t.getHandlerFunction() === 'scanBaFolder' &&
        String(t.getEventType()) === String(ScriptApp.EventType.CLOCK);
    });
  } catch (err) {
    console.error('baDariPemicu_: ' + err);
    return false;
  }
}

/** Tebakan kunci KATEGORI_PEMINJAM dari nama instansi; '' bila tidak dikenali. Murni. */
function baTebakKategori_(instansi) {
  var s = ' ' + String(instansi || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  if (/ (kementerian|bnpb|manggala agni|tni|polri|polres|polda|polsek|kodim|korem|koramil|basarnas|bmkg) /.test(s)) {
    return 'PUSAT';
  }
  if (/ (panitia|yayasan|masyarakat peduli api|mpa|relawan|karang taruna|majelis|masjid|bpk|pmk|kelompok|komunitas) /.test(s)) {
    return 'MASYARAKAT';
  }
  if (/ (pemerintah desa|pemdes|kepala desa|pambakal) /.test(s) || /^ desa /.test(s)) return 'DESA';
  if (/ (kabupaten|kab|kota|provinsi|prov) (?!banjar )[a-z]/.test(s) || / (banjarbaru|banjarmasin) /.test(s)) {
    return 'PEMDA_LAIN';
  }
  if (/ (dinas|badan|kecamatan|kelurahan|satpol|sekretariat|rsud|puskesmas|bpbd) /.test(s)) return 'OPD_BANJAR';
  return '';
}

/** Escape teks untuk RegExp. */
function baEscape_(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
}

/** Benar bila `teks` memuat `nomor` utuh (tidak menempel ke huruf, angka, '/' atau '-'). */
function baMemuatNomor_(teks, nomor) {
  if (!nomor || !teks) return false;
  return new RegExp('(^|[^A-Za-z0-9\\/\\-.])' + baEscape_(nomor) + '(?![A-Za-z0-9\\/\\-]|\\.[A-Za-z0-9])').test(String(teks));
}

/** id peminjaman yang memuat nomor itu di catatan atau di DOKUMEN.nomor; '' bila tidak ada. */
function baPinjamDenganNomor_(nomor, pinjamList, dokumenList) {
  for (var i = 0; i < pinjamList.length; i++) {
    if (baMemuatNomor_(pinjamList[i].catatan, nomor)) return pinjamList[i].id;
  }
  for (var j = 0; j < dokumenList.length; j++) {
    if (String(dokumenList[j].nomor).trim() === nomor) return dokumenList[j].pinjam_id;
  }
  return '';
}

/** OCR berkas Drive menjadi teks; dokumen sementara selalu dibuang. */
function baOcr_(berkas) {
  var salinan = Drive.Files.copy(
    { name: berkas.getName(), mimeType: 'application/vnd.google-apps.document' },
    berkas.getId(),
    { ocrLanguage: 'id' }
  );
  try {
    return DocumentApp.openById(salinan.id).getBody().getText();
  } finally {
    try {
      DriveApp.getFileById(salinan.id).setTrashed(true);
    } catch (err) {
      console.error('baOcr_: gagal membuang dokumen OCR ' + salinan.id + ': ' + err);
    }
  }
}

/** BA penempatan/pinjam pakai/serah terima -> draf PEMINJAMAN + PINJAM_ITEM. */
function baImpor_(ba, berkas) {
  return repoWithLock_(function () {
    var ada = baPinjamDenganNomor_(ba.nomor_ba, repoGetAll_('PEMINJAMAN'), repoGetAll_('DOKUMEN'));
    if (ada) throw new Error('Nomor BA ' + ba.nomor_ba + ' sudah tercatat pada ' + ada + '.');

    var kategori = baTebakKategori_(ba.instansi_peminjam);
    var aturan = kategori ? skemaTentukan(kategori, ba.instansi_peminjam) : null;
    var sejalan = aturan && aturan.dilayani && !aturan.perlu_verifikasi && BA_SKEMA_JUDUL_[ba.jenis_ba].some(function (k) {
      return SIPAKAT.SKEMA[k] === aturan.skema;
    });

    var asetLayak = repoGetAll_('ASET').filter(function (a) {
      return benar_(a.dapat_dipinjam) && SIPAKAT.KONDISI_LAYAK.indexOf(a.kondisi) !== -1;
    });
    var cocok = [];
    var takCocok = [];
    ba.items.forEach(function (it) {
      var id = cocokkanAset(it.nama_barang, asetLayak);
      if (id) cocok.push({ aset_id: id, jumlah: it.jumlah });
      else takCocok.push(it.nama_barang + ' (' + it.jumlah + ' ' + it.satuan + ')');
    });

    var catatan = ['Impor scan BA nomor ' + ba.nomor_ba + ' (' + BA_LABEL_JENIS_[ba.jenis_ba] + ', tanggal ' +
      (ba.tanggal_ba || '[VERIFIKASI: tanggal BA]') + ', keyakinan ' + ba.keyakinan + ').'];
    if (!ba.items.length) catatan.push('[VERIFIKASI: daftar barang tidak terbaca dari scan, isi manual]');
    if (takCocok.length) catatan.push('Barang belum cocok dengan aset: ' + takCocok.join('; ') + '.');
    if (!sejalan) {
      catatan.push('[VERIFIKASI: skema; judul ' + BA_LABEL_JENIS_[ba.jenis_ba] + ' belum dapat dipastikan sejalan ' +
        'dengan kategori peminjam dari nama instansi' + (kategori ? ' (tebakan: ' + kategori + ')' : '') + ']');
    }

    var pinjam = repoInsert_('PEMINJAMAN', {
      sumber: SIPAKAT.SUMBER_PERMOHONAN.SCAN_BA,
      status: SIPAKAT.STATUS.DIAJUKAN,
      skema: sejalan ? aturan.skema : '',
      kategori_peminjam: '',
      instansi_peminjam: ba.instansi_peminjam,
      nama_pj: ba.nama_pj,
      keperluan: ba.keperluan,
      lokasi_penggunaan: ba.lokasi_teks,
      tanggal_mulai: ba.tanggal_mulai,
      tanggal_selesai: ba.tanggal_selesai,
      nomor_surat_permohonan: '',
      file_scan_url: berkas.getUrl(),
      catatan: catatan.join('\n')
    });
    var perId = {};
    asetLayak.forEach(function (a) { perId[a.id] = a; });
    cocok.forEach(function (c) {
      repoInsert_('PINJAM_ITEM', {
        pinjam_id: pinjam.id,
        aset_id: c.aset_id,
        nama_barang: perId[c.aset_id].nama_barang,
        satuan: perId[c.aset_id].satuan,
        jumlah_diminta: c.jumlah
      });
    });
    return { id: pinjam.id, ringkasan: 'Draf ' + pinjam.id + ' dari BA ' + ba.nomor_ba + ', ' + cocok.length + ' barang cocok, ' +
      takCocok.length + ' belum cocok.' };
  });
}

/** BA pengembalian -> catatan + file_scan_url pada peminjaman yang dirujuk. Tidak mengubah yang lain. */
function baTempelPengembalian_(ba, berkas) {
  return repoWithLock_(function () {
    if (!ba.nomor_ba_rujukan) throw new Error('Nomor BA yang dirujuk tidak terbaca.');
    var pinjamList = repoGetAll_('PEMINJAMAN');
    var id = baPinjamDenganNomor_(ba.nomor_ba_rujukan, pinjamList, repoGetAll_('DOKUMEN'));
    if (!id) throw new Error('Tidak ada peminjaman dengan nomor ' + ba.nomor_ba_rujukan + '.');
    var p = pinjamList.filter(function (x) { return x.id === id; })[0];
    if (!p) throw new Error('Peminjaman ' + id + ' tidak ditemukan.');
    var lama = String(p.catatan || '');
    if (lama.indexOf('Scan BA Pengembalian') !== -1) {
      throw new Error('Scan BA pengembalian sudah ditempel pada ' + id + '.');
    }
    var baru = 'Scan BA Pengembalian nomor ' + ba.nomor_ba + ' tanggal ' + (ba.tanggal_ba || '[VERIFIKASI: tanggal BA]') +
      ': ' + berkas.getUrl();
    var patch = { catatan: lama ? lama + '\n' + baru : baru };
    if (!p.file_scan_url) patch.file_scan_url = berkas.getUrl();
    repoUpdate_('PEMINJAMAN', id, patch);
    return { id: id, ringkasan: 'BA pengembalian ' + ba.nomor_ba + ' ditempel pada ' + id + '.' };
  });
}

/**
 * Pindai folder BA_MASUK. Hanya dari pemicu CLOCK asli proyek ini atau oleh admin.
 * @returns {{diproses: number, gagal: number, detail: Array<{nama, hasil, alasan}>}}
 */
function scanBaFolder(e) {
  if (!baDariPemicu_(e)) requireAdmin_();
  var mulai = Date.now();
  var folder = {};
  var ambilFolder = function (kunci) {
    if (!folder[kunci]) folder[kunci] = DriveApp.getFolderById(getFolderId_(kunci));
    return folder[kunci];
  };
  var hasil = { diproses: 0, gagal: 0, detail: [] };
  var iter = ambilFolder('BA_MASUK').getFiles();
  while (iter.hasNext()) {
    if (Date.now() - mulai >= SIPAKAT.BATAS.SCAN_BA_MS) break;
    var berkas = iter.next();
    if (SIPAKAT.BATAS.UNGGAH_MIME.indexOf(berkas.getMimeType()) === -1) continue;
    var nama = berkas.getName();
    try {
      var ba = parseBaText(baOcr_(berkas));
      if (!ba.jenis_ba) throw new Error('Bukan Berita Acara yang dikenali (judul tidak terbaca).');
      if (ba.keyakinan < BA_KEYAKINAN_MIN_) throw new Error('Keyakinan pembacaan rendah (' + ba.keyakinan + ').');
      if (!ba.nomor_ba) throw new Error('Nomor BA tidak terbaca.');
      var r = ba.jenis_ba === 'PENGEMBALIAN' ? baTempelPengembalian_(ba, berkas) : baImpor_(ba, berkas);
      berkas.moveTo(ambilFolder('BA_DIPROSES'));
      logAksi_('SCAN_BA', 'PEMINJAMAN', r.id, nama + ': ' + r.ringkasan);
      hasil.diproses++;
      hasil.detail.push({ nama: nama, hasil: ba.jenis_ba === 'PENGEMBALIAN' ? 'Ditempel' : 'Diimpor', alasan: '' });
    } catch (err) {
      var alasan = (err && err.message) || String(err);
      try {
        berkas.moveTo(ambilFolder('BA_GAGAL'));
      } catch (err2) {
        alasan += ' Berkas gagal dipindah: ' + ((err2 && err2.message) || err2);
      }
      logAksi_('SCAN_BA_GAGAL', 'BERKAS', berkas.getId(), nama + ': ' + alasan);
      hasil.gagal++;
      hasil.detail.push({ nama: nama, hasil: 'Gagal', alasan: alasan });
    }
  }
  return hasil;
}
