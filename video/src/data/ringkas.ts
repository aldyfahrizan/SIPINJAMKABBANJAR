// Fungsi murni: ringkasan dari props.titik. Tanpa impor agar bisa dites langsung dengan node:test.
// Hanya memakai total_unit per titik; tidak ada jumlah per jenis peralatan.

export type Titik = {
	nama_lokasi: string;
	jenis_lokasi: string;
	kecamatan: string;
	lat: number;
	lng: number;
	total_unit: number;
};

export type Ringkasan = {
	jumlahTitik: number;
	totalUnit: number;
	jumlahKecamatan: number;
};

export type BarisKecamatan = {
	kecamatan: string;
	totalUnit: number;
	lainnya: boolean;
	// Jumlah kecamatan yang digabung (hanya untuk baris "Lainnya").
	jumlahGabungan: number;
};

const unitAman = (n: number): number => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0);

// Urutan tampil: total_unit terbesar dulu, lalu nama untuk hasil yang stabil.
export const urutkanTitik = (titik: readonly Titik[]): Titik[] =>
	[...titik].sort(
		(a, b) =>
			unitAman(b.total_unit) - unitAman(a.total_unit) ||
			a.nama_lokasi.localeCompare(b.nama_lokasi, 'id'),
	);

export const ringkas = (titik: readonly Titik[]): Ringkasan => {
	const kec = new Set<string>();
	let total = 0;
	for (const t of titik) {
		total += unitAman(t.total_unit);
		if (t.kecamatan) kec.add(t.kecamatan);
	}
	return {jumlahTitik: titik.length, totalUnit: total, jumlahKecamatan: kec.size};
};

export const perKecamatan = (titik: readonly Titik[], maks = 8): BarisKecamatan[] => {
	const jumlah = new Map<string, number>();
	for (const t of titik) {
		const k = t.kecamatan || 'Tanpa kecamatan';
		jumlah.set(k, (jumlah.get(k) ?? 0) + unitAman(t.total_unit));
	}
	const baris = [...jumlah.entries()]
		.map(([kecamatan, totalUnit]) => ({kecamatan, totalUnit, lainnya: false, jumlahGabungan: 1}))
		.sort((a, b) => b.totalUnit - a.totalUnit || a.kecamatan.localeCompare(b.kecamatan, 'id'));
	if (baris.length <= maks) return baris;
	const atas = baris.slice(0, maks);
	const sisa = baris.slice(maks);
	return [
		...atas,
		{
			kecamatan: 'Lainnya',
			totalUnit: sisa.reduce((s, b) => s + b.totalUnit, 0),
			lainnya: true,
			jumlahGabungan: sisa.length,
		},
	];
};

// Potong teks panjang dengan elipsis (cadangan bila CSS tidak memotong).
export const potong = (teks: string, maks: number): string =>
	teks.length <= maks ? teks : `${teks.slice(0, Math.max(1, maks - 1)).trimEnd()}\u2026`;
