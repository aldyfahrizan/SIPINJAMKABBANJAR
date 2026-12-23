# Sumber data peta video SIPAKAT

Semua berkas di `public/data/` dan `public/tiles/` dipakai luring saat render. Tidak ada
permintaan jaringan saat render. Tanggal unduh: 2026-12-19.

## Ringkasan berkas

| Berkas | Isi | Ukuran | Fitur |
|---|---|---|---|
| `public/data/banjar-kecamatan.geojson` | 20 poligon kecamatan Kabupaten Banjar | 200.902 B | 20 (18 Polygon, 2 MultiPolygon) |
| `public/data/banjar-kabupaten.geojson` | garis luar Kabupaten Banjar (dissolve dari kecamatan) | 62.011 B | 1 MultiPolygon |
| `public/data/kalsel.geojson` | garis luar Provinsi Kalimantan Selatan | 135.384 B | 1 MultiPolygon |
| `public/data/konteks.geojson` | darat, laut, garis pantai, sungai besar, batas provinsi | 45.837 B | 18 |
| `public/data/titik-contoh.json` | 9 titik DATA CONTOH | | 9 titik |
| `public/data/titik-kosong.json` | DATA CONTOH tanpa titik | | 0 titik |
| `public/data/titik-satu.json` | DATA CONTOH satu titik | | 1 titik |
| `public/data/titik-banyak.json` | DATA CONTOH 40 titik, sebagian bernama sangat panjang | | 40 titik |
| `public/tiles/terrarium/{z}/{x}/{y}.png` | petak elevasi Terrarium, zoom 7 sampai 11 | 13,24 MB | 327 petak |
| `public/tiles/omt/{z}/{x}/{y}.pbf` | petak vektor skema OpenMapTiles, zoom 7 sampai 11 | 4,40 MB | 327 petak |

Kotak batas petak: lon 113.9 sampai 116.2, lat -4.4 sampai -2.3 untuk zoom 10 dan 11; zoom 7 sampai 9
(bidikan lebar) memakai kotak lebih luas lon 112.9 sampai 117.9, lat -5.2 sampai -1.3 (ditambah 2026-12-20,
petak yang belum ada saja). Rentang per zoom (dihitung oleh `scripts/unduh-data.mjs --kering`, diperiksa ulang
2026-12-20 dan cocok dengan isi `public/tiles/`: 327 petak per sumber, 654 petak, ditambah dua `metadata.json`,
jadi 656 berkas):

| z | x | y | petak |
|---|---|---|---|
| 7 | 104..105 | 64..65 | 4 |
| 8 | 208..211 | 128..131 | 16 |
| 9 | 416..423 | 257..263 | 56 |
| 10 | 835..842 | 518..524 | 56 |
| 11 | 1671..1685 | 1037..1049 | 195 |

## 1. Batas kecamatan, kabupaten, dan provinsi

- Repositori: https://github.com/fityannugroho/idn-area-boundary
- Commit: `accf3b704f1a21b7946e5a1e9fce27a7d3bbe233`
- Berkas: `data/districts/63.03.01.geojson` sampai `63.03.20.geojson` (kecamatan),
  `data/regencies/63.03.geojson` (hanya untuk pembanding), `data/provinces/63.geojson` (provinsi).
- Diambil lewat `https://raw.githubusercontent.com/fityannugroho/idn-area-boundary/<commit>/data/...`.
- Asal data menurut README repositori: diekstrak dari https://github.com/Alf-Anas/batas-administrasi-indonesia
  (commit `f99ecb113b4618dff600793ac9f21e2a98a5c6c1`, README menyebut "Update 13 Juni 2023").
- Lisensi (PENGHALANG PUBLIKASI: video belum boleh diterbitkan sebelum ini terjawab): [VERIFIKASI: kedua repositori tidak memuat berkas LICENSE dan `package.json`
  idn-area-boundary tidak punya kolom `license`. Instansi asal data batas (mis. BIG atau
  Kemendagri) tidak disebut di README. Status pemakaian ulang belum dapat dipastikan; tanyakan
  ke pemilik repositori atau ganti dengan data resmi BIG sebelum video dipublikasikan.]
- Kecocokan nama dengan `SIPAKAT.KECAMATAN` di `src/Config.gs`: 20 dari 20 ada.
  19 cocok persis. 1 beda ejaan: sumber `Aluh Aluh`, Config `Aluh-Aluh`. Properti `nama` memakai
  ejaan Config; ejaan sumber disimpan di `nama_sumber`.
- Bbox kecamatan: lon 114.4988 sampai 115.5958, lat -3.7287 sampai -2.8301 (di dalam
  kotak periksa lon 114.4..115.7, lat -3.95..-2.75).
- Topologi sumber bersih: dissolve 20 kecamatan menghasilkan garis luar dengan 8.940 titik,
  sama dengan berkas kabupaten sumber (8.940 titik).
- Karang Intan dan Aranio masing-masing punya dua pulau kecil (sekitar 0,2 km2) selain poligon
  utama. Dibiarkan sesuai sumber. [VERIFIKASI: apakah pulau ini pulau di Waduk Riam Kanan.]

Yang diubah (mapshaper 0.6.102, dijalankan lewat npx dari direktori kerja sementara, bukan
dependensi proyek):

```
mapshaper -i 63.03.*.geojson combine-files -merge-layers name=kecamatan \
  -simplify interval=10 keep-shapes \
  -each 'kode=code, nama_sumber=name' -filter-fields kode,nama_sumber \
  -o kecamatan.geojson precision=0.00001 format=geojson \
  -dissolve + name=kabupaten -o kabupaten.geojson precision=0.00001 format=geojson

mapshaper -i 63.geojson -filter-islands min-area=0.5km2 -simplify interval=40 keep-shapes \
  -each 'kode=code, nama_sumber=name' -filter-fields kode,nama_sumber \
  -o kalsel.geojson precision=0.0001 format=geojson
```

- Penyederhanaan Visvalingam berbobot dengan topologi bersama (tepi antar-kecamatan tetap
  berimpit). Interval 10 m untuk kecamatan dan kabupaten (sekitar 1/4 piksel pada zoom 11),
  40 m untuk provinsi (bidikan lebar). Presisi koordinat 5 desimal (sekitar 1 m) untuk
  kecamatan dan kabupaten, 4 desimal untuk provinsi. Pulau provinsi di bawah 0,5 km2 dibuang.
- Titik koordinat: kecamatan 20.903 menjadi 9.471, kabupaten 8.940 menjadi 2.976,
  provinsi 56.655 menjadi 7.194.
- Kabupaten adalah dissolve dari kecamatan yang sudah disederhanakan, jadi garisnya berimpit
  persis dengan tepi luar kecamatan.
- Properti akhir:
  - kecamatan: `nama` (ejaan Config), `nama_sumber`, `kode`, `pusat` [lon, lat], `pusat_metode`.
    `pusat` adalah centroid luas poligon; bila centroid jatuh di luar poligon, dipakai titik
    dalam terjauh dari tepi (`pusat_metode: "titik_dalam"`). Hasil sekarang: 20 dari 20 centroid
    jatuh di dalam poligon (`pusat_metode: "centroid"`).
  - kabupaten: `nama: "Kabupaten Banjar"`, `kode: "63.03"`.
  - provinsi: `nama: "Kalimantan Selatan"`, `kode: "63"`.

## 2. Konteks: darat, laut, pantai, sungai, batas provinsi

- Repositori: https://github.com/nvkelso/natural-earth-vector
- Commit: `ca96624a56bd078437bca8184e78163e5039ad19` (berkas `VERSION`: `5.2.0-pre`)
- Berkas: `geojson/ne_10m_land.geojson`, `ne_10m_ocean.geojson`, `ne_10m_coastline.geojson`,
  `ne_10m_rivers_lake_centerlines.geojson`, `ne_10m_admin_1_states_provinces_lines.geojson`.
  `ne_10m_lakes.geojson` juga diperiksa: tidak ada danau di kotak potong.
- Lisensi: domain publik (LICENSE.md repositori: "Everything here is public domain"). Kredit
  tidak wajib; boleh ditulis "Made with Natural Earth".
- Yang diubah: dipotong ke kotak lon 112.0 sampai 118.0, lat -5.8 sampai -0.8; disederhanakan
  interval 100 m; presisi 4 desimal; pulau darat di bawah 0,5 km2 dibuang; properti diganti
  menjadi `lapisan` (`laut`, `darat`, `garis_pantai`, `sungai`, `batas_provinsi`) dan `nama`
  untuk sungai.
- Isi: 1 laut, 5 darat, 5 garis pantai, 2 sungai (Barito, Pembuang), 5 batas provinsi.
  Sungai Martapura dan Waduk Riam Kanan TIDAK ada di Natural Earth 10m; keduanya ada di petak
  vektor OpenMapTiles (bagian 4).
- Garis pantai Natural Earth 10m kasar dibanding batas kecamatan. Untuk zoom 9 ke atas, pakai
  lapisan `water` dari petak OpenMapTiles.

## 3. Elevasi Terrarium

- URL: `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`
  (Terrain Tiles, Registry of Open Data on AWS, semula dibuat Mapzen).
- Diunduh 2026-12-19 dengan `node scripts/unduh-data.mjs --hanya=terrarium --paksa`
  (4 koneksi paralel, jeda 60 ms per petak).
- Hasil (sesudah zoom 7 sampai 9 diperluas 2026-12-20): 327 petak PNG 256 px, 13.883.203 B (13,24 MB).
  Semua 327 berkas lolos cek bait ajaib PNG (diperiksa ulang 2026-12-20). Zoom 11 dipertahankan karena total jauh di bawah batas 60 MB.
- Rumus: tinggi (m) = (R * 256 + G + B / 256) - 32768. `encoding: "terrarium"` di MapLibre.
- Metadata: `public/tiles/terrarium/metadata.json`.
- Lisensi dan kredit: dokumen atribusi https://github.com/tilezen/joerd/blob/master/docs/attribution.md
  (commit `0b86765156d0612d837548c2cf70376c43b3405c`) mewajibkan atribusi sumber elevasi. Untuk
  wilayah ini yang relevan: "SRTM dan GMTED2010 courtesy of the U.S. Geological Survey" dan
  "ETOPO1 U.S. National Oceanic and Atmospheric Administration".
  Kredit di video kini: "Elevasi: AWS Terrain Tiles (SRTM, GMTED2010: USGS; ETOPO1: NOAA)".
  [VERIFIKASI: sumber elevasi persis untuk petak Kalimantan Selatan; apakah teks kredit itu cukup.]
- Tidak ada perubahan isi petak.

## 4. Petak vektor OpenMapTiles (air, sungai, jalan)

- TileJSON: `https://tiles.openfreemap.org/planet`, dibaca 2026-12-19. Templat yang dipakai:
  `https://tiles.openfreemap.org/planet/20261214_190122_pt/{z}/{x}/{y}.pbf`
  (versi planet `20261214_190122_pt`, maxzoom sumber 14).
- Data: OpenStreetMap, lisensi ODbL 1.0. Skema OpenMapTiles. Dilayani oleh OpenFreeMap.
- **Kredit wajib tampil di video:** `© OpenStreetMap contributors, OpenMapTiles, OpenFreeMap`
- Hasil (sesudah zoom 7 sampai 9 diperluas 2026-12-20): 327 petak, 4.611.634 B (4,40 MB). Uji baca
  `@mapbox/vector-tile` dan hitung petak kosong dilakukan pada 284 petak awal (di direktori sementara,
  bukan dependensi proyek); 43 petak tambahan belum diuji ulang dengan cara itu.
- Lapisan: aerodrome_label, aeroway, boundary, building, housenumber, landcover, landuse,
  mountain_peak, park, place, poi, transportation, transportation_name, water, water_name, waterway.
- Diperiksa di zoom 11: ada `waterway` "Sungai Martapura", "Sungai Riam Kanan", "Sungai Riam Kiwa",
  "Sungai Barito"; `water_name` "Waduk Riam Kanan"; `transportation_name` "Jalan Trans Kalimantan"
  kelas trunk; `place` Martapura, Banjarmasin, Banjarbaru.
- **gzip:** server OpenFreeMap mengirim petak dengan header `Content-Encoding: gzip` (diperiksa
  2026-12-19). `fetch` Node membukanya otomatis, jadi berkas di disk **tidak** ber-gzip (bait
  pertama `0x1a`). Server berkas statis Remotion boleh melayaninya apa adanya tanpa header
  Content-Encoding. Jangan menambah langkah gunzip di sisi peta.
- Metadata: `public/tiles/omt/metadata.json` (memuat templat, versi planet, atribusi TileJSON).
- Tidak ada perubahan isi petak. Petak ini dibatasi maksimum zoom 11 di sumber lokal; atur
  `maxzoom: 11` pada sumber vektor MapLibre agar zoom lebih tinggi memakai overzoom.

## 5. Titik contoh

- Semua berkas `titik-*.json` adalah **DATA CONTOH**, bukan data SIPAKAT. `contoh: true`.
  Setiap bingkai video yang menampilkannya wajib memuat tulisan "DATA CONTOH".
- Bentuk: `{ contoh, tanggal_data, alamat_portal: "", status_siaga: "Normal", titik: [{ nama_lokasi,
  jenis_lokasi, kecamatan, lat, lng, total_unit }] }`. Tidak ada jumlah per jenis barang.
- `tanggal_data`: `2026-12-19` (tanggal pembuatan berkas contoh).
- `jenis_lokasi` diambil dari `SIPAKAT.JENIS_LOKASI`: Gudang, Kantor, Pos Lapangan, Titik Dukungan.
- `titik-contoh.json`: 9 titik tepat di `pusat` kecamatan Martapura, Gambut, Aluh-Aluh,
  Karang Intan, Aranio, Astambul, Simpang Empat, Sungai Tabuk, Pengaron. `total_unit` 2 sampai 12
  (angka karangan untuk contoh). Nama berpola "Titik contoh <Kecamatan>".
- `titik-satu.json`: 1 titik di pusat Martapura.
- `titik-kosong.json`: 0 titik.
- `titik-banyak.json`: 40 titik, dua per kecamatan, digeser deterministik dari pusat (paling jauh
  0,02 derajat) dan dicek tetap di dalam poligon kecamatannya. 7 titik bernama sangat panjang
  (terpanjang 127 karakter). `total_unit` 1 sampai 15.
- Semua titik lolos uji titik-dalam-poligon terhadap kecamatan yang disebut.

## Cara membuat ulang

- Petak: `node scripts/unduh-data.mjs` (tanpa dependensi, Node 18+). Opsi `--hanya=terrarium`,
  `--hanya=omt`, `--paksa`, `--kering`. Tanpa `--paksa`, petak yang sudah ada dan sah dilewati;
  bila versi planet OpenFreeMap berubah, jalankan dengan `--paksa` agar satu set petak berasal
  dari satu versi.
- Batas dan titik contoh dibuat sekali dengan perintah mapshaper di atas dan skrip Node sementara
  (di luar repo). [VERIFIKASI: bila batas perlu dibuat ulang, skrip itu perlu dipindah ke repo
  oleh pemilik `video/scripts/`.]
