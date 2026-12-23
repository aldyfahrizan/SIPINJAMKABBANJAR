/**
 * SIPAKAT BPBD Banjar: penerbitan dokumen otomatis ke Google Docs.
 * Isi dokumen ada di DokumenTemplate.gs (murni). File ini hanya menomori, mencatat, dan menulis berkas.
 *
 * Urutan dokumenBuat: di dalam kunci, nomor dihitung dan baris DOKUMEN langsung disisipkan, sehingga dua
 * admin yang menekan tombol bersamaan tidak mungkin mendapat nomor yang sama. Berkas Google Docs dibuat
 * setelah kunci dilepas. Bila pembuatan berkas gagal, baris DOKUMEN tetap ada dengan file_url kosong dan
 * bisa dilengkapi lewat dokumenBuatUlangBerkas.
 */

/** Buat dokumen baru untuk sebuah peminjaman. Versi lama dengan jenis yang sama tetap tercatat. */
function dokumenBuat(pinjamId, jenisDok) {
  var email = requireAdmin_();
  var siap = repoWithLock_(function () {
    var pinjam = repoGetById_('PEMINJAMAN', pinjamId);
    if (!pinjam) throw new Error('Peminjaman tidak ditemukan.');
    var items = dokumenItem_(pinjam.id);
    dokumenPeriksa_(pinjam, items, jenisDok);

    var tanggal = hariIni_();
    var tahun = tanggal.slice(0, 4);
    var nomorAda = repoGetAll_('DOKUMEN').filter(function (d) {
      return d.jenis_dok === jenisDok && fmtTanggal_(d.tanggal).slice(0, 4) === tahun;
    }).map(function (d) { return d.nomor; });
    var format = pengaturanGet_('FORMAT_NOMOR_' + jenisDok, SIPAKAT.FORMAT_NOMOR[jenisDok]);
    var baris = repoInsert_('DOKUMEN', {
      pinjam_id: pinjam.id,
      jenis_dok: jenisDok,
      nomor: dokNomorBerikut(format, nomorAda, +tahun, +tanggal.slice(5, 7)),
      tanggal: tanggal,
      file_url: '',
      dibuat_oleh: email
    });
    logAksi_('BUAT_DOKUMEN', 'DOKUMEN', baris.id,
      SIPAKAT.JENIS_DOK[jenisDok] + (baris.nomor ? ' nomor ' + baris.nomor : '') + ' untuk ' + pinjam.id);
    return { baris: baris, pinjam: pinjam, dok: dokIsi(jenisDok, dokumenData_(pinjam, items, baris)) };
  });
  return dokumenTulisBerkas_(siap.baris, siap.pinjam, siap.dok);
}

/** Lengkapi baris DOKUMEN yang berkasnya gagal dibuat. Nomor dan tanggal baris tidak berubah. */
function dokumenBuatUlangBerkas(dokumenId) {
  requireAdmin_();
  var siap = repoWithLock_(function () {
    var baris = repoGetById_('DOKUMEN', dokumenId);
    if (!baris) throw new Error('Dokumen tidak ditemukan.');
    if (baris.file_url) {
      throw new Error('Berkas dokumen ini sudah ada dan tidak ditimpa. Bila perlu versi baru, buat dokumen baru.');
    }
    var pinjam = repoGetById_('PEMINJAMAN', baris.pinjam_id);
    if (!pinjam) throw new Error('Peminjaman untuk dokumen ini tidak ditemukan.');
    return { baris: baris, pinjam: pinjam, dok: dokIsi(baris.jenis_dok, dokumenData_(pinjam, dokumenItem_(pinjam.id), baris)) };
  });
  return dokumenTulisBerkas_(siap.baris, siap.pinjam, siap.dok);
}

/** Dokumen terbit milik sebuah peminjaman, urut terbit, ditambah label jenis. */
function dokumenList(pinjamId) {
  requireAdmin_();
  return repoGetAll_('DOKUMEN').filter(function (d) { return d.pinjam_id === pinjamId; }).map(function (d) {
    return dokumenSalin_(d, { label: SIPAKAT.JENIS_DOK[d.jenis_dok] || d.jenis_dok });
  });
}

/** Salinan dangkal + tambahan; baris dari cache Repo tidak boleh ikut berubah. */
function dokumenSalin_(baris, tambahan) {
  var hasil = {};
  [baris, tambahan].forEach(function (sumber) {
    Object.keys(sumber).forEach(function (kunci) { hasil[kunci] = sumber[kunci]; });
  });
  return hasil;
}

/** Melempar galat berbahasa admin bila dokumen jenis ini belum boleh dibuat untuk peminjaman itu. */
function dokumenPeriksa_(pinjam, items, jenisDok) {
  var S = SIPAKAT.STATUS;
  if (!Object.prototype.hasOwnProperty.call(SIPAKAT.JENIS_DOK, jenisDok)) throw new Error('Jenis dokumen tidak dikenal.');
  if (!pinjam.skema) {
    throw new Error('Skema peminjaman ini belum ditetapkan. Verifikasi permohonan dan tetapkan skemanya, baru buat dokumen.');
  }
  var milikSkema = dokDaftarUntukSkema(pinjam.skema);
  if (milikSkema.indexOf(jenisDok) === -1) {
    throw new Error(SIPAKAT.JENIS_DOK[jenisDok] + ' bukan dokumen skema ' + pinjam.skema + '. Dokumen untuk skema ini: ' +
      milikSkema.map(function (j) { return SIPAKAT.JENIS_DOK[j]; }).join(', ') + '.');
  }
  if (pinjam.status === S.DITOLAK || pinjam.status === S.DIBATALKAN) {
    throw new Error('Permohonan ini berstatus ' + pinjam.status + ', sehingga tidak dibuatkan dokumen.');
  }
  var sudahDisetujui = [S.DISETUJUI, S.DISERAHKAN, S.KEMBALI_SEBAGIAN, S.SELESAI].indexOf(pinjam.status) !== -1;
  if ((jenisDok === 'BAST' || jenisDok === 'BA_PENEMPATAN') && !sudahDisetujui) {
    throw new Error(SIPAKAT.JENIS_DOK[jenisDok] + ' baru dapat dibuat setelah permohonan disetujui. Status sekarang: ' + pinjam.status + '.');
  }
  var adaKembali = items.some(function (it) { return Number(it.jumlah_kembali) > 0 || Number(it.jumlah_hilang) > 0; });
  if (jenisDok === 'BA_PENGEMBALIAN' && !adaKembali) {
    throw new Error('Berita Acara Pengembalian baru dapat dibuat setelah pengembalian barang dicatat.');
  }
}

/** Baris PINJAM_ITEM peminjaman itu, ditambah merk, tipe, dan kondisi dari ASET untuk tabel dokumen. */
function dokumenItem_(pinjamId) {
  return repoGetAll_('PINJAM_ITEM').filter(function (it) { return it.pinjam_id === pinjamId; }).map(function (it) {
    var aset = repoGetById_('ASET', it.aset_id) || {};
    return dokumenSalin_(it, { merk: aset.merk, tipe: aset.tipe, kondisi: aset.kondisi });
  });
}

/** Bahan dokIsi untuk satu baris DOKUMEN. Rujukan = dokumen pokok skema yang terbit paling akhir. */
function dokumenData_(pinjam, items, baris) {
  var pengaturan = {};
  ['NAMA_INSTANSI', 'NAMA_KEPALA_PELAKSANA', 'NIP_KEPALA_PELAKSANA', 'NAMA_PENGELOLA_BARANG', 'NIP_PENGELOLA_BARANG',
    'JABATAN_PENGELOLA_BARANG', 'NAMA_PETUGAS_BPBD', 'NIP_PETUGAS_BPBD', 'JABATAN_PETUGAS_BPBD'].forEach(function (kunci) {
    pengaturan[kunci] = pengaturanGet_(kunci, '');
  });
  var pokok = dokDaftarUntukSkema(pinjam.skema)[0];
  var rujukan = null;
  if (pokok !== baris.jenis_dok) {
    repoGetAll_('DOKUMEN').forEach(function (d) {
      if (d.pinjam_id === pinjam.id && d.jenis_dok === pokok) rujukan = d;
    });
  }
  return {
    pinjam: pinjam,
    items: items,
    pengaturan: pengaturan,
    nomor: baris.nomor,
    tanggal: fmtTanggal_(baris.tanggal),
    rujukan: rujukan ? { jenis_dok: rujukan.jenis_dok, nomor: rujukan.nomor, tanggal: fmtTanggal_(rujukan.tanggal) } : null
  };
}

/** Tulis berkas lalu catat url-nya. Gagal = baris tetap ada tanpa berkas, admin diberi tahu langkahnya. */
function dokumenTulisBerkas_(baris, pinjam, dok) {
  var nama = SIPAKAT.JENIS_DOK[baris.jenis_dok] + ' ' + String(baris.nomor || baris.id).replace(/\//g, '-') + ' ' + (pinjam.kode_tiket || pinjam.id);
  var url;
  try {
    url = dokumenRender_(dok, nama);
    repoWithLock_(function () { repoUpdate_('DOKUMEN', baris.id, { file_url: url }); });
  } catch (e) {
    console.error('Berkas dokumen ' + baris.id + ' gagal dibuat: ' + (e && e.stack ? e.stack : e));
    throw new Error('Dokumen ' + baris.id + (baris.nomor ? ' nomor ' + baris.nomor : '') +
      ' sudah tercatat, tetapi berkas Google Docs gagal dibuat. Buka daftar dokumen peminjaman ini lalu tekan "Buat ulang berkas". Rincian: ' +
      (e && e.message ? e.message : e));
  }
  return { id: baris.id, nomor: baris.nomor, url: url };
}

/** Hasil dokIsi -> Google Doc di folder DOKUMEN. Mengembalikan url. Berkas setengah jadi dibuang. */
function dokumenRender_(dok, nama) {
  var doc = DocumentApp.create(nama);
  var id = doc.getId();
  try {
    DriveApp.getFileById(id).moveTo(DriveApp.getFolderById(getFolderId_('DOKUMEN')));
    var rata = DocumentApp.HorizontalAlignment;
    var body = doc.getBody();
    // Satuan poin: 72 = 2,54 cm; 85 = 3 cm (tepi kiri untuk jilid).
    body.setMarginTop(72);
    body.setMarginBottom(72);
    body.setMarginLeft(85);
    body.setMarginRight(72);

    // Perataan dan tebal selalu disetel eksplisit agar tidak mewarisi gaya paragraf sebelumnya.
    function gaya(elemen, perataan, tebal) {
      elemen.setAlignment(perataan);
      elemen.setBold(tebal);
    }
    dok.blok.forEach(function (b) {
      if (b.tipe === 'judul') {
        gaya(body.appendParagraph(b.teks), rata.CENTER, true);
      } else if (b.tipe === 'paragraf') {
        gaya(body.appendParagraph(b.teks), b.rata === 'tengah' ? rata.CENTER : rata.JUSTIFY, !!b.tebal);
      } else if (b.tipe === 'daftar') {
        b.butir.forEach(function (butir) {
          if (b.bernomor) gaya(body.appendListItem(butir), rata.JUSTIFY, false);
          else gaya(body.appendParagraph(butir), rata.LEFT, false);
        });
      } else if (b.tipe === 'tabel') {
        body.appendTable([b.kepala].concat(b.baris));
      } else if (b.tipe === 'ttd') {
        body.appendParagraph('');
        var baris = [];
        for (var i = 0; i < b.pihak.length; i += 2) {
          baris.push([dokTtdTeks_(b.pihak[i]), b.pihak[i + 1] ? dokTtdTeks_(b.pihak[i + 1]) : '']);
        }
        body.appendTable(baris).setBorderWidth(0);
      }
    });
    var url = doc.getUrl();
    doc.saveAndClose();
    return url;
  } catch (e) {
    try {
      DriveApp.getFileById(id).setTrashed(true);
    } catch (abaikan) {
      console.warn('Berkas setengah jadi ' + id + ' tidak bisa dibuang: ' + abaikan);
    }
    throw e;
  }
}
