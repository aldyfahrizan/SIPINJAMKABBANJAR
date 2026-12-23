// Garis waktu (frame, 30 fps) dan kamera. Kamera murni fungsi nomor frame.
import {Easing, interpolate} from 'remotion';

export const FPS = 30;
export const ADEGAN = {
	pembuka: {mulai: 0, durasi: 120},
	mendekat: {mulai: 120, durasi: 240},
	titik: {mulai: 360, durasi: 420},
	kecamatan: {mulai: 780, durasi: 240},
	penutup: {mulai: 1020, durasi: 150},
} as const;
export const DURASI = 1170;

// Peta tersembunyi penuh di balik kertas sebelum frame ini dan sesudah frame itu.
export const PETA_TERLIHAT: [number, number] = [112, 1045];

export type Kamera = {center: [number, number]; zoom: number; pitch: number; bearing: number};

// Bidikan lebar sudah dipas ke kotak batas Banjar (114,50 sampai 115,60 BT; 2,83 sampai 3,73 LS).
const LUAS: Kamera = {center: [115.12, -3.25], zoom: 8.3, pitch: 0, bearing: 0};
const DEKAT: Kamera = {center: [114.98, -3.36], zoom: 9.5, pitch: 42, bearing: -14};

const k = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

export const kameraUntuk = (f: number): Kamera => {
	const terbang = interpolate(f, [130, 310], [0, 1], {...k, easing: Easing.inOut(Easing.cubic)});
	// Drift lambat sesudah tiba, agar adegan tidak membeku.
	const drift = interpolate(f, [310, 1020], [0, 1], k);
	return {
		center: [
			interpolate(terbang, [0, 1], [LUAS.center[0], DEKAT.center[0]]) + drift * 0.03,
			interpolate(terbang, [0, 1], [LUAS.center[1], DEKAT.center[1]]),
		],
		zoom: interpolate(terbang, [0, 1], [LUAS.zoom, DEKAT.zoom]) + drift * 0.12,
		pitch: interpolate(terbang, [0, 1], [LUAS.pitch, DEKAT.pitch]),
		bearing: interpolate(terbang, [0, 1], [LUAS.bearing, DEKAT.bearing]) + drift * 22,
	};
};

// Ruang kanan untuk panel samping; pusat kamera bergeser ke kiri.
export const PADDING = {top: 120, bottom: 40, left: 40, right: 520};

// Kemajuan garis batas kabupaten (0..1) dan opasitas batas kecamatan.
export const kemajuanBatas = (f: number) =>
	interpolate(f, [296, 352], [0, 1], {...k, easing: Easing.inOut(Easing.quad)});
export const opasitasKecamatan = (f: number) => interpolate(f, [320, 352], [0, 1], k);
// Isi Banjar sudah tampil saat peta dibuka, agar bentuknya terbaca sebelum pelat keterangan.
export const opasitasIsi = (f: number) => interpolate(f, [100, 124], [0, 1], k);
// Garis batas masuk dari opasitas 0, agar ujung awal tidak tampak sebagai coretan lepas.
export const opasitasBatas = (f: number) => interpolate(f, [296, 312], [0, 1], k);

// Jadwal muncul titik (frame global) untuk n titik terurut.
export const frameMunculTitik = (i: number, n: number): number => {
	const jarak = n > 0 ? Math.min(36, 300 / n) : 0;
	return ADEGAN.titik.mulai + 24 + Math.round(i * jarak);
};
