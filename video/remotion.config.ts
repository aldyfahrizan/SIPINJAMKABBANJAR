// Semua opsi: https://remotion.dev/docs/config
// Catatan: file ini hanya berlaku untuk CLI (npx remotion ...). Bila memakai Node.js API
// (renderMedia, renderStill), opsi yang sama harus diberikan langsung ke fungsi itu.
import fs from 'node:fs';
import {Config} from '@remotion/cli/config';

Config.setRspack(true);
Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);

// Peramban: Chrome Headless Shell 158 yang sudah terpasang di kontainer (Playwright 1243).
// Unduhan bawaan Remotion (`npx remotion browser ensure`) mengambil dari remotion.media,
// yang tidak terjangkau di kontainer ini. Yang dipakai adalah skrip pembungkus (bukan biner
// ".real"), karena pembungkus itulah yang bisa mengarahkan Vulkan ke SwiftShader versi cepat.
// Bisa ditimpa dengan variabel lingkungan REMOTION_BROWSER.
const PEMBUNGKUS =
	'/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const SWIFTSHADER_CEPAT = '/opt/swiftshader-llvm-fast/use-swiftshader-llvm.sh';

const peramban =
	process.env.REMOTION_BROWSER || (fs.existsSync(PEMBUNGKUS) ? PEMBUNGKUS : null);
if (peramban) {
	Config.setBrowserExecutable(peramban);
}

// WebGL tanpa GPU. Hasil uji di mesin ini (still frame 45, 1920x1080):
//   vulkan + SwiftShader cepat (lewat pembungkus)  sekitar 6 detik   <- dipakai
//   swangle (ANGLE di atas SwiftShader)            sekitar 11 detik  <- cadangan
//   vulkan tanpa SwiftShader cepat                 sekitar 28 detik  (GPU process gagal, jatuh ke jalur lambat)
// Piksel peta vulkan dan swangle identik; beda hanya 1 nilai warna pada tepi teks.
const pakaiVulkan =
	peramban === PEMBUNGKUS && fs.existsSync(SWIFTSHADER_CEPAT) && !process.env.REMOTION_GL;

if (pakaiVulkan) {
	// Dibaca oleh skrip pembungkus: memuat /opt/swiftshader-llvm-fast sebagai driver Vulkan.
	// Diteruskan ke peramban karena Remotion menjalankan peramban dengan process.env.
	process.env.CHROMIUM_WEBGL_RENDERER ??= 'swiftshader-llvm-fast';
	Config.setChromiumOpenGlRenderer('vulkan');
} else {
	// Pembungkus membuang --use-gl=angle dan --use-angle=swiftshader kecuali variabel ini = 1.
	process.env.CHROMIUM_KEEP_GL_SWITCHES ??= '1';
	const gl = process.env.REMOTION_GL;
	Config.setChromiumOpenGlRenderer(
		gl === 'angle' || gl === 'egl' || gl === 'swiftshader' || gl === 'vulkan' || gl === 'angle-egl'
			? gl
			: 'swangle',
	);
}

// Chrome 158 memperingatkan bahwa fallback otomatis ke WebGL perangkat lunak sudah usang;
// flag ini menyatakan opt-in secara eksplisit agar tidak berhenti bekerja di versi berikutnya.
Config.setChromiumFlags({'enable-unsafe-swiftshader': true});

// Konkurensi 1 tercepat di mesin 4 CPU ini: 60 frame = 38 detik (c1), 51 detik (c2), 69 detik (c4).
// Semua tab berebut satu proses GPU perangkat lunak, jadi tab tambahan hanya menambah antrean.
Config.setConcurrency(1);

// Render WebGL lewat CPU itu lambat; batas tunggu delayRender dinaikkan dari 30 detik.
Config.setDelayRenderTimeoutInMilliseconds(120000);
