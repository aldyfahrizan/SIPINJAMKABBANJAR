# KONTRAK BERSAMA — SIPAKAT v2

Dokumen ini mengikat semua agen. Nama fungsi, bentuk data, dan pemilik file di bawah TIDAK boleh
diubah sepihak. Bila kontrak ternyata kurang, tulis kebutuhan itu di laporan akhir Anda, jangan
mengubah file milik agen lain. Konstanta ada di `src/Config.gs` (sudah ditulis, baca dulu).

## 1. Apa yang dibangun

Portal peminjaman peralatan kebencanaan BPBD Kabupaten Banjar, fokus peralatan karhutla.

**Publik (Web App, tanpa login):**
1. Beranda + peta titik dukungan (hanya total unit per titik) + status siaga karhutla.
2. Katalog peralatan dan paket (tanpa angka stok; hanya label ketersediaan untuk periode yang dipilih).
3. Cek skema: pilih kategori peminjam, dapat skema hukum + daftar dokumen.
4. Ajukan permohonan (identitas, keperluan, lokasi, periode, barang/paket, unggah surat) → kode tiket + PIN.
5. Lacak tiket (kode + PIN): status, linimasa, barang, dokumen; ajukan perpanjangan; batalkan.

**Admin (dialog di Google Sheets):**
6. Ringkasan + kesiapsiagaan karhutla (stok alat kritis vs cadangan siaga) + yang jatuh tempo.
7. Aset, lokasi, paket peralatan.
8. Permohonan: verifikasi skema → setujui (cek stok per periode + cadangan siaga) → serah terima
   (checklist kondisi) → pengembalian (sebagian/penuh, rusak/hilang → penyesuaian aset otomatis).
9. Dokumen otomatis ke Drive: perjanjian, kesepakatan, BAST, BA penempatan, surat pernyataan, BA pengembalian.
10. Pengingat jatuh tempo harian lewat email, perpanjangan.
11. Scan BA dari folder Drive (OCR) menjadi draf permohonan.
12. Pengaturan (status siaga, pejabat penanda tangan, format nomor, kontak publik).

**Sengaja tidak dibuat** (catat bila ada yang meminta): login pemohon, label QR, notifikasi WhatsApp/SMS,
kalender visual, multi-instansi, aplikasi seluler, tarif sewa (badan usaha tidak dilayani).

## 2. Model data
Urutan kolom persis `SIPAKAT.HEADERS`. Semua nilai dibaca Repo sebagai teks/angka; boolean lewat `benar_()`.

| Sheet | Catatan |
|---|---|
| ASET | satu baris = satu kelompok barang sejenis di satu lokasi dengan satu kondisi. `kategori` ∈ `KATEGORI_ASET`. `dapat_dipinjam`, `kritis_karhutla` boolean. `cadangan_siaga` angka unit yang wajib tinggal di gudang saat status siaga aktif. |
| LOKASI | `publik` boolean; `lat`/`lng` angka desimal. |
| PAKET, PAKET_ITEM | paket = daftar `aset_id` + `jumlah` per paket (mis. "Paket pompa jinjing"). |
| PEMINJAMAN | `sumber` ∈ `SUMBER_PERMOHONAN`; `status` ∈ `STATUS`; `skema` = NILAI `SKEMA` (mis. `'Pinjam Pakai'`) atau `''` bila belum ditetapkan; `kategori_peminjam` = KUNCI `KATEGORI_PEMINJAM` (mis. `'DESA'`). `lat`/`lng` lokasi penggunaan. `lokasi_id` opsional (titik LOKASI tempat barang ditempatkan). `tampil_peta` boolean. `tindak_lanjut` ∈ `''`,`'Perlu'`,`'Selesai'`. `pengingat_terakhir` = `'yyyy-MM-dd|JENIS'`. |
| PINJAM_ITEM | `nama_barang`, `satuan` = salinan saat diajukan. Angka kosong dibaca 0. |
| PERPANJANGAN | `status` ∈ `STATUS_PERPANJANGAN`; `diajukan_oleh` ∈ `'Portal'`,`'Admin'`. |
| DOKUMEN | satu baris per dokumen terbit. `jenis_dok` = KUNCI `JENIS_DOK`. Nomor unik per `jenis_dok` per tahun. |
| LOG | jejak audit, hanya tambah. |
| PENGATURAN | kunci → nilai. Lihat bagian 7. |

### Aturan stok (pemilik: `Stok.gs`)
- `jumlah_layak(aset)` = `jumlah` bila `kondisi ∈ KONDISI_LAYAK` dan `dapat_dipinjam`, selain itu 0.
- Sebuah peminjaman menahan stok bila `status ∈ STATUS_MENAHAN_STOK`.
  - `Disetujui`: menahan `jumlah_disetujui`.
  - `Diserahkan`/`Kembali Sebagian`: menahan `jumlah_serah − jumlah_kembali − jumlah_hilang` (minimal 0).
- Jendela tahan = `tanggal_mulai` s.d. `tanggal_selesai` (inklusif). Bila barang masih di luar dan
  `hariIni > tanggal_selesai` (terlambat), jendela dianggap terbuka sampai `'9999-12-31'`.
- `terpakai(aset, mulai, selesai)` = jumlah tahanan semua peminjaman yang jendelanya beririsan dengan
  periode (batas atas yang aman; tidak menghitung puncak harian).
- `tersedia = jumlah_layak − terpakai` (minimal 0).
- `cadangan` = `cadangan_siaga` bila `kritis_karhutla` dan status siaga ∈ `STATUS_SIAGA_AKTIF`, selain itu 0.
- `boleh_dipinjam = max(0, tersedia − cadangan)`.
- Label publik: `boleh_dipinjam <= 0` → `Tidak tersedia`; `<= max(1, ceil(0.2 × jumlah_layak))` → `Terbatas`; selain itu `Tersedia`.

### Total unit peta publik (pemilik: `Agregasi.gs`)
Per LOKASI `publik` dengan koordinat sah: `Σ jumlah` aset layak di lokasi itu `−` unit yang sedang di
luar (status ∈ `STATUS_DI_LUAR`) dari aset lokasi itu. Per PEMINJAMAN berstatus ∈ `STATUS_DI_LUAR`,
`tampil_peta` benar, koordinat sah: satu titik `jenis_lokasi: 'Titik Dukungan'`,
`nama_lokasi: 'Dukungan peralatan ' + jenis_kejadian`, `kecamatan`, koordinat dibulatkan 3 desimal,
`total_unit` = unit yang masih di luar. Titik bertotal 0 dibuang. Tidak ada field lain.

## 3. Mesin status (pemilik: `Peminjaman.gs`)
`SIPAKAT.TRANSISI` adalah satu-satunya sumber. Aturan tambahan:
- `Diverifikasi` mensyaratkan `skema` terisi dan cocok dengan aturan `Skema.gs` (admin boleh menimpa dengan catatan).
- `Disetujui` mensyaratkan `skema` terisi, `jumlah_disetujui` tiap item ≥ 0 dan minimal satu > 0,
  lolos `stokValidasiItem`. Pelanggaran cadangan siaga hanya boleh lewat bila `abaikan_cadangan` benar
  dan `alasan` terisi (dicatat di LOG).
- `Diserahkan` mensyaratkan dokumen pokok skema sudah terbit di DOKUMEN (lihat `skemaSyarat`),
  `tanggal_serah`, `petugas_serah`, `jumlah_serah` ≤ `jumlah_disetujui`.
- Pengembalian: `jumlah_kembali + jumlah_hilang` kumulatif ≤ `jumlah_serah`; `jumlah_rusak ≤ jumlah_kembali`.
  Semua item lunas → `Selesai`, belum → `Kembali Sebagian`.
- Rusak/hilang saat kembali: `ASET.jumlah` dikurangi `(rusak + hilang)`; untuk yang rusak dibuat
  baris ASET baru (salinan, `jumlah = rusak`, `kondisi = kondisi_kembali`, `dapat_dipinjam = FALSE`,
  `keterangan` merujuk id peminjaman); `tindak_lanjut = 'Perlu'`. Semua dalam satu `repoWithLock_`.
- Setiap perubahan status: `logAksi_`, `petaHapusCache_()`, dan `notifStatus_()` (gagal kirim email tidak boleh menggagalkan transaksi).

## 4. Fungsi per file

Tanda `(A)` = `requireAdmin_()` baris pertama. `(P)` = publik, validasi penuh. `(M)` = murni, bisa dites di Node.

### `src/Repo.gs`
- `repoGetAll_(kunci)` → `[obj]` (cache per eksekusi). `repoGetById_(kunci, id)` → `obj|null`.
- `repoInsert_(kunci, obj)` → obj tersimpan (mengisi `id`, `dibuat`, `diubah` bila kolomnya ada).
- `repoUpdate_(kunci, id, patch)` → obj. `repoDelete_(kunci, id)` → boolean. `repoNextId_(kunci)` → `'PJM-000123'`.
- `repoWithLock_(fn)` → hasil `fn` (bisa bersarang; `repoInvalidate_()` tepat setelah kunci didapat).
- `repoInvalidate_()`. `logAksi_(aksi, entitas, id, ringkasan)`.
- `pengaturanGet_(kunci, bawaan)` → string. `pengaturanSet_(kunci, nilai)`.
- Semua teks yang ditulis dan berawalan `=`, `+`, `-`, `@` diberi awalan `'` (anti formula injection),
  kecuali angka sah. Baris header dicek terhadap `HEADERS`; tidak cocok → galat yang menyuruh jalankan Setup awal.

### `src/Setup.gs`
- `setupSipakat()` (A): buat/lengkapi sheet + header (mengisi sel header kosong di posisinya), folder Drive,
  baris PENGATURAN bawaan (tanpa menimpa nilai yang sudah ada), garam tiket di Script Properties.
- `getSpreadsheet_()`, `getFolderId_(kunciFolder)`, `pastikanSheet_(kunci)`.
- `seedContoh()` (A): data contoh kecil yang jelas bertanda CONTOH (tidak memakai nama orang nyata).
- `pasangPemicuOtomatis()` (A): pemicu `scanBaFolder` tiap 15 menit dan `pengingatHarian` tiap hari jam 07.

### `src/Stok.gs` (M)
- `stokJumlahLayak(aset)` → number.
- `stokTahanan(pinjam, item)` → number unit yang ditahan item itu saat ini.
- `stokJendela(pinjam, hariIni)` → `{mulai, selesai}`.
- `stokTersediaPeriode(asetList, pinjamList, itemList, mulai, selesai, opsi)` →
  `{ [aset_id]: {jumlah_layak, terpakai, tersedia, cadangan, boleh_dipinjam} }`;
  `opsi = {kecualiPinjamId, hariIni, statusSiaga}`.
- `stokValidasiItem(items, asetList, pinjamList, itemList, mulai, selesai, opsi)` →
  `{ok, galat:[{aset_id, kode, pesan}]}`; `items = [{aset_id, jumlah}]`;
  `kode ∈ 'ASET_TIDAK_ADA','TIDAK_DAPAT_DIPINJAM','STOK_KURANG','DI_BAWAH_CADANGAN'`.
  `DI_BAWAH_CADANGAN` tidak dihitung galat bila `opsi.abaikanCadangan`.
- `stokLabelPublik(info)` → `'Tersedia'|'Terbatas'|'Tidak tersedia'`.
- `kesiapanKarhutla(asetList, pinjamList, itemList, hariIni, statusSiaga)` →
  `{status_siaga, total_unit, siap, di_luar, tidak_layak, persen_siap, per_aset:[{aset_id, nama_barang, jumlah_layak, di_luar, tersedia, cadangan, kurang_dari_cadangan}], peringatan:[string]}`
  (hanya aset `kritis_karhutla`).

### `src/Skema.gs` (M)
- `skemaDaftarKategori()` → `[{kunci, label, skema}]`.
- `skemaTentukan(kategoriKunci, instansi)` → `{skema, dilayani, alasan, perlu_verifikasi, catatan}`.
  `skema` = nilai `SKEMA` atau `''`. Nama instansi dipakai untuk uji silang (mis. kategori `OPD_BANJAR`
  tetapi nama memuat "Kabupaten Tapin" → `perlu_verifikasi: true`). `BADAN_USAHA` → `dilayani: false`.
- `skemaSyarat(skema, lamaHari)` → `{dokumen:[{jenis_dok, label, wajib, tahap}], penandatangan:[string], batas_hari, peringatan:[string]}`.
  `tahap ∈ 'sebelum_serah','saat_serah','saat_kembali'`. Dokumen yang tidak dibuat sistem (mis. surat
  permohonan, persetujuan Bupati) memakai `jenis_dok: ''`.
- `skemaInfo(skema)` → `{judul, ringkas, dasar:[{peraturan, pasal, isi, status}]}` dari `DASAR_HUKUM`
  (`DasarHukum.gs`); bila data belum ada kembalikan `dasar: []`.

### `src/DasarHukum.gs` (M, data)
- `var DASAR_HUKUM = { 'Pinjam Pakai': {...}, 'Penggunaan Sementara': {...}, 'Penempatan Dukungan Operasional': {...}, umum: [...] }`
  dengan bentuk `skemaInfo`. `status ∈ 'T'` (terverifikasi dari JDIH resmi), `'S'` (sumber sekunder), `'V'` (perlu verifikasi).
- `dasarHukumUntukDokumen(jenisDok)` → `[string]` butir "Dasar" untuk dokumen.

### `src/Aset.gs`
- `asetList(filter)` (A) → `[aset + {nama_lokasi, tersedia_sekarang}]`; `filter = {kategori, lokasi_id, kondisi, cari}`.
- `asetSave(obj)` (A), `asetDelete(id)` (A, ditolak bila dirujuk PINJAM_ITEM aktif), `asetRekap()` (A).
- `lokasiList()` (A), `lokasiSave(obj)` (A), `lokasiDelete(id)` (A, ditolak bila dirujuk aset).
- `paketList()` (A) → `[paket + {items:[{aset_id, nama_barang, satuan, jumlah}]}]`, `paketSave(obj, items)` (A), `paketDelete(id)` (A).
- `asetValidasi_(obj)` (M) → `{ok, galat:{field: pesan}}`.

### `src/Permohonan.gs`
- `permohonanValidasi_(data, konteks)` (M) → `{ok, galat:{field: pesan}, bersih}`.
  `konteks = {hariIni, asetList, kategoriKunci:[...]}`. Aturan: field wajib `kategori_peminjam`,
  `instansi_peminjam`, `nama_pj`, `jabatan_pj`, `telepon`, `keperluan`, `jenis_kejadian`,
  `lokasi_penggunaan`, `kecamatan`, `tanggal_mulai`, `tanggal_selesai`, `items` (1..`ITEM_PER_PERMOHONAN`,
  `jumlah` bilangan bulat 1..9999, `aset_id` ada dan `dapat_dipinjam`), `setuju_ketentuan === true`.
  `tanggal_mulai ≥ hariIni`, `tanggal_selesai ≥ tanggal_mulai`, lama ≤ batas skema. Email opsional
  tetapi harus sah bila diisi. Teks dipangkas, karakter kendali dibuang, panjang dibatasi `BATAS`.
  `lat`/`lng` opsional, harus dalam kotak Kalimantan Selatan (lat −4.5..−1.0, lng 114.0..117.0).
- `permohonanSimpan_(bersih, berkas)` → `{id, kode_tiket, pin}`; menulis PEMINJAMAN (`status: Diajukan`,
  `sumber: Portal`, `skema` dari `skemaTentukan` bila yakin, selain itu `''`) + PINJAM_ITEM dalam satu kunci.
- `tiketBuatKode_()` → `'SPK-' + yyMM + '-' + 5 karakter` (alfabet tanpa 0/O/1/I/L), unik.
- `tiketBuatPin_()` → 6 digit. `tiketHashPin_(pin, id)` → hex SHA-256 dengan garam `PROP.GARAM`.
- `tiketCocok_(kode, pin)` → baris peminjaman atau melempar galat generik; menghitung salah PIN per kode
  di CacheService (`PIN_SALAH_MAKS` per `PIN_KUNCI_DETIK`).
- `publikBatas_(kunci, maks, detik)` → melempar bila kuota habis (CacheService).
- `formToken_()` → token bertanda tangan HMAC berisi waktu; `formTokenSah_(token)` → memeriksa umur
  `FORM_MIN_DETIK..FORM_MAKS_DETIK`.
- `unggahSurat_(berkas, kode)` → url; `berkas = {nama, mime, base64}`; cek ukuran, MIME, magic bytes; file privat.
- `permohonanUntukPublik_(p, items, dokumen, perpanjangan)` (M) → objek aman untuk `publikLacak` (lihat PublicApi).

### `src/PublicApi.gs`
- `doGet(e)` → `?format=json` mengembalikan `publikDataPeta()` sebagai JSON; selain itu templat `public/Index`.
  Menyetel judul, meta viewport, `XFrameOptionsMode.DEFAULT`.
- `include_(nama)` → isi file HTML (dipakai templat publik dan admin).
- `publikAwal()` (P) → `{nama, versi, portal_aktif, status_siaga, peta:{LAT,LNG,ZOOM}, kategori_peminjam:[{kunci,label}], jenis_kejadian:[...], kecamatan:[...], batas:{unggah_byte, item, hari_per_skema}, kontak_publik, token_form}`.
- `publikDataPeta()` (P) → `{titik:[{nama_lokasi, jenis_lokasi, kecamatan, lat, lng, total_unit}], ringkasan:{jumlah_titik, total_unit}, diperbarui}`.
- `publikKatalog(mulai, selesai)` (P) → `{periode:{mulai, selesai}, barang:[{aset_id, nama_barang, kategori, jenis, merk, tipe, satuan, ketersediaan, foto_url}], paket:[{paket_id, nama_paket, kategori, deskripsi, isi:[{aset_id, nama_barang, satuan, jumlah}], ketersediaan}]}`.
  Barang sejenis di beberapa lokasi tetap satu entri per `aset_id`. Tanpa angka stok.
- `publikCekSkema(kategoriKunci, instansi, lamaHari)` (P) → gabungan `skemaTentukan` + `skemaSyarat` + `skemaInfo`.
- `publikAjukan(data)` (P) → `{ok:true, kode_tiket, pin, skema, syarat}` atau `{ok:false, galat:{field:pesan}}`.
  `data` = field `permohonanValidasi_` + `token_form`, `situs_web` (honeypot, harus kosong), `berkas` opsional.
- `publikLacak(kode, pin)` (P) → `{kode_tiket, status, skema, instansi_peminjam, keperluan, jenis_kejadian, kecamatan, tanggal_mulai, tanggal_selesai, tanggal_serah, tanggal_kembali, terlambat_hari, alasan_tolak, items:[{nama_barang, satuan, jumlah_diminta, jumlah_disetujui, jumlah_serah, jumlah_kembali}], linimasa:[{status, tanggal}], dokumen:[{label, nomor, tanggal, terbit}], syarat, perpanjangan:[{tanggal_selesai_baru, status, dibuat}], boleh:{batal, perpanjang}}`.
- `publikAjukanPerpanjangan(kode, pin, tanggalBaru, alasan)` (P) → `{ok, pesan}`.
- `publikBatalkan(kode, pin, alasan)` (P) → `{ok, pesan}` (hanya saat `Diajukan`/`Diverifikasi`).
- Galat ke publik selalu generik ("Kode tiket atau PIN tidak cocok."); rincian teknis hanya ke `console.error`.

### `src/Peta.gs`
- `petaDataPublik_()` → bentuk `publikDataPeta` (cache `CACHE.PETA`, `CACHE_PETA_DETIK`). `petaHapusCache_()`.

### `src/Agregasi.gs` (M)
- `agregasiPetaPublik(lokasiList, asetList, pinjamList, itemList)` → `[titik]`. `ringkasanPublik(titik)` → `{jumlah_titik, total_unit}`.

### `src/Peminjaman.gs`
- `pinjamList(filter)` (A) → ringkas, `filter = {status, skema, cari, jatuh_tempo}`; tambah `terlambat_hari`, `jumlah_item`.
- `pinjamGet(id)` (A) → peminjaman + `items`, `dokumen`, `perpanjangan`, `transisi_berikut`, `syarat`, `saran_skema`, `cek_stok` (hasil `stokValidasiItem` untuk jumlah diminta).
- `pinjamSimpan(header, items)` (A) → buat (sumber `Admin`) atau ubah selama `Diajukan`/`Diverifikasi`.
- `pinjamVerifikasi(id, data)` (A); `data = {skema, catatan}`.
- `pinjamSetujui(id, data)` (A); `data = {items:[{id, jumlah_disetujui}], abaikan_cadangan, alasan}`.
- `pinjamTolak(id, alasan)` (A), `pinjamBatalkan(id, alasan)` (A).
- `pinjamSerahkan(id, data)` (A); `data = {tanggal_serah, petugas_serah, lokasi_id, tampil_peta, items:[{id, jumlah_serah, kondisi_serah}]}`.
- `pinjamKembalikan(id, data)` (A); `data = {tanggal_kembali, petugas_terima, items:[{id, jumlah_kembali, kondisi_kembali, jumlah_rusak, jumlah_hilang, catatan}]}` (nilai = tambahan kali ini, bukan kumulatif).
- `tindakLanjutSelesai(id, catatan)` (A).
- `perpanjanganList(status)` (A), `perpanjanganPutus(id, setuju, catatan)` (A) (setuju → `tanggal_selesai` peminjaman diganti, lolos cek stok dan batas skema).
- Internal untuk PublicApi: `perpanjanganAjukan_(pinjamId, tanggalBaru, alasan, oleh)`, `pinjamBatalOlehPemohon_(pinjamId, alasan)`.
- `pinjamTransisiSah_(dari, ke)` (M), `pinjamHitungKembali_(items, masukan)` (M) → `{items, lunas, galat}`.

### `src/DokumenTemplate.gs` (M) dan `src/Dokumen.gs`
- `dokDaftarUntukSkema(skema)` → `[jenis_dok]`.
- `dokIsi(jenisDok, data)` → `{judul, nomor, blok:[...]}`; blok: `{tipe:'judul', teks}`, `{tipe:'paragraf', teks, rata}`,
  `{tipe:'daftar', butir:[string], bernomor}`, `{tipe:'tabel', kepala:[string], baris:[[string]]}`,
  `{tipe:'ttd', pihak:[{sebutan, nama, jabatan, nip}]}`. Field kosong dicetak sebagai titik-titik, bukan "-".
  `data = {pinjam, items, pengaturan, nomor, tanggal, dasar:[string]}`.
- `dokNomorBerikut(format, nomorAda, tahun, bulan)` → string (seq = maksimum tahun itu + 1, 3 digit).
- `dokTeksPolos(dok)` → string (untuk tes dan pratinjau).
- `dokumenBuat(pinjamId, jenisDok)` (A) → `{id, nomor, url}`: menomori dalam kunci, membuat Google Doc di
  folder `DOKUMEN`, menulis baris DOKUMEN. Menolak jenis yang bukan milik skema peminjaman itu.
  Dokumen yang sudah ada untuk jenis yang sama tidak ditimpa; dibuat versi baru dan yang lama tetap tercatat.
- `dokumenList(pinjamId)` (A).

### `src/Pengingat.gs`
- `pengingatHitung(pinjamList, hariIni, hariSebelum)` (M) → `[{pinjam_id, jenis, hari}]`;
  `jenis ∈ 'AKAN_JATUH_TEMPO','JATUH_TEMPO','TERLAMBAT'`; melewati yang `pengingat_terakhir` sama hari dan jenis.
- `pengingatPesan(jenis, pinjam, hari, konteks)` (M) → `{subjek, isi}`. `notifPesanStatus(pinjam, konteks)` (M) → `{subjek, isi}`.
- `pengingatHarian(e)`: hanya jalan dari pemicu CLOCK asli proyek ini atau admin. Kirim ke `EMAIL_ADMIN`
  dan ke email pemohon bila ada. Menulis `pengingat_terakhir`.
- `notifPermohonanBaru_(pinjam)`, `notifStatus_(pinjam)`: `try/catch`, tidak melempar.
- Email tidak memuat PIN, telepon, atau NIP.

### `src/BaParser.gs` (M) dan `src/BaScanner.gs`
- `parseBaText(teks)` → `{jenis_ba, nomor_ba, nomor_ba_rujukan, tanggal_ba, nama_pj, instansi_peminjam, keperluan, lokasi_teks, tanggal_mulai, tanggal_selesai, items:[{nama_barang, jumlah, satuan, kondisi_kembali}], keyakinan}`;
  `jenis_ba ∈ 'PENEMPATAN','PENGEMBALIAN','PINJAM_PAKAI','SERAH_TERIMA',''`.
- `cocokkanAset(nama, asetList)` → `aset_id|''`.
- `scanBaFolder(e)`: pemicu CLOCK asli atau admin; batas waktu `SCAN_BA_MS`; OCR `Drive.Files.copy`;
  membuat PEMINJAMAN `sumber: Scan BA`, `status: Diajukan`, `file_scan_url`; skema dikosongkan bila judul BA
  dan aturan `skemaTentukan` tidak sejalan. BA pengembalian hanya ditempel sebagai catatan + `file_scan_url`
  pada peminjaman yang dirujuk; tidak mengubah stok. Berkas pindah ke `BA_DIPROSES`/`BA_GAGAL`.

### `src/Menu.gs` (pemilik: agen admin UI)
- `onOpen()`, `bukaAdmin()`, penangan menu (semua (A) kecuali `onOpen`).
- `adminAwal()` (A) → `{konfig:{STATUS, TRANSISI, SKEMA, KATEGORI_PEMINJAM, KATEGORI_ASET, KONDISI, JENIS_LOKASI, JENIS_KEJADIAN, KECAMATAN, JENIS_DOK, STATUS_SIAGA}, pengguna, url_portal}`.
- `adminRingkasan()` (A) → `{kesiapan (kesiapanKarhutla), menunggu:{diajukan, diverifikasi, disetujui}, jatuh_tempo:[...], terlambat:[...], perpanjangan_menunggu, tindak_lanjut}`.
- `pengaturanList()` (A) → `[{kunci, nilai, keterangan}]`, `pengaturanSimpan(kunci, nilai)` (A) (kunci harus sudah ada; `STATUS_SIAGA_KARHUTLA` harus ∈ `STATUS_SIAGA`).

### `src/SeedAset2026.gs` (pemilik: agen pengetahuan)
- `asetAwal2026Data_()` → array baris aset. `imporAsetAwal2026()` (A), idempoten pada (`kode_barang`).

## 5. UI

### Publik: `src/public/`
| File | Isi |
|---|---|
| `Index.html` | kerangka: `<header>` (nama, navigasi), `<main>` dengan lima `<section data-hal>`, `<footer>`; memuat `Gaya`, `Skrip`, dan lima `Hal*` lewat `<?!= include_('public/...') ?>` |
| `Gaya.html` | satu `<style>`: token `DESIGN.md`, komponen dasar (tombol, input, label gudang, tabel, pesan status, dialog) |
| `Skrip.html` | satu `<script>`: `window.SIPAKAT_UI` |
| `HalBeranda.html`, `HalKatalog.html`, `HalSkema.html`, `HalAjukan.html`, `HalLacak.html` | tiap file = isi `<section>` + `<script>` yang mendaftar ke `SIPAKAT_UI` |

`SIPAKAT_UI` (di `Skrip.html`):
- `panggil(namaFungsi, ...arg)` → Promise (membungkus `google.script.run`; galat menjadi `Error` berpesan aman).
- `daftar(nama, {judul, tampil(param)})`; `buka(nama, param)`; rute lewat `location.hash` (`#/katalog`, `#/lacak?kode=..`).
  Di dalam iframe Apps Script hash tidak selalu tersedia: router harus tetap jalan tanpa hash (state di memori).
- `awal` → hasil `publikAwal()` (Promise, sekali).
- `el(tag, atribut, anak)`, `teks(node, nilai)`, `tanggal(str)` → `'19 Desember 2026'`, `umumkan(pesan, jenis)` (area `aria-live`),
  `keadaan(wadah, 'memuat'|'kosong'|'galat', pesan)`, `keranjang` (`{ambil(), tambah(aset_id, jumlah), hapus(), kosongkan(), periode}`; disimpan di memori).
- Navigasi hanya memuat halaman yang benar-benar ada.

### Admin: `src/admin/`
`App.html` (kerangka + tab), `Gaya.html`, `Skrip.html` (`window.SIPAKAT_ADMIN`, antarmuka sama: `panggil`, `daftar`, `buka`, `el`, `keadaan`, `umumkan`, `konfig`),
`HalRingkasan.html`, `HalAset.html` (aset + lokasi + paket), `HalPermohonan.html` (daftar, rincian, verifikasi, setujui, serah, kembali, dokumen, perpanjangan), `HalPengaturan.html` (pengaturan + scan BA + impor aset 2026).

Semua UI: tanpa kerangka kerja, tanpa CDN selain Leaflet (unpkg, dengan SRI) di halaman peta. Mengikuti `DESIGN.md` dan gerbang antislop.

## 6. API Google yang boleh dipakai (emulator pratinjau meniru persis daftar ini)
- `SpreadsheetApp`: `openById`, `getActiveSpreadsheet`, `create`, `getUi` (`createMenu/addItem/addSeparator/addToUi`, `showModalDialog`, `alert`);
  Spreadsheet: `getSheetByName`, `insertSheet`, `getId`, `getUrl`; Sheet: `getName`, `getLastRow`, `getLastColumn`, `getMaxColumns`, `insertColumnsAfter`,
  `getRange(r,c,nr,nc)`, `getDataRange`, `appendRow`, `deleteRow`, `setFrozenRows`; Range: `getValues`, `setValues`, `getValue`, `setValue`, `setNumberFormat`.
- `PropertiesService.getScriptProperties()`: `getProperty`, `setProperty`, `getProperties`, `deleteProperty`.
- `CacheService.getScriptCache()`: `get`, `put(k, v, detik)`, `remove`.
- `LockService.getScriptLock()`: `waitLock`, `tryLock`, `releaseLock`, `hasLock`.
- `Session`: `getActiveUser().getEmail()`, `getEffectiveUser().getEmail()`.
- `Utilities`: `formatDate`, `getUuid`, `computeDigest(DigestAlgorithm.SHA_256, teks)`, `computeHmacSha256Signature`,
  `base64Encode`, `base64Decode`, `base64EncodeWebSafe`, `newBlob(bytes, mime, nama)`, `sleep`.
- `HtmlService`: `createTemplateFromFile(nama).evaluate()`, `createHtmlOutputFromFile(nama).getContent()`,
  HtmlOutput: `setTitle`, `addMetaTag`, `setXFrameOptionsMode`, `setWidth`, `setHeight`; `XFrameOptionsMode`.
- `ContentService.createTextOutput(teks).setMimeType(ContentService.MimeType.JSON)`.
- `DriveApp`: `getFoldersByName`, `createFolder`, `getFolderById`, `getFileById`, `getRootFolder`; Folder: `getId`, `getName`, `getUrl`,
  `getFoldersByName`, `createFolder`, `createFile(blob)`, `getFiles`, `getFilesByType`; File: `getId`, `getName`, `getUrl`, `getMimeType`,
  `getBlob`, `moveTo`, `setName`, `setSharing`, `setTrashed`, `getDateCreated`; `DriveApp.Access`, `DriveApp.Permission`; iterator `hasNext/next`.
- `Drive.Files.copy(resource, fileId, opsi)` (Advanced Service v3) untuk OCR.
- `DocumentApp`: `create(nama)`, `openById(id)`; Document: `getId`, `getUrl`, `getBody`, `saveAndClose`; Body: `appendParagraph`, `appendTable(rows)` (Table: `setBorderWidth`),
  `appendListItem`, `getText`, `setMarginTop/Bottom/Left/Right`; Paragraph: `setHeading`, `setAlignment`, `setBold`, `editAsText`; `ParagraphHeading`, `HorizontalAlignment`.
- `MailApp.sendEmail({to, subject, body, name})`, `MailApp.getRemainingDailyQuota()`.
- `ScriptApp`: `getProjectTriggers`, `newTrigger(fn).timeBased()...create()`, `deleteTrigger`, `getService().getUrl()`; Trigger: `getHandlerFunction`, `getUniqueId`, `getEventType`; `ScriptApp.EventType.CLOCK`.
- `console.log/warn/error`, `Logger.log`.
Butuh API lain? Tulis di laporan akhir; jangan dipakai diam-diam.

## 7. PENGATURAN bawaan (dibuat `setupSipakat`)
`NAMA_INSTANSI`, `ALAMAT_KANTOR`, `KONTAK_PUBLIK`, `EMAIL_ADMIN`, `PORTAL_AKTIF` (`TRUE`), `URL_PORTAL` (kosong), `STATUS_SIAGA_KARHUTLA` (`Normal`),
`HARI_PENGINGAT` (`3`), `MAKS_HARI_PENEMPATAN` (`30`, kebijakan internal, usulan), `MAKS_PERMOHONAN_PER_JAM` (`20`),
`NAMA_KEPALA_PELAKSANA`, `NIP_KEPALA_PELAKSANA`, `NAMA_PENGELOLA_BARANG`, `NIP_PENGELOLA_BARANG`,
`JABATAN_PENGELOLA_BARANG` (`Sekretaris Daerah Kabupaten Banjar selaku Pengelola Barang Milik Daerah`),
`NAMA_PETUGAS_BPBD`, `NIP_PETUGAS_BPBD`, `JABATAN_PETUGAS_BPBD`, dan `FORMAT_NOMOR_<JENIS_DOK>` untuk tiap kunci `FORMAT_NOMOR`.
Nama dan NIP pejabat dibiarkan kosong; dokumen mencetak titik-titik.

## 8. Tes
- `tests/helpers/muatGs.js`: `muatGs(['Config.gs','Stok.gs'], global)` memuat file ke `vm` dan mengembalikan konteks.
- Satu file tes per modul, milik agen modul itu: `tests/<modul>.test.js`. Jalankan hanya file Anda:
  `node --test tests/<modul>.test.js`. Tulis tes dulu, lihat gagal, baru implementasi.
- Jangan menjalankan atau memperbaiki tes milik agen lain.

## 9. Pemilik file
| Kode | Pemilik | File |
|---|---|---|
| S1 | data | `src/Repo.gs`, `src/Setup.gs`, `src/appsscript.json`, `tests/repo.test.js` |
| S2 | aturan | `src/Stok.gs`, `src/Skema.gs`, `tests/stok.test.js`, `tests/skema.test.js` |
| S3 | aset | `src/Aset.gs`, `tests/aset.test.js` |
| S4 | portal-api | `src/Permohonan.gs`, `src/PublicApi.gs`, `tests/permohonan.test.js` |
| S5 | peminjaman | `src/Peminjaman.gs`, `tests/peminjaman.test.js` |
| S6 | dokumen | `src/DokumenTemplate.gs`, `src/Dokumen.gs`, `tests/dokumen.test.js` |
| S7 | pengingat | `src/Pengingat.gs`, `tests/pengingat.test.js` |
| S8 | scan-ba | `src/BaParser.gs`, `src/BaScanner.gs`, `tests/baParser.test.js`, `tests/fixtures/ba-*.txt` |
| S9 | peta | `src/Agregasi.gs`, `src/Peta.gs`, `tests/agregasi.test.js` |
| U0 | kerangka publik | `src/public/Index.html`, `Gaya.html`, `Skrip.html` |
| U1 | beranda+katalog | `src/public/HalBeranda.html`, `HalKatalog.html` |
| U2 | ajukan | `src/public/HalAjukan.html` |
| U3 | lacak+skema | `src/public/HalLacak.html`, `HalSkema.html` |
| A0 | kerangka admin | `src/Menu.gs`, `src/admin/App.html`, `Gaya.html`, `Skrip.html`, `HalRingkasan.html` |
| A1 | admin aset | `src/admin/HalAset.html` |
| A2 | admin permohonan | `src/admin/HalPermohonan.html` |
| A3 | admin pengaturan | `src/admin/HalPengaturan.html` |
| T1 | emulator | `tools/pratinjau/**`, `tests/pratinjau.test.js` |
| T2 | uji lintas | `tests/security.test.js`, `tests/kontrak.test.js`, `tests/e2e/**`, `playwright.config.js` |
| H1–H3 | hukum & pengetahuan | `knowledge/**`, `src/SeedAset2026.gs`, `tests/seed.test.js` |
| H4 | integrator hukum | `docs/hukum/**`, `src/DasarHukum.gs`, `tests/dasarHukum.test.js` |
| D1 | dokumentasi | `README.md`, `docs/ARSITEKTUR.md`, `docs/KEAMANAN.md`, `docs/PANDUAN-*.md`, `.claude/skills/run/**` |

## 10. Dasbor (ditambahkan setelah agen jalur berjalan; dikerjakan di tahap integrasi)
Mengikuti skill `dashboard-layout` dan `data-display`. Tanpa pustaka grafik: batang dari HTML/CSS atau SVG sebaris.
Semua angka dihitung dari Sheet; tidak ada angka contoh. Setiap grafik punya tabel padanan.

### Dasbor admin (`admin/HalRingkasan.html`, data `adminRingkasan()`)
Pemakai: staf Bidang Kedaruratan dan Logistik, dibuka harian. Pertanyaan dan bentuknya:
| Pertanyaan | Bentuk | Lanjutannya |
|---|---|---|
| Berapa alat karhutla siap pakai sekarang, ada yang di bawah cadangan? | angka "N dari M unit siap" + batang mendatar per alat kritis, diurutkan dari yang paling kurang, garis penanda cadangan | buka aset itu |
| Alat sedang di mana? | satu batang bertumpuk: di gudang / di luar / tidak layak, berlabel langsung | buka daftar peminjaman berjalan |
| Permohonan mana menunggu saya? | lima angka antrean (Diajukan, Diverifikasi, Disetujui belum diserahkan, perpanjangan, tindak lanjut) | buka tab Permohonan terfilter |
| Apa yang jatuh tempo atau terlambat? | tabel, terlambat paling lama di atas | buka rincian tiket |
| Seberapa ramai permohonan? | batang per bulan, 12 bulan terakhir, mulai dari nol; kosong bila belum ada data | tidak ada |
Tambahan bentuk `adminRingkasan()`: `komposisi:{di_gudang, di_luar, tidak_layak}`, `per_bulan:[{bulan:'yyyy-MM', jumlah}]` (12 entri, nol disertakan), `per_skema:[{skema, berjalan}]`.

### Dasbor publik (`public/HalBeranda.html`, data `publikDataPeta()`)
Pemakai: warga, aparat desa, relawan; sesekali. Hanya total unit, tidak pernah per jenis.
Angka: jumlah titik, total unit, status siaga, waktu pembaruan. Peta titik. Batang mendatar total unit per kecamatan
(dijumlah di klien dari `titik`), diurutkan, dengan tabel padanan.

### Keadaan
Pertama dipakai (belum ada aset: arahkan ke Setup awal/impor), memuat, kosong, galat dengan "Coba lagi", nama panjang, nilai nol dan sangat besar.
Hanya tema terang (lihat DESIGN.md). Diperiksa di 1440, 1280, 768, 375 px dan hanya-papan-ketik.

## 11. Video peta dan skill proyek (ditambahkan atas permintaan pemilik)
- `video/`: proyek Remotion terpisah (punya `package.json` sendiri, tidak ikut `clasp push`). Komposisi `PetaSebaran`
  menerima props berbentuk `publikDataPeta()`; hanya total unit, tidak pernah per jenis. Peta dirender dari berkas lokal
  (`video/public/`), sumber dan lisensi di `video/SUMBER-DATA.md`. Data contoh selalu berlabel "DATA CONTOH".
- `.claude/skills/sipakat/`: satu skill proyek yang merangkum tiga skema, alur pinjam pakai, dokumen, dasbor, peta, video,
  perintah uji/pratinjau, dan pemecahan masalah. Ditulis setelah integrasi supaya merujuk berkas dan perintah yang nyata.
- Panduan desain `ui-ux-pro-max` (github.com/nextlevelbuilder/ui-ux-pro-max-skill, MIT) dipakai sebagai daftar periksa
  pada tinjauan UI tahap integrasi; DESIGN.md tetap sumber arah visual.
