// Penanda titik (HTML di atas kanvas, posisi dari map.project() frame ini) dan label nama.
import {Easing, interpolate, useCurrentFrame} from 'remotion';
import type {Titik} from '../data/ringkas';
import {HURUF, W} from '../tema';
import {frameMunculTitik} from '../waktu';
import {tempatkanLabel, ujungPenunjuk, type Kotak} from './tata-label';
import type {Titik2D} from './PetaLatar';

const LEBAR_NAMA = 330;
const TINGGI_LABEL = 70;

let ukur: CanvasRenderingContext2D | null = null;
const lebarTeks = (teks: string, font: string) => {
	ukur ??= document.createElement('canvas').getContext('2d');
	if (!ukur) return teks.length * 12;
	ukur.font = font;
	return ukur.measureText(teks).width;
};

// Luas lingkaran sebanding total_unit (r ~ akar). 1 unit = r 13 px; dikecilkan seragam bila titik banyak
// (skala sama untuk semua titik, jadi perbandingan luas tetap benar).
// Jari-jari minimum 14 px agar lingkaran berangka tetap terbaca di gugus padat.
export const jariJari = (unit: number, n: number) =>
	Math.max(14, 13 * Math.max(0.6, Math.min(1, Math.sqrt(12 / Math.max(1, n)))) * Math.sqrt(Math.max(1, unit)));

// Nama label gabungan: sebut semua kecamatan anggotanya agar jumlah tidak tampak milik satu kecamatan.
const namaGabungan = (jumlah: number, kec: string[]) => {
	const u = [...new Set(kec)];
	if (u.length === 1) return `${jumlah} titik, ${u[0]}`;
	if (u.length === 2) return `${jumlah} titik, ${u[0]} dan ${u[1]}`;
	return `${jumlah} titik, ${u[0]} dan ${u.length - 1} kecamatan lain`;
};

export const Penanda: React.FC<{
	titik: Titik[];
	proyeksi: Titik2D[] | null;
	opasitasLabel: number;
	penghalang: Kotak[];
	layar: {w: number; h: number};
}> = ({titik, proyeksi, opasitasLabel, penghalang, layar}) => {
	const frame = useCurrentFrame();
	if (!proyeksi) return null;
	const n = titik.length;
	const muncul = titik.map((_, i) =>
		interpolate(frame, [frameMunculTitik(i, n), frameMunculTitik(i, n) + 14], [0, 1], {
			easing: Easing.out(Easing.cubic),
			extrapolateLeft: 'clamp',
			extrapolateRight: 'clamp',
		}),
	);
	const fontNama = `600 22px ${HURUF}`;
	const fontUnit = `400 20px ${HURUF}`;
	// Gabungkan titik yang lingkarannya saling bertumpuk di layar (jarak < r1 + r2 + 4 px) menjadi
	// satu lingkaran berisi jumlah total_unit anggotanya. Urut kepentingan, jadi titik terbesar jadi pusat.
	// Keanggotaan dihitung dari semua titik (bukan hanya yang sudah muncul) agar tidak melompat.
	// Diulang sampai stabil: gugus yang membesar karena gabungan bisa menimpa gugus lain.
	let kelompok: number[][] = titik.map((_, i) => [i]);
	const unitGugus = (a: number[]) => a.reduce((s, j) => s + titik[j].total_unit, 0);
	for (let ubah = true; ubah; ) {
		ubah = false;
		cari: for (let a = 0; a < kelompok.length; a++) {
			for (let b = a + 1; b < kelompok.length; b++) {
				const pa = proyeksi[kelompok[a][0]];
				const pb = proyeksi[kelompok[b][0]];
				if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < jariJari(unitGugus(kelompok[a]), n) + jariJari(unitGugus(kelompok[b]), n) + 4) {
					// Indeks kecil = total_unit lebih besar (titik sudah terurut), jadi tetap jadi pusat.
					kelompok[a] = [...kelompok[a], ...kelompok[b]].sort((x, y) => x - y);
					kelompok = kelompok.filter((_, i) => i !== b);
					ubah = true;
					break cari;
				}
			}
		}
	}
	const anggotaDari = new Map(kelompok.map((a) => [a[0], a]));
	const data = titik.map((t, i) => {
		const anggota = anggotaDari.get(i);
		if (!anggota) return null;
		const tampil = anggota.filter((j) => muncul[j] > 0);
		if (tampil.length === 0) return null;
		const unit = tampil.reduce((s, j) => s + titik[j].total_unit, 0);
		const p = proyeksi[i];
		const r = jariJari(unit, n);
		const nama = tampil.length > 1 ? namaGabungan(tampil.length, tampil.map((j) => titik[j].kecamatan)) : t.nama_lokasi;
		const w = Math.min(LEBAR_NAMA, Math.max(lebarTeks(nama, fontNama), lebarTeks(`${unit} unit`, fontUnit))) + 34;
		return {x: p.x, y: p.y, r, w, h: TINGGI_LABEL, unit, nama, gabung: tampil.length > 1};
	});
	// Label hanya tampil setelah penandanya tumbuh penuh, dan tanpa transparansi: pelat kertas selalu pekat.
	const label = opasitasLabel > 0
		? tempatkanLabel(
				data.map((d, i) => (d && muncul[i] >= 1 ? d : null)),
				// Penanda yang masih tumbuh tetap jadi penghalang.
				[...penghalang, ...data.flatMap((d, i) => (d && muncul[i] < 1 ? [{x: d.x - d.r, y: d.y - d.r, w: d.r * 2, h: d.r * 2}] : []))],
				{...layar, tepi: 16},
			)
		: data.map(() => null);
	return (
		<div style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
			<svg width={layar.w} height={layar.h} style={{position: 'absolute', inset: 0}}>
				{label.map((k, i) => {
					const d = data[i];
					if (!k || !d) return null;
					// Garis penunjuk bila label ditaruh jauh dari penandanya.
					const u = ujungPenunjuk(k, d.x, d.y);
					if (Math.hypot(u.x - d.x, u.y - d.y) < d.r + 16) return null;
					return <line key={`g${i}`} x1={d.x} y1={d.y} x2={u.x} y2={u.y} stroke={W.tinta2} strokeWidth={2} />;
				})}
			</svg>
			{/* Penanda kecil digambar dulu, yang besar di atas. */}
			{[...titik.keys()].reverse().map((i) => {
				const d = data[i];
				if (!d) return null;
				const s = muncul[i];
				return (
					<div
						key={`p${i}`}
						style={{
							position: 'absolute',
							left: d.x - d.r,
							top: d.y - d.r,
							width: d.r * 2,
							height: d.r * 2,
							borderRadius: '50%',
							background: W.aksen,
							border: `3px solid ${W.kertas}`,
							// Lingkaran gabungan diberi cincin tinta tipis agar terbaca sebagai beberapa titik.
							outline: d.gabung ? `2px solid ${W.tinta}` : 'none',
							boxSizing: 'border-box',
							scale: String(s),
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							color: '#FFFFFF',
							fontFamily: HURUF,
							fontWeight: 700,
							fontSize: Math.min(26, Math.max(13, d.r * 0.85)),
							fontVariantNumeric: 'tabular-nums',
						}}
					>
						{d.unit}
					</div>
				);
			})}
			{titik.map((_, i) => {
				const k = label[i];
				if (!k) return null;
				return (
					<div
						key={`l${i}`}
						style={{
							position: 'absolute',
							left: k.x,
							top: k.y,
							width: k.w,
							height: k.h,
							boxSizing: 'border-box',
							padding: '8px 14px',
							background: W.kertas,
							border: `2px solid ${W.garis}`,
							fontFamily: HURUF,
						}}
					>
						<div style={{fontSize: 22, fontWeight: 600, color: W.tinta, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.2}}>
							{data[i]?.nama}
						</div>
						<div style={{fontSize: 20, color: W.tinta2, fontVariantNumeric: 'tabular-nums', lineHeight: 1.3, whiteSpace: 'nowrap'}}>
							{data[i]?.unit} unit
						</div>
					</div>
				);
			})}
		</div>
	);
};
