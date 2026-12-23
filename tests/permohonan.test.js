'use strict';
// Tes portal publik (S4): src/Permohonan.gs + src/PublicApi.gs.
// Hanya memuat Config.gs dan dua file itu; semua yang lain (repo, skema, stok, peta, peminjaman,
// notifikasi, API Google) adalah tiruan kecil di bawah.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { muatGs } = require('./helpers/muatGs.js');

const GARAM = 'garam-uji-0123456789';
const HARI_INI = '2026-12-19';
const PESAN_TIKET = 'Kode tiket atau PIN tidak cocok.';
const PESAN_KUNCI = 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.';
const PESAN_UMUM = 'Layanan sedang bermasalah. Coba lagi beberapa saat.';
const ALFABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const polos = (x) => JSON.parse(JSON.stringify(x));
const bertanda = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
const keBuffer = (x) => (typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(Array.from(x, (b) => b & 0xff)));
const sha256 = (teks) => crypto.createHash('sha256').update(teks, 'utf8').digest('hex');
const b64 = (byte) => Buffer.from(byte).toString('base64');

const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(64, 0x20)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 2)]);

function asetContoh() {
  return [
    { id: 'AST-000001', nama_barang: 'Pompa jinjing', kategori: 'Karhutla', jenis: 'Pompa', merk: 'M1', tipe: 'T1',
      satuan: 'unit', jumlah: 137, kondisi: 'Baik', dapat_dipinjam: true, kritis_karhutla: true, cadangan_siaga: 41,
      foto_url: 'https://contoh.test/pompa.jpg', keterangan: 'KETERANGAN INTERNAL ASET', lokasi_id: 'LOK-000001' },
    { id: 'AST-000002', nama_barang: 'Selang 1,5 inci', kategori: 'Karhutla', jenis: 'Selang', merk: '', tipe: '',
      satuan: 'rol', jumlah: 53, kondisi: 'Rusak Ringan', dapat_dipinjam: 'TRUE', kritis_karhutla: false,
      cadangan_siaga: 0, foto_url: 'javascript:alert(1)', keterangan: '', lokasi_id: 'LOK-000001' },
    { id: 'AST-000003', nama_barang: 'Mobil komando', kategori: 'Kendaraan', jenis: '', merk: '', tipe: '',
      satuan: 'unit', jumlah: 2, kondisi: 'Baik', dapat_dipinjam: false, kritis_karhutla: false, cadangan_siaga: 0,
      foto_url: '', keterangan: '', lokasi_id: 'LOK-000001' },
    { id: 'AST-000004', nama_barang: 'Tenda rusak', kategori: 'Pengungsian', jenis: '', merk: '', tipe: '',
      satuan: 'unit', jumlah: 6, kondisi: 'Rusak Berat', dapat_dipinjam: true, kritis_karhutla: false,
      cadangan_siaga: 0, foto_url: '', keterangan: '', lokasi_id: 'LOK-000001' },
    { id: 'AST-000005', nama_barang: 'Gergaji mesin', kategori: 'Karhutla', jenis: '', merk: '', tipe: '',
      satuan: 'unit', jumlah: 9, kondisi: 'Baik', dapat_dipinjam: true, kritis_karhutla: false, cadangan_siaga: 0,
      foto_url: '', keterangan: '', lokasi_id: 'LOK-000001' }
  ];
}

/** Satu dunia tiruan: basis data di memori, jam yang bisa digeser, dan pencatat panggilan. */
function dunia(ubah) {
  const jam = { kini: Date.parse('2026-12-19T02:00:00Z') }; // 10.00 WITA
  class TanggalTiruan extends Date {
    constructor(...a) { if (a.length) super(...a); else super(jam.kini); }
  }
  const db = {
    ASET: asetContoh(), PEMINJAMAN: [], PINJAM_ITEM: [], DOKUMEN: [], PERPANJANGAN: [], PAKET: [], PAKET_ITEM: [],
    LOKASI: []
  };
  const pengaturan = {
    PORTAL_AKTIF: 'TRUE', STATUS_SIAGA_KARHUTLA: 'Normal', MAKS_PERMOHONAN_PER_JAM: '20',
    MAKS_HARI_PENEMPATAN: '30', KONTAK_PUBLIK: 'Kontak resmi BPBD (contoh)'
  };
  const props = { GARAM_TIKET: GARAM, FOLDER_SURAT_PERMOHONAN: 'folder-surat' };
  const catat = {
    baca: {}, log: [], notif: [], galatKonsol: [], berkas: [], setSharing: 0, perpanjangan: [], batal: [],
    sisipDiLuarKunci: 0, cachePut: [], stokArg: null
  };
  const kunci = { dalam: 0 };
  const cache = new Map();
  const awalan = { PEMINJAMAN: 'PJM', PINJAM_ITEM: 'ITM' };
  const stok = {}; // aset_id -> {jumlah_layak, boleh_dipinjam}; diisi tes katalog

  const tiruan = {
    Date: TanggalTiruan,
    console: {
      log() {}, warn() {},
      error(...a) { catat.galatKonsol.push(a.map(String).join(' ')); }
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      formatDate(d, _tz, pola) {
        const w = new Date(d.getTime() + 8 * 3600 * 1000).toISOString();
        return pola.indexOf('HH') === -1 ? w.slice(0, 10) : w.slice(0, 19);
      },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (alg, teks) => bertanda(crypto.createHash(alg).update(String(teks), 'utf8').digest()),
      computeHmacSha256Signature: (nilai, k) => bertanda(crypto.createHmac('sha256', String(k)).update(String(nilai)).digest()),
      base64Encode: (x) => keBuffer(x).toString('base64'),
      base64EncodeWebSafe: (x) => keBuffer(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64Decode(s) {
        if (typeof s !== 'string' || s.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw new Error('base64 rusak');
        return bertanda(Buffer.from(s, 'base64'));
      },
      newBlob: (bytes, mime, nama) => ({ bytes, mime, nama })
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null) }) },
    CacheService: {
      getScriptCache: () => ({
        get(k) {
          const e = cache.get(k);
          if (!e || e.sampai <= jam.kini) return null;
          return e.nilai;
        },
        put(k, v, detik) {
          catat.cachePut.push({ k, v: String(v), detik });
          cache.set(k, { nilai: String(v), sampai: jam.kini + detik * 1000 });
        },
        remove(k) { cache.delete(k); }
      })
    },
    DriveApp: {
      getFolderById: (id) => ({
        createFile(blob) {
          if (ubah && ubah.driveGagal) throw new Error('Drive kuota habis id=RAHASIA-INTERNAL');
          const berkas = { folder: id, nama: blob.nama, mime: blob.mime, ukuran: blob.bytes.length };
          catat.berkas.push(berkas);
          return {
            getUrl: () => 'https://drive.contoh.test/berkas/' + catat.berkas.length,
            getId: () => 'berkas-' + catat.berkas.length,
            setSharing() { catat.setSharing++; return this; }
          };
        }
      })
    },
    HtmlService: {
      XFrameOptionsMode: { DEFAULT: 'DEFAULT', ALLOWALL: 'ALLOWALL' },
      createTemplateFromFile: (nama) => ({
        evaluate: () => {
          const keluaran = { templat: nama, meta: {} };
          keluaran.setTitle = (j) => { keluaran.judul = j; return keluaran; };
          keluaran.addMetaTag = (n, isi) => { keluaran.meta[n] = isi; return keluaran; };
          keluaran.setXFrameOptionsMode = (m) => { keluaran.xframe = m; return keluaran; };
          return keluaran;
        }
      }),
      createHtmlOutputFromFile: (nama) => ({ getContent: () => '<isi ' + nama + '>' })
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (teks) => {
        const keluaran = { teks };
        keluaran.setMimeType = (m) => { keluaran.mime = m; return keluaran; };
        return keluaran;
      }
    },

    // --- Repo.gs (tiruan) ---
    repoGetAll_(k) {
      catat.baca[k] = (catat.baca[k] || 0) + 1;
      if (ubah && ubah.repoGagal) throw new Error('Sheet PEMINJAMAN id=1AbC-RAHASIA tidak bisa dibuka');
      return db[k].map((x) => Object.assign({}, x));
    },
    repoGetById_(k, id) {
      const b = db[k].find((x) => x.id === id);
      return b ? Object.assign({}, b) : null;
    },
    repoNextId_(k) {
      return awalan[k] + '-' + String(db[k].length + 1).padStart(6, '0');
    },
    repoInsert_(k, obj) {
      if (!kunci.dalam) catat.sisipDiLuarKunci++;
      const b = Object.assign({}, obj);
      if (!b.id) b.id = tiruan.repoNextId_(k);
      if (db[k].some((x) => x.id === b.id)) throw new Error('ID ganda');
      const kolom = { PEMINJAMAN: true, PERPANJANGAN: true }; // tabel yang punya dibuat/diubah di tes ini
      if (kolom[k] && !b.dibuat) b.dibuat = '2026-12-19T10:00:00';
      if (k === 'PEMINJAMAN') b.diubah = '2026-12-19T10:00:00';
      db[k].push(b);
      return Object.assign({}, b);
    },
    repoWithLock_(fn) {
      kunci.dalam++;
      try { return fn(); } finally { kunci.dalam--; }
    },
    logAksi_(aksi, entitas, id, ringkasan) { catat.log.push({ aksi, entitas, id, ringkasan }); },
    pengaturanGet_(k, bawaan) {
      const v = pengaturan[k];
      return v === undefined || v === '' ? (bawaan === undefined ? '' : String(bawaan)) : String(v);
    },
    getFolderId_(k) { return props['FOLDER_' + k]; },

    // --- Skema.gs (tiruan menurut kontrak) ---
    skemaDaftarKategori() {
      return [
        { kunci: 'PUSAT', label: 'Pusat', skema: 'Pinjam Pakai' },
        { kunci: 'PEMDA_LAIN', label: 'Pemda lain', skema: 'Pinjam Pakai' },
        { kunci: 'OPD_BANJAR', label: 'OPD Banjar', skema: 'Penggunaan Sementara' },
        { kunci: 'DESA', label: 'Desa', skema: 'Penempatan Dukungan Operasional' },
        { kunci: 'MASYARAKAT', label: 'Masyarakat', skema: 'Penempatan Dukungan Operasional' },
        { kunci: 'BADAN_USAHA', label: 'Badan usaha', skema: '' }
      ];
    },
    skemaTentukan(kategori, instansi) {
      const peta = { PUSAT: 'Pinjam Pakai', PEMDA_LAIN: 'Pinjam Pakai', OPD_BANJAR: 'Penggunaan Sementara',
        DESA: 'Penempatan Dukungan Operasional', MASYARAKAT: 'Penempatan Dukungan Operasional' };
      if (kategori === 'BADAN_USAHA') {
        return { skema: '', dilayani: false, alasan: 'ALASAN BADAN USAHA DARI SKEMA', perlu_verifikasi: false, catatan: '' };
      }
      if (!peta[kategori]) return { skema: '', dilayani: false, alasan: 'tidak dikenal', perlu_verifikasi: true, catatan: '' };
      const ragu = /tapin/i.test(String(instansi || ''));
      return { skema: peta[kategori], dilayani: true, alasan: 'alasan ' + kategori, perlu_verifikasi: ragu,
        catatan: ragu ? 'nama menyebut daerah lain' : '' };
    },
    skemaSyarat(skema, lama, opsi) {
      const dok = (jenis, label, tahap) => ({ jenis_dok: jenis, label, wajib: true, tahap });
      const hasil = { dokumen: [], penandatangan: ['Pihak BPBD', 'Pihak pemohon'], batas_hari: 0, peringatan: [] };
      if (skema === 'Pinjam Pakai') {
        hasil.dokumen = [dok('', 'Surat permohonan', 'sebelum_serah'), dok('', 'Persetujuan Bupati', 'sebelum_serah'),
          dok('PERJANJIAN_PINJAM_PAKAI', 'Perjanjian Pinjam Pakai', 'sebelum_serah'),
          dok('BAST', 'Berita Acara Serah Terima', 'saat_serah'),
          dok('BA_PENGEMBALIAN', 'Berita Acara Pengembalian', 'saat_kembali')];
        hasil.batas_hari = 1826;
      } else if (skema === 'Penggunaan Sementara') {
        hasil.dokumen = [dok('', 'Surat permohonan', 'sebelum_serah'),
          dok('KESEPAKATAN_PENGGUNAAN_SEMENTARA', 'Kesepakatan Penggunaan Sementara', 'sebelum_serah'),
          dok('BAST', 'Berita Acara Serah Terima', 'saat_serah'),
          dok('BA_PENGEMBALIAN', 'Berita Acara Pengembalian', 'saat_kembali')];
        hasil.batas_hari = 180;
        if (lama >= 180) hasil.peringatan.push('PERLU PERSETUJUAN BUPATI');
      } else if (skema === 'Penempatan Dukungan Operasional') {
        hasil.dokumen = [dok('', 'Surat permohonan', 'sebelum_serah'),
          dok('BA_PENEMPATAN', 'Berita Acara Penempatan', 'saat_serah'),
          dok('SURAT_PERNYATAAN', 'Surat Pernyataan Penerima Dukungan', 'saat_serah'),
          dok('BA_PENGEMBALIAN', 'Berita Acara Pengembalian', 'saat_kembali')];
        hasil.batas_hari = (opsi && Number(opsi.maksHariPenempatan)) || 30;
      } else {
        hasil.peringatan.push('Skema belum ditetapkan');
      }
      return hasil;
    },
    skemaInfo(skema) { return { judul: skema, ringkas: skema ? 'ringkas ' + skema : '', dasar: [] }; },

    // --- Stok.gs (tiruan) ---
    stokTersediaPeriode(asetList, pinjamList, itemList, mulai, selesai, opsi) {
      catat.stokArg = { mulai, selesai, opsi: polos(opsi || {}) };
      const hasil = {};
      asetList.forEach((a) => {
        const s = stok[a.id] || { jumlah_layak: Number(a.jumlah), boleh_dipinjam: Number(a.jumlah) };
        hasil[a.id] = { jumlah_layak: s.jumlah_layak, terpakai: 0, tersedia: s.boleh_dipinjam, cadangan: 0,
          boleh_dipinjam: s.boleh_dipinjam };
      });
      return hasil;
    },
    stokLabelPublik(info) {
      const boleh = info ? info.boleh_dipinjam : 0;
      if (boleh <= 0) return 'Tidak tersedia';
      if (boleh <= Math.max(1, Math.ceil(0.2 * info.jumlah_layak))) return 'Terbatas';
      return 'Tersedia';
    },

    // --- Peta.gs, Peminjaman.gs, Pengingat.gs (tiruan) ---
    petaDataPublik_() {
      return {
        titik: [{ nama_lokasi: 'Gudang A', jenis_lokasi: 'Gudang', kecamatan: 'Martapura', lat: -3.41, lng: 114.85,
          total_unit: 12, alamat: 'ALAMAT TIDAK UNTUK PUBLIK', id: 'LOK-000001' }],
        ringkasan: { jumlah_titik: 1, total_unit: 12, rahasia: 'x' },
        diperbarui: '2026-12-19T10:00:00'
      };
    },
    perpanjanganAjukan_(pinjamId, tanggalBaru, alasan, oleh) {
      catat.perpanjangan.push({ pinjamId, tanggalBaru, alasan, oleh });
      if (ubah && ubah.perpanjanganGagal) throw new Error('stok aset AST-000001 tersisa 3 unit');
    },
    pinjamBatalOlehPemohon_(pinjamId, alasan) { catat.batal.push({ pinjamId, alasan }); },
    notifPermohonanBaru_(baris) {
      catat.notif.push(Object.assign({}, baris));
      if (ubah && ubah.notifGagal) throw new Error('MailApp gagal');
    }
  };

  const g = muatGs(['Config.gs', 'Permohonan.gs', 'PublicApi.gs'], tiruan);
  const maju = (detik) => { jam.kini += detik * 1000; };
  return { g, db, pengaturan, props, catat, cache, jam, maju, stok, kunci };
}

function dataSah(tambahan) {
  return Object.assign({
    kategori_peminjam: 'DESA',
    instansi_peminjam: 'Pemerintah Desa Contoh',
    nama_pj: 'Penanggung Jawab Contoh',
    jabatan_pj: 'Pambakal',
    telepon: '0812-0000-0000',
    email: '',
    keperluan: 'Pemadaman lahan gambut di tepi desa',
    jenis_kejadian: 'Karhutla',
    lokasi_penggunaan: 'RT 3 Desa Contoh',
    kecamatan: 'Gambut',
    tanggal_mulai: '2026-12-20',
    tanggal_selesai: '2026-12-24',
    items: [{ aset_id: 'AST-000001', jumlah: 2 }, { aset_id: 'AST-000002', jumlah: 5 }],
    setuju_ketentuan: true
  }, tambahan || {});
}

function konteks(d, tambahan) {
  return Object.assign({
    hariIni: HARI_INI, asetList: d.db.ASET, kategoriKunci: Object.keys(d.g.SIPAKAT.KATEGORI_PEMINJAM),
    maksHariPenempatan: 30
  }, tambahan || {});
}

/** Token formulir yang sudah cukup umur. */
function tokenMatang(d) {
  const t = d.g.formToken_();
  d.maju(10);
  return t;
}

function ajukan(d, tambahan) {
  return polos(d.g.publikAjukan(dataSah(Object.assign({ token_form: tokenMatang(d), situs_web: '' }, tambahan || {}))));
}

function lempar(fn) {
  try { fn(); } catch (e) { return e; }
  return null;
}

// ---------------------------------------------------------------------------------------------
// permohonanValidasi_
// ---------------------------------------------------------------------------------------------

test('validasi: data sah menghasilkan bersih yang hanya berisi field dikenal', () => {
  const d = dunia();
  const data = dataSah({
    status: 'Disetujui', skema: 'Pinjam Pakai', pin_hash: 'x', id: 'PJM-999999', sumber: 'Admin',
    tampil_peta: true, catatan: 'sisipan', token_form: 'abc', situs_web: '', berkas: { nama: 'a' },
    lat: '-3.4135', lng: 114.849
  });
  const h = d.g.permohonanValidasi_(data, konteks(d));
  assert.equal(h.ok, true, JSON.stringify(h.galat));
  assert.deepEqual(polos(h.galat), {});
  assert.deepEqual(Object.keys(polos(h.bersih)).sort(), ['email', 'instansi_peminjam', 'items', 'jabatan_pj',
    'jenis_kejadian', 'kategori_peminjam', 'kecamatan', 'keperluan', 'lat', 'lng', 'lokasi_penggunaan', 'nama_pj',
    'tanggal_mulai', 'tanggal_selesai', 'telepon']);
  assert.deepEqual(polos(h.bersih.items), [
    { aset_id: 'AST-000001', nama_barang: 'Pompa jinjing', satuan: 'unit', jumlah: 2 },
    { aset_id: 'AST-000002', nama_barang: 'Selang 1,5 inci', satuan: 'rol', jumlah: 5 }
  ]);
  assert.equal(h.bersih.lat, -3.4135);
  assert.equal(h.bersih.lng, 114.849);
});

test('validasi: teks dipangkas, karakter kendali dibuang, spasi dirapatkan, panjang dibatasi', () => {
  const d = dunia();
  const B = d.g.SIPAKAT.BATAS;
  const h = d.g.permohonanValidasi_(dataSah({
    instansi_peminjam: '  Desa\u0000 \u0007Contoh\t\tSatu \u200B ',
    nama_pj: 'N'.repeat(B.TEKS_PENDEK + 50),
    jabatan_pj: '=HYPERLINK("http://x")',
    keperluan: 'Baris satu\r\nbaris   dua\u001B[31m ' + 'k'.repeat(B.TEKS_PANJANG + 50),
    lokasi_penggunaan: 'L'.repeat(B.TEKS_PANJANG + 1)
  }), konteks(d));
  assert.equal(h.ok, true, JSON.stringify(h.galat));
  assert.equal(h.bersih.instansi_peminjam, 'Desa Contoh Satu');
  assert.equal(h.bersih.nama_pj.length, B.TEKS_PENDEK);
  assert.equal(h.bersih.jabatan_pj, '=HYPERLINK("http://x")'); // penangkal formula ada di Repo, bukan di sini
  assert.equal(h.bersih.keperluan.length, B.TEKS_PANJANG);
  assert.ok(h.bersih.keperluan.startsWith('Baris satu baris dua[31m k'));
  assert.equal(h.bersih.lokasi_penggunaan.length, B.TEKS_PANJANG);
  // eslint-disable-next-line no-control-regex
  assert.ok(!/[\u0000-\u001F\u007F-\u009F]/.test(JSON.stringify(polos(h.bersih)).replace(/\\u/g, '')));
});

test('validasi: nilai bukan teks tidak lolos sebagai teks', () => {
  const d = dunia();
  const h = d.g.permohonanValidasi_(dataSah({
    instansi_peminjam: { toString: () => 'Desa Jahat' }, nama_pj: ['a'], keperluan: null, lokasi_penggunaan: 12
  }), konteks(d));
  assert.equal(h.ok, false);
  assert.ok(h.galat.instansi_peminjam);
  assert.ok(h.galat.nama_pj);
  assert.ok(h.galat.keperluan);
  assert.equal(h.galat.lokasi_penggunaan, undefined); // angka polos boleh dibaca sebagai teks
  assert.equal(h.bersih, null);
});

test('validasi: field wajib kosong dilaporkan per field', () => {
  const d = dunia();
  const h = d.g.permohonanValidasi_({}, konteks(d));
  assert.equal(h.ok, false);
  for (const f of ['kategori_peminjam', 'instansi_peminjam', 'nama_pj', 'jabatan_pj', 'telepon', 'keperluan',
    'jenis_kejadian', 'lokasi_penggunaan', 'kecamatan', 'tanggal_mulai', 'tanggal_selesai', 'items',
    'setuju_ketentuan']) {
    assert.equal(typeof h.galat[f], 'string', f);
    assert.ok(h.galat[f].length > 5, f);
  }
  assert.equal(h.galat.email, undefined);
  assert.equal(h.galat.lat, undefined);
});

test('validasi: data bukan objek ditolak tanpa melempar', () => {
  const d = dunia();
  for (const buruk of [null, undefined, 'teks', 7, ['a'], true]) {
    const h = d.g.permohonanValidasi_(buruk, konteks(d));
    assert.equal(h.ok, false);
    assert.equal(typeof h.galat._umum, 'string');
    assert.equal(h.bersih, null);
  }
});

test('validasi: telepon hanya angka, spasi, + dan -, 8 sampai 20 karakter', () => {
  const d = dunia();
  const kasus = [
    ['0812-0000-0000', true], ['+62 812 0000 0000', true], ['05114721000', true], ['08120000', true],
    ['0812000', false], ['0812-0000-0000-0000-00', false], ['0812 0000 abcd', false], ['(0511) 4721000', false],
    ['0812.0000.0000', false], ['+-+-+-+-+-', false], ['', false], ['0812\n00000000<script>', false]
  ];
  for (const [telepon, sah] of kasus) {
    const h = d.g.permohonanValidasi_(dataSah({ telepon }), konteks(d));
    assert.equal(!h.galat.telepon, sah, JSON.stringify(telepon));
  }
  assert.equal(d.g.permohonanValidasi_(dataSah({ telepon: '  0812 0000  0000 ' }), konteks(d)).bersih.telepon,
    '0812 0000 0000');
});

test('validasi: email opsional tetapi harus sah bila diisi', () => {
  const d = dunia();
  const kasus = [
    ['', true], ['desa.contoh@contoh.test', true], ['a@b', false], ['bukan email', false],
    ['a@b.test,c@d.test', false], ['a b@c.test', false], ['a@b.test\nBcc: x@y.test', false], ['<a@b.test>', false]
  ];
  for (const [email, sah] of kasus) {
    const h = d.g.permohonanValidasi_(dataSah({ email }), konteks(d));
    assert.equal(!h.galat.email, sah, JSON.stringify(email));
  }
});

test('validasi: kategori harus kunci KATEGORI_PEMINJAM; BADAN_USAHA ditolak dengan alasan dari skemaTentukan', () => {
  const d = dunia();
  for (const k of ['Desa', 'desa', 'TIDAK_ADA', 'constructor', '__proto__', 'toString', 7, null, ['DESA']]) {
    const h = d.g.permohonanValidasi_(dataSah({ kategori_peminjam: k }), konteks(d));
    assert.ok(h.galat.kategori_peminjam, String(k));
  }
  const h = d.g.permohonanValidasi_(dataSah({ kategori_peminjam: 'BADAN_USAHA' }), konteks(d));
  assert.equal(h.ok, false);
  assert.equal(h.galat.kategori_peminjam, 'ALASAN BADAN USAHA DARI SKEMA');
  // Kategori yang sah tetapi tidak ada di daftar konteks juga ditolak.
  const h2 = d.g.permohonanValidasi_(dataSah(), konteks(d, { kategoriKunci: ['PUSAT'] }));
  assert.ok(h2.galat.kategori_peminjam);
});

test('validasi: jenis kejadian dan kecamatan harus dari daftar', () => {
  const d = dunia();
  const h = d.g.permohonanValidasi_(dataSah({ jenis_kejadian: 'Kebakaran hebat', kecamatan: 'Banjarbaru Utara' }),
    konteks(d));
  assert.ok(h.galat.jenis_kejadian);
  assert.ok(h.galat.kecamatan);
});

test('validasi: tanggal harus tanggal kalender nyata, tidak mundur, selesai tidak sebelum mulai', () => {
  const d = dunia();
  const v = (mulai, selesai) => d.g.permohonanValidasi_(dataSah({ tanggal_mulai: mulai, tanggal_selesai: selesai }),
    konteks(d)).galat;
  assert.ok(v('2027-02-30', '2027-03-02').tanggal_mulai);
  assert.ok(v('2026-12-20', '2026-12-32').tanggal_selesai);
  assert.ok(v('2026-13-01', '2026-12-25').tanggal_mulai);
  assert.ok(v('20/12/2026', '2026-12-25').tanggal_mulai);
  assert.ok(v('2026-12-20T00:00:00', '2026-12-25').tanggal_mulai);
  assert.ok(v(20261220, '2026-12-25').tanggal_mulai);
  assert.ok(v('2027-02-29', '2027-03-02').tanggal_mulai); // 2027 bukan tahun kabisat
  assert.equal(v('2028-02-29', '2028-03-02').tanggal_mulai, undefined);
  assert.ok(v('2026-12-18', '2026-12-25').tanggal_mulai); // kemarin
  assert.equal(v('2026-12-19', '2026-12-19').tanggal_mulai, undefined); // hari ini, satu hari
  assert.equal(v('2026-12-19', '2026-12-19').tanggal_selesai, undefined);
  assert.ok(v('2026-12-25', '2026-12-24').tanggal_selesai);
  assert.ok(v('9999-12-30', '9999-12-31').tanggal_mulai); // tahun tidak wajar
});

test('validasi: lama hari (inklusif) tidak melebihi batas skema kategori', () => {
  const d = dunia();
  const lama = (kategori, hari, tambahan) => {
    const mulai = '2027-01-01';
    const selesai = new Date(Date.UTC(2027, 0, 1) + (hari - 1) * 86400000).toISOString().slice(0, 10);
    return d.g.permohonanValidasi_(dataSah({ kategori_peminjam: kategori, tanggal_mulai: mulai, tanggal_selesai: selesai }),
      konteks(d, tambahan)).galat.tanggal_selesai;
  };
  // Pinjam pakai: 1826 hari.
  assert.equal(lama('PUSAT', 1826), undefined);
  assert.match(lama('PUSAT', 1827), /1826/);
  assert.match(lama('PEMDA_LAIN', 1827), /1826/);
  // Penggunaan sementara: di atas 180 hari tetap boleh diajukan (ditandai di syarat, bukan ditolak).
  assert.equal(lama('OPD_BANJAR', 180), undefined);
  assert.equal(lama('OPD_BANJAR', 400), undefined);
  // Penempatan: batas dari konteks (PENGATURAN MAKS_HARI_PENEMPATAN).
  assert.equal(lama('DESA', 30), undefined);
  assert.match(lama('DESA', 31), /30 hari/);
  assert.match(lama('MASYARAKAT', 31), /30 hari/);
  assert.equal(lama('DESA', 45, { maksHariPenempatan: 45 }), undefined);
  assert.match(lama('DESA', 46, { maksHariPenempatan: '45' }), /45 hari/);
  assert.match(lama('DESA', 31, { maksHariPenempatan: 'abc' }), /30 hari/);
});

test('validasi: barang 1 sampai ITEM_PER_PERMOHONAN, jumlah bulat 1..9999, aset ada dan dapat dipinjam', () => {
  const d = dunia();
  const v = (items) => d.g.permohonanValidasi_(dataSah({ items }), konteks(d));
  assert.ok(v([]).galat.items);
  assert.ok(v('AST-000001').galat.items);
  assert.ok(v({ 0: { aset_id: 'AST-000001', jumlah: 1 }, length: 1 }).galat.items);
  assert.ok(v([{ aset_id: 'AST-999999', jumlah: 1 }]).galat.items);
  assert.ok(v([{ aset_id: 'AST-000003', jumlah: 1 }]).galat.items, 'aset tidak dapat dipinjam');
  assert.ok(v([{ aset_id: '__proto__', jumlah: 1 }]).galat.items);
  assert.ok(v([{ aset_id: { id: 'AST-000001' }, jumlah: 1 }]).galat.items);
  assert.ok(v([null]).galat.items);
  for (const jumlah of [0, -1, 1.5, 10000, '2,5', 'abc', '', null, NaN, Infinity, [2], true]) {
    assert.ok(v([{ aset_id: 'AST-000001', jumlah }]).galat.items, 'jumlah ' + String(jumlah));
  }
  assert.equal(v([{ aset_id: 'AST-000001', jumlah: 9999 }]).galat.items, undefined);
  assert.equal(v([{ aset_id: 'AST-000001', jumlah: '3' }]).bersih.items[0].jumlah, 3);
  // Pesan tidak membedakan "tidak ada" dan "tidak dapat dipinjam".
  assert.equal(v([{ aset_id: 'AST-999999', jumlah: 1 }]).galat.items, v([{ aset_id: 'AST-000003', jumlah: 1 }]).galat.items);

  const banyak = [];
  for (let i = 0; i < d.g.SIPAKAT.BATAS.ITEM_PER_PERMOHONAN + 1; i++) banyak.push({ aset_id: 'AST-000001', jumlah: 1 });
  assert.ok(v(banyak).galat.items);

  // Baris aset yang sama dijumlahkan menjadi satu.
  const gabung = v([{ aset_id: 'AST-000001', jumlah: 2 }, { aset_id: 'AST-000005', jumlah: 1 },
    { aset_id: 'AST-000001', jumlah: 3 }]);
  assert.deepEqual(polos(gabung.bersih.items).map((i) => [i.aset_id, i.jumlah]), [['AST-000001', 5], ['AST-000005', 1]]);
  assert.ok(v([{ aset_id: 'AST-000001', jumlah: 9000 }, { aset_id: 'AST-000001', jumlah: 1000 }]).galat.items);
});

test('validasi: meminta lebih banyak dari stok tetap sah (admin yang memutuskan)', () => {
  const d = dunia();
  const h = d.g.permohonanValidasi_(dataSah({ items: [{ aset_id: 'AST-000005', jumlah: 500 }] }), konteks(d));
  assert.equal(h.ok, true);
});

test('validasi: setuju_ketentuan harus persis true', () => {
  const d = dunia();
  for (const v of [false, 'true', 1, 'on', null, undefined, {}]) {
    assert.ok(d.g.permohonanValidasi_(dataSah({ setuju_ketentuan: v }), konteks(d)).galat.setuju_ketentuan, String(v));
  }
});

test('validasi: lat/lng opsional, berpasangan, dan di dalam kotak Kalimantan Selatan', () => {
  const d = dunia();
  const v = (lat, lng) => d.g.permohonanValidasi_(dataSah({ lat, lng }), konteks(d));
  assert.equal(v('', '').ok, true);
  assert.equal(v('', '').bersih.lat, '');
  assert.equal(v(undefined, null).bersih.lng, '');
  assert.equal(v(-3.4, 114.8).ok, true);
  assert.equal(v(-4.5, 117.0).ok, true);
  assert.equal(v(-1.0, 114.0).ok, true);
  for (const [lat, lng] of [[-4.51, 115], [-0.99, 115], [-3, 113.99], [-3, 117.01], [-3.4, ''], ['', 114.8],
    ['abc', 114.8], [-3.4, '114.8; DROP'], [3.4, 114.8], [114.8, -3.4], [{}, 114.8], [NaN, 114.8]]) {
    assert.ok(v(lat, lng).galat.lat, JSON.stringify([lat, lng]));
  }
});

test('validasi: konteks tanpa hariIni adalah kesalahan pemanggil', () => {
  const d = dunia();
  assert.throws(() => d.g.permohonanValidasi_(dataSah(), { asetList: d.db.ASET }));
});

// ---------------------------------------------------------------------------------------------
// Tiket dan PIN
// ---------------------------------------------------------------------------------------------

test('tiketBuatKode_: SPK-yyMM-5 karakter dari alfabet tanpa 0/O/1/I/L', () => {
  const d = dunia();
  const pola = new RegExp('^SPK-2612-[' + ALFABET + ']{5}$');
  const terlihat = new Set();
  for (let i = 0; i < 300; i++) {
    const kode = d.g.tiketBuatKode_();
    assert.match(kode, pola);
    assert.ok(!/[0O1IL]/.test(kode.slice(9)), kode);
    terlihat.add(kode);
  }
  assert.ok(terlihat.size > 290, 'kode harus acak');
});

test('tiketBuatKode_: mengulang bila kode sudah dipakai baris yang ada', () => {
  const d = dunia();
  d.db.PEMINJAMAN.push({ id: 'PJM-000001', kode_tiket: 'SPK-2612-AAAAA' });
  const urutan = ['AAAAA', 'AAAAA', 'BBBBB'];
  let panggil = 0;
  d.g.tiketAcak_ = () => urutan[Math.min(panggil++, urutan.length - 1)];
  assert.equal(d.g.tiketBuatKode_(), 'SPK-2612-BBBBB');
  assert.equal(panggil, 3);
  assert.ok(d.catat.baca.PEMINJAMAN >= 1);
});

test('tiketBuatPin_: 6 digit, tidak memakai Math.random, sebaran wajar', () => {
  const d = dunia();
  vm.runInContext('Math.random = function () { throw new Error("Math.random tidak boleh dipakai"); };', d.g);
  const hitung = new Array(10).fill(0);
  const terlihat = new Set();
  for (let i = 0; i < 500; i++) {
    const pin = d.g.tiketBuatPin_();
    assert.match(pin, /^\d{6}$/);
    terlihat.add(pin);
    for (const c of pin) hitung[+c]++;
  }
  assert.ok(terlihat.size > 490);
  for (const n of hitung) assert.ok(n > 200 && n < 400, 'sebaran digit: ' + hitung.join(','));
  assert.match(d.g.tiketBuatKode_(), /^SPK-2612-/);
});

test('tiketHashPin_: hex SHA-256 dari pin|id|garam; menolak bekerja tanpa garam', () => {
  const d = dunia();
  assert.equal(d.g.tiketHashPin_('123456', 'PJM-000001'), sha256('123456|PJM-000001|' + GARAM));
  assert.match(d.g.tiketHashPin_('000000', 'PJM-000002'), /^[0-9a-f]{64}$/);
  assert.notEqual(d.g.tiketHashPin_('123456', 'PJM-000001'), d.g.tiketHashPin_('123456', 'PJM-000002'));
  delete d.props.GARAM_TIKET;
  assert.throws(() => d.g.tiketHashPin_('123456', 'PJM-000001'));
});

test('tiketSamaAman_: benar hanya bila sama persis, dan membaca seluruh karakter (tidak berhenti di beda pertama)', () => {
  const d = dunia();
  const a = sha256('a');
  assert.equal(d.g.tiketSamaAman_(a, a), true);
  assert.equal(d.g.tiketSamaAman_(a, sha256('b')), false);
  assert.equal(d.g.tiketSamaAman_(a, a.slice(0, 63)), false);
  assert.equal(d.g.tiketSamaAman_('', ''), false);
  assert.equal(d.g.tiketSamaAman_(a, ''), false);
  assert.equal(d.g.tiketSamaAman_(undefined, undefined), false);

  vm.runInContext('var HITUNG_CCA_ = 0; var cca_ = String.prototype.charCodeAt;' +
    'String.prototype.charCodeAt = function (i) { HITUNG_CCA_++; return cca_.call(this, i); };', d.g);
  const bedaAwal = 'f' + a.slice(1) === a ? '0' + a.slice(1) : 'f' + a.slice(1);
  const bedaAkhir = a.slice(0, 63) + (a[63] === 'f' ? '0' : 'f');
  d.g.HITUNG_CCA_ = 0;
  d.g.tiketSamaAman_(a, bedaAwal);
  const nAwal = d.g.HITUNG_CCA_;
  d.g.HITUNG_CCA_ = 0;
  d.g.tiketSamaAman_(a, bedaAkhir);
  const nAkhir = d.g.HITUNG_CCA_;
  assert.equal(nAwal, nAkhir);
  assert.ok(nAwal >= 128, 'semua 64 karakter kedua teks dibaca');
});

test('permohonanSimpan_: satu kunci, status Diajukan, sumber Portal, hanya hash PIN yang tersimpan', () => {
  const d = dunia();
  const v = d.g.permohonanValidasi_(dataSah({ lat: -3.4, lng: 114.8, email: 'desa@contoh.test' }), konteks(d));
  const h = polos(d.g.permohonanSimpan_(v.bersih, null));
  assert.deepEqual(Object.keys(h).sort(), ['id', 'kode_tiket', 'pin']);
  assert.match(h.pin, /^\d{6}$/);
  assert.equal(d.catat.sisipDiLuarKunci, 0);
  assert.equal(d.db.PEMINJAMAN.length, 1);
  const p = d.db.PEMINJAMAN[0];
  assert.equal(p.id, h.id);
  assert.equal(p.kode_tiket, h.kode_tiket);
  assert.equal(p.status, 'Diajukan');
  assert.equal(p.sumber, 'Portal');
  assert.equal(p.skema, 'Penempatan Dukungan Operasional');
  assert.equal(p.kategori_peminjam, 'DESA');
  assert.equal(p.pin_hash, sha256(h.pin + '|' + h.id + '|' + GARAM));
  assert.equal(p.telepon, '0812-0000-0000');
  assert.equal(p.email, 'desa@contoh.test');
  assert.equal(p.lat, -3.4);
  assert.equal(p.tanggal_mulai, '2026-12-20');
  assert.equal(p.tanggal_selesai, '2026-12-24');
  assert.equal(p.file_surat_url, '');
  assert.ok(!d.g.benar_(p.tampil_peta));
  // Tidak ada kolom di luar HEADERS, dan PIN polos tidak tersimpan di mana pun.
  for (const k of Object.keys(p)) assert.ok(d.g.SIPAKAT.HEADERS.PEMINJAMAN.indexOf(k) !== -1, k);
  assert.ok(JSON.stringify(d.db).indexOf('"' + h.pin + '"') === -1);
  assert.equal(Object.values(p).indexOf(h.pin), -1);

  assert.deepEqual(d.db.PINJAM_ITEM.map((i) => [i.pinjam_id, i.aset_id, i.nama_barang, i.satuan, i.jumlah_diminta]), [
    [h.id, 'AST-000001', 'Pompa jinjing', 'unit', 2],
    [h.id, 'AST-000002', 'Selang 1,5 inci', 'rol', 5]
  ]);
  for (const k of Object.keys(d.db.PINJAM_ITEM[0])) assert.ok(d.g.SIPAKAT.HEADERS.PINJAM_ITEM.indexOf(k) !== -1, k);
});

test('permohonanSimpan_: skema dikosongkan bila skemaTentukan meminta verifikasi', () => {
  const d = dunia();
  const v = d.g.permohonanValidasi_(dataSah({ kategori_peminjam: 'OPD_BANJAR', instansi_peminjam: 'Dinas X Kabupaten Tapin' }),
    konteks(d));
  d.g.permohonanSimpan_(v.bersih, null);
  assert.equal(d.db.PEMINJAMAN[0].skema, '');
  assert.equal(d.db.PEMINJAMAN[0].kategori_peminjam, 'OPD_BANJAR');
});

// ---------------------------------------------------------------------------------------------
// tiketCocok_
// ---------------------------------------------------------------------------------------------

function denganTiket(ubah) {
  const d = dunia(ubah);
  const v = d.g.permohonanValidasi_(dataSah(), konteks(d));
  const tiket = polos(d.g.permohonanSimpan_(v.bersih, null));
  d.catat.baca = {};
  d.catat.cachePut = [];
  return { d, tiket };
}
const pinLain = (pin) => (pin === '111111' ? '222222' : '111111');

test('tiketCocok_: kode dinormalkan (pangkas, huruf besar) dan PIN benar mengembalikan baris', () => {
  const { d, tiket } = denganTiket();
  const p = d.g.tiketCocok_('  ' + tiket.kode_tiket.toLowerCase() + ' ', ' ' + tiket.pin + ' ');
  assert.equal(p.id, tiket.id);
  assert.equal(p.kode_tiket, tiket.kode_tiket);
});

test('tiketCocok_: masukan cacat ditolak sebelum menyentuh sheet maupun cache', () => {
  const { d, tiket } = denganTiket();
  const buruk = [
    [null, tiket.pin], [undefined, undefined], [{}, tiket.pin], [['SPK'], tiket.pin], [12345, 123456],
    ['', ''], ['SPK-2612-AAAA', tiket.pin], ['SPK-2612-AAAAAA', tiket.pin], ['SPK-2612-AAAA0', tiket.pin],
    ['SPK-2612-AAAAO', tiket.pin], ['XXX-2612-AAAAA', tiket.pin], ["SPK-2612-AAAAA' OR 1=1", tiket.pin],
    [tiket.kode_tiket, '12345'], [tiket.kode_tiket, '1234567'], [tiket.kode_tiket, '12345a'],
    [tiket.kode_tiket, 123456], [tiket.kode_tiket, null], [tiket.kode_tiket, { toString: () => tiket.pin }],
    ['A'.repeat(100000), tiket.pin]
  ];
  for (const [kode, pin] of buruk) {
    const e = lempar(() => d.g.tiketCocok_(kode, pin));
    assert.ok(e, JSON.stringify([String(kode).slice(0, 30), String(pin)]));
    assert.equal(e.message, PESAN_TIKET);
    assert.equal(e.publik, true);
  }
  assert.equal(d.catat.baca.PEMINJAMAN, undefined);
  assert.equal(d.catat.cachePut.length, 0);
});

test('tiketCocok_: kode tidak dikenal dan PIN salah melempar pesan generik yang sama', () => {
  const { d, tiket } = denganTiket();
  const eKode = lempar(() => d.g.tiketCocok_('SPK-2612-ZZZZZ', tiket.pin));
  const ePin = lempar(() => d.g.tiketCocok_(tiket.kode_tiket, pinLain(tiket.pin)));
  assert.equal(eKode.message, PESAN_TIKET);
  assert.equal(ePin.message, PESAN_TIKET);
  assert.equal(eKode.message, ePin.message);
  // Keduanya dihitung sebagai percobaan salah (kalau tidak, kunci membocorkan kode mana yang ada).
  assert.equal(d.cache.get('pin:SPK-2612-ZZZZZ').nilai, '1');
  assert.equal(d.cache.get('pin:' + tiket.kode_tiket).nilai, '1');
});

test('tiketCocok_: terkunci setelah PIN_SALAH_MAKS kali salah selama PIN_KUNCI_DETIK, untuk kode ada maupun tidak', () => {
  const { d, tiket } = denganTiket();
  const maks = d.g.SIPAKAT.BATAS.PIN_SALAH_MAKS;
  for (const kode of [tiket.kode_tiket, 'SPK-2612-ZZZZZ']) {
    for (let i = 0; i < maks; i++) {
      assert.equal(lempar(() => d.g.tiketCocok_(kode, pinLain(tiket.pin))).message, PESAN_TIKET, kode + ' #' + i);
    }
    const terkunci = lempar(() => d.g.tiketCocok_(kode, pinLain(tiket.pin)));
    assert.equal(terkunci.message, PESAN_KUNCI);
    assert.equal(terkunci.publik, true);
  }
  // Saat terkunci, PIN yang benar pun ditolak dan sheet tidak dibaca.
  d.catat.baca = {};
  assert.equal(lempar(() => d.g.tiketCocok_(tiket.kode_tiket, tiket.pin)).message, PESAN_KUNCI);
  assert.equal(d.catat.baca.PEMINJAMAN, undefined);
  // Kunci cache: 'pin:' + kode, umur PIN_KUNCI_DETIK.
  const put = d.catat.cachePut.filter((c) => c.k === 'pin:' + tiket.kode_tiket);
  assert.equal(put.length, maks);
  assert.ok(put.every((c) => c.detik === d.g.SIPAKAT.BATAS.PIN_KUNCI_DETIK));
  // Setelah masa kunci lewat, PIN benar diterima lagi.
  d.maju(d.g.SIPAKAT.BATAS.PIN_KUNCI_DETIK + 1);
  assert.equal(d.g.tiketCocok_(tiket.kode_tiket, tiket.pin).id, tiket.id);
});

test('tiketCocok_: PIN benar menghapus hitungan salah', () => {
  const { d, tiket } = denganTiket();
  const maks = d.g.SIPAKAT.BATAS.PIN_SALAH_MAKS;
  for (let i = 0; i < maks - 1; i++) lempar(() => d.g.tiketCocok_(tiket.kode_tiket, pinLain(tiket.pin)));
  assert.equal(d.g.tiketCocok_(tiket.kode_tiket, tiket.pin).id, tiket.id);
  assert.equal(d.cache.has('pin:' + tiket.kode_tiket), false);
  for (let i = 0; i < maks - 1; i++) lempar(() => d.g.tiketCocok_(tiket.kode_tiket, pinLain(tiket.pin)));
  assert.equal(d.g.tiketCocok_(tiket.kode_tiket, tiket.pin).id, tiket.id);
});

test('tiketCocok_: baris tanpa pin_hash (buatan admin/scan) tidak pernah cocok', () => {
  const { d } = denganTiket();
  d.db.PEMINJAMAN.push({ id: 'PJM-000002', kode_tiket: 'SPK-2612-BBBBB', pin_hash: '', status: 'Diajukan' });
  for (const pin of ['000000', '123456']) {
    assert.equal(lempar(() => d.g.tiketCocok_('SPK-2612-BBBBB', pin)).message, PESAN_TIKET);
  }
});

// ---------------------------------------------------------------------------------------------
// publikBatas_
// ---------------------------------------------------------------------------------------------

test('publikBatas_: melempar galat ramah setelah kuota habis, pulih di jendela berikutnya', () => {
  const d = dunia();
  d.jam.kini = Math.floor(d.jam.kini / 3600000) * 3600000 + 1000; // awal jendela
  for (let i = 0; i < 3; i++) d.g.publikBatas_('uji', 3, 3600);
  const e = lempar(() => d.g.publikBatas_('uji', 3, 3600));
  assert.ok(e);
  assert.equal(e.publik, true);
  assert.ok(e.message.length > 10);
  d.g.publikBatas_('lain', 3, 3600); // kunci lain tidak terpengaruh
  d.maju(1800);
  assert.ok(lempar(() => d.g.publikBatas_('uji', 3, 3600)), 'masih di jendela yang sama');
  d.maju(1800);
  d.g.publikBatas_('uji', 3, 3600);
  assert.ok(d.catat.cachePut.every((c) => c.detik === 3600));
});

// ---------------------------------------------------------------------------------------------
// Token formulir
// ---------------------------------------------------------------------------------------------

test('formToken_: base64websafe(waktu).base64websafe(HMAC-SHA256(waktu, garam))', () => {
  const d = dunia();
  const token = d.g.formToken_();
  const waktu = String(d.jam.kini);
  const b64web = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  assert.equal(token, b64web(Buffer.from(waktu)) + '.' + b64web(crypto.createHmac('sha256', GARAM).update(waktu).digest()));
});

test('formTokenSah_: sah hanya bila tanda tangan cocok dan umur FORM_MIN_DETIK..FORM_MAKS_DETIK', () => {
  const d = dunia();
  const B = d.g.SIPAKAT.BATAS;
  const token = d.g.formToken_();
  assert.equal(d.g.formTokenSah_(token), false, 'terlalu cepat');
  d.maju(B.FORM_MIN_DETIK - 1);
  assert.equal(d.g.formTokenSah_(token), false);
  d.maju(1);
  assert.equal(d.g.formTokenSah_(token), true);
  d.maju(B.FORM_MAKS_DETIK - B.FORM_MIN_DETIK);
  assert.equal(d.g.formTokenSah_(token), true);
  d.maju(1);
  assert.equal(d.g.formTokenSah_(token), false, 'kedaluwarsa');
});

test('formTokenSah_: token palsu, diubah, atau cacat ditolak tanpa melempar', () => {
  const d = dunia();
  const token = d.g.formToken_();
  d.maju(60);
  assert.equal(d.g.formTokenSah_(token), true);
  const [waktu, ttd] = token.split('.');
  const b64web = (s) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  const waktuLain = b64web(String(d.jam.kini - 30000));
  const ttdGaramLain = crypto.createHmac('sha256', 'garam-lain').update(String(d.jam.kini - 60000)).digest('base64')
    .replace(/\+/g, '-').replace(/\//g, '_');
  const buruk = [
    waktuLain + '.' + ttd, waktu + '.' + ttdGaramLain, waktu + '.', '.' + ttd, waktu, token + '.x', token + 'A',
    ttd + '.' + waktu, '', 'a.b', '!!!.???', null, undefined, 123, {}, [token], 'x'.repeat(100000),
    b64web('bukan-angka') + '.' + ttd, b64web('-5') + '.' + ttd
  ];
  for (const t of buruk) assert.equal(d.g.formTokenSah_(t), false, String(t).slice(0, 40));
  // Token dari masa depan (jam mundur) juga ditolak.
  const nanti = d.g.formToken_();
  d.maju(-120);
  assert.equal(d.g.formTokenSah_(nanti), false);
});

// ---------------------------------------------------------------------------------------------
// Unggah surat
// ---------------------------------------------------------------------------------------------

test('unggahSurat_: PDF/JPEG/PNG sah disimpan dengan nama buatan sistem di folder surat, tanpa mengubah berbagi', () => {
  const d = dunia();
  const kasus = [
    [PDF, 'application/pdf', 'pdf'], [JPG, 'image/jpeg', 'jpg'], [PNG, 'image/png', 'png']
  ];
  for (const [isi, mime, ext] of kasus) {
    const url = d.g.unggahSurat_({ nama: '../../etc/passwd <script>.exe', mime, base64: b64(isi) }, 'SPK-2612-ABCDE');
    assert.match(url, /^https:\/\/drive\.contoh\.test\//);
    const b = d.catat.berkas[d.catat.berkas.length - 1];
    assert.equal(b.nama, 'SPK-2612-ABCDE-surat-permohonan.' + ext);
    assert.equal(b.mime, mime);
    assert.equal(b.folder, 'folder-surat');
    assert.equal(b.ukuran, isi.length);
  }
  assert.equal(d.catat.setSharing, 0);
});

test('unggahSurat_: menolak MIME lain, magic bytes tidak cocok, ukuran berlebih, base64 rusak, dan berkas kosong', () => {
  const d = dunia();
  const batas = d.g.SIPAKAT.BATAS.UNGGAH_BYTE;
  const besar = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(batas - 4, 0x20)]); // batas + 1 byte
  const pas = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(batas - 5, 0x20)]); // tepat batas
  const buruk = [
    { nama: 'a.html', mime: 'text/html', base64: b64(Buffer.from('<html>')) },
    { nama: 'a.svg', mime: 'image/svg+xml', base64: b64(Buffer.from('<svg>')) },
    { nama: 'a.pdf', mime: 'application/pdf', base64: b64(PNG) },
    { nama: 'a.png', mime: 'image/png', base64: b64(PDF) },
    { nama: 'a.jpg', mime: 'image/jpeg', base64: b64(Buffer.from('MZ' + 'x'.repeat(40))) },
    { nama: 'a.pdf', mime: 'application/pdf', base64: b64(Buffer.from(' %PDF-1.4')) },
    { nama: 'a.pdf', mime: 'application/pdf', base64: b64(besar) },
    { nama: 'a.pdf', mime: 'application/pdf', base64: '%%%bukan base64%%%' },
    { nama: 'a.pdf', mime: 'application/pdf', base64: 'data:application/pdf;base64,' + b64(PDF) },
    { nama: 'a.pdf', mime: 'application/pdf', base64: '' },
    { nama: 'a.pdf', mime: 'application/pdf', base64: 12345 },
    { nama: 'a.pdf', mime: ['application/pdf'], base64: b64(PDF) },
    { nama: 'a.pdf', base64: b64(PDF) },
    'bukan objek', 42, ['x']
  ];
  for (const berkas of buruk) {
    const e = lempar(() => d.g.unggahSurat_(berkas, 'SPK-2612-ABCDE'));
    assert.ok(e, JSON.stringify(berkas).slice(0, 60));
    assert.equal(e.publik, true, e.message);
    assert.equal(e.field, 'berkas');
  }
  assert.equal(d.catat.berkas.length, 0);
  d.g.unggahSurat_({ nama: 'a.pdf', mime: 'application/pdf', base64: b64(pas) }, 'SPK-2612-ABCDE');
  assert.equal(d.catat.berkas.length, 1);
});

test('unggahSurat_: kegagalan Drive menjadi galat field berkas tanpa membocorkan rincian', () => {
  const d = dunia({ driveGagal: true });
  const e = lempar(() => d.g.unggahSurat_({ nama: 'a.pdf', mime: 'application/pdf', base64: b64(PDF) }, 'SPK-2612-ABCDE'));
  assert.equal(e.publik, true);
  assert.equal(e.field, 'berkas');
  assert.ok(e.message.indexOf('RAHASIA') === -1);
  assert.ok(d.catat.galatKonsol.some((s) => s.indexOf('RAHASIA-INTERNAL') !== -1), 'rincian masuk console.error');
});

// ---------------------------------------------------------------------------------------------
// permohonanUntukPublik_
// ---------------------------------------------------------------------------------------------

function barisRahasia(tambahan) {
  return Object.assign({
    id: 'PJM-000077', kode_tiket: 'SPK-2612-ABCDE', pin_hash: 'HASHPINRAHASIA0123456789abcdef', sumber: 'Portal',
    status: 'Diserahkan', skema: 'Pinjam Pakai', kategori_peminjam: 'PEMDA_LAIN',
    instansi_peminjam: 'BPBD Kabupaten Contoh', nama_pj: 'NAMA PJ RAHASIA', jabatan_pj: 'JABATAN PJ RAHASIA',
    nip_pj: '000000000000000003', telepon: '0812-7777-8888', email: 'pj.rahasia@contoh.test',
    keperluan: 'Pemadaman karhutla', jenis_kejadian: 'Karhutla', lokasi_penggunaan: 'LOKASI RINCI RAHASIA',
    kecamatan: 'Gambut', lat: -3.123456, lng: 114.654321, lokasi_id: 'LOK-000009', tampil_peta: true,
    tanggal_mulai: '2026-12-01', tanggal_selesai: '2026-12-15', tanggal_serah: '2026-12-02', tanggal_kembali: '',
    nomor_surat_permohonan: 'NOMORSURATRAHASIA/1', tanggal_surat_permohonan: '2026-11-28',
    file_surat_url: 'https://drive.contoh.test/SURATRAHASIA', file_scan_url: 'https://drive.contoh.test/SCANRAHASIA',
    petugas_serah: 'PETUGAS SERAH RAHASIA', petugas_terima: 'PETUGAS TERIMA RAHASIA', abaikan_cadangan: true,
    alasan_tolak: '', catatan: 'CATATAN INTERNAL ADMIN', tindak_lanjut: 'Perlu',
    catatan_tindak_lanjut: 'TINDAK LANJUT RAHASIA', pengingat_terakhir: '2026-12-18|TERLAMBAT',
    dibuat: '2026-11-29T08:15:00', diubah: '2026-12-18T07:00:00'
  }, tambahan || {});
}
const ITEM_RAHASIA = [
  { id: 'ITM-000001', pinjam_id: 'PJM-000077', aset_id: 'AST-000001', nama_barang: 'Pompa jinjing', satuan: 'unit',
    jumlah_diminta: 4, jumlah_disetujui: 3, jumlah_serah: 3, kondisi_serah: 'Baik', jumlah_kembali: 1,
    kondisi_kembali: 'Rusak Ringan', jumlah_rusak: 1, jumlah_hilang: 0, catatan: 'CATATAN ITEM RAHASIA' },
  { id: 'ITM-000002', pinjam_id: 'PJM-000099', aset_id: 'AST-000002', nama_barang: 'BARANG TIKET LAIN', satuan: 'rol',
    jumlah_diminta: 9, jumlah_disetujui: 9, jumlah_serah: 9, jumlah_kembali: 0 }
];
const DOK_RAHASIA = [
  { id: 'DOK-000001', pinjam_id: 'PJM-000077', jenis_dok: 'PERJANJIAN_PINJAM_PAKAI', nomor: 'PPK/BPBD-BJR/001/XII/2026',
    tanggal: '2026-12-01', file_url: 'https://docs.contoh.test/DOKRAHASIA1', dibuat_oleh: 'admin.rahasia@contoh.test',
    dibuat: '2026-12-01T09:00:00' },
  { id: 'DOK-000002', pinjam_id: 'PJM-000077', jenis_dok: 'BAST', nomor: '300.2.1/001/BAST/KL/BPBD/2026',
    tanggal: '2026-12-02', file_url: 'https://docs.contoh.test/DOKRAHASIA2', dibuat_oleh: 'admin.rahasia@contoh.test',
    dibuat: '2026-12-02T09:00:00' },
  { id: 'DOK-000003', pinjam_id: 'PJM-000077', jenis_dok: 'BAST', nomor: '300.2.1/002/BAST/KL/BPBD/2026',
    tanggal: '2026-12-03', file_url: 'https://docs.contoh.test/DOKRAHASIA3', dibuat_oleh: 'admin.rahasia@contoh.test',
    dibuat: '2026-12-03T09:00:00' },
  { id: 'DOK-000004', pinjam_id: 'PJM-000099', jenis_dok: 'BA_PENGEMBALIAN', nomor: 'NOMOR-TIKET-LAIN',
    tanggal: '2026-12-04', file_url: 'https://docs.contoh.test/DOKRAHASIA4', dibuat_oleh: 'x', dibuat: '2026-12-04T09:00:00' }
];
const PPJ_RAHASIA = [
  { id: 'PPJ-000001', pinjam_id: 'PJM-000077', tanggal_selesai_lama: '2026-12-10', tanggal_selesai_baru: '2026-12-15',
    alasan: 'ALASAN PERPANJANGAN RAHASIA', status: 'Disetujui', diajukan_oleh: 'Portal',
    catatan_putusan: 'CATATAN PUTUSAN RAHASIA', dibuat: '2026-12-08T10:00:00', diputus: '2026-12-09T10:00:00' },
  { id: 'PPJ-000002', pinjam_id: 'PJM-000099', tanggal_selesai_lama: '2026-12-10', tanggal_selesai_baru: '2027-06-06',
    alasan: 'x', status: 'Diajukan', diajukan_oleh: 'Portal', catatan_putusan: '', dibuat: '2026-12-08T10:00:00' }
];
const KTX = { hariIni: HARI_INI, maksHariPenempatan: 30 };

test('permohonanUntukPublik_: hanya field daftar putih; tidak ada data pribadi, hash PIN, catatan, petugas, atau URL berkas', () => {
  const d = dunia();
  const h = polos(d.g.permohonanUntukPublik_(barisRahasia(), ITEM_RAHASIA, DOK_RAHASIA, PPJ_RAHASIA, KTX));
  const teks = JSON.stringify(h);
  for (const rahasia of ['HASHPINRAHASIA', '000000000000000003', '0812-7777-8888', 'pj.rahasia@contoh.test',
    'CATATAN INTERNAL ADMIN', 'PETUGAS SERAH RAHASIA', 'PETUGAS TERIMA RAHASIA', 'TINDAK LANJUT RAHASIA',
    'NAMA PJ RAHASIA', 'JABATAN PJ RAHASIA', 'LOKASI RINCI RAHASIA', 'NOMORSURATRAHASIA', 'SURATRAHASIA',
    'SCANRAHASIA', 'DOKRAHASIA', 'admin.rahasia', 'CATATAN ITEM RAHASIA', 'ALASAN PERPANJANGAN RAHASIA',
    'CATATAN PUTUSAN RAHASIA', 'BARANG TIKET LAIN', 'NOMOR-TIKET-LAIN', '2027-06-06', '3.123456', '114.654321',
    'PJM-000077', 'AST-000001', 'LOK-000009', 'TERLAMBAT', 'https://']) {
    assert.equal(teks.indexOf(rahasia), -1, rahasia);
  }
  for (const kunci of ['telepon', 'email', 'nip_pj', 'pin_hash', 'catatan', 'petugas_serah', 'petugas_terima',
    'file_url', 'file_surat_url', 'file_scan_url', 'nama_pj', 'id', 'pinjam_id', 'aset_id', 'lat', 'lng']) {
    assert.equal(teks.indexOf('"' + kunci + '"'), -1, kunci);
  }
  assert.deepEqual(Object.keys(h).sort(), ['alasan_tolak', 'boleh', 'dokumen', 'instansi_peminjam', 'items',
    'jenis_kejadian', 'kecamatan', 'keperluan', 'kode_tiket', 'linimasa', 'perpanjangan', 'skema', 'status', 'syarat',
    'tanggal_kembali', 'tanggal_mulai', 'tanggal_selesai', 'tanggal_serah', 'terlambat_hari']);
  assert.deepEqual(h.items, [{ nama_barang: 'Pompa jinjing', satuan: 'unit', jumlah_diminta: 4, jumlah_disetujui: 3,
    jumlah_serah: 3, jumlah_kembali: 1 }]);
  assert.deepEqual(h.perpanjangan, [{ tanggal_selesai_baru: '2026-12-15', status: 'Disetujui', dibuat: '2026-12-08' }]);
});

test('permohonanUntukPublik_: dokumen = dokumen buatan sistem menurut skema, terbit bila ada baris DOKUMEN', () => {
  const d = dunia();
  const h = polos(d.g.permohonanUntukPublik_(barisRahasia(), ITEM_RAHASIA, DOK_RAHASIA, PPJ_RAHASIA, KTX));
  assert.deepEqual(h.dokumen, [
    { label: 'Perjanjian Pinjam Pakai', nomor: 'PPK/BPBD-BJR/001/XII/2026', tanggal: '2026-12-01', terbit: true },
    // Dua versi BAST: yang terakhir yang ditampilkan.
    { label: 'Berita Acara Serah Terima', nomor: '300.2.1/002/BAST/KL/BPBD/2026', tanggal: '2026-12-03', terbit: true },
    { label: 'Berita Acara Pengembalian', nomor: '', tanggal: '', terbit: false }
  ]);
  assert.equal(h.syarat.batas_hari, 1826);
  assert.equal(h.syarat.dokumen.length, 5);
  const tanpaSkema = polos(d.g.permohonanUntukPublik_(barisRahasia({ skema: '', status: 'Diajukan' }), [], [], [], KTX));
  assert.deepEqual(tanpaSkema.dokumen, []);
});

test('permohonanUntukPublik_: linimasa dari dibuat, tanggal_serah, tanggal_kembali, dan status sekarang', () => {
  const d = dunia();
  const lin = (tambahan) => polos(d.g.permohonanUntukPublik_(barisRahasia(tambahan), [], [], [], KTX)).linimasa;
  const awal = { status: 'Diajukan', tanggal: '2026-11-29' };
  assert.deepEqual(lin({ status: 'Diajukan', tanggal_serah: '' }), [awal]);
  assert.deepEqual(lin({ status: 'Diverifikasi', tanggal_serah: '' }), [awal, { status: 'Diverifikasi', tanggal: '' }]);
  assert.deepEqual(lin({ status: 'Disetujui', tanggal_serah: '' }), [awal, { status: 'Disetujui', tanggal: '' }]);
  assert.deepEqual(lin({ status: 'Ditolak', tanggal_serah: '' }), [awal, { status: 'Ditolak', tanggal: '' }]);
  assert.deepEqual(lin({ status: 'Dibatalkan', tanggal_serah: '' }), [awal, { status: 'Dibatalkan', tanggal: '' }]);
  assert.deepEqual(lin({ status: 'Diserahkan' }), [awal, { status: 'Diserahkan', tanggal: '2026-12-02' }]);
  assert.deepEqual(lin({ status: 'Kembali Sebagian', tanggal_kembali: '2026-12-10' }),
    [awal, { status: 'Diserahkan', tanggal: '2026-12-02' }, { status: 'Kembali Sebagian', tanggal: '2026-12-10' }]);
  assert.deepEqual(lin({ status: 'Selesai', tanggal_kembali: '2026-12-14' }),
    [awal, { status: 'Diserahkan', tanggal: '2026-12-02' }, { status: 'Selesai', tanggal: '2026-12-14' }]);
});

test('permohonanUntukPublik_: terlambat_hari hanya saat barang di luar dan lewat tanggal selesai', () => {
  const d = dunia();
  const t = (tambahan, hariIni) => d.g.permohonanUntukPublik_(barisRahasia(tambahan), [], [], [],
    { hariIni: hariIni || HARI_INI }).terlambat_hari;
  assert.equal(t({ status: 'Diserahkan', tanggal_selesai: '2026-12-15' }), 4);
  assert.equal(t({ status: 'Kembali Sebagian', tanggal_selesai: '2026-12-18' }), 1);
  assert.equal(t({ status: 'Diserahkan', tanggal_selesai: '2026-12-19' }), 0);
  assert.equal(t({ status: 'Diserahkan', tanggal_selesai: '2026-12-25' }), 0);
  assert.equal(t({ status: 'Disetujui', tanggal_selesai: '2026-12-01' }), 0);
  assert.equal(t({ status: 'Selesai', tanggal_selesai: '2026-12-01' }), 0);
  assert.equal(t({ status: 'Diserahkan', tanggal_selesai: '' }), 0);
  assert.equal(t({ status: 'Diserahkan', tanggal_selesai: 'besok' }), 0);
});

test('permohonanUntukPublik_: boleh.batal dan boleh.perpanjang menurut status dan perpanjangan yang menunggu', () => {
  const d = dunia();
  const boleh = (status, ppj) => polos(d.g.permohonanUntukPublik_(barisRahasia({ status }), [], [], ppj || [], KTX)).boleh;
  const harap = {
    'Diajukan': [true, false], 'Diverifikasi': [true, false], 'Disetujui': [false, true], 'Diserahkan': [false, true],
    'Kembali Sebagian': [false, true], 'Selesai': [false, false], 'Ditolak': [false, false], 'Dibatalkan': [false, false]
  };
  for (const status of Object.keys(harap)) {
    assert.deepEqual(boleh(status), { batal: harap[status][0], perpanjang: harap[status][1] }, status);
  }
  const menunggu = [{ pinjam_id: 'PJM-000077', tanggal_selesai_baru: '2026-12-30', status: 'Diajukan', dibuat: '2026-12-18T09:00:00' }];
  assert.equal(boleh('Diserahkan', menunggu).perpanjang, false);
  // Perpanjangan tiket lain yang menunggu tidak menghalangi.
  assert.equal(boleh('Diserahkan', [PPJ_RAHASIA[1]]).perpanjang, true);
  assert.equal(boleh('Diserahkan', [PPJ_RAHASIA[0]]).perpanjang, true);
});

// ---------------------------------------------------------------------------------------------
// publikAjukan
// ---------------------------------------------------------------------------------------------

test('publikAjukan: berhasil menyimpan, mengembalikan kode + PIN + skema + syarat, memberi tahu admin, mencatat log', () => {
  const d = dunia();
  const h = ajukan(d);
  assert.equal(h.ok, true, JSON.stringify(h));
  assert.deepEqual(Object.keys(h).sort(), ['kode_tiket', 'ok', 'pin', 'skema', 'syarat']);
  assert.match(h.kode_tiket, /^SPK-2612-/);
  assert.match(h.pin, /^\d{6}$/);
  assert.equal(h.skema, 'Penempatan Dukungan Operasional');
  assert.equal(h.syarat.batas_hari, 30);
  assert.equal(d.db.PEMINJAMAN.length, 1);
  assert.equal(d.db.PINJAM_ITEM.length, 2);
  assert.equal(d.db.PEMINJAMAN[0].status, 'Diajukan');
  assert.equal(d.db.PEMINJAMAN[0].sumber, 'Portal');
  assert.equal(d.catat.notif.length, 1);
  assert.equal(d.catat.notif[0].id, d.db.PEMINJAMAN[0].id);
  assert.equal(d.catat.log.length, 1);
  assert.equal(d.catat.log[0].entitas, 'PEMINJAMAN');
  assert.equal(d.catat.log[0].id, d.db.PEMINJAMAN[0].id);
  // PIN tidak ikut ke log, notifikasi, maupun sheet.
  assert.equal(JSON.stringify([d.catat.log, d.catat.notif, d.db]).indexOf('"' + h.pin + '"'), -1);
  assert.equal(JSON.stringify(d.catat.log).indexOf(h.pin), -1);
  // PIN hanya muncul sekali: lacak tidak pernah mengembalikannya.
  const lacak = polos(d.g.publikLacak(h.kode_tiket, h.pin));
  assert.equal(lacak.kode_tiket, h.kode_tiket);
  assert.equal(JSON.stringify(lacak).indexOf(h.pin), -1);
  assert.equal(JSON.stringify(lacak).indexOf(d.db.PEMINJAMAN[0].pin_hash), -1);
});

test('publikAjukan: lama di atas 180 hari untuk penggunaan sementara diterima dan ditandai di syarat', () => {
  const d = dunia();
  const h = ajukan(d, { kategori_peminjam: 'OPD_BANJAR', instansi_peminjam: 'Dinas Contoh Kabupaten Banjar',
    tanggal_mulai: '2027-01-01', tanggal_selesai: '2027-09-30' });
  assert.equal(h.ok, true, JSON.stringify(h));
  assert.equal(h.skema, 'Penggunaan Sementara');
  assert.deepEqual(h.syarat.peringatan, ['PERLU PERSETUJUAN BUPATI']);
});

test('publikAjukan: batas penempatan diambil dari PENGATURAN MAKS_HARI_PENEMPATAN', () => {
  const d = dunia();
  d.pengaturan.MAKS_HARI_PENEMPATAN = '10';
  const gagal = ajukan(d, { tanggal_mulai: '2026-12-20', tanggal_selesai: '2026-12-30' }); // 11 hari
  assert.equal(gagal.ok, false);
  assert.match(gagal.galat.tanggal_selesai, /10 hari/);
  assert.equal(ajukan(d, { tanggal_mulai: '2026-12-20', tanggal_selesai: '2026-12-29' }).ok, true);
});

test('publikAjukan: permintaan melebihi stok tetap diterima; aset yang tidak dapat dipinjam ditolak', () => {
  const d = dunia();
  assert.equal(ajukan(d, { items: [{ aset_id: 'AST-000005', jumlah: 900 }] }).ok, true);
  const h = ajukan(d, { items: [{ aset_id: 'AST-000003', jumlah: 1 }] });
  assert.equal(h.ok, false);
  assert.ok(h.galat.items);
  assert.equal(d.db.PEMINJAMAN.length, 1);
});

test('publikAjukan: PORTAL_AKTIF bukan TRUE menghentikan segalanya dengan galat _umum', () => {
  const d = dunia();
  d.pengaturan.PORTAL_AKTIF = 'FALSE';
  const token = tokenMatang(d);
  d.catat.cachePut = [];
  const h = polos(d.g.publikAjukan(dataSah({ token_form: token, situs_web: 'http://spam.test' })));
  assert.equal(h.ok, false);
  assert.deepEqual(Object.keys(h.galat), ['_umum']);
  assert.equal(d.db.PEMINJAMAN.length, 0);
  assert.equal(d.catat.cachePut.length, 0, 'pembatas tidak disentuh');
  assert.equal(d.catat.notif.length, 0);
});

test('publikAjukan: honeypot terisi mendapat bentuk sukses palsu tanpa menyimpan apa pun', () => {
  const d = dunia();
  const token = tokenMatang(d);
  d.catat.cachePut = [];
  const h = polos(d.g.publikAjukan(dataSah({ token_form: token, situs_web: 'http://spam.test' })));
  assert.equal(h.ok, true);
  assert.deepEqual(Object.keys(h).sort(), ['kode_tiket', 'ok', 'pin', 'skema', 'syarat']);
  assert.match(h.kode_tiket, new RegExp('^SPK-2612-[' + ALFABET + ']{5}$'));
  assert.match(h.pin, /^\d{6}$/);
  assert.equal(d.db.PEMINJAMAN.length, 0);
  assert.equal(d.db.PINJAM_ITEM.length, 0);
  assert.equal(d.catat.notif.length, 0);
  assert.equal(d.catat.log.length, 0);
  assert.equal(d.catat.berkas.length, 0);
  assert.equal(d.catat.cachePut.length, 0, 'kuota permohonan tidak terpakai oleh bot');
  // Honeypot diperiksa sebelum token: token rusak pun tetap mendapat sukses palsu.
  assert.equal(polos(d.g.publikAjukan(dataSah({ token_form: 'rusak', situs_web: 'x' }))).ok, true);
  assert.equal(d.db.PEMINJAMAN.length, 0);
});

test('publikAjukan: token formulir tidak sah (palsu, terlalu cepat, kedaluwarsa) ditolak sebelum pembatas dan validasi', () => {
  const d = dunia();
  const cepat = d.g.formToken_();
  for (const token of [undefined, '', 'palsu.palsu', cepat]) {
    const h = polos(d.g.publikAjukan(dataSah({ token_form: token, situs_web: '', kategori_peminjam: 'TIDAK_ADA' })));
    assert.equal(h.ok, false);
    assert.deepEqual(Object.keys(h.galat), ['_umum'], String(token));
  }
  d.maju(d.g.SIPAKAT.BATAS.FORM_MAKS_DETIK + 1);
  assert.deepEqual(Object.keys(polos(d.g.publikAjukan(dataSah({ token_form: cepat }))).galat), ['_umum']);
  assert.equal(d.catat.cachePut.length, 0);
  assert.equal(d.db.PEMINJAMAN.length, 0);
});

test('publikAjukan: pembatas global MAKS_PERMOHONAN_PER_JAM dihitung sebelum validasi', () => {
  const d = dunia();
  d.pengaturan.MAKS_PERMOHONAN_PER_JAM = '3';
  d.jam.kini = Math.floor(d.jam.kini / 3600000) * 3600000 + 1000;
  const token = tokenMatang(d);
  const kirim = (tambahan) => polos(d.g.publikAjukan(dataSah(Object.assign({ token_form: token }, tambahan || {}))));
  assert.equal(kirim().ok, true);
  assert.ok(kirim({ telepon: 'salah' }).galat.telepon, 'kiriman tidak sah tetap memakai kuota');
  assert.equal(kirim().ok, true);
  const habis = kirim();
  assert.equal(habis.ok, false);
  assert.deepEqual(Object.keys(habis.galat), ['_umum']);
  assert.equal(d.db.PEMINJAMAN.length, 2);
  const put = d.catat.cachePut.filter((c) => c.k.indexOf('ajukan') !== -1);
  assert.equal(put.length, 3);
  assert.ok(put.every((c) => c.detik === 3600));
  // Pengaturan rusak kembali ke bawaan 20, tidak mematikan atau membuka pembatas.
  const d2 = dunia();
  d2.pengaturan.MAKS_PERMOHONAN_PER_JAM = 'banyak';
  d2.jam.kini = Math.floor(d2.jam.kini / 3600000) * 3600000 + 1000;
  const token2 = tokenMatang(d2);
  let lolos = 0;
  for (let i = 0; i < 25; i++) if (polos(d2.g.publikAjukan(dataSah({ token_form: token2 }))).ok) lolos++;
  assert.equal(lolos, 20);
});

test('publikAjukan: galat validasi dikembalikan per field dan tidak ada yang tersimpan', () => {
  const d = dunia();
  const h = ajukan(d, { telepon: 'abc', kategori_peminjam: 'BADAN_USAHA', setuju_ketentuan: false });
  assert.equal(h.ok, false);
  assert.ok(h.galat.telepon);
  assert.equal(h.galat.kategori_peminjam, 'ALASAN BADAN USAHA DARI SKEMA');
  assert.ok(h.galat.setuju_ketentuan);
  assert.equal(d.db.PEMINJAMAN.length, 0);
  assert.equal(d.catat.notif.length, 0);
  for (const buruk of [null, 'teks', 5, [1]]) {
    const hb = polos(d.g.publikAjukan(buruk));
    assert.equal(hb.ok, false);
    assert.ok(hb.galat._umum);
  }
});

test('publikAjukan: dengan surat sah, berkas tersimpan dan URL hanya ada di sheet', () => {
  const d = dunia();
  const h = ajukan(d, { berkas: { nama: 'surat saya.pdf', mime: 'application/pdf', base64: b64(PDF) } });
  assert.equal(h.ok, true, JSON.stringify(h));
  assert.equal(d.catat.berkas.length, 1);
  assert.equal(d.catat.berkas[0].nama, h.kode_tiket + '-surat-permohonan.pdf');
  assert.equal(d.catat.berkas[0].folder, 'folder-surat');
  assert.equal(d.catat.setSharing, 0);
  assert.match(d.db.PEMINJAMAN[0].file_surat_url, /^https:\/\/drive\.contoh\.test\//);
  assert.equal(JSON.stringify(h).indexOf('drive.contoh.test'), -1);
  // Tanpa berkas (null, '', objek kosong) tetap berhasil.
  for (const kosong of [null, '', {}, { nama: '', mime: '', base64: '' }]) {
    assert.equal(ajukan(d, { berkas: kosong }).ok, true, JSON.stringify(kosong));
  }
  assert.equal(d.catat.berkas.length, 1);
});

test('publikAjukan: unggahan gagal menggagalkan seluruh permohonan dengan galat field berkas', () => {
  const d = dunia();
  const h = ajukan(d, { berkas: { nama: 'virus.pdf', mime: 'application/pdf', base64: b64(PNG) } });
  assert.equal(h.ok, false);
  assert.deepEqual(Object.keys(h.galat), ['berkas']);
  assert.equal(d.db.PEMINJAMAN.length, 0);
  assert.equal(d.db.PINJAM_ITEM.length, 0);
  assert.equal(d.catat.notif.length, 0);
  assert.equal(ajukan(d, { berkas: 'teks' }).galat.berkas.length > 0, true);

  const d2 = dunia({ driveGagal: true });
  const h2 = ajukan(d2, { berkas: { nama: 'a.pdf', mime: 'application/pdf', base64: b64(PDF) } });
  assert.equal(h2.ok, false);
  assert.deepEqual(Object.keys(h2.galat), ['berkas']);
  assert.equal(JSON.stringify(h2).indexOf('RAHASIA'), -1);
  assert.equal(d2.db.PEMINJAMAN.length, 0);
});

test('publikAjukan: notifikasi yang gagal tidak menggagalkan permohonan', () => {
  const d = dunia({ notifGagal: true });
  const h = ajukan(d);
  assert.equal(h.ok, true);
  assert.equal(d.db.PEMINJAMAN.length, 1);
});

// ---------------------------------------------------------------------------------------------
// Pembungkus publik*, lacak, perpanjangan, batal
// ---------------------------------------------------------------------------------------------

test('publik*: galat tak terduga dicatat di console.error dan diganti pesan generik', () => {
  const d = dunia({ repoGagal: true });
  const panggil = [
    () => d.g.publikKatalog('2026-12-20', '2026-12-21'),
    () => d.g.publikLacak('SPK-2612-ABCDE', '123456'),
    () => d.g.publikAjukan(dataSah({ token_form: tokenMatang(d) })),
    () => d.g.publikAjukanPerpanjangan('SPK-2612-ABCDE', '123456', '2027-01-01', 'alasan panjang'),
    () => d.g.publikBatalkan('SPK-2612-ABCDE', '123456', 'alasan panjang')
  ];
  for (const fn of panggil) {
    d.catat.galatKonsol = [];
    const e = lempar(fn);
    assert.ok(e);
    assert.equal(e.message, PESAN_UMUM);
    assert.equal(JSON.stringify(e.message).indexOf('RAHASIA'), -1);
    assert.ok(d.catat.galatKonsol.some((s) => s.indexOf('1AbC-RAHASIA') !== -1), 'rincian ada di console.error');
  }
});

test('publik*: galat pengguna yang diharapkan mempertahankan pesan ramahnya', () => {
  const { d, tiket } = denganTiket();
  assert.equal(lempar(() => d.g.publikLacak(tiket.kode_tiket, pinLain(tiket.pin))).message, PESAN_TIKET);
  assert.equal(lempar(() => d.g.publikLacak('bukan kode', 'x')).message, PESAN_TIKET);
  assert.equal(d.catat.galatKonsol.length, 0);
});

test('publikLacak: mengembalikan bentuk kontrak untuk tiket sendiri saja', () => {
  const { d, tiket } = denganTiket();
  d.db.PINJAM_ITEM.push({ id: 'ITM-000099', pinjam_id: 'PJM-000099', nama_barang: 'BARANG TIKET LAIN', satuan: 'x',
    jumlah_diminta: 1 });
  d.db.DOKUMEN.push({ id: 'DOK-000001', pinjam_id: tiket.id, jenis_dok: 'BA_PENEMPATAN', nomor: '300.2.1/001/BA-PNP/KL/BPBD/2026',
    tanggal: '2026-12-20', file_url: 'https://docs.contoh.test/DOKRAHASIA', dibuat_oleh: 'admin@contoh.test' });
  const h = polos(d.g.publikLacak(tiket.kode_tiket.toLowerCase(), tiket.pin));
  assert.equal(h.kode_tiket, tiket.kode_tiket);
  assert.equal(h.status, 'Diajukan');
  assert.equal(h.items.length, 2);
  assert.equal(h.syarat.batas_hari, 30);
  assert.deepEqual(h.boleh, { batal: true, perpanjang: false });
  assert.deepEqual(h.dokumen[0], { label: 'Berita Acara Penempatan', nomor: '300.2.1/001/BA-PNP/KL/BPBD/2026',
    tanggal: '2026-12-20', terbit: true });
  const teks = JSON.stringify(h);
  for (const rahasia of ['BARANG TIKET LAIN', 'DOKRAHASIA', '0812-0000-0000', 'Penanggung Jawab Contoh', tiket.pin,
    d.db.PEMINJAMAN[0].pin_hash, tiket.id]) {
    assert.equal(teks.indexOf(rahasia), -1, rahasia);
  }
});

test('publikLacak: dibatasi 600 kali per jam secara global', () => {
  const { d, tiket } = denganTiket();
  d.jam.kini = Math.floor(d.jam.kini / 3600000) * 3600000 + 1000;
  for (let i = 0; i < 600; i++) d.g.publikLacak(tiket.kode_tiket, tiket.pin);
  const e = lempar(() => d.g.publikLacak(tiket.kode_tiket, tiket.pin));
  assert.ok(e);
  assert.notEqual(e.message, PESAN_UMUM);
  assert.notEqual(e.message, PESAN_TIKET);
  d.maju(3600);
  assert.equal(d.g.publikLacak(tiket.kode_tiket, tiket.pin).kode_tiket, tiket.kode_tiket);
});

test('publik baca-saja lain juga dibatasi (awal, peta, katalog, cek skema)', () => {
  const d = dunia();
  d.g.publikAwal();
  d.g.publikDataPeta();
  d.g.publikKatalog();
  d.g.publikCekSkema('DESA', 'Desa Contoh', 3);
  const kunci = d.catat.cachePut.map((c) => c.k);
  assert.equal(new Set(kunci).size, 4, kunci.join(','));
  assert.ok(d.catat.cachePut.every((c) => c.detik === 3600));
});

function tiketBerstatus(status, tambahan) {
  const { d, tiket } = denganTiket();
  Object.assign(d.db.PEMINJAMAN[0], { status, skema: 'Penempatan Dukungan Operasional' }, tambahan || {});
  return { d, tiket };
}

test('publikAjukanPerpanjangan: autentikasi dulu; PIN salah tidak pernah sampai ke Peminjaman', () => {
  const { d, tiket } = tiketBerstatus('Diserahkan');
  const e = lempar(() => d.g.publikAjukanPerpanjangan(tiket.kode_tiket, pinLain(tiket.pin), '2026-12-28', 'Api belum padam'));
  assert.equal(e.message, PESAN_TIKET);
  // Masukan lain yang cacat tidak mengubah urutan: tetap galat tiket, bukan galat validasi.
  const e2 = lempar(() => d.g.publikAjukanPerpanjangan(tiket.kode_tiket, pinLain(tiket.pin), 'bukan tanggal', ''));
  assert.equal(e2.message, PESAN_TIKET);
  assert.equal(d.catat.perpanjangan.length, 0);
});

test('publikAjukanPerpanjangan: memvalidasi tanggal baru, alasan, status, dan perpanjangan yang menunggu', () => {
  const { d, tiket } = tiketBerstatus('Diserahkan'); // 2026-12-20 s.d. 2026-12-24
  const minta = (tanggal, alasan) => polos(d.g.publikAjukanPerpanjangan(tiket.kode_tiket, tiket.pin, tanggal, alasan));
  for (const [tanggal, alasan] of [
    ['2026-12-24', 'Api belum padam'], // tidak lebih lama dari tanggal selesai sekarang
    ['2026-12-20', 'Api belum padam'],
    ['2026-12-32', 'Api belum padam'],
    ['28/12/2026', 'Api belum padam'],
    [null, 'Api belum padam'],
    ['2026-12-28', ''],
    ['2026-12-28', '   \u0000 '],
    ['2026-12-28', null],
    ['2027-03-01', 'Api belum padam'] // melewati batas penempatan 30 hari
  ]) {
    const h = minta(tanggal, alasan);
    assert.equal(h.ok, false, JSON.stringify([tanggal, alasan]));
    assert.ok(h.pesan.length > 10);
  }
  assert.equal(d.catat.perpanjangan.length, 0);

  const h = minta('2026-12-28', '  Api\tbelum padam\u0007 ' + 'x'.repeat(2000));
  assert.equal(h.ok, true, JSON.stringify(h));
  assert.equal(d.catat.perpanjangan.length, 1);
  const kirim = d.catat.perpanjangan[0];
  assert.equal(kirim.pinjamId, tiket.id);
  assert.equal(kirim.tanggalBaru, '2026-12-28');
  assert.equal(kirim.oleh, 'Portal');
  assert.ok(kirim.alasan.startsWith('Api belum padam x'));
  assert.equal(kirim.alasan.length, d.g.SIPAKAT.BATAS.TEKS_PANJANG);

  d.db.PERPANJANGAN.push({ id: 'PPJ-000001', pinjam_id: tiket.id, tanggal_selesai_baru: '2026-12-28', status: 'Diajukan' });
  assert.equal(minta('2026-12-29', 'Api belum padam').ok, false);
  assert.equal(d.catat.perpanjangan.length, 1);
});

test('publikAjukanPerpanjangan: hanya saat Disetujui, Diserahkan, atau Kembali Sebagian', () => {
  for (const [status, boleh] of [['Diajukan', false], ['Diverifikasi', false], ['Disetujui', true], ['Diserahkan', true],
    ['Kembali Sebagian', true], ['Selesai', false], ['Ditolak', false], ['Dibatalkan', false]]) {
    const { d, tiket } = tiketBerstatus(status);
    const h = polos(d.g.publikAjukanPerpanjangan(tiket.kode_tiket, tiket.pin, '2026-12-28', 'Api belum padam'));
    assert.equal(h.ok, boleh, status);
    assert.equal(d.catat.perpanjangan.length, boleh ? 1 : 0, status);
  }
});

test('publikAjukanPerpanjangan: galat dari Peminjaman tidak diteruskan mentah ke publik', () => {
  const { d, tiket } = denganTiket({ perpanjanganGagal: true });
  d.db.PEMINJAMAN[0].status = 'Diserahkan';
  const e = lempar(() => d.g.publikAjukanPerpanjangan(tiket.kode_tiket, tiket.pin, '2026-12-28', 'Api belum padam'));
  assert.equal(e.message, PESAN_UMUM);
  assert.ok(d.catat.galatKonsol.some((s) => s.indexOf('tersisa 3 unit') !== -1));
});

test('publikBatalkan: autentikasi dulu, hanya saat Diajukan/Diverifikasi, alasan wajib dan dibersihkan', () => {
  for (const [status, boleh] of [['Diajukan', true], ['Diverifikasi', true], ['Disetujui', false], ['Diserahkan', false],
    ['Kembali Sebagian', false], ['Selesai', false], ['Ditolak', false], ['Dibatalkan', false]]) {
    const { d, tiket } = tiketBerstatus(status);
    assert.equal(lempar(() => d.g.publikBatalkan(tiket.kode_tiket, pinLain(tiket.pin), 'Tidak jadi')).message, PESAN_TIKET);
    assert.equal(d.catat.batal.length, 0);
    assert.equal(polos(d.g.publikBatalkan(tiket.kode_tiket, tiket.pin, '')).ok, false, status);
    assert.equal(polos(d.g.publikBatalkan(tiket.kode_tiket, tiket.pin, { a: 1 })).ok, false, status);
    assert.equal(d.catat.batal.length, 0);
    const h = polos(d.g.publikBatalkan(tiket.kode_tiket, tiket.pin, '  Kegiatan\n\nditunda\u0000 '));
    assert.equal(h.ok, boleh, status);
    assert.ok(h.pesan.length > 5);
    if (boleh) assert.deepEqual(d.catat.batal, [{ pinjamId: tiket.id, alasan: 'Kegiatan ditunda' }]);
    else assert.equal(d.catat.batal.length, 0);
  }
});

// ---------------------------------------------------------------------------------------------
// publikKatalog
// ---------------------------------------------------------------------------------------------

function duniaKatalog() {
  const d = dunia();
  Object.assign(d.stok, {
    'AST-000001': { jumlah_layak: 137, boleh_dipinjam: 96 }, // Tersedia
    'AST-000002': { jumlah_layak: 53, boleh_dipinjam: 7 }, // Terbatas (<= 11)
    'AST-000005': { jumlah_layak: 9, boleh_dipinjam: 0 } // Tidak tersedia
  });
  d.db.PAKET.push(
    { id: 'PKT-000001', nama_paket: 'Paket pompa jinjing', kategori: 'Karhutla', deskripsi: 'Pompa dan selang', aktif: true },
    { id: 'PKT-000002', nama_paket: 'Paket besar', kategori: 'Karhutla', deskripsi: '', aktif: 'TRUE' },
    { id: 'PKT-000003', nama_paket: 'Paket gergaji', kategori: 'Karhutla', deskripsi: '', aktif: true },
    { id: 'PKT-000004', nama_paket: 'PAKET NONAKTIF', kategori: 'Karhutla', deskripsi: '', aktif: false },
    { id: 'PKT-000005', nama_paket: 'PAKET KOSONG', kategori: 'Karhutla', deskripsi: '', aktif: true },
    { id: 'PKT-000006', nama_paket: 'Paket dengan mobil', kategori: 'Kendaraan', deskripsi: '', aktif: true },
    { id: 'PKT-000007', nama_paket: 'Paket pompa saja', kategori: 'Karhutla', deskripsi: '', aktif: true }
  );
  d.db.PAKET_ITEM.push(
    { id: 'PKI-1', paket_id: 'PKT-000001', aset_id: 'AST-000001', jumlah: 1 },
    { id: 'PKI-2', paket_id: 'PKT-000001', aset_id: 'AST-000002', jumlah: 4 },
    { id: 'PKI-3', paket_id: 'PKT-000002', aset_id: 'AST-000001', jumlah: 2 },
    { id: 'PKI-4', paket_id: 'PKT-000002', aset_id: 'AST-000002', jumlah: 8 }, // butuh 8, boleh 7
    { id: 'PKI-5', paket_id: 'PKT-000003', aset_id: 'AST-000005', jumlah: 1 },
    { id: 'PKI-6', paket_id: 'PKT-000004', aset_id: 'AST-000001', jumlah: 1 },
    { id: 'PKI-7', paket_id: 'PKT-000006', aset_id: 'AST-000001', jumlah: 1 },
    { id: 'PKI-8', paket_id: 'PKT-000006', aset_id: 'AST-000003', jumlah: 1 }, // tidak dapat dipinjam
    { id: 'PKI-9', paket_id: 'PKT-000007', aset_id: 'AST-000001', jumlah: 3 }
  );
  return d;
}

test('publikKatalog: hanya aset dapat dipinjam berkondisi layak, dengan label ketersediaan', () => {
  const d = duniaKatalog();
  const h = polos(d.g.publikKatalog('2026-12-20', '2026-12-25'));
  assert.deepEqual(h.periode, { mulai: '2026-12-20', selesai: '2026-12-25' });
  assert.deepEqual(h.barang, [
    { aset_id: 'AST-000001', nama_barang: 'Pompa jinjing', kategori: 'Karhutla', jenis: 'Pompa', merk: 'M1', tipe: 'T1',
      satuan: 'unit', ketersediaan: 'Tersedia', foto_url: 'https://contoh.test/pompa.jpg' },
    { aset_id: 'AST-000002', nama_barang: 'Selang 1,5 inci', kategori: 'Karhutla', jenis: 'Selang', merk: '', tipe: '',
      satuan: 'rol', ketersediaan: 'Terbatas', foto_url: '' }, // foto_url bukan https dibuang
    { aset_id: 'AST-000005', nama_barang: 'Gergaji mesin', kategori: 'Karhutla', jenis: '', merk: '', tipe: '',
      satuan: 'unit', ketersediaan: 'Tidak tersedia', foto_url: '' }
  ]);
  assert.deepEqual(d.catat.stokArg, { mulai: '2026-12-20', selesai: '2026-12-25',
    opsi: { hariIni: HARI_INI, statusSiaga: 'Normal' } });
});

test('publikKatalog: ketersediaan paket = label terburuk di antara isinya menurut jumlah paket', () => {
  const d = duniaKatalog();
  const h = polos(d.g.publikKatalog('2026-12-20', '2026-12-25'));
  const ringkas = h.paket.map((p) => [p.paket_id, p.ketersediaan]);
  assert.deepEqual(ringkas, [
    ['PKT-000001', 'Terbatas'], // pompa Tersedia, selang Terbatas
    ['PKT-000002', 'Tidak tersedia'], // butuh 8 selang, tidak cukup
    ['PKT-000003', 'Tidak tersedia'],
    ['PKT-000006', 'Tidak tersedia'], // memuat barang yang tidak dapat dipinjam
    ['PKT-000007', 'Tersedia']
  ]);
  assert.deepEqual(h.paket[0], {
    paket_id: 'PKT-000001', nama_paket: 'Paket pompa jinjing', kategori: 'Karhutla', deskripsi: 'Pompa dan selang',
    isi: [{ aset_id: 'AST-000001', nama_barang: 'Pompa jinjing', satuan: 'unit', jumlah: 1 },
      { aset_id: 'AST-000002', nama_barang: 'Selang 1,5 inci', satuan: 'rol', jumlah: 4 }],
    ketersediaan: 'Terbatas'
  });
  // Barang yang tidak dapat dipinjam tidak ikut tampil di isi paket.
  assert.deepEqual(h.paket[3].isi.map((i) => i.aset_id), ['AST-000001']);
});

test('publikKatalog: tidak ada angka stok di keluaran', () => {
  const d = duniaKatalog();
  d.pengaturan.STATUS_SIAGA_KARHUTLA = 'Siaga Darurat';
  const h = polos(d.g.publikKatalog('2026-12-20', '2026-12-25'));
  assert.equal(d.catat.stokArg.opsi.statusSiaga, 'Siaga Darurat');
  const terlarang = ['jumlah', 'tersedia', 'boleh_dipinjam', 'cadangan_siaga', 'jumlah_layak', 'terpakai', 'cadangan',
    'keterangan', 'lokasi_id', 'kritis_karhutla', 'kondisi'];
  const periksa = (obj, jalur) => {
    if (Array.isArray(obj)) return obj.forEach((x, i) => periksa(x, jalur + '[' + i + ']'));
    if (!obj || typeof obj !== 'object') return undefined;
    for (const k of Object.keys(obj)) {
      // Satu-satunya "jumlah" yang sah: isi paket (komposisi paket dari PAKET_ITEM, bukan stok).
      const jumlahPaket = k === 'jumlah' && /^\.paket\[\d+\]\.isi\[\d+\]$/.test(jalur);
      if (!jumlahPaket) assert.equal(terlarang.indexOf(k), -1, jalur + '.' + k);
      periksa(obj[k], jalur + '.' + k);
    }
    return undefined;
  };
  periksa(h, '');
  for (const b of h.barang) {
    for (const k of Object.keys(b)) assert.notEqual(typeof b[k], 'number', 'barang.' + k);
  }
  // Angka stok tiruan (137, 53, 96, 41, 9 unit) tidak muncul sebagai nilai di mana pun.
  const angka = [];
  JSON.stringify(h, (k, v) => { if (typeof v === 'number') angka.push(v); return v; });
  assert.deepEqual(angka.sort((a, b) => a - b), [1, 1, 1, 2, 3, 4, 8]); // hanya jumlah per paket
  assert.equal(JSON.stringify(h).indexOf('KETERANGAN INTERNAL'), -1);
});

test('publikKatalog: tanggal kosong atau tidak sah kembali ke hari ini s.d. hari ini', () => {
  const d = duniaKatalog();
  const hariIni = { mulai: HARI_INI, selesai: HARI_INI };
  for (const [mulai, selesai] of [[undefined, undefined], ['', ''], ['2026-12-20', ''], ['', '2026-12-25'],
    ['2026-02-30', '2026-12-25'], ['2026-12-25', '2026-12-20'], ['2026-12-01', '2026-12-25'], [20261220, 20261225],
    [{}, []], ['2026-12-20; DROP', '2026-12-25'], ['9999-12-30', '9999-12-31']]) {
    assert.deepEqual(polos(d.g.publikKatalog(mulai, selesai)).periode, hariIni, JSON.stringify([mulai, selesai]));
  }
  assert.deepEqual(polos(d.g.publikKatalog(HARI_INI, '2027-01-05')).periode, { mulai: HARI_INI, selesai: '2027-01-05' });
});

// ---------------------------------------------------------------------------------------------
// doGet, include_, publikAwal, publikDataPeta, publikCekSkema
// ---------------------------------------------------------------------------------------------

test('doGet: tanpa format menyajikan templat public/Index dengan judul, viewport, dan XFrame DEFAULT', () => {
  const d = dunia();
  for (const e of [undefined, {}, { parameter: {} }, { parameter: { format: 'xml' } }]) {
    const h = d.g.doGet(e);
    assert.equal(h.templat, 'public/Index');
    assert.equal(h.judul, 'SIPAKAT BPBD Banjar - Pinjam Pakai Peralatan');
    assert.equal(h.meta.viewport, 'width=device-width, initial-scale=1');
    assert.equal(h.xframe, 'DEFAULT');
  }
});

test('doGet: format=json mengembalikan publikDataPeta sebagai JSON', () => {
  const d = dunia();
  const h = d.g.doGet({ parameter: { format: 'json' } });
  assert.equal(h.mime, 'JSON');
  assert.deepEqual(JSON.parse(h.teks), polos(d.g.publikDataPeta()));
});

test('include_: mengembalikan isi file HTML', () => {
  const d = dunia();
  assert.equal(d.g.include_('public/Gaya'), '<isi public/Gaya>');
});

test('publikDataPeta: hanya enam field titik, ringkasan, dan waktu pembaruan', () => {
  const d = dunia();
  assert.deepEqual(polos(d.g.publikDataPeta()), {
    titik: [{ nama_lokasi: 'Gudang A', jenis_lokasi: 'Gudang', kecamatan: 'Martapura', lat: -3.41, lng: 114.85, total_unit: 12 }],
    ringkasan: { jumlah_titik: 1, total_unit: 12 },
    diperbarui: '2026-12-19T10:00:00'
  });
});

test('publikAwal: bentuk kontrak, kontak dan status siaga dari PENGATURAN, token formulir yang sah', () => {
  const d = dunia();
  d.pengaturan.STATUS_SIAGA_KARHUTLA = 'Siaga Darurat';
  d.pengaturan.MAKS_HARI_PENEMPATAN = '21';
  const h = polos(d.g.publikAwal());
  assert.deepEqual(Object.keys(h).sort(), ['batas', 'jenis_kejadian', 'kategori_peminjam', 'kecamatan', 'kontak_publik',
    'nama', 'peta', 'portal_aktif', 'status_siaga', 'token_form', 'versi']);
  assert.equal(h.nama, 'SIPAKAT BPBD Banjar');
  assert.equal(h.versi, '2.0.0');
  assert.equal(h.portal_aktif, true);
  assert.equal(h.status_siaga, 'Siaga Darurat');
  assert.deepEqual(h.peta, { LAT: -3.4135, LNG: 114.849, ZOOM: 11 });
  assert.equal(h.kategori_peminjam.length, 6);
  assert.deepEqual(Object.keys(h.kategori_peminjam[0]), ['kunci', 'label']);
  assert.deepEqual(h.jenis_kejadian, polos(d.g.SIPAKAT.JENIS_KEJADIAN));
  assert.deepEqual(h.kecamatan, polos(d.g.SIPAKAT.KECAMATAN));
  assert.deepEqual(h.batas, {
    unggah_byte: 5 * 1024 * 1024, item: 30,
    hari_per_skema: { 'Pinjam Pakai': 1826, 'Penggunaan Sementara': 180, 'Penempatan Dukungan Operasional': 21 }
  });
  assert.equal(h.kontak_publik, 'Kontak resmi BPBD (contoh)');
  d.maju(10);
  assert.equal(d.g.formTokenSah_(h.token_form), true);

  d.pengaturan.PORTAL_AKTIF = 'FALSE';
  d.pengaturan.STATUS_SIAGA_KARHUTLA = 'Status Karangan';
  const h2 = polos(d.g.publikAwal());
  assert.equal(h2.portal_aktif, false);
  assert.equal(h2.status_siaga, 'Normal');
});

test('publikCekSkema: gabungan skemaTentukan + skemaSyarat + skemaInfo, masukan dibersihkan', () => {
  const d = dunia();
  const h = polos(d.g.publikCekSkema('OPD_BANJAR', '  Dinas\u0000 Contoh ', 200));
  assert.equal(h.skema, 'Penggunaan Sementara');
  assert.equal(h.dilayani, true);
  assert.equal(h.alasan, 'alasan OPD_BANJAR');
  assert.equal(h.perlu_verifikasi, false);
  assert.equal(h.batas_hari, 180);
  assert.deepEqual(h.peringatan, ['PERLU PERSETUJUAN BUPATI']);
  assert.equal(h.dokumen.length, 4);
  assert.equal(h.penandatangan.length, 2);
  assert.equal(h.judul, 'Penggunaan Sementara');
  assert.deepEqual(h.dasar, []);

  const usaha = polos(d.g.publikCekSkema('BADAN_USAHA', 'PT Contoh', 3));
  assert.equal(usaha.dilayani, false);
  assert.equal(usaha.alasan, 'ALASAN BADAN USAHA DARI SKEMA');
  assert.equal(polos(d.g.publikCekSkema('DESA', 'Desa Contoh', '7')).batas_hari, 30);
  // Masukan ngawur tidak melempar.
  for (const [k, i, l] of [[null, null, null], [{}, [], 'abc'], ['DESA', 'x'.repeat(100000), -5], ['DESA', '', 1e12]]) {
    assert.equal(typeof polos(d.g.publikCekSkema(k, i, l)).dilayani, 'boolean');
  }
});

// ---------------------------------------------------------------------------------------------
// Permukaan yang terbuka ke google.script.run
// ---------------------------------------------------------------------------------------------

test('permukaan publik: fungsi tanpa akhiran _ di dua file ini hanya doGet dan publik*', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { SRC } = require('./helpers/muatGs.js');
  const terbuka = [];
  for (const nama of ['Permohonan.gs', 'PublicApi.gs']) {
    const kode = fs.readFileSync(path.join(SRC, nama), 'utf8');
    const pola = /^function\s+([A-Za-z0-9_]+)\s*\(/gm;
    let m;
    while ((m = pola.exec(kode))) if (!/_$/.test(m[1])) terbuka.push(m[1]);
    assert.ok(!/Math\.random/.test(kode), nama + ' tidak boleh memakai Math.random');
    assert.ok(!/setSharing/.test(kode), nama + ' tidak boleh mengubah berbagi berkas');
    assert.ok(!/^\s*(const|let)\s/m.test(kode.split('\n').filter((b) => /^(const|let)\s/.test(b)).join('\n')),
      nama + ': deklarasi tingkat atas harus function/var');
  }
  assert.deepEqual(terbuka.sort(), ['doGet', 'publikAjukan', 'publikAjukanPerpanjangan', 'publikAwal', 'publikBatalkan',
    'publikCekSkema', 'publikDataPeta', 'publikKatalog', 'publikLacak']);
});
