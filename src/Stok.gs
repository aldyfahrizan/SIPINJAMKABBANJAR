/**
 * SIPAKAT — aturan stok. MURNI (tanpa API Google); dites di tests/stok.test.js.
 * Sumber aturan: docs/KONTRAK.md bagian "Aturan stok".
 * Tanggal berupa teks 'yyyy-MM-dd' dan dibandingkan sebagai teks.
 */

var STOK_AWAL_ = '0000-01-01';
var STOK_AKHIR_ = '9999-12-31';

/** Angka dari Sheet datang sebagai teks atau ''. Kosong, bukan angka, dan negatif = 0. */
function stokAngka_(v) {
  var n = Number(v);
  return (isFinite(n) && n > 0) ? n : 0;
}

/** 'yyyy-MM-dd' yang sah, selain itu ''. */
function stokTanggal_(v) {
  var s = String(v === null || v === undefined ? '' : v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function stokKondisiLayak_(aset) {
  return SIPAKAT.KONDISI_LAYAK.indexOf(aset.kondisi) !== -1;
}

function stokSiagaAktif_(statusSiaga) {
  return SIPAKAT.STATUS_SIAGA_AKTIF.indexOf(statusSiaga) !== -1;
}

/** Unit yang boleh dihitung sebagai stok pinjaman: kondisi layak dan dapat dipinjam. */
function stokJumlahLayak(aset) {
  if (!aset || !stokKondisiLayak_(aset) || !benar_(aset.dapat_dipinjam)) return 0;
  return stokAngka_(aset.jumlah);
}

/** Unit yang saat ini ditahan satu baris PINJAM_ITEM. */
function stokTahanan(pinjam, item) {
  var status = pinjam ? pinjam.status : '';
  if (!item) return 0;
  if (status === SIPAKAT.STATUS.DISETUJUI) return stokAngka_(item.jumlah_disetujui);
  if (SIPAKAT.STATUS_DI_LUAR.indexOf(status) !== -1) {
    return Math.max(0, stokAngka_(item.jumlah_serah) - stokAngka_(item.jumlah_kembali) - stokAngka_(item.jumlah_hilang));
  }
  return 0;
}

/**
 * Jendela tahan sebuah peminjaman. Tanggal kosong/tidak sah dibuka selebar-lebarnya (sisi aman).
 * Barang yang masih di luar dan sudah lewat tanggal_selesai menahan tanpa batas akhir.
 */
function stokJendela(pinjam, hariIni) {
  var mulai = stokTanggal_(pinjam.tanggal_mulai) || STOK_AWAL_;
  var selesai = stokTanggal_(pinjam.tanggal_selesai) || STOK_AKHIR_;
  var hari = stokTanggal_(hariIni);
  if (hari && hari > selesai && SIPAKAT.STATUS_DI_LUAR.indexOf(pinjam.status) !== -1) selesai = STOK_AKHIR_;
  return { mulai: mulai, selesai: selesai };
}

function stokPetaPinjam_(pinjamList) {
  var peta = {};
  (pinjamList || []).forEach(function (p) { peta[p.id] = p; });
  return peta;
}

/**
 * Ketersediaan tiap aset untuk periode mulai..selesai (inklusif).
 * opsi = {kecualiPinjamId, hariIni, statusSiaga}.
 * terpakai = jumlah tahanan semua peminjaman yang jendelanya beririsan (batas atas yang aman).
 */
function stokTersediaPeriode(asetList, pinjamList, itemList, mulai, selesai, opsi) {
  opsi = opsi || {};
  var dari = stokTanggal_(mulai) || STOK_AWAL_;
  var sampai = stokTanggal_(selesai) || STOK_AKHIR_;
  var petaPinjam = stokPetaPinjam_(pinjamList);
  var terpakai = {};

  (itemList || []).forEach(function (item) {
    var p = petaPinjam[item.pinjam_id];
    if (!p || p.id === opsi.kecualiPinjamId) return;
    var tahan = stokTahanan(p, item);
    if (!tahan) return;
    var j = stokJendela(p, opsi.hariIni);
    if (j.mulai <= sampai && dari <= j.selesai) terpakai[item.aset_id] = (terpakai[item.aset_id] || 0) + tahan;
  });

  var siaga = stokSiagaAktif_(opsi.statusSiaga);
  var hasil = {};
  (asetList || []).forEach(function (aset) {
    var layak = stokJumlahLayak(aset);
    var pakai = terpakai[aset.id] || 0;
    var tersedia = Math.max(0, layak - pakai);
    var cadangan = (siaga && benar_(aset.kritis_karhutla)) ? stokAngka_(aset.cadangan_siaga) : 0;
    hasil[aset.id] = {
      jumlah_layak: layak,
      terpakai: pakai,
      tersedia: tersedia,
      cadangan: cadangan,
      boleh_dipinjam: Math.max(0, tersedia - cadangan)
    };
  });
  return hasil;
}

/**
 * Memeriksa permintaan items = [{aset_id, jumlah}] terhadap stok periode itu.
 * Baris aset yang sama dijumlah dulu; satu galat per aset; baris berjumlah 0 dilewati.
 * opsi = {kecualiPinjamId, hariIni, statusSiaga, abaikanCadangan}.
 * HANYA UNTUK ADMIN: pesan memuat angka stok, jangan diteruskan ke fungsi publik*.
 */
function stokValidasiItem(items, asetList, pinjamList, itemList, mulai, selesai, opsi) {
  opsi = opsi || {};
  var urutan = [];
  var minta = {};
  (items || []).forEach(function (it) {
    var id = String(it.aset_id);
    if (!Object.prototype.hasOwnProperty.call(minta, id)) { minta[id] = 0; urutan.push(id); }
    minta[id] += stokAngka_(it.jumlah);
  });

  var petaAset = {};
  (asetList || []).forEach(function (a) { petaAset[a.id] = a; });
  var stok = stokTersediaPeriode(asetList, pinjamList, itemList, mulai, selesai, opsi);
  var galat = [];

  urutan.forEach(function (id) {
    var jumlah = minta[id];
    if (!jumlah) return;
    var aset = Object.prototype.hasOwnProperty.call(petaAset, id) ? petaAset[id] : null;
    if (!aset) {
      galat.push({ aset_id: id, kode: 'ASET_TIDAK_ADA', pesan: 'Aset ' + id + ' tidak ditemukan di daftar aset.' });
      return;
    }
    var nama = aset.nama_barang || id;
    if (!benar_(aset.dapat_dipinjam) || !stokKondisiLayak_(aset)) {
      galat.push({
        aset_id: id, kode: 'TIDAK_DAPAT_DIPINJAM',
        pesan: nama + ' tidak dapat dipinjam (kondisi ' + (aset.kondisi || 'tidak diketahui') +
          (benar_(aset.dapat_dipinjam) ? '' : ', ditandai tidak untuk dipinjam') + ').'
      });
      return;
    }
    var info = stok[id];
    if (jumlah > info.tersedia) {
      galat.push({
        aset_id: id, kode: 'STOK_KURANG',
        pesan: 'Stok ' + nama + ' tidak cukup untuk periode ini: diminta ' + jumlah + ', tersedia ' + info.tersedia +
          ' dari ' + info.jumlah_layak + ' unit layak.'
      });
      return;
    }
    if (jumlah > info.boleh_dipinjam && !opsi.abaikanCadangan) {
      galat.push({
        aset_id: id, kode: 'DI_BAWAH_CADANGAN',
        pesan: nama + ': diminta ' + jumlah + ', tersedia ' + info.tersedia + ', tetapi ' + info.cadangan +
          ' unit wajib tinggal sebagai cadangan siaga karhutla. Paling banyak ' + info.boleh_dipinjam + ' unit boleh keluar.'
      });
    }
  });

  return { ok: galat.length === 0, galat: galat };
}

/** Satu-satunya keterangan stok yang boleh sampai ke publik. */
function stokLabelPublik(info) {
  var boleh = info ? stokAngka_(info.boleh_dipinjam) : 0;
  if (boleh <= 0) return 'Tidak tersedia';
  if (boleh <= Math.max(1, Math.ceil(0.2 * stokAngka_(info.jumlah_layak)))) return 'Terbatas';
  return 'Tersedia';
}

/**
 * Kesiapsiagaan alat kritis karhutla pada hariIni (hanya aset kritis_karhutla).
 * Di sini "layak" dilihat dari kondisi saja: alat yang tidak untuk dipinjam tetap alat siap pakai BPBD.
 * tersedia = unit layak yang tidak sedang di luar dan tidak dipesan peminjaman Disetujui yang mencakup hariIni.
 */
function kesiapanKarhutla(asetList, pinjamList, itemList, hariIni, statusSiaga) {
  var hari = stokTanggal_(hariIni);
  var siaga = stokSiagaAktif_(statusSiaga);
  var petaPinjam = stokPetaPinjam_(pinjamList);
  var diLuar = {};
  var dipesan = {};

  (itemList || []).forEach(function (item) {
    var p = petaPinjam[item.pinjam_id];
    if (!p) return;
    var tahan = stokTahanan(p, item);
    if (!tahan) return;
    if (SIPAKAT.STATUS_DI_LUAR.indexOf(p.status) !== -1) {
      diLuar[item.aset_id] = (diLuar[item.aset_id] || 0) + tahan;
      return;
    }
    var j = stokJendela(p, hari);
    if (j.mulai <= hari && hari <= j.selesai) dipesan[item.aset_id] = (dipesan[item.aset_id] || 0) + tahan;
  });

  var hasil = {
    status_siaga: String(statusSiaga || SIPAKAT.STATUS_SIAGA[0]),
    total_unit: 0, siap: 0, di_luar: 0, tidak_layak: 0, persen_siap: 0,
    per_aset: [], peringatan: []
  };

  (asetList || []).forEach(function (aset) {
    if (!benar_(aset.kritis_karhutla)) return;
    var jumlah = stokAngka_(aset.jumlah);
    var layak = stokKondisiLayak_(aset) ? jumlah : 0;
    var luar = diLuar[aset.id] || 0;
    var tersedia = Math.max(0, layak - luar - (dipesan[aset.id] || 0));
    var cadangan = siaga ? stokAngka_(aset.cadangan_siaga) : 0;
    var kurang = tersedia < cadangan;

    hasil.total_unit += jumlah;
    hasil.tidak_layak += jumlah - layak;
    hasil.di_luar += luar;
    hasil.siap += tersedia;
    hasil.per_aset.push({
      aset_id: aset.id, nama_barang: aset.nama_barang, jumlah_layak: layak, di_luar: luar,
      tersedia: tersedia, cadangan: cadangan, kurang_dari_cadangan: kurang
    });
    if (kurang) {
      hasil.peringatan.push((aset.nama_barang || aset.id) + ' (' + aset.id + '): tersedia ' + tersedia +
        ' unit, di bawah cadangan siaga ' + cadangan + ' unit.');
    }
  });

  hasil.persen_siap = hasil.total_unit ? Math.round(100 * hasil.siap / hasil.total_unit) : 0;
  return hasil;
}
