/**
 * SIPAKAT — mesin status peminjaman (sisi admin). Sumber aturan: docs/KONTRAK.md bagian 3.
 * SIPAKAT.TRANSISI satu-satunya sumber transisi. Setiap perubahan status berjalan di dalam satu
 * repoWithLock_: baca ulang baris, periksa transisi, validasi, tulis, logAksi_; sesudah itu
 * petaHapusCache_() dan notifStatus_() (gagal kirim tidak menggagalkan transaksi).
 * Fungsi tanpa akhiran _ adalah fungsi admin: requireAdmin_() di baris pertama.
 */

var PINJAM_RINGKAS_ = ['id', 'kode_tiket', 'sumber', 'status', 'skema', 'kategori_peminjam', 'instansi_peminjam',
  'nama_pj', 'keperluan', 'jenis_kejadian', 'kecamatan', 'tanggal_mulai', 'tanggal_selesai', 'tanggal_serah',
  'tanggal_kembali', 'tindak_lanjut', 'dibuat', 'diubah'];

// ------------------------------------------------------------------ bantu murni

/** Transisi status sah menurut SIPAKAT.TRANSISI. Murni. */
function pinjamTransisiSah_(dari, ke) {
  if (typeof dari !== 'string' || !Object.prototype.hasOwnProperty.call(SIPAKAT.TRANSISI, dari)) return false;
  return SIPAKAT.TRANSISI[dari].indexOf(ke) !== -1;
}

/** Angka tersimpan di Sheet: kosong, bukan angka, atau negatif dibaca 0. */
function pinjamAngka_(v) {
  var n = Number(v);
  return (isFinite(n) && n > 0) ? n : 0;
}

/** Masukan jumlah dari formulir: kosong = 0, bilangan bulat >= 0, selain itu -1 (tidak sah). */
function pinjamBulat_(v) {
  if (v === '' || v === null || v === undefined) return 0;
  if (typeof v === 'number') return (isFinite(v) && Math.floor(v) === v && v >= 0) ? v : -1;
  if (typeof v === 'string' && /^\s*\d{1,6}\s*$/.test(v)) return Number(v);
  return -1;
}

/** Teks bersih: tanpa karakter kendali (kecuali baris baru), dipangkas, dibatasi panjangnya. */
function pinjamTeks_(v, maks) {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  var s = String(v).replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ').replace(/^\s+|\s+$/g, '');
  return s.slice(0, maks || SIPAKAT.BATAS.TEKS_PENDEK);
}

/** 'yyyy-MM-dd' yang merupakan tanggal kalender nyata. */
function pinjamTanggalSah_(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  var d = new Date(Date.UTC(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10)));
  return d.toISOString().slice(0, 10) === v;
}

function pinjamTambahHari_(tanggal, n) {
  var d = Date.UTC(+tanggal.slice(0, 4), +tanggal.slice(5, 7) - 1, +tanggal.slice(8, 10)) + n * 86400000;
  return new Date(d).toISOString().slice(0, 10);
}

function pinjamLabelItem_(it) {
  return (it.nama_barang || it.aset_id || 'Barang') + ' (' + it.id + ')';
}

function pinjamNilaiSkema_() {
  return Object.keys(SIPAKAT.SKEMA).map(function (k) { return SIPAKAT.SKEMA[k]; });
}

/**
 * Memeriksa satu batch pengembalian terhadap angka kumulatif. Murni.
 * items = baris PINJAM_ITEM peminjaman; masukan = [{id, jumlah_kembali, kondisi_kembali, jumlah_rusak, jumlah_hilang, catatan}]
 * (nilai = tambahan kali ini). Mengembalikan salinan items yang sudah diperbarui, lunas, dan galat [string].
 */
function pinjamHitungKembali_(items, masukan) {
  var galat = [];
  var hasil = (items || []).map(function (it) {
    var salin = {};
    Object.keys(it).forEach(function (k) { salin[k] = it[k]; });
    ['jumlah_serah', 'jumlah_kembali', 'jumlah_hilang', 'jumlah_rusak'].forEach(function (k) { salin[k] = pinjamAngka_(it[k]); });
    salin.catatan = it.catatan === undefined || it.catatan === null ? '' : String(it.catatan);
    return salin;
  });
  var lunasDari = function () {
    return hasil.every(function (it) { return it.jumlah_kembali + it.jumlah_hilang >= it.jumlah_serah; });
  };
  if (!Array.isArray(masukan) || !masukan.length) {
    galat.push('Isi jumlah kembali atau hilang minimal satu unit pada satu barang.');
    return { items: hasil, lunas: lunasDari(), galat: galat };
  }
  var indeks = {};
  hasil.forEach(function (it, i) { indeks[String(it.id)] = i; });
  var dilihat = {};
  var unit = 0;

  masukan.forEach(function (m, urut) {
    if (!m || typeof m !== 'object') {
      galat.push('Baris pengembalian ke-' + (urut + 1) + ' tidak terbaca. Muat ulang rincian permohonan lalu isi lagi.');
      return;
    }
    var id = String(m.id);
    if (!Object.prototype.hasOwnProperty.call(indeks, id)) {
      galat.push('Barang ' + id + ' bukan bagian dari peminjaman ini. Muat ulang rincian permohonan.');
      return;
    }
    if (dilihat[id]) {
      galat.push('Barang ' + id + ' disebut lebih dari sekali dalam satu pengembalian. Gabungkan jumlahnya.');
      return;
    }
    dilihat[id] = true;
    var it = hasil[indeks[id]];
    var label = pinjamLabelItem_(it);
    var k = pinjamBulat_(m.jumlah_kembali);
    var r = pinjamBulat_(m.jumlah_rusak);
    var h = pinjamBulat_(m.jumlah_hilang);
    if (k < 0 || r < 0 || h < 0) {
      galat.push(label + ': jumlah kembali, rusak, dan hilang harus bilangan bulat 0 atau lebih.');
      return;
    }
    var salah = false;
    if (r > k) {
      galat.push(label + ': jumlah rusak (' + r + ') tidak boleh melebihi jumlah yang kembali kali ini (' + k + ').');
      salah = true;
    }
    var total = it.jumlah_kembali + k + it.jumlah_hilang + h;
    if (total > it.jumlah_serah) {
      galat.push(label + ': jumlah kembali dan hilang kumulatif ' + total + ' melebihi jumlah yang diserahkan ' +
        it.jumlah_serah + '. Periksa angka yang sudah tercatat sebelumnya.');
      salah = true;
    }
    var kondisi = pinjamTeks_(m.kondisi_kembali);
    if (k > 0) {
      if (!kondisi) {
        galat.push(label + ': pilih kondisi barang yang kembali.');
        salah = true;
      } else if (SIPAKAT.KONDISI.indexOf(kondisi) === -1 || kondisi === 'Hilang') {
        galat.push(label + ': kondisi kembali harus Baik, Rusak Ringan, atau Rusak Berat; unit yang hilang dicatat di jumlah hilang.');
        salah = true;
      } else if (kondisi !== 'Baik' && r === 0) {
        galat.push(label + ': kondisi ' + kondisi + ' tetapi jumlah rusak 0. Isi jumlah rusak supaya unit itu tidak kembali ke stok layak.');
        salah = true;
      }
    }
    if (salah) return;
    unit += k + h;
    it.jumlah_kembali += k;
    it.jumlah_hilang += h;
    it.jumlah_rusak += r;
    if (k > 0) it.kondisi_kembali = kondisi;
    var catatan = pinjamTeks_(m.catatan, SIPAKAT.BATAS.TEKS_PANJANG);
    if (catatan) it.catatan = it.catatan ? it.catatan + '\n' + catatan : catatan;
  });

  if (!galat.length && unit === 0) galat.push('Isi jumlah kembali atau hilang minimal satu unit pada satu barang.');
  return { items: hasil, lunas: lunasDari(), galat: galat };
}

// ------------------------------------------------------------------ bantu dengan data

function pinjamTanpaRahasia_(p) {
  var salin = {};
  Object.keys(p).forEach(function (k) { if (k !== 'pin_hash') salin[k] = p[k]; });
  return salin;
}

function pinjamTambahCatatan_(lama, teks) {
  var baris = '[' + hariIni_() + '] ' + teks;
  return lama ? String(lama) + '\n' + baris : baris;
}

function pinjamSiaga_() {
  return pengaturanGet_('STATUS_SIAGA_KARHUTLA', SIPAKAT.STATUS_SIAGA[0]);
}

function pinjamSyarat_(skema, lamaHari) {
  return skemaSyarat(skema, lamaHari, { maksHariPenempatan: pengaturanGet_('MAKS_HARI_PENEMPATAN', '30') });
}

function pinjamItemsDari_(pinjamId) {
  return repoGetAll_('PINJAM_ITEM').filter(function (i) { return i.pinjam_id === pinjamId; });
}

function pinjamTerlambat_(p, hari) {
  if (SIPAKAT.STATUS_DI_LUAR.indexOf(p.status) === -1) return 0;
  var selesai = String(p.tanggal_selesai || '').slice(0, 10);
  if (!pinjamTanggalSah_(selesai)) return 0;
  return Math.max(0, selisihHari_(selesai, hari));
}

/** Periode peminjaman yang sah, atau melempar dengan petunjuk perbaikan. */
function pinjamPeriode_(p) {
  var mulai = String(p.tanggal_mulai || '').slice(0, 10);
  var selesai = String(p.tanggal_selesai || '').slice(0, 10);
  if (!pinjamTanggalSah_(mulai) || !pinjamTanggalSah_(selesai) || selesai < mulai) {
    throw new Error('Periode peminjaman ' + p.id + ' belum sah (mulai "' + mulai + '", selesai "' + selesai +
      '"). Perbaiki tanggal lewat ubah permohonan selagi berstatus Diajukan atau Diverifikasi.');
  }
  return { mulai: mulai, selesai: selesai, lama: selisihHari_(mulai, selesai) + 1 };
}

/** Lama melebihi batas skema: melempar, kecuali Penggunaan Sementara (cukup peringatan dari skemaSyarat). */
function pinjamCekBatas_(skema, lama, syarat, apa) {
  if (syarat.batas_hari && lama > syarat.batas_hari && skema !== SIPAKAT.SKEMA.PENGGUNAAN_SEMENTARA) {
    throw new Error(apa + ' ' + lama + ' hari melebihi batas skema ' + skema + ' ' + syarat.batas_hari +
      ' hari. Perpendek periode atau tetapkan skema yang sesuai.');
  }
}

function pinjamPesanTransisi_(p, ke) {
  var sah = SIPAKAT.TRANSISI[p.status] || [];
  return 'Permohonan ' + p.id + ' berstatus "' + p.status + '", sehingga tidak dapat menjadi "' + ke + '". ' +
    (sah.length ? 'Langkah yang sah dari status ini: ' + sah.join(', ') + '.' : 'Status ini sudah final; tidak ada langkah lanjutan.');
}

/**
 * Jalur tunggal perubahan status. kerja(p, items) memvalidasi dan mengembalikan
 * {ke, patch, tulis(), aksi, ringkasan, peringatan}; belum boleh menulis apa pun.
 */
function pinjamUbahStatus_(id, tujuan, kerja) {
  var hasil = repoWithLock_(function () {
    var p = repoGetById_('PEMINJAMAN', id);
    if (!p) throw new Error('Permohonan dengan id "' + id + '" tidak ditemukan. Muat ulang daftar permohonan.');
    var bisa = tujuan.some(function (ke) { return pinjamTransisiSah_(p.status, ke); });
    if (!bisa) throw new Error(pinjamPesanTransisi_(p, tujuan[0]));
    var r = kerja(p, pinjamItemsDari_(p.id));
    if (!pinjamTransisiSah_(p.status, r.ke)) throw new Error(pinjamPesanTransisi_(p, r.ke));
    if (r.tulis) r.tulis();
    var patch = { status: r.ke };
    Object.keys(r.patch || {}).forEach(function (k) { if (r.patch[k] !== undefined) patch[k] = r.patch[k]; });
    var baru = repoUpdate_('PEMINJAMAN', p.id, patch);
    logAksi_(r.aksi, 'PEMINJAMAN', p.id, p.status + ' -> ' + r.ke + (r.ringkasan ? '. ' + r.ringkasan : ''));
    return { pinjam: baru, peringatan: r.peringatan || [] };
  });
  if (typeof petaHapusCache_ === 'function') petaHapusCache_();
  if (typeof notifStatus_ === 'function') {
    try {
      notifStatus_(hasil.pinjam);
    } catch (e) {
      console.error('notifStatus_ gagal untuk ' + id + ': ' + e);
    }
  }
  return { ok: true, pinjam: pinjamTanpaRahasia_(hasil.pinjam), peringatan: hasil.peringatan.slice() };
}

/**
 * Membaca masukan jumlah per item. maksFn(it) -> batas atas. Item yang tidak disebut = 0.
 * Mengembalikan {jumlah:{id:n}, entri:{id:obj}} atau melempar dengan semua galat.
 */
function pinjamMasukanItem_(items, masukan, field, sebutan, maksFn) {
  if (!Array.isArray(masukan)) {
    throw new Error('Daftar barang tidak terbaca. Muat ulang rincian permohonan lalu isi lagi.');
  }
  var peta = {};
  items.forEach(function (it) { peta[String(it.id)] = it; });
  var jumlah = {};
  var entri = {};
  items.forEach(function (it) { jumlah[it.id] = 0; });
  var galat = [];
  masukan.forEach(function (m, urut) {
    if (!m || typeof m !== 'object') {
      galat.push('Baris barang ke-' + (urut + 1) + ' tidak terbaca.');
      return;
    }
    var id = String(m.id);
    if (!Object.prototype.hasOwnProperty.call(peta, id)) {
      galat.push('Barang ' + id + ' bukan bagian dari permohonan ini.');
      return;
    }
    if (entri[id]) {
      galat.push('Barang ' + id + ' disebut lebih dari sekali.');
      return;
    }
    entri[id] = m;
    var it = peta[id];
    var n = pinjamBulat_(m[field]);
    var maks = maksFn(it);
    if (n < 0) {
      galat.push('Jumlah ' + sebutan + ' ' + pinjamLabelItem_(it) + ' harus bilangan bulat 0 atau lebih.');
    } else if (n > maks.nilai) {
      galat.push('Jumlah ' + sebutan + ' ' + pinjamLabelItem_(it) + ' (' + n + ') melebihi ' + maks.sebutan + ' ' + maks.nilai + '.');
    } else {
      jumlah[id] = n;
    }
  });
  if (galat.length) throw new Error(galat.join(' '));
  return { jumlah: jumlah, entri: entri };
}

function pinjamOpsiStok_(pinjamId, abaikan) {
  return { kecualiPinjamId: pinjamId, hariIni: hariIni_(), statusSiaga: pinjamSiaga_(), abaikanCadangan: !!abaikan };
}

function pinjamCekStok_(minta, mulai, selesai, opsi) {
  return stokValidasiItem(minta, repoGetAll_('ASET'), repoGetAll_('PEMINJAMAN'), repoGetAll_('PINJAM_ITEM'), mulai, selesai, opsi);
}

function pinjamPesanStok_(galat) {
  return galat.map(function (g) { return g.pesan; }).join(' ');
}

// ------------------------------------------------------------------ baca

function pinjamList(filter) {
  requireAdmin_();
  filter = filter || {};
  var hari = hariIni_();
  var jumlah = {};
  repoGetAll_('PINJAM_ITEM').forEach(function (i) { jumlah[i.pinjam_id] = (jumlah[i.pinjam_id] || 0) + 1; });
  var cari = pinjamTeks_(filter.cari).toLowerCase();
  var daftar = repoGetAll_('PEMINJAMAN').map(function (p) {
    var r = {};
    PINJAM_RINGKAS_.forEach(function (k) { r[k] = p[k]; });
    r.terlambat_hari = pinjamTerlambat_(p, hari);
    r.jumlah_item = jumlah[p.id] || 0;
    return r;
  }).filter(function (r) {
    if (filter.status && r.status !== filter.status) return false;
    if (filter.skema && r.skema !== filter.skema) return false;
    if (cari) {
      var teks = [r.id, r.kode_tiket, r.instansi_peminjam, r.nama_pj, r.keperluan, r.kecamatan].join(' ').toLowerCase();
      if (teks.indexOf(cari) === -1) return false;
    }
    if (filter.jatuh_tempo) {
      if (SIPAKAT.STATUS_DI_LUAR.indexOf(r.status) === -1) return false;
      var selesai = String(r.tanggal_selesai || '').slice(0, 10);
      if (!pinjamTanggalSah_(selesai)) return false;
      var sisa = selisihHari_(hari, selesai);
      if (filter.jatuh_tempo === 'terlambat' && sisa >= 0) return false;
      if (filter.jatuh_tempo === 'pekan_ini' && (sisa < 0 || sisa > 7)) return false;
    }
    return true;
  });
  daftar.sort(function (a, b) { return String(b.dibuat) < String(a.dibuat) ? -1 : String(b.dibuat) > String(a.dibuat) ? 1 : 0; });
  return daftar;
}

function pinjamGet(id) {
  requireAdmin_();
  var p = repoGetById_('PEMINJAMAN', id);
  if (!p) throw new Error('Permohonan dengan id "' + id + '" tidak ditemukan. Muat ulang daftar permohonan.');
  var items = pinjamItemsDari_(p.id);
  var saran = skemaTentukan(p.kategori_peminjam, p.instansi_peminjam);
  var mulai = String(p.tanggal_mulai || '').slice(0, 10);
  var selesai = String(p.tanggal_selesai || '').slice(0, 10);
  var lama = pinjamTanggalSah_(mulai) && pinjamTanggalSah_(selesai) ? selisihHari_(mulai, selesai) + 1 : 0;
  var minta = items.map(function (it) { return { aset_id: it.aset_id, jumlah: pinjamAngka_(it.jumlah_diminta) }; });
  return Object.assign(pinjamTanpaRahasia_(p), {
    items: items,
    dokumen: repoGetAll_('DOKUMEN').filter(function (d) { return d.pinjam_id === p.id; }),
    perpanjangan: repoGetAll_('PERPANJANGAN').filter(function (r) { return r.pinjam_id === p.id; }),
    transisi_berikut: Object.prototype.hasOwnProperty.call(SIPAKAT.TRANSISI, p.status) ? SIPAKAT.TRANSISI[p.status].slice() : [],
    syarat: pinjamSyarat_(p.skema || saran.skema, lama),
    saran_skema: saran,
    cek_stok: pinjamCekStok_(minta, mulai, selesai, pinjamOpsiStok_(p.id, false)),
    terlambat_hari: pinjamTerlambat_(p, hariIni_())
  });
}

// ------------------------------------------------------------------ simpan (entri admin)

/**
 * Membuat permohonan (sumber Admin) atau mengubahnya selama Diajukan/Diverifikasi. Tanggal lampau boleh
 * (entri peminjaman kertas). Galat isian dikembalikan per field: {ok:false, galat}; sukses: {ok:true, id, kode_tiket}.
 */
function pinjamSimpan(header, items) {
  requireAdmin_();
  header = header && typeof header === 'object' ? header : {};
  return repoWithLock_(function () {
    var lama = null;
    if (header.id) {
      lama = repoGetById_('PEMINJAMAN', header.id);
      if (!lama) throw new Error('Permohonan dengan id "' + header.id + '" tidak ditemukan. Muat ulang daftar permohonan.');
      if (lama.status !== SIPAKAT.STATUS.DIAJUKAN && lama.status !== SIPAKAT.STATUS.DIVERIFIKASI) {
        throw new Error('Permohonan ' + lama.id + ' berstatus "' + lama.status + '" dan tidak dapat diubah lagi. ' +
          'Perubahan hanya boleh selama Diajukan atau Diverifikasi.');
      }
    }
    var hari = hariIni_();
    var mulai = typeof header.tanggal_mulai === 'string' ? header.tanggal_mulai : '';
    var data = {};
    Object.keys(header).forEach(function (k) { data[k] = header[k]; });
    data.items = items;
    data.setuju_ketentuan = true;
    var v = permohonanValidasi_(data, {
      hariIni: pinjamTanggalSah_(mulai) && mulai < hari ? mulai : hari,
      asetList: repoGetAll_('ASET'),
      kategoriKunci: Object.keys(SIPAKAT.KATEGORI_PEMINJAM),
      maksHariPenempatan: pengaturanGet_('MAKS_HARI_PENEMPATAN', '30')
    });
    var galat = {};
    Object.keys(v.galat || {}).forEach(function (k) { galat[k] = v.galat[k]; });
    var b = v.bersih || {};

    var pilih = pinjamTeks_(header.skema);
    if (pilih && pinjamNilaiSkema_().indexOf(pilih) === -1) {
      galat.skema = 'Skema harus salah satu dari: ' + pinjamNilaiSkema_().join(', ') + '.';
    } else if (pilih && lama && lama.status === SIPAKAT.STATUS.DIVERIFIKASI && lama.skema && pilih !== lama.skema) {
      galat.skema = 'Skema sudah diverifikasi sebagai "' + lama.skema + '". Skema tidak dapat diganti setelah verifikasi.';
    }
    var skema = pilih || (lama && lama.skema) || '';
    if (!skema) {
      var tentu = skemaTentukan(b.kategori_peminjam || header.kategori_peminjam, b.instansi_peminjam || header.instansi_peminjam);
      skema = tentu.dilayani && !tentu.perlu_verifikasi ? tentu.skema : '';
    }
    if (!galat.skema && skema && !galat.tanggal_mulai && !galat.tanggal_selesai && pinjamTanggalSah_(b.tanggal_mulai) &&
      pinjamTanggalSah_(b.tanggal_selesai)) {
      var lamaHari = selisihHari_(b.tanggal_mulai, b.tanggal_selesai) + 1;
      var syarat = pinjamSyarat_(skema, lamaHari);
      if (syarat.batas_hari && lamaHari > syarat.batas_hari && skema !== SIPAKAT.SKEMA.PENGGUNAAN_SEMENTARA) {
        galat.tanggal_selesai = 'Lama peminjaman ' + lamaHari + ' hari melebihi batas skema ' + skema + ' ' +
          syarat.batas_hari + ' hari.';
      }
    }
    var tambahan = {};
    ['nip_pj', 'nomor_surat_permohonan'].forEach(function (k) {
      if (header[k] !== undefined) tambahan[k] = pinjamTeks_(header[k]);
    });
    if (header.catatan !== undefined) tambahan.catatan = pinjamTeks_(header.catatan, SIPAKAT.BATAS.TEKS_PANJANG);
    if (header.tanggal_surat_permohonan !== undefined) {
      var tgl = pinjamTeks_(header.tanggal_surat_permohonan);
      if (tgl && !pinjamTanggalSah_(tgl)) galat.tanggal_surat_permohonan = 'Tanggal surat permohonan harus berformat yyyy-MM-dd.';
      tambahan.tanggal_surat_permohonan = tgl;
    }
    if (!v.ok || Object.keys(galat).length) return { ok: false, galat: galat };

    var baris = {};
    Object.keys(b).forEach(function (k) { if (k !== 'items') baris[k] = b[k]; });
    Object.keys(tambahan).forEach(function (k) { baris[k] = tambahan[k]; });
    baris.skema = skema;
    var tersimpan;
    if (lama) {
      tersimpan = repoUpdate_('PEMINJAMAN', lama.id, baris);
      pinjamItemsDari_(lama.id).forEach(function (it) { repoDelete_('PINJAM_ITEM', it.id); });
    } else {
      baris.kode_tiket = typeof tiketBuatKode_ === 'function' ? tiketBuatKode_() : '';
      baris.pin_hash = '';
      baris.sumber = SIPAKAT.SUMBER_PERMOHONAN.ADMIN;
      baris.status = SIPAKAT.STATUS.DIAJUKAN;
      baris.tampil_peta = false;
      baris.abaikan_cadangan = false;
      baris.tindak_lanjut = '';
      tersimpan = repoInsert_('PEMINJAMAN', baris);
    }
    (b.items || []).forEach(function (it) {
      repoInsert_('PINJAM_ITEM', {
        pinjam_id: tersimpan.id, aset_id: it.aset_id, nama_barang: it.nama_barang, satuan: it.satuan,
        jumlah_diminta: it.jumlah, jumlah_disetujui: 0, jumlah_serah: 0, kondisi_serah: '', jumlah_kembali: 0,
        kondisi_kembali: '', jumlah_rusak: 0, jumlah_hilang: 0, catatan: ''
      });
    });
    logAksi_(lama ? 'UBAH' : 'BUAT', 'PEMINJAMAN', tersimpan.id, (lama ? 'Diubah admin' : 'Dicatat admin') + ', skema "' +
      skema + '", ' + (b.items || []).length + ' barang.');
    return { ok: true, id: tersimpan.id, kode_tiket: tersimpan.kode_tiket };
  });
}

// ------------------------------------------------------------------ perubahan status

function pinjamVerifikasi(id, data) {
  requireAdmin_();
  data = data && typeof data === 'object' ? data : {};
  return pinjamUbahStatus_(id, [SIPAKAT.STATUS.DIVERIFIKASI], function (p) {
    var skema = typeof data.skema === 'string' ? data.skema : '';
    if (pinjamNilaiSkema_().indexOf(skema) === -1) {
      throw new Error('Pilih skema peminjaman: ' + pinjamNilaiSkema_().join(', ') + '. Skema wajib diisi sebelum verifikasi.');
    }
    var saran = skemaTentukan(p.kategori_peminjam, p.instansi_peminjam);
    var catatan = pinjamTeks_(data.catatan, SIPAKAT.BATAS.TEKS_PANJANG);
    var timpa = skema !== saran.skema;
    var saranTeks = saran.skema ? '"' + saran.skema + '"' : 'tidak ada (kategori ini tidak dilayani atau tidak dikenal)';
    if (timpa && !catatan) {
      throw new Error('Skema "' + skema + '" berbeda dari saran sistem untuk kategori peminjam ini: ' + saranTeks +
        '. Tulis catatan alasan penimpaan, lalu verifikasi lagi.');
    }
    return {
      ke: SIPAKAT.STATUS.DIVERIFIKASI,
      patch: { skema: skema, catatan: catatan ? pinjamTambahCatatan_(p.catatan, 'Verifikasi: ' + catatan) : undefined },
      tulis: function () {
        if (timpa) logAksi_('TIMPA_SKEMA', 'PEMINJAMAN', p.id, 'Saran sistem ' + saranTeks + ' ditimpa menjadi "' + skema + '": ' + catatan);
      },
      aksi: 'VERIFIKASI',
      ringkasan: 'Skema "' + skema + '"'
    };
  });
}

function pinjamSetujui(id, data) {
  requireAdmin_();
  data = data && typeof data === 'object' ? data : {};
  return pinjamUbahStatus_(id, [SIPAKAT.STATUS.DISETUJUI], function (p, items) {
    if (!p.skema) {
      throw new Error('Permohonan ' + p.id + ' belum punya skema. Tetapkan skema lewat verifikasi dulu, lalu setujui.');
    }
    var masukan = pinjamMasukanItem_(items, data.items, 'jumlah_disetujui', 'disetujui', function () {
      return { nilai: 9999, sebutan: 'batas' };
    });
    var jumlah = masukan.jumlah;
    if (!items.some(function (it) { return jumlah[it.id] > 0; })) {
      throw new Error('Isi jumlah disetujui minimal satu unit pada satu barang. Untuk menolak seluruhnya, pakai Tolak.');
    }
    var periode = pinjamPeriode_(p);
    var syarat = pinjamSyarat_(p.skema, periode.lama);
    pinjamCekBatas_(p.skema, periode.lama, syarat, 'Lama peminjaman');

    var minta = items.map(function (it) { return { aset_id: it.aset_id, jumlah: jumlah[it.id] }; });
    var cek = pinjamCekStok_(minta, periode.mulai, periode.selesai, pinjamOpsiStok_(p.id, false));
    var keras = cek.galat.filter(function (g) { return g.kode !== 'DI_BAWAH_CADANGAN'; });
    var cadangan = cek.galat.filter(function (g) { return g.kode === 'DI_BAWAH_CADANGAN'; });
    if (keras.length) {
      throw new Error('Belum dapat disetujui: ' + pinjamPesanStok_(keras) +
        ' Kurangi jumlah disetujui atau tunggu barang kembali.');
    }
    var alasan = pinjamTeks_(data.alasan, SIPAKAT.BATAS.TEKS_PANJANG);
    var abaikan = cadangan.length > 0;
    if (abaikan && !(data.abaikan_cadangan === true && alasan)) {
      throw new Error('Belum dapat disetujui: ' + pinjamPesanStok_(cadangan) +
        ' Kurangi jumlah, atau bila memang harus keluar, centang "abaikan cadangan siaga" dan isi alasannya.');
    }
    return {
      ke: SIPAKAT.STATUS.DISETUJUI,
      patch: {
        abaikan_cadangan: abaikan,
        catatan: abaikan ? pinjamTambahCatatan_(p.catatan, 'Cadangan siaga diabaikan: ' + alasan) : undefined
      },
      tulis: function () {
        items.forEach(function (it) { repoUpdate_('PINJAM_ITEM', it.id, { jumlah_disetujui: jumlah[it.id] }); });
        if (abaikan) {
          logAksi_('ABAIKAN_CADANGAN', 'PEMINJAMAN', p.id, 'Cadangan siaga diabaikan. Alasan: ' + alasan + ' | ' +
            pinjamPesanStok_(cadangan));
        }
      },
      aksi: 'SETUJUI',
      ringkasan: items.map(function (it) { return it.aset_id + ' x ' + jumlah[it.id]; }).join(', '),
      peringatan: (syarat.peringatan || []).slice()
    };
  });
}

function pinjamTolak(id, alasan) {
  requireAdmin_();
  return pinjamUbahStatus_(id, [SIPAKAT.STATUS.DITOLAK], function () {
    var teks = pinjamTeks_(alasan, SIPAKAT.BATAS.TEKS_PANJANG);
    if (!teks) throw new Error('Tulis alasan penolakan; alasan ini ditampilkan kepada pemohon saat melacak tiket.');
    return { ke: SIPAKAT.STATUS.DITOLAK, patch: { alasan_tolak: teks }, aksi: 'TOLAK', ringkasan: teks };
  });
}

function pinjamBatalkan(id, alasan) {
  requireAdmin_();
  return pinjamUbahStatus_(id, [SIPAKAT.STATUS.DIBATALKAN], function (p) {
    var teks = pinjamTeks_(alasan, SIPAKAT.BATAS.TEKS_PANJANG);
    if (!teks) throw new Error('Tulis alasan pembatalan; alasan ini ditampilkan kepada pemohon saat melacak tiket.');
    return {
      ke: SIPAKAT.STATUS.DIBATALKAN,
      patch: { alasan_tolak: teks, catatan: pinjamTambahCatatan_(p.catatan, 'Dibatalkan admin: ' + teks) },
      aksi: 'BATAL',
      ringkasan: 'Dibatalkan admin: ' + teks
    };
  });
}

/** Untuk PublicApi (tiket sudah diautentikasi pemanggil). Hanya saat Diajukan/Diverifikasi. */
function pinjamBatalOlehPemohon_(pinjamId, alasan) {
  return pinjamUbahStatus_(pinjamId, [SIPAKAT.STATUS.DIBATALKAN], function (p) {
    if (p.status !== SIPAKAT.STATUS.DIAJUKAN && p.status !== SIPAKAT.STATUS.DIVERIFIKASI) {
      throw new Error('Permohonan ' + p.id + ' berstatus "' + p.status + '" dan tidak dapat dibatalkan dari portal. ' +
        'Hubungi BPBD untuk membatalkan.');
    }
    var teks = pinjamTeks_(alasan, SIPAKAT.BATAS.TEKS_PANJANG) || '(tanpa alasan)';
    return {
      ke: SIPAKAT.STATUS.DIBATALKAN,
      patch: { catatan: pinjamTambahCatatan_(p.catatan, 'Dibatalkan pemohon lewat portal: ' + teks) },
      aksi: 'BATAL_PEMOHON',
      ringkasan: 'Dibatalkan pemohon lewat portal: ' + teks
    };
  });
}

function pinjamSerahkan(id, data) {
  requireAdmin_();
  data = data && typeof data === 'object' ? data : {};
  return pinjamUbahStatus_(id, [SIPAKAT.STATUS.DISERAHKAN], function (p, items) {
    var mulai = String(p.tanggal_mulai || '').slice(0, 10);
    var selesai = String(p.tanggal_selesai || '').slice(0, 10);
    var lama = pinjamTanggalSah_(mulai) && pinjamTanggalSah_(selesai) ? selisihHari_(mulai, selesai) + 1 : 0;
    var syarat = pinjamSyarat_(p.skema, lama);
    var terbit = {};
    repoGetAll_('DOKUMEN').forEach(function (d) { if (d.pinjam_id === p.id) terbit[d.jenis_dok] = true; });
    var kurang = (syarat.dokumen || []).filter(function (d) {
      return d.jenis_dok && d.wajib !== false && (d.tahap === 'sebelum_serah' || d.tahap === 'saat_serah') && !terbit[d.jenis_dok];
    });
    if (!p.skema || kurang.length) {
      throw new Error(!p.skema
        ? 'Permohonan ' + p.id + ' belum punya skema, sehingga dokumen serah terima belum dapat ditentukan.'
        : 'Dokumen berikut belum diterbitkan untuk permohonan ini: ' + kurang.map(function (d) { return d.label; }).join(', ') +
          '. Terbitkan lewat tombol Dokumen pada rincian permohonan, lalu ulangi serah terima.');
    }

    var galat = [];
    var hari = hariIni_();
    var tgl = pinjamTeks_(data.tanggal_serah);
    var dibuat = String(p.dibuat || '').slice(0, 10);
    if (!pinjamTanggalSah_(tgl)) galat.push('Isi tanggal serah dengan format yyyy-MM-dd.');
    else if (tgl > hari) galat.push('Tanggal serah (' + tgl + ') tidak boleh setelah hari ini (' + hari + ').');
    else if (pinjamTanggalSah_(dibuat) && tgl < dibuat) {
      galat.push('Tanggal serah (' + tgl + ') tidak boleh sebelum permohonan dicatat (' + dibuat + ').');
    }
    var petugas = pinjamTeks_(data.petugas_serah);
    if (!petugas) galat.push('Isi nama petugas BPBD yang menyerahkan barang.');
    var lokasiId = pinjamTeks_(data.lokasi_id);
    if (lokasiId && !repoGetById_('LOKASI', lokasiId)) {
      galat.push('Lokasi ' + lokasiId + ' tidak ditemukan. Pilih lokasi dari daftar atau kosongkan.');
    }
    var jumlah = {};
    try {
      var masukan = pinjamMasukanItem_(items, data.items, 'jumlah_serah', 'diserahkan', function (it) {
        return { nilai: pinjamAngka_(it.jumlah_disetujui), sebutan: 'jumlah disetujui' };
      });
      jumlah = masukan.jumlah;
      var ada = false;
      items.forEach(function (it) {
        if (!jumlah[it.id]) return;
        ada = true;
        var kondisi = pinjamTeks_(masukan.entri[it.id].kondisi_serah);
        if (SIPAKAT.KONDISI_LAYAK.indexOf(kondisi) === -1) {
          galat.push('Kondisi serah ' + pinjamLabelItem_(it) + ' harus ' + SIPAKAT.KONDISI_LAYAK.join(' atau ') +
            '; barang yang rusak berat tidak boleh diserahkan.');
        }
        jumlah[it.id] = { n: jumlah[it.id], kondisi: kondisi };
      });
      if (!ada) galat.push('Isi jumlah diserahkan minimal satu unit pada satu barang.');
    } catch (e) {
      galat.push(e.message);
    }
    if (galat.length) throw new Error(galat.join(' '));

    return {
      ke: SIPAKAT.STATUS.DISERAHKAN,
      patch: { tanggal_serah: tgl, petugas_serah: petugas, lokasi_id: lokasiId, tampil_peta: data.tampil_peta === true },
      tulis: function () {
        items.forEach(function (it) {
          var j = jumlah[it.id];
          repoUpdate_('PINJAM_ITEM', it.id, { jumlah_serah: j ? j.n : 0, kondisi_serah: j ? j.kondisi : '' });
        });
      },
      aksi: 'SERAHKAN',
      ringkasan: 'Diserahkan ' + tgl + ' oleh ' + petugas
    };
  });
}

function pinjamKembalikan(id, data) {
  requireAdmin_();
  data = data && typeof data === 'object' ? data : {};
  return pinjamUbahStatus_(id, [SIPAKAT.STATUS.KEMBALI_SEBAGIAN, SIPAKAT.STATUS.SELESAI], function (p, items) {
    var galat = [];
    var hari = hariIni_();
    var tgl = pinjamTeks_(data.tanggal_kembali);
    var serah = String(p.tanggal_serah || '').slice(0, 10);
    if (!pinjamTanggalSah_(tgl)) galat.push('Isi tanggal kembali dengan format yyyy-MM-dd.');
    else if (tgl > hari) galat.push('Tanggal kembali (' + tgl + ') tidak boleh setelah hari ini (' + hari + ').');
    else if (pinjamTanggalSah_(serah) && tgl < serah) {
      galat.push('Tanggal kembali (' + tgl + ') tidak boleh sebelum tanggal serah (' + serah + ').');
    }
    var petugas = pinjamTeks_(data.petugas_terima);
    if (!petugas) galat.push('Isi nama petugas BPBD yang menerima barang kembali.');
    var h = pinjamHitungKembali_(items, data.items);
    galat = galat.concat(h.galat);
    if (galat.length) throw new Error(galat.join(' '));

    // Penyesuaian aset: rusak dan hilang batch ini dikurangkan dari baris ASET sumber.
    var ubah = [];
    var perAset = {};
    h.items.forEach(function (baru, i) {
      var lama = items[i];
      var rusak = baru.jumlah_rusak - pinjamAngka_(lama.jumlah_rusak);
      var hilang = baru.jumlah_hilang - pinjamAngka_(lama.jumlah_hilang);
      var berubah = baru.jumlah_kembali !== pinjamAngka_(lama.jumlah_kembali) || hilang > 0 || rusak > 0 ||
        baru.catatan !== String(lama.catatan || '');
      if (berubah) ubah.push(baru);
      if (rusak + hilang > 0) {
        perAset[baru.aset_id] = (perAset[baru.aset_id] || 0) + rusak + hilang;
        ubah[ubah.length - 1]._rusak = rusak;
        ubah[ubah.length - 1]._hilang = hilang;
      }
    });
    var asetSumber = {};
    Object.keys(perAset).forEach(function (asetId) {
      var a = repoGetById_('ASET', asetId);
      if (!a) {
        galat.push('Aset ' + asetId + ' tidak ditemukan, sehingga penyesuaian rusak/hilang tidak dapat dilakukan. ' +
          'Periksa daftar aset lalu ulangi pengembalian.');
      } else if (pinjamAngka_(a.jumlah) < perAset[asetId]) {
        galat.push('Jumlah aset ' + (a.nama_barang || asetId) + ' (' + asetId + ') tinggal ' + pinjamAngka_(a.jumlah) +
          ', kurang dari ' + perAset[asetId] + ' unit rusak/hilang yang harus dikurangkan. Periksa data aset lalu ulangi.');
      }
      asetSumber[asetId] = a;
    });
    if (galat.length) throw new Error(galat.join(' '));

    var adaMasalah = Object.keys(perAset).length > 0;
    var ke = h.lunas ? SIPAKAT.STATUS.SELESAI : SIPAKAT.STATUS.KEMBALI_SEBAGIAN;
    return {
      ke: ke,
      patch: {
        petugas_terima: petugas,
        tanggal_kembali: h.lunas ? tgl : undefined,
        tindak_lanjut: adaMasalah ? 'Perlu' : undefined
      },
      tulis: function () {
        ubah.forEach(function (it) {
          repoUpdate_('PINJAM_ITEM', it.id, {
            jumlah_kembali: it.jumlah_kembali, kondisi_kembali: it.kondisi_kembali, jumlah_rusak: it.jumlah_rusak,
            jumlah_hilang: it.jumlah_hilang, catatan: it.catatan
          });
          var rusak = it._rusak || 0;
          var hilang = it._hilang || 0;
          if (rusak + hilang === 0) return;
          var sumber = repoGetById_('ASET', it.aset_id);
          repoUpdate_('ASET', sumber.id, { jumlah: pinjamAngka_(sumber.jumlah) - rusak - hilang });
          var ringkas = 'Dikurangi ' + rusak + ' rusak dan ' + hilang + ' hilang dari peminjaman ' + p.id;
          if (rusak > 0) {
            var salin = {};
            Object.keys(sumber).forEach(function (k) { salin[k] = sumber[k]; });
            salin.id = '';
            salin.dibuat = '';
            salin.diubah = '';
            salin.jumlah = rusak;
            salin.kondisi = it.kondisi_kembali === 'Rusak Ringan' || it.kondisi_kembali === 'Rusak Berat'
              ? it.kondisi_kembali : 'Rusak Berat';
            salin.dapat_dipinjam = false;
            salin.cadangan_siaga = 0;
            salin.keterangan = 'Rusak saat dikembalikan dari peminjaman ' + p.id + (p.kode_tiket ? ' (' + p.kode_tiket + ')' : '') +
              ' tanggal ' + tgl + '. Asal baris aset ' + sumber.id + '.';
            var baris = repoInsert_('ASET', salin);
            ringkas += '; baris rusak baru ' + baris.id + ' (' + salin.kondisi + ')';
          }
          logAksi_('SESUAI_KEMBALI', 'ASET', sumber.id, ringkas + '.');
        });
      },
      aksi: h.lunas ? 'KEMBALI_PENUH' : 'KEMBALI_SEBAGIAN',
      ringkasan: 'Pengembalian ' + tgl + ' diterima ' + petugas
    };
  });
}

function tindakLanjutSelesai(id, catatan) {
  requireAdmin_();
  return repoWithLock_(function () {
    var p = repoGetById_('PEMINJAMAN', id);
    if (!p) throw new Error('Permohonan dengan id "' + id + '" tidak ditemukan. Muat ulang daftar permohonan.');
    if (p.tindak_lanjut !== 'Perlu') {
      throw new Error('Permohonan ' + p.id + ' tidak sedang menunggu tindak lanjut (status tindak lanjut: "' +
        (p.tindak_lanjut || 'kosong') + '").');
    }
    var teks = pinjamTeks_(catatan, SIPAKAT.BATAS.TEKS_PANJANG);
    if (!teks) throw new Error('Tulis catatan tindak lanjut (mis. perbaikan, penggantian, atau berita acara kerusakan).');
    var baru = repoUpdate_('PEMINJAMAN', p.id, { tindak_lanjut: 'Selesai', catatan_tindak_lanjut: teks });
    logAksi_('TINDAK_LANJUT', 'PEMINJAMAN', p.id, teks);
    return { ok: true, pinjam: pinjamTanpaRahasia_(baru) };
  });
}

// ------------------------------------------------------------------ perpanjangan

/** Untuk PublicApi dan admin. oleh ∈ 'Portal','Admin'. Mengembalikan baris PERPANJANGAN baru. */
function perpanjanganAjukan_(pinjamId, tanggalBaru, alasan, oleh) {
  return repoWithLock_(function () {
    var p = repoGetById_('PEMINJAMAN', pinjamId);
    if (!p) throw new Error('Permohonan dengan id "' + pinjamId + '" tidak ditemukan.');
    if (SIPAKAT.STATUS_MENAHAN_STOK.indexOf(p.status) === -1) {
      throw new Error('Perpanjangan hanya dapat diajukan untuk peminjaman berstatus ' + SIPAKAT.STATUS_MENAHAN_STOK.join(', ') +
        '; permohonan ' + p.id + ' berstatus "' + p.status + '".');
    }
    if (oleh !== 'Portal' && oleh !== 'Admin') throw new Error('Pengaju perpanjangan harus "Portal" atau "Admin".');
    var selesai = String(p.tanggal_selesai || '').slice(0, 10);
    if (!pinjamTanggalSah_(tanggalBaru)) throw new Error('Isi tanggal selesai baru dengan format yyyy-MM-dd.');
    if (pinjamTanggalSah_(selesai) && tanggalBaru <= selesai) {
      throw new Error('Tanggal selesai baru harus setelah tanggal selesai sekarang (' + selesai + ').');
    }
    var teks = pinjamTeks_(alasan, SIPAKAT.BATAS.TEKS_PANJANG);
    if (!teks) throw new Error('Tulis alasan perpanjangan.');
    var menunggu = repoGetAll_('PERPANJANGAN').some(function (r) {
      return r.pinjam_id === p.id && r.status === SIPAKAT.STATUS_PERPANJANGAN.DIAJUKAN;
    });
    if (menunggu) throw new Error('Masih ada permohonan perpanjangan yang menunggu keputusan untuk peminjaman ini.');
    var baris = repoInsert_('PERPANJANGAN', {
      pinjam_id: p.id, tanggal_selesai_lama: selesai, tanggal_selesai_baru: tanggalBaru, alasan: teks,
      status: SIPAKAT.STATUS_PERPANJANGAN.DIAJUKAN, diajukan_oleh: oleh, catatan_putusan: '', diputus: ''
    });
    logAksi_('PERPANJANGAN_AJU', 'PERPANJANGAN', baris.id, p.id + ': ' + selesai + ' -> ' + tanggalBaru + ' (' + oleh + ')');
    return baris;
  });
}

function perpanjanganList(status) {
  requireAdmin_();
  var pinjam = {};
  repoGetAll_('PEMINJAMAN').forEach(function (p) { pinjam[p.id] = p; });
  return repoGetAll_('PERPANJANGAN').filter(function (r) { return !status || r.status === status; }).map(function (r) {
    var p = pinjam[r.pinjam_id] || {};
    return Object.assign({}, r, {
      kode_tiket: p.kode_tiket || '', instansi_peminjam: p.instansi_peminjam || '', status_pinjam: p.status || ''
    });
  }).sort(function (a, b) { return String(b.dibuat) < String(a.dibuat) ? -1 : String(b.dibuat) > String(a.dibuat) ? 1 : 0; });
}

function perpanjanganPutus(id, setuju, catatan) {
  requireAdmin_();
  return repoWithLock_(function () {
    var r = repoGetById_('PERPANJANGAN', id);
    if (!r) throw new Error('Permohonan perpanjangan "' + id + '" tidak ditemukan. Muat ulang daftar perpanjangan.');
    if (r.status !== SIPAKAT.STATUS_PERPANJANGAN.DIAJUKAN) {
      throw new Error('Permohonan perpanjangan ' + r.id + ' sudah diputus (' + r.status + ').');
    }
    var teks = pinjamTeks_(catatan, SIPAKAT.BATAS.TEKS_PANJANG);
    if (setuju !== true) {
      if (!teks) throw new Error('Tulis alasan penolakan perpanjangan di catatan.');
      var ditolak = repoUpdate_('PERPANJANGAN', r.id, { status: SIPAKAT.STATUS_PERPANJANGAN.DITOLAK, catatan_putusan: teks, diputus: nowIso_() });
      logAksi_('PERPANJANGAN_TOLAK', 'PERPANJANGAN', r.id, r.pinjam_id + ': ' + teks);
      return { ok: true, perpanjangan: ditolak, peringatan: [] };
    }
    var p = repoGetById_('PEMINJAMAN', r.pinjam_id);
    if (!p) throw new Error('Peminjaman ' + r.pinjam_id + ' untuk perpanjangan ini tidak ditemukan.');
    if (SIPAKAT.STATUS_MENAHAN_STOK.indexOf(p.status) === -1) {
      throw new Error('Peminjaman ' + p.id + ' berstatus "' + p.status + '", sehingga perpanjangan tidak dapat disetujui. Tolak perpanjangan ini.');
    }
    var periode = pinjamPeriode_(p);
    var baru = String(r.tanggal_selesai_baru || '').slice(0, 10);
    if (!pinjamTanggalSah_(baru) || baru <= periode.selesai) {
      throw new Error('Tanggal selesai baru (' + baru + ') tidak lagi setelah tanggal selesai sekarang (' + periode.selesai +
        '). Tolak perpanjangan ini.');
    }
    var lama = selisihHari_(periode.mulai, baru) + 1;
    var syarat = pinjamSyarat_(p.skema, lama);
    pinjamCekBatas_(p.skema, lama, syarat, 'Periode setelah perpanjangan');
    var minta = pinjamItemsDari_(p.id).map(function (it) { return { aset_id: it.aset_id, jumlah: stokTahanan(p, it) }; })
      .filter(function (m) { return m.jumlah > 0; });
    var cek = pinjamCekStok_(minta, pinjamTambahHari_(periode.selesai, 1), baru,
      pinjamOpsiStok_(p.id, benar_(p.abaikan_cadangan)));
    if (!cek.ok) {
      throw new Error('Perpanjangan belum dapat disetujui: ' + pinjamPesanStok_(cek.galat) +
        ' Tolak perpanjangan atau atur ulang peminjaman lain.');
    }
    var pinjamBaru = repoUpdate_('PEMINJAMAN', p.id, { tanggal_selesai: baru, pengingat_terakhir: '' });
    var disetujui = repoUpdate_('PERPANJANGAN', r.id, { status: SIPAKAT.STATUS_PERPANJANGAN.DISETUJUI, catatan_putusan: teks, diputus: nowIso_() });
    logAksi_('PERPANJANGAN_SETUJU', 'PEMINJAMAN', p.id, 'Tanggal selesai ' + periode.selesai + ' -> ' + baru + (teks ? '. ' + teks : ''));
    return { ok: true, perpanjangan: disetujui, pinjam: pinjamTanpaRahasia_(pinjamBaru), peringatan: (syarat.peringatan || []).slice() };
  });
}
