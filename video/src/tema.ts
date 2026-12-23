// Token warna dari DESIGN.md. Satu aksen. Tema terang saja.
import {cancelRender, continueRender, delayRender, staticFile} from 'remotion';

export const W = {
	tinta: '#1B1F23',
	tinta2: '#4A5158',
	kertas: '#FBFAF7',
	bidang: '#F1EEE8',
	garis: '#C9C3B8',
	aksen: '#B93A0E',
	aksenLembut: '#FCE9DF',
	// Satu-satunya warna turunan: tinta-2 dicampur kertas (sekitar 14 persen), untuk air di peta.
	air: '#DDDEDD',
	airGaris: '#A4A8AA',
} as const;

// Public Sans: dibuat untuk layanan publik pemerintah (US Web Design System), bentuk netral,
// angka 1/7 dan 0/O mudah dibedakan dari jauh, dan punya angka tabular (tnum) untuk penghitung.
// Berkas woff2 diambil sekali dari fonts.gstatic.com (alamat dari @remotion/google-fonts getInfo(),
// lihat scripts/unduh-huruf.mjs) dan dimuat lokal: peramban render tidak memercayai CA proksi kontainer.
// Lisensi: SIL Open Font License 1.1.
export const HURUF = '"Public Sans", system-ui, sans-serif';

if (typeof document !== 'undefined') {
	const handle = delayRender('Memuat huruf Public Sans');
	const wajah = new FontFace('Public Sans', `url(${staticFile('fonts/PublicSans-latin.woff2')}) format('woff2')`, {
		weight: '100 900',
		style: 'normal',
	});
	wajah
		.load()
		.then((w) => {
			document.fonts.add(w);
			continueRender(handle);
		})
		.catch((e) => {
			cancelRender(
				new Error(`Huruf public/fonts/PublicSans-latin.woff2 gagal dimuat; jalankan node scripts/unduh-huruf.mjs (${String(e)})`),
			);
		});
}
