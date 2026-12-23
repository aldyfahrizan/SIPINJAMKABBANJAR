/**
 * SIPAKAT: data peta publik dengan cache. Bentuk = publikDataPeta (docs/KONTRAK.md bagian PublicApi).
 * Isi titik dihitung oleh agregasiPetaPublik (Agregasi.gs), satu-satunya penjaga batas privasi peta.
 */

/** CacheService menolak nilai di atas 100 KB; beri ruang aman. */
var PETA_CACHE_MAKS_BYTE_ = 90 * 1024;

function petaCache_() {
  try {
    return CacheService.getScriptCache();
  } catch (e) {
    console.warn('Cache peta tidak tersedia: ' + e);
    return null;
  }
}

function petaBentukSah_(data) {
  return !!data && typeof data === 'object' && !Array.isArray(data) &&
    Array.isArray(data.titik) &&
    !!data.ringkasan && typeof data.ringkasan === 'object' &&
    typeof data.diperbarui === 'string';
}

/** Panjang teks dalam byte UTF-8. */
function petaUkuranByte_(teks) {
  return encodeURIComponent(teks).replace(/%[0-9A-F]{2}/gi, 'x').length;
}

/** → {titik:[...], ringkasan:{jumlah_titik, total_unit}, diperbarui} */
function petaDataPublik_() {
  var kunci = SIPAKAT.CACHE.PETA;
  var cache = petaCache_();
  if (cache) {
    try {
      var teks = cache.get(kunci);
      if (teks) {
        var tersimpan = JSON.parse(teks);
        if (petaBentukSah_(tersimpan)) return tersimpan;
      }
    } catch (e) {
      console.warn('Cache peta diabaikan: ' + e);
    }
  }

  var titik = agregasiPetaPublik(repoGetAll_('LOKASI'), repoGetAll_('ASET'),
    repoGetAll_('PEMINJAMAN'), repoGetAll_('PINJAM_ITEM'));
  var hasil = { titik: titik, ringkasan: ringkasanPublik(titik), diperbarui: nowIso_() };

  if (cache) {
    try {
      var json = JSON.stringify(hasil);
      if (petaUkuranByte_(json) <= PETA_CACHE_MAKS_BYTE_) {
        cache.put(kunci, json, SIPAKAT.BATAS.CACHE_PETA_DETIK);
      }
    } catch (e) {
      console.warn('Cache peta gagal disimpan: ' + e);
    }
  }
  return hasil;
}

/** Dipanggil setiap perubahan yang memengaruhi peta. Tidak pernah melempar. */
function petaHapusCache_() {
  try {
    var cache = petaCache_();
    if (cache) cache.remove(SIPAKAT.CACHE.PETA);
  } catch (e) {
    console.warn('Cache peta gagal dihapus: ' + e);
  }
}
