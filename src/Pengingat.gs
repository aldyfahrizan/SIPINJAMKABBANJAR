/**
 * SIPAKAT BPBD Banjar: pengingat jatuh tempo harian dan notifikasi email.
 * Bagian murni (bisa dites di Node): pengingatHitung, pengingatPesan, notifPesanStatus,
 * dan pembantu berawalan pengingat*_ / notifPesan*_ yang tidak menyentuh API Google.
 * Email tidak pernah memuat PIN, telepon, NIP, alamat email pihak lain, atau catatan internal.
 */

// ---------------------------------------------------------------------------
// Pembantu murni
// ---------------------------------------------------------------------------

/** Nilai apa pun -> satu baris teks tanpa karakter kendali (penjaga header email dan pemalsuan baris). */
function pengingatSatuBaris_(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Satu alamat email yang sah menurut pola konservatif, selain itu ''. */
function pengingatAlamat_(v) {
  if (typeof v !== 'string') return '';
  var a = v.trim();
  if (a.length > 254) return '';
  var pola = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$/;
  return pola.test(a) ? a : '';
}

/** Daftar alamat dipisah koma atau titik koma (untuk EMAIL_ADMIN) -> 'a@x,b@y'; yang tidak sah dibuang. */
function pengingatDaftarAlamat_(v) {
  return String(v === null || v === undefined ? '' : v).split(/[,;]/)
    .map(pengingatAlamat_).filter(String).join(',');
}

/** 'yyyy-MM-dd' yang sah, selain itu ''. */
function pengingatTeksTanggal_(v) {
  var t = fmtTanggal_(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
}

/** '2026-12-19' -> '19 Desember 2026'. */
function pengingatTanggal_(v) {
  var bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September',
    'Oktober', 'November', 'Desember'];
  var t = pengingatTeksTanggal_(v);
  var nama = t ? bulan[+t.slice(5, 7) - 1] : '';
  return nama ? (+t.slice(8, 10)) + ' ' + nama + ' ' + t.slice(0, 4) : 'belum ditentukan';
}

/** Terlambat hanya diingatkan pada hari ke-1, ke-3, ke-7, lalu tiap 7 hari. */
function pengingatHariTerlambat_(hari) {
  return hari === 1 || hari === 3 || (hari >= 7 && hari % 7 === 0);
}

/** Pesan galat untuk log tanpa alamat email. */
function pengingatGalat_(err) {
  return String((err && err.message) || err).replace(/\S+@\S+/g, '[alamat]');
}

/**
 * Peminjaman yang perlu diingatkan hari ini.
 * @returns {Array<{pinjam_id: string, jenis: string, hari: number}>}
 *   jenis: AKAN_JATUH_TEMPO, JATUH_TEMPO, TERLAMBAT (barang di luar gudang) atau
 *   BELUM_DISERAHKAN (Disetujui, periode sudah mulai, serah terima belum dicatat; hanya untuk admin).
 */
function pengingatHitung(pinjamList, hariIni, hariSebelum) {
  var sebelum = Number(hariSebelum);
  var hasil = [];
  (pinjamList || []).forEach(function (p) {
    if (!p) return;
    var jenis = '';
    var hari = 0;
    if (SIPAKAT.STATUS_DI_LUAR.indexOf(p.status) !== -1) {
      var selesai = pengingatTeksTanggal_(p.tanggal_selesai);
      if (!selesai) return;
      var selisih = selisihHari_(hariIni, selesai);
      if (selisih === 0) {
        jenis = 'JATUH_TEMPO';
      } else if (selisih > 0 && selisih === sebelum) {
        jenis = 'AKAN_JATUH_TEMPO';
        hari = selisih;
      } else if (selisih < 0 && pengingatHariTerlambat_(-selisih)) {
        jenis = 'TERLAMBAT';
        hari = -selisih;
      }
    } else if (p.status === SIPAKAT.STATUS.DISETUJUI && !p.tanggal_serah) {
      var mulai = pengingatTeksTanggal_(p.tanggal_mulai);
      if (!mulai) return;
      var lewat = selisihHari_(mulai, hariIni);
      if (lewat >= 0) {
        jenis = 'BELUM_DISERAHKAN';
        hari = lewat;
      }
    }
    if (!jenis) return;
    if (String(p.pengingat_terakhir || '') === hariIni + '|' + jenis) return;
    hasil.push({ pinjam_id: p.id, jenis: jenis, hari: hari });
  });
  return hasil;
}

/** Kerangka email untuk pemohon: salam, isi, periode, langkah berikut, lacak, kontak. */
function pengingatSusun_(pinjam, konteks, pembuka, langkah) {
  var k = konteks || {};
  var instansi = pengingatSatuBaris_(pinjam.instansi_peminjam);
  var namaInstansi = pengingatSatuBaris_(k.nama_instansi) || 'BPBD Kabupaten Banjar';
  var url = pengingatSatuBaris_(k.url_portal);
  var kontak = pengingatSatuBaris_(k.kontak_publik);
  var baris = ['Yth. ' + (instansi ? 'Penanggung jawab ' + instansi : 'Pemohon') + ',', '']
    .concat(pembuka)
    .concat(['Periode: ' + pengingatTanggal_(pinjam.tanggal_mulai) + ' s.d. ' +
      pengingatTanggal_(pinjam.tanggal_selesai) + '.', '', 'Yang perlu dilakukan:'])
    .concat(langkah.map(function (l) { return '- ' + l; }));
  baris.push('');
  if (url) baris.push('Halaman Lacak: ' + url);
  baris.push('Kontak: ' + (kontak || 'kantor ' + namaInstansi));
  baris.push('', namaInstansi, 'Email ini dikirim otomatis oleh SIPAKAT.');
  return baris.join('\n');
}

/**
 * Email pengingat untuk satu peminjaman.
 * @param {string} jenis hasil pengingatHitung
 * @param {Object} konteks {nama_instansi, kontak_publik, url_portal}
 * @returns {{subjek: string, isi: string}}
 */
function pengingatPesan(jenis, pinjam, hari, konteks) {
  var p = pinjam || {};
  var kode = pengingatSatuBaris_(p.kode_tiket);
  var batas = pengingatTanggal_(p.tanggal_selesai);
  var awalan = '[SIPAKAT] ' + kode + ': ';
  var perpanjang = 'Bila peralatan masih diperlukan, ajukan perpanjangan lewat halaman Lacak';

  if (jenis === 'AKAN_JATUH_TEMPO') {
    return {
      subjek: pengingatSatuBaris_(awalan + 'batas pengembalian ' + hari + ' hari lagi'),
      isi: pengingatSusun_(p, konteks,
        ['Peralatan pada tiket ' + kode + ' harus kembali ke BPBD paling lambat ' + batas + ', yaitu ' +
          hari + ' hari lagi.'],
        ['Siapkan pengembalian dan sepakati waktunya dengan petugas BPBD.',
          perpanjang + ' sebelum batas tersebut.'])
    };
  }
  if (jenis === 'JATUH_TEMPO') {
    return {
      subjek: pengingatSatuBaris_(awalan + 'batas pengembalian hari ini'),
      isi: pengingatSusun_(p, konteks,
        ['Hari ini, ' + batas + ', adalah batas pengembalian peralatan pada tiket ' + kode + '.'],
        ['Kembalikan peralatan ke BPBD hari ini.',
          perpanjang + ' hari ini juga.'])
    };
  }
  if (jenis === 'TERLAMBAT') {
    return {
      subjek: pengingatSatuBaris_(awalan + 'pengembalian terlambat ' + hari + ' hari'),
      isi: pengingatSusun_(p, konteks,
        ['Peralatan pada tiket ' + kode + ' seharusnya kembali pada ' + batas + ' dan sekarang terlambat ' +
          hari + ' hari.',
          'Peralatan ini dibutuhkan untuk kesiapsiagaan bencana.'],
        ['Kembalikan peralatan ke BPBD secepatnya.',
          'Bila ada kendala, hubungi BPBD hari ini supaya dapat dicarikan jalan keluar.'])
    };
  }
  // BELUM_DISERAHKAN: ditujukan kepada admin, tidak dikirim ke pemohon.
  var namaInstansi = pengingatSatuBaris_((konteks || {}).nama_instansi) || 'BPBD Kabupaten Banjar';
  return {
    subjek: pengingatSatuBaris_(awalan + 'disetujui tetapi belum diserahkan'),
    isi: ['Untuk admin SIPAKAT,', '',
      'Tiket ' + kode + ' (' + pengingatSatuBaris_(p.instansi_peminjam) + ') sudah disetujui dan periodenya mulai ' +
        pengingatTanggal_(p.tanggal_mulai) + ', tetapi serah terima belum dicatat' +
        (hari > 0 ? ' (lewat ' + hari + ' hari).' : '.'),
      'Periode: ' + pengingatTanggal_(p.tanggal_mulai) + ' s.d. ' + batas + '.', '',
      'Yang perlu dilakukan:',
      '- Bila peralatan sudah diserahkan, catat serah terimanya di SIPAKAT.',
      '- Bila tidak jadi, batalkan permohonan supaya stok tidak tertahan.', '',
      namaInstansi, 'Email ini dikirim otomatis oleh SIPAKAT.'].join('\n')
  };
}

/**
 * Email pemberitahuan status untuk pemohon; satu varian per nilai SIPAKAT.STATUS.
 * @param {Object} konteks {nama_instansi, kontak_publik, url_portal}
 * @returns {{subjek: string, isi: string}}
 */
function notifPesanStatus(pinjam, konteks) {
  var p = pinjam || {};
  var S = SIPAKAT.STATUS;
  var kode = pengingatSatuBaris_(p.kode_tiket);
  var batas = pengingatTanggal_(p.tanggal_selesai);
  var padaKembali = pengingatTeksTanggal_(p.tanggal_kembali) ? ' pada ' + pengingatTanggal_(p.tanggal_kembali) : '';
  var judul;
  var pembuka;
  var langkah;

  switch (p.status) {
    case S.DIAJUKAN:
      judul = 'permohonan diterima';
      pembuka = ['Permohonan peralatan Anda sudah kami terima dengan kode tiket ' + kode + '.'];
      langkah = ['Tunggu verifikasi petugas BPBD. Kami mengirim email lagi setiap kali status berubah.'];
      if (!p.sumber || p.sumber === SIPAKAT.SUMBER_PERMOHONAN.PORTAL) {
        langkah.unshift('Simpan kode tiket ini bersama PIN yang ditampilkan saat permohonan dikirim. ' +
          'PIN tidak dikirim lewat email dan tidak dapat ditampilkan ulang.');
      }
      break;
    case S.DIVERIFIKASI:
      judul = 'permohonan sudah diverifikasi';
      pembuka = ['Permohonan dengan tiket ' + kode + ' sudah diverifikasi petugas.' +
        (p.skema ? ' Skema yang berlaku: ' + pengingatSatuBaris_(p.skema) + '.' : '')];
      langkah = ['Lihat daftar dokumen yang perlu disiapkan di halaman Lacak.', 'Tunggu keputusan persetujuan.'];
      break;
    case S.DISETUJUI:
      judul = 'permohonan disetujui';
      pembuka = ['Permohonan dengan tiket ' + kode + ' disetujui.'];
      langkah = ['Periksa jumlah yang disetujui per barang di halaman Lacak. Jumlahnya bisa berbeda dari yang diminta.',
        'Siapkan dokumen yang diminta dan hubungi BPBD untuk menyepakati waktu serah terima.'];
      break;
    case S.DISERAHKAN:
      judul = 'peralatan sudah diserahkan';
      pembuka = ['Peralatan pada tiket ' + kode +
        (p.skema === SIPAKAT.SKEMA.PENEMPATAN
          ? ' sudah ditempatkan pada ' + pengingatTanggal_(p.tanggal_serah) +
            ' dan tetap dioperasikan serta diawasi petugas BPBD.'
          : ' sudah diserahkan pada ' + pengingatTanggal_(p.tanggal_serah) + '.'),
        'Batas pengembalian: ' + batas + '.'];
      langkah = ['Peralatan harus kembali ke BPBD paling lambat pada batas tersebut.',
        'Bila masih diperlukan, ajukan perpanjangan lewat halaman Lacak sebelum batas itu.',
        'Segera laporkan kerusakan atau kehilangan kepada BPBD.'];
      break;
    case S.KEMBALI_SEBAGIAN:
      judul = 'sebagian peralatan sudah kembali';
      pembuka = ['Sebagian peralatan pada tiket ' + kode + ' sudah kami terima kembali' + padaKembali +
        '. Sisanya masih tercatat di luar gudang.',
        'Batas pengembalian: ' + batas + '.'];
      langkah = ['Kembalikan sisa peralatan paling lambat pada batas tersebut.',
        'Rincian yang sudah dan belum kembali ada di halaman Lacak.'];
      break;
    case S.SELESAI:
      judul = 'pengembalian selesai';
      pembuka = ['Pengembalian peralatan pada tiket ' + kode + ' sudah dicatat selesai' + padaKembali + '. Terima kasih.'];
      langkah = ['Tidak ada yang perlu dilakukan.'];
      if (p.tindak_lanjut === 'Perlu') {
        pembuka.push('Pada pengembalian ini tercatat ada barang rusak atau hilang.');
        langkah = ['Hubungi BPBD untuk menyelesaikan tindak lanjutnya.'];
      }
      break;
    case S.DITOLAK:
      judul = 'permohonan ditolak';
      pembuka = ['Permohonan dengan tiket ' + kode + ' tidak dapat kami setujui.'];
      if (pengingatSatuBaris_(p.alasan_tolak)) pembuka.push('Alasan: ' + pengingatSatuBaris_(p.alasan_tolak));
      langkah = ['Bila keadaan berubah, Anda dapat mengajukan permohonan baru lewat portal.',
        'Hubungi BPBD bila perlu penjelasan.'];
      break;
    case S.DIBATALKAN:
      judul = 'permohonan dibatalkan';
      pembuka = ['Permohonan dengan tiket ' + kode + ' sudah dibatalkan. Tidak ada peralatan yang ditahan untuk permohonan ini.'];
      langkah = ['Bila pembatalan ini bukan dari Anda, hubungi BPBD.',
        'Permohonan baru dapat diajukan lewat portal.'];
      break;
    default:
      judul = 'status berubah';
      pembuka = ['Status permohonan dengan tiket ' + kode + ' sekarang: ' + pengingatSatuBaris_(p.status) + '.'];
      langkah = ['Lihat rinciannya di halaman Lacak.'];
  }
  return {
    subjek: pengingatSatuBaris_('[SIPAKAT] ' + kode + ': ' + judul),
    isi: pengingatSusun_(p, konteks, pembuka, langkah)
  };
}

/** Email ringkasan harian untuk admin, dikelompokkan per jenis. `konteks` boleh memuat `url_spreadsheet`. */
function pengingatRingkasanAdmin_(daftar, pinjamPerId, hariIni, konteks) {
  var k = konteks || {};
  var kelompok = [
    ['TERLAMBAT', 'Terlambat'],
    ['JATUH_TEMPO', 'Jatuh tempo hari ini'],
    ['AKAN_JATUH_TEMPO', 'Akan jatuh tempo'],
    ['BELUM_DISERAHKAN', 'Disetujui tetapi belum diserahkan']
  ];
  var baris = ['Pengingat SIPAKAT untuk ' + pengingatTanggal_(hariIni) + ': ' + daftar.length +
    ' peminjaman perlu perhatian.'];
  kelompok.forEach(function (g) {
    var isi = daftar.filter(function (r) { return r.jenis === g[0]; });
    if (!isi.length) return;
    baris.push('', g[1] + ' (' + isi.length + ')');
    isi.forEach(function (r) {
      var p = pinjamPerId[r.pinjam_id] || {};
      var rinci;
      if (r.jenis === 'BELUM_DISERAHKAN') {
        rinci = 'mulai ' + pengingatTanggal_(p.tanggal_mulai) + (r.hari > 0 ? ' | lewat ' + r.hari + ' hari' : '');
      } else {
        rinci = 'batas kembali ' + pengingatTanggal_(p.tanggal_selesai) +
          (r.jenis === 'TERLAMBAT' ? ' | terlambat ' + r.hari + ' hari'
            : r.jenis === 'AKAN_JATUH_TEMPO' ? ' | ' + r.hari + ' hari lagi' : '');
      }
      baris.push('- ' + pengingatSatuBaris_(p.kode_tiket) + ' | ' + pengingatSatuBaris_(p.instansi_peminjam) + ' | ' + rinci);
    });
  });
  baris.push('');
  if (k.url_spreadsheet) baris.push('Buka SIPAKAT: ' + pengingatSatuBaris_(k.url_spreadsheet) + ' (menu SIPAKAT)', '');
  baris.push(pengingatSatuBaris_(k.nama_instansi) || 'BPBD Kabupaten Banjar', 'Email ini dikirim otomatis oleh SIPAKAT.');
  return {
    subjek: '[SIPAKAT] Pengingat harian ' + pengingatTanggal_(hariIni) + ': ' + daftar.length + ' peminjaman',
    isi: baris.join('\n')
  };
}

/** Email untuk admin tentang permohonan baru. `konteks` boleh memuat `url_spreadsheet`. */
function notifPesanAdminBaru_(pinjam, jumlahBaris, konteks) {
  var k = konteks || {};
  var kode = pengingatSatuBaris_(pinjam.kode_tiket);
  var instansi = pengingatSatuBaris_(pinjam.instansi_peminjam);
  var baris = ['Ada permohonan peralatan baru yang menunggu verifikasi.', '',
    'Tiket: ' + kode,
    'Pemohon: ' + instansi,
    'Keperluan: ' + pengingatSatuBaris_(pinjam.keperluan),
    'Periode: ' + pengingatTanggal_(pinjam.tanggal_mulai) + ' s.d. ' + pengingatTanggal_(pinjam.tanggal_selesai),
    'Barang: ' + jumlahBaris + ' baris barang', '',
    'Yang perlu dilakukan: verifikasi skema dan kelengkapan permohonan di SIPAKAT.'];
  if (k.url_spreadsheet) baris.push('Buka SIPAKAT: ' + pengingatSatuBaris_(k.url_spreadsheet) + ' (menu SIPAKAT)');
  baris.push('', pengingatSatuBaris_(k.nama_instansi) || 'BPBD Kabupaten Banjar', 'Email ini dikirim otomatis oleh SIPAKAT.');
  return {
    subjek: pengingatSatuBaris_('[SIPAKAT] ' + kode + ': permohonan baru dari ' + instansi),
    isi: baris.join('\n')
  };
}

// ---------------------------------------------------------------------------
// Bagian yang memakai API Google
// ---------------------------------------------------------------------------

/** Konteks pesan dari PENGATURAN dan URL Web App. */
function pengingatKonteks_() {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (err) { url = ''; }
  return {
    nama_instansi: pengaturanGet_('NAMA_INSTANSI', ''),
    kontak_publik: pengaturanGet_('KONTAK_PUBLIK', ''),
    url_portal: url
  };
}

/** Konteks untuk email admin: konteks biasa + tautan spreadsheet. */
function pengingatKonteksAdmin_() {
  var k = pengingatKonteks_();
  try { k.url_spreadsheet = getSpreadsheet_().getUrl() || ''; } catch (err) { k.url_spreadsheet = ''; }
  return k;
}

/** Kirim satu email. `kepada` harus sudah lolos pengingatAlamat_ / pengingatDaftarAlamat_. */
function pengingatKirim_(kepada, pesan) {
  if (!kepada || pengingatDaftarAlamat_(kepada) !== kepada) throw new Error('Alamat email tidak sah.');
  MailApp.sendEmail({
    to: kepada,
    subject: pengingatSatuBaris_(pesan.subjek),
    body: pesan.isi,
    name: SIPAKAT.NAMA
  });
}

/** Benar hanya bila `e` berasal dari pemicu CLOCK proyek ini yang menjalankan pengingatHarian. */
function pengingatDariPemicu_(e) {
  if (!e || !e.triggerUid) return false;
  try {
    return ScriptApp.getProjectTriggers().some(function (t) {
      return String(t.getUniqueId()) === e.triggerUid &&
        t.getHandlerFunction() === 'pengingatHarian' &&
        String(t.getEventType()) === String(ScriptApp.EventType.CLOCK);
    });
  } catch (err) {
    console.error('pengingatDariPemicu_: ' + pengingatGalat_(err));
    return false;
  }
}

/**
 * Pengingat harian. Hanya jalan dari pemicu CLOCK asli proyek ini atau oleh admin.
 * @returns {{dikirim: number, dilewati: number, daftar: Array}} jumlah email terkirim, jumlah email
 *   yang tidak terkirim (kuota hampir habis atau gagal), dan hasil pengingatHitung.
 */
function pengingatHarian(e) {
  if (!pengingatDariPemicu_(e)) requireAdmin_();
  var KUOTA_SISA = 5; // berhenti mengirim saat sisa kuota harian tinggal segini
  var hariIni = hariIni_();
  var hariSebelum = parseInt(pengaturanGet_('HARI_PENGINGAT', '3'), 10);
  if (!(hariSebelum >= 0)) hariSebelum = 3;

  var pinjamPerId = {};
  var semua = repoGetAll_('PEMINJAMAN');
  semua.forEach(function (p) { pinjamPerId[p.id] = p; });
  var daftar = pengingatHitung(semua, hariIni, hariSebelum);
  if (!daftar.length) {
    console.log('pengingatHarian ' + hariIni + ': tidak ada pengingat.');
    return { dikirim: 0, dilewati: 0, daftar: [] };
  }

  var dikirim = 0;
  var dilewati = 0;
  var kuotaHabis = false;
  /** @returns {boolean} terkirim */
  var kirim = function (kepada, pesan, label) {
    if (!kuotaHabis && MailApp.getRemainingDailyQuota() <= KUOTA_SISA) kuotaHabis = true;
    if (kuotaHabis) { dilewati++; return false; }
    try {
      pengingatKirim_(kepada, pesan);
      dikirim++;
      return true;
    } catch (err) {
      console.error('pengingatHarian: gagal mengirim ' + label + ': ' + pengingatGalat_(err));
      dilewati++;
      return false;
    }
  };

  // 1) Satu ringkasan untuk admin.
  var konteks = pengingatKonteksAdmin_();
  var emailAdmin = pengingatDaftarAlamat_(pengaturanGet_('EMAIL_ADMIN', ''));
  var adminTerkirim = false;
  var adminGagal = false;
  if (emailAdmin) {
    adminTerkirim = kirim(emailAdmin, pengingatRingkasanAdmin_(daftar, pinjamPerId, hariIni, konteks), 'ringkasan admin');
    adminGagal = !adminTerkirim;
  }

  // 2) Email perorangan untuk pemohon beralamat sah. Yang ditandai hanya peminjaman yang
  //    semua emailnya terkirim, supaya yang tertunda bisa diulang di hari yang sama.
  var tanda = [];
  daftar.forEach(function (r) {
    var p = pinjamPerId[r.pinjam_id];
    var terkirim = adminTerkirim;
    var gagal = adminGagal;
    var alamat = r.jenis === 'BELUM_DISERAHKAN' ? '' : pengingatAlamat_(p.email);
    if (alamat) {
      if (kirim(alamat, pengingatPesan(r.jenis, p, r.hari, konteks), r.pinjam_id)) terkirim = true;
      else gagal = true;
    }
    if (terkirim && !gagal) tanda.push(r);
  });

  if (kuotaHabis) {
    console.warn('pengingatHarian: kuota email harian hampir habis, ' + dilewati + ' email dilewati.');
  }
  if (tanda.length) {
    repoWithLock_(function () {
      tanda.forEach(function (r) {
        repoUpdate_('PEMINJAMAN', r.pinjam_id, { pengingat_terakhir: hariIni + '|' + r.jenis });
      });
    });
  }

  var perJenis = {};
  daftar.forEach(function (r) { perJenis[r.jenis] = (perJenis[r.jenis] || 0) + 1; });
  logAksi_('PENGINGAT', 'PEMINJAMAN', '', 'Pengingat harian ' + hariIni + ': ' + daftar.length + ' pengingat (' +
    Object.keys(perJenis).map(function (j) { return j + ' ' + perJenis[j]; }).join(', ') + '); ' +
    dikirim + ' email terkirim, ' + dilewati + ' dilewati.');
  return { dikirim: dikirim, dilewati: dilewati, daftar: daftar };
}

/**
 * Permohonan baru: ringkasan ke EMAIL_ADMIN dan tanda terima ke email pemohon bila ada.
 * Tidak pernah melempar; gagal kirim hanya dicatat.
 */
function notifPermohonanBaru_(pinjam) {
  try {
    var emailAdmin = pengingatDaftarAlamat_(pengaturanGet_('EMAIL_ADMIN', ''));
    if (pinjam && emailAdmin && MailApp.getRemainingDailyQuota() > 0) {
      var jumlahBaris = Array.isArray(pinjam.items) ? pinjam.items.length
        : repoGetAll_('PINJAM_ITEM').filter(function (i) { return i.pinjam_id === pinjam.id; }).length;
      pengingatKirim_(emailAdmin, notifPesanAdminBaru_(pinjam, jumlahBaris, pengingatKonteksAdmin_()));
    }
  } catch (err) {
    console.error('notifPermohonanBaru_ (admin) gagal: ' + pengingatGalat_(err));
  }
  notifStatus_(pinjam);
}

/** Pemberitahuan status ke email pemohon bila ada. Tidak pernah melempar; gagal kirim hanya dicatat. */
function notifStatus_(pinjam) {
  try {
    var alamat = pengingatAlamat_(pinjam && pinjam.email);
    if (!alamat) return;
    if (MailApp.getRemainingDailyQuota() <= 0) return;
    pengingatKirim_(alamat, notifPesanStatus(pinjam, pengingatKonteks_()));
  } catch (err) {
    console.error('notifStatus_ gagal: ' + pengingatGalat_(err));
  }
}
