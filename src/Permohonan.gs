/**
 * SIPAKAT — permohonan dari portal publik: validasi, simpan, tiket + PIN, token formulir,
 * pembatas laju, unggah surat, dan penyaring keluaran untuk publikLacak.
 * Bagian murni (permohonanValidasi_, permohonanUntukPublik_) dites di tests/permohonan.test.js.
 * Semua galat yang boleh dibaca pengunjung dibuat lewat publikGalat_ (bertanda .publik).
 */

/** Galat yang pesannya aman untuk publik. field = nama field formulir (opsional). */
function publikGalat_(pesan, field) {
  var e = new Error(pesan);
  e.publik = true;
  if (field) e.field = field;
  return e;
}

/** Nilai apa pun menjadi teks keluaran ('' untuk kosong). Murni. */
function permohonanStr_(v) {
  return v === null || v === undefined ? '' : String(v);
}

/** Angka atau 0. Murni. */
function permohonanAngka_(v) {
  var n = Number(v);
  return v === '' || v === null || v === undefined || !isFinite(n) ? 0 : n;
}

/** Bilangan bulat positif dari pengaturan, atau bawaan. Murni. */
function permohonanAngkaPositif_(v, bawaan) {
  var n = Math.floor(Number(v));
  return isFinite(n) && n > 0 ? n : bawaan;
}

/**
 * Teks masukan pengunjung: hanya string (atau angka polos), karakter kendali dan karakter tak
 * terlihat dibuang, pemisah baris/tab menjadi spasi, spasi dirapatkan, dipangkas, dibatasi panjangnya.
 * Selain itu ''. Murni.
 */
function permohonanTeks_(v, maks) {
  if (typeof v === 'number' && isFinite(v)) v = String(v);
  if (typeof v !== 'string') return '';
  var s = v.replace(/[\t\n\u000B\f\r\u0085\u2028\u2029]/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (maks && s.length > maks) {
    s = s.slice(0, maks);
    if (/[\uD800-\uDBFF]$/.test(s)) s = s.slice(0, -1);
    s = s.trim();
  }
  return s;
}

/** 'yyyy-MM-dd' yang benar-benar ada di kalender (tahun 2000..2100), selain itu ''. Murni. */
function permohonanTanggal_(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
  var th = +v.slice(0, 4);
  var bl = +v.slice(5, 7);
  var tg = +v.slice(8, 10);
  if (th < 2000 || th > 2100) return '';
  var d = new Date(Date.UTC(th, bl - 1, tg));
  if (d.getUTCFullYear() !== th || d.getUTCMonth() !== bl - 1 || d.getUTCDate() !== tg) return '';
  return v;
}

/** Awalan 'yyyy-MM-dd' dari teks tanggal/waktu yang tersimpan, selain itu ''. Murni. */
function permohonanTanggalTeks_(v) {
  var s = permohonanStr_(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

/** Lama pemakaian inklusif dalam hari, 0 bila tanggal tidak sah. Murni. */
function permohonanLama_(mulai, selesai) {
  var a = permohonanTanggal_(mulai);
  var b = permohonanTanggal_(selesai);
  return a && b && b >= a ? selisihHari_(a, b) + 1 : 0;
}

/**
 * Batas keras lama pemakaian per skema (0 = tidak ada batas keras di portal).
 * Penggunaan sementara di atas 180 hari tetap boleh diajukan; skemaSyarat yang menandainya. Murni.
 */
function permohonanBatasHari_(skema, maksHariPenempatan) {
  if (skema === SIPAKAT.SKEMA.PINJAM_PAKAI) return SIPAKAT.BATAS.HARI_PINJAM_PAKAI;
  if (skema === SIPAKAT.SKEMA.PENEMPATAN) return permohonanAngkaPositif_(maksHariPenempatan, 30);
  return 0;
}

/**
 * Validasi permohonan portal. MURNI.
 * konteks = {hariIni, asetList, kategoriKunci:[...], maksHariPenempatan}.
 * Hasil {ok, galat:{field: pesan}, bersih}; bersih hanya berisi field yang dikenal (null bila tidak ok).
 */
function permohonanValidasi_(data, konteks) {
  if (!konteks || !permohonanTanggal_(konteks.hariIni)) {
    throw new Error('permohonanValidasi_: konteks.hariIni wajib berupa yyyy-MM-dd.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, galat: { _umum: 'Data permohonan tidak terbaca. Muat ulang halaman lalu isi kembali.' }, bersih: null };
  }
  var B = SIPAKAT.BATAS;
  var galat = {};
  var wajib = 'Wajib diisi.';
  var bersih = {
    kategori_peminjam: '',
    instansi_peminjam: permohonanTeks_(data.instansi_peminjam, B.TEKS_PENDEK),
    nama_pj: permohonanTeks_(data.nama_pj, B.TEKS_PENDEK),
    jabatan_pj: permohonanTeks_(data.jabatan_pj, B.TEKS_PENDEK),
    telepon: permohonanTeks_(data.telepon, 0),
    email: permohonanTeks_(data.email, 0),
    keperluan: permohonanTeks_(data.keperluan, B.TEKS_PANJANG),
    jenis_kejadian: permohonanTeks_(data.jenis_kejadian, B.TEKS_PENDEK),
    lokasi_penggunaan: permohonanTeks_(data.lokasi_penggunaan, B.TEKS_PANJANG),
    kecamatan: permohonanTeks_(data.kecamatan, B.TEKS_PENDEK),
    lat: '',
    lng: '',
    tanggal_mulai: '',
    tanggal_selesai: '',
    items: []
  };

  ['instansi_peminjam', 'nama_pj', 'jabatan_pj', 'keperluan', 'lokasi_penggunaan'].forEach(function (f) {
    if (!bersih[f]) galat[f] = wajib;
  });

  // Kategori peminjam dan skemanya.
  var kategori = data.kategori_peminjam;
  var skema = '';
  var kenal = typeof kategori === 'string' &&
    Object.prototype.hasOwnProperty.call(SIPAKAT.KATEGORI_PEMINJAM, kategori) &&
    (!Array.isArray(konteks.kategoriKunci) || konteks.kategoriKunci.indexOf(kategori) !== -1);
  if (!kenal) {
    galat.kategori_peminjam = 'Pilih kategori peminjam dari daftar.';
  } else {
    var tentu = skemaTentukan(kategori, bersih.instansi_peminjam);
    if (!tentu.dilayani) {
      galat.kategori_peminjam = tentu.alasan || 'Kategori peminjam ini tidak dilayani lewat portal.';
    } else {
      bersih.kategori_peminjam = kategori;
      skema = SIPAKAT.SKEMA[SIPAKAT.KATEGORI_PEMINJAM[kategori].skema];
    }
  }

  // Telepon dan email.
  if (!bersih.telepon) {
    galat.telepon = wajib;
  } else if (!/^[0-9 +\-]{8,20}$/.test(bersih.telepon) || bersih.telepon.replace(/\D/g, '').length < 8) {
    galat.telepon = 'Nomor telepon hanya boleh berisi angka, spasi, + atau -, 8 sampai 20 karakter.';
  }
  if (bersih.email && (bersih.email.length > B.TEKS_PENDEK ||
      !/^[^\s@<>()\[\],;:"'\\]+@[^\s@<>()\[\],;:"'\\]+\.[A-Za-z]{2,}$/.test(bersih.email))) {
    galat.email = 'Alamat email tidak sah. Kosongkan bila tidak ada.';
  }

  // Daftar pilihan.
  if (!bersih.jenis_kejadian) galat.jenis_kejadian = wajib;
  else if (SIPAKAT.JENIS_KEJADIAN.indexOf(bersih.jenis_kejadian) === -1) galat.jenis_kejadian = 'Pilih jenis kejadian dari daftar.';
  if (!bersih.kecamatan) galat.kecamatan = wajib;
  else if (SIPAKAT.KECAMATAN.indexOf(bersih.kecamatan) === -1) galat.kecamatan = 'Pilih kecamatan di Kabupaten Banjar dari daftar.';

  // Tanggal.
  var mulai = permohonanTanggal_(data.tanggal_mulai);
  var selesai = permohonanTanggal_(data.tanggal_selesai);
  if (!data.tanggal_mulai) galat.tanggal_mulai = wajib;
  else if (!mulai) galat.tanggal_mulai = 'Tanggal mulai tidak sah.';
  else if (mulai < konteks.hariIni) galat.tanggal_mulai = 'Tanggal mulai tidak boleh sebelum hari ini.';
  if (!data.tanggal_selesai) galat.tanggal_selesai = wajib;
  else if (!selesai) galat.tanggal_selesai = 'Tanggal selesai tidak sah.';
  else if (mulai && selesai < mulai) galat.tanggal_selesai = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
  if (mulai && selesai && !galat.tanggal_mulai && !galat.tanggal_selesai && skema) {
    var lama = permohonanLama_(mulai, selesai);
    var batas = permohonanBatasHari_(skema, konteks.maksHariPenempatan);
    if (batas && lama > batas) {
      galat.tanggal_selesai = 'Lama pemakaian ' + lama + ' hari melebihi batas skema ' + skema +
        ', paling lama ' + batas + ' hari.';
    }
  }
  bersih.tanggal_mulai = mulai;
  bersih.tanggal_selesai = selesai;

  // Lokasi peta (opsional, berpasangan, di kotak Kalimantan Selatan).
  var kosong = function (v) { return v === undefined || v === null || v === ''; };
  var koordinat = function (v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v === 'string' && /^\s*-?\d{1,3}(\.\d+)?\s*$/.test(v)) return Number(v);
    return NaN;
  };
  if (kosong(data.lat) !== kosong(data.lng)) {
    galat.lat = 'Isi lintang dan bujur bersama-sama, atau kosongkan keduanya.';
  } else if (!kosong(data.lat)) {
    var lat = koordinat(data.lat);
    var lng = koordinat(data.lng);
    if (!(lat >= -4.5 && lat <= -1.0 && lng >= 114.0 && lng <= 117.0)) {
      galat.lat = 'Titik lokasi harus berada di wilayah Kalimantan Selatan.';
    } else {
      bersih.lat = lat;
      bersih.lng = lng;
    }
  }

  // Barang.
  var galatItem = permohonanValidasiItem_(data.items, konteks.asetList, bersih.items);
  if (galatItem) galat.items = galatItem;

  if (data.setuju_ketentuan !== true) galat.setuju_ketentuan = 'Centang persetujuan ketentuan peminjaman.';

  var ok = Object.keys(galat).length === 0;
  return { ok: ok, galat: galat, bersih: ok ? bersih : null };
}

/** Memeriksa items dan mengisi keluar = [{aset_id, nama_barang, satuan, jumlah}]; mengembalikan pesan atau ''. Murni. */
function permohonanValidasiItem_(items, asetList, keluar) {
  var B = SIPAKAT.BATAS;
  if (!Array.isArray(items) || items.length === 0) return 'Pilih minimal satu barang.';
  if (items.length > B.ITEM_PER_PERMOHONAN) return 'Paling banyak ' + B.ITEM_PER_PERMOHONAN + ' baris barang per permohonan.';
  var peta = Object.create(null);
  (Array.isArray(asetList) ? asetList : []).forEach(function (a) {
    if (a && typeof a.id === 'string' && a.id) peta[a.id] = a;
  });
  var pesanJumlah = 'Jumlah tiap barang harus bilangan bulat 1 sampai 9999.';
  var posisi = Object.create(null);
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var aset = it && typeof it === 'object' && typeof it.aset_id === 'string' ? peta[it.aset_id] : undefined;
    if (!aset || !benar_(aset.dapat_dipinjam)) {
      return 'Ada barang yang tidak dapat dipinjam lewat portal. Muat ulang katalog lalu pilih lagi.';
    }
    var j = it.jumlah;
    var n = NaN;
    if (typeof j === 'number' && isFinite(j) && Math.floor(j) === j) n = j;
    else if (typeof j === 'string' && /^\d{1,4}$/.test(j.trim())) n = Number(j.trim());
    if (!(n >= 1 && n <= 9999)) return pesanJumlah;
    if (posisi[aset.id] === undefined) {
      posisi[aset.id] = keluar.length;
      keluar.push({ aset_id: aset.id, nama_barang: permohonanStr_(aset.nama_barang), satuan: permohonanStr_(aset.satuan), jumlah: 0 });
    }
    var baris = keluar[posisi[aset.id]];
    baris.jumlah += n;
    if (baris.jumlah > 9999) return pesanJumlah;
  }
  return '';
}

/**
 * Menyimpan permohonan yang sudah bersih (+ surat opsional) dalam satu kunci.
 * berkas = {nama, mime, base64} atau null. Unggahan gagal = tidak ada yang tersimpan.
 * Hasil {id, kode_tiket, pin}; PIN polos tidak pernah disimpan.
 */
function permohonanSimpan_(bersih, berkas) {
  return repoWithLock_(function () {
    var id = repoNextId_('PEMINJAMAN');
    var kode = tiketBuatKode_();
    var pin = tiketBuatPin_();
    var url = berkas ? unggahSurat_(berkas, kode) : '';
    var tentu = skemaTentukan(bersih.kategori_peminjam, bersih.instansi_peminjam);
    repoInsert_('PEMINJAMAN', {
      id: id,
      kode_tiket: kode,
      pin_hash: tiketHashPin_(pin, id),
      sumber: SIPAKAT.SUMBER_PERMOHONAN.PORTAL,
      status: SIPAKAT.STATUS.DIAJUKAN,
      skema: tentu.dilayani && !tentu.perlu_verifikasi ? tentu.skema : '',
      kategori_peminjam: bersih.kategori_peminjam,
      instansi_peminjam: bersih.instansi_peminjam,
      nama_pj: bersih.nama_pj,
      jabatan_pj: bersih.jabatan_pj,
      telepon: bersih.telepon,
      email: bersih.email,
      keperluan: bersih.keperluan,
      jenis_kejadian: bersih.jenis_kejadian,
      lokasi_penggunaan: bersih.lokasi_penggunaan,
      kecamatan: bersih.kecamatan,
      lat: bersih.lat,
      lng: bersih.lng,
      tampil_peta: false,
      tanggal_mulai: bersih.tanggal_mulai,
      tanggal_selesai: bersih.tanggal_selesai,
      file_surat_url: url
    });
    bersih.items.forEach(function (it) {
      repoInsert_('PINJAM_ITEM', {
        pinjam_id: id,
        aset_id: it.aset_id,
        nama_barang: it.nama_barang,
        satuan: it.satuan,
        jumlah_diminta: it.jumlah
      });
    });
    return { id: id, kode_tiket: kode, pin: pin };
  });
}

/** Garam tiket dari Script Properties; tanpa garam tidak ada hash maupun token. */
function tiketGaram_() {
  var garam = PropertiesService.getScriptProperties().getProperty(SIPAKAT.PROP.GARAM);
  if (!garam) throw new Error('Garam tiket belum disiapkan. Jalankan menu SIPAKAT > Setup awal.');
  return garam;
}

/** 32 byte acak (0..255) dari SHA-256 sebuah UUID acak (Utilities.getUuid). */
function tiketByteAcak_() {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid());
  var hasil = [];
  for (var i = 0; i < b.length; i++) hasil.push(b[i] & 0xff);
  return hasil;
}

/** n karakter acak seragam dari alfabet (penolakan sampel agar tidak berat sebelah). */
function tiketAcakDari_(alfabet, n) {
  var batas = Math.floor(256 / alfabet.length) * alfabet.length;
  var hasil = '';
  while (hasil.length < n) {
    var b = tiketByteAcak_();
    for (var i = 0; i < b.length && hasil.length < n; i++) {
      if (b[i] < batas) hasil += alfabet.charAt(b[i] % alfabet.length);
    }
  }
  return hasil;
}

/** 5 karakter kode tiket (tanpa 0/O/1/I/L). */
function tiketAcak_() {
  return tiketAcakDari_('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 5);
}

/** 'SPK-' + yyMM + '-' + 5 karakter, unik terhadap kode yang sudah ada. */
function tiketBuatKode_() {
  var hari = hariIni_();
  var awalan = 'SPK-' + hari.slice(2, 4) + hari.slice(5, 7) + '-';
  var ada = Object.create(null);
  repoGetAll_('PEMINJAMAN').forEach(function (p) {
    ada[permohonanStr_(p.kode_tiket).trim().toUpperCase()] = true;
  });
  for (var coba = 0; coba < 20; coba++) {
    var kode = awalan + tiketAcak_();
    if (!ada[kode]) return kode;
  }
  throw new Error('Gagal membuat kode tiket unik.');
}

/** PIN 6 digit. */
function tiketBuatPin_() {
  return tiketAcakDari_('0123456789', 6);
}

/** Byte bertanda/tak bertanda -> hex huruf kecil. */
function tiketHex_(bytes) {
  var s = '';
  for (var i = 0; i < bytes.length; i++) s += ('0' + (bytes[i] & 0xff).toString(16)).slice(-2);
  return s;
}

/** hex SHA-256 dari pin + '|' + id + '|' + garam. */
function tiketHashPin_(pin, id) {
  var teks = String(pin) + '|' + String(id) + '|' + tiketGaram_();
  return tiketHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, teks));
}

/** Perbandingan teks yang membaca seluruh karakter (tidak berhenti di beda pertama). */
function tiketSamaAman_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  var beda = 0;
  for (var i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
}

/**
 * Baris PEMINJAMAN untuk kode + PIN, atau melempar galat publik generik yang sama untuk kode
 * tidak dikenal dan PIN salah. Salah PIN dihitung per kode di CacheService ('pin:' + kode).
 */
function tiketCocok_(kode, pin) {
  var B = SIPAKAT.BATAS;
  var gagal = 'Kode tiket atau PIN tidak cocok.';
  if (typeof kode !== 'string' || kode.length > 40 || typeof pin !== 'string' || pin.length > 20) throw publikGalat_(gagal);
  kode = kode.trim().toUpperCase();
  pin = pin.trim();
  if (!/^SPK-\d{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/.test(kode) || !/^\d{6}$/.test(pin)) throw publikGalat_(gagal);

  var cache = CacheService.getScriptCache();
  var kunci = 'pin:' + kode;
  var salah = Number(cache.get(kunci)) || 0;
  if (salah >= B.PIN_SALAH_MAKS) throw publikGalat_('Terlalu banyak percobaan. Coba lagi 15 menit lagi.');

  var baris = null;
  repoGetAll_('PEMINJAMAN').forEach(function (p) {
    if (!baris && permohonanStr_(p.kode_tiket).trim().toUpperCase() === kode) baris = p;
  });
  var simpan = baris ? permohonanStr_(baris.pin_hash) : '';
  // Hash tetap dihitung untuk kode tak dikenal agar waktu tanggapan serupa.
  var hitung = tiketHashPin_(pin, baris ? baris.id : '');
  if (baris && simpan && tiketSamaAman_(hitung, simpan)) {
    cache.remove(kunci);
    return baris;
  }
  cache.put(kunci, String(salah + 1), B.PIN_KUNCI_DETIK);
  throw publikGalat_(gagal);
}

/** Pembatas laju global berjendela tetap (CacheService). Melempar galat publik bila kuota habis. */
function publikBatas_(kunci, maks, detik) {
  var jendela = Math.floor(new Date().getTime() / (detik * 1000));
  var k = 'batas:' + kunci + ':' + jendela;
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get(k)) || 0;
  if (!(n < maks)) throw publikGalat_('Layanan sedang ramai. Coba lagi beberapa saat lagi.');
  cache.put(k, String(n + 1), detik);
}

/** Token untuk waktu (teks milidetik) tertentu. */
function formTokenBuat_(waktu) {
  return Utilities.base64EncodeWebSafe(waktu) + '.' +
    Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(waktu, tiketGaram_()));
}

/** base64websafe(waktuMilidetik) + '.' + base64websafe(HMAC-SHA256(waktu, garam)). */
function formToken_() {
  return formTokenBuat_(String(new Date().getTime()));
}

/** Benar bila tanda tangan cocok dan umur token FORM_MIN_DETIK..FORM_MAKS_DETIK. Tidak melempar untuk token cacat. */
function formTokenSah_(token) {
  if (typeof token !== 'string' || token.length > 200) return false;
  var bagian = token.split('.');
  if (bagian.length !== 2 || !bagian[0] || !bagian[1]) return false;
  var waktu = '';
  try {
    var b = Utilities.base64Decode(bagian[0].replace(/-/g, '+').replace(/_/g, '/'));
    for (var i = 0; i < b.length; i++) waktu += String.fromCharCode(b[i] & 0xff);
  } catch (e) {
    return false;
  }
  if (!/^\d{1,15}$/.test(waktu)) return false;
  if (!tiketSamaAman_(formTokenBuat_(waktu), token)) return false;
  var umur = (new Date().getTime() - Number(waktu)) / 1000;
  return umur >= SIPAKAT.BATAS.FORM_MIN_DETIK && umur <= SIPAKAT.BATAS.FORM_MAKS_DETIK;
}

/**
 * Menyimpan surat permohonan ke folder SURAT_PERMOHONAN (berbagi bawaan = privat) dan
 * mengembalikan URL-nya. berkas = {nama, mime, base64}; nama dari pengguna tidak dipakai.
 * Semua kegagalan menjadi galat publik pada field 'berkas'.
 */
function unggahSurat_(berkas, kode) {
  var B = SIPAKAT.BATAS;
  var tanda = {
    'application/pdf': { awal: [0x25, 0x50, 0x44, 0x46, 0x2D], ext: 'pdf' },
    'image/jpeg': { awal: [0xFF, 0xD8, 0xFF], ext: 'jpg' },
    'image/png': { awal: [0x89, 0x50, 0x4E, 0x47], ext: 'png' }
  };
  var tidakTerbaca = 'Lampiran tidak terbaca. Pilih ulang berkasnya.';
  if (!berkas || typeof berkas !== 'object' || Array.isArray(berkas)) throw publikGalat_(tidakTerbaca, 'berkas');
  var mime = berkas.mime;
  if (typeof mime !== 'string' || B.UNGGAH_MIME.indexOf(mime) === -1 || !tanda[mime]) {
    throw publikGalat_('Lampiran harus berupa PDF, JPG, atau PNG.', 'berkas');
  }
  var isi = berkas.base64;
  var terlalu = 'Ukuran lampiran paling besar ' + Math.floor(B.UNGGAH_BYTE / 1048576) + ' MB.';
  if (typeof isi !== 'string' || !isi) throw publikGalat_(tidakTerbaca, 'berkas');
  if (isi.length > Math.ceil(B.UNGGAH_BYTE / 3) * 4 + 4) throw publikGalat_(terlalu, 'berkas');
  if (isi.length % 4 !== 0 || !/^[A-Za-z0-9+\/]+={0,2}$/.test(isi)) throw publikGalat_(tidakTerbaca, 'berkas');
  var bytes;
  try {
    bytes = Utilities.base64Decode(isi);
  } catch (e) {
    throw publikGalat_(tidakTerbaca, 'berkas');
  }
  if (!bytes || !bytes.length) throw publikGalat_(tidakTerbaca, 'berkas');
  if (bytes.length > B.UNGGAH_BYTE) throw publikGalat_(terlalu, 'berkas');
  var awal = tanda[mime].awal;
  for (var i = 0; i < awal.length; i++) {
    if (i >= bytes.length || (bytes[i] & 0xff) !== awal[i]) {
      throw publikGalat_('Isi lampiran tidak sesuai dengan jenis berkasnya.', 'berkas');
    }
  }
  try {
    var nama = String(kode) + '-surat-permohonan.' + tanda[mime].ext;
    var folder = DriveApp.getFolderById(getFolderId_('SURAT_PERMOHONAN'));
    return folder.createFile(Utilities.newBlob(bytes, mime, nama)).getUrl();
  } catch (e) {
    console.error('unggahSurat_ gagal: ' + (e && e.stack ? e.stack : e));
    throw publikGalat_('Lampiran gagal disimpan. Coba lagi beberapa saat, atau kirim tanpa lampiran.', 'berkas');
  }
}

/**
 * Bentuk aman untuk publikLacak. MURNI. Hanya field daftar putih; baris milik tiket lain diabaikan.
 * konteks = {hariIni, maksHariPenempatan} (tambahan atas kontrak agar tetap murni).
 */
function permohonanUntukPublik_(p, items, dokumen, perpanjangan, konteks) {
  konteks = konteks || {};
  var S = SIPAKAT.STATUS;
  var milik = function (daftar) {
    return (Array.isArray(daftar) ? daftar : []).filter(function (x) { return x && x.pinjam_id === p.id; });
  };
  var status = permohonanStr_(p.status);
  var skema = permohonanStr_(p.skema);
  var mulai = permohonanTanggalTeks_(p.tanggal_mulai);
  var selesai = permohonanTanggalTeks_(p.tanggal_selesai);
  var serah = permohonanTanggalTeks_(p.tanggal_serah);
  var kembali = permohonanTanggalTeks_(p.tanggal_kembali);

  var linimasa = [{ status: S.DIAJUKAN, tanggal: permohonanTanggalTeks_(p.dibuat) }];
  var sudahSerah = [S.DISERAHKAN, S.KEMBALI_SEBAGIAN, S.SELESAI].indexOf(status) !== -1;
  if (sudahSerah) linimasa.push({ status: S.DISERAHKAN, tanggal: serah });
  if (status && status !== S.DIAJUKAN && status !== S.DISERAHKAN) {
    linimasa.push({ status: status, tanggal: sudahSerah ? kembali : '' });
  }

  var hariIni = permohonanTanggal_(konteks.hariIni);
  var terlambat = 0;
  if (SIPAKAT.STATUS_DI_LUAR.indexOf(status) !== -1 && hariIni && permohonanTanggal_(selesai) && hariIni > selesai) {
    terlambat = selisihHari_(selesai, hariIni);
  }

  var ppj = milik(perpanjangan);
  var menunggu = ppj.some(function (x) { return x.status === SIPAKAT.STATUS_PERPANJANGAN.DIAJUKAN; });

  var syarat = skemaSyarat(skema, permohonanLama_(mulai, selesai), { maksHariPenempatan: konteks.maksHariPenempatan });
  var dokMilik = milik(dokumen);
  var daftarDok = [];
  (syarat && Array.isArray(syarat.dokumen) ? syarat.dokumen : []).forEach(function (d) {
    if (!d || !d.jenis_dok) return;
    var terakhir = null;
    dokMilik.forEach(function (x) { if (x.jenis_dok === d.jenis_dok) terakhir = x; });
    daftarDok.push({
      label: permohonanStr_(d.label),
      nomor: terakhir ? permohonanStr_(terakhir.nomor) : '',
      tanggal: terakhir ? permohonanTanggalTeks_(terakhir.tanggal) : '',
      terbit: !!terakhir
    });
  });

  return {
    kode_tiket: permohonanStr_(p.kode_tiket),
    status: status,
    skema: skema,
    instansi_peminjam: permohonanStr_(p.instansi_peminjam),
    keperluan: permohonanStr_(p.keperluan),
    jenis_kejadian: permohonanStr_(p.jenis_kejadian),
    kecamatan: permohonanStr_(p.kecamatan),
    tanggal_mulai: mulai,
    tanggal_selesai: selesai,
    tanggal_serah: serah,
    tanggal_kembali: kembali,
    terlambat_hari: terlambat,
    alasan_tolak: permohonanStr_(p.alasan_tolak),
    items: milik(items).map(function (it) {
      return {
        nama_barang: permohonanStr_(it.nama_barang),
        satuan: permohonanStr_(it.satuan),
        jumlah_diminta: permohonanAngka_(it.jumlah_diminta),
        jumlah_disetujui: permohonanAngka_(it.jumlah_disetujui),
        jumlah_serah: permohonanAngka_(it.jumlah_serah),
        jumlah_kembali: permohonanAngka_(it.jumlah_kembali)
      };
    }),
    linimasa: linimasa,
    dokumen: daftarDok,
    syarat: syarat,
    perpanjangan: ppj.map(function (x) {
      return {
        tanggal_selesai_baru: permohonanTanggalTeks_(x.tanggal_selesai_baru),
        status: permohonanStr_(x.status),
        dibuat: permohonanTanggalTeks_(x.dibuat)
      };
    }),
    boleh: {
      batal: status === S.DIAJUKAN || status === S.DIVERIFIKASI,
      perpanjang: [S.DISETUJUI, S.DISERAHKAN, S.KEMBALI_SEBAGIAN].indexOf(status) !== -1 && !menunggu
    }
  };
}
