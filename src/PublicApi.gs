/**
 * SIPAKAT — titik masuk Web App dan fungsi publik* (dipanggil pengunjung anonim lewat google.script.run).
 * Batas kepercayaan: semua masukan divalidasi; keluaran tidak pernah memuat telepon, email, nip_pj,
 * pin_hash, catatan internal, atau angka stok. Galat tak terduga hanya ke console.error.
 */

/** Menjalankan isi fungsi publik: galat publik diteruskan, selain itu dicatat dan diganti pesan umum. */
function publikBungkus_(nama, fn) {
  try {
    return fn();
  } catch (e) {
    if (e && e.publik) throw e;
    console.error(nama + ' gagal: ' + (e && e.stack ? e.stack : e));
    throw new Error('Layanan sedang bermasalah. Coba lagi beberapa saat.');
  }
}

function publikPortalAktif_() {
  return benar_(pengaturanGet_('PORTAL_AKTIF', 'FALSE'));
}

function publikStatusSiaga_() {
  var v = pengaturanGet_('STATUS_SIAGA_KARHUTLA', 'Normal');
  return SIPAKAT.STATUS_SIAGA.indexOf(v) !== -1 ? v : 'Normal';
}

function publikMaksPenempatan_() {
  return permohonanAngkaPositif_(pengaturanGet_('MAKS_HARI_PENEMPATAN', 30), 30);
}

/** Lampiran dianggap tidak ada bila kosong atau objek tanpa isi. */
function publikBerkasAda_(b) {
  if (b === null || b === undefined || b === '') return false;
  if (typeof b === 'object' && !Array.isArray(b)) return !!(b.nama || b.mime || b.base64);
  return true;
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.format === 'json') {
    var isi;
    try {
      isi = publikDataPeta();
    } catch (err) {
      isi = { galat: err.message };
    }
    return ContentService.createTextOutput(JSON.stringify(isi)).setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createTemplateFromFile('public/Index').evaluate()
    .setTitle('SIPAKAT BPBD Banjar - Pinjam Pakai Peralatan')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/** Isi file HTML untuk templat (publik dan admin). */
function include_(nama) {
  return HtmlService.createHtmlOutputFromFile(nama).getContent();
}

function publikAwal() {
  return publikBungkus_('publikAwal', function () {
    publikBatas_('awal', 3000, 3600);
    var hariPerSkema = {};
    hariPerSkema[SIPAKAT.SKEMA.PINJAM_PAKAI] = SIPAKAT.BATAS.HARI_PINJAM_PAKAI;
    hariPerSkema[SIPAKAT.SKEMA.PENGGUNAAN_SEMENTARA] = SIPAKAT.BATAS.HARI_PENGGUNAAN_SEMENTARA;
    hariPerSkema[SIPAKAT.SKEMA.PENEMPATAN] = publikMaksPenempatan_();
    return {
      nama: SIPAKAT.NAMA,
      versi: SIPAKAT.VERSI,
      portal_aktif: publikPortalAktif_(),
      status_siaga: publikStatusSiaga_(),
      peta: { LAT: SIPAKAT.PETA.LAT, LNG: SIPAKAT.PETA.LNG, ZOOM: SIPAKAT.PETA.ZOOM },
      kategori_peminjam: skemaDaftarKategori().map(function (k) { return { kunci: k.kunci, label: k.label }; }),
      jenis_kejadian: SIPAKAT.JENIS_KEJADIAN.slice(),
      kecamatan: SIPAKAT.KECAMATAN.slice(),
      batas: { unggah_byte: SIPAKAT.BATAS.UNGGAH_BYTE, item: SIPAKAT.BATAS.ITEM_PER_PERMOHONAN, hari_per_skema: hariPerSkema },
      kontak_publik: pengaturanGet_('KONTAK_PUBLIK', ''),
      token_form: formToken_()
    };
  });
}

function publikDataPeta() {
  return publikBungkus_('publikDataPeta', function () {
    publikBatas_('peta', 3000, 3600);
    var d = petaDataPublik_() || {};
    var r = d.ringkasan || {};
    return {
      titik: (Array.isArray(d.titik) ? d.titik : []).map(function (t) {
        return {
          nama_lokasi: permohonanStr_(t.nama_lokasi),
          jenis_lokasi: permohonanStr_(t.jenis_lokasi),
          kecamatan: permohonanStr_(t.kecamatan),
          lat: permohonanAngka_(t.lat),
          lng: permohonanAngka_(t.lng),
          total_unit: permohonanAngka_(t.total_unit)
        };
      }),
      ringkasan: { jumlah_titik: permohonanAngka_(r.jumlah_titik), total_unit: permohonanAngka_(r.total_unit) },
      diperbarui: permohonanStr_(d.diperbarui)
    };
  });
}

function publikKatalog(mulai, selesai) {
  return publikBungkus_('publikKatalog', function () {
    publikBatas_('katalog', 1200, 3600);
    var hariIni = hariIni_();
    var m = permohonanTanggal_(mulai);
    var s = permohonanTanggal_(selesai);
    if (!m || !s || m < hariIni || s < m) {
      m = hariIni;
      s = hariIni;
    }
    var asetList = repoGetAll_('ASET');
    var info = stokTersediaPeriode(asetList, repoGetAll_('PEMINJAMAN'), repoGetAll_('PINJAM_ITEM'), m, s,
      { hariIni: hariIni, statusSiaga: publikStatusSiaga_() });
    var tampil = Object.create(null);
    var barang = [];
    asetList.forEach(function (a) {
      if (!a || !a.id || !benar_(a.dapat_dipinjam) || SIPAKAT.KONDISI_LAYAK.indexOf(String(a.kondisi)) === -1) return;
      tampil[a.id] = a;
      var foto = permohonanStr_(a.foto_url);
      barang.push({
        aset_id: permohonanStr_(a.id),
        nama_barang: permohonanStr_(a.nama_barang),
        kategori: permohonanStr_(a.kategori),
        jenis: permohonanStr_(a.jenis),
        merk: permohonanStr_(a.merk),
        tipe: permohonanStr_(a.tipe),
        satuan: permohonanStr_(a.satuan),
        ketersediaan: stokLabelPublik(info[a.id]),
        foto_url: /^https:\/\//i.test(foto) ? foto : ''
      });
    });

    var urutan = ['Tersedia', 'Terbatas', 'Tidak tersedia'];
    var paketItem = repoGetAll_('PAKET_ITEM');
    var paket = [];
    repoGetAll_('PAKET').forEach(function (pk) {
      if (!pk || !benar_(pk.aktif)) return;
      var terburuk = 0;
      var isi = [];
      var ada = false;
      paketItem.forEach(function (pi) {
        if (!pi || pi.paket_id !== pk.id) return;
        ada = true;
        var a = tampil[pi.aset_id];
        var jumlah = permohonanAngka_(pi.jumlah);
        var label = 'Tidak tersedia';
        if (a) {
          var inf = info[a.id];
          if (inf && permohonanAngka_(inf.boleh_dipinjam) >= jumlah) label = stokLabelPublik(inf);
          isi.push({ aset_id: permohonanStr_(a.id), nama_barang: permohonanStr_(a.nama_barang), satuan: permohonanStr_(a.satuan), jumlah: jumlah });
        }
        terburuk = Math.max(terburuk, urutan.indexOf(label));
      });
      if (!ada || !isi.length) return;
      paket.push({
        paket_id: permohonanStr_(pk.id),
        nama_paket: permohonanStr_(pk.nama_paket),
        kategori: permohonanStr_(pk.kategori),
        deskripsi: permohonanStr_(pk.deskripsi),
        isi: isi,
        ketersediaan: urutan[terburuk]
      });
    });
    return { periode: { mulai: m, selesai: s }, barang: barang, paket: paket };
  });
}

function publikCekSkema(kategoriKunci, instansi, lamaHari) {
  return publikBungkus_('publikCekSkema', function () {
    publikBatas_('skema', 1200, 3600);
    var kategori = typeof kategoriKunci === 'string' ? kategoriKunci.slice(0, 40) : '';
    var nama = permohonanTeks_(instansi, SIPAKAT.BATAS.TEKS_PENDEK);
    var lama = Math.floor(Number(lamaHari));
    lama = isFinite(lama) && lama > 0 ? Math.min(lama, 99999) : 0;
    var t = skemaTentukan(kategori, nama);
    var s = skemaSyarat(t.skema, lama, { maksHariPenempatan: publikMaksPenempatan_() });
    var i = skemaInfo(t.skema);
    return {
      skema: t.skema,
      dilayani: t.dilayani,
      alasan: t.alasan,
      perlu_verifikasi: t.perlu_verifikasi,
      catatan: t.catatan,
      dokumen: s.dokumen,
      penandatangan: s.penandatangan,
      batas_hari: s.batas_hari,
      peringatan: s.peringatan,
      judul: i.judul,
      ringkas: i.ringkas,
      dasar: i.dasar
    };
  });
}

function publikAjukan(data) {
  return publikBungkus_('publikAjukan', function () {
    if (!publikPortalAktif_()) {
      return { ok: false, galat: { _umum: 'Portal permohonan sedang ditutup sementara. Hubungi BPBD Kabupaten Banjar.' } };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, galat: { _umum: 'Data permohonan tidak terbaca. Muat ulang halaman lalu isi kembali.' } };
    }
    var maksPenempatan = publikMaksPenempatan_();
    // Honeypot: bot mendapat bentuk sukses palsu, tidak ada yang disimpan atau dihitung.
    if (data.situs_web !== undefined && data.situs_web !== null && String(data.situs_web).trim() !== '') {
      var palsu = skemaTentukan(typeof data.kategori_peminjam === 'string' ? data.kategori_peminjam : '', '');
      var skemaPalsu = palsu.dilayani ? palsu.skema : '';
      var hari = hariIni_();
      return {
        ok: true,
        kode_tiket: 'SPK-' + hari.slice(2, 4) + hari.slice(5, 7) + '-' + tiketAcak_(),
        pin: tiketBuatPin_(),
        skema: skemaPalsu,
        syarat: skemaSyarat(skemaPalsu, 0, { maksHariPenempatan: maksPenempatan })
      };
    }
    if (!formTokenSah_(data.token_form)) {
      return { ok: false, galat: { _umum: 'Formulir kedaluwarsa atau terkirim terlalu cepat. Muat ulang halaman lalu kirim lagi.' } };
    }
    try {
      publikBatas_('ajukan', permohonanAngkaPositif_(pengaturanGet_('MAKS_PERMOHONAN_PER_JAM', 20), 20), 3600);
    } catch (e) {
      if (e && e.publik) return { ok: false, galat: { _umum: e.message } };
      throw e;
    }
    var v = permohonanValidasi_(data, {
      hariIni: hariIni_(),
      asetList: repoGetAll_('ASET'),
      kategoriKunci: Object.keys(SIPAKAT.KATEGORI_PEMINJAM),
      maksHariPenempatan: maksPenempatan
    });
    if (!v.ok) return { ok: false, galat: v.galat };

    var hasil;
    try {
      hasil = permohonanSimpan_(v.bersih, publikBerkasAda_(data.berkas) ? data.berkas : null);
    } catch (e) {
      if (e && e.publik && e.field) {
        var galat = {};
        galat[e.field] = e.message;
        return { ok: false, galat: galat };
      }
      throw e;
    }
    var baris = repoGetById_('PEMINJAMAN', hasil.id) || { id: hasil.id, kode_tiket: hasil.kode_tiket, skema: '' };
    try {
      notifPermohonanBaru_(baris);
    } catch (e) {
      console.error('notifPermohonanBaru_ gagal untuk ' + hasil.id + ': ' + e);
    }
    logAksi_('AJUKAN_PORTAL', 'PEMINJAMAN', hasil.id, 'Permohonan ' + hasil.kode_tiket + ' dari ' + v.bersih.instansi_peminjam);
    var skema = permohonanStr_(baris.skema);
    return {
      ok: true,
      kode_tiket: hasil.kode_tiket,
      pin: hasil.pin,
      skema: skema,
      syarat: skemaSyarat(skema, permohonanLama_(v.bersih.tanggal_mulai, v.bersih.tanggal_selesai),
        { maksHariPenempatan: maksPenempatan })
    };
  });
}

function publikLacak(kode, pin) {
  return publikBungkus_('publikLacak', function () {
    publikBatas_('lacak', 600, 3600);
    var p = tiketCocok_(kode, pin);
    var milik = function (kunci) {
      return repoGetAll_(kunci).filter(function (x) { return x && x.pinjam_id === p.id; });
    };
    return permohonanUntukPublik_(p, milik('PINJAM_ITEM'), milik('DOKUMEN'), milik('PERPANJANGAN'),
      { hariIni: hariIni_(), maksHariPenempatan: publikMaksPenempatan_() });
  });
}

function publikAjukanPerpanjangan(kode, pin, tanggalBaru, alasan) {
  return publikBungkus_('publikAjukanPerpanjangan', function () {
    publikBatas_('perpanjang', 100, 3600);
    var p = tiketCocok_(kode, pin);
    var S = SIPAKAT.STATUS;
    if ([S.DISETUJUI, S.DISERAHKAN, S.KEMBALI_SEBAGIAN].indexOf(p.status) === -1) {
      return { ok: false, pesan: 'Perpanjangan hanya dapat diajukan untuk permohonan yang sudah disetujui dan belum selesai.' };
    }
    var menunggu = repoGetAll_('PERPANJANGAN').some(function (x) {
      return x && x.pinjam_id === p.id && x.status === SIPAKAT.STATUS_PERPANJANGAN.DIAJUKAN;
    });
    if (menunggu) return { ok: false, pesan: 'Masih ada pengajuan perpanjangan yang menunggu keputusan BPBD.' };
    var baru = permohonanTanggal_(tanggalBaru);
    if (!baru) return { ok: false, pesan: 'Tanggal selesai baru tidak sah.' };
    var selesai = permohonanTanggalTeks_(p.tanggal_selesai);
    if ((selesai && baru <= selesai) || baru < hariIni_()) {
      return { ok: false, pesan: 'Tanggal selesai baru harus setelah tanggal selesai sekarang dan tidak sebelum hari ini.' };
    }
    var batas = permohonanBatasHari_(permohonanStr_(p.skema), publikMaksPenempatan_());
    var lama = permohonanLama_(permohonanTanggalTeks_(p.tanggal_mulai), baru);
    if (batas && lama > batas) {
      return { ok: false, pesan: 'Lama pemakaian setelah diperpanjang (' + lama + ' hari) melebihi batas skema ' +
        p.skema + ', paling lama ' + batas + ' hari.' };
    }
    var alasanBersih = permohonanTeks_(alasan, SIPAKAT.BATAS.TEKS_PANJANG);
    if (!alasanBersih) return { ok: false, pesan: 'Alasan perpanjangan wajib diisi.' };
    perpanjanganAjukan_(p.id, baru, alasanBersih, 'Portal');
    return { ok: true, pesan: 'Pengajuan perpanjangan diterima dan menunggu keputusan BPBD Kabupaten Banjar.' };
  });
}

function publikBatalkan(kode, pin, alasan) {
  return publikBungkus_('publikBatalkan', function () {
    publikBatas_('batal', 100, 3600);
    var p = tiketCocok_(kode, pin);
    var alasanBersih = permohonanTeks_(alasan, SIPAKAT.BATAS.TEKS_PANJANG);
    if (!alasanBersih) return { ok: false, pesan: 'Alasan pembatalan wajib diisi.' };
    if (p.status !== SIPAKAT.STATUS.DIAJUKAN && p.status !== SIPAKAT.STATUS.DIVERIFIKASI) {
      return { ok: false, pesan: 'Permohonan ini tidak dapat dibatalkan lagi lewat portal. Hubungi BPBD Kabupaten Banjar.' };
    }
    pinjamBatalOlehPemohon_(p.id, alasanBersih);
    return { ok: true, pesan: 'Permohonan sudah dibatalkan.' };
  });
}
