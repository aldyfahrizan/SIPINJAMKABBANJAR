'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { muatGs } = require('./helpers/muatGs.js');

const g = muatGs(['Config.gs', 'Stok.gs']);
// Objek dari konteks vm punya prototipe lain; samakan dulu sebelum deepStrictEqual.
const polos = (x) => JSON.parse(JSON.stringify(x));

function aset(id, tambahan) {
  return Object.assign({
    id, nama_barang: 'Barang ' + id, jumlah: 10, kondisi: 'Baik', dapat_dipinjam: true,
    kritis_karhutla: false, cadangan_siaga: 0
  }, tambahan || {});
}
function pinjam(id, status, mulai, selesai) {
  return { id, status, tanggal_mulai: mulai, tanggal_selesai: selesai };
}
function item(pinjamId, asetId, tambahan) {
  return Object.assign({ pinjam_id: pinjamId, aset_id: asetId }, tambahan || {});
}

test('stokJumlahLayak: hanya kondisi layak dan dapat dipinjam', () => {
  const kasus = [
    [{ jumlah: 10, kondisi: 'Baik', dapat_dipinjam: true }, 10],
    [{ jumlah: '7', kondisi: 'Rusak Ringan', dapat_dipinjam: 'TRUE' }, 7],
    [{ jumlah: 10, kondisi: 'Rusak Berat', dapat_dipinjam: true }, 0],
    [{ jumlah: 10, kondisi: 'Hilang', dapat_dipinjam: true }, 0],
    [{ jumlah: 10, kondisi: 'Baik', dapat_dipinjam: false }, 0],
    [{ jumlah: 10, kondisi: 'Baik', dapat_dipinjam: 'FALSE' }, 0],
    [{ jumlah: 10, kondisi: 'Baik', dapat_dipinjam: '' }, 0],
    [{ jumlah: '', kondisi: 'Baik', dapat_dipinjam: true }, 0],
    [{ jumlah: -3, kondisi: 'Baik', dapat_dipinjam: true }, 0],
    [{ jumlah: 'abc', kondisi: 'Baik', dapat_dipinjam: true }, 0],
    [null, 0]
  ];
  for (const [a, harap] of kasus) {
    assert.equal(g.stokJumlahLayak(a), harap, JSON.stringify(a));
  }
});

test('stokTahanan: per status', () => {
  const kasus = [
    ['Diajukan', { jumlah_diminta: 5, jumlah_disetujui: 5 }, 0],
    ['Diverifikasi', { jumlah_disetujui: 5 }, 0],
    ['Disetujui', { jumlah_disetujui: 4, jumlah_serah: '' }, 4],
    ['Disetujui', { jumlah_disetujui: '3' }, 3],
    ['Disetujui', { jumlah_disetujui: '' }, 0],
    ['Diserahkan', { jumlah_disetujui: 5, jumlah_serah: 4, jumlah_kembali: '', jumlah_hilang: '' }, 4],
    ['Kembali Sebagian', { jumlah_serah: 4, jumlah_kembali: 1, jumlah_hilang: 0 }, 3],
    ['Kembali Sebagian', { jumlah_serah: '4', jumlah_kembali: '1', jumlah_hilang: '2' }, 1],
    ['Kembali Sebagian', { jumlah_serah: 2, jumlah_kembali: 2, jumlah_hilang: 1 }, 0],
    ['Selesai', { jumlah_serah: 4, jumlah_kembali: 0 }, 0],
    ['Ditolak', { jumlah_disetujui: 4 }, 0],
    ['Dibatalkan', { jumlah_disetujui: 4 }, 0]
  ];
  for (const [status, it, harap] of kasus) {
    assert.equal(g.stokTahanan({ status }, it), harap, status + ' ' + JSON.stringify(it));
  }
});

test('stokJendela: tanggal biasa, terlambat, dan kosong', () => {
  const kasus = [
    ['Disetujui', '2026-12-20', '2026-12-25', '2026-12-19', '2026-12-20', '2026-12-25'],
    // Disetujui yang lewat tanggal tidak dianggap terlambat (barang belum keluar).
    ['Disetujui', '2026-12-01', '2026-12-05', '2026-12-19', '2026-12-01', '2026-12-05'],
    // Tepat jatuh tempo belum terlambat.
    ['Diserahkan', '2026-12-01', '2026-12-19', '2026-12-19', '2026-12-01', '2026-12-19'],
    ['Diserahkan', '2026-12-01', '2026-12-18', '2026-12-19', '2026-12-01', '9999-12-31'],
    ['Kembali Sebagian', '2026-12-01', '2026-12-05', '2026-12-19', '2026-12-01', '9999-12-31'],
    ['Diserahkan', '', '', '2026-12-19', '0000-01-01', '9999-12-31'],
    ['Disetujui', '', '2026-12-25', '2026-12-19', '0000-01-01', '2026-12-25'],
    ['Disetujui', '2026-12-20', '', '2026-12-19', '2026-12-20', '9999-12-31'],
    // Tanggal yang bukan yyyy-MM-dd diperlakukan seperti kosong (sisi aman).
    ['Disetujui', '20/12/2026', 'besok', '2026-12-19', '0000-01-01', '9999-12-31'],
    // Tanpa hariIni tidak ada perpanjangan jendela.
    ['Diserahkan', '2026-12-01', '2026-12-05', '', '2026-12-01', '2026-12-05']
  ];
  for (const [status, mulai, selesai, hariIni, hMulai, hSelesai] of kasus) {
    assert.deepEqual(polos(g.stokJendela(pinjam('P', status, mulai, selesai), hariIni)),
      { mulai: hMulai, selesai: hSelesai }, [status, mulai, selesai, hariIni].join('|'));
  }
});

test('stokTersediaPeriode: tepi irisan periode (tanggal bersentuhan = beririsan)', () => {
  const asetList = [aset('A1')];
  const pinjamList = [pinjam('P1', 'Disetujui', '2026-12-10', '2026-12-15')];
  const itemList = [item('P1', 'A1', { jumlah_disetujui: 4 })];
  const kasus = [
    ['2026-12-01', '2026-12-09', 0],
    ['2026-12-01', '2026-12-10', 4],
    ['2026-12-12', '2026-12-13', 4],
    ['2026-12-10', '2026-12-15', 4],
    ['2026-12-01', '2026-12-31', 4],
    ['2026-12-15', '2026-12-20', 4],
    ['2026-12-16', '2026-12-20', 0]
  ];
  for (const [mulai, selesai, terpakai] of kasus) {
    const h = g.stokTersediaPeriode(asetList, pinjamList, itemList, mulai, selesai, { hariIni: '2026-12-01' });
    assert.deepEqual(polos(h.A1),
      { jumlah_layak: 10, terpakai, tersedia: 10 - terpakai, cadangan: 0, boleh_dipinjam: 10 - terpakai },
      mulai + '..' + selesai);
  }
});

test('stokTersediaPeriode: peminjaman terlambat menahan tanpa batas akhir', () => {
  const asetList = [aset('A1')];
  const pinjamList = [pinjam('P1', 'Diserahkan', '2026-11-01', '2026-11-05')];
  const itemList = [item('P1', 'A1', { jumlah_disetujui: 3, jumlah_serah: 3 })];
  const jauh = g.stokTersediaPeriode(asetList, pinjamList, itemList, '2027-06-01', '2027-06-10', { hariIni: '2026-12-19' });
  assert.equal(jauh.A1.terpakai, 3);
  // Pada hari jatuh tempo belum terlambat: periode sesudahnya masih bebas.
  const tepat = g.stokTersediaPeriode(asetList, pinjamList, itemList, '2027-06-01', '2027-06-10', { hariIni: '2026-11-05' });
  assert.equal(tepat.A1.terpakai, 0);
});

test('stokTersediaPeriode: tanggal peminjaman kosong menahan sepanjang waktu', () => {
  const h = g.stokTersediaPeriode([aset('A1')], [pinjam('P1', 'Disetujui', '', '')],
    [item('P1', 'A1', { jumlah_disetujui: 2 })], '2030-01-01', '2030-01-02', { hariIni: '2026-12-19' });
  assert.equal(h.A1.terpakai, 2);
});

test('stokTersediaPeriode: kembali sebagian melepas stok, unit hilang berhenti menahan', () => {
  const asetList = [aset('A1')];
  const pinjamList = [pinjam('P1', 'Kembali Sebagian', '2026-12-10', '2026-12-25')];
  const kasus = [
    [{ jumlah_serah: 6, jumlah_kembali: 0, jumlah_hilang: 0 }, 6],
    [{ jumlah_serah: 6, jumlah_kembali: 2, jumlah_hilang: 0 }, 4],
    [{ jumlah_serah: 6, jumlah_kembali: 2, jumlah_hilang: 1 }, 3],
    [{ jumlah_serah: 6, jumlah_kembali: 5, jumlah_hilang: 1 }, 0]
  ];
  for (const [it, terpakai] of kasus) {
    const h = g.stokTersediaPeriode(asetList, pinjamList, [item('P1', 'A1', it)],
      '2026-12-12', '2026-12-13', { hariIni: '2026-12-12' });
    assert.equal(h.A1.terpakai, terpakai, JSON.stringify(it));
    assert.equal(h.A1.tersedia, 10 - terpakai);
  }
});

test('stokTersediaPeriode: status yang tidak menahan diabaikan, beberapa peminjaman dijumlah', () => {
  const asetList = [aset('A1'), aset('A2', { jumlah: 3 })];
  const pinjamList = [
    pinjam('P1', 'Diajukan', '2026-12-10', '2026-12-15'),
    pinjam('P2', 'Disetujui', '2026-12-10', '2026-12-15'),
    pinjam('P3', 'Diserahkan', '2026-12-14', '2026-12-20'),
    pinjam('P4', 'Selesai', '2026-12-10', '2026-12-15'),
    pinjam('P5', 'Ditolak', '2026-12-10', '2026-12-15'),
    pinjam('P6', 'Dibatalkan', '2026-12-10', '2026-12-15')
  ];
  const itemList = [
    item('P1', 'A1', { jumlah_diminta: 9, jumlah_disetujui: 9 }),
    item('P2', 'A1', { jumlah_disetujui: '2' }),
    item('P3', 'A1', { jumlah_disetujui: 3, jumlah_serah: 3, jumlah_kembali: '' }),
    item('P4', 'A1', { jumlah_disetujui: 9, jumlah_serah: 9, jumlah_kembali: 9 }),
    item('P5', 'A1', { jumlah_disetujui: 9 }),
    item('P6', 'A1', { jumlah_disetujui: 9 }),
    item('P-TIDAK-ADA', 'A1', { jumlah_disetujui: 9 }),
    item('P2', 'A2', { jumlah_disetujui: 5 })
  ];
  const h = g.stokTersediaPeriode(asetList, pinjamList, itemList, '2026-12-14', '2026-12-14', { hariIni: '2026-12-14' });
  assert.equal(h.A1.terpakai, 5);
  assert.equal(h.A1.tersedia, 5);
  // tersedia tidak pernah negatif
  assert.equal(h.A2.terpakai, 5);
  assert.equal(h.A2.tersedia, 0);
  assert.equal(h.A2.boleh_dipinjam, 0);
});

test('stokTersediaPeriode: kecualiPinjamId mengeluarkan peminjaman itu', () => {
  const asetList = [aset('A1')];
  const pinjamList = [pinjam('P1', 'Disetujui', '2026-12-10', '2026-12-15'), pinjam('P2', 'Diserahkan', '2026-12-10', '2026-12-15')];
  const itemList = [item('P1', 'A1', { jumlah_disetujui: 4 }), item('P2', 'A1', { jumlah_serah: 3 })];
  const arg = [asetList, pinjamList, itemList, '2026-12-10', '2026-12-15'];
  assert.equal(g.stokTersediaPeriode(...arg, { hariIni: '2026-12-10' }).A1.terpakai, 7);
  assert.equal(g.stokTersediaPeriode(...arg, { hariIni: '2026-12-10', kecualiPinjamId: 'P1' }).A1.terpakai, 3);
  assert.equal(g.stokTersediaPeriode(...arg, { hariIni: '2026-12-10', kecualiPinjamId: 'P2' }).A1.terpakai, 4);
  // opsi boleh tidak diberikan
  assert.equal(g.stokTersediaPeriode(...arg).A1.terpakai, 7);
});

test('stokTersediaPeriode: cadangan hanya saat siaga aktif dan hanya untuk aset kritis', () => {
  const asetList = [
    aset('K', { kritis_karhutla: 'TRUE', cadangan_siaga: '4' }),
    aset('B', { kritis_karhutla: false, cadangan_siaga: 4 }),
    aset('S', { kritis_karhutla: true, cadangan_siaga: 15 })
  ];
  const kasus = [
    ['Normal', 0, 10, 0, 10, 0, 10],
    ['', 0, 10, 0, 10, 0, 10],
    [undefined, 0, 10, 0, 10, 0, 10],
    ['Tidak Dikenal', 0, 10, 0, 10, 0, 10],
    ['Siaga Darurat', 4, 6, 0, 10, 15, 0],
    ['Tanggap Darurat', 4, 6, 0, 10, 15, 0]
  ];
  for (const [statusSiaga, cadK, bolehK, cadB, bolehB, cadS, bolehS] of kasus) {
    const h = g.stokTersediaPeriode(asetList, [], [], '2026-12-10', '2026-12-15', { hariIni: '2026-12-10', statusSiaga });
    assert.deepEqual([h.K.cadangan, h.K.boleh_dipinjam, h.B.cadangan, h.B.boleh_dipinjam, h.S.cadangan, h.S.boleh_dipinjam],
      [cadK, bolehK, cadB, bolehB, cadS, bolehS], String(statusSiaga));
    assert.equal(h.K.tersedia, 10);
  }
});

test('stokTersediaPeriode: aset tidak layak bernilai 0, kunci = id aset', () => {
  const h = g.stokTersediaPeriode(
    [aset('A1', { kondisi: 'Rusak Berat' }), aset('A2', { dapat_dipinjam: 'FALSE' })], [], [],
    '2026-12-10', '2026-12-15', {});
  assert.deepEqual(Object.keys(h), ['A1', 'A2']);
  assert.deepEqual(polos(h.A1), { jumlah_layak: 0, terpakai: 0, tersedia: 0, cadangan: 0, boleh_dipinjam: 0 });
  assert.equal(h.A2.boleh_dipinjam, 0);
});

test('stokValidasiItem: kode galat per keadaan', () => {
  const asetList = [
    aset('A1'),
    aset('RUSAK', { kondisi: 'Rusak Berat' }),
    aset('TUTUP', { dapat_dipinjam: false }),
    aset('K', { kritis_karhutla: true, cadangan_siaga: 4 })
  ];
  const pinjamList = [pinjam('P1', 'Disetujui', '2026-12-10', '2026-12-15')];
  const itemList = [item('P1', 'A1', { jumlah_disetujui: 4 })];
  const siaga = { hariIni: '2026-12-10', statusSiaga: 'Siaga Darurat' };
  const normal = { hariIni: '2026-12-10', statusSiaga: 'Normal' };
  const kasus = [
    [[{ aset_id: 'A1', jumlah: 6 }], normal, []],
    [[{ aset_id: 'A1', jumlah: 7 }], normal, [['A1', 'STOK_KURANG']]],
    [[{ aset_id: 'A1', jumlah: '6' }], normal, []],
    [[{ aset_id: 'X9', jumlah: 1 }], normal, [['X9', 'ASET_TIDAK_ADA']]],
    [[{ aset_id: 'RUSAK', jumlah: 1 }], normal, [['RUSAK', 'TIDAK_DAPAT_DIPINJAM']]],
    [[{ aset_id: 'TUTUP', jumlah: 1 }], normal, [['TUTUP', 'TIDAK_DAPAT_DIPINJAM']]],
    [[{ aset_id: 'K', jumlah: 10 }], normal, []],
    [[{ aset_id: 'K', jumlah: 6 }], siaga, []],
    [[{ aset_id: 'K', jumlah: 7 }], siaga, [['K', 'DI_BAWAH_CADANGAN']]],
    [[{ aset_id: 'K', jumlah: 11 }], siaga, [['K', 'STOK_KURANG']]],
    [[{ aset_id: 'K', jumlah: 7 }], Object.assign({ abaikanCadangan: true }, siaga), []],
    // abaikanCadangan tidak pernah meloloskan stok yang memang kurang
    [[{ aset_id: 'K', jumlah: 11 }], Object.assign({ abaikanCadangan: true }, siaga), [['K', 'STOK_KURANG']]],
    // baris berjumlah 0 atau kosong tidak diperiksa
    [[{ aset_id: 'X9', jumlah: 0 }, { aset_id: 'RUSAK', jumlah: '' }], normal, []],
    [[], normal, []],
    [[{ aset_id: 'A1', jumlah: 7 }, { aset_id: 'X9', jumlah: 1 }, { aset_id: 'K', jumlah: 2 }], normal,
      [['A1', 'STOK_KURANG'], ['X9', 'ASET_TIDAK_ADA']]]
  ];
  for (const [items, opsi, harap] of kasus) {
    const h = g.stokValidasiItem(items, asetList, pinjamList, itemList, '2026-12-12', '2026-12-13', opsi);
    assert.deepEqual(polos(h.galat).map((x) => [x.aset_id, x.kode]), harap, JSON.stringify([items, opsi]));
    assert.equal(h.ok, harap.length === 0);
    for (const x of h.galat) {
      assert.equal(typeof x.pesan, 'string');
      assert.ok(x.pesan.length > 10);
    }
  }
});

test('stokValidasiItem: baris aset ganda dijumlah dan menghasilkan satu galat per aset', () => {
  const asetList = [aset('A1')];
  const lolos = g.stokValidasiItem([{ aset_id: 'A1', jumlah: 5 }, { aset_id: 'A1', jumlah: '5' }],
    asetList, [], [], '2026-12-12', '2026-12-13', {});
  assert.equal(lolos.ok, true);
  const gagal = g.stokValidasiItem([{ aset_id: 'A1', jumlah: 6 }, { aset_id: 'A1', jumlah: 5 }],
    asetList, [], [], '2026-12-12', '2026-12-13', {});
  assert.equal(gagal.ok, false);
  assert.deepEqual(polos(gagal.galat).map((x) => [x.aset_id, x.kode]), [['A1', 'STOK_KURANG']]);
  assert.match(gagal.galat[0].pesan, /11/);
  assert.match(gagal.galat[0].pesan, /10/);
});

test('stokValidasiItem: kecualiPinjamId dipakai saat memeriksa ulang peminjaman sendiri', () => {
  const asetList = [aset('A1')];
  const pinjamList = [pinjam('P1', 'Disetujui', '2026-12-10', '2026-12-15')];
  const itemList = [item('P1', 'A1', { jumlah_disetujui: 8 })];
  const arg = [[{ aset_id: 'A1', jumlah: 8 }], asetList, pinjamList, itemList, '2026-12-10', '2026-12-20'];
  assert.equal(g.stokValidasiItem(...arg, { hariIni: '2026-12-10' }).ok, false);
  assert.equal(g.stokValidasiItem(...arg, { hariIni: '2026-12-10', kecualiPinjamId: 'P1' }).ok, true);
  assert.equal(g.stokValidasiItem(...arg).ok, false);
});

test('stokLabelPublik: ambang 0, batas, dan di atas batas', () => {
  const kasus = [
    [{ jumlah_layak: 10, boleh_dipinjam: 0 }, 'Tidak tersedia'],
    [{ jumlah_layak: 10, boleh_dipinjam: -1 }, 'Tidak tersedia'],
    [{ jumlah_layak: 10, boleh_dipinjam: 1 }, 'Terbatas'],
    [{ jumlah_layak: 10, boleh_dipinjam: 2 }, 'Terbatas'],
    [{ jumlah_layak: 10, boleh_dipinjam: 3 }, 'Tersedia'],
    [{ jumlah_layak: 11, boleh_dipinjam: 3 }, 'Terbatas'],
    [{ jumlah_layak: 11, boleh_dipinjam: 4 }, 'Tersedia'],
    [{ jumlah_layak: 1, boleh_dipinjam: 1 }, 'Terbatas'],
    [{ jumlah_layak: 3, boleh_dipinjam: 1 }, 'Terbatas'],
    [{ jumlah_layak: 3, boleh_dipinjam: 2 }, 'Tersedia'],
    [{ jumlah_layak: 0, boleh_dipinjam: 0 }, 'Tidak tersedia'],
    [{ jumlah_layak: '10', boleh_dipinjam: '3' }, 'Tersedia'],
    [{}, 'Tidak tersedia'],
    [undefined, 'Tidak tersedia'],
    [null, 'Tidak tersedia']
  ];
  for (const [info, harap] of kasus) {
    assert.equal(g.stokLabelPublik(info), harap, JSON.stringify(info));
  }
});

test('kesiapanKarhutla: hitungan total dan per aset', () => {
  const asetList = [
    aset('K1', { nama_barang: 'Pompa jinjing', jumlah: 10, kritis_karhutla: true, cadangan_siaga: 4 }),
    aset('K2', { nama_barang: 'Selang 1,5 inci', jumlah: '20', kritis_karhutla: 'TRUE', cadangan_siaga: '5' }),
    aset('K3', { nama_barang: 'Pompa jinjing rusak', jumlah: 2, kondisi: 'Rusak Berat', kritis_karhutla: true }),
    aset('B1', { nama_barang: 'Perahu karet', jumlah: 99 })
  ];
  const pinjamList = [
    pinjam('P1', 'Diserahkan', '2026-12-01', '2026-12-10'),
    pinjam('P2', 'Disetujui', '2026-12-18', '2026-12-25'),
    pinjam('P3', 'Disetujui', '2027-01-05', '2027-01-10'),
    pinjam('P4', 'Kembali Sebagian', '2026-12-15', '2026-12-30'),
    pinjam('P5', 'Diajukan', '2026-12-18', '2026-12-25')
  ];
  const itemList = [
    item('P1', 'K1', { jumlah_serah: 3 }),
    item('P2', 'K1', { jumlah_disetujui: 4 }),
    item('P3', 'K1', { jumlah_disetujui: 9 }),
    item('P4', 'K2', { jumlah_serah: 6, jumlah_kembali: 2, jumlah_hilang: 1 }),
    item('P5', 'K2', { jumlah_diminta: 9 }),
    item('P1', 'B1', { jumlah_serah: 50 })
  ];
  const h = polos(g.kesiapanKarhutla(asetList, pinjamList, itemList, '2026-12-19', 'Siaga Darurat'));
  assert.equal(h.status_siaga, 'Siaga Darurat');
  assert.equal(h.total_unit, 32);
  assert.equal(h.tidak_layak, 2);
  assert.equal(h.di_luar, 6);
  assert.equal(h.siap, 20);
  assert.equal(h.persen_siap, 63);
  assert.deepEqual(h.per_aset, [
    { aset_id: 'K1', nama_barang: 'Pompa jinjing', jumlah_layak: 10, di_luar: 3, tersedia: 3, cadangan: 4, kurang_dari_cadangan: true },
    { aset_id: 'K2', nama_barang: 'Selang 1,5 inci', jumlah_layak: 20, di_luar: 3, tersedia: 17, cadangan: 5, kurang_dari_cadangan: false },
    { aset_id: 'K3', nama_barang: 'Pompa jinjing rusak', jumlah_layak: 0, di_luar: 0, tersedia: 0, cadangan: 0, kurang_dari_cadangan: false }
  ]);
  assert.equal(h.peringatan.length, 1);
  assert.match(h.peringatan[0], /Pompa jinjing/);
  assert.match(h.peringatan[0], /cadangan siaga/);
});

test('kesiapanKarhutla: status Normal tidak memakai cadangan dan tidak memberi peringatan', () => {
  const asetList = [aset('K1', { jumlah: 4, kritis_karhutla: true, cadangan_siaga: 4 })];
  const pinjamList = [pinjam('P1', 'Diserahkan', '2026-12-01', '2026-12-30')];
  const itemList = [item('P1', 'K1', { jumlah_serah: 3 })];
  for (const status of ['Normal', '', undefined]) {
    const h = polos(g.kesiapanKarhutla(asetList, pinjamList, itemList, '2026-12-19', status));
    assert.equal(h.status_siaga, 'Normal');
    assert.equal(h.per_aset[0].cadangan, 0);
    assert.equal(h.per_aset[0].kurang_dari_cadangan, false);
    assert.deepEqual(h.peringatan, []);
    assert.equal(h.persen_siap, 25);
  }
  const siaga = g.kesiapanKarhutla(asetList, pinjamList, itemList, '2026-12-19', 'Tanggap Darurat');
  assert.equal(siaga.peringatan.length, 1);
});

test('kesiapanKarhutla: tanpa aset kritis semua nol', () => {
  const h = polos(g.kesiapanKarhutla([aset('B1')], [], [], '2026-12-19', 'Siaga Darurat'));
  assert.deepEqual(h, {
    status_siaga: 'Siaga Darurat', total_unit: 0, siap: 0, di_luar: 0, tidak_layak: 0, persen_siap: 0,
    per_aset: [], peringatan: []
  });
});

test('kesiapanKarhutla: Disetujui hanya mengurangi siap bila jendelanya mencakup hariIni', () => {
  const asetList = [aset('K1', { jumlah: 10, kritis_karhutla: true })];
  const itemList = [item('P1', 'K1', { jumlah_disetujui: 4 })];
  const kasus = [
    ['2026-12-19', '2026-12-19', 6],
    ['2026-12-10', '2026-12-19', 6],
    ['2026-12-19', '2026-12-25', 6],
    ['2026-12-20', '2026-12-25', 10],
    ['2026-12-10', '2026-12-18', 10],
    ['', '', 6]
  ];
  for (const [mulai, selesai, siap] of kasus) {
    const h = g.kesiapanKarhutla(asetList, [pinjam('P1', 'Disetujui', mulai, selesai)], itemList, '2026-12-19', 'Normal');
    assert.equal(h.siap, siap, mulai + '..' + selesai);
    assert.equal(h.di_luar, 0);
  }
});

test('kesiapanKarhutla: alat kritis yang tidak untuk dipinjam tetap dihitung siap; yang terlambat tetap di luar', () => {
  const asetList = [
    aset('K1', { jumlah: 5, kritis_karhutla: true, dapat_dipinjam: false }),
    aset('K2', { jumlah: 8, kritis_karhutla: true })
  ];
  const h = g.kesiapanKarhutla(asetList, [pinjam('P1', 'Diserahkan', '2026-11-01', '2026-11-05')],
    [item('P1', 'K2', { jumlah_serah: 8 })], '2026-12-19', 'Normal');
  assert.equal(h.total_unit, 13);
  assert.equal(h.siap, 5);
  assert.equal(h.di_luar, 8);
  assert.equal(h.tidak_layak, 0);
  assert.equal(h.per_aset[0].jumlah_layak, 5);
  assert.equal(h.persen_siap, 38);
});
