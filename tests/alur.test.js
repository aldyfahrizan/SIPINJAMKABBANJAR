// Uji alur penuh lewat emulator pratinjau: portal publik -> admin -> dokumen -> serah -> kembali.
// Semua modul src/*.gs asli berjalan bersama; tidak ada yang ditiru selain API Google.
const test = require('node:test');
const assert = require('node:assert/strict');
const { mulai } = require('../tools/pratinjau/server.js');

const TERLARANG = ['telepon', 'email', 'nip_pj', 'pin_hash'];

function wita(tambahHari) {
  return new Date(Date.now() + 8 * 3600e3 + (tambahHari || 0) * 86400e3).toISOString().slice(0, 10);
}

function kunciTerlarang(nilai, jejak) {
  if (!nilai || typeof nilai !== 'object') return [];
  return Object.keys(nilai).flatMap((k) =>
    (TERLARANG.includes(k) ? [jejak + '.' + k] : []).concat(kunciTerlarang(nilai[k], jejak + '.' + k)));
}

test('alur penuh skema Penempatan: ajukan, verifikasi, setujui, dokumen, serah, peta, kembali, lacak', async () => {
  const { url, tutup } = await mulai({ port: 0, seed: 'contoh' });
  const rpc = async (fn, args, admin) => {
    const r = await fetch(url + '/__rpc', {
      method: 'POST',
      headers: Object.assign({ 'content-type': 'application/json' }, admin ? { referer: url + '/admin' } : {}),
      body: JSON.stringify({ fn, args })
    });
    return r.json();
  };
  const publik = async (fn, ...args) => {
    const j = await rpc(fn, args, false);
    assert.equal(j.ok, true, fn + ': ' + JSON.stringify(j.galat));
    assert.deepEqual(kunciTerlarang(j.hasil, fn), [], fn + ' membocorkan kolom terlarang');
    return j.hasil;
  };
  const admin = async (fn, ...args) => {
    const j = await rpc(fn, args, true);
    assert.equal(j.ok, true, fn + ': ' + JSON.stringify(j.galat));
    return j.hasil;
  };

  try {
    const awal = await publik('publikAwal');
    const mulaiTgl = wita(0);
    const selesaiTgl = wita(2);
    const katalog = await publik('publikKatalog', mulaiTgl, selesaiTgl);
    const barang = katalog.barang.find((b) => b.ketersediaan === 'Tersedia');
    assert.ok(barang, 'katalog contoh punya barang tersedia');
    assert.deepEqual(Object.keys(barang).filter((k) => /jumlah|stok/i.test(k)), [], 'katalog tidak memuat angka stok');
    const petaAwal = await publik('publikDataPeta');

    // Token formulir menolak kiriman yang terlalu cepat (penangkal bot).
    const data = {
      token_form: awal.token_form, kategori_peminjam: 'DESA', instansi_peminjam: 'Desa Uji Alur',
      nama_pj: 'Penanggung Jawab Uji', jabatan_pj: 'Kepala Desa', telepon: '080000000009', email: '',
      keperluan: 'Uji alur penuh', jenis_kejadian: 'Karhutla', lokasi_penggunaan: 'Lapangan desa uji',
      kecamatan: 'Gambut', tanggal_mulai: mulaiTgl, tanggal_selesai: selesaiTgl,
      items: [{ aset_id: barang.aset_id, jumlah: 1 }], setuju_ketentuan: true
    };
    const cepat = await rpc('publikAjukan', [data], false);
    assert.equal(cepat.hasil.ok, false, 'kiriman di bawah FORM_MIN_DETIK ditolak');
    await new Promise((r) => setTimeout(r, 4500));
    const tiket = await publik('publikAjukan', data);
    assert.equal(tiket.ok, true, JSON.stringify(tiket.galat));
    assert.match(tiket.kode_tiket, /^SPK-/);
    assert.equal(tiket.skema, 'Penempatan Dukungan Operasional');

    // Pemohon melacak; PIN salah ditolak.
    const lacak1 = await publik('publikLacak', tiket.kode_tiket, tiket.pin);
    assert.equal(lacak1.status, 'Diajukan');
    const salah = await rpc('publikLacak', [tiket.kode_tiket, '000000'], false);
    assert.notEqual(salah.ok && salah.hasil && salah.hasil.status, 'Diajukan', 'PIN salah tidak membuka tiket');

    // Anonim tidak bisa memanggil fungsi admin.
    assert.equal((await rpc('pinjamList', [{}], false)).ok, false);

    const daftar = await admin('pinjamList', {});
    const baris = daftar.find((p) => p.kode_tiket === tiket.kode_tiket);
    assert.ok(baris, 'permohonan portal muncul di daftar admin');
    const id = baris.id;
    const rinci = await admin('pinjamGet', id);
    const items = rinci.items;
    assert.equal(items.length, 1);

    await admin('pinjamVerifikasi', id, { skema: tiket.skema, catatan: '' });
    await admin('pinjamSetujui', id, { items: [{ id: items[0].id, jumlah_disetujui: 1 }] });

    // Serah terima tanpa dokumen skema harus ditolak.
    const serah = {
      tanggal_serah: mulaiTgl, petugas_serah: 'Petugas Uji', tampil_peta: true,
      lat: -3.41, lng: 114.68, items: [{ id: items[0].id, jumlah_serah: 1, kondisi_serah: 'Baik' }]
    };
    const tanpaDok = await rpc('pinjamSerahkan', [id, serah], true);
    assert.equal(tanpaDok.ok, false);
    assert.match(String(tanpaDok.galat), /Berita Acara Penempatan/);

    const ba = await admin('dokumenBuat', id, 'BA_PENEMPATAN');
    await admin('dokumenBuat', id, 'SURAT_PERNYATAAN');
    assert.match(ba.nomor, /^300\.2\.1\/001\/BA-PNP\/KL\/BPBD\/\d{4}$/, 'nomor BA Penempatan mengikuti SIPAKAT.FORMAT_NOMOR');
    await admin('pinjamSerahkan', id, serah);
    assert.equal((await publik('publikLacak', tiket.kode_tiket, tiket.pin)).status, 'Diserahkan');

    // Peta publik: total bertambah, dan tiap titik hanya memuat enam kunci yang diizinkan.
    const petaSerah = await publik('publikDataPeta');
    petaSerah.titik.forEach((t) => assert.deepEqual(Object.keys(t).sort(),
      ['jenis_lokasi', 'kecamatan', 'lat', 'lng', 'nama_lokasi', 'total_unit']));
    assert.ok(petaSerah.titik.length >= petaAwal.titik.length);

    assert.equal((await rpc('dokumenBuat', [id, 'BA_PENGEMBALIAN'], true)).ok, false, 'BA Pengembalian belum boleh sebelum barang kembali');
    await admin('pinjamKembalikan', id, {
      tanggal_kembali: mulaiTgl, petugas_terima: 'Petugas Gudang Uji',
      items: [{ id: items[0].id, jumlah_kembali: 1, kondisi_kembali: 'Baik' }]
    });
    assert.equal((await publik('publikLacak', tiket.kode_tiket, tiket.pin)).status, 'Selesai');
    const baKembali = await admin('dokumenBuat', id, 'BA_PENGEMBALIAN');
    assert.match(baKembali.nomor, /BA-PGB/);
  } finally {
    await tutup();
  }
});
