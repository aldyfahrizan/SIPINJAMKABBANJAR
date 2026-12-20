/**
 * DasarHukum.gs: data dasar hukum tiga skema SIPAKAT (data murni, tanpa efek samping).
 * Sumber: knowledge/jdih/01-bmd-pusat.md, 02-banjar.md, 03-bencana-karhutla.md (diakses 19 Desember 2026).
 * Penjelasan lengkap dan kutipan verbatim: docs/hukum/DASAR-HUKUM.md.
 * status: 'T' teks resmi JDIH dibaca, 'S' sumber sekunder, 'V' belum diverifikasi.
 * Permendagri 19/2016 dan Permendagri 7/2024 belum terbaca, jadi selalu 'V'.
 */

var DASAR_HUKUM = {
  'Pinjam Pakai': {
    judul: 'Pinjam Pakai',
    ringkas: 'Untuk instansi pemerintah pusat dan pemerintah daerah lain. Perlu persetujuan Bupati, perjanjian tertulis, BAST serah dan BAST pengembalian. Paling lama 5 tahun, diperpanjang paling banyak 1 kali.',
    dasar: [
      { peraturan: 'PP 27/2014 jo. PP 28/2020', pasal: 'Pasal 30 ayat (1)', isi: 'Pinjam pakai hanya antara pemerintah pusat dan pemerintah daerah atau antar pemerintah daerah.', status: 'T' },
      { peraturan: 'PP 28/2020', pasal: 'Pasal 30 ayat (2)', isi: 'Jangka waktu paling lama 5 tahun dan dapat diperpanjang.', status: 'T' },
      { peraturan: 'PP 28/2020', pasal: 'Pasal 30 ayat (3)', isi: 'Perjanjian paling sedikit memuat para pihak, jenis dan jumlah barang, jangka waktu, tanggung jawab biaya operasional dan pemeliharaan, serta hak dan kewajiban.', status: 'T' },
      { peraturan: 'PP 28/2020', pasal: 'Pasal 1 angka 12', isi: 'Setelah jangka waktu berakhir barang diserahkan kembali kepada Pengelola Barang atau Pengguna Barang.', status: 'T' },
      { peraturan: 'Perda Kab. Banjar 6/2020', pasal: 'Pasal 48 ayat (1) dan (3)', isi: 'Pinjam pakai BMD dilaksanakan setelah mendapat persetujuan Bupati.', status: 'T' },
      { peraturan: 'Perda Kab. Banjar 6/2020', pasal: 'Pasal 49 ayat (1)', isi: 'Di Kabupaten Banjar perpanjangan hanya 1 kali.', status: 'T' },
      { peraturan: 'Perda Kab. Banjar 6/2020', pasal: 'Pasal 47 ayat (2)', isi: 'Peminjam dilarang memanfaatkan barang pinjaman, misalnya menyewakannya.', status: 'T' },
      { peraturan: 'Perbup Banjar 37/2017', pasal: 'Pasal 10 ayat (7) huruf b', isi: 'Perjanjian untuk barang yang ada pada BPBD ditandatangani peminjam dan Pengelola Barang.', status: 'T' },
      { peraturan: 'Perbup Banjar 37/2017', pasal: 'Lampiran C angka V.3', isi: 'Permintaan perpanjangan harus diterima paling lambat 2 bulan sebelum jangka waktu berakhir.', status: 'T' },
      { peraturan: 'Perbup Banjar 37/2017', pasal: 'Lampiran C angka VI.9 dan VI.10', isi: 'Penyerahan dan pengembalian dituangkan dalam Berita Acara Serah Terima.', status: 'T' },
      { peraturan: 'Permendagri 19/2016 jo. Permendagri 7/2024', pasal: 'Pasal 152 sampai 168', isi: 'Rincian tata cara pinjam pakai BMD menurut pedoman Kemendagri; teks belum terbaca.', status: 'V' }
    ]
  },
  'Penggunaan Sementara': {
    judul: 'Penggunaan Sementara',
    ringkas: 'Untuk perangkat daerah Pemkab Banjar. Barang tetap tercatat di BPBD. Perlu persetujuan Bupati (PP 27/2014 Pasal 19 ayat (2)), kesepakatan tertulis, BAST dan BA Pengembalian.',
    dasar: [
      { peraturan: 'PP 27/2014 (tetap di PP 28/2020)', pasal: 'Pasal 19 ayat (2)', isi: 'BMD dapat digunakan sementara oleh Pengguna Barang lain tanpa mengubah status, setelah mendapat persetujuan Bupati.', status: 'T' },
      { peraturan: 'PP 28/2020', pasal: 'Penjelasan Pasal 19 ayat (2)', isi: 'Persetujuan Bupati paling sedikit memuat wewenang dan tanggung jawab kedua perangkat daerah.', status: 'T' },
      { peraturan: 'PP 27/2014 jo. PP 28/2020', pasal: 'Penjelasan Pasal 30 ayat (1)', isi: 'Peralihan penggunaan antar perangkat daerah bukan pinjam pakai.', status: 'T' },
      { peraturan: 'Perda Kab. Banjar 6/2020', pasal: 'Pasal 29 ayat (1) huruf c', isi: 'Penggunaan sementara adalah salah satu bentuk Penggunaan BMD.', status: 'T' },
      { peraturan: 'Perda Kab. Banjar 6/2020', pasal: 'Pasal 22 ayat (2)', isi: 'Usulan anggaran pemeliharaan barang yang dipakai sementara diajukan oleh perangkat daerah pemakai.', status: 'T' },
      { peraturan: 'Perbup Banjar 4/2024', pasal: 'Pasal 15', isi: 'Penggunaan sementara dan berakhirnya dibukukan berdasarkan dokumen sumber.', status: 'T' },
      { peraturan: 'Permendagri 19/2016 jo. Permendagri 7/2024', pasal: 'Pasal 61 sampai 67', isi: 'Ambang 6 bulan, kesepakatan tertulis dan penanda tangan menurut catatan lama; teks belum terbaca.', status: 'V' }
    ]
  },
  'Penempatan Dukungan Operasional': {
    judul: 'Penempatan Dukungan Operasional',
    ringkas: 'Untuk desa, kelompok masyarakat, relawan dan panitia. Ini pengaturan operasional internal BPBD, bukan bentuk pengelolaan BMD yang disebut namanya dalam peraturan. Barang tetap dioperasikan dan diawasi petugas BPBD. Perlu dikonfirmasi ke BPKPAD dan Bagian Hukum.',
    dasar: [
      { peraturan: 'PP 28/2020; Perda Kab. Banjar 6/2020', pasal: 'Pasal 30 ayat (1); Pasal 48 ayat (1)', isi: 'Desa dan masyarakat bukan pihak pinjam pakai, sehingga pinjam pakai tidak bisa dipakai.', status: 'T' },
      { peraturan: 'Perda Kab. Banjar 18/2014', pasal: 'Pasal 34 ayat (1)', isi: 'Saat darurat bencana Kepala BPBD berwenang mengerahkan peralatan dan masyarakat untuk tanggap darurat.', status: 'T' },
      { peraturan: 'Perda Kab. Banjar 13/2005 jo. 6/2013', pasal: 'Pasal 1 angka 6 dan Pasal 9B', isi: 'BPBD koordinator pengendalian karhutla dan masyarakat atau MPA wajib ikut mencegah kebakaran.', status: 'T' },
      { peraturan: 'Perda Kab. Banjar 6/2020', pasal: 'Pasal 29 ayat (1) huruf d', isi: 'Bila pihak lain mengoperasikan sendiri, jalurnya penetapan status dioperasikan oleh Pihak Lain oleh Bupati, bukan Penempatan.', status: 'T' },
      { peraturan: 'Perbup Banjar 32/2020', pasal: 'Pasal 3', isi: 'Tuntutan ganti kerugian tidak menjangkau desa dan masyarakat, sehingga tanggung jawab mereka dibangun lewat Surat Pernyataan.', status: 'T' },
      { peraturan: 'Perda Kab. Banjar 6/2020', pasal: 'Pasal 33', isi: 'Tata cara Penggunaan BMD diatur Peraturan Bupati yang belum ditemukan.', status: 'V' }
    ]
  },
  umum: {
    judul: 'Ketentuan umum semua skema',
    ringkas: 'Berlaku untuk semua peminjaman: kerugian diselesaikan lewat ganti rugi, pencatatan aset di Sub Bagian Keuangan dan Aset, peralatan di Bidang Kedaruratan dan Logistik.',
    dasar: [
      { peraturan: 'PP 27/2014', pasal: 'Pasal 99 ayat (1) dan (2)', isi: 'Kerugian daerah atas BMD diselesaikan melalui tuntutan ganti rugi dan dapat dikenai sanksi.', status: 'T' },
      { peraturan: 'Perbup Banjar 32/2020', pasal: 'Pasal 1 angka 7 dan Pasal 3', isi: 'TGR daerah berlaku bagi pegawai negeri bukan bendahara, DPRD dan lembaga nonstruktural.', status: 'T' },
      { peraturan: 'Perbup Banjar 5/2026', pasal: 'Pasal 9 dan Pasal 11', isi: 'Aset dicatat Sub Bagian Keuangan dan Aset; logistik dan peralatan di Bidang Kedaruratan dan Logistik.', status: 'T' },
      { peraturan: 'PerBNPB 4/2020', pasal: 'Pasal 26', isi: 'Barang hasil Dana Siap Pakai menjadi aset penerima melalui BAST dan wajib dilabel.', status: 'T' },
      { peraturan: 'PerBNPB 4/2018', pasal: 'Pasal 13', isi: 'Sistem manajemen logistik dan peralatan di kabupaten dilaksanakan BPBD; tidak ada pasal peminjaman.', status: 'T' },
      { peraturan: 'Permendagri 19/2016 jo. Permendagri 7/2024', pasal: 'Pasal ganti rugi (510 menurut catatan lama)', isi: 'Rincian ganti rugi BMD menurut pedoman Kemendagri; teks belum terbaca.', status: 'V' }
    ]
  }
};

var DASAR_HUKUM_NAMA_ = {
  PP27: 'Peraturan Pemerintah Nomor 27 Tahun 2014 tentang Pengelolaan Barang Milik Negara/Daerah sebagaimana telah diubah dengan Peraturan Pemerintah Nomor 28 Tahun 2020',
  PMDN: 'Peraturan Menteri Dalam Negeri Nomor 19 Tahun 2016 tentang Pedoman Pengelolaan Barang Milik Daerah sebagaimana telah diubah dengan Peraturan Menteri Dalam Negeri Nomor 7 Tahun 2024',
  PERDA_BPB: 'Peraturan Daerah Kabupaten Banjar Nomor 18 Tahun 2014 tentang Penyelenggaraan Penanggulangan Bencana',
  PERDA_BMD: 'Peraturan Daerah Kabupaten Banjar Nomor 6 Tahun 2020 tentang Pengelolaan Barang Milik Daerah',
  PERDA_KARHUTLA: 'Peraturan Daerah Kabupaten Banjar Nomor 13 Tahun 2005 tentang Pengendalian Kerusakan Lingkungan Hidup Akibat Pembakaran dan Kebakaran Hutan dan/atau Lahan sebagaimana telah diubah dengan Peraturan Daerah Kabupaten Banjar Nomor 6 Tahun 2013',
  PERBUP_PEMANFAATAN: 'Peraturan Bupati Banjar Nomor 37 Tahun 2017 tentang Tata Cara Pelaksanaan Pemanfaatan Barang Milik Daerah',
  PERBUP_PENATAUSAHAAN: 'Peraturan Bupati Banjar Nomor 4 Tahun 2024 tentang Tata Cara Pelaksanaan Penatausahaan Barang Milik Daerah',
  PERBUP_TGR: 'Peraturan Bupati Banjar Nomor 32 Tahun 2020 tentang Tata Cara Pelaksanaan Penyelesaian Tuntutan Ganti Kerugian Daerah',
  PERBUP_SOTK: 'Peraturan Bupati Banjar Nomor 5 Tahun 2026 tentang Kedudukan, Susunan Organisasi, Tugas, Fungsi, dan Tata Kerja Badan Penanggulangan Bencana Daerah'
};

/** Butir "Dasar" berurutan (paling umum dulu) untuk satu jenis dokumen; [] bila tidak dikenal. */
function dasarHukumUntukDokumen(jenisDok) {
  var n = DASAR_HUKUM_NAMA_;
  var peta = {
    PERJANJIAN_PINJAM_PAKAI: ['PP27', 'PMDN', 'PERDA_BMD', 'PERBUP_PEMANFAATAN', 'PERBUP_PENATAUSAHAAN'],
    KESEPAKATAN_PENGGUNAAN_SEMENTARA: ['PP27', 'PMDN', 'PERDA_BMD', 'PERBUP_PENATAUSAHAAN'],
    BAST: ['PP27', 'PMDN', 'PERDA_BMD', 'PERBUP_PEMANFAATAN', 'PERBUP_PENATAUSAHAAN'],
    BA_PENEMPATAN: ['PERDA_BPB', 'PERDA_KARHUTLA', 'PERDA_BMD', 'PERBUP_SOTK'],
    SURAT_PERNYATAAN: ['PERDA_BPB', 'PERDA_KARHUTLA', 'PERDA_BMD'],
    BA_PENGEMBALIAN: ['PP27', 'PMDN', 'PERDA_BMD', 'PERBUP_PENATAUSAHAAN', 'PERBUP_TGR']
  };
  if (typeof jenisDok !== 'string' || !Object.prototype.hasOwnProperty.call(peta, jenisDok)) return [];
  return peta[jenisDok].map(function (k) { return n[k] + '.'; });
}
