import {test} from 'node:test';
import assert from 'node:assert/strict';
import {perKecamatan, ringkas, urutkanTitik, potong, type Titik} from './ringkas.ts';

const t = (nama: string, kecamatan: string, total_unit: number): Titik => ({
	nama_lokasi: nama, jenis_lokasi: 'Gudang', kecamatan, lat: -3.4, lng: 114.8, total_unit,
});

test('jumlah per kecamatan dan urutan menurun', () => {
	const b = perKecamatan([t('a', 'Gambut', 2), t('b', 'Martapura', 5), t('c', 'Gambut', 4)]);
	assert.deepEqual(b.map((x) => [x.kecamatan, x.totalUnit]), [['Gambut', 6], ['Martapura', 5]]);
});

test('8 teratas ditambah Lainnya', () => {
	const titik = Array.from({length: 11}, (_, i) => t(`t${i}`, `K${i}`, i + 1));
	const b = perKecamatan(titik);
	assert.equal(b.length, 9);
	assert.equal(b[0].totalUnit, 11);
	assert.equal(b[8].kecamatan, 'Lainnya');
	assert.equal(b[8].totalUnit, 1 + 2 + 3);
	assert.equal(b[8].jumlahGabungan, 3);
});

test('tanpa titik', () => {
	assert.deepEqual(perKecamatan([]), []);
	assert.deepEqual(ringkas([]), {jumlahTitik: 0, totalUnit: 0, jumlahKecamatan: 0});
	assert.deepEqual(urutkanTitik([]), []);
});

test('tiga penghitung', () => {
	const r = ringkas([t('a', 'Gambut', 2), t('b', 'Martapura', 5), t('c', 'Gambut', 4)]);
	assert.deepEqual(r, {jumlahTitik: 3, totalUnit: 11, jumlahKecamatan: 2});
});

test('urutan titik terbesar dulu dan elipsis', () => {
	assert.deepEqual(urutkanTitik([t('a', 'X', 1), t('b', 'X', 9)]).map((x) => x.nama_lokasi), ['b', 'a']);
	assert.equal(potong('abcdefghij', 5), 'abcd\u2026');
});
