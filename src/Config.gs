/**
 * SIPAKAT BPBD Banjar — konstanta & penjaga akses.
 * Satu-satunya tempat konstanta. File lain DILARANG menulis ulang nilai di sini.
 * Urutan HEADERS = urutan kolom di Sheet. Kolom baru SELALU ditambah di AKHIR daftar.
 */
var SIPAKAT = {
  VERSI: '2.0.0',
  VERSI_SKEMA: '3',
  TZ: 'Asia/Makassar',
  NAMA: 'SIPAKAT BPBD Banjar',
  KEPANJANGAN: 'Sistem Pemantauan Alat Kebencanaan Terpadu',

  SHEETS: {
    ASET: 'ASET',
    LOKASI: 'LOKASI',
    PAKET: 'PAKET',
    PAKET_ITEM: 'PAKET_ITEM',
    PEMINJAMAN: 'PEMINJAMAN',
    PINJAM_ITEM: 'PINJAM_ITEM',
    PERPANJANGAN: 'PERPANJANGAN',
    DOKUMEN: 'DOKUMEN',
    LOG: 'LOG',
    PENGATURAN: 'PENGATURAN'
  },

  HEADERS: {
    ASET: ['id', 'kode_barang', 'nama_barang', 'kategori', 'jenis', 'merk', 'tipe', 'satuan', 'jumlah',
      'kondisi', 'lokasi_id', 'sumber_dana', 'tahun_perolehan', 'dapat_dipinjam', 'kritis_karhutla',
      'cadangan_siaga', 'foto_url', 'keterangan', 'dibuat', 'diubah'],
    LOKASI: ['id', 'nama_lokasi', 'jenis_lokasi', 'kecamatan', 'desa', 'alamat', 'lat', 'lng', 'publik',
      'keterangan', 'dibuat', 'diubah'],
    PAKET: ['id', 'nama_paket', 'kategori', 'deskripsi', 'aktif', 'dibuat', 'diubah'],
    PAKET_ITEM: ['id', 'paket_id', 'aset_id', 'jumlah'],
    PEMINJAMAN: ['id', 'kode_tiket', 'pin_hash', 'sumber', 'status', 'skema', 'kategori_peminjam',
      'instansi_peminjam', 'nama_pj', 'jabatan_pj', 'nip_pj', 'telepon', 'email', 'keperluan',
      'jenis_kejadian', 'lokasi_penggunaan', 'kecamatan', 'lat', 'lng', 'lokasi_id', 'tampil_peta',
      'tanggal_mulai', 'tanggal_selesai', 'tanggal_serah', 'tanggal_kembali', 'nomor_surat_permohonan',
      'tanggal_surat_permohonan', 'file_surat_url', 'file_scan_url', 'petugas_serah', 'petugas_terima',
      'abaikan_cadangan', 'alasan_tolak', 'catatan', 'tindak_lanjut', 'catatan_tindak_lanjut',
      'pengingat_terakhir', 'dibuat', 'diubah'],
    PINJAM_ITEM: ['id', 'pinjam_id', 'aset_id', 'nama_barang', 'satuan', 'jumlah_diminta',
      'jumlah_disetujui', 'jumlah_serah', 'kondisi_serah', 'jumlah_kembali', 'kondisi_kembali',
      'jumlah_rusak', 'jumlah_hilang', 'catatan'],
    PERPANJANGAN: ['id', 'pinjam_id', 'tanggal_selesai_lama', 'tanggal_selesai_baru', 'alasan', 'status',
      'diajukan_oleh', 'catatan_putusan', 'dibuat', 'diputus'],
    DOKUMEN: ['id', 'pinjam_id', 'jenis_dok', 'nomor', 'tanggal', 'file_url', 'dibuat_oleh', 'dibuat'],
    LOG: ['waktu', 'pengguna', 'aksi', 'entitas', 'entitas_id', 'ringkasan'],
    PENGATURAN: ['kunci', 'nilai', 'keterangan']
  },

  ID_PREFIX: {
    ASET: 'AST', LOKASI: 'LOK', PAKET: 'PKT', PAKET_ITEM: 'PKI', PEMINJAMAN: 'PJM',
    PINJAM_ITEM: 'ITM', PERPANJANGAN: 'PPJ', DOKUMEN: 'DOK'
  },

  KONDISI: ['Baik', 'Rusak Ringan', 'Rusak Berat', 'Hilang'],
  /** Kondisi yang masih boleh dihitung sebagai stok & total unit peta. */
  KONDISI_LAYAK: ['Baik', 'Rusak Ringan'],

  KATEGORI_ASET: ['Karhutla', 'Banjir', 'SAR & Evakuasi', 'Pengungsian', 'Komunikasi', 'Kendaraan', 'Lainnya'],
  JENIS_LOKASI: ['Gudang', 'Kantor', 'Pos Lapangan', 'Titik Dukungan'],
  SUMBER_PERMOHONAN: { PORTAL: 'Portal', ADMIN: 'Admin', SCAN_BA: 'Scan BA' },
  JENIS_KEJADIAN: ['Karhutla', 'Banjir', 'Angin puting beliung', 'Tanah longsor', 'Kekeringan',
    'Kegiatan masyarakat', 'Latihan/simulasi', 'Lainnya'],

  /**
   * Tiga skema. Pinjam pakai HANYA antar-pemerintah (PP 27/2014 jo PP 28/2020 Ps 30(1);
   * Perda Banjar 6/2020 Ps 48(1)). OPD se-Pemkab Banjar = penggunaan sementara
   * (Permendagri 19/2016 Ps 61–67). Selain itu = penempatan dukungan operasional:
   * barang tetap dikuasai, dioperasikan, dan diawasi petugas BPBD.
   */
  SKEMA: {
    PINJAM_PAKAI: 'Pinjam Pakai',
    PENGGUNAAN_SEMENTARA: 'Penggunaan Sementara',
    PENEMPATAN: 'Penempatan Dukungan Operasional'
  },

  /** kunci -> { label, skema (kunci SKEMA) | '' bila tidak dilayani } */
  KATEGORI_PEMINJAM: {
    PUSAT: { label: 'Instansi pemerintah pusat (kementerian/lembaga, BNPB, Manggala Agni, TNI, Polri)', skema: 'PINJAM_PAKAI' },
    PEMDA_LAIN: { label: 'Pemerintah daerah lain (provinsi atau kabupaten/kota lain)', skema: 'PINJAM_PAKAI' },
    OPD_BANJAR: { label: 'Perangkat daerah Pemkab Banjar (dinas, badan, kecamatan, kelurahan)', skema: 'PENGGUNAAN_SEMENTARA' },
    DESA: { label: 'Pemerintah desa', skema: 'PENEMPATAN' },
    MASYARAKAT: { label: 'Kelompok masyarakat atau relawan (MPA, BPK/PMK, panitia kegiatan, yayasan)', skema: 'PENEMPATAN' },
    BADAN_USAHA: { label: 'Badan usaha/perusahaan', skema: '' }
  },

  STATUS: {
    DIAJUKAN: 'Diajukan',
    DIVERIFIKASI: 'Diverifikasi',
    DISETUJUI: 'Disetujui',
    DISERAHKAN: 'Diserahkan',
    KEMBALI_SEBAGIAN: 'Kembali Sebagian',
    SELESAI: 'Selesai',
    DITOLAK: 'Ditolak',
    DIBATALKAN: 'Dibatalkan'
  },
  /** status asal -> status tujuan yang sah */
  TRANSISI: {
    'Diajukan': ['Diverifikasi', 'Ditolak', 'Dibatalkan'],
    'Diverifikasi': ['Disetujui', 'Ditolak', 'Dibatalkan'],
    'Disetujui': ['Diserahkan', 'Dibatalkan'],
    'Diserahkan': ['Kembali Sebagian', 'Selesai'],
    'Kembali Sebagian': ['Kembali Sebagian', 'Selesai'],
    'Selesai': [], 'Ditolak': [], 'Dibatalkan': []
  },
  /** Status yang menahan stok. */
  STATUS_MENAHAN_STOK: ['Disetujui', 'Diserahkan', 'Kembali Sebagian'],
  /** Status ketika barang berada di luar gudang. */
  STATUS_DI_LUAR: ['Diserahkan', 'Kembali Sebagian'],
  STATUS_PERPANJANGAN: { DIAJUKAN: 'Diajukan', DISETUJUI: 'Disetujui', DITOLAK: 'Ditolak' },

  STATUS_SIAGA: ['Normal', 'Siaga Darurat', 'Tanggap Darurat'],
  /** Saat status ini aktif, cadangan_siaga aset kritis karhutla ditahan di gudang. */
  STATUS_SIAGA_AKTIF: ['Siaga Darurat', 'Tanggap Darurat'],

  JENIS_DOK: {
    PERJANJIAN_PINJAM_PAKAI: 'Perjanjian Pinjam Pakai',
    KESEPAKATAN_PENGGUNAAN_SEMENTARA: 'Kesepakatan Penggunaan Sementara',
    BAST: 'Berita Acara Serah Terima',
    BA_PENEMPATAN: 'Berita Acara Penempatan',
    SURAT_PERNYATAAN: 'Surat Pernyataan Penerima Dukungan',
    BA_PENGEMBALIAN: 'Berita Acara Pengembalian'
  },
  /** {seq} 3 digit, {romawi} bulan, {tahun}. Hanya PERJANJIAN yang sudah diresmikan pengguna. */
  FORMAT_NOMOR: {
    PERJANJIAN_PINJAM_PAKAI: 'PPK/BPBD-BJR/{seq}/{romawi}/{tahun}',
    KESEPAKATAN_PENGGUNAAN_SEMENTARA: '300.2.1/{seq}/KPS/KL/BPBD/{tahun}',
    BAST: '300.2.1/{seq}/BAST/KL/BPBD/{tahun}',
    BA_PENEMPATAN: '300.2.1/{seq}/BA-PNP/KL/BPBD/{tahun}',
    BA_PENGEMBALIAN: '300.2.1/{seq}/BA-PGB/KL/BPBD/{tahun}',
    SURAT_PERNYATAAN: ''
  },

  FOLDERS: {
    ROOT: 'SIPAKAT BPBD Banjar',
    BA_MASUK: '01_BA_Masuk',
    BA_DIPROSES: '02_BA_Diproses',
    BA_GAGAL: '03_BA_Gagal',
    DOKUMEN: '04_Dokumen_Peminjaman',
    FOTO_ASET: '05_Foto_Aset',
    EKSPOR: '06_Ekspor',
    SURAT_PERMOHONAN: '07_Surat_Permohonan'
  },

  PROP: {
    SPREADSHEET_ID: 'SPREADSHEET_ID',
    ADMIN_EMAILS: 'ADMIN_EMAILS',
    FOLDER_PREFIX: 'FOLDER_',
    GARAM: 'GARAM_TIKET',
    PEMASANG_PEMICU: 'PEMASANG_PEMICU'
  },

  PETA: { LAT: -3.4135, LNG: 114.8490, ZOOM: 11 },

  KECAMATAN: ['Aluh-Aluh', 'Aranio', 'Astambul', 'Beruntung Baru', 'Cintapuri Darussalam', 'Gambut',
    'Karang Intan', 'Kertak Hanyar', 'Martapura', 'Martapura Barat', 'Martapura Timur', 'Mataraman',
    'Paramasan', 'Pengaron', 'Sambung Makmur', 'Simpang Empat', 'Sungai Pinang', 'Sungai Tabuk',
    'Tatah Makmur', 'Telaga Bauntung'],

  BATAS: {
    /** Permendagri 19/2016 Ps 61(3): penggunaan sementara < 6 bulan tanpa persetujuan Bupati. */
    HARI_PENGGUNAAN_SEMENTARA: 180,
    /** PP 28/2020 Ps 30(2); Perda Banjar 6/2020 Ps 49: paling lama 5 tahun. */
    HARI_PINJAM_PAKAI: 1826,
    UNGGAH_BYTE: 5 * 1024 * 1024,
    UNGGAH_MIME: ['application/pdf', 'image/jpeg', 'image/png'],
    ITEM_PER_PERMOHONAN: 30,
    TEKS_PENDEK: 150,
    TEKS_PANJANG: 1000,
    PIN_SALAH_MAKS: 5,
    PIN_KUNCI_DETIK: 900,
    FORM_MIN_DETIK: 4,
    FORM_MAKS_DETIK: 7200,
    SCAN_BA_MS: 270000,
    CACHE_PETA_DETIK: 600
  },

  CACHE: { PETA: 'SIPAKAT_PETA_V2' }
};

/**
 * Penjaga akses admin. WAJIB di baris pertama setiap fungsi server TANPA akhiran `_`
 * yang membaca/menulis data, kecuali `doGet`, fungsi `publik*`, `onOpen`, dan fungsi murni.
 * Halaman web publik (akses Anyone) bisa memanggil fungsi global mana pun lewat
 * google.script.run; pengunjung anonim punya email kosong sehingga ditolak di sini.
 */
function requireAdmin_() {
  var email = (Session.getActiveUser().getEmail() || '').toLowerCase();
  if (!email) throw new Error('Akses ditolak: harus masuk sebagai admin SIPAKAT.');
  var owner = (Session.getEffectiveUser().getEmail() || '').toLowerCase();
  var raw = PropertiesService.getScriptProperties().getProperty(SIPAKAT.PROP.ADMIN_EMAILS) || '';
  var admins = raw.split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(String);
  if (email === owner || admins.indexOf(email) !== -1) return email;
  throw new Error('Akses ditolak untuk ' + email);
}

/**
 * Alamat portal publik: pengaturan URL_PORTAL, lalu alamat dari Apps Script sebagai cadangan; '' bila tidak ada.
 * getUrl() dari menu, dialog, atau pemicu bisa mengembalikan alamat /dev yang hanya terbuka bagi editor.
 */
function urlPortal_() {
  var url = pengaturanGet_('URL_PORTAL', '');
  if (!url) {
    try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  }
  url = String(url).trim();
  return /^https?:\/\/\S+$/i.test(url) && !/\/dev$/i.test(url) ? url : '';
}

/** Date atau string -> 'yyyy-MM-dd' (WITA). */
function fmtTanggal_(d) {
  if (!d) return '';
  if (Object.prototype.toString.call(d) === '[object Date]') {
    return Utilities.formatDate(d, SIPAKAT.TZ, 'yyyy-MM-dd');
  }
  return String(d).slice(0, 10);
}

function nowIso_() {
  return Utilities.formatDate(new Date(), SIPAKAT.TZ, "yyyy-MM-dd'T'HH:mm:ss");
}

function hariIni_() {
  return Utilities.formatDate(new Date(), SIPAKAT.TZ, 'yyyy-MM-dd');
}

/** Selisih hari kalender b - a untuk teks 'yyyy-MM-dd'. Murni. */
function selisihHari_(a, b) {
  var da = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  var db = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((db - da) / 86400000);
}

/** Sheet menyimpan TRUE/FALSE sebagai boolean atau teks; samakan di satu tempat. Murni. */
function benar_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}
