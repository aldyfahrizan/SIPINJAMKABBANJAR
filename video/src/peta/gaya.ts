// Gaya MapLibre lokal: tanpa server glyph, tanpa jaringan luar. Semua label adalah overlay HTML.
import type {SourceSpecification, StyleSpecification} from 'maplibre-gl';
import {staticFile} from 'remotion';
import {W} from '../tema';

// staticFile() meng-encode kurung kurawal; dikembalikan ke bentuk templat dan dibuat absolut (worker).
const templat = (jalur: string): string =>
	`${window.location.origin}${staticFile(jalur).replace(/%7B/gi, '{').replace(/%7D/gi, '}')}`;

export type DataBatas = {
	kecamatan: GeoJSON.FeatureCollection;
	kabupaten: GeoJSON.FeatureCollection;
	garisKabupaten: GeoJSON.FeatureCollection;
	kalsel: GeoJSON.FeatureCollection;
	konteks: GeoJSON.FeatureCollection;
};

export const EKSAGERASI = 2.5;

export const buatGaya = (d: DataBatas, adaOmt: boolean): StyleSpecification => {
	const sumberOmt: Record<string, SourceSpecification> = adaOmt
		? {
				omt: {
					type: 'vector' as const,
					tiles: [templat('tiles/omt/{z}/{x}/{y}.pbf')],
					minzoom: 7,
					maxzoom: 11,
				},
			}
		: {};
	const lapisOmt: StyleSpecification['layers'] = adaOmt
		? [
				{id: 'air', type: 'fill', source: 'omt', 'source-layer': 'water', minzoom: 8,
					paint: {'fill-color': W.air, 'fill-opacity': 0.9}},
				{id: 'sungai', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 8,
					filter: ['==', ['get', 'class'], 'river'],
					paint: {'line-color': W.airGaris, 'line-width': 1.4, 'line-opacity': 0.8}},
				{id: 'jalan', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 8,
					filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
					paint: {'line-color': W.garis, 'line-width': 1.6, 'line-opacity': 0.9}},
			]
		: [];
	return {
		version: 8,
		sources: {
			// tileSize 512 untuk medan: MapLibre meminta ubin satu zoom lebih rendah, jaring medan 4 kali lebih sedikit.
			// Terukur (720p, hanya relief): pitch 48 turun dari sekitar 3,5 ke 1,8 detik per frame.
			dem: {type: 'raster-dem', tiles: [templat('tiles/terrarium/{z}/{x}/{y}.png')], tileSize: 512,
				minzoom: 7, maxzoom: 9, encoding: 'terrarium'},
			demBayang: {type: 'raster-dem', tiles: [templat('tiles/terrarium/{z}/{x}/{y}.png')], tileSize: 256,
				minzoom: 7, maxzoom: 9, encoding: 'terrarium'},
			konteks: {type: 'geojson', data: d.konteks},
			kalsel: {type: 'geojson', data: d.kalsel},
			kabupaten: {type: 'geojson', data: d.kabupaten},
			garisKabupaten: {type: 'geojson', data: d.garisKabupaten, lineMetrics: true},
			kecamatan: {type: 'geojson', data: d.kecamatan},
			...sumberOmt,
		},
		layers: [
			// Laut dan area luar: bidang, sedikit lebih gelap dari daratan.
			{id: 'latar', type: 'background', paint: {'background-color': W.bidang}},
			{id: 'darat', type: 'fill', source: 'konteks', filter: ['==', ['get', 'lapisan'], 'darat'],
				paint: {'fill-color': W.bidang}},
			{id: 'banjar-dasar', type: 'fill', source: 'kabupaten', paint: {'fill-color': W.kertas}},
			{id: 'relief', type: 'hillshade', source: 'demBayang',
				paint: {
					'hillshade-shadow-color': W.tinta2,
					'hillshade-highlight-color': W.kertas,
					'hillshade-accent-color': W.garis,
					'hillshade-exaggeration': 0.45,
				}},
			...lapisOmt,
			{id: 'batas-provinsi', type: 'line', source: 'konteks',
				filter: ['==', ['get', 'lapisan'], 'batas_provinsi'],
				paint: {'line-color': W.garis, 'line-width': 1.2, 'line-dasharray': [3, 2]}},
			// Provinsi hanya garis tipis tanpa isi; yang diisi kertas penuh hanya Kabupaten Banjar.
			{id: 'garis-kalsel', type: 'line', source: 'kalsel',
				paint: {'line-color': W.garis, 'line-width': 1}},
			{id: 'kabupaten-isi', type: 'fill', source: 'kabupaten',
				paint: {'fill-color': W.aksenLembut, 'fill-opacity': 0}},
			{id: 'kecamatan-garis', type: 'line', source: 'kecamatan',
				paint: {'line-color': W.tinta2, 'line-width': 1.2, 'line-opacity': 0, 'line-dasharray': [2, 1.5]}},
			{id: 'kabupaten-garis', type: 'line', source: 'garisKabupaten',
				layout: {'line-join': 'round', 'line-cap': 'round'},
				paint: {'line-width': 3.5, 'line-opacity': 0, 'line-gradient': ['step', ['line-progress'], W.tinta, 0.0001, 'rgba(0,0,0,0)']}},
		],
		terrain: {source: 'dem', exaggeration: EKSAGERASI},
	};
};

// Cincin luar poligon terbesar sebagai satu LineString, supaya garis bisa "menggambar diri".
export const cincinTerbesar = (fc: GeoJSON.FeatureCollection): GeoJSON.FeatureCollection => {
	let terbaik: GeoJSON.Position[] = [];
	for (const f of fc.features) {
		const g = f.geometry;
		const poligon = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
		for (const p of poligon) if (p[0].length > terbaik.length) terbaik = p[0];
	}
	return {type: 'FeatureCollection', features: [
		{type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: terbaik}},
	]};
};
