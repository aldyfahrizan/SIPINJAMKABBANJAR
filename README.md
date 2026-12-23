# SIPINJAMKABBANJAR
## Memasang ke Google (clasp)
1. Nyalakan Apps Script API di https://script.google.com/home/usersettings, lalu `clasp login`.
2. Buat proyek di folder kosong lain: `clasp create-script --type sheets --title SIPAKAT`. Jangan menjalankannya di folder ini, karena akan menimpa `src/appsscript.json`.
3. Salin `.clasp.json.example` menjadi `.clasp.json` dan isi `scriptId` dari langkah 2, lalu `clasp push -f`.
4. Di spreadsheet: menu SIPAKAT > Setup awal.
5. `clasp create-deployment`, lalu isi alamat `/exec` ke `URL_PORTAL` di tab Pengaturan. Rilis berikutnya memakai `clasp update-deployment <deploymentId>` agar alamat tetap.
