'use strict';
// Tes src/Peminjaman.gs. Hanya Config.gs + Peminjaman.gs yang dimuat; Repo, Stok, Skema, Permohonan,
// Peta, dan Pengingat ditiru di memori.
const test = require('node:test');
const assert = require('node:assert/strict');
const { muatGs, tiruanUtilities } = require('./helpers/muatGs');

const SEKARANG = new Date('2026-12-19T03:00:00Z'); // 11.00 WITA, hari ini 2026-12-19
const PENEMPATAN = 'Penempatan Dukungan Operasional';
const SEMENTARA = 'Penggunaan Sementara';
const PINJAM_PAKAI = 'Pinjam Pakai';
const PESAN_ADMIN = 'Akses ditolak: harus masuk sebagai admin SIPAKAT.';

const polos = (v) => JSON.parse(JSON.stringify(v));

function asetAwal() {
  return [
    { id: 'AST-1', kode_barang: 'KRH-01', nama_barang: 'Pompa jinjing', kategori: 'Karhutla', satuan: 'unit', jumlah: 10,
      kondisi: 'Baik', lokasi_id: 'LOK-1', dapat_dipinjam: 'TRUE', kritis_karhutla: 'TRUE', cadangan_siaga: 2,
      keterangan: '', dibuat: 'LAMA', diubah: 'LAMA' },
    { id: 'AST-2', kode_barang: 'KRH-02', nama_barang: 'Selang 1,5 inci', kategori: 'Karhutla', satuan: 'rol', jumlah: 20,
      kondisi: 'Baik', lokasi_id: 'LOK-1', dapat_dipinjam: 'TRUE', kritis_karhutla: 'FALSE', cadangan_siaga: 0,
      keterangan: '', dibuat: 'LAMA', diubah: 'LAMA' }
  ];
}

function pinjamBaris(id, tambahan) {
  return Object.assign({
    id, kode_tiket: 'SPK-2612-' + id.slice(-5), pin_hash: 'HASHRAHASIA', sumber: 'Portal', status: 'Diajukan', skema: '',
    kategori_peminjam: 'DESA', instansi_peminjam: 'Pemerintah Desa Contoh', nama_pj: 'PJ Contoh', jabatan_pj: 'Pambakal',
    nip_pj: '', telepon: '0812-0000-0000', email: 'pj@contoh.test', keperluan: 'Pemadaman lahan gambut',
    jenis_kejadian: 'Karhutla', lokasi_penggunaan: 'RT 3', kecamatan: 'Gambut', lat: '', lng: '', lokasi_id: '',
    tampil_peta: 'FALSE', tanggal_mulai: '2026-12-20', tanggal_selesai: '2026-12-24', tanggal_serah: '',
    tanggal_kembali: '', petugas_serah: '', petugas_terima: '', abaikan_cadangan: 'FALSE', alasan_tolak: '',
    catatan: '', tindak_lanjut: '', catatan_tindak_lanjut: '', pengingat_terakhir: '2026-12-18|AKAN_JATUH_TEMPO',
    dibuat: '2026-12-18T09:00:00', diubah: '2026-12-18T09:00:00'
  }, tambahan || {});
}

function itemBaris(id, pinjamId, asetId, diminta, tambahan) {
  return Object.assign({
    id, pinjam_id: pinjamId, aset_id: asetId, nama_barang: asetId === 'AST-1' ? 'Pompa jinjing' : 'Selang 1,5 inci',
    satuan: 'unit', jumlah_diminta: diminta, jumlah_disetujui: '', jumlah_serah: '', kondisi_serah: '',
    jumlah_kembali: '', kondisi_kembali: '', jumlah_rusak: '', jumlah_hilang: '', catatan: ''
  }, tambahan || {});
}

function awalBaku() {
  return {
    ASET: asetAwal(),
    LOKASI: [{ id: 'LOK-1', nama_lokasi: 'Gudang Logistik' }],
    PEMINJAMAN: [pinjamBaris('PJM-1')],
    PINJAM_ITEM: [itemBaris('ITM-1', 'PJM-1', 'AST-1', 4), itemBaris('ITM-2', 'PJM-1', 'AST-2', 10)],
    PERPANJANGAN: [],
    DOKUMEN: []
  };
}

/** Konteks baru. `awal` = isi tabel (bawaan awalBaku), `opsi.siaga`, `opsi.notifGagal`, `opsi.tanpaPeta`. */
function siapkan(awal, opsi) {
  opsi = opsi || {};
  const db = { ASET: [], LOKASI: [], PAKET: [], PAKET_ITEM: [], PEMINJAMAN: [], PINJAM_ITEM: [], PERPANJANGAN: [], DOKUMEN: [] };
  const sumber = awal || awalBaku();
  Object.keys(sumber).forEach((k) => { db[k] = sumber[k].map((b) => Object.assign({}, b)); });
  const catat = {
    admin: 0, tolakAdmin: false, repo: 0, log: [], kunciLuar: 0, kedalaman: 0, tulisDiLuarKunci: 0,
    petaHapus: 0, notif: [], stok: [], validasi: [], urutan: [],
    pengaturan: { STATUS_SIAGA_KARHUTLA: opsi.siaga || 'Normal', MAKS_HARI_PENEMPATAN: '30' }
  };
  const nomor = {};
  let c;
  const baca = () => { catat.repo++; };
  const tulis = () => { catat.repo++; if (catat.kedalaman === 0) catat.tulisDiLuarKunci++; };
  const tahanan = (p, it) => {
    const n = (v) => Number(v) || 0;
    if (p.status === 'Disetujui') return n(it.jumlah_disetujui);
    if (p.status === 'Diserahkan' || p.status === 'Kembali Sebagian') {
      return Math.max(0, n(it.jumlah_serah) - n(it.jumlah_kembali) - n(it.jumlah_hilang));
    }
    return 0;
  };
  const tiruan = Object.assign(tiruanUtilities(SEKARANG), {
    repoGetAll_(kunci) { baca(); return db[kunci].map((b) => Object.assign({}, b)); },
    repoGetById_(kunci, id) {
      baca();
      const b = db[kunci].find((x) => x.id === id);
      return b ? Object.assign({}, b) : null;
    },
    repoInsert_(kunci, obj) {
      tulis();
      const baru = {};
      c.SIPAKAT.HEADERS[kunci].forEach((k) => { baru[k] = obj[k] === undefined ? '' : obj[k]; });
      nomor[kunci] = (nomor[kunci] || 100) + 1;
      if (!baru.id) baru.id = c.SIPAKAT.ID_PREFIX[kunci] + '-' + nomor[kunci];
      if ('dibuat' in baru && !baru.dibuat) baru.dibuat = '2026-12-19T11:00:00';
      if ('diubah' in baru) baru.diubah = '2026-12-19T11:00:00';
      db[kunci].push(baru);
      return Object.assign({}, baru);
    },
    repoUpdate_(kunci, id, patch) {
      tulis();
      const baris = db[kunci].find((b) => b.id === id);
      if (!baris) throw new Error('Data ' + kunci + ' tidak ditemukan.');
      c.SIPAKAT.HEADERS[kunci].forEach((k) => { if (k !== 'id' && patch[k] !== undefined) baris[k] = patch[k]; });
      if ('diubah' in baris) baris.diubah = '2026-12-19T11:00:00';
      return Object.assign({}, baris);
    },
    repoDelete_(kunci, id) {
      tulis();
      const i = db[kunci].findIndex((b) => b.id === id);
      if (i === -1) return false;
      db[kunci].splice(i, 1);
      return true;
    },
    repoWithLock_(fn) {
      if (catat.kedalaman === 0) catat.kunciLuar++;
      catat.kedalaman++;
      try { return fn(); } finally { catat.kedalaman--; }
    },
    logAksi_(aksi, entitas, id, ringkasan) {
      catat.log.push({ aksi, entitas, id, ringkasan, dalamKunci: catat.kedalaman > 0 });
      catat.urutan.push('log');
    },
    pengaturanGet_(kunci, bawaan) { return catat.pengaturan[kunci] || bawaan; },
    notifStatus_(pinjam) {
      catat.notif.push(Object.assign({}, pinjam));
      catat.urutan.push('notif');
      if (opsi.notifGagal) throw new Error('MailApp gagal');
    },
    tiketBuatKode_() { return 'SPK-2612-ADMIN'; },
    stokTahanan: tahanan,
    // Tiruan stok sederhana: tersedia = jumlah - tahanan peminjaman lain yang jendelanya beririsan.
    stokValidasiItem(items, asetList, pinjamList, itemList, mulai, selesai, o) {
      catat.stok.push({ items: polos(items), mulai, selesai, opsi: Object.assign({}, o) });
      const galat = [];
      items.forEach((it) => {
        if (!it.jumlah) return;
        const a = asetList.find((x) => x.id === it.aset_id);
        if (!a) { galat.push({ aset_id: it.aset_id, kode: 'ASET_TIDAK_ADA', pesan: 'Aset ' + it.aset_id + ' tidak ditemukan.' }); return; }
        let pakai = 0;
        itemList.forEach((x) => {
          const p = pinjamList.find((q) => q.id === x.pinjam_id);
          if (!p || p.id === o.kecualiPinjamId || x.aset_id !== a.id) return;
          if (p.tanggal_mulai <= selesai && mulai <= p.tanggal_selesai) pakai += tahanan(p, x);
        });
        const tersedia = Math.max(0, Number(a.jumlah) - pakai);
        const siaga = o.statusSiaga === 'Siaga Darurat' || o.statusSiaga === 'Tanggap Darurat';
        const cadangan = siaga && a.kritis_karhutla === 'TRUE' ? Number(a.cadangan_siaga) : 0;
        if (it.jumlah > tersedia) {
          galat.push({ aset_id: a.id, kode: 'STOK_KURANG', pesan: 'Stok ' + a.nama_barang + ' tidak cukup: tersedia ' + tersedia + '.' });
        } else if (it.jumlah > tersedia - cadangan && !o.abaikanCadangan) {
          galat.push({ aset_id: a.id, kode: 'DI_BAWAH_CADANGAN', pesan: a.nama_barang + ': ' + cadangan + ' unit wajib tinggal sebagai cadangan siaga.' });
        }
      });
      return { ok: galat.length === 0, galat };
    },
    skemaTentukan(kategori) {
      const peta = { PUSAT: PINJAM_PAKAI, PEMDA_LAIN: PINJAM_PAKAI, OPD_BANJAR: SEMENTARA, DESA: PENEMPATAN, MASYARAKAT: PENEMPATAN };
      const skema = peta[kategori] || '';
      return { skema, dilayani: !!skema, alasan: 'tiruan', perlu_verifikasi: false, catatan: '' };
    },
    skemaSyarat(skema, lamaHari, o) {
      const luar = { jenis_dok: '', label: 'Surat permohonan', wajib: true, tahap: 'sebelum_serah' };
      const dok = (jenis, label, tahap) => ({ jenis_dok: jenis, label, wajib: true, tahap });
      const kembali = dok('BA_PENGEMBALIAN', 'Berita Acara Pengembalian', 'saat_kembali');
      if (skema === PENEMPATAN) {
        const batas = Number(o && o.maksHariPenempatan) || 30;
        return { dokumen: [luar, dok('BA_PENEMPATAN', 'Berita Acara Penempatan', 'saat_serah'),
          dok('SURAT_PERNYATAAN', 'Surat Pernyataan Penerima Dukungan', 'saat_serah'), kembali],
        penandatangan: [], batas_hari: batas, peringatan: lamaHari > batas ? ['melebihi batas penempatan'] : [] };
      }
      if (skema === SEMENTARA) {
        return { dokumen: [luar, dok('KESEPAKATAN_PENGGUNAAN_SEMENTARA', 'Kesepakatan', 'sebelum_serah'),
          dok('BAST', 'Berita Acara Serah Terima', 'saat_serah'), kembali],
        penandatangan: [], batas_hari: 180, peringatan: lamaHari >= 180 ? ['memerlukan persetujuan Bupati'] : [] };
      }
      if (skema === PINJAM_PAKAI) {
        return { dokumen: [luar, dok('PERJANJIAN_PINJAM_PAKAI', 'Perjanjian Pinjam Pakai', 'sebelum_serah'),
          dok('BAST', 'Berita Acara Serah Terima', 'saat_serah'), kembali],
        penandatangan: [], batas_hari: 1826, peringatan: [] };
      }
      return { dokumen: [], penandatangan: [], batas_hari: 0, peringatan: ['Skema belum ditetapkan.'] };
    },
    // Tiruan permohonanValidasi_: cukup memeriksa field wajib, tanggal >= konteks.hariIni, dan aset.
    permohonanValidasi_(data, konteks) {
      catat.validasi.push({ data: polos(data), hariIni: konteks.hariIni, kategoriKunci: konteks.kategoriKunci });
      const galat = {};
      ['kategori_peminjam', 'instansi_peminjam', 'nama_pj'].forEach((f) => { if (!data[f]) galat[f] = 'Wajib diisi.'; });
      if (!(data.tanggal_mulai >= konteks.hariIni)) galat.tanggal_mulai = 'Tanggal mulai tidak boleh sebelum hari ini.';
      if (!(data.tanggal_selesai >= data.tanggal_mulai)) galat.tanggal_selesai = 'Tanggal selesai sebelum tanggal mulai.';
      if (data.setuju_ketentuan !== true) galat.setuju_ketentuan = 'Wajib.';
      const items = Array.isArray(data.items) ? data.items : [];
      if (!items.length) galat.items = 'Pilih barang.';
      const bersihItems = items.map((it) => {
        const a = konteks.asetList.find((x) => x.id === it.aset_id);
        if (!a) galat.items = 'Barang tidak tersedia.';
        return { aset_id: it.aset_id, nama_barang: a ? a.nama_barang : '', satuan: a ? a.satuan : '', jumlah: Number(it.jumlah) };
      });
      const bersih = {};
      ['kategori_peminjam', 'instansi_peminjam', 'nama_pj', 'jabatan_pj', 'telepon', 'email', 'keperluan', 'jenis_kejadian',
        'lokasi_penggunaan', 'kecamatan', 'tanggal_mulai', 'tanggal_selesai', 'lat', 'lng'].forEach((f) => {
        bersih[f] = data[f] === undefined ? '' : data[f];
      });
      bersih.items = bersihItems;
      return { ok: Object.keys(galat).length === 0, galat, bersih };
    }
  });
  if (!opsi.tanpaPeta) tiruan.petaHapusCache_ = () => { catat.petaHapus++; catat.urutan.push('peta'); };
  c = muatGs(['Config.gs', 'Peminjaman.gs'], tiruan);
  // Config.gs mendefinisikan requireAdmin_ asli; ganti setelah dimuat.
  c.requireAdmin_ = () => {
    catat.admin++;
    if (catat.tolakAdmin) throw new Error(PESAN_ADMIN);
    return 'admin@contoh.test';
  };
  return { c, db, catat };
}

function lempar(fn) {
  try { fn(); } catch (e) { return e; }
  assert.fail('seharusnya melempar galat');
}

const pinjam = (db, id) => db.PEMINJAMAN.find((p) => p.id === id);
const item = (db, id) => db.PINJAM_ITEM.find((i) => i.id === id);
const aset = (db, id) => db.ASET.find((a) => a.id === id);

/** Memajukan PJM-1 sampai status tertentu lewat fungsi asli. */
function majukan(d, sampai, ubah) {
  ubah = ubah || {};
  const { c, db } = d;
  c.pinjamVerifikasi('PJM-1', { skema: PENEMPATAN, catatan: '' });
  if (sampai === 'Diverifikasi') return;
  c.pinjamSetujui('PJM-1', { items: ubah.setujui || [{ id: 'ITM-1', jumlah_disetujui: 4 }, { id: 'ITM-2', jumlah_disetujui: 10 }] });
  if (sampai === 'Disetujui') return;
  db.DOKUMEN.push({ id: 'DOK-1', pinjam_id: 'PJM-1', jenis_dok: 'BA_PENEMPATAN', nomor: 'X/1', tanggal: '2026-12-19' });
  db.DOKUMEN.push({ id: 'DOK-2', pinjam_id: 'PJM-1', jenis_dok: 'SURAT_PERNYATAAN', nomor: '', tanggal: '2026-12-19' });
  c.pinjamSerahkan('PJM-1', {
    tanggal_serah: '2026-12-19', petugas_serah: 'Petugas Contoh', lokasi_id: 'LOK-1', tampil_peta: true,
    items: ubah.serah || [{ id: 'ITM-1', jumlah_serah: 4, kondisi_serah: 'Baik' }, { id: 'ITM-2', jumlah_serah: 10, kondisi_serah: 'Baik' }]
  });
}

// ------------------------------------------------------------------------- pinjamTransisiSah_

test('pinjamTransisiSah_: tabel lengkap persis SIPAKAT.TRANSISI', () => {
  const { c } = siapkan();
  const semua = Object.keys(c.SIPAKAT.STATUS).map((k) => c.SIPAKAT.STATUS[k]);
  semua.forEach((dari) => {
    semua.forEach((ke) => {
      assert.equal(c.pinjamTransisiSah_(dari, ke), c.SIPAKAT.TRANSISI[dari].indexOf(ke) !== -1, dari + ' -> ' + ke);
    });
  });
  const kasus = [
    ['Diajukan', 'Diverifikasi', true], ['Diajukan', 'Disetujui', false], ['Disetujui', 'Ditolak', false],
    ['Diserahkan', 'Dibatalkan', false], ['Kembali Sebagian', 'Kembali Sebagian', true], ['Selesai', 'Diajukan', false],
    ['', 'Diajukan', false], ['X', 'Diajukan', false], ['__proto__', 'Diajukan', false], ['constructor', 'length', false],
    ['Diajukan', undefined, false], [undefined, undefined, false], [null, 'Diverifikasi', false]
  ];
  kasus.forEach(([dari, ke, hasil]) => assert.equal(c.pinjamTransisiSah_(dari, ke), hasil, String(dari) + ' -> ' + String(ke)));
});

// ------------------------------------------------------------------------- pinjamHitungKembali_

function itemKembali() {
  return [
    { id: 'I1', aset_id: 'AST-1', jumlah_serah: 5, jumlah_kembali: 1, jumlah_hilang: '', jumlah_rusak: 0, kondisi_kembali: 'Baik', catatan: '' },
    { id: 'I2', aset_id: 'AST-2', jumlah_serah: 3, jumlah_kembali: '', jumlah_hilang: '', jumlah_rusak: '', kondisi_kembali: '', catatan: '' },
    { id: 'I3', aset_id: 'AST-2', jumlah_serah: 0, jumlah_kembali: '', jumlah_hilang: '', jumlah_rusak: '', kondisi_kembali: '', catatan: '' }
  ];
}

test('pinjamHitungKembali_: batch sah memperbarui angka kumulatif dan menilai lunas', () => {
  const { c } = siapkan();
  const kasus = [
    { nama: 'sebagian', masukan: [{ id: 'I1', jumlah_kembali: 2, kondisi_kembali: 'Baik' }], lunas: false,
      cek: { I1: [3, 0, 0], I2: [0, 0, 0] } },
    { nama: 'lunas dengan hilang', masukan: [{ id: 'I1', jumlah_kembali: '4', kondisi_kembali: 'Baik' },
      { id: 'I2', jumlah_kembali: 2, jumlah_hilang: 1, kondisi_kembali: 'Baik' }], lunas: true,
      cek: { I1: [5, 0, 0], I2: [2, 1, 0] } },
    { nama: 'rusak sebagian dari yang kembali', masukan: [{ id: 'I1', jumlah_kembali: 4, jumlah_rusak: 2, kondisi_kembali: 'Rusak Ringan' },
      { id: 'I2', jumlah_hilang: 3 }], lunas: true, cek: { I1: [5, 0, 2], I2: [0, 3, 0] } },
    { nama: 'hanya hilang tanpa kondisi', masukan: [{ id: 'I2', jumlah_hilang: 1, jumlah_kembali: '' }], lunas: false,
      cek: { I2: [0, 1, 0] } }
  ];
  kasus.forEach((k) => {
    const awal = itemKembali();
    const h = c.pinjamHitungKembali_(awal, k.masukan);
    assert.deepEqual(polos(h.galat), [], k.nama);
    assert.equal(h.lunas, k.lunas, k.nama);
    assert.equal(h.items.length, 3, k.nama);
    Object.keys(k.cek).forEach((id) => {
      const it = h.items.find((x) => x.id === id);
      assert.deepEqual([it.jumlah_kembali, it.jumlah_hilang, it.jumlah_rusak], k.cek[id], k.nama + ' ' + id);
    });
    assert.deepEqual(awal, itemKembali(), k.nama + ': masukan tidak diubah');
  });
  const h = c.pinjamHitungKembali_(itemKembali(), [{ id: 'I1', jumlah_kembali: 2, kondisi_kembali: 'Rusak Berat', jumlah_rusak: 2, catatan: 'Tuas patah' }]);
  assert.equal(h.items[0].kondisi_kembali, 'Rusak Berat');
  assert.match(h.items[0].catatan, /Tuas patah/);
});

test('pinjamHitungKembali_: setiap pelanggaran menghasilkan galat yang menyebut barangnya', () => {
  const { c } = siapkan();
  const kasus = [
    ['lebih dari diserahkan', [{ id: 'I1', jumlah_kembali: 5, kondisi_kembali: 'Baik' }]],
    ['kembali + hilang kumulatif lebih', [{ id: 'I1', jumlah_kembali: 3, jumlah_hilang: 2, kondisi_kembali: 'Baik' }]],
    ['rusak lebih dari kembali batch ini', [{ id: 'I1', jumlah_kembali: 1, jumlah_rusak: 2, kondisi_kembali: 'Rusak Berat' }]],
    ['negatif', [{ id: 'I1', jumlah_kembali: -1, kondisi_kembali: 'Baik' }]],
    ['pecahan', [{ id: 'I1', jumlah_kembali: 1.5, kondisi_kembali: 'Baik' }]],
    ['teks', [{ id: 'I1', jumlah_kembali: 'dua', kondisi_kembali: 'Baik' }]],
    ['hilang tidak sah', [{ id: 'I1', jumlah_kembali: 1, jumlah_hilang: 'x', kondisi_kembali: 'Baik' }]],
    ['tidak ada unit', [{ id: 'I1', jumlah_kembali: 0, kondisi_kembali: 'Baik' }]],
    ['masukan kosong', []],
    ['bukan larik', 'I1'],
    ['id asing', [{ id: 'ITM-LAIN', jumlah_kembali: 1, kondisi_kembali: 'Baik' }]],
    ['id ganda', [{ id: 'I1', jumlah_kembali: 1, kondisi_kembali: 'Baik' }, { id: 'I1', jumlah_kembali: 1, kondisi_kembali: 'Baik' }]],
    ['kondisi tidak dikenal', [{ id: 'I1', jumlah_kembali: 1, kondisi_kembali: 'Bagus' }]],
    ['kondisi kosong padahal ada yang kembali', [{ id: 'I1', jumlah_kembali: 1 }]],
    ['kondisi Hilang untuk unit yang kembali', [{ id: 'I1', jumlah_kembali: 1, kondisi_kembali: 'Hilang' }]],
    ['kondisi rusak tetapi jumlah rusak nol', [{ id: 'I1', jumlah_kembali: 1, kondisi_kembali: 'Rusak Berat' }]],
    ['barang yang tidak diserahkan', [{ id: 'I3', jumlah_kembali: 1, kondisi_kembali: 'Baik' }]],
    ['entri null', [null]]
  ];
  kasus.forEach(([nama, masukan]) => {
    const h = c.pinjamHitungKembali_(itemKembali(), masukan);
    assert.ok(Array.isArray(h.galat) && h.galat.length > 0, nama);
    h.galat.forEach((g) => assert.ok(typeof g === 'string' && g.length > 15, nama + ': ' + g));
  });
  const g = c.pinjamHitungKembali_(itemKembali(), [{ id: 'I1', jumlah_kembali: 5, kondisi_kembali: 'Baik' }]).galat.join(' ');
  assert.match(g, /I1|AST-1/);
  assert.match(g, /5/);
});

// ------------------------------------------------------------------------- alur bahagia

test('alur lengkap: Diajukan -> Diverifikasi -> Disetujui -> Diserahkan -> Selesai', () => {
  const d = siapkan();
  const { c, db, catat } = d;

  const v = c.pinjamVerifikasi('PJM-1', { skema: PENEMPATAN, catatan: '' });
  assert.equal(v.ok, true);
  assert.equal(pinjam(db, 'PJM-1').status, 'Diverifikasi');
  assert.equal(pinjam(db, 'PJM-1').skema, PENEMPATAN);

  const s = c.pinjamSetujui('PJM-1', { items: [{ id: 'ITM-1', jumlah_disetujui: 4 }, { id: 'ITM-2', jumlah_disetujui: '10' }] });
  assert.equal(s.ok, true);
  assert.equal(pinjam(db, 'PJM-1').status, 'Disetujui');
  assert.equal(item(db, 'ITM-1').jumlah_disetujui, 4);
  assert.equal(item(db, 'ITM-2').jumlah_disetujui, 10);
  assert.equal(String(pinjam(db, 'PJM-1').abaikan_cadangan).toUpperCase(), 'FALSE');
  const panggil = catat.stok[catat.stok.length - 1];
  assert.equal(panggil.mulai, '2026-12-20');
  assert.equal(panggil.selesai, '2026-12-24');
  assert.equal(panggil.opsi.kecualiPinjamId, 'PJM-1');
  assert.equal(panggil.opsi.hariIni, '2026-12-19');
  assert.equal(panggil.opsi.statusSiaga, 'Normal');

  db.DOKUMEN.push({ id: 'DOK-1', pinjam_id: 'PJM-1', jenis_dok: 'BA_PENEMPATAN' });
  db.DOKUMEN.push({ id: 'DOK-2', pinjam_id: 'PJM-1', jenis_dok: 'SURAT_PERNYATAAN' });
  const h = c.pinjamSerahkan('PJM-1', {
    tanggal_serah: '2026-12-19', petugas_serah: ' Petugas Contoh ', lokasi_id: 'LOK-1', tampil_peta: true,
    items: [{ id: 'ITM-1', jumlah_serah: 4, kondisi_serah: 'Baik' }, { id: 'ITM-2', jumlah_serah: 9, kondisi_serah: 'Rusak Ringan' }]
  });
  assert.equal(h.ok, true);
  const p = pinjam(db, 'PJM-1');
  assert.equal(p.status, 'Diserahkan');
  assert.equal(p.tanggal_serah, '2026-12-19');
  assert.equal(p.petugas_serah, 'Petugas Contoh');
  assert.equal(p.lokasi_id, 'LOK-1');
  assert.equal(String(p.tampil_peta).toUpperCase(), 'TRUE');
  assert.equal(item(db, 'ITM-2').jumlah_serah, 9);
  assert.equal(item(db, 'ITM-2').kondisi_serah, 'Rusak Ringan');

  const k = c.pinjamKembalikan('PJM-1', {
    tanggal_kembali: '2026-12-19', petugas_terima: 'Petugas Gudang',
    items: [{ id: 'ITM-1', jumlah_kembali: 4, kondisi_kembali: 'Baik' }, { id: 'ITM-2', jumlah_kembali: 9, kondisi_kembali: 'Baik' }]
  });
  assert.equal(k.ok, true);
  const akhir = pinjam(db, 'PJM-1');
  assert.equal(akhir.status, 'Selesai');
  assert.equal(akhir.tanggal_kembali, '2026-12-19');
  assert.equal(akhir.petugas_terima, 'Petugas Gudang');
  assert.equal(akhir.tindak_lanjut, '');
  assert.equal(aset(db, 'AST-1').jumlah, 10, 'tanpa rusak/hilang aset tidak berubah');
  assert.equal(db.ASET.length, 2);

  assert.equal(catat.kunciLuar, 4, 'satu kunci per perubahan status');
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.equal(catat.petaHapus, 4);
  assert.deepEqual(catat.notif.map((n) => n.status), ['Diverifikasi', 'Disetujui', 'Diserahkan', 'Selesai']);
  assert.ok(catat.log.filter((l) => l.entitas === 'PEMINJAMAN' && l.id === 'PJM-1').length >= 4);
  assert.ok(catat.log.every((l) => l.dalamKunci), 'LOG ditulis di dalam kunci');
  assert.equal(catat.admin, 4);
  // Hasil ke admin tidak membawa pin_hash.
  assert.equal(k.pinjam.pin_hash, undefined);
});

test('setiap perubahan status: LOG lalu peta lalu notif; tanpa petaHapusCache_ dan notif gagal tetap berhasil', () => {
  const d = siapkan(null, { tanpaPeta: true, notifGagal: true });
  const h = d.c.pinjamVerifikasi('PJM-1', { skema: PENEMPATAN });
  assert.equal(h.ok, true);
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Diverifikasi');
  assert.equal(d.catat.notif.length, 1);

  const d2 = siapkan();
  d2.c.pinjamTolak('PJM-1', 'Barang yang diminta bukan untuk keperluan kebencanaan.');
  assert.deepEqual(d2.catat.urutan, ['log', 'peta', 'notif']);
  assert.equal(pinjam(d2.db, 'PJM-1').status, 'Ditolak');
  assert.equal(pinjam(d2.db, 'PJM-1').alasan_tolak, 'Barang yang diminta bukan untuk keperluan kebencanaan.');
});

// ------------------------------------------------------------------------- transisi tidak sah

test('transisi tidak sah ditolak dengan pesan yang menyebut status dan langkah yang sah; tidak ada tulisan', () => {
  const d = siapkan();
  const { c, db, catat } = d;
  let e = lempar(() => c.pinjamSetujui('PJM-1', { items: [{ id: 'ITM-1', jumlah_disetujui: 1 }] }));
  assert.match(e.message, /Diajukan/);
  assert.match(e.message, /Diverifikasi/);
  e = lempar(() => c.pinjamKembalikan('PJM-1', { tanggal_kembali: '2026-12-19', petugas_terima: 'A', items: [] }));
  assert.match(e.message, /Diajukan/);
  assert.equal(pinjam(db, 'PJM-1').status, 'Diajukan');
  assert.equal(catat.tulisDiLuarKunci, 0);
  assert.equal(catat.notif.length, 0);

  db.PEMINJAMAN[0].status = 'Selesai';
  e = lempar(() => c.pinjamSerahkan('PJM-1', { tanggal_serah: '2026-12-19', petugas_serah: 'A', items: [] }));
  assert.match(e.message, /Selesai/);
  e = lempar(() => c.pinjamBatalkan('PJM-1', 'Tidak jadi'));
  assert.match(e.message, /Selesai/);

  db.PEMINJAMAN[0].status = 'Disetujui';
  e = lempar(() => c.pinjamTolak('PJM-1', 'Ditolak saja'));
  assert.match(e.message, /Disetujui/);
  assert.match(e.message, /Dibatalkan/, 'menyebut langkah yang sah');

  e = lempar(() => c.pinjamVerifikasi('PJM-404', { skema: PENEMPATAN }));
  assert.match(e.message, /PJM-404/);
  assert.equal(catat.petaHapus, 0);
});

test('pinjamTolak dan pinjamBatalkan mewajibkan alasan', () => {
  const d = siapkan();
  assert.match(lempar(() => d.c.pinjamTolak('PJM-1', '  ')).message, /alasan/i);
  assert.match(lempar(() => d.c.pinjamBatalkan('PJM-1', null)).message, /alasan/i);
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Diajukan');
  const h = d.c.pinjamBatalkan('PJM-1', 'Pemohon menelepon dan membatalkan kegiatan.');
  assert.equal(h.ok, true);
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Dibatalkan');
  assert.match(pinjam(d.db, 'PJM-1').alasan_tolak, /membatalkan kegiatan/);
});

// ------------------------------------------------------------------------- verifikasi

test('pinjamVerifikasi: skema wajib salah satu nilai SKEMA; menimpa saran wajib catatan dan dicatat di LOG', () => {
  const d = siapkan();
  const { c, db, catat } = d;
  for (const skema of ['', 'Sewa', 'PENEMPATAN', null, undefined, { a: 1 }]) {
    const e = lempar(() => c.pinjamVerifikasi('PJM-1', { skema, catatan: 'x' }));
    assert.match(e.message, /skema/i, String(skema));
  }
  assert.match(lempar(() => c.pinjamVerifikasi('PJM-1', null)).message, /skema/i);
  const e = lempar(() => c.pinjamVerifikasi('PJM-1', { skema: PINJAM_PAKAI, catatan: '  ' }));
  assert.match(e.message, /catatan/i);
  assert.match(e.message, new RegExp(PENEMPATAN));
  assert.equal(pinjam(db, 'PJM-1').status, 'Diajukan');

  const h = c.pinjamVerifikasi('PJM-1', { skema: PINJAM_PAKAI, catatan: 'Pemohon ternyata UPT kementerian.' });
  assert.equal(h.ok, true);
  const p = pinjam(db, 'PJM-1');
  assert.equal(p.status, 'Diverifikasi');
  assert.equal(p.skema, PINJAM_PAKAI);
  assert.match(p.catatan, /UPT kementerian/);
  const timpa = catat.log.find((l) => /UPT kementerian/.test(l.ringkasan));
  assert.ok(timpa, 'penimpaan tercatat di LOG');
  assert.match(timpa.ringkasan, new RegExp(PENEMPATAN));
});

// ------------------------------------------------------------------------- setujui

test('pinjamSetujui: tanpa skema ditolak', () => {
  const awal = awalBaku();
  awal.PEMINJAMAN[0].status = 'Diverifikasi';
  awal.PEMINJAMAN[0].skema = '';
  const d = siapkan(awal);
  const e = lempar(() => d.c.pinjamSetujui('PJM-1', { items: [{ id: 'ITM-1', jumlah_disetujui: 1 }] }));
  assert.match(e.message, /skema/i);
  assert.match(e.message, /verifikasi/i);
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Diverifikasi');
  assert.equal(d.catat.stok.length, 0);
});

test('pinjamSetujui: jumlah_disetujui bulat 0..9999, minimal satu > 0, item harus milik peminjaman', () => {
  const d = siapkan();
  majukan(d, 'Diverifikasi');
  const salah = [
    [{ id: 'ITM-1', jumlah_disetujui: 0 }, { id: 'ITM-2', jumlah_disetujui: 0 }],
    [{ id: 'ITM-1', jumlah_disetujui: 10000 }],
    [{ id: 'ITM-1', jumlah_disetujui: -1 }],
    [{ id: 'ITM-1', jumlah_disetujui: 1.5 }],
    [{ id: 'ITM-1', jumlah_disetujui: 'abc' }],
    [{ id: 'ITM-LAIN', jumlah_disetujui: 1 }],
    [],
    'ITM-1'
  ];
  salah.forEach((items) => {
    const e = lempar(() => d.c.pinjamSetujui('PJM-1', { items }));
    assert.ok(e.message.length > 20, JSON.stringify(items));
  });
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Diverifikasi');
  assert.equal(item(d.db, 'ITM-1').jumlah_disetujui, '');
  // Nol untuk sebagian item boleh; item yang tidak disebut dianggap 0.
  const h = d.c.pinjamSetujui('PJM-1', { items: [{ id: 'ITM-1', jumlah_disetujui: 9999 - 9989 }] });
  assert.equal(h.ok, true);
  assert.equal(item(d.db, 'ITM-1').jumlah_disetujui, 10);
  assert.equal(item(d.db, 'ITM-2').jumlah_disetujui, 0);
});

test('pinjamSetujui: stok kurang selalu menolak, juga dengan abaikan_cadangan', () => {
  const awal = awalBaku();
  awal.PEMINJAMAN.push(pinjamBaris('PJM-9', { status: 'Disetujui', skema: PENEMPATAN, tanggal_mulai: '2026-12-22', tanggal_selesai: '2026-12-30' }));
  awal.PINJAM_ITEM.push(itemBaris('ITM-9', 'PJM-9', 'AST-1', 8, { jumlah_disetujui: 8 }));
  const d = siapkan(awal);
  majukan(d, 'Diverifikasi');
  let e = lempar(() => d.c.pinjamSetujui('PJM-1', { items: [{ id: 'ITM-1', jumlah_disetujui: 4 }] }));
  assert.match(e.message, /tidak cukup/);
  e = lempar(() => d.c.pinjamSetujui('PJM-1', { items: [{ id: 'ITM-1', jumlah_disetujui: 4 }], abaikan_cadangan: true, alasan: 'Darurat' }));
  assert.match(e.message, /tidak cukup/);
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Diverifikasi');
  assert.equal(item(d.db, 'ITM-1').jumlah_disetujui, '');
  // Stok sisa 2: menyetujui 2 lolos.
  assert.equal(d.c.pinjamSetujui('PJM-1', { items: [{ id: 'ITM-1', jumlah_disetujui: 2 }] }).ok, true);
});

test('pinjamSetujui: pelanggaran cadangan siaga menolak, kecuali abaikan_cadangan + alasan (dicatat)', () => {
  const d = siapkan(null, { siaga: 'Siaga Darurat' });
  majukan(d, 'Diverifikasi');
  const items = [{ id: 'ITM-1', jumlah_disetujui: 9 }];
  let e = lempar(() => d.c.pinjamSetujui('PJM-1', { items }));
  assert.match(e.message, /cadangan/);
  assert.match(e.message, /alasan/);
  e = lempar(() => d.c.pinjamSetujui('PJM-1', { items, abaikan_cadangan: true, alasan: '   ' }));
  assert.match(e.message, /alasan/);
  e = lempar(() => d.c.pinjamSetujui('PJM-1', { items, abaikan_cadangan: false, alasan: 'Kebakaran meluas' }));
  assert.match(e.message, /cadangan/);
  e = lempar(() => d.c.pinjamSetujui('PJM-1', { items, abaikan_cadangan: 'ya', alasan: 'Kebakaran meluas' }));
  assert.match(e.message, /cadangan/);
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Diverifikasi');

  const h = d.c.pinjamSetujui('PJM-1', { items, abaikan_cadangan: true, alasan: 'Kebakaran meluas ke permukiman' });
  assert.equal(h.ok, true);
  const p = pinjam(d.db, 'PJM-1');
  assert.equal(p.status, 'Disetujui');
  assert.equal(String(p.abaikan_cadangan).toUpperCase(), 'TRUE');
  assert.match(p.catatan, /Kebakaran meluas ke permukiman/);
  assert.ok(d.catat.log.some((l) => /Kebakaran meluas ke permukiman/.test(l.ringkasan) && /cadangan/i.test(l.ringkasan)));
  const panggil = d.catat.stok[d.catat.stok.length - 1];
  assert.equal(panggil.opsi.statusSiaga, 'Siaga Darurat');
  assert.equal(panggil.opsi.kecualiPinjamId, 'PJM-1');
});

test('pinjamSetujui: lama melebihi batas skema menolak, kecuali Penggunaan Sementara (peringatan)', () => {
  const awal = awalBaku();
  Object.assign(awal.PEMINJAMAN[0], { status: 'Diverifikasi', skema: PENEMPATAN, tanggal_selesai: '2027-01-28' }); // 40 hari
  const d = siapkan(awal);
  const e = lempar(() => d.c.pinjamSetujui('PJM-1', { items: [{ id: 'ITM-1', jumlah_disetujui: 1 }] }));
  assert.match(e.message, /40 hari/);
  assert.match(e.message, /30 hari/);

  const awal2 = awalBaku();
  Object.assign(awal2.PEMINJAMAN[0], { status: 'Diverifikasi', skema: SEMENTARA, kategori_peminjam: 'OPD_BANJAR',
    tanggal_selesai: '2027-07-07' }); // 200 hari
  const d2 = siapkan(awal2);
  const h = d2.c.pinjamSetujui('PJM-1', { items: [{ id: 'ITM-1', jumlah_disetujui: 1 }] });
  assert.equal(h.ok, true);
  assert.ok(h.peringatan.length >= 1);
  assert.ok(h.peringatan.join(' ').length > 10);
});

// ------------------------------------------------------------------------- serah

test('pinjamSerahkan: tanpa dokumen skema ditolak dengan nama dokumen yang kurang', () => {
  const d = siapkan();
  majukan(d, 'Disetujui');
  const data = { tanggal_serah: '2026-12-19', petugas_serah: 'Petugas', items: [{ id: 'ITM-1', jumlah_serah: 1, kondisi_serah: 'Baik' }] };
  let e = lempar(() => d.c.pinjamSerahkan('PJM-1', data));
  assert.match(e.message, /Berita Acara Penempatan/);
  assert.match(e.message, /Surat Pernyataan/);
  assert.doesNotMatch(e.message, /Surat permohonan/, 'dokumen di luar sistem tidak ditagih');
  assert.doesNotMatch(e.message, /Pengembalian/, 'dokumen saat_kembali tidak ditagih');
  // Dokumen milik peminjaman lain tidak dihitung.
  d.db.DOKUMEN.push({ id: 'DOK-8', pinjam_id: 'PJM-8', jenis_dok: 'SURAT_PERNYATAAN' });
  d.db.DOKUMEN.push({ id: 'DOK-1', pinjam_id: 'PJM-1', jenis_dok: 'BA_PENEMPATAN' });
  e = lempar(() => d.c.pinjamSerahkan('PJM-1', data));
  assert.match(e.message, /Surat Pernyataan/);
  assert.doesNotMatch(e.message, /Berita Acara Penempatan/);
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Disetujui');
  d.db.DOKUMEN.push({ id: 'DOK-2', pinjam_id: 'PJM-1', jenis_dok: 'SURAT_PERNYATAAN' });
  assert.equal(d.c.pinjamSerahkan('PJM-1', data).ok, true);
});

test('pinjamSerahkan: tanggal, petugas, jumlah, kondisi, dan lokasi divalidasi', () => {
  const d = siapkan();
  majukan(d, 'Disetujui');
  d.db.DOKUMEN.push({ id: 'DOK-1', pinjam_id: 'PJM-1', jenis_dok: 'BA_PENEMPATAN' });
  d.db.DOKUMEN.push({ id: 'DOK-2', pinjam_id: 'PJM-1', jenis_dok: 'SURAT_PERNYATAAN' });
  const dasar = { tanggal_serah: '2026-12-19', petugas_serah: 'Petugas', items: [{ id: 'ITM-1', jumlah_serah: 4, kondisi_serah: 'Baik' }] };
  const kasus = [
    ['besok', { tanggal_serah: '2026-12-20' }, /tanggal/i],
    ['sebelum dibuat', { tanggal_serah: '2026-12-17' }, /tanggal/i],
    ['bukan tanggal', { tanggal_serah: '19/12/2026' }, /tanggal/i],
    ['tanpa petugas', { petugas_serah: ' ' }, /petugas/i],
    ['lebih dari disetujui', { items: [{ id: 'ITM-1', jumlah_serah: 5, kondisi_serah: 'Baik' }] }, /4/],
    ['semua nol', { items: [{ id: 'ITM-1', jumlah_serah: 0, kondisi_serah: 'Baik' }] }, /minimal|satu/i],
    ['pecahan', { items: [{ id: 'ITM-1', jumlah_serah: 1.5, kondisi_serah: 'Baik' }] }, /bulat/i],
    ['kondisi tidak layak', { items: [{ id: 'ITM-1', jumlah_serah: 1, kondisi_serah: 'Rusak Berat' }] }, /kondisi/i],
    ['kondisi kosong', { items: [{ id: 'ITM-1', jumlah_serah: 1 }] }, /kondisi/i],
    ['item asing', { items: [{ id: 'ITM-X', jumlah_serah: 1, kondisi_serah: 'Baik' }] }, /ITM-X/],
    ['lokasi tidak ada', { lokasi_id: 'LOK-404' }, /LOK-404/]
  ];
  kasus.forEach(([nama, ubah, pola]) => {
    const e = lempar(() => d.c.pinjamSerahkan('PJM-1', Object.assign({}, dasar, ubah)));
    assert.match(e.message, pola, nama);
  });
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Disetujui');
  assert.equal(item(d.db, 'ITM-1').jumlah_serah, '');
  // Tanggal sama dengan tanggal dibuat sah; lokasi kosong sah.
  assert.equal(d.c.pinjamSerahkan('PJM-1', Object.assign({}, dasar, { tanggal_serah: '2026-12-18', lokasi_id: '' })).ok, true);
  assert.equal(pinjam(d.db, 'PJM-1').lokasi_id, '');
  assert.equal(String(pinjam(d.db, 'PJM-1').tampil_peta).toUpperCase(), 'FALSE');
});

// ------------------------------------------------------------------------- kembali

test('pinjamKembalikan: kelebihan pengembalian ditolak dan tidak ada yang tertulis', () => {
  const d = siapkan();
  majukan(d, 'Diserahkan');
  const sebelum = polos(d.db);
  const e = lempar(() => d.c.pinjamKembalikan('PJM-1', {
    tanggal_kembali: '2026-12-19', petugas_terima: 'Gudang',
    items: [{ id: 'ITM-1', jumlah_kembali: 3, jumlah_hilang: 2, kondisi_kembali: 'Baik' }]
  }));
  assert.match(e.message, /Pompa jinjing|ITM-1/);
  assert.deepEqual(polos(d.db), sebelum);
});

test('pinjamKembalikan: tanggal dan petugas divalidasi', () => {
  const awal = awalBaku();
  const d = siapkan(awal);
  majukan(d, 'Diserahkan');
  const items = [{ id: 'ITM-1', jumlah_kembali: 1, kondisi_kembali: 'Baik' }];
  assert.match(lempar(() => d.c.pinjamKembalikan('PJM-1', { tanggal_kembali: '2026-12-20', petugas_terima: 'G', items })).message, /tanggal/i);
  d.db.PEMINJAMAN[0].tanggal_serah = '2026-12-19';
  assert.match(lempar(() => d.c.pinjamKembalikan('PJM-1', { tanggal_kembali: '2026-12-18', petugas_terima: 'G', items })).message, /serah/i);
  assert.match(lempar(() => d.c.pinjamKembalikan('PJM-1', { tanggal_kembali: '', petugas_terima: 'G', items })).message, /tanggal/i);
  assert.match(lempar(() => d.c.pinjamKembalikan('PJM-1', { tanggal_kembali: '2026-12-19', petugas_terima: '', items })).message, /petugas/i);
  assert.equal(pinjam(d.db, 'PJM-1').status, 'Diserahkan');
});

test('pinjamKembalikan: rusak + hilang menyesuaikan ASET dan total unit terjaga', () => {
  const d = siapkan();
  majukan(d, 'Diserahkan', { serah: [{ id: 'ITM-1', jumlah_serah: 4, kondisi_serah: 'Baik' }, { id: 'ITM-2', jumlah_serah: 10, kondisi_serah: 'Baik' }] });
  const totalAwal = d.db.ASET.reduce((s, a) => s + Number(a.jumlah), 0); // 30
  const h = d.c.pinjamKembalikan('PJM-1', {
    tanggal_kembali: '2026-12-19', petugas_terima: 'Gudang',
    items: [
      { id: 'ITM-1', jumlah_kembali: 3, jumlah_rusak: 2, jumlah_hilang: 1, kondisi_kembali: 'Rusak Ringan', catatan: 'Selang hisap sobek' },
      { id: 'ITM-2', jumlah_kembali: 10, jumlah_rusak: 1, kondisi_kembali: 'Baik' }
    ]
  });
  assert.equal(h.ok, true);
  const p = pinjam(d.db, 'PJM-1');
  assert.equal(p.status, 'Selesai');
  assert.equal(p.tindak_lanjut, 'Perlu');

  // AST-1: 10 -> 10 - 2 rusak - 1 hilang = 7; baris baru 2 Rusak Ringan.
  assert.equal(Number(aset(d.db, 'AST-1').jumlah), 7);
  assert.equal(Number(aset(d.db, 'AST-2').jumlah), 19);
  const baru = d.db.ASET.filter((a) => a.id !== 'AST-1' && a.id !== 'AST-2');
  assert.equal(baru.length, 2, 'satu baris rusak per aset sumber; hilang tidak dibuatkan baris');
  const r1 = baru.find((a) => a.kode_barang === 'KRH-01');
  assert.equal(Number(r1.jumlah), 2);
  assert.equal(r1.kondisi, 'Rusak Ringan');
  assert.equal(String(r1.dapat_dipinjam).toUpperCase(), 'FALSE');
  assert.equal(r1.nama_barang, 'Pompa jinjing');
  assert.equal(r1.lokasi_id, 'LOK-1');
  assert.match(r1.keterangan, /PJM-1/);
  assert.notEqual(r1.dibuat, 'LAMA');
  const r2 = baru.find((a) => a.kode_barang === 'KRH-02');
  assert.equal(Number(r2.jumlah), 1);
  assert.equal(r2.kondisi, 'Rusak Berat', 'kondisi Baik tetapi ada rusak -> Rusak Berat');

  const totalAkhir = d.db.ASET.reduce((s, a) => s + Number(a.jumlah), 0);
  assert.equal(totalAkhir, totalAwal - 1, 'hanya unit hilang yang keluar dari total');
  const pompa = d.db.ASET.filter((a) => a.kode_barang === 'KRH-01').reduce((s, a) => s + Number(a.jumlah), 0);
  assert.equal(pompa, 9);

  assert.equal(item(d.db, 'ITM-1').jumlah_rusak, 2);
  assert.equal(item(d.db, 'ITM-1').jumlah_hilang, 1);
  assert.match(item(d.db, 'ITM-1').catatan, /Selang hisap sobek/);
  assert.ok(d.catat.log.some((l) => l.entitas === 'ASET'), 'penyesuaian aset tercatat di LOG');
  assert.equal(d.catat.kunciLuar, 4);
  assert.equal(d.catat.tulisDiLuarKunci, 0);
});

test('pinjamKembalikan: aset sumber tidak cukup untuk penyesuaian -> ditolak sebelum menulis', () => {
  const d = siapkan();
  majukan(d, 'Diserahkan');
  d.db.ASET[0].jumlah = 1; // dikoreksi manual setelah serah
  const sebelum = polos(d.db);
  const e = lempar(() => d.c.pinjamKembalikan('PJM-1', {
    tanggal_kembali: '2026-12-19', petugas_terima: 'Gudang',
    items: [{ id: 'ITM-1', jumlah_kembali: 2, jumlah_rusak: 2, kondisi_kembali: 'Rusak Berat' }]
  }));
  assert.match(e.message, /AST-1|Pompa jinjing/);
  assert.deepEqual(polos(d.db), sebelum);
});

test('pinjamKembalikan: sebagian lalu penuh', () => {
  const d = siapkan();
  majukan(d, 'Diserahkan');
  const h1 = d.c.pinjamKembalikan('PJM-1', {
    tanggal_kembali: '2026-12-19', petugas_terima: 'Gudang',
    items: [{ id: 'ITM-1', jumlah_kembali: 2, kondisi_kembali: 'Baik' }]
  });
  assert.equal(h1.ok, true);
  let p = pinjam(d.db, 'PJM-1');
  assert.equal(p.status, 'Kembali Sebagian');
  assert.equal(p.tanggal_kembali, '');
  assert.equal(p.tindak_lanjut, '');
  assert.equal(item(d.db, 'ITM-1').jumlah_kembali, 2);

  // Batch kedua: sisa 2 pompa dan 10 selang.
  const e = lempar(() => d.c.pinjamKembalikan('PJM-1', {
    tanggal_kembali: '2026-12-19', petugas_terima: 'Gudang', items: [{ id: 'ITM-1', jumlah_kembali: 3, kondisi_kembali: 'Baik' }]
  }));
  assert.match(e.message, /Pompa jinjing|ITM-1/);
  const h2 = d.c.pinjamKembalikan('PJM-1', {
    tanggal_kembali: '2026-12-19', petugas_terima: 'Gudang 2',
    items: [{ id: 'ITM-1', jumlah_kembali: 2, kondisi_kembali: 'Baik' }, { id: 'ITM-2', jumlah_kembali: 10, kondisi_kembali: 'Baik' }]
  });
  assert.equal(h2.ok, true);
  p = pinjam(d.db, 'PJM-1');
  assert.equal(p.status, 'Selesai');
  assert.equal(p.tanggal_kembali, '2026-12-19');
  assert.equal(p.petugas_terima, 'Gudang 2');
  assert.equal(item(d.db, 'ITM-1').jumlah_kembali, 4);
  assert.deepEqual(d.catat.notif.map((n) => n.status).slice(-2), ['Kembali Sebagian', 'Selesai']);
});

test('tindakLanjutSelesai: hanya bila Perlu, catatan wajib', () => {
  const awal = awalBaku();
  Object.assign(awal.PEMINJAMAN[0], { status: 'Selesai', tindak_lanjut: 'Perlu' });
  const d = siapkan(awal);
  assert.match(lempar(() => d.c.tindakLanjutSelesai('PJM-1', ' ')).message, /catatan/i);
  const h = d.c.tindakLanjutSelesai('PJM-1', 'Pompa diperbaiki di bengkel; BA kerusakan dibuat.');
  assert.equal(h.ok, true);
  assert.equal(pinjam(d.db, 'PJM-1').tindak_lanjut, 'Selesai');
  assert.match(pinjam(d.db, 'PJM-1').catatan_tindak_lanjut, /bengkel/);
  assert.match(lempar(() => d.c.tindakLanjutSelesai('PJM-1', 'lagi')).message, /tindak lanjut/i);
});

// ------------------------------------------------------------------------- perpanjangan

test('perpanjanganAjukan_: status, tanggal setelah tanggal_selesai, satu yang menunggu, tanpa requireAdmin_', () => {
  const d = siapkan();
  let e = lempar(() => d.c.perpanjanganAjukan_('PJM-1', '2026-12-28', 'Api belum padam', 'Portal'));
  assert.match(e.message, /Diajukan/);
  majukan(d, 'Diserahkan');
  const adminSebelum = d.catat.admin;
  e = lempar(() => d.c.perpanjanganAjukan_('PJM-1', '2026-12-24', 'Api belum padam', 'Portal'));
  assert.match(e.message, /2026-12-24|tanggal selesai/i);
  e = lempar(() => d.c.perpanjanganAjukan_('PJM-1', 'besok', 'Api belum padam', 'Portal'));
  assert.match(e.message, /tanggal/i);
  e = lempar(() => d.c.perpanjanganAjukan_('PJM-1', '2026-12-28', '  ', 'Portal'));
  assert.match(e.message, /alasan/i);
  e = lempar(() => d.c.perpanjanganAjukan_('PJM-1', '2026-12-28', 'Api', 'Tamu'));
  assert.match(e.message, /Portal|Admin/);

  const h = d.c.perpanjanganAjukan_('PJM-1', '2026-12-28', 'Api belum padam', 'Portal');
  assert.equal(d.db.PERPANJANGAN.length, 1);
  const r = d.db.PERPANJANGAN[0];
  assert.equal(h.id, r.id);
  assert.deepEqual([r.pinjam_id, r.tanggal_selesai_lama, r.tanggal_selesai_baru, r.status, r.diajukan_oleh],
    ['PJM-1', '2026-12-24', '2026-12-28', 'Diajukan', 'Portal']);
  e = lempar(() => d.c.perpanjanganAjukan_('PJM-1', '2026-12-29', 'Lagi', 'Admin'));
  assert.match(e.message, /menunggu/);
  assert.equal(d.db.PERPANJANGAN.length, 1);
  assert.equal(d.catat.admin, adminSebelum, 'tidak memanggil requireAdmin_');
});

test('perpanjanganPutus: bentrok stok di jendela tambahan ditolak; setuju mengganti tanggal_selesai', () => {
  const awal = awalBaku();
  // Peminjaman lain mulai 2026-12-26 memakai 8 dari 10 pompa.
  awal.PEMINJAMAN.push(pinjamBaris('PJM-9', { status: 'Disetujui', skema: PENEMPATAN, tanggal_mulai: '2026-12-26', tanggal_selesai: '2026-12-31' }));
  awal.PINJAM_ITEM.push(itemBaris('ITM-9', 'PJM-9', 'AST-1', 8, { jumlah_disetujui: 8 }));
  const d = siapkan(awal);
  majukan(d, 'Diserahkan');
  d.c.perpanjanganAjukan_('PJM-1', '2026-12-28', 'Api belum padam', 'Portal');
  const ppj = d.db.PERPANJANGAN[0].id;
  const e = lempar(() => d.c.perpanjanganPutus(ppj, true, ''));
  assert.match(e.message, /tidak cukup/);
  assert.equal(pinjam(d.db, 'PJM-1').tanggal_selesai, '2026-12-24');
  assert.equal(d.db.PERPANJANGAN[0].status, 'Diajukan');
  const cek = d.catat.stok[d.catat.stok.length - 1];
  assert.equal(cek.opsi.kecualiPinjamId, 'PJM-1');
  assert.equal(cek.mulai, '2026-12-25', 'jendela tambahan mulai sehari setelah tanggal_selesai lama');
  assert.equal(cek.selesai, '2026-12-28');
  assert.deepEqual(cek.items.map((i) => [i.aset_id, i.jumlah]), [['AST-1', 4], ['AST-2', 10]]);

  // Ditolak wajib catatan.
  assert.match(lempar(() => d.c.perpanjanganPutus(ppj, false, '')).message, /catatan|alasan/i);
  d.c.perpanjanganPutus(ppj, false, 'Pompa sudah dipesan peminjam lain.');
  assert.equal(d.db.PERPANJANGAN[0].status, 'Ditolak');
  assert.equal(d.db.PERPANJANGAN[0].catatan_putusan, 'Pompa sudah dipesan peminjam lain.');
  assert.ok(d.db.PERPANJANGAN[0].diputus);
  assert.match(lempar(() => d.c.perpanjanganPutus(ppj, true, '')).message, /Ditolak|sudah diputus/);

  // Tanpa bentrok: disetujui.
  d.db.PINJAM_ITEM.find((i) => i.id === 'ITM-9').jumlah_disetujui = 2;
  d.c.perpanjanganAjukan_('PJM-1', '2026-12-28', 'Api belum padam', 'Admin');
  const ppj2 = d.db.PERPANJANGAN[1].id;
  const h = d.c.perpanjanganPutus(ppj2, true, '');
  assert.equal(h.ok, true);
  const p = pinjam(d.db, 'PJM-1');
  assert.equal(p.tanggal_selesai, '2026-12-28');
  assert.equal(p.pengingat_terakhir, '');
  assert.equal(d.db.PERPANJANGAN[1].status, 'Disetujui');
});

test('perpanjanganPutus: batas skema berlaku untuk periode baru', () => {
  const d = siapkan();
  majukan(d, 'Diserahkan');
  d.c.perpanjanganAjukan_('PJM-1', '2027-02-01', 'Musim kemarau panjang', 'Portal');
  const e = lempar(() => d.c.perpanjanganPutus(d.db.PERPANJANGAN[0].id, true, ''));
  assert.match(e.message, /30 hari/);
  assert.equal(pinjam(d.db, 'PJM-1').tanggal_selesai, '2026-12-24');
});

test('perpanjanganList: saring status dan sertakan kode tiket', () => {
  const awal = awalBaku();
  awal.PERPANJANGAN = [
    { id: 'PPJ-1', pinjam_id: 'PJM-1', status: 'Diajukan', tanggal_selesai_baru: '2026-12-28', dibuat: '2026-12-18T08:00:00' },
    { id: 'PPJ-2', pinjam_id: 'PJM-1', status: 'Ditolak', tanggal_selesai_baru: '2026-12-27', dibuat: '2026-12-17T08:00:00' }
  ];
  const d = siapkan(awal);
  assert.equal(d.c.perpanjanganList('').length, 2);
  const l = polos(d.c.perpanjanganList('Diajukan'));
  assert.equal(l.length, 1);
  assert.equal(l[0].id, 'PPJ-1');
  assert.equal(l[0].kode_tiket, 'SPK-2612-PJM-1');
  assert.equal(l[0].instansi_peminjam, 'Pemerintah Desa Contoh');
});

// ------------------------------------------------------------------------- pembatalan pemohon

test('pinjamBatalOlehPemohon_: hanya Diajukan/Diverifikasi, tanpa requireAdmin_', () => {
  for (const [status, boleh] of [['Diajukan', true], ['Diverifikasi', true], ['Disetujui', false], ['Diserahkan', false],
    ['Kembali Sebagian', false], ['Selesai', false], ['Ditolak', false], ['Dibatalkan', false]]) {
    const awal = awalBaku();
    awal.PEMINJAMAN[0].status = status;
    const d = siapkan(awal);
    if (boleh) {
      d.c.pinjamBatalOlehPemohon_('PJM-1', 'Kegiatan ditunda');
      const p = pinjam(d.db, 'PJM-1');
      assert.equal(p.status, 'Dibatalkan', status);
      assert.match(p.catatan, /Kegiatan ditunda/);
      assert.equal(d.catat.notif.length, 1);
      assert.equal(d.catat.petaHapus, 1);
      assert.ok(d.catat.log.some((l) => /pemohon/i.test(l.ringkasan)));
    } else {
      const e = lempar(() => d.c.pinjamBatalOlehPemohon_('PJM-1', 'Kegiatan ditunda'));
      assert.ok(e.message.length > 20, status);
      assert.equal(pinjam(d.db, 'PJM-1').status, status);
    }
    assert.equal(d.catat.admin, 0, status);
  }
});

// ------------------------------------------------------------------------- pinjamList / pinjamGet

test('pinjamList: ringkas, terlambat_hari, jumlah_item, dan filter', () => {
  const awal = awalBaku();
  awal.PEMINJAMAN.push(pinjamBaris('PJM-2', { status: 'Diserahkan', skema: PENEMPATAN, tanggal_selesai: '2026-12-15', instansi_peminjam: 'MPA Sungai Tabuk', dibuat: '2026-12-01T08:00:00' }));
  awal.PEMINJAMAN.push(pinjamBaris('PJM-3', { status: 'Kembali Sebagian', skema: SEMENTARA, tanggal_selesai: '2026-12-24', dibuat: '2026-12-02T08:00:00' }));
  awal.PEMINJAMAN.push(pinjamBaris('PJM-4', { status: 'Diserahkan', skema: PINJAM_PAKAI, tanggal_selesai: '2027-01-30', dibuat: '2026-12-03T08:00:00' }));
  awal.PEMINJAMAN.push(pinjamBaris('PJM-5', { status: 'Selesai', skema: PENEMPATAN, tanggal_selesai: '2026-12-01', dibuat: '2026-11-01T08:00:00' }));
  awal.PINJAM_ITEM.push(itemBaris('ITM-5', 'PJM-2', 'AST-1', 1));
  const d = siapkan(awal);
  const semua = polos(d.c.pinjamList());
  assert.equal(semua.length, 5);
  semua.forEach((p) => {
    assert.equal(p.pin_hash, undefined);
    assert.equal(typeof p.terlambat_hari, 'number');
    assert.equal(typeof p.jumlah_item, 'number');
  });
  const per = Object.fromEntries(semua.map((p) => [p.id, p]));
  assert.equal(per['PJM-1'].jumlah_item, 2);
  assert.equal(per['PJM-2'].jumlah_item, 1);
  assert.equal(per['PJM-2'].terlambat_hari, 4);
  assert.equal(per['PJM-5'].terlambat_hari, 0, 'yang sudah selesai tidak terlambat');
  assert.equal(per['PJM-1'].terlambat_hari, 0);

  assert.deepEqual(d.c.pinjamList({ jatuh_tempo: 'terlambat' }).map((p) => p.id), ['PJM-2']);
  assert.deepEqual(d.c.pinjamList({ jatuh_tempo: 'pekan_ini' }).map((p) => p.id), ['PJM-3']);
  assert.deepEqual(d.c.pinjamList({ status: 'Diserahkan' }).map((p) => p.id).sort(), ['PJM-2', 'PJM-4']);
  assert.deepEqual(d.c.pinjamList({ skema: SEMENTARA }).map((p) => p.id), ['PJM-3']);
  assert.deepEqual(d.c.pinjamList({ cari: 'sungai TABUK' }).map((p) => p.id), ['PJM-2']);
  assert.deepEqual(d.c.pinjamList({ cari: 'spk-2612-pjm-4' }).map((p) => p.id), ['PJM-4']);
});

test('pinjamGet: tampilan admin lengkap tanpa pin_hash', () => {
  const awal = awalBaku();
  awal.DOKUMEN = [{ id: 'DOK-1', pinjam_id: 'PJM-1', jenis_dok: 'BA_PENEMPATAN' }, { id: 'DOK-9', pinjam_id: 'PJM-9', jenis_dok: 'BAST' }];
  awal.PERPANJANGAN = [{ id: 'PPJ-1', pinjam_id: 'PJM-1', status: 'Ditolak' }];
  const d = siapkan(awal);
  const g = polos(d.c.pinjamGet('PJM-1'));
  assert.equal(g.id, 'PJM-1');
  assert.equal(g.pin_hash, undefined);
  assert.equal(g.telepon, '0812-0000-0000', 'admin melihat kontak');
  assert.deepEqual(g.items.map((i) => i.id), ['ITM-1', 'ITM-2']);
  assert.deepEqual(g.dokumen.map((x) => x.id), ['DOK-1']);
  assert.deepEqual(g.perpanjangan.map((x) => x.id), ['PPJ-1']);
  assert.deepEqual(g.transisi_berikut, ['Diverifikasi', 'Ditolak', 'Dibatalkan']);
  assert.equal(g.saran_skema.skema, PENEMPATAN);
  assert.ok(Array.isArray(g.syarat.dokumen) && g.syarat.dokumen.length > 0, 'syarat dari saran skema bila skema kosong');
  assert.equal(typeof g.cek_stok.ok, 'boolean');
  const cek = d.catat.stok[d.catat.stok.length - 1];
  assert.deepEqual(cek.items.map((i) => [i.aset_id, i.jumlah]), [['AST-1', 4], ['AST-2', 10]]);
  assert.equal(cek.opsi.kecualiPinjamId, 'PJM-1');
  assert.match(lempar(() => d.c.pinjamGet('PJM-404')).message, /PJM-404/);
});

// ------------------------------------------------------------------------- pinjamSimpan

function headerAdmin(tambahan) {
  return Object.assign({
    kategori_peminjam: 'DESA', instansi_peminjam: 'Pemerintah Desa Contoh', nama_pj: 'PJ Contoh', jabatan_pj: 'Pambakal',
    telepon: '0812-0000-0000', email: '', keperluan: 'Pemadaman', jenis_kejadian: 'Karhutla', lokasi_penggunaan: 'RT 1',
    kecamatan: 'Gambut', tanggal_mulai: '2026-11-01', tanggal_selesai: '2026-11-05',
    nomor_surat_permohonan: '005/12/DS/2026', tanggal_surat_permohonan: '2026-10-30'
  }, tambahan || {});
}

test('pinjamSimpan: membuat permohonan sumber Admin dengan tanggal lampau, kode tiket, tanpa PIN', () => {
  const d = siapkan();
  const h = d.c.pinjamSimpan(headerAdmin(), [{ aset_id: 'AST-1', jumlah: 3 }]);
  assert.equal(h.ok, true, JSON.stringify(h));
  const p = pinjam(d.db, h.id);
  assert.equal(p.sumber, 'Admin');
  assert.equal(p.status, 'Diajukan');
  assert.equal(p.kode_tiket, 'SPK-2612-ADMIN');
  assert.equal(h.kode_tiket, 'SPK-2612-ADMIN');
  assert.equal(p.pin_hash, '');
  assert.equal(p.skema, PENEMPATAN, 'skema dari skemaTentukan bila admin tidak memilih');
  assert.equal(p.nomor_surat_permohonan, '005/12/DS/2026');
  assert.equal(p.tanggal_mulai, '2026-11-01');
  const v = d.catat.validasi[0];
  assert.equal(v.hariIni, '2026-11-01', 'tanggal lampau boleh untuk entri admin');
  assert.equal(v.data.setuju_ketentuan, true);
  const items = d.db.PINJAM_ITEM.filter((i) => i.pinjam_id === h.id);
  assert.deepEqual(items.map((i) => [i.aset_id, i.nama_barang, Number(i.jumlah_diminta)]), [['AST-1', 'Pompa jinjing', 3]]);
  assert.equal(d.catat.tulisDiLuarKunci, 0);
});

test('pinjamSimpan: skema pilihan admin divalidasi; galat validasi dikembalikan per field', () => {
  const d = siapkan();
  const h = d.c.pinjamSimpan(headerAdmin({ skema: PINJAM_PAKAI, kategori_peminjam: 'MASYARAKAT' }), [{ aset_id: 'AST-2', jumlah: 1 }]);
  assert.equal(h.ok, true);
  assert.equal(pinjam(d.db, h.id).skema, PINJAM_PAKAI);
  const salah = d.c.pinjamSimpan(headerAdmin({ skema: 'Sewa' }), [{ aset_id: 'AST-2', jumlah: 1 }]);
  assert.equal(salah.ok, false);
  assert.ok(salah.galat.skema);
  const kurang = polos(d.c.pinjamSimpan(headerAdmin({ nama_pj: '' }), []));
  assert.equal(kurang.ok, false);
  assert.ok(kurang.galat.nama_pj);
  assert.ok(kurang.galat.items);
  const lama = d.c.pinjamSimpan(headerAdmin({ tanggal_selesai: '2026-12-31' }), [{ aset_id: 'AST-2', jumlah: 1 }]);
  assert.equal(lama.ok, false);
  assert.match(lama.galat.tanggal_selesai, /30 hari/);
});

test('pinjamSimpan: mengubah hanya selama Diajukan/Diverifikasi; barang diganti', () => {
  const d = siapkan();
  const h = d.c.pinjamSimpan(headerAdmin({ id: 'PJM-1', keperluan: 'Pemadaman diperluas' }),
    [{ aset_id: 'AST-2', jumlah: 6 }]);
  assert.equal(h.ok, true);
  assert.equal(h.id, 'PJM-1');
  const p = pinjam(d.db, 'PJM-1');
  assert.equal(p.keperluan, 'Pemadaman diperluas');
  assert.equal(p.sumber, 'Portal', 'sumber asli dipertahankan');
  assert.equal(p.pin_hash, 'HASHRAHASIA', 'PIN pemohon tidak diganggu');
  assert.equal(p.kode_tiket, 'SPK-2612-PJM-1');
  const items = d.db.PINJAM_ITEM.filter((i) => i.pinjam_id === 'PJM-1');
  assert.deepEqual(items.map((i) => [i.aset_id, Number(i.jumlah_diminta)]), [['AST-2', 6]]);

  d.db.PEMINJAMAN[0].status = 'Disetujui';
  const e = lempar(() => d.c.pinjamSimpan(headerAdmin({ id: 'PJM-1' }), [{ aset_id: 'AST-2', jumlah: 1 }]));
  assert.match(e.message, /Disetujui/);
  assert.match(lempar(() => d.c.pinjamSimpan(headerAdmin({ id: 'PJM-404' }), [{ aset_id: 'AST-2', jumlah: 1 }])).message, /PJM-404/);
});

// ------------------------------------------------------------------------- requireAdmin_

test('requireAdmin_ dipanggil pertama oleh setiap fungsi yang diekspor', () => {
  const d = siapkan();
  const ekspor = {
    pinjamList: [{}], pinjamGet: ['PJM-1'], pinjamSimpan: [headerAdmin(), [{ aset_id: 'AST-1', jumlah: 1 }]],
    pinjamVerifikasi: ['PJM-1', { skema: PENEMPATAN }], pinjamSetujui: ['PJM-1', { items: [] }],
    pinjamTolak: ['PJM-1', 'x'], pinjamBatalkan: ['PJM-1', 'x'], pinjamSerahkan: ['PJM-1', {}],
    pinjamKembalikan: ['PJM-1', {}], tindakLanjutSelesai: ['PJM-1', 'x'], perpanjanganList: ['Diajukan'],
    perpanjanganPutus: ['PPJ-1', true, '']
  };
  // Semua fungsi global tanpa akhiran _ yang didefinisikan Peminjaman.gs harus ada di daftar ini.
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'Peminjaman.gs'), 'utf8');
  const nama = [...src.matchAll(/^function\s+([A-Za-z0-9]+)\s*\(/gm)].map((m) => m[1]);
  assert.deepEqual(nama.filter((n) => !n.endsWith('_')).sort(), Object.keys(ekspor).sort());

  d.catat.tolakAdmin = true;
  Object.keys(ekspor).forEach((fn) => {
    const sebelum = { repo: d.catat.repo, admin: d.catat.admin, stok: d.catat.stok.length };
    const e = lempar(() => d.c[fn].apply(null, ekspor[fn]));
    assert.equal(e.message, PESAN_ADMIN, fn);
    assert.equal(d.catat.admin, sebelum.admin + 1, fn);
    assert.equal(d.catat.repo, sebelum.repo, fn + ': tidak menyentuh data sebelum requireAdmin_');
    assert.equal(d.catat.stok.length, sebelum.stok, fn);
  });
  assert.equal(d.catat.kunciLuar, 0);
});
