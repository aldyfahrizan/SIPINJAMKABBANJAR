/**
 * SIPAKAT — aset, lokasi, dan paket peralatan (admin).
 * Kontrak: docs/KONTRAK.md bagian `src/Aset.gs`. Dites di tests/aset.test.js.
 * Data tidak sah atau penolakan = melempar Error berpesan Indonesia; berhasil = baris tersimpan.
 */

// ---------------------------------------------------------------- pembantu

function asetTeks_(v) {
  return v === undefined || v === null ? '' : String(v).trim();
}

/** Bilangan bulat >= 0 dari angka atau teks angka; selain itu null. */
function asetBulat_(v) {
  var s = asetTeks_(v);
  return /^\d{1,9}$/.test(s) ? Number(s) : null;
}

/** Angka unit dari Sheet: kosong atau bukan angka dibaca 0. */
function asetAngka_(v) {
  var n = Number(v);
  return isFinite(n) && n > 0 ? n : 0;
}

function asetCariId_(daftar, id) {
  var kunci = asetTeks_(id);
  if (!kunci) return null;
  for (var i = 0; i < daftar.length; i++) {
    if (String(daftar[i].id) === kunci) return daftar[i];
  }
  return null;
}

function asetLemparGalat_(galat) {
  throw new Error(Object.keys(galat).map(function (k) { return galat[k]; }).join(' '));
}

function asetHapusCachePeta_() {
  if (typeof petaHapusCache_ === 'function') petaHapusCache_();
}

/** Unit aset ini yang sedang ditahan peminjaman (Disetujui atau masih di luar). */
function asetTahanan_(asetId) {
  var pinjam = {};
  repoGetAll_('PEMINJAMAN').forEach(function (p) { pinjam[p.id] = p; });
  var total = 0;
  repoGetAll_('PINJAM_ITEM').forEach(function (item) {
    if (String(item.aset_id) === String(asetId)) total += stokTahanan(pinjam[item.pinjam_id], item);
  });
  return total;
}

function asetPetaNamaLokasi_() {
  var peta = {};
  repoGetAll_('LOKASI').forEach(function (l) { peta[l.id] = l.nama_lokasi; });
  return peta;
}

// ---------------------------------------------------------------- aset

/** Murni. → {ok, galat:{field: pesan}} */
function asetValidasi_(obj) {
  obj = obj || {};
  var galat = {};
  var nama = asetTeks_(obj.nama_barang);
  if (!nama) galat.nama_barang = 'Nama barang wajib diisi.';
  else if (nama.length > SIPAKAT.BATAS.TEKS_PENDEK) {
    galat.nama_barang = 'Nama barang paling panjang ' + SIPAKAT.BATAS.TEKS_PENDEK + ' karakter.';
  }
  if (SIPAKAT.KATEGORI_ASET.indexOf(obj.kategori) === -1) {
    galat.kategori = 'Kategori harus salah satu dari: ' + SIPAKAT.KATEGORI_ASET.join(', ') + '.';
  }
  if (SIPAKAT.KONDISI.indexOf(obj.kondisi) === -1) {
    galat.kondisi = 'Kondisi harus salah satu dari: ' + SIPAKAT.KONDISI.join(', ') + '.';
  }
  if (!asetTeks_(obj.satuan)) galat.satuan = 'Satuan wajib diisi, misalnya unit, buah, atau rol.';
  if (!asetTeks_(obj.lokasi_id)) galat.lokasi_id = 'Lokasi penyimpanan wajib dipilih.';

  var jumlah = asetBulat_(obj.jumlah);
  if (jumlah === null) galat.jumlah = 'Jumlah harus bilangan bulat, 0 atau lebih.';

  var cadangan = asetTeks_(obj.cadangan_siaga) === '' ? 0 : asetBulat_(obj.cadangan_siaga);
  if (cadangan === null) galat.cadangan_siaga = 'Cadangan siaga harus bilangan bulat, 0 atau lebih.';
  else if (jumlah !== null && cadangan > jumlah) {
    galat.cadangan_siaga = 'Cadangan siaga tidak boleh melebihi jumlah barang (' + jumlah + ').';
  }

  if (asetTeks_(obj.tahun_perolehan) !== '') {
    var tahun = asetBulat_(obj.tahun_perolehan);
    var maks = new Date().getFullYear() + 1;
    if (tahun === null || tahun < 1990 || tahun > maks) {
      galat.tahun_perolehan = 'Tahun perolehan harus antara 1990 dan ' + maks + ', atau dikosongkan.';
    }
  }

  var foto = asetTeks_(obj.foto_url);
  if (foto && foto.indexOf('https://') !== 0) galat.foto_url = 'Alamat foto harus diawali https://.';

  return { ok: Object.keys(galat).length === 0, galat: galat };
}

/** Hanya kolom ASET yang boleh diisi klien; yang tidak dikirim (undefined) dilewati. */
function asetBersih_(obj) {
  var bersih = {};
  SIPAKAT.HEADERS.ASET.forEach(function (k) {
    if (k === 'id' || k === 'dibuat' || k === 'diubah' || obj[k] === undefined) return;
    if (k === 'dapat_dipinjam' || k === 'kritis_karhutla') bersih[k] = benar_(obj[k]) ? 'TRUE' : 'FALSE';
    else if (k === 'jumlah') bersih[k] = asetBulat_(obj[k]);
    else if (k === 'cadangan_siaga') bersih[k] = asetBulat_(obj[k]) || 0;
    else if (k === 'tahun_perolehan') bersih[k] = asetTeks_(obj[k]) === '' ? '' : asetBulat_(obj[k]);
    else bersih[k] = asetTeks_(obj[k]);
  });
  return bersih;
}

function asetList(filter) {
  requireAdmin_();
  filter = filter || {};
  var semua = repoGetAll_('ASET');
  var namaLokasi = asetPetaNamaLokasi_();
  var hari = hariIni_();
  var stok = stokTersediaPeriode(semua, repoGetAll_('PEMINJAMAN'), repoGetAll_('PINJAM_ITEM'), hari, hari,
    { hariIni: hari, statusSiaga: pengaturanGet_('STATUS_SIAGA_KARHUTLA', 'Normal') });
  var cari = asetTeks_(filter.cari).toLowerCase();
  var bidangCari = ['nama_barang', 'jenis', 'merk', 'tipe', 'kode_barang'];

  return semua.filter(function (a) {
    if (filter.kategori && a.kategori !== filter.kategori) return false;
    if (filter.lokasi_id && String(a.lokasi_id) !== String(filter.lokasi_id)) return false;
    if (filter.kondisi && a.kondisi !== filter.kondisi) return false;
    if (!cari) return true;
    return bidangCari.some(function (k) { return asetTeks_(a[k]).toLowerCase().indexOf(cari) !== -1; });
  }).map(function (a) {
    a.nama_lokasi = namaLokasi[a.lokasi_id] || '';
    a.tersedia_sekarang = stok[a.id] ? stok[a.id].tersedia : 0;
    return a;
  });
}

function asetSave(obj) {
  requireAdmin_();
  obj = obj || {};
  var v = asetValidasi_(obj);
  if (!v.ok) asetLemparGalat_(v.galat);

  return repoWithLock_(function () {
    if (!asetCariId_(repoGetAll_('LOKASI'), obj.lokasi_id)) {
      throw new Error('Lokasi penyimpanan tidak ditemukan. Muat ulang daftar lokasi lalu pilih kembali.');
    }
    var data = asetBersih_(obj);
    var id = asetTeks_(obj.id);
    var simpan;
    if (id) {
      var lama = asetCariId_(repoGetAll_('ASET'), id);
      if (!lama) throw new Error('Aset ' + id + ' tidak ditemukan.');
      if (data.jumlah < asetAngka_(lama.jumlah)) {
        var ditahan = asetTahanan_(id);
        if (data.jumlah < ditahan) {
          throw new Error('Jumlah tidak dapat diturunkan menjadi ' + data.jumlah + ' karena ' + ditahan +
            ' unit sedang ditahan peminjaman (disetujui atau belum kembali).');
        }
      }
      simpan = repoUpdate_('ASET', id, data);
      logAksi_('UBAH', 'ASET', id, simpan.nama_barang + ' · jumlah ' + simpan.jumlah + ' · ' + simpan.kondisi);
    } else {
      if (data.dapat_dipinjam === undefined) data.dapat_dipinjam = 'FALSE';
      if (data.kritis_karhutla === undefined) data.kritis_karhutla = 'FALSE';
      if (data.cadangan_siaga === undefined) data.cadangan_siaga = 0;
      simpan = repoInsert_('ASET', data);
      logAksi_('TAMBAH', 'ASET', simpan.id, simpan.nama_barang + ' · jumlah ' + simpan.jumlah + ' · ' + simpan.kondisi);
    }
    asetHapusCachePeta_();
    return simpan;
  });
}

function asetDelete(id) {
  requireAdmin_();
  return repoWithLock_(function () {
    var aset = asetCariId_(repoGetAll_('ASET'), id);
    if (!aset) throw new Error('Aset tidak ditemukan.');

    var pinjam = {};
    repoGetAll_('PEMINJAMAN').forEach(function (p) { pinjam[p.id] = p; });
    var tiket = [];
    repoGetAll_('PINJAM_ITEM').forEach(function (item) {
      var p = pinjam[item.pinjam_id];
      if (String(item.aset_id) !== String(aset.id) || !p) return;
      if (SIPAKAT.STATUS_MENAHAN_STOK.indexOf(p.status) === -1) return;
      var nama = p.kode_tiket || p.id;
      if (tiket.indexOf(nama) === -1) tiket.push(nama);
    });
    if (tiket.length) {
      throw new Error('Aset tidak dapat dihapus karena masih dipakai peminjaman yang berjalan: ' + tiket.join(', ') + '.');
    }

    var paket = {};
    repoGetAll_('PAKET').forEach(function (p) { paket[p.id] = p.nama_paket; });
    var namaPaket = [];
    repoGetAll_('PAKET_ITEM').forEach(function (pi) {
      if (String(pi.aset_id) !== String(aset.id)) return;
      var nama = paket[pi.paket_id] || pi.paket_id;
      if (namaPaket.indexOf(nama) === -1) namaPaket.push(nama);
    });
    if (namaPaket.length) {
      throw new Error('Aset tidak dapat dihapus karena masih menjadi isi paket: ' + namaPaket.join(', ') +
        '. Keluarkan dari paket itu lebih dulu.');
    }

    repoDelete_('ASET', aset.id);
    logAksi_('HAPUS', 'ASET', aset.id, aset.nama_barang + ' · jumlah ' + aset.jumlah);
    asetHapusCachePeta_();
    return true;
  });
}

/** Rekap unit. Kelompok hanya muncul bila punya baris aset. `layak` = kondisi ∈ KONDISI_LAYAK. */
function asetRekap() {
  requireAdmin_();
  var namaLokasi = asetPetaNamaLokasi_();
  var kat = {}, kon = {}, lok = {};
  var urutKat = SIPAKAT.KATEGORI_ASET.slice(), urutKon = SIPAKAT.KONDISI.slice(), urutLok = Object.keys(namaLokasi);
  var total = 0;

  repoGetAll_('ASET').forEach(function (a) {
    var n = asetAngka_(a.jumlah);
    total += n;

    if (!kat[a.kategori]) kat[a.kategori] = { nama: {}, total_unit: 0, layak: 0 };
    if (urutKat.indexOf(a.kategori) === -1) urutKat.push(a.kategori);
    kat[a.kategori].nama[asetTeks_(a.nama_barang).toLowerCase()] = true;
    kat[a.kategori].total_unit += n;
    if (SIPAKAT.KONDISI_LAYAK.indexOf(a.kondisi) !== -1) kat[a.kategori].layak += n;

    if (urutKon.indexOf(a.kondisi) === -1) urutKon.push(a.kondisi);
    kon[a.kondisi] = (kon[a.kondisi] || 0) + n;

    var idLok = String(a.lokasi_id);
    if (urutLok.indexOf(idLok) === -1) urutLok.push(idLok);
    lok[idLok] = (lok[idLok] || 0) + n;
  });

  return {
    per_kategori: urutKat.filter(function (k) { return kat[k]; }).map(function (k) {
      return { kategori: k, jenis_barang: Object.keys(kat[k].nama).length, total_unit: kat[k].total_unit, layak: kat[k].layak };
    }),
    per_kondisi: urutKon.filter(function (k) { return kon[k] !== undefined; }).map(function (k) {
      return { kondisi: k, total_unit: kon[k] };
    }),
    per_lokasi: urutLok.filter(function (k) { return lok[k] !== undefined; }).map(function (k) {
      return { lokasi_id: k, nama_lokasi: namaLokasi[k] || '', total_unit: lok[k] };
    }),
    total_unit: total
  };
}

// ---------------------------------------------------------------- lokasi

/** Koordinat dari form: '' tetap '', teks angka (koma desimal diterima) → number, selain itu NaN. */
function lokasiKoordinat_(v) {
  var s = asetTeks_(v).replace(',', '.');
  if (s === '') return '';
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

/** Murni. → {ok, galat:{field: pesan}} */
function lokasiValidasi_(obj) {
  obj = obj || {};
  var galat = {};
  var nama = asetTeks_(obj.nama_lokasi);
  if (!nama) galat.nama_lokasi = 'Nama lokasi wajib diisi.';
  else if (nama.length > SIPAKAT.BATAS.TEKS_PENDEK) {
    galat.nama_lokasi = 'Nama lokasi paling panjang ' + SIPAKAT.BATAS.TEKS_PENDEK + ' karakter.';
  }
  if (SIPAKAT.JENIS_LOKASI.indexOf(obj.jenis_lokasi) === -1) {
    galat.jenis_lokasi = 'Jenis lokasi harus salah satu dari: ' + SIPAKAT.JENIS_LOKASI.join(', ') + '.';
  }
  var kecamatan = asetTeks_(obj.kecamatan);
  if (kecamatan && SIPAKAT.KECAMATAN.indexOf(kecamatan) === -1) {
    galat.kecamatan = 'Kecamatan harus salah satu kecamatan di Kabupaten Banjar, atau dikosongkan.';
  }
  var lat = lokasiKoordinat_(obj.lat);
  var lng = lokasiKoordinat_(obj.lng);
  if (lat === '' && lng !== '') galat.lat = 'Lintang wajib diisi bila bujur diisi.';
  else if (lat !== '' && !(lat >= -4.5 && lat <= -1.0)) {
    galat.lat = 'Lintang harus angka antara -4,5 dan -1,0 (wilayah Kalimantan Selatan).';
  }
  if (lng === '' && lat !== '') galat.lng = 'Bujur wajib diisi bila lintang diisi.';
  else if (lng !== '' && !(lng >= 114.0 && lng <= 117.0)) {
    galat.lng = 'Bujur harus angka antara 114,0 dan 117,0 (wilayah Kalimantan Selatan).';
  }
  return { ok: Object.keys(galat).length === 0, galat: galat };
}

function lokasiList() {
  requireAdmin_();
  return repoGetAll_('LOKASI');
}

function lokasiSave(obj) {
  requireAdmin_();
  obj = obj || {};
  var v = lokasiValidasi_(obj);
  if (!v.ok) asetLemparGalat_(v.galat);

  var data = {};
  SIPAKAT.HEADERS.LOKASI.forEach(function (k) {
    if (k === 'id' || k === 'dibuat' || k === 'diubah' || obj[k] === undefined) return;
    if (k === 'publik') data[k] = benar_(obj[k]) ? 'TRUE' : 'FALSE';
    else if (k === 'lat' || k === 'lng') data[k] = lokasiKoordinat_(obj[k]);
    else data[k] = asetTeks_(obj[k]);
  });

  return repoWithLock_(function () {
    var id = asetTeks_(obj.id);
    var simpan;
    if (id) {
      if (!asetCariId_(repoGetAll_('LOKASI'), id)) throw new Error('Lokasi ' + id + ' tidak ditemukan.');
      simpan = repoUpdate_('LOKASI', id, data);
      logAksi_('UBAH', 'LOKASI', id, simpan.nama_lokasi + ' · ' + simpan.jenis_lokasi);
    } else {
      if (data.publik === undefined) data.publik = 'FALSE';
      simpan = repoInsert_('LOKASI', data);
      logAksi_('TAMBAH', 'LOKASI', simpan.id, simpan.nama_lokasi + ' · ' + simpan.jenis_lokasi);
    }
    asetHapusCachePeta_();
    return simpan;
  });
}

function lokasiDelete(id) {
  requireAdmin_();
  return repoWithLock_(function () {
    var lokasi = asetCariId_(repoGetAll_('LOKASI'), id);
    if (!lokasi) throw new Error('Lokasi tidak ditemukan.');
    var dipakai = repoGetAll_('ASET').filter(function (a) { return String(a.lokasi_id) === String(lokasi.id); }).length;
    if (dipakai) {
      throw new Error('Lokasi tidak dapat dihapus karena masih dipakai ' + dipakai +
        ' baris aset. Pindahkan aset itu ke lokasi lain lebih dulu.');
    }
    repoDelete_('LOKASI', lokasi.id);
    logAksi_('HAPUS', 'LOKASI', lokasi.id, lokasi.nama_lokasi);
    asetHapusCachePeta_();
    return true;
  });
}

// ---------------------------------------------------------------- paket

/** Isi paket dengan nama_barang dan satuan dari ASET. */
function paketIsi_(paketId, itemList, asetList) {
  return itemList.filter(function (pi) { return String(pi.paket_id) === String(paketId); }).map(function (pi) {
    var aset = asetCariId_(asetList, pi.aset_id) || {};
    return {
      aset_id: pi.aset_id,
      nama_barang: aset.nama_barang || '',
      satuan: aset.satuan || '',
      jumlah: asetAngka_(pi.jumlah)
    };
  });
}

function paketList() {
  requireAdmin_();
  var items = repoGetAll_('PAKET_ITEM');
  var aset = repoGetAll_('ASET');
  return repoGetAll_('PAKET').map(function (p) {
    p.items = paketIsi_(p.id, items, aset);
    return p;
  });
}

function paketSave(obj, items) {
  requireAdmin_();
  obj = obj || {};
  items = Array.isArray(items) ? items : [];
  var nama = asetTeks_(obj.nama_paket);
  if (!nama) throw new Error('Nama paket wajib diisi.');
  if (nama.length > SIPAKAT.BATAS.TEKS_PENDEK) {
    throw new Error('Nama paket paling panjang ' + SIPAKAT.BATAS.TEKS_PENDEK + ' karakter.');
  }
  if (SIPAKAT.KATEGORI_ASET.indexOf(obj.kategori) === -1) {
    throw new Error('Kategori harus salah satu dari: ' + SIPAKAT.KATEGORI_ASET.join(', ') + '.');
  }
  if (!items.length) throw new Error('Paket harus berisi minimal satu barang.');

  return repoWithLock_(function () {
    var asetSemua = repoGetAll_('ASET');
    var terpakai = {};
    var isi = items.map(function (it, i) {
      it = it || {};
      var aset = asetCariId_(asetSemua, it.aset_id);
      if (!aset) throw new Error('Barang ke-' + (i + 1) + ' (' + asetTeks_(it.aset_id) + ') tidak ditemukan di daftar aset.');
      if (terpakai[aset.id]) throw new Error(aset.nama_barang + ' tercantum lebih dari satu kali. Gabungkan jumlahnya.');
      terpakai[aset.id] = true;
      var jumlah = asetBulat_(it.jumlah);
      if (jumlah === null || jumlah < 1) throw new Error('Jumlah ' + aset.nama_barang + ' harus bilangan bulat, 1 atau lebih.');
      return { aset_id: aset.id, jumlah: jumlah };
    });

    var data = { nama_paket: nama, kategori: obj.kategori };
    if (obj.deskripsi !== undefined) data.deskripsi = asetTeks_(obj.deskripsi);
    if (obj.aktif !== undefined) data.aktif = benar_(obj.aktif) ? 'TRUE' : 'FALSE';

    var id = asetTeks_(obj.id);
    var simpan;
    if (id) {
      if (!asetCariId_(repoGetAll_('PAKET'), id)) throw new Error('Paket ' + id + ' tidak ditemukan.');
      simpan = repoUpdate_('PAKET', id, data);
      repoGetAll_('PAKET_ITEM').forEach(function (pi) {
        if (String(pi.paket_id) === id) repoDelete_('PAKET_ITEM', pi.id);
      });
    } else {
      if (data.aktif === undefined) data.aktif = 'TRUE';
      simpan = repoInsert_('PAKET', data);
    }
    isi.forEach(function (it) {
      repoInsert_('PAKET_ITEM', { paket_id: simpan.id, aset_id: it.aset_id, jumlah: it.jumlah });
    });
    logAksi_(id ? 'UBAH' : 'TAMBAH', 'PAKET', simpan.id, simpan.nama_paket + ' · ' + isi.length + ' jenis barang');
    simpan.items = paketIsi_(simpan.id, repoGetAll_('PAKET_ITEM'), asetSemua);
    return simpan;
  });
}

function paketDelete(id) {
  requireAdmin_();
  return repoWithLock_(function () {
    var paket = asetCariId_(repoGetAll_('PAKET'), id);
    if (!paket) throw new Error('Paket tidak ditemukan.');
    repoGetAll_('PAKET_ITEM').forEach(function (pi) {
      if (String(pi.paket_id) === String(paket.id)) repoDelete_('PAKET_ITEM', pi.id);
    });
    repoDelete_('PAKET', paket.id);
    logAksi_('HAPUS', 'PAKET', paket.id, paket.nama_paket);
    return true;
  });
}
