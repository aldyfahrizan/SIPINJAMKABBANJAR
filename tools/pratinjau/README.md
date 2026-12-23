# Pratinjau lokal SIPAKAT

Menjalankan aplikasi tanpa akun Google: berkas `src/*.gs` asli dijalankan di satu konteks `vm` Node
di atas tiruan API Google dalam memori, dan `src/**/*.html` disajikan lewat emulasi HtmlService.
Tanpa dependensi npm (Node 22).

```
npm run pratinjau            # port 8787, data contoh
PORT=9000 SEED=kosong npm run pratinjau
```

| Alamat | Isi |
|---|---|
| `/` | portal publik (`doGet`) sebagai pengunjung anonim; `/?format=json` mengembalikan JSON |
| `/admin` | panel admin (`admin/App`, yang di Sheets dibuka `bukaAdmin`) sebagai admin |
| `POST /__rpc` | `{fn, args}` untuk `google.script.run`; balasan `{ok, hasil}` atau `{ok:false, galat}` |
| `/__reset?seed=contoh\|kosong` | keadaan dibangun ulang: `setupSipakat()`, lalu `seedContoh()` bila `contoh` |
| `/__keadaan` | JSON isi semua sheet, properti, email, pemicu, berkas (untuk tes) |
| `/__berkas/<id>` | dokumen Google Docs tiruan sebagai HTML (judul, paragraf, tabel); folder sebagai daftar |
| `/__email` | kotak keluar `MailApp.sendEmail` |
| `/__taruh-ba?fixture=ba-1` | menaruh `ba-1.pdf` di folder BA_MASUK; OCR (`Drive.Files.copy`) membaca `tests/fixtures/ba-1.txt` |

Peran ditentukan server, bukan klien: RPC dengan Referer berawalan `/admin` berjalan sebagai admin
(`admin@pratinjau.local`), selain itu anonim (email kosong), sehingga `requireAdmin_()` menolak.
Fungsi berakhiran `_` atau yang bukan fungsi dari `.gs` menghasilkan `Script function not found`.

Yang ditiru hanya daftar API di `docs/KONTRAK.md` bagian 6. Anggota lain melempar galat
`Pratinjau: X.y tidak diemulasikan`, supaya celah terlihat. Pengecualian: `SpreadsheetApp.flush`
(dipakai `Repo.gs`) ditiru sebagai no-op dengan peringatan di konsol.

Keadaan hanya di memori: hilang saat server berhenti. Setiap permintaan = satu eksekusi Apps Script
(konteks baru, semua `.gs` dimuat ulang; berkas yang diubah langsung terpakai tanpa menyalakan ulang).
Berkas `.gs` yang gagal dikompilasi dilewati dan dicatat di konsol.

Dari kode (mis. tes Playwright):

```js
const { mulai } = require('./tools/pratinjau/server.js');
const { url, tutup } = await mulai({ port: 0, seed: 'contoh' }); // juga: srcDir, fixturesDir, adminEmail
```

Beda dengan Apps Script asli yang perlu diingat: halaman tidak berada di iframe Google; `<?= ?>`
hanya meng-escape HTML (tanpa escape kontekstual di dalam `<script>`); `Date` dalam hasil RPC
dikirim sebagai teks ISO (Apps Script asli menolaknya), dan server mencetak peringatan.
