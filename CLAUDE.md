# SIPAKAT BPBD Banjar — Kontrak Proyek

**SIPAKAT** = **Si**stem **P**emantauan **A**lat **K**ebencanaan **T**erpadu ("bapakat", bahasa Banjar: bermufakat).
Versi 2: portal pinjam pakai peralatan karhutla dan peralatan kebencanaan lain milik BPBD Kabupaten Banjar.

Rincian model data, tanda tangan fungsi, dan pembagian file: **`docs/KONTRAK.md`** (wajib dibaca sebelum menulis kode).
Arah visual: **`DESIGN.md`**. Dasar hukum: `docs/hukum/DASAR-HUKUM.md`.

## Stack
- Google Apps Script (V8) lewat `clasp`, kode di `src/` (rootDir). Database Google Sheets. Berkas di Google Drive.
- Portal publik: Web App `doGet` (Execute as Me, akses Anyone) + Leaflet 1.9.4 + OpenStreetMap.
- Admin: dialog di Google Sheets (menu "SIPAKAT"). Bukan lewat Web App.
- Pratinjau lokal tanpa akun Google: `npm run pratinjau` (emulator Apps Script di `tools/pratinjau/`).
- Tes: `npm test` (= `node --test tests/*.test.js`), e2e: `npm run e2e`.

## Aturan wajib
1. Semua `.gs` berbagi scope global. Fungsi internal berakhiran `_` (tidak bisa dipanggil klien). Konstanta hanya di `src/Config.gs`.
2. Setiap fungsi server **tanpa** `_` yang menyentuh data memanggil `requireAdmin_()` di baris pertama. Pengecualian: `doGet`, fungsi `publik*`, `onOpen`, fungsi murni.
3. Fungsi `publik*` adalah batas kepercayaan: validasi semua masukan, batasi panjang, jangan pernah mengembalikan `telepon`, `email`, `nip_pj`, `pin_hash`, `catatan` internal, atau jumlah stok.
4. **Publik tidak boleh melihat jumlah stok per jenis.** Peta hanya mengirim `nama_lokasi, jenis_lokasi, kecamatan, lat, lng, total_unit`. Katalog hanya mengirim label `Tersedia`/`Terbatas`/`Tidak tersedia`.
5. Tanggal disimpan sebagai teks `yyyy-MM-dd`; waktu `yyyy-MM-ddTHH:mm:ss` (WITA).
6. Kolom dipetakan menurut urutan `SIPAKAT.HEADERS`. Kolom baru hanya ditambah di akhir.
7. Logika yang bisa murni (tanpa API Google) ditulis murni agar bisa dites di Node: `Stok.gs`, `Skema.gs`, `Agregasi.gs`, `BaParser.gs`, `DokumenTemplate.gs`, `DasarHukum.gs`, bagian murni `Permohonan.gs` dan `Pengingat.gs`.
8. UI menulis data pengguna lewat `textContent`, bukan `innerHTML`. Bahasa UI: Indonesia.
9. Hanya pakai API Google yang tercantum di `docs/KONTRAK.md` bagian "API yang boleh dipakai" (emulator pratinjau meniru daftar itu).

## Aturan isi
- Jangan mengarang angka, tanggal, nama pejabat, atau nomor pasal. Yang belum pasti ditulis `[VERIFIKASI: ...]` atau `[NEEDS: ...]`.
- Jangan membuat tanggal mundur. Jangan membuat atau mengubah dokumen yang sudah ditandatangani.
- Jangan menyalin NIK, NPWP, nomor rekening, nomor telepon pribadi, atau alamat pribadi ke repo.
- Nama logo/foto/statistik yang belum ada ditulis sebagai placeholder jujur, bukan dikarang.

## Tiga skema (inti hukum)
| Peminjam | Skema | Dokumen |
|---|---|---|
| Pemerintah pusat, pemerintah daerah lain | Pinjam Pakai | Persetujuan Bupati, Perjanjian (Pengelola Barang/Sekda + peminjam), BAST, BA Pengembalian |
| Perangkat daerah Pemkab Banjar | Penggunaan Sementara | Kesepakatan tertulis, BAST, BA Pengembalian |
| Desa, kelompok masyarakat, relawan, panitia | Penempatan Dukungan Operasional | BA Penempatan, Surat Pernyataan, BA Pengembalian. Barang tetap dioperasikan dan diawasi petugas BPBD |

## Git
Agen tidak membuat commit; integrator utama yang commit.
