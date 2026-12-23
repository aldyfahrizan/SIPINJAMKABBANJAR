/**
 * SIPAKAT BPBD Banjar: isi enam dokumen otomatis. Murni (tanpa API Google) agar bisa dites di Node.
 *
 * dokIsi(jenisDok, data) -> { judul, nomor, blok: [...] }
 *   data = { pinjam, items, pengaturan, nomor, tanggal, dasar: [string], rujukan: { jenis_dok, nomor, tanggal } }
 *   items = baris PINJAM_ITEM, boleh ditambah merk, tipe, kondisi (salinan dari ASET).
 *   rujukan (opsional) = dokumen pokok yang dirujuk BAST dan BA pengembalian.
 * Blok: { tipe: 'judul', teks }, { tipe: 'paragraf', teks, rata: 'tengah' | undefined, tebal },
 *   { tipe: 'daftar', butir: [string], bernomor }, { tipe: 'tabel', kepala: [string], baris: [[string]] },
 *   { tipe: 'ttd', pihak: [{ sebutan, nama, jabatan, nip }] } (nip '' = baris NIP ditiadakan).
 *
 * Isian kosong dicetak sebagai titik-titik untuk diisi tangan. Tidak ada nama, NIP, atau nomor yang dikarang.
 * Butir "Dasar" bawaan hanya memuat dasar hukum yang sudah diperiksa (lihat docs/hukum).
 */

/** Dokumen yang dibuat sistem untuk tiap skema; butir pertama adalah dokumen pokok. */
function dokDaftarUntukSkema(skema) {
  if (skema === SIPAKAT.SKEMA.PINJAM_PAKAI) return ['PERJANJIAN_PINJAM_PAKAI', 'BAST', 'BA_PENGEMBALIAN'];
  if (skema === SIPAKAT.SKEMA.PENGGUNAAN_SEMENTARA) return ['KESEPAKATAN_PENGGUNAAN_SEMENTARA', 'BAST', 'BA_PENGEMBALIAN'];
  if (skema === SIPAKAT.SKEMA.PENEMPATAN) return ['BA_PENEMPATAN', 'SURAT_PERNYATAAN', 'BA_PENGEMBALIAN'];
  return [];
}

// ---------------------------------------------------------------------------
// Pembantu teks
// ---------------------------------------------------------------------------

function dokTitik_() {
  return '....................';
}

/** Nilai apa pun -> teks satu baris tanpa spasi tepi. */
function dokBersih_(v) {
  return v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim();
}

/** Teks, atau titik-titik bila kosong. */
function dokT_(v) {
  return dokBersih_(v) || dokTitik_();
}

/** Angka tidak negatif; kosong atau tidak sah dibaca 0. */
function dokAngka_(v) {
  var n = Number(v);
  return isFinite(n) && n > 0 ? n : 0;
}

/** Bilangan bulat 0..999999 dalam kata; di luar itu teks kosong. */
function dokTerbilang_(n) {
  var satuan = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan'];
  n = Number(n);
  if (!isFinite(n) || n < 0 || n > 999999 || Math.floor(n) !== n) return '';
  function sisa(x) {
    return x ? ' ' + kata(x) : '';
  }
  function kata(x) {
    if (x < 10) return satuan[x];
    if (x === 10) return 'sepuluh';
    if (x === 11) return 'sebelas';
    if (x < 20) return satuan[x - 10] + ' belas';
    if (x < 100) return satuan[Math.floor(x / 10)] + ' puluh' + sisa(x % 10);
    if (x < 200) return 'seratus' + sisa(x - 100);
    if (x < 1000) return satuan[Math.floor(x / 100)] + ' ratus' + sisa(x % 100);
    if (x < 2000) return 'seribu' + sisa(x - 1000);
    return kata(Math.floor(x / 1000)) + ' ribu' + sisa(x % 1000);
  }
  return kata(n);
}

/** 10 -> '10 (sepuluh)'. */
function dokAngkaKata_(n) {
  var kata = dokTerbilang_(n);
  return kata ? n + ' (' + kata + ')' : String(dokAngka_(n));
}

function dokRomawi_(bulan) {
  return ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][bulan - 1] || '';
}

function dokNamaBulan_(bulan) {
  return ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober',
    'November', 'Desember'][bulan - 1] || dokTitik_();
}

/** 'yyyy-MM-dd' -> { tahun, bulan, hari, hariMinggu } atau null bila bukan tanggal kalender yang sah. */
function dokTanggal_(v) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dokBersih_(v));
  if (!m) return null;
  var tahun = +m[1], bulan = +m[2], hari = +m[3];
  var d = new Date(Date.UTC(tahun, bulan - 1, hari));
  if (d.getUTCFullYear() !== tahun || d.getUTCMonth() !== bulan - 1 || d.getUTCDate() !== hari) return null;
  return { tahun: tahun, bulan: bulan, hari: hari, hariMinggu: d.getUTCDay() };
}

function dokNamaHari_(v) {
  var t = dokTanggal_(v);
  return t ? ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][t.hariMinggu] : dokTitik_();
}

/** '2026-12-19' -> '19 Desember 2026'. */
function dokTanggalPanjang_(v) {
  var t = dokTanggal_(v);
  return t ? t.hari + ' ' + dokNamaBulan_(t.bulan) + ' ' + t.tahun : dokTitik_();
}

/** Pembuka berita acara dan perjanjian: hari, tanggal, bulan, tahun dalam kata. */
function dokPembuka_(v) {
  var t = dokTanggal_(v);
  if (!t) {
    return 'Pada hari ini ' + dokTitik_() + ', tanggal ' + dokTitik_() + ' bulan ' + dokTitik_() + ' tahun ' + dokTitik_();
  }
  var s = dokBersih_(v);
  return 'Pada hari ini ' + dokNamaHari_(v) + ', tanggal ' + dokTerbilang_(t.hari) + ' bulan ' + dokNamaBulan_(t.bulan) +
    ' tahun ' + dokTerbilang_(t.tahun) + ' (' + s.slice(8, 10) + '-' + s.slice(5, 7) + '-' + s.slice(0, 4) + ')';
}

// ---------------------------------------------------------------------------
// Penomoran
// ---------------------------------------------------------------------------

/**
 * Nomor berikutnya untuk sebuah format. {seq} = urutan 3 digit, {romawi} = bulan, {tahun}.
 * Urutan = 1 + urutan terbesar di antara nomorAda yang cocok dengan format dan tahun yang sama
 * (lubang tidak diisi ulang). Format kosong = dokumen tidak bernomor.
 */
function dokNomorBerikut(format, nomorAda, tahun, bulan) {
  format = dokBersih_(format);
  if (!format) return '';
  var adaSeq = false;
  var pola = format.split(/(\{seq\}|\{romawi\}|\{tahun\})/).map(function (bagian) {
    if (bagian === '{seq}') {
      var p = adaSeq ? '\\d+' : '(\\d+)';
      adaSeq = true;
      return p;
    }
    if (bagian === '{romawi}') return '[IVX]+';
    if (bagian === '{tahun}') return String(tahun);
    return bagian.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&');
  }).join('');
  var cocok = new RegExp('^' + pola + '$');
  var terbesar = 0;
  (nomorAda || []).forEach(function (nomor) {
    var m = adaSeq && cocok.exec(dokBersih_(nomor));
    if (m) terbesar = Math.max(terbesar, parseInt(m[1], 10));
  });
  var seq = String(terbesar + 1);
  while (seq.length < 3) seq = '0' + seq;
  return format.split('{seq}').join(seq).split('{romawi}').join(dokRomawi_(bulan)).split('{tahun}').join(String(tahun));
}

// ---------------------------------------------------------------------------
// Bahan bersama dokumen
// ---------------------------------------------------------------------------

function dokPar_(teks, rata, tebal) {
  var b = { tipe: 'paragraf', teks: teks };
  if (rata) b.rata = rata;
  if (tebal) b.tebal = true;
  return b;
}

function dokDaftar_(butir, bernomor) {
  return { tipe: 'daftar', butir: butir, bernomor: bernomor !== false };
}

/** Dua paragraf tengah tebal: 'Pasal n' dan judul pasal. Nomor pasal dihitung dari yang sudah ada. */
function dokPasal_(blok, judulPasal) {
  var n = blok.filter(function (b) { return b.tipe === 'paragraf' && /^Pasal \d+$/.test(b.teks); }).length + 1;
  blok.push(dokPar_('Pasal ' + n, 'tengah', true));
  blok.push(dokPar_(judulPasal, 'tengah', true));
}

/** 'Nama, NIP x, jabatan'; NIP dilewati bila kosong. */
function dokOrang_(o) {
  return o.nama + (o.nip ? ', NIP ' + o.nip : '') + ', ' + o.jabatan;
}

function dokDasarBawaan_(jenisDok, skema) {
  var pinjamPakai = [
    'Peraturan Pemerintah Nomor 27 Tahun 2014 sebagaimana telah diubah dengan Peraturan Pemerintah Nomor 28 Tahun 2020, Pasal 30.',
    'Peraturan Menteri Dalam Negeri Nomor 19 Tahun 2016, Pasal 152 sampai dengan Pasal 168.',
    'Peraturan Daerah Kabupaten Banjar Nomor 6 Tahun 2020, Pasal 48 dan Pasal 49.',
    'Peraturan Bupati Banjar Nomor 37 Tahun 2017.'
  ];
  var sementara = [
    'Peraturan Pemerintah Nomor 27 Tahun 2014, Pasal 19 ayat (2).',
    'Peraturan Menteri Dalam Negeri Nomor 19 Tahun 2016, Pasal 61 sampai dengan Pasal 67.',
    'Peraturan Daerah Kabupaten Banjar Nomor 6 Tahun 2020, Pasal 29 ayat (1) huruf c.',
    'Peraturan Bupati Banjar Nomor 4 Tahun 2024, Pasal 15.'
  ];
  var penempatan = [
    'Tugas Badan Penanggulangan Bencana Daerah Kabupaten Banjar dalam penyelenggaraan penanggulangan bencana di wilayah Kabupaten Banjar.'
  ];
  if (jenisDok === 'PERJANJIAN_PINJAM_PAKAI') return pinjamPakai;
  if (jenisDok === 'KESEPAKATAN_PENGGUNAAN_SEMENTARA') return sementara;
  if (jenisDok === 'BA_PENEMPATAN' || jenisDok === 'SURAT_PERNYATAAN') return penempatan;
  if (skema === SIPAKAT.SKEMA.PINJAM_PAKAI) return pinjamPakai;
  if (skema === SIPAKAT.SKEMA.PENGGUNAAN_SEMENTARA) return sementara;
  if (skema === SIPAKAT.SKEMA.PENEMPATAN) return penempatan;
  return [];
}

/** Urutan sumber: data.dasar, lalu dasarHukumUntukDokumen() bila ada, lalu daftar bawaan. */
function dokDasar_(jenisDok, data, skema) {
  var dari = data.dasar;
  if (!(dari && dari.length) && typeof dasarHukumUntukDokumen === 'function') dari = dasarHukumUntukDokumen(jenisDok);
  dari = (dari || []).map(dokBersih_).filter(String);
  return dari.length ? dari : dokDasarBawaan_(jenisDok, skema);
}

/** Blok 'Dasar:' + daftar bernomor; kosong bila tidak ada butir. */
function dokBlokDasar_(k) {
  return k.dasar.length ? [dokPar_('Dasar:', '', true), dokDaftar_(k.dasar)] : [];
}

/**
 * Baris tabel barang: [no, nama, merk/tipe, jumlah, satuan, kondisi].
 * kolomJumlah = kolom jumlah menurut prioritas; kolom pertama yang terisi (> 0) pada salah satu barang
 * dipakai, dan barang yang nilainya 0 di kolom itu tidak dicantumkan.
 */
function dokBarisBarang_(items, kolomJumlah, kolomKondisi) {
  var pakai = '';
  kolomJumlah.forEach(function (kolom) {
    if (!pakai && items.some(function (it) { return dokAngka_(it[kolom]) > 0; })) pakai = kolom;
  });
  var baris = items.filter(function (it) { return !pakai || dokAngka_(it[pakai]) > 0; }).map(function (it, i) {
    var kondisi = '';
    kolomKondisi.forEach(function (kolom) { kondisi = kondisi || dokBersih_(it[kolom]); });
    return [String(i + 1), dokT_(it.nama_barang), dokT_(dokBersih_(it.merk) + ' ' + dokBersih_(it.tipe)),
      pakai ? String(dokAngka_(it[pakai])) : dokTitik_(), dokT_(it.satuan), dokT_(kondisi)];
  });
  var t = dokTitik_();
  return baris.length ? baris : [['1', t, t, t, t, t]];
}

function dokTabelBarang_(k, kolomJumlah, kolomKondisi, kepalaKondisi) {
  return {
    tipe: 'tabel',
    kepala: ['No', 'Nama Barang', 'Merk/Tipe', 'Jumlah', 'Satuan', kepalaKondisi || 'Kondisi'],
    baris: dokBarisBarang_(k.items, kolomJumlah, kolomKondisi)
  };
}

/** Semua bahan yang dipakai lebih dari satu dokumen, sudah berbentuk teks siap cetak. */
function dokKonteks_(jenisDok, data) {
  var p = data.pinjam || {};
  var s = data.pengaturan || {};
  var penempatan = p.skema === SIPAKAT.SKEMA.PENEMPATAN || jenisDok === 'BA_PENEMPATAN' || jenisDok === 'SURAT_PERNYATAAN';
  var bpbd = dokBersih_(s.NAMA_INSTANSI) || 'Badan Penanggulangan Bencana Daerah Kabupaten Banjar';
  var mulai = dokTanggal_(p.tanggal_mulai), selesai = dokTanggal_(p.tanggal_selesai);
  var lamaHari = mulai && selesai ? selisihHari_(dokBersih_(p.tanggal_mulai), dokBersih_(p.tanggal_selesai)) + 1 : 0;
  var pokok = dokDaftarUntukSkema(p.skema)[0];
  var rujukan = data.rujukan || {};
  var labelRujukan = SIPAKAT.JENIS_DOK[rujukan.jenis_dok || pokok] || 'dokumen pokok';
  var kejadian = dokBersih_(p.jenis_kejadian);

  function petugas(namaTercatat) {
    var nama = dokBersih_(namaTercatat), bawaan = dokBersih_(s.NAMA_PETUGAS_BPBD);
    // NIP dan jabatan di PENGATURAN hanya milik petugas bawaan; untuk nama lain dibiarkan diisi tangan.
    if (nama && nama !== bawaan) return { nama: nama, nip: dokTitik_(), jabatan: dokTitik_() };
    return { nama: dokT_(bawaan), nip: dokT_(s.NIP_PETUGAS_BPBD), jabatan: dokT_(s.JABATAN_PETUGAS_BPBD) };
  }

  return {
    jenisDok: jenisDok,
    p: p,
    items: data.items || [],
    penempatan: penempatan,
    bpbd: bpbd,
    nomor: dokT_(data.nomor),
    tanggal: dokBersih_(data.tanggal),
    pembuka: dokPembuka_(data.tanggal),
    dasar: dokDasar_(jenisDok, data, p.skema),
    rujukan: labelRujukan + ' Nomor ' + dokT_(rujukan.nomor) + ' tanggal ' + dokTanggalPanjang_(rujukan.tanggal),
    labelRujukan: labelRujukan,
    instansi: dokT_(p.instansi_peminjam),
    // Pihak penerima penempatan sering bukan ASN: NIP kosong tidak dicetak sama sekali.
    pj: { nama: dokT_(p.nama_pj), jabatan: dokT_(p.jabatan_pj), nip: penempatan ? dokBersih_(p.nip_pj) : dokT_(p.nip_pj) },
    pengelola: {
      nama: dokT_(s.NAMA_PENGELOLA_BARANG), nip: dokT_(s.NIP_PENGELOLA_BARANG),
      jabatan: dokBersih_(s.JABATAN_PENGELOLA_BARANG) || 'Sekretaris Daerah Kabupaten Banjar selaku Pengelola Barang Milik Daerah'
    },
    kalak: {
      nama: dokT_(s.NAMA_KEPALA_PELAKSANA), nip: dokT_(s.NIP_KEPALA_PELAKSANA),
      jabatan: 'Kepala Pelaksana ' + bpbd + ' selaku Pengguna Barang'
    },
    petugasSerah: petugas(p.petugas_serah),
    petugasTerima: petugas(p.petugas_terima),
    maksud: dokT_(p.keperluan) + (kejadian ? ' (' + kejadian + ')' : ''),
    lokasi: dokT_(p.lokasi_penggunaan) + ', Kecamatan ' + dokT_(p.kecamatan),
    mulai: dokTanggalPanjang_(p.tanggal_mulai),
    selesai: dokTanggalPanjang_(p.tanggal_selesai),
    lama: lamaHari > 0 ? dokAngkaKata_(lamaHari) : dokTitik_(),
    permohonan: 'surat Nomor ' + dokT_(p.nomor_surat_permohonan) + ' tanggal ' + dokTanggalPanjang_(p.tanggal_surat_permohonan)
  };
}

function dokTtd_(pihak) {
  return { tipe: 'ttd', pihak: pihak };
}

function dokPihak_(sebutan, orang) {
  return { sebutan: sebutan, nama: orang.nama, jabatan: orang.jabatan, nip: orang.nip };
}

/**
 * Bila kejadian (serah terima, pengembalian) dicatat pada tanggal lain daripada tanggal dokumen,
 * tanggal kejadian disebut apa adanya. Dokumen sendiri tidak pernah bertanggal mundur.
 */
function dokCatatanTanggal_(k, tanggalKejadian, namaKejadian) {
  if (!dokTanggal_(tanggalKejadian) || dokBersih_(tanggalKejadian).slice(0, 10) === k.tanggal.slice(0, 10)) return [];
  return [dokPar_(namaKejadian + ' dilaksanakan pada tanggal ' + dokTanggalPanjang_(tanggalKejadian) +
    '. Berita Acara ini dibuat pada tanggal ' + dokTanggalPanjang_(k.tanggal) + ' untuk mencatatnya.')];
}

// ---------------------------------------------------------------------------
// Enam dokumen
// ---------------------------------------------------------------------------

function dokIsiPerjanjian_(k) {
  var b = [
    { tipe: 'judul', teks: 'PERJANJIAN PINJAM PAKAI BARANG MILIK DAERAH' },
    dokPar_('antara Pemerintah Kabupaten Banjar dan ' + k.instansi, 'tengah'),
    dokPar_('Nomor: ' + k.nomor, 'tengah'),
    dokPar_(k.pembuka + ', bertempat di ' + dokTitik_() + ', yang bertanda tangan di bawah ini:'),
    dokDaftar_([
      dokOrang_(k.pengelola) + ', bertindak untuk dan atas nama Pemerintah Kabupaten Banjar, selanjutnya disebut PIHAK PERTAMA.',
      dokOrang_(k.pj) + ', bertindak untuk dan atas nama ' + k.instansi + ', selanjutnya disebut PIHAK KEDUA.'
    ]),
    dokPar_('PIHAK PERTAMA dan PIHAK KEDUA, selanjutnya bersama-sama disebut PARA PIHAK, menerangkan hal-hal sebagai berikut.')
  ].concat(dokBlokDasar_(k));
  b.push(dokPar_('Perjanjian ini dibuat berdasarkan persetujuan Bupati Banjar Nomor ' + dokTitik_() + ' tanggal ' + dokTitik_() +
    ', atas permohonan PIHAK KEDUA dengan ' + k.permohonan + '. PARA PIHAK sepakat mengikatkan diri dalam Perjanjian Pinjam Pakai Barang Milik Daerah dengan ketentuan sebagai berikut.'));

  dokPasal_(b, 'OBJEK PINJAM PAKAI');
  b.push(dokPar_('PIHAK PERTAMA meminjamkan kepada PIHAK KEDUA, dan PIHAK KEDUA menerima dari PIHAK PERTAMA, Barang Milik Daerah Pemerintah Kabupaten Banjar yang berada pada ' +
    k.bpbd + ' selaku Pengguna Barang, dengan jenis dan jumlah sebagai berikut:'));
  b.push(dokTabelBarang_(k, ['jumlah_disetujui', 'jumlah_diminta'], ['kondisi']));

  dokPasal_(b, 'MAKSUD DAN TUJUAN');
  b.push(dokDaftar_([
    'Pinjam pakai ini dimaksudkan untuk mendukung ' + k.maksud + ' di ' + k.lokasi + '.',
    'Objek pinjam pakai hanya digunakan sesuai maksud dan tujuan tersebut.'
  ]));

  dokPasal_(b, 'JANGKA WAKTU');
  b.push(dokDaftar_([
    'Jangka waktu pinjam pakai adalah ' + k.lama + ' hari kalender, terhitung mulai tanggal ' + k.mulai + ' sampai dengan tanggal ' + k.selesai + '.',
    'Jangka waktu pinjam pakai paling lama 5 (lima) tahun dan dapat diperpanjang.',
    'Perpanjangan diajukan PIHAK KEDUA secara tertulis kepada PIHAK PERTAMA sebelum jangka waktu pinjam pakai berakhir.'
  ]));

  dokPasal_(b, 'HAK DAN KEWAJIBAN');
  b.push(dokPar_('PIHAK PERTAMA berhak menerima kembali objek pinjam pakai pada saat Perjanjian berakhir, dan wajib menyerahkan objek pinjam pakai kepada PIHAK KEDUA yang dituangkan dalam Berita Acara Serah Terima.'));
  b.push(dokPar_('PIHAK KEDUA berhak menggunakan objek pinjam pakai selama jangka waktu pinjam pakai sesuai maksud dan tujuan Perjanjian ini.'));
  b.push(dokPar_('PIHAK KEDUA wajib:'));
  b.push(dokDaftar_([
    'menanggung seluruh biaya operasional dan pemeliharaan objek pinjam pakai selama jangka waktu pinjam pakai;',
    'menjaga dan mengamankan objek pinjam pakai;',
    'tidak mengalihkan objek pinjam pakai kepada pihak lain dalam bentuk apa pun;',
    'tidak melakukan pemanfaatan atas objek pinjam pakai;',
    'segera melaporkan secara tertulis kepada PIHAK PERTAMA melalui ' + k.bpbd + ' setiap kerusakan atau kehilangan objek pinjam pakai;',
    'mengembalikan objek pinjam pakai pada saat Perjanjian berakhir dalam kondisi sebagaimana saat diserahkan, yang dituangkan dalam Berita Acara Pengembalian.'
  ]));

  dokPasal_(b, 'TANGGUNG JAWAB ATAS KERUSAKAN DAN KEHILANGAN');
  b.push(dokDaftar_([
    'PIHAK KEDUA bertanggung jawab atas kerusakan dan kehilangan objek pinjam pakai selama objek berada dalam penguasaannya.',
    'Kerusakan dan kehilangan tersebut diselesaikan sesuai ketentuan peraturan perundang-undangan mengenai tuntutan ganti kerugian daerah.'
  ]));

  dokPasal_(b, 'PENGAWASAN');
  b.push(dokPar_(k.bpbd + ' selaku Pengguna Barang mengawasi penggunaan objek pinjam pakai dan dapat memeriksa keberadaan serta kondisinya sewaktu-waktu. PIHAK KEDUA memberikan keterangan dan akses yang diperlukan untuk pemeriksaan itu.'));

  dokPasal_(b, 'BERAKHIRNYA PERJANJIAN');
  b.push(dokPar_('Perjanjian ini berakhir apabila:'));
  b.push(dokDaftar_([
    'jangka waktu pinjam pakai berakhir dan tidak diperpanjang;',
    'PIHAK KEDUA mengembalikan objek pinjam pakai sebelum jangka waktu berakhir;',
    'PIHAK KEDUA tidak memenuhi kewajiban dalam Perjanjian ini; atau',
    'objek pinjam pakai diperlukan untuk penanggulangan bencana di wilayah Kabupaten Banjar, dengan pemberitahuan tertulis dari PIHAK PERTAMA.'
  ]));
  b.push(dokPar_('Pada saat Perjanjian berakhir, PIHAK KEDUA mengembalikan objek pinjam pakai dan pengembaliannya dituangkan dalam Berita Acara Pengembalian.'));

  dokPasal_(b, 'PENYELESAIAN PERSELISIHAN');
  b.push(dokPar_('Perselisihan yang timbul dari pelaksanaan Perjanjian ini diselesaikan PARA PIHAK secara musyawarah untuk mufakat.'));

  dokPasal_(b, 'PENUTUP');
  b.push(dokDaftar_([
    'Hal yang belum diatur dalam Perjanjian ini diatur kemudian oleh PARA PIHAK dalam adendum yang menjadi bagian tidak terpisahkan dari Perjanjian ini.',
    'Perjanjian ini dibuat dalam rangkap 2 (dua), masing-masing mempunyai kekuatan hukum yang sama, dan ditandatangani PARA PIHAK pada hari dan tanggal tersebut di atas.'
  ]));
  b.push(dokTtd_([dokPihak_('PIHAK PERTAMA', k.pengelola), dokPihak_('PIHAK KEDUA', k.pj), dokPihak_('Mengetahui', k.kalak)]));
  return b;
}

function dokIsiKesepakatan_(k) {
  var b = [
    { tipe: 'judul', teks: 'KESEPAKATAN PENGGUNAAN SEMENTARA BARANG MILIK DAERAH' },
    dokPar_('antara ' + k.bpbd + ' dan ' + k.instansi, 'tengah'),
    dokPar_('Nomor: ' + k.nomor, 'tengah'),
    dokPar_(k.pembuka + ', yang bertanda tangan di bawah ini:'),
    dokDaftar_([
      k.kalak.nama + ', NIP ' + k.kalak.nip + ', ' + k.kalak.jabatan + ', selanjutnya disebut PIHAK PERTAMA.',
      dokOrang_(k.pj) + ', bertindak untuk dan atas nama ' + k.instansi + ' selaku pihak yang menggunakan sementara, selanjutnya disebut PIHAK KEDUA.'
    ])
  ].concat(dokBlokDasar_(k));
  b.push(dokPar_('Atas permohonan PIHAK KEDUA dengan ' + k.permohonan + ', kedua pihak sepakat atas penggunaan sementara Barang Milik Daerah dengan ketentuan sebagai berikut.'));

  dokPasal_(b, 'OBJEK PENGGUNAAN SEMENTARA');
  b.push(dokPar_('PIHAK PERTAMA menyerahkan untuk digunakan sementara oleh PIHAK KEDUA barang sebagai berikut:'));
  b.push(dokTabelBarang_(k, ['jumlah_disetujui', 'jumlah_diminta'], ['kondisi']));
  b.push(dokPar_('Barang tersebut tetap tercatat sebagai Barang Milik Daerah pada ' + k.bpbd + ' selaku Pengguna Barang. Penggunaan sementara tidak mengubah status penggunaan dan pencatatannya.'));

  dokPasal_(b, 'MAKSUD DAN JANGKA WAKTU');
  b.push(dokDaftar_([
    'Barang digunakan PIHAK KEDUA untuk ' + k.maksud + ' di ' + k.lokasi + '.',
    'Jangka waktu penggunaan sementara adalah ' + k.lama + ' hari kalender, terhitung mulai tanggal ' + k.mulai + ' sampai dengan tanggal ' + k.selesai + '.',
    'Perpanjangan diajukan PIHAK KEDUA secara tertulis kepada PIHAK PERTAMA sebelum jangka waktu berakhir.'
  ]));

  dokPasal_(b, 'KEWAJIBAN PIHAK KEDUA');
  b.push(dokDaftar_([
    'menanggung biaya operasional dan pemeliharaan barang selama jangka waktu penggunaan sementara;',
    'menjaga dan mengamankan barang, serta tidak mengalihkan barang kepada pihak lain;',
    'segera melaporkan kepada PIHAK PERTAMA setiap kerusakan atau kehilangan barang;',
    'mengembalikan barang pada saat jangka waktu berakhir dalam kondisi sebagaimana saat diserahkan.'
  ]));

  dokPasal_(b, 'KERUSAKAN, KEHILANGAN, DAN PENGAWASAN');
  b.push(dokDaftar_([
    'Kerusakan dan kehilangan barang selama penggunaan sementara menjadi tanggung jawab PIHAK KEDUA dan diselesaikan sesuai ketentuan peraturan perundang-undangan mengenai tuntutan ganti kerugian daerah.',
    'PIHAK PERTAMA dapat memeriksa keberadaan dan kondisi barang sewaktu-waktu.'
  ]));

  dokPasal_(b, 'SERAH TERIMA, BERAKHIRNYA KESEPAKATAN, DAN PENUTUP');
  b.push(dokDaftar_([
    'Penyerahan barang dituangkan dalam Berita Acara Serah Terima dan pengembaliannya dalam Berita Acara Pengembalian.',
    'Kesepakatan ini berakhir pada saat jangka waktu berakhir, barang dikembalikan lebih awal, atau barang diperlukan PIHAK PERTAMA untuk penanggulangan bencana.',
    'Perbedaan pendapat dalam pelaksanaan Kesepakatan ini diselesaikan kedua pihak secara musyawarah.',
    'Kesepakatan ini dibuat dalam rangkap 2 (dua) dan ditandatangani kedua pihak pada hari dan tanggal tersebut di atas.'
  ]));
  b.push(dokTtd_([dokPihak_('PIHAK PERTAMA', k.kalak), dokPihak_('PIHAK KEDUA', k.pj)]));
  return b;
}

function dokIsiBast_(k) {
  var b = [
    { tipe: 'judul', teks: 'BERITA ACARA SERAH TERIMA BARANG MILIK DAERAH' },
    dokPar_('Nomor: ' + k.nomor, 'tengah'),
    dokPar_(k.pembuka + ', yang bertanda tangan di bawah ini:'),
    dokDaftar_([
      dokOrang_(k.petugasSerah) + ', bertindak untuk dan atas nama ' + k.bpbd + ', selanjutnya disebut PIHAK PERTAMA.',
      dokOrang_(k.pj) + ', bertindak untuk dan atas nama ' + k.instansi + ', selanjutnya disebut PIHAK KEDUA.'
    ])
  ].concat(dokBlokDasar_(k));
  b.push(dokPar_('Berdasarkan ' + k.rujukan + ', PIHAK PERTAMA menyerahkan kepada PIHAK KEDUA, dan PIHAK KEDUA menerima dari PIHAK PERTAMA, barang sebagai berikut:'));
  b.push(dokTabelBarang_(k, ['jumlah_serah', 'jumlah_disetujui'], ['kondisi_serah', 'kondisi'], 'Kondisi Saat Diserahkan'));
  b = b.concat(dokCatatanTanggal_(k, k.p.tanggal_serah, 'Serah terima barang'));
  b.push(dokDaftar_([
    'Barang digunakan untuk ' + k.maksud + ' di ' + k.lokasi + ', sampai dengan tanggal ' + k.selesai + '.',
    'Sejak serah terima, PIHAK KEDUA bertanggung jawab atas barang tersebut sesuai ' + k.labelRujukan + ' yang dirujuk.',
    'Pada saat jangka waktu berakhir, PIHAK KEDUA mengembalikan barang dan pengembaliannya dituangkan dalam Berita Acara Pengembalian.'
  ]));
  b.push(dokPar_('Demikian Berita Acara ini dibuat dalam rangkap 2 (dua) dan ditandatangani kedua pihak untuk dipergunakan sebagaimana mestinya.'));
  b.push(dokTtd_([dokPihak_('PIHAK PERTAMA', k.petugasSerah), dokPihak_('PIHAK KEDUA', k.pj), dokPihak_('Mengetahui', k.kalak)]));
  return b;
}

function dokIsiBaPenempatan_(k) {
  var b = [
    { tipe: 'judul', teks: 'BERITA ACARA PENEMPATAN DUKUNGAN OPERASIONAL PERALATAN' },
    dokPar_('Nomor: ' + k.nomor, 'tengah'),
    dokPar_(k.pembuka + ', yang bertanda tangan di bawah ini:'),
    dokDaftar_([
      dokOrang_(k.petugasSerah) + ', petugas ' + k.bpbd + ' yang bertanggung jawab atas peralatan, selanjutnya disebut PIHAK PERTAMA.',
      dokOrang_(k.pj) + ', bertindak untuk dan atas nama ' + k.instansi + ' selaku pihak penerima dukungan, selanjutnya disebut PIHAK KEDUA.'
    ])
  ].concat(dokBlokDasar_(k));
  b.push(dokPar_('Atas permohonan PIHAK KEDUA dengan ' + k.permohonan + ', PIHAK PERTAMA menempatkan peralatan sebagai berikut:'));
  b.push(dokTabelBarang_(k, ['jumlah_serah', 'jumlah_disetujui'], ['kondisi_serah', 'kondisi']));
  b = b.concat(dokCatatanTanggal_(k, k.p.tanggal_serah, 'Penempatan peralatan'));
  b.push(dokPar_('Penempatan dilaksanakan dengan ketentuan sebagai berikut:'));
  b.push(dokDaftar_([
    'Peralatan ditempatkan di ' + k.lokasi + ', untuk mendukung ' + k.maksud + ', mulai tanggal ' + k.mulai + ' sampai dengan tanggal ' + k.selesai + '.',
    'Penempatan ini bukan pinjam pakai Barang Milik Daerah. Peralatan tetap merupakan Barang Milik Daerah dalam penguasaan ' + k.bpbd + ' dan tidak beralih kepada PIHAK KEDUA.',
    'Peralatan dioperasikan dan diawasi petugas BPBD Kabupaten Banjar.',
    'PIHAK KEDUA menyediakan tempat yang aman bagi peralatan dan petugas selama penempatan.',
    'PIHAK KEDUA tidak memindahkan atau mengoperasikan peralatan tanpa petugas BPBD Kabupaten Banjar.',
    'PIHAK KEDUA segera melaporkan kepada petugas BPBD Kabupaten Banjar setiap gangguan, kerusakan, atau kehilangan peralatan.',
    'PIHAK PERTAMA dapat menarik peralatan sebelum masa penempatan berakhir apabila peralatan diperlukan untuk penanggulangan bencana di tempat lain.',
    'Berakhirnya penempatan dituangkan dalam Berita Acara Pengembalian.'
  ]));
  b.push(dokPar_('Demikian Berita Acara ini dibuat dalam rangkap 2 (dua) dan ditandatangani kedua pihak untuk dipergunakan sebagaimana mestinya.'));
  b.push(dokTtd_([dokPihak_('PIHAK PERTAMA', k.petugasSerah), dokPihak_('PIHAK KEDUA', k.pj), dokPihak_('Mengetahui', k.kalak)]));
  return b;
}

function dokIsiSuratPernyataan_(k) {
  return [
    { tipe: 'judul', teks: 'SURAT PERNYATAAN PENERIMA DUKUNGAN OPERASIONAL PERALATAN' },
    dokPar_('Yang bertanda tangan di bawah ini:'),
    dokDaftar_(['Nama: ' + k.pj.nama, 'Jabatan: ' + k.pj.jabatan, 'Bertindak atas nama: ' + k.instansi], false),
    dokPar_('sehubungan dengan penempatan dukungan operasional peralatan oleh ' + k.bpbd + ' di ' + k.lokasi + ', untuk mendukung ' +
      k.maksud + ', mulai tanggal ' + k.mulai + ' sampai dengan tanggal ' + k.selesai + ', berupa:'),
    dokTabelBarang_(k, ['jumlah_serah', 'jumlah_disetujui', 'jumlah_diminta'], ['kondisi_serah', 'kondisi']),
    dokPar_('dengan ini menyatakan bahwa:'),
    dokDaftar_([
      'Saya memahami bahwa penempatan ini bukan pinjam pakai Barang Milik Daerah dan peralatan tetap merupakan Barang Milik Daerah dalam penguasaan ' + k.bpbd + '.',
      'Saya memahami bahwa peralatan dioperasikan dan diawasi petugas BPBD Kabupaten Banjar.',
      'Saya bersedia menyediakan tempat yang aman bagi peralatan dan petugas selama penempatan.',
      'Saya tidak memindahkan atau mengoperasikan peralatan tanpa petugas BPBD Kabupaten Banjar, dan tidak membiarkan orang lain melakukannya.',
      'Saya segera melaporkan kepada petugas BPBD Kabupaten Banjar setiap gangguan, kerusakan, atau kehilangan peralatan.'
    ]),
    dokPar_('Demikian surat pernyataan ini saya buat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.'),
    dokPar_(dokTitik_() + ', ' + dokTanggalPanjang_(k.tanggal)),
    dokTtd_([dokPihak_('Yang membuat pernyataan', k.pj)])
  ];
}

function dokIsiBaPengembalian_(k) {
  var adaSerah = k.items.some(function (it) { return dokAngka_(it.jumlah_serah) > 0; });
  var rusak = 0, hilang = 0, belum = 0;
  var baris = k.items.filter(function (it) { return !adaSerah || dokAngka_(it.jumlah_serah) > 0; }).map(function (it, i) {
    var serah = dokAngka_(it.jumlah_serah), kembali = dokAngka_(it.jumlah_kembali);
    rusak += dokAngka_(it.jumlah_rusak);
    hilang += dokAngka_(it.jumlah_hilang);
    belum += Math.max(0, serah - kembali - dokAngka_(it.jumlah_hilang));
    return [String(i + 1), dokT_(it.nama_barang), dokT_(it.satuan), String(serah), String(kembali), dokT_(it.kondisi_kembali),
      String(dokAngka_(it.jumlah_rusak)), String(dokAngka_(it.jumlah_hilang))];
  });
  var t = dokTitik_();
  if (!baris.length) baris = [['1', t, t, t, t, t, t, t]];

  var b = [
    { tipe: 'judul', teks: 'BERITA ACARA PENGEMBALIAN PERALATAN' },
    dokPar_('Nomor: ' + k.nomor, 'tengah'),
    dokPar_(k.pembuka + ', yang bertanda tangan di bawah ini:'),
    dokDaftar_([
      dokOrang_(k.petugasTerima) + ', bertindak untuk dan atas nama ' + k.bpbd + ', selanjutnya disebut PIHAK PERTAMA.',
      dokOrang_(k.pj) + ', bertindak untuk dan atas nama ' + k.instansi + ', selanjutnya disebut PIHAK KEDUA.'
    ])
  ].concat(dokBlokDasar_(k));
  b.push(dokPar_(k.penempatan
    ? 'PIHAK PERTAMA menarik kembali peralatan yang ditempatkan di ' + k.lokasi + ' berdasarkan ' + k.rujukan + ', disaksikan PIHAK KEDUA, dengan rincian sebagai berikut:'
    : 'PIHAK KEDUA mengembalikan kepada PIHAK PERTAMA, dan PIHAK PERTAMA menerima kembali dari PIHAK KEDUA, barang yang diserahkan berdasarkan ' + k.rujukan + ', dengan rincian sebagai berikut:'));
  b.push({
    tipe: 'tabel',
    kepala: ['No', 'Nama Barang', 'Satuan', 'Diserahkan', 'Kembali', 'Kondisi Kembali', 'Rusak', 'Hilang'],
    baris: baris
  });
  b = b.concat(dokCatatanTanggal_(k, k.p.tanggal_kembali, 'Pengembalian barang'));

  var penutup = [];
  if (rusak || hilang) {
    penutup.push('Tercatat barang rusak sebanyak ' + dokAngkaKata_(rusak) + ' unit dan barang hilang sebanyak ' + dokAngkaKata_(hilang) + ' unit. ' +
      (k.penempatan
        ? 'Hal tersebut dicatat dan ditindaklanjuti ' + k.bpbd + ' sesuai ketentuan pengelolaan Barang Milik Daerah.'
        : 'Penyelesaiannya ditindaklanjuti sesuai ' + k.labelRujukan + ' yang dirujuk dan ketentuan peraturan perundang-undangan mengenai tuntutan ganti kerugian daerah.'));
  }
  if (belum) {
    penutup.push('Barang yang belum dikembalikan sebanyak ' + dokAngkaKata_(belum) + ' unit ' +
      (k.penempatan ? 'masih berada di lokasi penempatan' : 'tetap menjadi tanggung jawab PIHAK KEDUA') +
      ' dan pengembaliannya dituangkan dalam Berita Acara Pengembalian berikutnya.');
  }
  if (!penutup.length) {
    penutup.push('Seluruh barang telah diterima kembali dan tidak ada yang tercatat rusak atau hilang, sehingga tidak ada tindak lanjut.');
  }
  b.push(dokPar_('Tindak lanjut:'));
  b.push(dokDaftar_(penutup));
  b.push(dokPar_('Demikian Berita Acara ini dibuat dalam rangkap 2 (dua) dan ditandatangani kedua pihak untuk dipergunakan sebagaimana mestinya.'));
  b.push(dokTtd_([dokPihak_('PIHAK PERTAMA', k.petugasTerima), dokPihak_('PIHAK KEDUA', k.pj), dokPihak_('Mengetahui', k.kalak)]));
  return b;
}

/** Isi dokumen siap cetak. Lihat kepala file untuk bentuk data dan blok. */
function dokIsi(jenisDok, data) {
  var pembuat = {
    PERJANJIAN_PINJAM_PAKAI: dokIsiPerjanjian_,
    KESEPAKATAN_PENGGUNAAN_SEMENTARA: dokIsiKesepakatan_,
    BAST: dokIsiBast_,
    BA_PENEMPATAN: dokIsiBaPenempatan_,
    SURAT_PERNYATAAN: dokIsiSuratPernyataan_,
    BA_PENGEMBALIAN: dokIsiBaPengembalian_
  };
  if (!Object.prototype.hasOwnProperty.call(pembuat, jenisDok)) throw new Error('Jenis dokumen tidak dikenal: ' + jenisDok);
  data = data || {};
  var blok = pembuat[jenisDok](dokKonteks_(jenisDok, data));
  return { judul: blok[0].teks, nomor: jenisDok === 'SURAT_PERNYATAAN' ? '' : dokBersih_(data.nomor), blok: blok };
}

/** Isi satu kotak tanda tangan, dipakai dokTeksPolos dan penulis Google Docs. */
function dokTtdTeks_(pihak) {
  return [pihak.sebutan, pihak.jabatan, '', '', '', pihak.nama].concat(pihak.nip ? ['NIP. ' + pihak.nip] : []).join('\n');
}

/** Teks polos dokumen untuk tes dan pratinjau. Sel tabel dipisah tab, satu baris tabel = satu baris teks. */
function dokTeksPolos(dok) {
  return (dok.blok || []).map(function (b) {
    if (b.tipe === 'daftar') {
      return b.butir.map(function (butir, i) { return (b.bernomor ? (i + 1) + '. ' : '') + butir; }).join('\n');
    }
    if (b.tipe === 'tabel') {
      return [b.kepala].concat(b.baris).map(function (baris) { return baris.map(dokBersih_).join('\t'); }).join('\n');
    }
    if (b.tipe === 'ttd') return b.pihak.map(dokTtdTeks_).join('\n\n');
    return b.teks;
  }).join('\n\n');
}
