/**
 * SIPAKAT — aturan skema hukum peminjaman. MURNI (tanpa API Google); dites di tests/skema.test.js.
 * Tiga skema: Pinjam Pakai (antarpemerintah), Penggunaan Sementara (perangkat daerah Pemkab Banjar),
 * Penempatan Dukungan Operasional (desa, kelompok masyarakat, relawan). Badan usaha tidak dilayani.
 * Nomor pasal di file ini berasal dari docs/KONTRAK.md dan Config.gs; jangan menambah pasal tanpa sumber.
 */

/** Daftar kategori peminjam untuk formulir: skema berupa NILAI SKEMA atau '' bila tidak dilayani. */
function skemaDaftarKategori() {
  return Object.keys(SIPAKAT.KATEGORI_PEMINJAM).map(function (kunci) {
    var k = SIPAKAT.KATEGORI_PEMINJAM[kunci];
    return { kunci: kunci, label: k.label, skema: k.skema ? SIPAKAT.SKEMA[k.skema] : '' };
  });
}

/** Huruf kecil, tanda baca jadi spasi, diapit spasi supaya kata bisa dicari utuh. */
function skemaNormal_(teks) {
  var s = String(teks === null || teks === undefined ? '' : teks).toLowerCase();
  return ' ' + s.replace(/[^a-z0-9]+/g, ' ').replace(/^ +| +$/g, '') + ' ';
}

/** Benar bila salah satu kata/frasa muncul sebagai kata utuh. */
function skemaAdaKata_(normal, daftar) {
  return daftar.some(function (kata) { return normal.indexOf(' ' + kata + ' ') !== -1; });
}

/** Nama menyebut daerah selain Kabupaten Banjar. 'Kota Banjar' dan 'Kabupaten Banjarnegara' bukan Kabupaten Banjar. */
function skemaDaerahLain_(normal) {
  if (skemaAdaKata_(normal, ['banjarbaru', 'banjarmasin', 'provinsi', 'prov', 'kalimantan'])) return true;
  var satuanKab = ['kabupaten', 'kab', 'pemkab'];
  var satuanKota = ['kota', 'pemkot'];
  var satuan = satuanKab.concat(satuanKota);
  var kata = normal.split(' ').filter(String);
  for (var i = 0; i < kata.length - 1; i++) {
    var berikut = kata[i + 1];
    if (satuan.indexOf(berikut) !== -1) continue;
    if (satuanKota.indexOf(kata[i]) !== -1) return true;
    if (satuanKab.indexOf(kata[i]) !== -1 && berikut !== 'banjar') return true;
  }
  return false;
}

function skemaInstansiPusat_(normal) {
  return skemaAdaKata_(normal, ['kementerian', 'bnpb', 'tni', 'polri', 'polres', 'polda', 'polsek', 'kodim',
    'korem', 'koramil', 'manggala agni', 'klhk', 'basarnas', 'bmkg']);
}

function skemaSaranKategori_(sebab, kunciKategori) {
  return sebab + '; periksa apakah kategori yang tepat adalah "' + SIPAKAT.KATEGORI_PEMINJAM[kunciKategori].label + '".';
}

/** Uji silang kategori dengan nama instansi. Mengembalikan catatan untuk admin, '' bila tidak ada yang janggal. */
function skemaUjiSilang_(kategoriKunci, instansi) {
  var normal = skemaNormal_(instansi);
  var catatan = [];
  if (kategoriKunci === 'OPD_BANJAR') {
    if (skemaDaerahLain_(normal)) {
      catatan.push(skemaSaranKategori_('Nama instansi menyebut daerah di luar Kabupaten Banjar', 'PEMDA_LAIN'));
    }
    if (skemaInstansiPusat_(normal)) {
      catatan.push(skemaSaranKategori_('Nama instansi tampak seperti instansi pusat', 'PUSAT'));
    }
  } else if (kategoriKunci === 'PUSAT' || kategoriKunci === 'PEMDA_LAIN') {
    if (/ desa [a-z0-9]/.test(normal) || skemaAdaKata_(normal, ['pambakal'])) {
      catatan.push(skemaSaranKategori_('Nama instansi tampak seperti pemerintah desa', 'DESA'));
    }
    if (skemaAdaKata_(normal, ['kelurahan'])) {
      catatan.push(skemaSaranKategori_('Nama instansi menyebut kelurahan', 'OPD_BANJAR'));
    }
    if (skemaAdaKata_(normal, ['panitia', 'yayasan', 'masyarakat peduli api', 'mpa', 'relawan', 'bpk', 'pmk',
      'karang taruna', 'masjid', 'majelis'])) {
      catatan.push(skemaSaranKategori_('Nama instansi tampak seperti kelompok masyarakat', 'MASYARAKAT'));
    }
  }
  return catatan.join(' ');
}

function skemaAlasan_(kunciSkema) {
  var dasarPinjamPakai = 'PP 27/2014 jo. PP 28/2020 Pasal 30 ayat (1); Perda Kabupaten Banjar 6/2020 Pasal 48 ayat (1)';
  if (kunciSkema === 'PINJAM_PAKAI') {
    return 'Pinjam pakai hanya dilakukan antara pemerintah pusat dan pemerintah daerah atau antarpemerintah daerah (' +
      dasarPinjamPakai + '), dan pemohon termasuk golongan itu.';
  }
  if (kunciSkema === 'PENGGUNAAN_SEMENTARA') {
    return 'Perangkat daerah Pemerintah Kabupaten Banjar memakai barang milik daerah yang sama, sehingga yang berlaku ' +
      'adalah penggunaan sementara (Permendagri 19/2016 Pasal 61-67), bukan pinjam pakai.';
  }
  if (kunciSkema === 'PENEMPATAN') {
    return 'Pinjam pakai hanya untuk antarpemerintah (' + dasarPinjamPakai + '), sehingga pemohon di luar golongan itu ' +
      'dilayani dengan penempatan dukungan operasional: barang tetap dikuasai, dioperasikan, dan diawasi petugas BPBD.';
  }
  return 'Penggunaan barang milik daerah oleh badan usaha termasuk pemanfaatan, misalnya sewa, yang diproses melalui ' +
    'Pengelola Barang, bukan melalui portal ini.';
}

/**
 * Skema untuk satu kategori peminjam. skema selalu skema kategori itu; perlu_verifikasi hanya menyuruh admin
 * memeriksa karena nama instansi tidak sejalan dengan kategori yang dipilih.
 */
function skemaTentukan(kategoriKunci, instansi) {
  var kenal = typeof kategoriKunci === 'string' &&
    Object.prototype.hasOwnProperty.call(SIPAKAT.KATEGORI_PEMINJAM, kategoriKunci);
  if (!kenal) {
    return {
      skema: '', dilayani: false,
      alasan: 'Kategori peminjam tidak dikenali, sehingga skema ditetapkan admin setelah memeriksa permohonan.',
      perlu_verifikasi: true, catatan: ''
    };
  }
  var kunciSkema = SIPAKAT.KATEGORI_PEMINJAM[kategoriKunci].skema;
  if (!kunciSkema) {
    return { skema: '', dilayani: false, alasan: skemaAlasan_(''), perlu_verifikasi: false, catatan: '' };
  }
  var catatan = skemaUjiSilang_(kategoriKunci, instansi);
  return {
    skema: SIPAKAT.SKEMA[kunciSkema],
    dilayani: true,
    alasan: skemaAlasan_(kunciSkema),
    perlu_verifikasi: catatan !== '',
    catatan: catatan
  };
}

/** Dokumen yang dibuat sistem: label dari JENIS_DOK. */
function skemaDok_(jenisDok, tahap) {
  return { jenis_dok: jenisDok, label: SIPAKAT.JENIS_DOK[jenisDok], wajib: true, tahap: tahap };
}

/** Dokumen yang tidak dibuat sistem (surat permohonan, persetujuan Bupati). */
function skemaDokLuar_(label) {
  return { jenis_dok: '', label: label, wajib: true, tahap: 'sebelum_serah' };
}

function skemaAngkaPositif_(v) {
  var n = Number(v);
  return (isFinite(n) && n > 0) ? n : 0;
}

/**
 * Syarat dokumen, penanda tangan, dan batas lama pemakaian satu skema. Tidak pernah melempar.
 * opsi.maksHariPenempatan = nilai PENGATURAN MAKS_HARI_PENEMPATAN (bawaan 30, kebijakan internal, usulan).
 */
function skemaSyarat(skema, lamaHari, opsi) {
  var lama = skemaAngkaPositif_(lamaHari);
  var permohonan = skemaDokLuar_('Surat permohonan dari instansi atau penanggung jawab pemohon');
  var hasil = { dokumen: [], penandatangan: [], batas_hari: 0, peringatan: [] };

  if (skema === SIPAKAT.SKEMA.PINJAM_PAKAI) {
    hasil.dokumen = [
      permohonan,
      skemaDokLuar_('Persetujuan Bupati (Permendagri 19/2016 Pasal 153 ayat (3))'),
      skemaDok_('PERJANJIAN_PINJAM_PAKAI', 'sebelum_serah'),
      skemaDok_('BAST', 'saat_serah'),
      skemaDok_('BA_PENGEMBALIAN', 'saat_kembali')
    ];
    hasil.penandatangan = ['Pengelola Barang (Sekretaris Daerah Kabupaten Banjar)', 'Peminjam (pimpinan instansi pemohon)'];
    hasil.batas_hari = SIPAKAT.BATAS.HARI_PINJAM_PAKAI;
    if (lama > hasil.batas_hari) {
      hasil.peringatan.push('Lama pemakaian ' + lama + ' hari melebihi batas pinjam pakai ' + hasil.batas_hari +
        ' hari (paling lama 5 tahun).');
    }
  } else if (skema === SIPAKAT.SKEMA.PENGGUNAAN_SEMENTARA) {
    hasil.dokumen = [
      permohonan,
      skemaDok_('KESEPAKATAN_PENGGUNAAN_SEMENTARA', 'sebelum_serah'),
      skemaDok_('BAST', 'saat_serah'),
      skemaDok_('BA_PENGEMBALIAN', 'saat_kembali')
    ];
    hasil.penandatangan = ['Kepala Pelaksana BPBD Kabupaten Banjar selaku Pengguna Barang',
      'Kepala perangkat daerah pemohon selaku Pengguna Barang sementara'];
    hasil.batas_hari = SIPAKAT.BATAS.HARI_PENGGUNAAN_SEMENTARA;
    if (lama >= hasil.batas_hari) {
      hasil.dokumen.splice(1, 0, skemaDokLuar_('Persetujuan Bupati (Permendagri 19/2016 Pasal 61 ayat (3))'));
      hasil.peringatan.push('Penggunaan sementara 6 bulan atau lebih (' + hasil.batas_hari +
        ' hari) memerlukan persetujuan Bupati (Permendagri 19/2016 Pasal 61 ayat (3)).');
    }
  } else if (skema === SIPAKAT.SKEMA.PENEMPATAN) {
    hasil.dokumen = [
      permohonan,
      skemaDok_('BA_PENEMPATAN', 'saat_serah'),
      skemaDok_('SURAT_PERNYATAAN', 'saat_serah'),
      skemaDok_('BA_PENGEMBALIAN', 'saat_kembali')
    ];
    hasil.penandatangan = ['Petugas BPBD Kabupaten Banjar yang mengoperasikan dan mengawasi barang',
      'Penanggung jawab penerima dukungan'];
    hasil.batas_hari = skemaAngkaPositif_(opsi && opsi.maksHariPenempatan) || 30;
    if (lama > hasil.batas_hari) {
      hasil.peringatan.push('Lama pemakaian ' + lama + ' hari melebihi batas penempatan ' + hasil.batas_hari +
        ' hari. Batas ini kebijakan internal BPBD yang masih berupa usulan, bukan ketentuan peraturan.');
    }
  } else {
    hasil.peringatan.push('Skema belum ditetapkan, sehingga syarat dokumen belum dapat ditentukan.');
  }
  return hasil;
}

/** Keterangan dan dasar hukum satu skema dari DASAR_HUKUM (DasarHukum.gs); kosong bila data belum ada. */
function skemaInfo(skema) {
  var nama = typeof skema === 'string' ? skema : '';
  var kosong = { judul: nama, ringkas: '', dasar: [] };
  var nilaiSkema = Object.keys(SIPAKAT.SKEMA).map(function (k) { return SIPAKAT.SKEMA[k]; });
  if (nilaiSkema.indexOf(nama) === -1) return kosong;
  if (typeof DASAR_HUKUM === 'undefined' || !DASAR_HUKUM || !DASAR_HUKUM[nama]) return kosong;
  var d = DASAR_HUKUM[nama];
  return {
    judul: d.judul || nama,
    ringkas: d.ringkas || '',
    dasar: Array.isArray(d.dasar) ? d.dasar.slice() : []
  };
}
