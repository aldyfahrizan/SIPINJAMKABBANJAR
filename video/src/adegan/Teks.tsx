// Teks adegan 2 sampai 5. Semua teks di atas peta berada di pelat kertas bergaris tepi.
import {useEffect, useState} from 'react';
import {Easing, Interactive, interpolate, staticFile, useCurrentFrame, useDelayRender} from 'remotion';
import {perKecamatan, ringkas, type Titik} from '../data/ringkas';
import {HURUF, W} from '../tema';
import {LabelGudang} from './LabelGudang';

export const KeteranganWilayah: React.FC = () => {
	const frame = useCurrentFrame();
	return (
		<Interactive.Div
			name="Keterangan wilayah"
			style={{
				position: 'absolute',
				left: 72,
				bottom: 72,
				padding: '20px 28px',
				backgroundColor: W.kertas,
				border: `2px solid ${W.garis}`,
				fontFamily: HURUF,
				color: W.tinta,
				opacity: interpolate(frame, [16, 32, 220, 240], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
			}}
		>
			<div style={{fontSize: 22, fontWeight: 600, color: W.tinta2}}>Kalimantan Selatan</div>
			<div style={{fontSize: 44, fontWeight: 700, lineHeight: 1.2}}>Kabupaten Banjar, 20 kecamatan</div>
		</Interactive.Div>
	);
};

const Penghitung: React.FC<{label: string; nilai: number | null}> = ({label, nilai}) => (
	<div style={{borderTop: `2px solid ${W.garis}`, padding: '16px 0 18px'}}>
		<div style={{fontSize: 24, fontWeight: 600, color: W.tinta2}}>{label}</div>
		<div style={{fontSize: 72, fontWeight: 700, color: W.tinta, lineHeight: 1.05, fontVariantNumeric: 'tabular-nums'}}>
			{/* Kosong sampai titik pertama muncul: tidak ada angka 0 sementara di atas peta. */}
			{nilai === null ? '\u00A0' : nilai}
		</div>
	</div>
);

// Panel samping: dihitung dari titik yang sudah muncul.
export const PanelHitung: React.FC<{terlihat: Titik[]}> = ({terlihat}) => {
	const frame = useCurrentFrame();
	const r = ringkas(terlihat);
	const mulai = terlihat.length > 0;
	return (
		<Interactive.Div
			name="Panel penghitung"
			style={{
				position: 'absolute',
				right: 48,
				top: 140,
				width: 400,
				padding: '24px 32px 8px',
				backgroundColor: W.kertas,
				border: `2px solid ${W.garis}`,
				fontFamily: HURUF,
				// Latar pekat sejak awal, dibuka dari atas; isi memudar sesudahnya (tidak ada panel hantu).
				clipPath: `inset(0 0 ${interpolate(frame, [0, 12], [100, 0], {easing: Easing.out(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}% 0)`,
			}}
		>
			<div style={{opacity: interpolate(frame, [8, 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}}>
			<div style={{fontSize: 28, fontWeight: 700, color: W.tinta, paddingBottom: 16}}>Sebaran unit bantuan</div>
			<Penghitung label="Titik penempatan" nilai={mulai ? r.jumlahTitik : null} />
			<Penghitung label="Total unit bantuan" nilai={mulai ? r.totalUnit : null} />
			<Penghitung label="Kecamatan terjangkau" nilai={mulai ? r.jumlahKecamatan : null} />
			</div>
		</Interactive.Div>
	);
};

export const PanelBatang: React.FC<{titik: Titik[]}> = ({titik}) => {
	const frame = useCurrentFrame();
	const baris = perKecamatan(titik, 8);
	// Skala hanya dari kecamatan bernama; baris "Lainnya" tampil sebagai teks saja.
	const maks = Math.max(1, ...baris.filter((b) => !b.lainnya).map((b) => b.totalUnit));
	const tumbuh = interpolate(frame, [8, 50], [0, 1], {
		easing: Easing.out(Easing.cubic),
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
	});
	// Latar pelat pekat sejak frame pertama, dibuka dari atas; hanya isinya yang memudar masuk.
	const buka = interpolate(frame, [0, 14], [100, 0], {easing: Easing.out(Easing.cubic), extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const isi = interpolate(frame, [4, 14], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const LEBAR_BATANG = 560;
	return (
		<Interactive.Div
			name="Panel per kecamatan"
			style={{
				position: 'absolute',
				left: 96,
				top: 150,
				padding: '32px 40px 28px',
				backgroundColor: W.kertas,
				border: `2px solid ${W.garis}`,
				fontFamily: HURUF,
				color: W.tinta,
				clipPath: `inset(0 0 ${buka}% 0)`,
			}}
		>
			<div style={{opacity: isi}}>
				<div style={{fontSize: 40, fontWeight: 700}}>Total unit bantuan per kecamatan</div>
				<div style={{fontSize: 24, color: W.tinta2, marginBottom: 20}}>
					Diurutkan dari terbanyak{baris.some((b) => b.lainnya) ? '; 8 teratas, sisanya digabung' : ''}
				</div>
				{baris.map((b, i) => {
					const t = Math.min(1, Math.max(0, tumbuh * 1.6 - i * 0.07));
					return (
						<div key={b.kecamatan} style={{display: 'flex', alignItems: 'center', height: 64, gap: 20}}>
							<div style={{width: 300, fontSize: 26, fontWeight: b.lainnya ? 400 : 600, color: b.lainnya ? W.tinta2 : W.tinta, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
								{b.lainnya ? `Lainnya (${b.jumlahGabungan} kecamatan)` : b.kecamatan}
							</div>
							<div style={{width: LEBAR_BATANG + 150, height: 36, display: 'flex', alignItems: 'center', borderLeft: `2px solid ${b.lainnya ? 'transparent' : W.tinta}`}}>
								{b.lainnya ? null : (
									<div style={{height: '100%', width: (b.totalUnit / maks) * LEBAR_BATANG * t, backgroundColor: W.aksen}} />
								)}
								<div style={{marginLeft: b.lainnya ? 0 : 14, fontSize: 26, fontWeight: b.lainnya ? 400 : 600, color: b.lainnya ? W.tinta2 : W.tinta, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', opacity: b.lainnya ? 1 : Math.min(1, t * 3)}}>
									{b.totalUnit} unit
								</div>
							</div>
						</div>
					);
				})}
			</div>
		</Interactive.Div>
	);
};

export const BelumAdaTitik: React.FC = () => {
	const frame = useCurrentFrame();
	return (
		<Interactive.Div
			name="Pesan belum ada titik"
			style={{
				position: 'absolute',
				left: 72,
				bottom: 72,
				padding: '24px 32px',
				backgroundColor: W.kertas,
				border: `2px solid ${W.garis}`,
				fontFamily: HURUF,
				color: W.tinta,
				opacity: interpolate(frame, [0, 20], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
			}}
		>
			<div style={{fontSize: 48, fontWeight: 700}}>Belum ada titik penempatan</div>
			<div style={{fontSize: 26, color: W.tinta2}}>Peta akan terisi setelah data penempatan tercatat.</div>
		</Interactive.Div>
	);
};

const tanggalIndonesia = (iso: string) => {
	const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	if (!m) return iso;
	return `${Number(m[3])} ${bulan[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
};

// Siluet statis Kabupaten Banjar untuk penutup: batas kecamatan, garis kabupaten, dan titik tanpa angka.
const BBOX_BANJAR = [114.49, -3.74, 115.61, -2.82] as const;
const Siluet: React.FC<{titik: Titik[]; lebar: number}> = ({titik, lebar}) => {
	const {delayRender, continueRender, cancelRender} = useDelayRender();
	const [handle] = useState(() => delayRender('Memuat siluet Banjar'));
	const [geo, setGeo] = useState<{kab: GeoJSON.FeatureCollection; kec: GeoJSON.FeatureCollection} | null>(null);
	useEffect(() => {
		Promise.all(['data/banjar-kabupaten.geojson', 'data/banjar-kecamatan.geojson'].map((j) => fetch(staticFile(j)).then((r) => {
			if (!r.ok) throw new Error(`Gagal memuat ${j}: ${r.status}`);
			return r.json();
		})))
			.then(([kab, kec]) => {
				setGeo({kab, kec});
				continueRender(handle);
			})
			.catch((e) => cancelRender(e));
	}, [cancelRender, continueRender, handle]);
	const [b, sl, t, u] = BBOX_BANJAR;
	const kx = Math.cos((((sl + u) / 2) * Math.PI) / 180);
	const skala = lebar / ((t - b) * kx);
	const tinggi = (u - sl) * skala;
	const xy = (p: GeoJSON.Position) => `${((p[0] - b) * kx * skala).toFixed(1)},${((u - p[1]) * skala).toFixed(1)}`;
	const jalur = (fc: GeoJSON.FeatureCollection) =>
		fc.features.map((f) => {
			const g = f.geometry;
			const pol = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
			return pol.flatMap((cincin) => cincin.map((c) => `M${c.map(xy).join('L')}Z`)).join('');
		}).join('');
	if (!geo) return null;
	return (
		<svg width={lebar} height={tinggi} viewBox={`0 0 ${lebar} ${tinggi}`}>
			<path d={jalur(geo.kab)} fill={W.bidang} stroke="none" />
			<path d={jalur(geo.kec)} fill="none" stroke={W.garis} strokeWidth={1.5} />
			<path d={jalur(geo.kab)} fill="none" stroke={W.tinta2} strokeWidth={3} strokeLinejoin="round" />
			{titik.map((p, i) => {
				const [x, y] = xy([p.lng, p.lat]).split(',').map(Number);
				return <circle key={i} cx={x} cy={y} r={7} fill={W.aksen} stroke={W.kertas} strokeWidth={2} />;
			})}
		</svg>
	);
};

export const Penutup: React.FC<{tanggal: string; alamat: string; contoh: boolean; titik: Titik[]}> = ({tanggal, alamat, contoh, titik}) => {
	const frame = useCurrentFrame();
	const kk = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
	// Di data contoh alamat portal belum diketahui: tampilkan penanda verifikasi, bukan alamat karangan.
	const teksAlamat = alamat.trim() !== '' ? alamat.trim() : contoh ? '[VERIFIKASI: alamat portal]' : '';
	return (
		<>
			<div style={{position: 'absolute', left: 1060, top: 0, bottom: 0, display: 'flex', alignItems: 'center', opacity: interpolate(frame, [10, 40], [0, 0.9], kk)}}>
				<Siluet titik={titik} lebar={720} />
			</div>
			<div style={{position: 'absolute', left: 160, top: 0, bottom: 0, width: 860, display: 'flex', flexDirection: 'column', justifyContent: 'center', fontFamily: HURUF}}>
				<Interactive.Div
					name="Ajakan penutup"
					style={{fontSize: 72, fontWeight: 700, lineHeight: 1.15, color: W.tinta, opacity: interpolate(frame, [20, 40], [0, 1], kk)}}
				>
					Ajukan pinjam pakai peralatan lewat portal SIPAKAT
				</Interactive.Div>
				{teksAlamat !== '' ? (
					<Interactive.Div name="Alamat portal" style={{marginTop: 40, opacity: interpolate(frame, [34, 52], [0, 1], kk)}}>
						<LabelGudang tepi={W.aksen} isi={W.kertas} tebal={3}>
							<div style={{padding: '10px 30px 10px 20px', fontSize: 40, fontWeight: 600, color: W.aksen, maxWidth: 840, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
								{teksAlamat}
							</div>
						</LabelGudang>
					</Interactive.Div>
				) : null}
				<Interactive.Div
					name="Tanggal data"
					style={{marginTop: 40, fontSize: 34, fontWeight: 600, color: W.tinta, fontVariantNumeric: 'tabular-nums', opacity: interpolate(frame, [44, 62], [0, 1], kk)}}
				>
					Data per {tanggalIndonesia(tanggal)}
				</Interactive.Div>
				<Interactive.Div
					name="Catatan cakupan"
					style={{marginTop: 12, fontSize: 30, color: W.tinta2, opacity: interpolate(frame, [50, 68], [0, 1], kk)}}
				>
					Hanya jumlah unit bantuan yang ditampilkan.
				</Interactive.Div>
			</div>
		</>
	);
};
