/**
 * SIPAKAT: agregasi titik peta publik. MURNI (tanpa API Google); dites di tests/agregasi.test.js.
 * Sumber aturan: docs/KONTRAK.md bagian "Total unit peta publik".
 *
 * BATAS PRIVASI: setiap titik dibangun oleh agregasiTitik_ yang menyebut persis enam kunci
 * (nama_lokasi, jenis_lokasi, kecamatan, lat, lng, total_unit). Jangan pernah menyalin
 * objek masukan ke keluaran, dan jangan menambah kunci lain.
 */

/** Kotak Kalimantan Selatan, sama dengan aturan lat/lng di permohonanValidasi_ dan lokasiValidasi_. */
var AGREGASI_KOTAK_ = { LAT_MIN: -4.5, LAT_MAKS: -1.0, LNG_MIN: 114.0, LNG_MAKS: 117.0 };

/** Angka dari Sheet datang sebagai angka, teks, atau ''. Kosong, bukan angka, dan negatif = 0. */
function agregasiAngka_(v) {
  if (typeof v !== 'number' && typeof v !== 'string') return 0;
  var n = Number(v);
  return (isFinite(n) && n > 0) ? n : 0;
}

function agregasiTeks_(v) {
  return (v === null || v === undefined) ? '' : String(v).trim();
}

function agregasiKosong_(v) {
  return agregasiTeks_(v) === '';
}

/** Angka, atau teks angka (koma desimal diterima) menjadi number; selain itu NaN. */
function agregasiKoordinat_(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return NaN;
  var s = v.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

function agregasiKoordinatSah_(lat, lng) {
  var k = AGREGASI_KOTAK_;
  return isFinite(lat) && isFinite(lng) &&
    lat >= k.LAT_MIN && lat <= k.LAT_MAKS && lng >= k.LNG_MIN && lng <= k.LNG_MAKS;
}

function agregasiBulat3_(n) {
  return Math.round(n * 1000) / 1000;
}

/** Unit satu baris PINJAM_ITEM yang masih di luar: serah - kembali - hilang, minimal 0. */
function agregasiDiLuar_(item) {
  return Math.max(0, agregasiAngka_(item.jumlah_serah) - agregasiAngka_(item.jumlah_kembali) -
    agregasiAngka_(item.jumlah_hilang));
}

function agregasiDaftar_(v) {
  if (!Array.isArray(v)) return [];
  return v.filter(function (x) { return x !== null && typeof x === 'object'; });
}

/** Satu-satunya pembuat titik publik. Enam kunci, disebut satu per satu. */
function agregasiTitik_(nama, jenis, kecamatan, lat, lng) {
  return {
    nama_lokasi: agregasiTeks_(nama),
    jenis_lokasi: agregasiTeks_(jenis),
    kecamatan: agregasiTeks_(kecamatan),
    lat: lat,
    lng: lng,
    total_unit: 0
  };
}

/** Urutan stabil untuk cache: kecamatan, nama_lokasi, lalu kunci lain sebagai penentu seri. */
function agregasiBanding_(a, b) {
  var kunci = ['kecamatan', 'nama_lokasi', 'jenis_lokasi', 'lat', 'lng', 'total_unit'];
  for (var i = 0; i < kunci.length; i++) {
    var k = kunci[i];
    if (a[k] < b[k]) return -1;
    if (a[k] > b[k]) return 1;
  }
  return 0;
}

/**
 * → [{nama_lokasi, jenis_lokasi, kecamatan, lat, lng, total_unit}]
 * Titik LOKASI publik: jumlah aset berkondisi layak di lokasi itu dikurangi unit aset itu yang
 * sedang di luar (minimal 0 per aset). Titik Dukungan: satu per peminjaman di luar yang
 * tampil_peta, unit yang masih di luar. Peminjaman tanpa koordinat sendiri tetapi ber-lokasi_id
 * LOKASI publik menambah total lokasi itu. Titik bertotal 0 dibuang.
 */
function agregasiPetaPublik(lokasiList, asetList, pinjamList, itemList) {
  var lokasi = agregasiDaftar_(lokasiList);
  var aset = agregasiDaftar_(asetList);
  var pinjam = agregasiDaftar_(pinjamList);
  var item = agregasiDaftar_(itemList);

  // Peminjaman yang barangnya sedang di luar gudang.
  var pinjamDiLuar = Object.create(null);
  pinjam.forEach(function (p) {
    var id = agregasiTeks_(p.id);
    if (id && SIPAKAT.STATUS_DI_LUAR.indexOf(p.status) !== -1) pinjamDiLuar[id] = p;
  });

  // Unit di luar per aset dan per peminjaman.
  var luarPerAset = Object.create(null);
  var luarPerPinjam = Object.create(null);
  item.forEach(function (it) {
    var pid = agregasiTeks_(it.pinjam_id);
    if (!pinjamDiLuar[pid]) return;
    var n = agregasiDiLuar_(it);
    var aid = agregasiTeks_(it.aset_id);
    luarPerAset[aid] = (luarPerAset[aid] || 0) + n;
    luarPerPinjam[pid] = (luarPerPinjam[pid] || 0) + n;
  });

  var hasil = [];

  // Titik LOKASI publik dengan koordinat sah.
  var titikLokasi = Object.create(null);
  lokasi.forEach(function (l) {
    var id = agregasiTeks_(l.id);
    if (!id || titikLokasi[id] || !benar_(l.publik)) return;
    var lat = agregasiKoordinat_(l.lat);
    var lng = agregasiKoordinat_(l.lng);
    if (!agregasiKoordinatSah_(lat, lng)) return;
    var t = agregasiTitik_(l.nama_lokasi, l.jenis_lokasi, l.kecamatan, lat, lng);
    titikLokasi[id] = t;
    hasil.push(t);
  });
  aset.forEach(function (a) {
    var t = titikLokasi[agregasiTeks_(a.lokasi_id)];
    if (!t || SIPAKAT.KONDISI_LAYAK.indexOf(a.kondisi) === -1) return;
    t.total_unit += Math.max(0, agregasiAngka_(a.jumlah) - (luarPerAset[agregasiTeks_(a.id)] || 0));
  });

  // Titik Dukungan.
  var dukungan = Object.create(null);
  Object.keys(pinjamDiLuar).forEach(function (id) {
    var p = pinjamDiLuar[id];
    var unit = luarPerPinjam[id] || 0;
    if (!benar_(p.tampil_peta) || unit <= 0) return;

    if (agregasiKosong_(p.lat) && agregasiKosong_(p.lng)) {
      var tl = titikLokasi[agregasiTeks_(p.lokasi_id)];
      if (tl) tl.total_unit += unit;
      return;
    }
    var lat = agregasiKoordinat_(p.lat);
    var lng = agregasiKoordinat_(p.lng);
    if (!agregasiKoordinatSah_(lat, lng)) return;
    lat = agregasiBulat3_(lat);
    lng = agregasiBulat3_(lng);

    // Hanya nilai dari daftar resmi yang ikut tampil; teks bebas bisa memuat data pribadi.
    var kejadian = agregasiTeks_(p.jenis_kejadian);
    var nama = SIPAKAT.JENIS_KEJADIAN.indexOf(kejadian) !== -1 ? 'Dukungan peralatan ' + kejadian : 'Dukungan peralatan';
    var kec = agregasiTeks_(p.kecamatan);
    if (SIPAKAT.KECAMATAN.indexOf(kec) === -1) kec = '';

    var kunci = lat + '|' + lng + '|' + nama;
    var t = dukungan[kunci];
    if (!t) {
      t = agregasiTitik_(nama, 'Titik Dukungan', kec, lat, lng);
      dukungan[kunci] = t;
      hasil.push(t);
    } else if (kec && (!t.kecamatan || kec < t.kecamatan)) {
      t.kecamatan = kec; // pilihan tetap, tidak bergantung urutan baris
    }
    t.total_unit += unit;
  });

  return hasil
    .filter(function (t) { return t.total_unit > 0; })
    .sort(agregasiBanding_);
}

/** → {jumlah_titik, total_unit} */
function ringkasanPublik(titik) {
  var daftar = Array.isArray(titik) ? titik : [];
  var total = 0;
  daftar.forEach(function (t) { if (t) total += agregasiAngka_(t.total_unit); });
  return { jumlah_titik: daftar.length, total_unit: total };
}
