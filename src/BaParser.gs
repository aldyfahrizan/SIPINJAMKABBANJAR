/**
 * SIPAKAT: pembaca teks OCR Berita Acara (BA). MURNI (tanpa API Google); dites di tests/baParser.test.js.
 * parseBaText(teks) mengubah teks hasil OCR menjadi field draf peminjaman; cocokkanAset(nama, asetList)
 * mencari aset_id untuk nama barang. Tidak pernah melempar galat untuk masukan apa pun.
 */

var BA_SATUAN_ = ['unit', 'buah', 'set', 'roll', 'meter', 'pasang', 'lembar', 'paket'];

/** Bobot keyakinan per field yang ditemukan (jumlah = 1). */
var BA_BOBOT_ = { jenis: 0.35, nomor: 0.15, tanggal: 0.1, instansi: 0.15, barang: 0.25 };

var BA_BULAN_ = {
  januari: 1, jan: 1, februari: 2, pebruari: 2, feb: 2, peb: 2, maret: 3, mar: 3, april: 4, apr: 4,
  mei: 5, juni: 6, jun: 6, juli: 7, jul: 7, agustus: 8, agu: 8, agt: 8, agust: 8, ags: 8,
  september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nopember: 11, nov: 11, nop: 11,
  desember: 12, des: 12
};

var BA_ANGKA_KATA_ = {
  nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9
};

/** Kata yang dibuang saat mencocokkan nama barang. */
var BA_KATA_HENTI_ = ['unit', 'buah', 'bh', 'pcs', 'dan', 'untuk', 'dengan', 'yang', 'merk', 'merek', 'tipe', 'type'];

/** Sinonim token nama barang. */
var BA_SINONIM_ = { ltr: 'liter', l: 'liter', lt: 'liter', inch: 'inci', in: 'inci' };

/** Bilangan dalam kata ("dua ribu dua puluh enam") -> angka, atau null bila ada kata yang bukan bilangan. */
function baAngkaKata_(teks) {
  var kata = String(teks || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(String);
  if (!kata.length) return null;
  var total = 0;
  var ratusan = 0;
  var kecil = 0;
  for (var i = 0; i < kata.length; i++) {
    var k = kata[i];
    if (Object.prototype.hasOwnProperty.call(BA_ANGKA_KATA_, k)) kecil += BA_ANGKA_KATA_[k];
    else if (k === 'sepuluh') kecil += 10;
    else if (k === 'sebelas') kecil += 11;
    else if (k === 'belas') kecil += 10;
    else if (k === 'puluh') kecil *= 10;
    else if (k === 'seratus') ratusan += 100;
    else if (k === 'ratus') { ratusan += (kecil || 1) * 100; kecil = 0; }
    else if (k === 'seribu') total += 1000;
    else if (k === 'ribu') { total += ((ratusan + kecil) || 1) * 1000; ratusan = 0; kecil = 0; }
    else return null;
  }
  return total + ratusan + kecil;
}

/** Nama bulan Indonesia (juga singkatan, ejaan lama, dan 0 terbaca sebagai O) -> 1..12, atau 0. */
function baBulan_(teks) {
  var k = String(teks || '').toLowerCase().replace(/0/g, 'o').replace(/[^a-z]/g, '');
  return Object.prototype.hasOwnProperty.call(BA_BULAN_, k) ? BA_BULAN_[k] : 0;
}

/** Tahun, bulan, hari -> 'yyyy-MM-dd' bila tanggal itu ada, selain itu ''. */
function baIso_(th, bl, hr) {
  th = Number(th); bl = Number(bl); hr = Number(hr);
  if (!(th >= 1900 && th <= 2100 && bl >= 1 && bl <= 12 && hr >= 1 && hr <= 31)) return '';
  var d = new Date(Date.UTC(th, bl - 1, hr));
  if (d.getUTCMonth() !== bl - 1) return '';
  return th + '-' + (bl < 10 ? '0' : '') + bl + '-' + (hr < 10 ? '0' : '') + hr;
}

/** Tanggal pertama dalam teks ('19 Desember 2026', '19-12-2026', '19/12/2026') -> 'yyyy-MM-dd' atau ''. */
function baTanggalTeks_(teks) {
  var s = String(teks || '');
  var pola = /(\d{1,2})\s+([A-Za-z0-9]{3,10})\.?\s+(\d{4})|(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/g;
  var m;
  while ((m = pola.exec(s)) !== null) {
    var iso = m[1] ? baIso_(m[3], baBulan_(m[2]), m[1]) : baIso_(m[6], m[5], m[4]);
    if (iso) return iso;
    if (m[1] && baBulan_(m[2])) return '';
  }
  return '';
}

/** Perbaiki angka hasil OCR: potongan berisi angka dan O/o/l/I ('2O26', '0l7', 'l6') menjadi angka. */
function baPerbaikiAngka_(teks) {
  return teks.replace(/\b[0-9OolI]+\b/g, function (t) {
    if (!/[0-9]/.test(t)) return t;
    return t.replace(/[Oo]/g, '0').replace(/[lI]/g, '1');
  });
}

function baRapikan_(teks) {
  return String(teks || '').replace(/\s+/g, ' ').replace(/^[\s|:;,.\-]+|[\s|:;,\-]+$/g, '');
}

/** Huruf kecil dengan kesalahan OCR umum di kata kunci (1->l, 0->o). */
function baKunci_(teks) {
  return String(teks || '').toLowerCase().replace(/1/g, 'l').replace(/0/g, 'o');
}

function baJenis_(judul) {
  var j = baKunci_(judul).replace(/\s+/g, ' ');
  if (/peng[ea]mba[li]+[il]an/.test(j)) return 'PENGEMBALIAN';
  if (/penempatan/.test(j)) return 'PENEMPATAN';
  if (/pinjam ?pakai/.test(j)) return 'PINJAM_PAKAI';
  if (/serah ?terima/.test(j)) return 'SERAH_TERIMA';
  return '';
}

/** Semua nomor dokumen dalam teks datar: [{nomor, indeks}]. Nomor harus memuat angka dan '/'. */
function baDaftarNomor_(datar) {
  var hasil = [];
  var pola = /\b(?:N[o0]m[o0]r|N[o0]\.)\s*:?\s*([0-9A-Za-z][0-9A-Za-z.\-\/ ]*)/g;
  var m;
  while ((m = pola.exec(datar)) !== null) {
    var nomor = m[1].replace(/\s*\/\s*/g, '/').split(' ')[0].replace(/[.,;:\-]+$/, '');
    if (/[0-9]/.test(nomor) && nomor.indexOf('/') !== -1) hasil.push({ nomor: nomor, indeks: m.index });
  }
  return hasil;
}

/** Nomor BA/perjanjian lain yang dirujuk di badan teks (didahului 'berita acara', 'BA', 'BAST', 'perjanjian'). */
function baNomorRujukan_(datar, daftar, nomorBa) {
  for (var i = 0; i < daftar.length; i++) {
    if (daftar[i].nomor === nomorBa) continue;
    var awal = Math.max(0, daftar[i].indeks - 60);
    var konteks = datar.slice(awal, daftar[i].indeks).toLowerCase();
    if (/berita acara|\bba\b|\bbast\b|perjanjian/.test(konteks)) return daftar[i].nomor;
  }
  return '';
}

/** Tanggal BA dari kalimat "pada hari ini ...": kata (tanggal ... bulan ... tahun ...) atau angka. */
function baTanggalBa_(datar) {
  var m = /pada\s+hari\s+ini/i.exec(datar);
  if (!m) return baTanggalTeks_(datar);
  var jendela = datar.slice(m.index, m.index + 250);
  var k = /tanggal\s+([A-Za-z\s]+?)\s+bulan\s+([A-Za-z0-9]+)\s+tahun\s+([A-Za-z\s]+?)(?=[^A-Za-z\s]|\s+(?:kami|bertempat|yang|di)\b|$)/i
    .exec(jendela);
  if (k) {
    var iso = baIso_(baAngkaKata_(k[3]), baBulan_(k[2]), baAngkaKata_(k[1]));
    if (iso) return iso;
  }
  return baTanggalTeks_(jendela);
}

/** Periode "mulai ... sampai dengan ..." atau "tanggal 1 s.d. 7 Januari 2027" -> {mulai, selesai}. */
function baPeriode_(datar) {
  var pola = /\s(s\.\s?d\.?|s\/d|sampai dengan|hingga)\s/gi;
  var m;
  while ((m = pola.exec(datar)) !== null) {
    var kiri = datar.slice(Math.max(0, m.index - 40), m.index);
    var kanan = datar.slice(m.index + m[0].length, m.index + m[0].length + 40);
    var selesai = baTanggalTeks_(kanan);
    if (!selesai) continue;
    var daftar = [];
    var pk = /(\d{1,2})\s+([A-Za-z0-9]{3,10})\.?\s+(\d{4})|(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/g;
    var t;
    while ((t = pk.exec(kiri)) !== null) {
      var iso = t[1] ? baIso_(t[3], baBulan_(t[2]), t[1]) : baIso_(t[6], t[5], t[4]);
      if (iso) daftar.push(iso);
    }
    var mulai = daftar.length ? daftar[daftar.length - 1] : '';
    if (!mulai) {
      var hari = /(?:^|\s)(\d{1,2})\s*$/.exec(kiri);
      if (hari) mulai = baIso_(selesai.slice(0, 4), selesai.slice(5, 7), hari[1]);
    }
    if (mulai && mulai <= selesai) return { mulai: mulai, selesai: selesai };
  }
  return { mulai: '', selesai: '' };
}

/** Baris "Label : nilai" -> {label (huruf kecil), nilai} atau null. */
function baLabel_(baris) {
  var m = /^\s*(?:\d+\.\s*)?([A-Za-z][A-Za-z ]{0,30}?)\s*:\s*(.*)$/.exec(baris);
  if (!m) return null;
  return { label: m[1].toLowerCase().replace(/\s+/g, ' '), nilai: m[2] };
}

/** Nilai label yang bersih; baris berikut disambung bila nilai berakhir koma. '' bila tidak berisi huruf. */
function baNilai_(baris, i, nilai) {
  var v = nilai;
  var j = i + 1;
  while (/,\s*$/.test(v) && j < baris.length && baris[j].trim() && !baLabel_(baris[j])) {
    v += ' ' + baris[j].trim();
    j++;
  }
  v = baRapikan_(v.replace(/[^A-Za-z0-9\s.,()'\/\-&]/g, ' '));
  return /[A-Za-z]{2}/.test(v) ? v : '';
}

/** Nilai pertama untuk label yang memenuhi `cocok(label)`. */
function baCariLabel_(baris, cocok) {
  for (var i = 0; i < baris.length; i++) {
    var l = baLabel_(baris[i]);
    if (l && cocok(l.label)) {
      var v = baNilai_(baris, i, l.nilai);
      if (v) return v;
    }
  }
  return '';
}

/** Blok identitas PIHAK KEDUA -> {nama, instansi}. */
function baPihakKedua_(baris) {
  var mulai = [];
  baris.forEach(function (b, i) {
    var l = baLabel_(b);
    if (l && l.label === 'nama') mulai.push(i);
  });
  var KEDUA = /p[il1]hak\s+(?:kedua|ke\s*-?\s*2|ii)\b/;
  for (var n = 0; n < mulai.length; n++) {
    var dari = mulai[n];
    var sampai = Math.min(n + 1 < mulai.length ? mulai[n + 1] : baris.length, dari + 8);
    var kedua = null;
    for (var i = dari + 1; i < sampai && kedua === null; i++) {
      var b = baKunci_(baris[i]);
      var d = b.indexOf('disebut');
      if (d !== -1) kedua = KEDUA.test(b.slice(d));
    }
    if (kedua === null) {
      for (var p = dari - 1; p >= 0 && !baris[p].trim(); p--) { /* lewati baris kosong */ }
      kedua = p >= 0 && new RegExp('^\\s*' + KEDUA.source + '\\s*[,.:]?\\s*$').test(baKunci_(baris[p]));
    }
    if (!kedua) continue;
    var hasil = { nama: baNilai_(baris, dari, baLabel_(baris[dari]).nilai), instansi: '' };
    for (var k = dari + 1; k < sampai && !hasil.instansi; k++) {
      var l = baLabel_(baris[k]);
      if (l && /^(instansi|kelompok|lembaga|organisasi|unit kerja|satuan kerja)$/.test(l.label)) {
        hasil.instansi = baNilai_(baris, k, l.nilai);
      }
    }
    return hasil;
  }
  return { nama: '', instansi: '' };
}

function baKondisi_(teks) {
  var k = baKunci_(teks).replace(/\s+/g, ' ').trim();
  if (/^ba[il]k\b/.test(k)) return 'Baik';
  if (/^rusak ?r[il]ngan\b/.test(k)) return 'Rusak Ringan';
  if (/^rusak ?berat\b/.test(k)) return 'Rusak Berat';
  if (/^h[il][l]ang\b/.test(k)) return 'Hilang';
  return '';
}

function baSatuan_(token) {
  var s = baKunci_(token).replace(/\.$/, '');
  return BA_SATUAN_.indexOf(s) !== -1 ? s : '';
}

/** Satu baris tabel barang -> {nama_barang, jumlah, satuan, kondisi_kembali} atau null. */
function baBarisBarang_(baris) {
  var m = /^\s*[0-9lI]{1,2}[.)]?(?:\s*\|)?\s+(.+)$/.exec(baris);
  if (!m) return null;
  var tok = m[1].replace(/\|/g, ' ').trim().split(/\s+/);
  for (var i = tok.length - 1; i >= 1; i--) {
    var satuan = baSatuan_(tok[i]);
    if (!satuan) continue;
    var j = i - 1;
    if (/\)$/.test(tok[j])) {
      while (j > 0 && !/^\(/.test(tok[j])) j--;
      j--;
    }
    if (j < 1 || !/^\d{1,4}$/.test(tok[j]) || Number(tok[j]) < 1) continue;
    var sisa = tok.slice(i + 1).join(' ');
    var kondisi = baKondisi_(sisa);
    if (sisa && !kondisi) continue;
    var nama = tok.slice(0, j);
    while (nama.length && /^\d+$/.test(nama[nama.length - 1])) nama.pop();
    var namaBarang = baRapikan_(nama.join(' '));
    if (!/[A-Za-z]{2}/.test(namaBarang)) continue;
    return { nama_barang: namaBarang, jumlah: Number(tok[j]), satuan: satuan, kondisi_kembali: kondisi };
  }
  return null;
}

/**
 * Teks OCR sebuah BA -> field draf. keyakinan = jumlah bobot field yang ditemukan (jenis, nomor, tanggal,
 * instansi, minimal satu barang), dibulatkan 2 desimal.
 */
function parseBaText(teks) {
  var hasil = {
    jenis_ba: '', nomor_ba: '', nomor_ba_rujukan: '', tanggal_ba: '', nama_pj: '', instansi_peminjam: '',
    keperluan: '', lokasi_teks: '', tanggal_mulai: '', tanggal_selesai: '', items: [], keyakinan: 0
  };
  if (typeof teks !== 'string' || !teks.trim()) return hasil;
  var bersih = baPerbaikiAngka_(teks.replace(/\r\n?|\u000b|\u2028/g, '\n'));
  var baris = bersih.split('\n');
  var datar = bersih.replace(/\s+/g, ' ');

  var judul = [];
  for (var i = 0; i < baris.length && judul.length < 10; i++) {
    if (/pada\s+hari\s+ini/i.test(baris[i])) break;
    if (baris[i].trim()) judul.push(baris[i]);
  }
  hasil.jenis_ba = baJenis_(judul.join(' '));

  var nomor = baDaftarNomor_(datar);
  hasil.nomor_ba = nomor.length ? nomor[0].nomor : '';
  hasil.nomor_ba_rujukan = baNomorRujukan_(datar, nomor.slice(1), hasil.nomor_ba);
  hasil.tanggal_ba = baTanggalBa_(datar);

  var pihak = baPihakKedua_(baris);
  hasil.nama_pj = pihak.nama;
  hasil.instansi_peminjam = pihak.instansi;

  hasil.keperluan = baCariLabel_(baris, function (l) { return /^(keperluan|kegiatan|untuk keperluan|tujuan)$/.test(l); });
  if (!hasil.keperluan) {
    var kp = /untuk keperluan\s+([^.]{3,200})\./i.exec(datar);
    if (kp) hasil.keperluan = baRapikan_(kp[1]);
  }
  hasil.lokasi_teks = baCariLabel_(baris, function (l) { return /^lokasi( \w+)?$/.test(l); });

  var periode = baPeriode_(datar);
  hasil.tanggal_mulai = periode.mulai;
  hasil.tanggal_selesai = periode.selesai;

  baris.forEach(function (b) {
    var item = baBarisBarang_(b);
    if (item) hasil.items.push(item);
  });

  var k = (hasil.jenis_ba ? BA_BOBOT_.jenis : 0) + (hasil.nomor_ba ? BA_BOBOT_.nomor : 0) +
    (hasil.tanggal_ba ? BA_BOBOT_.tanggal : 0) + (hasil.instansi_peminjam ? BA_BOBOT_.instansi : 0) +
    (hasil.items.length ? BA_BOBOT_.barang : 0);
  hasil.keyakinan = Math.round(k * 100) / 100;
  return hasil;
}

/** Nama barang -> daftar token: huruf kecil, titik ribuan dibuang, koma desimal jadi titik, kata henti dibuang. */
function baToken_(nama) {
  var s = String(nama || '').toLowerCase()
    .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\.(?!\d)|(?:^|[^\d])\./g, function (x) { return x.replace('.', ' '); });
  var hasil = [];
  s.split(/\s+/).forEach(function (t) {
    if (!t || BA_KATA_HENTI_.indexOf(t) !== -1) return;
    t = BA_SINONIM_[t] || t;
    if (hasil.indexOf(t) === -1) hasil.push(t);
  });
  return hasil;
}

/**
 * Nama barang dari BA -> aset_id. Sama persis (setelah normalisasi) dulu; bila tidak ada, irisan token
 * (|irisan| / max(|a|, |b|)) >= 0.6 dengan satu kandidat terbaik. Baris aset bernama sama dianggap satu
 * kandidat (yang pertama dipakai). Ambigu atau lemah -> ''.
 */
function cocokkanAset(nama, asetList) {
  var a = baToken_(nama);
  if (!a.length || !asetList || !asetList.length) return '';
  var kunciA = a.slice().sort().join(' ');
  var terbaik = { skor: 0, kunci: [], id: '' };
  for (var i = 0; i < asetList.length; i++) {
    var b = baToken_(asetList[i].nama_barang);
    if (!b.length) continue;
    var kunciB = b.slice().sort().join(' ');
    if (kunciA === kunciB) return asetList[i].id;
    var irisan = a.filter(function (t) { return b.indexOf(t) !== -1; }).length;
    var skor = irisan / Math.max(a.length, b.length);
    if (skor > terbaik.skor) terbaik = { skor: skor, kunci: [kunciB], id: asetList[i].id };
    else if (skor === terbaik.skor && terbaik.kunci.indexOf(kunciB) === -1) terbaik.kunci.push(kunciB);
  }
  return terbaik.skor >= 0.6 && terbaik.kunci.length === 1 ? terbaik.id : '';
}
