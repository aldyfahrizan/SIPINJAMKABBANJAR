# DESIGN.md — arah visual SIPAKAT

> **Status: draf arah, belum dikonfirmasi pemilik (Aldy).** Disusun integrator dari konteks instansi,
> bukan dari panduan merek resmi. Bila BPBD punya panduan warna/logo resmi, file ini diganti.

## Design Read
Membaca ini sebagai: **portal layanan publik pemerintah daerah** untuk **aparat, relawan, dan warga yang
mengajukan peminjaman peralatan dari ponsel di lapangan**, dengan bahasa visual **papan kerja gudang
logistik: lugas, padat informasi, kontras tinggi**.

**Dial: ENERGY 1 / RHYTHM 1 / MOTION 1.** Layanan publik saat darurat; yang dikejar adalah cepat
terbaca dan cepat selesai, bukan kesan.

## Identitas
- **Motif identitas: "label gudang".** Kode tiket, kode barang, dan status tampil sebagai label
  persegi bersudut potong (satu sudut kanan-atas terpotong 8px), huruf tabular. Motif ini dipakai
  berulang di katalog, tiket, dan tabel admin, tidak di tempat lain.
- **Satu aksen:** oranye BPBD, hanya untuk aksi utama per layar dan garis status siaga.
- **Fokus per layar:** satu tombol utama. Aksi lain berupa tombol garis atau tautan.

## Warna (alasan satu baris)
| Token | Nilai | Dipakai untuk | Alasan |
|---|---|---|---|
| `--tinta` | `#1B1F23` | teks utama | kontras 15:1 di atas kertas, terbaca di bawah matahari |
| `--tinta-2` | `#4A5158` | teks sekunder | 7.6:1, tetap lolos AA |
| `--kertas` | `#FBFAF7` | latar | putih hangat, tidak silau di layar ponsel murah |
| `--bidang` | `#F1EEE8` | latar panel/tabel | pemisah tanpa bayangan |
| `--garis` | `#C9C3B8` | garis tepi | struktur tabel dan label |
| `--aksen` | `#B93A0E` | tombol utama, tautan aktif | oranye instansi kebencanaan, digelapkan agar teks putih 5.6:1 |
| `--aksen-lembut` | `#FCE9DF` | latar sorot | menandai baris terpilih |
| `--aman` | `#1E6B3A` | status Tersedia/Selesai | fungsional, selalu disertai teks |
| `--awas` | `#8A5A00` | status Terbatas/menunggu | fungsional, selalu disertai teks |
| `--bahaya` | `#A1241C` | status Tidak tersedia/Ditolak/terlambat | fungsional, selalu disertai teks |

Palet inti: tinta, kertas, aksen. Hijau/kuning/merah adalah warna status, bukan dekorasi, dan tidak
pernah berdiri tanpa label teks.

## Tipografi
- Keluarga: tumpukan font sistem (`system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif`).
  Alasan: tidak ada unduhan font di jaringan lapangan yang lambat, dan HtmlService tidak menjamin
  font eksternal termuat.
- Angka dan kode: `font-variant-numeric: tabular-nums`; kode tiket memakai `ui-monospace` hanya pada
  label gudang, agar karakter mirip (0/O, 1/l) terbedakan saat dibacakan lewat radio/telepon.
- Skala: 16px dasar, judul halaman 24px, judul bagian 18px. Tidak ada huruf kapital ber-tracking lebar.

## Bentuk dan ruang
- Radius 4px untuk input dan tombol, 0 untuk tabel, sudut potong untuk label gudang. Tidak ada pil.
- Tanpa bayangan kecuali dialog (satu tingkat elevasi). Tanpa gradien, tanpa blur.
- Jarak: kelipatan 4px; antarbagian 24px di ponsel, 32px di layar lebar.
- Target sentuh minimal 44px.

## Tema
Hanya tema terang. Alasan: dipakai siang hari di lapangan dan di kantor; satu tema yang teruji lebih
aman daripada dua tema setengah teruji.

## Gerak
Hanya transisi status fokus/hover (120ms) dan indikator memuat. Dihentikan pada
`prefers-reduced-motion: reduce`.

## Aset
- Logo: belum ada berkas resmi. Tulis nama "SIPAKAT" sebagai teks. Jangan menggambar logo.
- Foto barang: dari kolom `foto_url`; bila kosong tampilkan kotak berlabel jenis barang, bukan gambar karangan.
- Tidak ada statistik, testimoni, atau klaim selain angka yang dihitung dari data.

## Ikon
Tanpa pustaka ikon. Status memakai teks; peta memakai penanda bawaan Leaflet dengan angka total unit.
Alasan: tidak ada ketergantungan tambahan dan tidak ada ikon generik.
