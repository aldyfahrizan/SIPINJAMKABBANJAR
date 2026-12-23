---
name: sipakat
description: Panduan kerja satu pintu untuk proyek SIPAKAT BPBD Kabupaten Banjar (portal pinjam pakai peralatan karhutla dan kebencanaan). Pakai setiap kali mengerjakan repo ini, yaitu kode Apps Script di src/, skema peminjaman, dokumen BA/BAST/perjanjian, peta publik, dasbor, video peta Remotion, desain antarmuka, tes, atau pratinjau lokal.
---

# SIPAKAT

Skill ini menunjukkan letak setiap hal dan urutan kerjanya. Isinya tidak mengulang dokumen sumber.
Baca dokumen sumber yang relevan sebelum mengubah apa pun.

## Peta dokumen

| Perlu tahu | Baca |
|---|---|
| Aturan wajib, stack, tiga skema | `CLAUDE.md` |
| Model data, status, tanda tangan fungsi, pemilik berkas, API Google yang boleh dipakai | `docs/KONTRAK.md` |
| Arah visual dan token warna | `DESIGN.md` (status draf, belum dikonfirmasi pemilik) |
| Dasar hukum dan ketentuan pokok dokumen | `docs/hukum/DASAR-HUKUM.md`, `docs/hukum/KETENTUAN-POKOK-DOKUMEN.md` |
| Teks peraturan dan daftar yang belum diperoleh | `knowledge/jdih/` |
| Video peta | `video/README.md`, `video/SUMBER-DATA.md` |

## Pilih skema lebih dulu

Setiap permohonan masuk ke tepat satu skema. Penentunya adalah kategori peminjam.

1. Pemerintah pusat atau pemerintah daerah lain: Pinjam Pakai.
2. Perangkat daerah Pemkab Banjar: Penggunaan Sementara.
3. Desa, kelompok masyarakat, relawan, panitia: Penempatan Dukungan Operasional. Barang tetap dioperasikan dan diawasi petugas BPBD.

Logikanya ada di `src/Skema.gs`. Dokumen tiap skema tercantum di `CLAUDE.md`.
Catatan hukum yang masih terbuka ditandai `[VERIFIKASI: ...]`. Jangan menghapus tanda itu tanpa membaca peraturannya.

## Alur kerja per jenis tugas

**Mengubah logika server (`src/*.gs`)**
1. Cari fungsi dan pemilik berkasnya di `docs/KONTRAK.md`.
2. Tulis atau ubah tes di `tests/` lebih dulu bila logikanya murni.
3. Jalankan `npm test`. Semua tes harus lulus sebelum selesai.
4. Fungsi tanpa akhiran `_` yang menyentuh data memanggil `requireAdmin_()` di baris pertama.

**Mengubah fungsi `publik*` atau peta**
- Ini batas kepercayaan. Jangan pernah mengembalikan telepon, email, NIP, PIN, catatan internal, atau stok per jenis.
- Peta hanya mengirim `nama_lokasi, jenis_lokasi, kecamatan, lat, lng, total_unit`.
- Katalog hanya mengirim label `Tersedia`, `Terbatas`, atau `Tidak tersedia`.

**Mengubah dokumen (BA, BAST, perjanjian)**
1. Ubah `src/DokumenTemplate.gs`, bukan berkas di `docs/hukum/templat/`.
2. Bangun ulang templat dengan `node tools/cetak-templat.js`.
3. Jangan mengarang nomor pasal, nama pejabat, atau tanggal. Jangan membuat tanggal mundur.

**Mengubah antarmuka (`src/public/`, `src/admin/`)**
1. Ikuti token di `DESIGN.md`. Tema terang saja.
2. Tulis data pengguna lewat `textContent`.
3. Lihat hasilnya di `npm run pratinjau` (port 8787), termasuk lebar 375 px dan navigasi papan ketik.
4. Untuk rujukan pola UX: `python3 -I .claude/skills/ui-ux-pro-max/scripts/search.py "<kata kunci>" --domain ux`.

**Video peta**
1. `cd video && npm ci`.
2. Klon baru tidak membawa petak peta: jalankan `node scripts/unduh-data.mjs` dan `node scripts/unduh-huruf.mjs`.
3. `npm run periksa`, `npm test`, lalu `npm run render:contoh` (720p) atau `npm run render:contoh:penuh` (1080p).
4. Data resmi: ikuti bagian "Render dengan data nyata" di `video/README.md`. Set `contoh` ke `false` hanya untuk data resmi.
5. Hasil render ada di `video/out/` dan tidak ikut git.

## Perintah

```bash
npm test            # tes Node untuk logika murni
npm run pratinjau   # emulator Apps Script lokal, http://localhost:8787
npm run e2e         # Playwright
```

## Larangan isi

- Jangan menyalin NIK, NPWP, nomor rekening, nomor telepon pribadi, atau alamat pribadi ke repo. Repo ini publik.
- Data uji memakai nilai yang jelas palsu, misalnya `080000000001`.
- Angka, logo, atau statistik yang belum ada ditulis sebagai placeholder jujur.

## Keadaan yang belum terbukti

Periksa ulang sebelum mengandalkannya:
- Kode belum pernah dijalankan di Google Apps Script sungguhan.
- Modul belum diintegrasikan ujung ke ujung.
- Redaksi dokumen hukum masih draf.
- Lisensi data batas wilayah di `video/SUMBER-DATA.md` belum dikonfirmasi.

## Bila macet

| Gejala | Periksa |
|---|---|
| Tes gagal setelah menambah kolom | Kolom baru hanya boleh di akhir `SIPAKAT.HEADERS` di `src/Config.gs` |
| Fungsi tidak bisa dipanggil dari klien | Nama berakhiran `_` memang tidak bisa dipanggil klien |
| Emulator menolak API | API itu tidak ada di daftar "API yang boleh dipakai" di `docs/KONTRAK.md` |
| Render video berhenti dengan galat petak | `video/public/tiles/` kosong, jalankan `node scripts/unduh-data.mjs` |
