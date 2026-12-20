# Video SIPAKAT (Remotion)

Komposisi `PetaSebaran`: 1920x1080, 30 fps, 1170 frame (39 detik), tanpa audio.
Peta MapLibre dengan medan 3D (ubin elevasi Terrarium lokal, eksagerasi 2.5, hillshade), batas
kabupaten/kecamatan lokal, dan petak vektor OpenMapTiles lokal (hanya air, sungai, jalan utama).
Semua label adalah overlay HTML yang diposisikan dengan `map.project()` per frame (tidak ada server glyph).
Komposisi uji `UjiPeta` sudah dihapus; jalur peramban dan GL-nya dipertahankan di `remotion.config.ts`.

## Adegan (frame)
| Adegan | Frame | Isi |
|---|---|---|
| Pembuka | 0 sampai 119 | SIPAKAT, kepanjangan, BPBD Kabupaten Banjar, label gudang "Peta sebaran unit bantuan" |
| Mendekat | 120 sampai 359 | kamera dari Kalimantan Selatan ke Kabupaten Banjar dengan pitch; garis kabupaten tergambar, batas kecamatan muncul |
| Titik | 360 sampai 779 | titik muncul dari total_unit terbesar; panel penghitung |
| Per kecamatan | 780 sampai 1019 | batang total unit per kecamatan, 8 teratas + Lainnya; peta diredupkan |
| Penutup | 1020 sampai 1169 | ajakan, alamat portal (bila ada), tanggal data, catatan cakupan |

Hanya `total_unit` per titik yang dipakai. Tidak ada jumlah per jenis peralatan.
Bila `contoh` = true, setiap frame memuat label "DATA CONTOH, bukan data resmi".
Dengan 0 titik, adegan 3 dan 4 diganti pesan "Belum ada titik penempatan".

## Prasyarat
- Node 22 (teruji 22.23.5), `npm ci`.
- `public/tiles/` tidak ikut git. Pada klon baru, jalankan dulu `node scripts/unduh-data.mjs`
  (perlu jaringan ke s3.amazonaws.com dan tiles.openfreemap.org). Tanpa petak elevasi, render
  berhenti dengan pesan galat. `public/data/` ikut repo (lihat `SUMBER-DATA.md`).
- Pesan `404 Not Found` untuk petak di luar kotak cakupan unduhan itu wajar. `scripts/still.sh`
  menyaringnya dan menulis sisa pesan ke `still.log` di folder keluaran.
- Huruf `public/fonts/PublicSans-latin.woff2` (skrip `node scripts/unduh-huruf.mjs`). Huruf dimuat lokal
  karena peramban render tidak memercayai CA proksi kontainer ini. Public Sans: SIL OFL 1.1.
- Chrome Headless Shell di `/opt/pw-browsers/chromium_headless_shell-1243/`; di luar kontainer ini set
  `REMOTION_BROWSER=/jalur/ke/chrome-headless-shell`.

## Perintah
```bash
npm test                 # tes helper murni src/data/ringkas.ts (node:test)
npm run periksa          # tsc
npm run studio           # Remotion Studio, buka http://localhost:3000
npm run render:contoh    # out/peta-sebaran-contoh.mp4 (1280x720) dengan public/data/titik-contoh.json
npm run render:contoh:penuh  # versi 1920x1080 (lebih lama)
bash scripts/still.sh public/data/titik-contoh.json out/still 60 240 570 770 900 1095   # still PNG penuh
```

## Render dengan data nyata
1. Di portal, ambil keluaran `publikDataPeta()` sebagai JSON (mis. dari editor Apps Script:
   `Logger.log(JSON.stringify(publikDataPeta()))`, atau dari konsol peramban di portal:
   `google.script.run.withSuccessHandler(d => console.log(JSON.stringify(d))).publikDataPeta()`), lalu simpan
   sebagai `data-nyata.json`.
2. Bentuknya harus `{contoh, tanggal_data, alamat_portal, status_siaga, titik: [{nama_lokasi, jenis_lokasi,
   kecamatan, lat, lng, total_unit}]}`. Bila keluaran portal tidak punya salah satu kunci, lengkapi dengan:
   ```bash
   node -e 'const d=require("./data-nyata.json");const o={contoh:false,tanggal_data:d.tanggal_data??new Date().toISOString().slice(0,10),alamat_portal:d.alamat_portal??"",status_siaga:d.status_siaga??"",titik:(d.titik??[]).map(t=>({nama_lokasi:String(t.nama_lokasi),jenis_lokasi:String(t.jenis_lokasi),kecamatan:String(t.kecamatan),lat:Number(t.lat),lng:Number(t.lng),total_unit:Number(t.total_unit)}))};require("fs").writeFileSync("props-nyata.json",JSON.stringify(o,null,2))'
   ```
   Skrip ini hanya menyalin enam kunci per titik; kunci lain dibuang. Set `contoh` ke `false` hanya untuk data resmi.
3. `npx remotion render PetaSebaran out/peta-sebaran.mp4 --props=props-nyata.json`
   Skema zod (`src/skema.ts`) menolak props yang bentuknya salah (mis. tanggal bukan yyyy-MM-dd).

## Remotion Studio
`npm run studio`, buka http://localhost:3000, pilih `PetaSebaran`.
- Panel Props: ubah `contoh`, `tanggal_data`, `alamat_portal`, dan daftar `titik` (defaultProps = data contoh).
- Elemen `Interactive.*` bisa dipilih dan diubah gaya/keyframe-nya: "Judul SIPAKAT", "Kepanjangan",
  "Garis aksen", "Instansi", "Tag pembuka", "Keterangan wilayah", "Panel penghitung",
  "Panel per kecamatan", "Pesan belum ada titik", "Ajakan penutup", "Alamat portal", "Tanggal data",
  "Catatan cakupan", "Tag data contoh", "Kredit peta". Teks tetap ditulis langsung di elemen itu.
- Kamera, garis batas, dan jadwal titik ada di `src/waktu.ts`; gaya peta di `src/peta/gaya.ts`.

## Struktur
`src/Root.tsx` (komposisi + skema), `src/PetaSebaran.tsx`, `src/waktu.ts` (garis waktu, kamera),
`src/tema.ts` (token DESIGN.md, huruf), `src/skema.ts`, `src/data/ringkas.ts` (+ `.test.ts`),
`src/peta/` (MapLibre, gaya, penanda, penempatan label), `src/adegan/` (teks adegan, label gudang).

## Peramban, GL, kinerja
Tetap seperti kerangka sebelumnya: Chrome Headless Shell 158 lewat pembungkus, GL `vulkan` dengan
SwiftShader cepat (cadangan `swangle`), `--enable-unsafe-swiftshader`, konkurensi 1, batas delayRender 120 detik.
Waktu terukur di mesin ini (4 CPU, tanpa GPU): lihat bagian "Waktu render" di bawah.

## Waktu render
Diukur di mesin ini, 4 CPU, tanpa GPU, konkurensi 1:
- `npm run render:contoh`: 1170 frame pada skala 2/3 (1280x720), 22 menit 19 detik, MP4 14,6 MB.
  Render 1080p penuh (`npm run render:contoh:penuh`) diperkirakan lebih dari 25 menit, jadi MP4 dibuat 720p;
  still tetap 1920x1080.
- Penyebab utama: medan 3D dengan pitch. Frame tanpa peta sekitar 0,2 detik; frame peta 1 sampai 3 detik.
  Pitch 42 dan medan `tileSize: 512` dipilih karena pitch 50 sekitar 3,5 detik per frame.
- Konkurensi 3 tidak lebih cepat (proses GPU perangkat lunak satu utas).
- Satu still 1080p: sekitar 5 sampai 7 detik setelah bundel.

## Catatan dan yang belum diverifikasi
- Lisensi: [VERIFIKASI: syarat lisensi Remotion untuk instansi pemerintah]; lisensi data batas lihat `SUMBER-DATA.md`.
- Kamera digerakkan per frame dengan `jumpTo` di atas medan 3D; kilau ubin antarframe belum diperiksa frame demi frame.
- Tepi cakupan ubin terlihat sebagai bidang polos saat kamera lebar/miring.
- Dengan 40 titik, lingkaran kecil bisa saling menutup sebagian; label tidak pernah bertumpuk (label yang
  tidak muat disembunyikan, angka tetap di dalam lingkaran).
