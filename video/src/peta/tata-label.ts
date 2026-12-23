// Penempatan label tanpa tumpang tindih: rakus, urut kepentingan (total_unit terbesar dulu).
// Label yang tidak muat disembunyikan; angka unit tetap tampil di dalam penanda.
// Penanda adalah penghalang; garis penunjuk tidak boleh melintasi penanda lain.

export type Kotak = {x: number; y: number; w: number; h: number};
type P = {x: number; y: number; r: number; w: number; h: number};

const tabrak = (a: Kotak, b: Kotak) =>
	a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// Titik terdekat pada kotak dari (x, y): ujung garis penunjuk.
export const ujungPenunjuk = (k: Kotak, x: number, y: number) => ({
	x: Math.max(k.x, Math.min(x, k.x + k.w)),
	y: Math.max(k.y, Math.min(y, k.y + k.h)),
});

const jarakRuas = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => {
	const dx = bx - ax;
	const dy = by - ay;
	const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / Math.max(1e-6, dx * dx + dy * dy)));
	return Math.hypot(ax + t * dx - px, ay + t * dy - py);
};

const PANJANG_PENUNJUK_MAKS = 100;

export const tempatkanLabel = (
	penanda: Array<P | null>,
	penghalang: Kotak[],
	layar: {w: number; h: number; tepi: number},
): Array<Kotak | null> => {
	const terpakai: Kotak[] = [...penghalang];
	const ada = penanda.filter((p): p is P => p !== null);
	for (const p of ada) terpakai.push({x: p.x - p.r - 2, y: p.y - p.r - 2, w: p.r * 2 + 4, h: p.r * 2 + 4});
	const hasil: Array<Kotak | null> = penanda.map(() => null);
	// Lingkaran terbesar (r sebanding total_unit gugus) mendapat tempat lebih dulu.
	const urutan = [...penanda.keys()].filter((i) => penanda[i]).sort((a, b) => penanda[b]!.r - penanda[a]!.r || a - b);
	for (const i of urutan) {
		const p = penanda[i]!;
		const {w, h} = p;
		const calon: Kotak[] = [];
		// Dekat dulu (kanan, atas didahulukan), lalu agak jauh dengan garis penunjuk pendek.
		for (const jarak of [p.r + 8, p.r + 40, p.r + 76]) calon.push(
			{x: p.x + jarak, y: p.y - h / 2, w, h},
			{x: p.x + jarak, y: p.y - h + 8, w, h},
			{x: p.x + jarak, y: p.y - 8, w, h},
			{x: p.x - w / 2, y: p.y - jarak - h, w, h},
			{x: p.x + jarak * 0.7, y: p.y - jarak * 0.7 - h, w, h},
			{x: p.x - jarak - w, y: p.y - h / 2, w, h},
			{x: p.x - jarak - w, y: p.y - h + 8, w, h},
			{x: p.x - jarak - w, y: p.y - 8, w, h},
			{x: p.x - w / 2, y: p.y + jarak, w, h},
			{x: p.x + jarak * 0.7, y: p.y + jarak * 0.7, w, h},
			{x: p.x - jarak * 0.7 - w, y: p.y - jarak * 0.7 - h, w, h},
			{x: p.x - jarak * 0.7 - w, y: p.y + jarak * 0.7, w, h},
		);
		const pilih = calon.find((c) => {
			if (c.x < layar.tepi || c.y < layar.tepi || c.x + c.w > layar.w - layar.tepi || c.y + c.h > layar.h - layar.tepi) return false;
			if (terpakai.some((t) => tabrak(c, t))) return false;
			const u = ujungPenunjuk(c, p.x, p.y);
			const panjang = Math.hypot(u.x - p.x, u.y - p.y) - p.r;
			if (panjang > PANJANG_PENUNJUK_MAKS) return false;
			// Garis penunjuk tidak melintasi penanda lain.
			return !ada.some((q) => q !== p && jarakRuas(p.x, p.y, u.x, u.y, q.x, q.y) < q.r + 3);
		});
		if (pilih) terpakai.push({x: pilih.x - 6, y: pilih.y - 6, w: pilih.w + 12, h: pilih.h + 12});
		hasil[i] = pilih ?? null;
	}
	return hasil;
};
