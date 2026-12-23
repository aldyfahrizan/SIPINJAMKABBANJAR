// Kanvas MapLibre dengan medan 3D. Kamera dan cat diatur tiap frame, lalu menunggu 'idle'.
// Proyeksi titik dihitung SETELAH kamera frame ini dipasang, lalu overlay digambar dari hasil itu.
import {useEffect, useRef, useState} from 'react';
import {staticFile, useCurrentFrame, useDelayRender, useVideoConfig} from 'remotion';
import * as maplibregl from 'maplibre-gl';
import type {Map as PetaML} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {buatGaya, cincinTerbesar} from './gaya';
import {kameraUntuk, kemajuanBatas, opasitasBatas, opasitasIsi, opasitasKecamatan, PADDING} from '../waktu';
import {W} from '../tema';

const URL_PEKERJA = new URL('../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href;

export type Titik2D = {x: number; y: number};

const ambil = async (jalur: string) => {
	const r = await fetch(staticFile(jalur));
	if (!r.ok) throw new Error(`Gagal memuat ${jalur}: ${r.status}`);
	return r.json();
};

export const PetaLatar: React.FC<{
	lokasi: Array<[number, number]>;
	children: (proyeksi: Titik2D[] | null) => React.ReactNode;
}> = ({lokasi, children}) => {
	const wadah = useRef<HTMLDivElement>(null);
	const frame = useCurrentFrame();
	const {width, height} = useVideoConfig();
	const {delayRender, continueRender, cancelRender} = useDelayRender();
	const [peta, setPeta] = useState<PetaML | null>(null);
	const [muat] = useState(() => delayRender('Memuat peta'));
	const catTerakhir = useRef<{p: number; oKec: number; oBts: number; oIsi: number}>({p: -1, oKec: -1, oBts: -1, oIsi: -1});
	const [hasil, setHasil] = useState<{frame: number; titik: Titik2D[]; handle: number} | null>(null);

	useEffect(() => {
		if (!wadah.current) return;
		let batal = false;
		(async () => {
			const [kecamatan, kabupaten, kalsel, konteks] = await Promise.all([
				ambil('data/banjar-kecamatan.geojson'),
				ambil('data/banjar-kabupaten.geojson'),
				ambil('data/kalsel.geojson'),
				ambil('data/konteks.geojson'),
			]);
			const adaOmt = (await fetch(staticFile('tiles/omt/metadata.json'))).ok;
			if (!(await fetch(staticFile('tiles/terrarium/metadata.json'))).ok) {
				throw new Error('Petak elevasi public/tiles/terrarium/ tidak ada; jalankan node scripts/unduh-data.mjs');
			}
			if (batal || !wadah.current) return;
			maplibregl.setWorkerUrl(URL_PEKERJA);
			const kam = kameraUntuk(0);
			const m = new maplibregl.Map({
				container: wadah.current,
				style: buatGaya({kecamatan, kabupaten, kalsel, konteks, garisKabupaten: cincinTerbesar(kabupaten)}, adaOmt),
				...kam,
				maxPitch: 85,
				interactive: false,
				attributionControl: false,
				fadeDuration: 0,
				canvasContextAttributes: {preserveDrawingBuffer: true},
			});
			m.on('error', (e) => {
				const pesan = String(e.error?.message ?? e.error ?? '');
				// Ubin di luar cakupan unduhan (404) boleh hilang.
				if (/404|Not Found|Failed to fetch|AJAXError/i.test(pesan)) return;
				cancelRender(e.error ?? new Error('Kesalahan MapLibre'));
			});
			m.on('load', () => {
				m.jumpTo({...kam, padding: PADDING});
				m.once('idle', () => {
					setPeta(m);
					continueRender(muat);
				});
			});
		})().catch((err) => cancelRender(err));
		return () => {
			batal = true;
		};
	}, [cancelRender, continueRender, muat]);

	useEffect(() => {
		if (!peta) return;
		const handle = delayRender(`Frame peta ${frame}`);
		peta.jumpTo({...kameraUntuk(frame), padding: PADDING});
		// Cat hanya diubah bila nilainya berubah; setPaintProperty line-gradient tiap frame itu mahal.
		const p = Math.round(kemajuanBatas(frame) * 1000) / 1000;
		const oKec = Math.round(opasitasKecamatan(frame) * 100) / 100;
		const oBts = Math.round(opasitasBatas(frame) * 100) / 100;
		const oIsi = Math.round(opasitasIsi(frame) * 100) / 100;
		const lalu = catTerakhir.current;
		if (lalu.oIsi !== oIsi) peta.setPaintProperty('kabupaten-isi', 'fill-opacity', 0.5 * oIsi);
		if (lalu.oBts !== oBts) peta.setPaintProperty('kabupaten-garis', 'line-opacity', oBts);
		if (lalu.p !== p) {
			peta.setPaintProperty(
				'kabupaten-garis',
				'line-gradient',
				p >= 1
					? ['interpolate', ['linear'], ['line-progress'], 0, W.tinta, 1, W.tinta]
					: ['step', ['line-progress'], W.tinta, Math.max(0.0001, p), 'rgba(0,0,0,0)'],
			);
		}
		if (lalu.oKec !== oKec) {
			peta.setPaintProperty('kecamatan-garis', 'line-opacity', 0.75 * oKec);
		}
		catTerakhir.current = {p, oKec, oBts, oIsi};
		peta.once('idle', () => {
			const titik = lokasi.map((l) => {
				const q = peta.project(l);
				return {x: q.x, y: q.y};
			});
			setHasil({frame, titik, handle});
		});
		peta.triggerRepaint();
	}, [delayRender, frame, lokasi, peta]);

	// Lepas frame hanya setelah overlay hasil proyeksi frame ini sudah di-commit.
	useEffect(() => {
		if (hasil && hasil.frame === frame) continueRender(hasil.handle);
	}, [continueRender, frame, hasil]);

	return (
		<>
			<div ref={wadah} style={{width, height, position: 'absolute'}} />
			{children(hasil && hasil.frame === frame ? hasil.titik : null)}
		</>
	);
};
