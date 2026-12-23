'use strict';
// Tes S6: DokumenTemplate.gs (murni) dan Dokumen.gs (dengan tiruan Repo, DocumentApp, DriveApp).
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { muatGs, tiruanUtilities } = require('./helpers/muatGs');

const TITIK = '....................';
const polos = (x) => JSON.parse(JSON.stringify(x));
const T = muatGs(['Config.gs', 'DokumenTemplate.gs']);
const SKEMA = T.SIPAKAT.SKEMA;
const SEMUA_JENIS = Object.keys(T.SIPAKAT.JENIS_DOK);

function contohData(skema, ubah) {
  const data = {
    pinjam: {
      id: 'PJM-000001', kode_tiket: 'SPK-2612-ABCDE', status: 'Disetujui', skema,
      kategori_peminjam: 'PEMDA_LAIN', instansi_peminjam: 'CONTOH Instansi Peminjam',
      nama_pj: 'CONTOH Nama Penanggung Jawab', jabatan_pj: 'CONTOH Jabatan', nip_pj: 'CONTOH-NIP-1',
      keperluan: 'CONTOH keperluan pemadaman', jenis_kejadian: 'Karhutla',
      lokasi_penggunaan: 'CONTOH Desa Lokasi', kecamatan: 'Gambut',
      tanggal_mulai: '2026-12-20', tanggal_selesai: '2026-12-29',
      nomor_surat_permohonan: 'CONTOH/001', tanggal_surat_permohonan: '2026-12-10',
      tanggal_serah: '', tanggal_kembali: '', petugas_serah: '', petugas_terima: ''
    },
    items: [
      { id: 'ITM-1', aset_id: 'AST-1', nama_barang: 'CONTOH Pompa jinjing', satuan: 'unit', merk: 'CONTOH Merk', tipe: 'T-1',
        kondisi: 'Baik', jumlah_diminta: 3, jumlah_disetujui: 2, jumlah_serah: 2, kondisi_serah: 'Baik',
        jumlah_kembali: 1, kondisi_kembali: 'Rusak Ringan', jumlah_rusak: 1, jumlah_hilang: 0 },
      { id: 'ITM-2', aset_id: 'AST-2', nama_barang: 'CONTOH Selang', satuan: 'rol', merk: '', tipe: '',
        kondisi: 'Baik', jumlah_diminta: 10, jumlah_disetujui: 10, jumlah_serah: 10, kondisi_serah: 'Baik',
        jumlah_kembali: 8, kondisi_kembali: 'Baik', jumlah_rusak: 0, jumlah_hilang: 1 }
    ],
    pengaturan: {
      NAMA_PENGELOLA_BARANG: 'CONTOH Nama Pengelola', NIP_PENGELOLA_BARANG: 'CONTOH-NIP-2',
      JABATAN_PENGELOLA_BARANG: 'Sekretaris Daerah Kabupaten Banjar selaku Pengelola Barang Milik Daerah',
      NAMA_KEPALA_PELAKSANA: 'CONTOH Nama Kepala Pelaksana', NIP_KEPALA_PELAKSANA: 'CONTOH-NIP-3',
      NAMA_PETUGAS_BPBD: 'CONTOH Nama Petugas', NIP_PETUGAS_BPBD: 'CONTOH-NIP-4', JABATAN_PETUGAS_BPBD: 'CONTOH Jabatan Petugas'
    },
    nomor: 'CONTOH/NOMOR/001',
    tanggal: '2026-12-19',
    rujukan: { jenis_dok: T.dokDaftarUntukSkema(skema)[0], nomor: 'CONTOH/RUJUKAN/007', tanggal: '2026-12-18' }
  };
  if (ubah) ubah(data);
  return data;
}

const SKEMA_UNTUK = {
  PERJANJIAN_PINJAM_PAKAI: SKEMA.PINJAM_PAKAI,
  KESEPAKATAN_PENGGUNAAN_SEMENTARA: SKEMA.PENGGUNAAN_SEMENTARA,
  BAST: SKEMA.PINJAM_PAKAI,
  BA_PENEMPATAN: SKEMA.PENEMPATAN,
  SURAT_PERNYATAAN: SKEMA.PENEMPATAN,
  BA_PENGEMBALIAN: SKEMA.PINJAM_PAKAI
};

function teks(jenis, ubah, skema) {
  return T.dokTeksPolos(T.dokIsi(jenis, contohData(skema || SKEMA_UNTUK[jenis], ubah)));
}

function memuatSemua(isi, frasa) {
  for (const f of frasa) assert.ok(isi.includes(f), 'frasa wajib tidak ada: "' + f + '"');
}

function blokTabel(dok) {
  return dok.blok.filter((b) => b.tipe === 'tabel');
}

describe('dokDaftarUntukSkema', () => {
  test('tiap skema punya tiga dokumen yang benar', () => {
    assert.deepEqual(polos(T.dokDaftarUntukSkema(SKEMA.PINJAM_PAKAI)), ['PERJANJIAN_PINJAM_PAKAI', 'BAST', 'BA_PENGEMBALIAN']);
    assert.deepEqual(polos(T.dokDaftarUntukSkema(SKEMA.PENGGUNAAN_SEMENTARA)), ['KESEPAKATAN_PENGGUNAAN_SEMENTARA', 'BAST', 'BA_PENGEMBALIAN']);
    assert.deepEqual(polos(T.dokDaftarUntukSkema(SKEMA.PENEMPATAN)), ['BA_PENEMPATAN', 'SURAT_PERNYATAAN', 'BA_PENGEMBALIAN']);
  });
  test('skema kosong atau tidak dikenal: daftar kosong', () => {
    assert.deepEqual(polos(T.dokDaftarUntukSkema('')), []);
    assert.deepEqual(polos(T.dokDaftarUntukSkema(undefined)), []);
    assert.deepEqual(polos(T.dokDaftarUntukSkema('PINJAM_PAKAI')), []);
  });
  test('semua jenis yang disebut ada di SIPAKAT.JENIS_DOK', () => {
    for (const s of Object.values(SKEMA)) {
      for (const j of T.dokDaftarUntukSkema(s)) assert.ok(T.SIPAKAT.JENIS_DOK[j], j);
    }
  });
});

describe('pembantu bahasa Indonesia', () => {
  test('terbilang 1..31', () => {
    const harap = { 1: 'satu', 2: 'dua', 9: 'sembilan', 10: 'sepuluh', 11: 'sebelas', 12: 'dua belas', 15: 'lima belas',
      19: 'sembilan belas', 20: 'dua puluh', 21: 'dua puluh satu', 30: 'tiga puluh', 31: 'tiga puluh satu' };
    for (const n of Object.keys(harap)) assert.equal(T.dokTerbilang_(+n), harap[n]);
    const semua = new Set();
    for (let n = 1; n <= 31; n++) {
      const kata = T.dokTerbilang_(n);
      assert.match(kata, /^[a-z]+( [a-z]+)*$/);
      semua.add(kata);
    }
    assert.equal(semua.size, 31);
  });
  test('terbilang tahun dan ratusan', () => {
    assert.equal(T.dokTerbilang_(2026), 'dua ribu dua puluh enam');
    assert.equal(T.dokTerbilang_(2000), 'dua ribu');
    assert.equal(T.dokTerbilang_(2011), 'dua ribu sebelas');
    assert.equal(T.dokTerbilang_(2100), 'dua ribu seratus');
    assert.equal(T.dokTerbilang_(1999), 'seribu sembilan ratus sembilan puluh sembilan');
    assert.equal(T.dokTerbilang_(100), 'seratus');
    assert.equal(T.dokTerbilang_(180), 'seratus delapan puluh');
    assert.equal(T.dokTerbilang_(1826), 'seribu delapan ratus dua puluh enam');
    assert.equal(T.dokTerbilang_(0), 'nol');
  });
  test('terbilang masukan tidak sah: teks kosong, bukan NaN', () => {
    assert.equal(T.dokTerbilang_('abc'), '');
    assert.equal(T.dokTerbilang_(-3), '');
    assert.equal(T.dokTerbilang_(undefined), '');
  });
  test('nama hari, bulan, dan tanggal panjang', () => {
    assert.equal(T.dokNamaHari_('2026-12-19'), 'Sabtu');
    assert.equal(T.dokNamaHari_('1945-08-17'), 'Jumat');
    assert.equal(T.dokNamaHari_('2027-02-28'), 'Minggu');
    assert.equal(T.dokTanggalPanjang_('2026-12-19'), '19 Desember 2026');
    assert.equal(T.dokTanggalPanjang_('2026-01-05'), '5 Januari 2026');
    const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    bulan.forEach((b, i) => assert.equal(T.dokNamaBulan_(i + 1), b));
  });
  test('tanggal kosong atau tidak sah dicetak titik-titik', () => {
    for (const v of ['', null, undefined, 'besok', '2026-02-30', '2026-13-01']) {
      assert.equal(T.dokTanggalPanjang_(v), TITIK);
      assert.equal(T.dokNamaHari_(v), TITIK);
    }
  });
  test('romawi bulan', () => {
    assert.equal(T.dokRomawi_(1), 'I');
    assert.equal(T.dokRomawi_(4), 'IV');
    assert.equal(T.dokRomawi_(9), 'IX');
    assert.equal(T.dokRomawi_(12), 'XII');
  });
});

describe('dokNomorBerikut', () => {
  const F = T.SIPAKAT.FORMAT_NOMOR;
  test('nomor pertama memakai format bawaan', () => {
    assert.equal(T.dokNomorBerikut(F.PERJANJIAN_PINJAM_PAKAI, [], 2026, 12), 'PPK/BPBD-BJR/001/XII/2026');
    assert.equal(T.dokNomorBerikut(F.BAST, [], 2026, 3), '300.2.1/001/BAST/KL/BPBD/2026');
    assert.equal(T.dokNomorBerikut(F.BAST, undefined, 2026, 3), '300.2.1/001/BAST/KL/BPBD/2026');
  });
  test('lubang urutan tidak diisi: maksimum + 1', () => {
    const ada = ['PPK/BPBD-BJR/001/I/2026', 'PPK/BPBD-BJR/003/II/2026'];
    assert.equal(T.dokNomorBerikut(F.PERJANJIAN_PINJAM_PAKAI, ada, 2026, 5), 'PPK/BPBD-BJR/004/V/2026');
  });
  test('ganti tahun: urutan mulai lagi dari 001', () => {
    const ada = ['PPK/BPBD-BJR/041/XII/2026', 'PPK/BPBD-BJR/042/XII/2026'];
    assert.equal(T.dokNomorBerikut(F.PERJANJIAN_PINJAM_PAKAI, ada, 2027, 1), 'PPK/BPBD-BJR/001/I/2027');
    assert.equal(T.dokNomorBerikut(F.PERJANJIAN_PINJAM_PAKAI, ada, 2026, 12), 'PPK/BPBD-BJR/043/XII/2026');
  });
  test('format lain tidak saling mengganggu', () => {
    const ada = ['300.2.1/009/BAST/KL/BPBD/2026', '300.2.1/002/KPS/KL/BPBD/2026', 'PPK/BPBD-BJR/015/I/2026', 'x300.2.1/050/KPS/KL/BPBD/2026', '300A2B1/060/KPS/KL/BPBD/2026'];
    assert.equal(T.dokNomorBerikut(F.KESEPAKATAN_PENGGUNAAN_SEMENTARA, ada, 2026, 6), '300.2.1/003/KPS/KL/BPBD/2026');
    assert.equal(T.dokNomorBerikut(F.BAST, ada, 2026, 6), '300.2.1/010/BAST/KL/BPBD/2026');
    assert.equal(T.dokNomorBerikut(F.BA_PENEMPATAN, ada, 2026, 6), '300.2.1/001/BA-PNP/KL/BPBD/2026');
  });
  test('format buatan admin, termasuk karakter regex', () => {
    assert.equal(T.dokNomorBerikut('{seq}/BPBD(BJR)/{romawi}/{tahun}', ['007/BPBD(BJR)/II/2026'], 2026, 11), '008/BPBD(BJR)/XI/2026');
    assert.equal(T.dokNomorBerikut('BA.{tahun}.{seq}', ['BA.2026.099', 'BA.2025.500'], 2026, 1), 'BA.2026.100');
    assert.equal(T.dokNomorBerikut('BA.{tahun}.{seq}', ['BA.2026.999'], 2026, 1), 'BA.2026.1000');
  });
  test('nomor yang ada boleh berspasi tepi atau berupa nilai kosong', () => {
    assert.equal(T.dokNomorBerikut(F.BAST, [' 300.2.1/004/BAST/KL/BPBD/2026 ', '', null, undefined], 2026, 1), '300.2.1/005/BAST/KL/BPBD/2026');
  });
  test('format kosong: nomor kosong', () => {
    assert.equal(T.dokNomorBerikut('', ['apa saja'], 2026, 1), '');
    assert.equal(T.dokNomorBerikut(undefined, [], 2026, 1), '');
    assert.equal(T.dokNomorBerikut(F.SURAT_PERNYATAAN, [], 2026, 1), '');
  });
});

describe('dokIsi: sifat umum semua dokumen', () => {
  for (const jenis of SEMUA_JENIS) {
    test(jenis + ': bentuk hasil sesuai kontrak', () => {
      const dok = T.dokIsi(jenis, contohData(SKEMA_UNTUK[jenis]));
      assert.equal(typeof dok.judul, 'string');
      assert.ok(dok.judul.length > 10);
      assert.equal(typeof dok.nomor, 'string');
      assert.ok(Array.isArray(polos(dok.blok)) && dok.blok.length > 5);
      assert.equal(dok.blok[0].tipe, 'judul');
      assert.equal(dok.blok[0].teks, dok.judul);
      for (const b of dok.blok) {
        assert.ok(['judul', 'paragraf', 'daftar', 'tabel', 'ttd'].includes(b.tipe), b.tipe);
        if (b.tipe === 'daftar') b.butir.forEach((x) => assert.equal(typeof x, 'string'));
        if (b.tipe === 'tabel') {
          b.baris.forEach((r) => {
            assert.equal(r.length, b.kepala.length);
            r.forEach((sel) => assert.equal(typeof sel, 'string'));
          });
        }
      }
      assert.equal(dok.blok.filter((b) => b.tipe === 'ttd').length, 1);
      assert.equal(dok.blok[dok.blok.length - 1].tipe, 'ttd');
    });

    test(jenis + ': data lengkap, tanpa em dash, undefined, null, NaN', () => {
      const isi = teks(jenis);
      assert.ok(!isi.includes('\u2014'), 'ada em dash');
      assert.doesNotMatch(isi, /undefined|null|NaN|\[object/);
    });

    test(jenis + ': data serba kosong tetap bersih dan memakai titik-titik', () => {
      const dok = T.dokIsi(jenis, { pinjam: { skema: SKEMA_UNTUK[jenis] }, items: [], pengaturan: {} });
      const isi = T.dokTeksPolos(dok);
      assert.ok(!isi.includes('\u2014'));
      assert.doesNotMatch(isi, /undefined|null|NaN|\[object/);
      assert.ok(isi.includes(TITIK));
      for (const b of dok.blok) {
        if (b.tipe === 'ttd') {
          b.pihak.forEach((p) => {
            assert.equal(p.nama, TITIK);
            assert.notEqual(p.nip, '-');
            assert.notEqual(p.jabatan, '-');
          });
        }
        if (b.tipe === 'tabel') b.baris.forEach((r) => r.forEach((sel) => assert.notEqual(sel.trim(), '-')));
      }
      assert.doesNotMatch(isi, /(^|[\s:])-($|[\s,.;])/m, 'ada tanda "-" sebagai pengganti isian kosong');
    });

    test(jenis + ': data sama sekali tidak diberikan tidak melempar', () => {
      const isi = T.dokTeksPolos(T.dokIsi(jenis, {}));
      assert.doesNotMatch(isi, /undefined|null|NaN/);
      assert.doesNotMatch(T.dokTeksPolos(T.dokIsi(jenis)), /undefined|null|NaN/);
    });
  }

  test('jenis tidak dikenal ditolak', () => {
    assert.throws(() => T.dokIsi('KUITANSI', contohData(SKEMA.PINJAM_PAKAI)), /Jenis dokumen tidak dikenal/);
  });

  test('nomor: yang berformat dicetak, yang kosong jadi titik-titik, surat pernyataan tanpa nomor', () => {
    assert.ok(teks('BAST').includes('Nomor: CONTOH/NOMOR/001'));
    assert.ok(teks('BAST', (d) => { d.nomor = ''; }).includes('Nomor: ' + TITIK));
    const sp = T.dokIsi('SURAT_PERNYATAAN', contohData(SKEMA.PENEMPATAN, (d) => { d.nomor = ''; }));
    assert.equal(sp.nomor, '');
    assert.ok(!T.dokTeksPolos(sp).includes('Nomor:'));
  });

  test('nama, NIP, jabatan kosong dicetak titik-titik', () => {
    const dok = T.dokIsi('PERJANJIAN_PINJAM_PAKAI', contohData(SKEMA.PINJAM_PAKAI, (d) => {
      d.pengaturan.NAMA_PENGELOLA_BARANG = '';
      d.pengaturan.NIP_PENGELOLA_BARANG = '   ';
      d.pinjam.nip_pj = '';
    }));
    const ttd = dok.blok[dok.blok.length - 1];
    assert.equal(ttd.pihak[0].nama, TITIK);
    assert.equal(ttd.pihak[0].nip, TITIK);
    assert.equal(ttd.pihak[1].nip, TITIK);
    assert.equal(ttd.pihak[1].nama, 'CONTOH Nama Penanggung Jawab');
  });

  test('pembuka memuat hari, tanggal, bulan, tahun dalam kata', () => {
    const isi = teks('PERJANJIAN_PINJAM_PAKAI');
    memuatSemua(isi, ['Pada hari ini Sabtu, tanggal sembilan belas bulan Desember tahun dua ribu dua puluh enam', '(19-12-2026)']);
  });
});

describe('dokIsi: tabel barang', () => {
  test('nama barang berisi "|" dan baris baru tetap satu sel', () => {
    for (const jenis of ['PERJANJIAN_PINJAM_PAKAI', 'KESEPAKATAN_PENGGUNAAN_SEMENTARA', 'BAST', 'BA_PENEMPATAN', 'BA_PENGEMBALIAN']) {
      const dok = T.dokIsi(jenis, contohData(SKEMA_UNTUK[jenis], (d) => { d.items[0].nama_barang = 'Pompa | jinjing\nMark 3\tbaru'; }));
      const tabel = blokTabel(dok)[0];
      assert.equal(tabel.baris.length, 2, jenis);
      assert.equal(tabel.baris[0].length, tabel.kepala.length, jenis);
      assert.equal(tabel.baris[0][1], 'Pompa | jinjing Mark 3 baru', jenis);
      const barisTeks = T.dokTeksPolos(dok).split('\n').filter((l) => l.includes('Pompa | jinjing'));
      assert.equal(barisTeks.length, 1, jenis);
      assert.equal(barisTeks[0].split('\t').length, tabel.kepala.length, jenis);
    }
  });

  test('perjanjian: kolom wajib, jumlah disetujui dipakai, merk kosong jadi titik-titik', () => {
    const tabel = blokTabel(T.dokIsi('PERJANJIAN_PINJAM_PAKAI', contohData(SKEMA.PINJAM_PAKAI)))[0];
    assert.deepEqual(polos(tabel.kepala), ['No', 'Nama Barang', 'Merk/Tipe', 'Jumlah', 'Satuan', 'Kondisi']);
    assert.deepEqual(polos(tabel.baris[0]), ['1', 'CONTOH Pompa jinjing', 'CONTOH Merk T-1', '2', 'unit', 'Baik']);
    assert.deepEqual(polos(tabel.baris[1]), ['2', 'CONTOH Selang', TITIK, '10', 'rol', 'Baik']);
  });

  test('perjanjian sebelum disetujui memakai jumlah diminta', () => {
    const tabel = blokTabel(T.dokIsi('PERJANJIAN_PINJAM_PAKAI', contohData(SKEMA.PINJAM_PAKAI, (d) => {
      d.items.forEach((it) => { it.jumlah_disetujui = 0; it.jumlah_serah = ''; });
    })))[0];
    assert.equal(tabel.baris[0][3], '3');
    assert.equal(tabel.baris[1][3], '10');
  });

  test('barang yang disetujui nol tidak masuk objek', () => {
    const tabel = blokTabel(T.dokIsi('PERJANJIAN_PINJAM_PAKAI', contohData(SKEMA.PINJAM_PAKAI, (d) => { d.items[0].jumlah_disetujui = 0; })))[0];
    assert.equal(tabel.baris.length, 1);
    assert.deepEqual(polos(tabel.baris[0]).slice(0, 2), ['1', 'CONTOH Selang']);
  });

  test('BAST memakai jumlah_serah dan kondisi_serah', () => {
    const tabel = blokTabel(T.dokIsi('BAST', contohData(SKEMA.PINJAM_PAKAI, (d) => {
      d.items[0].jumlah_serah = 1;
      d.items[0].kondisi_serah = 'Rusak Ringan';
    })))[0];
    assert.equal(tabel.baris[0][3], '1');
    assert.equal(tabel.baris[0][5], 'Rusak Ringan');
  });

  test('BAST sebelum serah terima dicatat memakai jumlah disetujui', () => {
    const tabel = blokTabel(T.dokIsi('BAST', contohData(SKEMA.PINJAM_PAKAI, (d) => {
      d.items.forEach((it) => { it.jumlah_serah = 0; it.kondisi_serah = ''; });
    })))[0];
    assert.equal(tabel.baris[0][3], '2');
    assert.equal(tabel.baris[0][5], 'Baik');
  });

  test('BA pengembalian: kolom kembali, kondisi, rusak, hilang per barang', () => {
    const tabel = blokTabel(T.dokIsi('BA_PENGEMBALIAN', contohData(SKEMA.PINJAM_PAKAI)))[0];
    assert.deepEqual(polos(tabel.kepala), ['No', 'Nama Barang', 'Satuan', 'Diserahkan', 'Kembali', 'Kondisi Kembali', 'Rusak', 'Hilang']);
    assert.deepEqual(polos(tabel.baris[0]), ['1', 'CONTOH Pompa jinjing', 'unit', '2', '1', 'Rusak Ringan', '1', '0']);
    assert.deepEqual(polos(tabel.baris[1]), ['2', 'CONTOH Selang', 'rol', '10', '8', 'Baik', '0', '1']);
  });
});

describe('dokIsi: klausul wajib tiap dokumen', () => {
  test('PERJANJIAN_PINJAM_PAKAI', () => {
    const dok = T.dokIsi('PERJANJIAN_PINJAM_PAKAI', contohData(SKEMA.PINJAM_PAKAI));
    const isi = T.dokTeksPolos(dok);
    assert.equal(dok.judul, 'PERJANJIAN PINJAM PAKAI BARANG MILIK DAERAH');
    assert.equal(dok.nomor, 'CONTOH/NOMOR/001');
    memuatSemua(isi, [
      'Nomor: CONTOH/NOMOR/001',
      'CONTOH Nama Pengelola', 'CONTOH-NIP-2', 'Sekretaris Daerah Kabupaten Banjar selaku Pengelola Barang Milik Daerah',
      'PIHAK PERTAMA', 'PIHAK KEDUA', 'CONTOH Instansi Peminjam', 'CONTOH Nama Penanggung Jawab', 'CONTOH Jabatan', 'CONTOH-NIP-1',
      'Dasar:', 'persetujuan Bupati Banjar',
      'OBJEK PINJAM PAKAI', 'MAKSUD DAN TUJUAN', 'CONTOH keperluan pemadaman', 'CONTOH Desa Lokasi',
      'JANGKA WAKTU', '10 (sepuluh) hari kalender', '20 Desember 2026', '29 Desember 2026',
      'paling lama 5 (lima) tahun', 'secara tertulis', 'sebelum jangka waktu pinjam pakai berakhir',
      'HAK DAN KEWAJIBAN', 'biaya operasional dan pemeliharaan', 'tidak mengalihkan', 'tidak melakukan pemanfaatan',
      'dalam kondisi sebagaimana saat diserahkan', 'segera melaporkan',
      'TANGGUNG JAWAB ATAS KERUSAKAN DAN KEHILANGAN', 'tuntutan ganti kerugian',
      'PENGAWASAN', 'selaku Pengguna Barang',
      'BERAKHIRNYA PERJANJIAN', 'PENYELESAIAN PERSELISIHAN', 'musyawarah', 'PENUTUP',
      'Mengetahui', 'Kepala Pelaksana', 'CONTOH Nama Kepala Pelaksana'
    ]);
    const ttd = dok.blok[dok.blok.length - 1];
    assert.deepEqual(polos(ttd.pihak.map((p) => p.sebutan)), ['PIHAK PERTAMA', 'PIHAK KEDUA', 'Mengetahui']);
    assert.equal(ttd.pihak[0].nama, 'CONTOH Nama Pengelola');
    assert.equal(ttd.pihak[1].nama, 'CONTOH Nama Penanggung Jawab');
    assert.equal(ttd.pihak[2].nip, 'CONTOH-NIP-3');
  });

  test('klausul ganti kerugian tidak menyebut nomor pasal', () => {
    const dok = T.dokIsi('PERJANJIAN_PINJAM_PAKAI', contohData(SKEMA.PINJAM_PAKAI));
    const kalimat = [];
    dok.blok.forEach((b) => {
      if (b.tipe === 'paragraf' && b.teks.includes('tuntutan ganti kerugian')) kalimat.push(b.teks);
      if (b.tipe === 'daftar') b.butir.forEach((x) => { if (x.includes('tuntutan ganti kerugian')) kalimat.push(x); });
    });
    assert.ok(kalimat.length >= 1);
    kalimat.forEach((k) => assert.doesNotMatch(k, /Pasal\s+\d|Nomor\s+\d/));
  });

  test('pasal bernomor urut tanpa lompatan', () => {
    for (const jenis of ['PERJANJIAN_PINJAM_PAKAI', 'KESEPAKATAN_PENGGUNAAN_SEMENTARA']) {
      const dok = T.dokIsi(jenis, contohData(SKEMA_UNTUK[jenis]));
      const nomor = dok.blok.filter((b) => b.tipe === 'paragraf' && /^Pasal \d+$/.test(b.teks)).map((b) => +b.teks.slice(6));
      assert.ok(nomor.length >= 5, jenis);
      nomor.forEach((n, i) => assert.equal(n, i + 1, jenis));
    }
  });

  test('KESEPAKATAN_PENGGUNAAN_SEMENTARA', () => {
    const dok = T.dokIsi('KESEPAKATAN_PENGGUNAAN_SEMENTARA', contohData(SKEMA.PENGGUNAAN_SEMENTARA));
    const isi = T.dokTeksPolos(dok);
    assert.equal(dok.judul, 'KESEPAKATAN PENGGUNAAN SEMENTARA BARANG MILIK DAERAH');
    memuatSemua(isi, [
      'Nomor: CONTOH/NOMOR/001', 'Kepala Pelaksana', 'selaku Pengguna Barang', 'CONTOH Nama Kepala Pelaksana',
      'PIHAK PERTAMA', 'PIHAK KEDUA', 'CONTOH Instansi Peminjam', 'Dasar:',
      'OBJEK PENGGUNAAN SEMENTARA', 'tetap tercatat sebagai Barang Milik Daerah',
      'JANGKA WAKTU', '10 (sepuluh) hari kalender',
      'biaya operasional dan pemeliharaan', 'tidak mengalihkan', 'segera melaporkan',
      'tuntutan ganti kerugian', 'musyawarah'
    ]);
    assert.ok(!isi.includes('CONTOH Nama Pengelola'), 'kesepakatan tidak ditandatangani Pengelola Barang');
    const ttd = dok.blok[dok.blok.length - 1];
    assert.deepEqual(polos(ttd.pihak.map((p) => p.sebutan)), ['PIHAK PERTAMA', 'PIHAK KEDUA']);
    assert.equal(ttd.pihak[0].nama, 'CONTOH Nama Kepala Pelaksana');
    const panjangPerjanjian = teks('PERJANJIAN_PINJAM_PAKAI').length;
    assert.ok(isi.length < panjangPerjanjian, 'kesepakatan harus lebih ringkas daripada perjanjian');
  });

  test('BAST merujuk nomor perjanjian dan mencatat petugas', () => {
    const dok = T.dokIsi('BAST', contohData(SKEMA.PINJAM_PAKAI));
    const isi = T.dokTeksPolos(dok);
    assert.equal(dok.judul, 'BERITA ACARA SERAH TERIMA BARANG MILIK DAERAH');
    memuatSemua(isi, [
      'Nomor: CONTOH/NOMOR/001', 'Pada hari ini Sabtu',
      'Perjanjian Pinjam Pakai Nomor CONTOH/RUJUKAN/007 tanggal 18 Desember 2026',
      'menyerahkan', 'menerima', 'CONTOH Nama Petugas', 'CONTOH-NIP-4', 'CONTOH Jabatan Petugas',
      'CONTOH Nama Penanggung Jawab', 'Mengetahui'
    ]);
  });

  test('BAST skema penggunaan sementara merujuk kesepakatan; tanpa rujukan dicetak titik-titik', () => {
    const isi = teks('BAST', null, SKEMA.PENGGUNAAN_SEMENTARA);
    assert.ok(isi.includes('Kesepakatan Penggunaan Sementara Nomor CONTOH/RUJUKAN/007'));
    const kosong = teks('BAST', (d) => { delete d.rujukan; }, SKEMA.PENGGUNAAN_SEMENTARA);
    assert.ok(kosong.includes('Kesepakatan Penggunaan Sementara Nomor ' + TITIK + ' tanggal ' + TITIK));
  });

  test('BAST: petugas_serah yang dicatat dipakai; NIP tidak dikarang', () => {
    const dok = T.dokIsi('BAST', contohData(SKEMA.PINJAM_PAKAI, (d) => { d.pinjam.petugas_serah = 'CONTOH Petugas Lain'; }));
    const ttd = dok.blok[dok.blok.length - 1];
    assert.equal(ttd.pihak[0].nama, 'CONTOH Petugas Lain');
    assert.equal(ttd.pihak[0].nip, TITIK);
    assert.ok(!T.dokTeksPolos(dok).includes('CONTOH-NIP-4'));
  });

  test('BAST: tanggal serah berbeda dari tanggal dokumen disebut apa adanya (tidak bertanggal mundur)', () => {
    const isi = teks('BAST', (d) => { d.pinjam.tanggal_serah = '2026-12-17'; });
    memuatSemua(isi, ['Pada hari ini Sabtu, tanggal sembilan belas', 'dilaksanakan pada tanggal 17 Desember 2026']);
    assert.ok(!teks('BAST', (d) => { d.pinjam.tanggal_serah = '2026-12-19'; }).includes('dilaksanakan pada tanggal'));
  });

  test('BA_PENEMPATAN', () => {
    const dok = T.dokIsi('BA_PENEMPATAN', contohData(SKEMA.PENEMPATAN));
    const isi = T.dokTeksPolos(dok);
    assert.equal(dok.judul, 'BERITA ACARA PENEMPATAN DUKUNGAN OPERASIONAL PERALATAN');
    memuatSemua(isi, [
      'Nomor: CONTOH/NOMOR/001', 'bukan pinjam pakai', 'tetap merupakan Barang Milik Daerah',
      'dioperasikan dan diawasi petugas BPBD',
      'CONTOH Desa Lokasi', 'Kecamatan Gambut', '20 Desember 2026', '29 Desember 2026',
      'menyediakan tempat yang aman', 'tidak memindahkan atau mengoperasikan peralatan tanpa petugas BPBD',
      'segera melaporkan', 'CONTOH Nama Petugas', 'CONTOH Nama Penanggung Jawab', 'Mengetahui'
    ]);
    assert.equal(blokTabel(dok).length, 1);
    assert.doesNotMatch(isi, /meminjamkan|PERJANJIAN PINJAM PAKAI/);
  });

  test('pihak penerima penempatan tanpa NIP: baris NIP ditiadakan, bukan dikarang', () => {
    for (const jenis of ['BA_PENEMPATAN', 'SURAT_PERNYATAAN']) {
      const dok = T.dokIsi(jenis, contohData(SKEMA.PENEMPATAN, (d) => { d.pinjam.nip_pj = ''; }));
      const ttd = dok.blok[dok.blok.length - 1];
      const penerima = ttd.pihak.filter((p) => p.nama === 'CONTOH Nama Penanggung Jawab')[0];
      assert.equal(penerima.nip, '', jenis);
    }
  });

  test('SURAT_PERNYATAAN', () => {
    const dok = T.dokIsi('SURAT_PERNYATAAN', contohData(SKEMA.PENEMPATAN));
    const isi = T.dokTeksPolos(dok);
    assert.equal(dok.judul, 'SURAT PERNYATAAN PENERIMA DUKUNGAN OPERASIONAL PERALATAN');
    assert.equal(dok.nomor, '');
    memuatSemua(isi, [
      'CONTOH Nama Penanggung Jawab', 'CONTOH Jabatan', 'CONTOH Instansi Peminjam', 'menyatakan',
      'bukan pinjam pakai', 'dioperasikan dan diawasi petugas BPBD',
      'menyediakan tempat yang aman', 'tidak memindahkan atau mengoperasikan peralatan tanpa petugas BPBD',
      'segera melaporkan', 'Yang membuat pernyataan'
    ]);
    const ttd = dok.blok[dok.blok.length - 1];
    assert.equal(ttd.pihak.length, 1);
    assert.equal(ttd.pihak[0].nama, 'CONTOH Nama Penanggung Jawab');
  });

  test('BA_PENGEMBALIAN: klausul penutup menyebut tindak lanjut rusak, hilang, dan sisa', () => {
    const dok = T.dokIsi('BA_PENGEMBALIAN', contohData(SKEMA.PINJAM_PAKAI));
    const isi = T.dokTeksPolos(dok);
    assert.equal(dok.judul, 'BERITA ACARA PENGEMBALIAN PERALATAN');
    memuatSemua(isi, [
      'Nomor: CONTOH/NOMOR/001', 'Perjanjian Pinjam Pakai Nomor CONTOH/RUJUKAN/007',
      'mengembalikan', 'rusak sebanyak 1 (satu) unit', 'hilang sebanyak 1 (satu) unit', 'tuntutan ganti kerugian',
      'belum dikembalikan sebanyak 2 (dua) unit', 'Mengetahui'
    ]);
  });

  test('BA_PENGEMBALIAN lengkap tanpa rusak atau hilang: menyatakan tidak ada tindak lanjut', () => {
    const isi = teks('BA_PENGEMBALIAN', (d) => {
      d.items.forEach((it) => { it.jumlah_kembali = it.jumlah_serah; it.jumlah_rusak = 0; it.jumlah_hilang = 0; it.kondisi_kembali = 'Baik'; });
    });
    assert.ok(isi.includes('tidak ada tindak lanjut'));
    assert.doesNotMatch(isi, /rusak sebanyak|hilang sebanyak|belum dikembalikan sebanyak/);
  });

  test('BA_PENGEMBALIAN skema penempatan: barang ditarik petugas BPBD, bukan dikembalikan peminjam', () => {
    const isi = teks('BA_PENGEMBALIAN', null, SKEMA.PENEMPATAN);
    memuatSemua(isi, ['Berita Acara Penempatan Nomor CONTOH/RUJUKAN/007', 'menarik kembali', 'CONTOH Desa Lokasi']);
    assert.doesNotMatch(isi, /tuntutan ganti kerugian/);
  });
});

describe('dokIsi: sumber butir Dasar', () => {
  const dasarDari = (dok) => {
    const i = dok.blok.findIndex((b) => b.tipe === 'paragraf' && b.teks === 'Dasar:');
    assert.ok(i >= 0, 'tidak ada judul Dasar');
    assert.equal(dok.blok[i + 1].tipe, 'daftar');
    return polos(dok.blok[i + 1].butir);
  };

  test('bawaan: hanya fakta hukum yang sudah diverifikasi', () => {
    const pp = dasarDari(T.dokIsi('PERJANJIAN_PINJAM_PAKAI', contohData(SKEMA.PINJAM_PAKAI))).join(' | ');
    memuatSemua(pp, ['Peraturan Pemerintah Nomor 27 Tahun 2014', 'Peraturan Pemerintah Nomor 28 Tahun 2020', 'Pasal 30',
      'Peraturan Menteri Dalam Negeri Nomor 19 Tahun 2016', 'Pasal 152 sampai dengan Pasal 168',
      'Peraturan Daerah Kabupaten Banjar Nomor 6 Tahun 2020', 'Pasal 48', 'Peraturan Bupati Banjar Nomor 37 Tahun 2017']);
    const kps = dasarDari(T.dokIsi('KESEPAKATAN_PENGGUNAAN_SEMENTARA', contohData(SKEMA.PENGGUNAAN_SEMENTARA))).join(' | ');
    memuatSemua(kps, ['Pasal 19 ayat (2)', 'Pasal 61 sampai dengan Pasal 67', 'Pasal 29 ayat (1) huruf c', 'Peraturan Bupati Banjar Nomor 4 Tahun 2024']);
    const pnp = dasarDari(T.dokIsi('BA_PENEMPATAN', contohData(SKEMA.PENEMPATAN))).join(' | ');
    assert.doesNotMatch(pnp, /Pasal\s+\d/);
    assert.match(pnp, /penanggulangan bencana/);
  });

  test('BAST dan BA pengembalian mengikuti skema peminjaman', () => {
    assert.match(dasarDari(T.dokIsi('BAST', contohData(SKEMA.PINJAM_PAKAI))).join(' '), /Pasal 152/);
    assert.match(dasarDari(T.dokIsi('BAST', contohData(SKEMA.PENGGUNAAN_SEMENTARA))).join(' '), /Pasal 61/);
    assert.doesNotMatch(dasarDari(T.dokIsi('BA_PENGEMBALIAN', contohData(SKEMA.PENEMPATAN))).join(' '), /Pasal\s+\d/);
  });

  test('data.dasar menang atas segalanya', () => {
    const dok = T.dokIsi('BAST', contohData(SKEMA.PINJAM_PAKAI, (d) => { d.dasar = ['CONTOH dasar satu', 'CONTOH dasar dua']; }));
    assert.deepEqual(dasarDari(dok), ['CONTOH dasar satu', 'CONTOH dasar dua']);
  });

  test('dasarHukumUntukDokumen dipakai bila ada, dan dilewati bila hasilnya kosong', () => {
    const dipanggil = [];
    const D = muatGs(['Config.gs', 'DokumenTemplate.gs'], {
      dasarHukumUntukDokumen(jenis) { dipanggil.push(jenis); return jenis === 'BAST' ? ['CONTOH dari DasarHukum'] : []; }
    });
    assert.deepEqual(dasarDari(D.dokIsi('BAST', contohData(SKEMA.PINJAM_PAKAI))), ['CONTOH dari DasarHukum']);
    assert.match(dasarDari(D.dokIsi('PERJANJIAN_PINJAM_PAKAI', contohData(SKEMA.PINJAM_PAKAI))).join(' '), /Pasal 30/);
    assert.deepEqual(dasarDari(D.dokIsi('BAST', contohData(SKEMA.PINJAM_PAKAI, (d) => { d.dasar = ['CONTOH menang']; }))), ['CONTOH menang']);
    assert.ok(dipanggil.includes('BAST') && dipanggil.includes('PERJANJIAN_PINJAM_PAKAI'));
  });
});

describe('dokTeksPolos', () => {
  test('merender tiap tipe blok', () => {
    const isi = T.dokTeksPolos({ judul: 'J', nomor: '', blok: [
      { tipe: 'judul', teks: 'JUDUL CONTOH' },
      { tipe: 'paragraf', teks: 'Paragraf contoh.', rata: 'tengah' },
      { tipe: 'daftar', butir: ['satu', 'dua'], bernomor: true },
      { tipe: 'daftar', butir: ['tiga'], bernomor: false },
      { tipe: 'tabel', kepala: ['A', 'B'], baris: [['x', 'y\nz'], ['p', 'q']] },
      { tipe: 'ttd', pihak: [{ sebutan: 'PIHAK PERTAMA', nama: 'N1', jabatan: 'J1', nip: 'NIP1' }, { sebutan: 'Saksi', nama: 'N2', jabatan: 'J2', nip: '' }] }
    ] });
    memuatSemua(isi, ['JUDUL CONTOH', 'Paragraf contoh.', '1. satu', '2. dua', 'tiga', 'A\tB', 'x\ty z', 'p\tq', 'PIHAK PERTAMA', 'N1', 'NIP. NIP1', 'Saksi', 'N2']);
    assert.equal((isi.match(/NIP\./g) || []).length, 1);
  });
});

// ---------------------------------------------------------------------------
// Dokumen.gs dengan tiruan di memori
// ---------------------------------------------------------------------------

function dunia(opsi) {
  opsi = opsi || {};
  const db = {
    PEMINJAMAN: [{
      id: 'PJM-000001', kode_tiket: 'SPK-2612-ABCDE', status: opsi.status || 'Disetujui',
      skema: 'skema' in opsi ? opsi.skema : SKEMA.PINJAM_PAKAI,
      instansi_peminjam: 'CONTOH Instansi Peminjam', nama_pj: 'CONTOH Nama Penanggung Jawab', jabatan_pj: 'CONTOH Jabatan', nip_pj: '',
      keperluan: 'CONTOH keperluan', jenis_kejadian: 'Karhutla', lokasi_penggunaan: 'CONTOH Desa Lokasi', kecamatan: 'Gambut',
      tanggal_mulai: '2026-12-20', tanggal_selesai: '2026-12-29'
    }],
    PINJAM_ITEM: [
      { id: 'ITM-000001', pinjam_id: 'PJM-000001', aset_id: 'AST-000001', nama_barang: 'CONTOH Pompa | jinjing', satuan: 'unit',
        jumlah_diminta: 2, jumlah_disetujui: 2, jumlah_serah: 0, kondisi_serah: '', jumlah_kembali: opsi.kembali || 0,
        kondisi_kembali: '', jumlah_rusak: 0, jumlah_hilang: 0 },
      { id: 'ITM-000009', pinjam_id: 'PJM-000002', aset_id: 'AST-000001', nama_barang: 'CONTOH barang peminjaman lain', satuan: 'unit',
        jumlah_diminta: 1, jumlah_disetujui: 1, jumlah_serah: 0, jumlah_kembali: 0, jumlah_rusak: 0, jumlah_hilang: 0 }
    ],
    ASET: [{ id: 'AST-000001', nama_barang: 'CONTOH Pompa | jinjing', merk: 'CONTOH Merk', tipe: 'T-9', kondisi: 'Baik' }],
    DOKUMEN: (opsi.dokumen || []).map((d) => Object.assign({}, d))
  };
  const pengaturan = Object.assign({ NAMA_KEPALA_PELAKSANA: 'CONTOH Nama Kepala Pelaksana' }, opsi.pengaturan);
  const catatan = { kunci: 0, sisipDalamKunci: [], ubahDalamKunci: [], docs: [], pindah: [], sampah: [], log: [], docsGagal: !!opsi.docsGagal, email: 'email' in opsi ? opsi.email : 'admin@contoh.test' };
  const salin = (r) => Object.assign({}, r);

  function buatDoc(nama) {
    if (catatan.docsGagal) throw new Error('CONTOH layanan Docs sedang gagal');
    const d = { id: 'doc-' + (catatan.docs.length + 1), nama, elemen: [], margin: {}, tutup: false };
    catatan.docs.push(d);
    const elemenTeks = (jenis, isi) => {
      const e = { jenis, teks: isi, rata: null, tebal: null };
      d.elemen.push(e);
      const p = {
        setAlignment(a) { e.rata = a; return p; },
        setBold(b) { e.tebal = b; return p; },
        setHeading(h) { e.heading = h; return p; },
        editAsText() { return p; }
      };
      return p;
    };
    const body = {
      appendParagraph: (t) => elemenTeks('paragraf', t),
      appendListItem: (t) => elemenTeks('butir', t),
      appendTable(rows) { const e = { jenis: 'tabel', rows }; d.elemen.push(e); return { setBorderWidth(n) { e.garis = n; } }; },
      setMarginTop(v) { d.margin.atas = v; return body; },
      setMarginBottom(v) { d.margin.bawah = v; return body; },
      setMarginLeft(v) { d.margin.kiri = v; return body; },
      setMarginRight(v) { d.margin.kanan = v; return body; },
      getText: () => d.elemen.map((e) => e.teks || '').join('\n')
    };
    return { getId: () => d.id, getUrl: () => 'https://docs.contoh.test/' + d.id, getBody: () => body, saveAndClose() { d.tutup = true; } };
  }

  const tiruan = Object.assign(tiruanUtilities(new Date('2026-12-19T02:00:00Z')), {
    Session: {
      getActiveUser: () => ({ getEmail: () => catatan.email }),
      getEffectiveUser: () => ({ getEmail: () => 'admin@contoh.test' })
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => '' }) },
    repoWithLock_(fn) { catatan.kunci++; try { return fn(); } finally { catatan.kunci--; } },
    repoGetAll_: (k) => db[k].map(salin),
    repoGetById_: (k, id) => { const r = db[k].filter((x) => x.id === id)[0]; return r ? salin(r) : null; },
    repoInsert_(k, obj) {
      const r = Object.assign({}, obj, { id: 'DOK-' + String(db[k].length + 1).padStart(6, '0'), dibuat: '2026-12-19T10:00:00' });
      db[k].push(r);
      catatan.sisipDalamKunci.push(catatan.kunci > 0);
      return salin(r);
    },
    repoUpdate_(k, id, patch) {
      const r = db[k].filter((x) => x.id === id)[0];
      Object.assign(r, patch);
      catatan.ubahDalamKunci.push(catatan.kunci > 0);
      return salin(r);
    },
    pengaturanGet_: (k, bawaan) => (pengaturan[k] ? pengaturan[k] : (bawaan == null ? '' : bawaan)),
    logAksi_: (...a) => { catatan.log.push(a); },
    getFolderId_: (k) => 'folder-' + k,
    DocumentApp: {
      ParagraphHeading: { NORMAL: 'NORMAL', HEADING1: 'HEADING1' },
      HorizontalAlignment: { LEFT: 'LEFT', CENTER: 'CENTER', RIGHT: 'RIGHT', JUSTIFY: 'JUSTIFY' },
      create: buatDoc
    },
    DriveApp: {
      getFolderById: (id) => ({ id }),
      getFileById: (id) => ({
        moveTo(folder) { catatan.pindah.push([id, folder.id]); },
        setTrashed(b) { if (b) catatan.sampah.push(id); }
      })
    },
    console: { log() {}, warn() {}, error() {} }
  });
  const G = muatGs(['Config.gs', 'DokumenTemplate.gs', 'Dokumen.gs'], tiruan);
  return { G, db, pengaturan, catatan };
}

describe('dokumenBuat: penolakan', () => {
  test('tanpa login admin ditolak dan tidak menulis apa pun', () => {
    const d = dunia({ email: '' });
    assert.throws(() => d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI'), /Akses ditolak/);
    assert.throws(() => d.G.dokumenList('PJM-000001'), /Akses ditolak/);
    assert.throws(() => d.G.dokumenBuatUlangBerkas('DOK-000001'), /Akses ditolak/);
    assert.equal(d.db.DOKUMEN.length, 0);
    assert.equal(d.catatan.docs.length, 0);
  });

  test('peminjaman tidak ada', () => {
    const d = dunia();
    assert.throws(() => d.G.dokumenBuat('PJM-999999', 'BAST'), /Peminjaman tidak ditemukan/);
  });

  test('jenis dokumen tidak dikenal', () => {
    const d = dunia();
    assert.throws(() => d.G.dokumenBuat('PJM-000001', 'KUITANSI'), /Jenis dokumen tidak dikenal/);
    assert.throws(() => d.G.dokumenBuat('PJM-000001', 'toString'), /Jenis dokumen tidak dikenal/);
    assert.equal(d.db.DOKUMEN.length, 0);
  });

  test('skema kosong ditolak', () => {
    const d = dunia({ skema: '' });
    assert.throws(() => d.G.dokumenBuat('PJM-000001', 'BAST'), /[Ss]kema.*belum ditetapkan/);
    assert.equal(d.db.DOKUMEN.length, 0);
  });

  test('jenis bukan milik skema ditolak dengan kalimat yang menyebut dokumen yang benar', () => {
    const d = dunia({ skema: SKEMA.PENEMPATAN });
    assert.throws(() => d.G.dokumenBuat('PJM-000001', 'BAST'), (e) => {
      memuatSemua(e.message, ['Berita Acara Serah Terima', 'Penempatan Dukungan Operasional', 'Berita Acara Penempatan',
        'Surat Pernyataan Penerima Dukungan', 'Berita Acara Pengembalian']);
      return true;
    });
    const p = dunia({ skema: SKEMA.PINJAM_PAKAI });
    assert.throws(() => p.G.dokumenBuat('PJM-000001', 'KESEPAKATAN_PENGGUNAAN_SEMENTARA'), /Perjanjian Pinjam Pakai, Berita Acara Serah Terima, Berita Acara Pengembalian/);
    assert.throws(() => p.G.dokumenBuat('PJM-000001', 'BA_PENEMPATAN'), /bukan dokumen skema Pinjam Pakai/);
    assert.equal(d.db.DOKUMEN.length + p.db.DOKUMEN.length, 0);
  });

  test('BAST dan BA penempatan ditolak sebelum Disetujui', () => {
    for (const status of ['Diajukan', 'Diverifikasi']) {
      const a = dunia({ status });
      assert.throws(() => a.G.dokumenBuat('PJM-000001', 'BAST'), /disetujui/i, status);
      const b = dunia({ status, skema: SKEMA.PENEMPATAN });
      assert.throws(() => b.G.dokumenBuat('PJM-000001', 'BA_PENEMPATAN'), /disetujui/i, status);
      assert.equal(a.db.DOKUMEN.length + b.db.DOKUMEN.length, 0);
    }
    for (const status of ['Disetujui', 'Diserahkan']) {
      assert.ok(dunia({ status }).G.dokumenBuat('PJM-000001', 'BAST').id, status);
      assert.ok(dunia({ status, skema: SKEMA.PENEMPATAN }).G.dokumenBuat('PJM-000001', 'BA_PENEMPATAN').id, status);
    }
  });

  test('status yang tidak dikenal tidak dianggap sudah disetujui', () => {
    const d = dunia({ status: 'Entah' });
    assert.throws(() => d.G.dokumenBuat('PJM-000001', 'BAST'), /disetujui/i);
    assert.equal(d.db.DOKUMEN.length, 0);
  });

  test('perjanjian boleh dibuat sejak Diverifikasi', () => {
    assert.ok(dunia({ status: 'Diverifikasi' }).G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI').nomor);
  });

  test('permohonan Ditolak atau Dibatalkan tidak diberi dokumen', () => {
    for (const status of ['Ditolak', 'Dibatalkan']) {
      const d = dunia({ status });
      assert.throws(() => d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI'), new RegExp(status));
      assert.equal(d.db.DOKUMEN.length, 0);
    }
  });

  test('BA pengembalian ditolak sebelum ada pengembalian yang dicatat', () => {
    const d = dunia({ status: 'Diserahkan' });
    assert.throws(() => d.G.dokumenBuat('PJM-000001', 'BA_PENGEMBALIAN'), /pengembalian/i);
    assert.equal(d.db.DOKUMEN.length, 0);
    const k = dunia({ status: 'Kembali Sebagian', kembali: 1 });
    assert.equal(k.G.dokumenBuat('PJM-000001', 'BA_PENGEMBALIAN').nomor, '300.2.1/001/BA-PGB/KL/BPBD/2026');
  });
});

describe('dokumenBuat: penomoran dan berkas', () => {
  test('dua panggilan berurutan mendapat nomor berbeda; yang lama tidak ditimpa', () => {
    const d = dunia();
    const a = polos(d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI'));
    const b = polos(d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI'));
    assert.equal(a.nomor, 'PPK/BPBD-BJR/001/XII/2026');
    assert.equal(b.nomor, 'PPK/BPBD-BJR/002/XII/2026');
    assert.notEqual(a.id, b.id);
    assert.notEqual(a.url, b.url);
    assert.equal(d.db.DOKUMEN.length, 2);
    assert.deepEqual(d.db.DOKUMEN.map((r) => r.nomor), [a.nomor, b.nomor]);
    assert.deepEqual(d.db.DOKUMEN.map((r) => r.file_url), [a.url, b.url]);
  });

  test('baris DOKUMEN disisipkan di dalam kunci, bertanggal hari ini, lengkap', () => {
    const d = dunia();
    const h = d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI');
    assert.deepEqual(d.catatan.sisipDalamKunci, [true]);
    assert.deepEqual(d.catatan.ubahDalamKunci, [true]);
    const r = d.db.DOKUMEN[0];
    assert.equal(r.pinjam_id, 'PJM-000001');
    assert.equal(r.jenis_dok, 'PERJANJIAN_PINJAM_PAKAI');
    assert.equal(r.tanggal, '2026-12-19');
    assert.equal(r.dibuat_oleh, 'admin@contoh.test');
    assert.equal(r.file_url, h.url);
    assert.equal(h.url, 'https://docs.contoh.test/doc-1');
    assert.equal(d.catatan.log.length, 1);
    assert.equal(d.catatan.log[0][1], 'DOKUMEN');
    assert.equal(d.catatan.log[0][2], r.id);
  });

  test('hanya nomor jenis dan tahun yang sama yang dihitung', () => {
    const d = dunia({ dokumen: [
      { id: 'DOK-000001', pinjam_id: 'PJM-000009', jenis_dok: 'PERJANJIAN_PINJAM_PAKAI', nomor: 'PPK/BPBD-BJR/077/XI/2025', tanggal: '2025-11-02', file_url: 'u' },
      { id: 'DOK-000002', pinjam_id: 'PJM-000009', jenis_dok: 'PERJANJIAN_PINJAM_PAKAI', nomor: 'PPK/BPBD-BJR/004/II/2026', tanggal: '2026-02-02', file_url: 'u' },
      { id: 'DOK-000003', pinjam_id: 'PJM-000009', jenis_dok: 'BAST', nomor: '300.2.1/031/BAST/KL/BPBD/2026', tanggal: '2026-03-02', file_url: 'u' },
      { id: 'DOK-000004', pinjam_id: 'PJM-000009', jenis_dok: 'BA_PENGEMBALIAN', nomor: '300.2.1/090/BAST/KL/BPBD/2026', tanggal: '2026-03-02', file_url: 'u' }
    ] });
    assert.equal(d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI').nomor, 'PPK/BPBD-BJR/005/XII/2026');
    assert.equal(d.G.dokumenBuat('PJM-000001', 'BAST').nomor, '300.2.1/032/BAST/KL/BPBD/2026');
  });

  test('format nomor dari PENGATURAN dipakai', () => {
    const d = dunia({ pengaturan: { FORMAT_NOMOR_BAST: '{seq}/BAST-CONTOH/{romawi}/{tahun}' } });
    assert.equal(d.G.dokumenBuat('PJM-000001', 'BAST').nomor, '001/BAST-CONTOH/XII/2026');
    assert.equal(d.G.dokumenBuat('PJM-000001', 'BAST').nomor, '002/BAST-CONTOH/XII/2026');
  });

  test('surat pernyataan tidak bernomor', () => {
    const d = dunia({ skema: SKEMA.PENEMPATAN });
    const h = d.G.dokumenBuat('PJM-000001', 'SURAT_PERNYATAAN');
    assert.equal(h.nomor, '');
    assert.equal(d.db.DOKUMEN[0].nomor, '');
    assert.ok(h.url);
  });

  test('Google Doc: di folder DOKUMEN, margin, judul tengah tebal, tabel lewat appendTable, ttd tabel 2 kolom', () => {
    const d = dunia();
    const h = d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI');
    assert.equal(d.catatan.docs.length, 1);
    const doc = d.catatan.docs[0];
    assert.deepEqual(d.catatan.pindah, [['doc-1', 'folder-DOKUMEN']]);
    assert.ok(doc.tutup, 'saveAndClose tidak dipanggil');
    assert.ok(doc.nama.includes('Perjanjian Pinjam Pakai'));
    assert.ok(doc.nama.includes('SPK-2612-ABCDE'));
    for (const sisi of ['atas', 'bawah', 'kiri', 'kanan']) assert.ok(doc.margin[sisi] >= 56 && doc.margin[sisi] <= 86, 'margin ' + sisi);
    const judul = doc.elemen.filter((e) => e.teks === 'PERJANJIAN PINJAM PAKAI BARANG MILIK DAERAH')[0];
    assert.equal(judul.rata, 'CENTER');
    assert.equal(judul.tebal, true);
    const biasa = doc.elemen.filter((e) => e.jenis === 'paragraf' && /^Pada hari ini/.test(e.teks))[0];
    assert.equal(biasa.tebal, false);
    assert.equal(biasa.rata, 'JUSTIFY');
    assert.ok(doc.elemen.some((e) => e.jenis === 'butir'));
    const tabel = doc.elemen.filter((e) => e.jenis === 'tabel');
    assert.equal(tabel.length, 2);
    assert.deepEqual(polos(tabel[0].rows), [
      ['No', 'Nama Barang', 'Merk/Tipe', 'Jumlah', 'Satuan', 'Kondisi'],
      ['1', 'CONTOH Pompa | jinjing', 'CONTOH Merk T-9', '2', 'unit', 'Baik']
    ]);
    assert.equal(tabel[1].garis, 0, 'tabel tanda tangan tanpa garis');
    const ttd = tabel[1].rows;
    assert.equal(ttd.length, 2);
    ttd.forEach((r) => assert.equal(r.length, 2));
    assert.match(ttd[0][0], /^PIHAK PERTAMA/);
    assert.match(ttd[0][1], /^PIHAK KEDUA/);
    assert.ok(ttd[0][1].includes('CONTOH Nama Penanggung Jawab'));
    assert.match(ttd[1][0], /^Mengetahui/);
    assert.equal(ttd[1][1], '');
    assert.ok(ttd[0][0].includes(TITIK), 'nama Pengelola Barang kosong harus titik-titik');
    const semuaTeks = doc.elemen.map((e) => (e.teks || '') + (e.rows ? JSON.stringify(e.rows) : '')).join('\n');
    assert.ok(semuaTeks.includes('Nomor: ' + h.nomor));
    assert.doesNotMatch(semuaTeks, /undefined|NaN|\u2014/);
  });

  test('BAST merujuk nomor perjanjian terbaru peminjaman itu', () => {
    const d = dunia();
    d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI');
    const p2 = d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI');
    d.G.dokumenBuat('PJM-000001', 'BAST');
    const isi = d.catatan.docs[2].elemen.map((e) => e.teks || '').join('\n');
    assert.ok(isi.includes('Perjanjian Pinjam Pakai Nomor ' + p2.nomor + ' tanggal 19 Desember 2026'));
  });

  test('BAST tanpa perjanjian terbit mencetak titik-titik untuk rujukan', () => {
    const d = dunia();
    d.G.dokumenBuat('PJM-000001', 'BAST');
    const isi = d.catatan.docs[0].elemen.map((e) => e.teks || '').join('\n');
    assert.ok(isi.includes('Perjanjian Pinjam Pakai Nomor ' + TITIK));
  });
});

describe('dokumenBuat: render gagal, lalu buat ulang berkas', () => {
  test('baris tetap ada dengan file_url kosong; pesan menyuruh tekan "Buat ulang berkas"', () => {
    const d = dunia({ docsGagal: true });
    assert.throws(() => d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI'), (e) => {
      memuatSemua(e.message, ['"Buat ulang berkas"', 'PPK/BPBD-BJR/001/XII/2026', 'DOK-000001']);
      return true;
    });
    assert.equal(d.db.DOKUMEN.length, 1);
    assert.equal(d.db.DOKUMEN[0].file_url, '');
    assert.equal(d.db.DOKUMEN[0].nomor, 'PPK/BPBD-BJR/001/XII/2026');

    // Nomor yang sudah tercatat tidak dipakai ulang oleh dokumen berikutnya.
    d.catatan.docsGagal = false;
    assert.equal(d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI').nomor, 'PPK/BPBD-BJR/002/XII/2026');

    const h = polos(d.G.dokumenBuatUlangBerkas('DOK-000001'));
    assert.equal(h.id, 'DOK-000001');
    assert.equal(h.nomor, 'PPK/BPBD-BJR/001/XII/2026');
    assert.ok(h.url);
    assert.equal(d.db.DOKUMEN.length, 2);
    assert.equal(d.db.DOKUMEN[0].file_url, h.url);
    const isi = d.catatan.docs[d.catatan.docs.length - 1].elemen.map((e) => e.teks || '').join('\n');
    assert.ok(isi.includes('Nomor: PPK/BPBD-BJR/001/XII/2026'));
  });

  test('gagal di tengah penulisan: berkas setengah jadi dibuang ke sampah', () => {
    const d = dunia();
    d.G.DocumentApp.HorizontalAlignment = null;
    assert.throws(() => d.G.dokumenBuat('PJM-000001', 'BAST'), /Buat ulang berkas/);
    assert.deepEqual(d.catatan.sampah, ['doc-1']);
    assert.equal(d.db.DOKUMEN[0].file_url, '');
  });

  test('buat ulang ditolak bila berkas sudah ada atau dokumen tidak ditemukan', () => {
    const d = dunia();
    const h = d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI');
    assert.throws(() => d.G.dokumenBuatUlangBerkas(h.id), /sudah ada/);
    assert.throws(() => d.G.dokumenBuatUlangBerkas('DOK-999999'), /Dokumen tidak ditemukan/);
    assert.equal(d.catatan.docs.length, 1);
  });

  test('buat ulang memakai tanggal baris, bukan tanggal hari ini', () => {
    const d = dunia({ dokumen: [
      { id: 'DOK-000001', pinjam_id: 'PJM-000001', jenis_dok: 'BAST', nomor: '300.2.1/003/BAST/KL/BPBD/2026', tanggal: '2026-12-01', file_url: '' }
    ] });
    d.G.dokumenBuatUlangBerkas('DOK-000001');
    const isi = d.catatan.docs[0].elemen.map((e) => e.teks || '').join('\n');
    assert.ok(isi.includes('Pada hari ini Selasa, tanggal satu bulan Desember'));
    assert.equal(d.db.DOKUMEN[0].tanggal, '2026-12-01');
  });
});

describe('Dokumen.gs tidak mengubah baris milik cache Repo', () => {
  test('baris PINJAM_ITEM dan DOKUMEN yang dikembalikan Repo tetap utuh', () => {
    const d = dunia();
    const itemCache = d.db.PINJAM_ITEM.map((r) => Object.assign({}, r));
    const dokCache = [];
    d.G.repoGetAll_ = (k) => (k === 'PINJAM_ITEM' ? itemCache : k === 'DOKUMEN' ? dokCache : d.db[k]);
    d.G.repoInsert_ = (k, obj) => { const r = Object.assign({ id: 'DOK-000001' }, obj); dokCache.push(r); return r; };
    d.G.repoUpdate_ = () => ({});
    d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI');
    d.G.dokumenList('PJM-000001');
    itemCache.forEach((r) => assert.ok(!('merk' in r) && !('kondisi' in r)));
    dokCache.forEach((r) => assert.ok(!('label' in r)));
  });
});

describe('dokumenList', () => {
  test('hanya dokumen peminjaman itu, dengan label jenis', () => {
    const d = dunia({ dokumen: [
      { id: 'DOK-000001', pinjam_id: 'PJM-000009', jenis_dok: 'BAST', nomor: '300.2.1/001/BAST/KL/BPBD/2026', tanggal: '2026-03-02', file_url: 'u' }
    ] });
    d.G.dokumenBuat('PJM-000001', 'PERJANJIAN_PINJAM_PAKAI');
    d.G.dokumenBuat('PJM-000001', 'BAST');
    const daftar = polos(d.G.dokumenList('PJM-000001'));
    assert.equal(daftar.length, 2);
    assert.deepEqual(daftar.map((x) => x.jenis_dok), ['PERJANJIAN_PINJAM_PAKAI', 'BAST']);
    assert.deepEqual(daftar.map((x) => x.label), ['Perjanjian Pinjam Pakai', 'Berita Acara Serah Terima']);
    assert.equal(daftar[1].nomor, '300.2.1/002/BAST/KL/BPBD/2026');
    assert.ok(daftar[0].file_url);
  });
});
