# Data aset awal 2026 (BTT APBD Kab. Banjar TA 2026)

Status: FINAL 42 baris (keputusan pengguna). Data mesin: `seed-aset-2026.json`; impor: `imporAsetAwal2026()` di `src/SeedAset2026.gs`.

## Sumber dan tanggal baca (19 Desember 2026)
- Sheet Drive "Rekap_Realisasi_RAB_vs_Kontrak_Per_Tahap" (id 1A16fXwG0RBQOGnb1QlJiNqeV_H-pcMdA1Ary5BeQt4w). Yang terbaca run ini hanya tab Ringkasan (nilai per tahap, catatan BBM); tab rincian per paket tidak dibaca ulang [VERIFIKASI: volume per paket dari tab rincian].
- Daftar 42 baris dengan kode paket: laporan sesi sebelumnya `docs/arsip-sesi-1/teks-016.md` (dibaca dari Drive 17 Nov 2026).
- Catatan Ringkasan yang relevan: nilai kontrak diambil dari folder 10_Pengadaan_Darurat_Per_Tahap per 8 Nov 2026; "GPS tanpa kontrak" (Tahap II); "P12 CV Buana Jaya Perkasa".
- RAB_BTT_Tahap_III revisi (selang, nozzle, Y connector): tidak dibaca ulang run ini; tambahan dalam draf itu tidak masuk daftar final.

## Aturan pengisian
- kode_barang = `BTT26-<kode paket>-<urut>`, kunci idempotensi. GPS tanpa paket: `BTT26-T2NP-01`.
- kondisi 'Baik' = asumsi awal sampai stock opname.
- cadangan_siaga = 0 di semua baris. [NEEDS: angka cadangan siaga ditetapkan Kepala Pelaksana BPBD.]
- dapat_dipinjam FALSE: laptop, printer, kedua drone. kritis_karhutla TRUE: alkon, selang canvas, nozzle, jet shooter, mobil tangki.
- lokasi_id kosong di JSON; impor mengisi LOKASI Gudang pertama (atau LOKASI pertama). Tanpa harga.

## Total utama
Alkon 180 unit, selang canvas 270 roll, selang spiral 400 m, nozzle 80, jet shooter 57, drat 125, respirator 800, goggle 460, head lamp 300, mobil tangki 3, mobil 4x4 1, motor trail 5, drone 2 set.

## Perbedaan dan catatan
- Drone: muncul di T1-P02 dan T3-P06 (teks-016 juga menyebut T1-P14 sebagai kemungkinan ganda). Keputusan pengguna: 2 set, 1 BPBD, 1 diserahkan ke Damkar sesuai BAST. Keduanya disimpan, tidak ditandai hilang, dapat_dipinjam FALSE sampai pengguna menetapkan paket mana yang ke Damkar.
- Mobil tangki T3-P01: Drive memuat versi 2 dan 3 unit; ditetapkan 3 unit.
- Power station T3-P08 (2) dan printer T3-P09 (4) dari baris RAB; GPS (2) tanpa kontrak.
- T1-P02 memuat jet shooter, drone dan sarung tangan sekaligus menurut teks-016 [VERIFIKASI: cocokkan kode paket dengan berkas kontrak].
- Pencarian Drive 19 Des 2026 menemukan `DRAF_BA_Penerimaan_Tandon_PT_Tedmond_Indonesia_08-12-2026` (pdf/docx, folder sendiri). Tandon TIDAK masuk 42 baris final; isinya belum dibaca [VERIFIKASI: tanyakan pengguna apakah tandon dicatat terpisah].
- Tidak ditemukan untuk: pinjam pakai, Sekumpul, KIB, inventaris, gudang (hasil lain: ringkasan auditor, tidak relevan).
