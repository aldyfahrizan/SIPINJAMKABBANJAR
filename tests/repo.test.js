'use strict';
// Tes Repo.gs + Setup.gs + appsscript.json memakai tiruan Google API di memori.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { muatGs, tiruanUtilities, SRC } = require('./helpers/muatGs');

const PESAN_STRUKTUR = (nama) => 'Struktur tabel "' + nama +
  '" belum sesuai versi aplikasi. Jalankan menu SIPAKAT > Setup awal untuk memperbarui.';

/** Objek dari konteks vm punya prototipe lain; samakan dulu sebelum deepEqual. */
const polos = (x) => JSON.parse(JSON.stringify(x));

// ---------------------------------------------------------------------------
// Tiruan Google Sheets. Meniru perilaku tulis Sheets yang penting bagi Repo:
// awalan ' dibuang dan isinya jadi teks; teks angka jadi number; TRUE/FALSE jadi
// boolean; 'yyyy-MM-dd' jadi Date; teks berawalan = + - @ dianggap rumus.
// ---------------------------------------------------------------------------
function masukSel(sheet, v) {
  if (typeof v !== 'string') return v;
  if (v.charAt(0) === "'") return v.slice(1);
  if (/^[+-]?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^(true|false)$/i.test(v)) return v.toUpperCase() === 'TRUE';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T00:00:00+08:00');
  if (/^[=+\-@]/.test(v)) { sheet.rumus.push(v); return '#RUMUS!'; }
  return v;
}

function buatSheet(nama) {
  const sheet = {
    nama, grid: [], beku: 0, rumus: [],
    hitung: { appendRow: 0, setValues: 0, setValue: 0, deleteRow: 0 },
    mentah: [], // nilai persis seperti dikirim kode (sebelum ditafsir Sheets)
    tulisSel: [], // [baris, kolom] setiap sel yang ditulis lewat Range
    getName() { return nama; },
    getLastRow() {
      for (let r = sheet.grid.length; r > 0; r--) {
        if ((sheet.grid[r - 1] || []).some((c) => c !== '' && c != null)) return r;
      }
      return 0;
    },
    getLastColumn() {
      let maks = 0;
      sheet.grid.forEach((b) => (b || []).forEach((c, i) => { if (c !== '' && c != null) maks = Math.max(maks, i + 1); }));
      return maks;
    },
    kolomMaks: 26, // ukuran bawaan sheet baru di Google
    getMaxColumns() { return sheet.kolomMaks; },
    insertColumnsAfter(sesudah, n) { assert.equal(sesudah, sheet.kolomMaks); sheet.kolomMaks += n; },
    getRange(r, c, nr, nc) {
      nr = nr || 1; nc = nc || 1;
      if (c + nc - 1 > sheet.kolomMaks) throw new Error('Koordinat rentang berada di luar dimensi sheet.');
      const baca = () => {
        const out = [];
        for (let i = 0; i < nr; i++) {
          const baris = [];
          for (let j = 0; j < nc; j++) {
            const v = (sheet.grid[r - 1 + i] || [])[c - 1 + j];
            baris.push(v == null ? '' : v);
          }
          out.push(baris);
        }
        return out;
      };
      const tulis = (nilai) => {
        assert.equal(nilai.length, nr, 'jumlah baris setValues harus sama dengan range');
        nilai.forEach((baris, i) => {
          assert.equal(baris.length, nc, 'jumlah kolom setValues harus sama dengan range');
          while (sheet.grid.length < r + i) sheet.grid.push([]);
          baris.forEach((v, j) => {
            sheet.grid[r - 1 + i][c - 1 + j] = masukSel(sheet, v);
            sheet.tulisSel.push([r + i, c + j]);
          });
        });
      };
      return {
        getValues: baca,
        getValue() { return baca()[0][0]; },
        setValues(nilai) { sheet.hitung.setValues++; sheet.mentah.push(nilai[0].slice()); tulis(nilai); return this; },
        setValue(v) { sheet.hitung.setValue++; sheet.mentah.push([v]); tulis([[v]]); return this; },
        setNumberFormat() { return this; }
      };
    },
    getDataRange() {
      return sheet.getRange(1, 1, Math.max(1, sheet.getLastRow()), Math.max(1, sheet.getLastColumn()));
    },
    appendRow(nilai) {
      sheet.hitung.appendRow++;
      sheet.mentah.push(nilai.slice());
      const r = sheet.getLastRow();
      sheet.grid.length = r;
      sheet.grid.push(nilai.map((v) => masukSel(sheet, v)));
      return sheet;
    },
    deleteRow(r) { sheet.hitung.deleteRow++; sheet.grid.splice(r - 1, 1); },
    setFrozenRows(n) { sheet.beku = n; }
  };
  return sheet;
}

function buatDunia(opsi) {
  opsi = opsi || {};
  const d = {
    email: 'admin@contoh.test',
    pemilik: 'admin@contoh.test',
    props: {},
    sheets: {},
    kunci: { tunggu: 0, lepas: 0, dipegang: false, gagal: false },
    flush: 0,
    folder: [],
    pemicu: [],
    uuid: 0,
    adaAktif: opsi.adaAktif !== false
  };
  const ss = {
    getId: () => 'SS-1',
    getUrl: () => 'https://contoh.test/ss/SS-1',
    getSheetByName: (n) => d.sheets[n] || null,
    insertSheet(n) { d.sheets[n] = buatSheet(n); return d.sheets[n]; }
  };
  d.ss = ss;

  function buatFolder(nama, induk) {
    const f = {
      id: 'F' + (d.folder.length + 1), nama, induk,
      getId() { return f.id; },
      getName() { return nama; },
      getUrl() { return 'https://contoh.test/folder/' + f.id; },
      getFoldersByName(n) { return iter(d.folder.filter((x) => x.induk === f && x.nama === n)); },
      createFolder(n) { return buatFolder(n, f); }
    };
    d.folder.push(f);
    return f;
  }
  function iter(arr) {
    let i = 0;
    return { hasNext: () => i < arr.length, next: () => arr[i++] };
  }
  const akar = { getFoldersByName: (n) => iter(d.folder.filter((x) => x.induk === null && x.nama === n)), createFolder: (n) => buatFolder(n, null) };

  const util = tiruanUtilities('2026-12-19T02:00:00Z'); // 10.00 WITA
  util.Utilities.getUuid = () => 'uuid-' + (++d.uuid);

  d.global = Object.assign({}, util, {
    SpreadsheetApp: {
      openById(id) { if (id !== 'SS-1') throw new Error('tidak ada'); return ss; },
      getActiveSpreadsheet() { return d.adaAktif ? ss : null; },
      flush() { d.flush++; }
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in d.props ? d.props[k] : null),
        setProperty(k, v) { d.props[k] = String(v); },
        getProperties: () => Object.assign({}, d.props),
        deleteProperty(k) { delete d.props[k]; }
      })
    },
    LockService: {
      getScriptLock: () => ({
        waitLock() { if (d.kunci.gagal) throw new Error('Lock timeout'); d.kunci.tunggu++; d.kunci.dipegang = true; },
        tryLock() { d.kunci.tunggu++; d.kunci.dipegang = true; return true; },
        releaseLock() { d.kunci.lepas++; d.kunci.dipegang = false; },
        hasLock: () => d.kunci.dipegang
      })
    },
    Session: {
      getActiveUser: () => ({ getEmail() { if (d.sesiRusak) throw new Error('sesi rusak'); return d.email; } }),
      getEffectiveUser: () => ({ getEmail: () => d.pemilik })
    },
    DriveApp: {
      getFoldersByName: (n) => iter(d.folder.filter((x) => x.nama === n)),
      createFolder: (n) => buatFolder(n, null),
      getRootFolder: () => akar,
      getFolderById(id) {
        const f = d.folder.find((x) => x.id === id);
        if (!f) throw new Error('folder tidak ada');
        return f;
      }
    },
    ScriptApp: {
      EventType: { CLOCK: 'CLOCK' },
      getProjectTriggers: () => d.pemicu.slice(),
      deleteTrigger(t) { d.pemicu.splice(d.pemicu.indexOf(t), 1); },
      newTrigger(fn) {
        const t = { fn, jadwal: {}, getHandlerFunction: () => fn, getUniqueId: () => 'T-' + fn, getEventType: () => 'CLOCK' };
        const b = {
          timeBased: () => b,
          everyMinutes(n) { t.jadwal.menit = n; return b; },
          everyDays(n) { t.jadwal.hari = n; return b; },
          atHour(n) { t.jadwal.jam = n; return b; },
          create() { d.pemicu.push(t); return t; }
        };
        return b;
      }
    }
  });
  d.g = muatGs(['Config.gs', 'Repo.gs', 'Setup.gs'], d.global);
  return d;
}

/** Dunia yang sudah di-setup. */
function siap() {
  const d = buatDunia();
  d.g.setupSipakat();
  return d;
}

const LOKASI = { nama_lokasi: 'Gudang Uji', jenis_lokasi: 'Gudang', kecamatan: 'Martapura', lat: -3.4135, lng: 114.849, publik: true };

// ---------------------------------------------------------------------------
test('Repo.gs dan Setup.gs termuat (cek sintaks) dan fungsi kontrak ada', () => {
  const d = buatDunia();
  ['repoGetAll_', 'repoGetById_', 'repoInsert_', 'repoUpdate_', 'repoDelete_', 'repoNextId_', 'repoWithLock_',
    'repoInvalidate_', 'logAksi_', 'pengaturanGet_', 'pengaturanSet_', 'setupSipakat', 'getSpreadsheet_',
    'getFolderId_', 'pastikanSheet_', 'seedContoh', 'pasangPemicuOtomatis'].forEach((n) => {
    assert.equal(typeof d.g[n], 'function', n + ' harus ada');
  });
});

test('insert, get, update, delete bolak-balik', () => {
  const d = siap();
  const g = d.g;
  const s = d.sheets.LOKASI;
  const a = g.repoInsert_('LOKASI', Object.assign({ tidak_dikenal: 'x' }, LOKASI));
  assert.equal(a.id, 'LOK-000001');
  assert.equal(a.dibuat, '2026-12-19T10:00:00');
  assert.equal(a.diubah, '2026-12-19T10:00:00');
  assert.equal('tidak_dikenal' in a, false, 'kunci tak dikenal diabaikan');
  assert.equal(a.desa, '', 'kolom yang tidak diisi menjadi teks kosong');
  assert.equal(s.hitung.appendRow, 2, 'header + satu appendRow per baris');
  assert.equal(s.grid[1].length, g.SIPAKAT.HEADERS.LOKASI.length);

  // hasil sama sesudah cache dibuang (dibaca ulang dari sheet)
  g.repoInvalidate_();
  const b = g.repoGetById_('LOKASI', 'LOK-000001');
  assert.equal(b.nama_lokasi, 'Gudang Uji');
  assert.equal(b.lat, -3.4135);
  assert.equal(b.publik, true);
  assert.equal(g.repoGetById_('LOKASI', 'LOK-999999'), null);
  assert.equal(g.repoGetAll_('LOKASI').length, 1);

  const c = g.repoUpdate_('LOKASI', 'LOK-000001', { desa: 'Desa Uji', id: 'LOK-777777', asing: 1 });
  assert.equal(c.id, 'LOK-000001', 'id tidak bisa diganti lewat patch');
  assert.equal(c.desa, 'Desa Uji');
  assert.equal(c.nama_lokasi, 'Gudang Uji');
  assert.equal('asing' in c, false);
  assert.equal(s.hitung.setValues, 1, 'satu setValues per update');
  assert.equal(s.grid[1][4], 'Desa Uji');
  assert.equal(g.repoGetById_('LOKASI', 'LOK-000001').desa, 'Desa Uji', 'cache ikut berubah');

  assert.throws(() => g.repoUpdate_('LOKASI', 'LOK-000009', { desa: 'x' }), /tidak ditemukan/);

  assert.equal(g.repoDelete_('LOKASI', 'LOK-000001'), true);
  assert.equal(g.repoDelete_('LOKASI', 'LOK-000001'), false);
  assert.equal(g.repoGetAll_('LOKASI').length, 0);
  assert.equal(s.getLastRow(), 1, 'tinggal header');
});

test('hasil repo adalah salinan; mengubahnya tidak mengubah cache', () => {
  const d = siap();
  const a = d.g.repoInsert_('LOKASI', LOKASI);
  a.nama_lokasi = 'diubah pemanggil';
  d.g.repoGetAll_('LOKASI')[0].nama_lokasi = 'diubah lagi';
  assert.equal(d.g.repoGetById_('LOKASI', a.id).nama_lokasi, 'Gudang Uji');
});

test('update dan delete mengenai baris yang benar', () => {
  const d = siap();
  const g = d.g;
  ['A', 'B', 'C'].forEach((n) => g.repoInsert_('LOKASI', Object.assign({}, LOKASI, { nama_lokasi: n })));
  g.repoDelete_('LOKASI', 'LOK-000001');
  g.repoUpdate_('LOKASI', 'LOK-000003', { desa: 'desa C' });
  const s = d.sheets.LOKASI;
  assert.deepEqual(s.grid.slice(1).map((b) => [b[0], b[1], b[4]]),
    [['LOK-000002', 'B', ''], ['LOK-000003', 'C', 'desa C']]);
  // baris kosong di tengah (dikosongkan manual) tidak menggeser pemetaan baris
  s.grid.splice(2, 0, []);
  g.repoInvalidate_();
  assert.equal(g.repoGetAll_('LOKASI').length, 2);
  g.repoUpdate_('LOKASI', 'LOK-000003', { desa: 'desa C2' });
  assert.equal(s.grid[3][4], 'desa C2');
  const baru = g.repoInsert_('LOKASI', Object.assign({}, LOKASI, { nama_lokasi: 'D' }));
  assert.equal(s.grid[4][0], baru.id);
  g.repoUpdate_('LOKASI', baru.id, { desa: 'desa D' });
  assert.equal(s.grid[4][4], 'desa D');
});

test('urutan id: awalan + 6 digit, maksimum yang ada + 1', () => {
  const d = siap();
  const g = d.g;
  assert.equal(g.repoNextId_('PEMINJAMAN'), 'PJM-000001');
  g.repoInsert_('LOKASI', LOKASI);
  g.repoInsert_('LOKASI', LOKASI);
  g.repoInsert_('LOKASI', LOKASI);
  g.repoDelete_('LOKASI', 'LOK-000002');
  assert.equal(g.repoInsert_('LOKASI', LOKASI).id, 'LOK-000004');
  assert.equal(g.repoInsert_('LOKASI', Object.assign({ id: 'LOK-000122' }, LOKASI)).id, 'LOK-000122', 'id yang diberikan dipakai');
  assert.equal(g.repoNextId_('LOKASI'), 'LOK-000123');
  assert.throws(() => g.repoInsert_('LOKASI', Object.assign({ id: 'LOK-000122' }, LOKASI)), /sudah dipakai/);
  // id asing (bukan pola awalan) tidak mengacaukan hitungan
  g.repoInsert_('LOKASI', Object.assign({ id: 'LAMA-9' }, LOKASI));
  assert.equal(g.repoNextId_('LOKASI'), 'LOK-000123');
  assert.throws(() => g.repoNextId_('LOG'), /id/i);
  // sheet tanpa kolom id: tidak diberi id, tetap bisa ditambah
  const p = g.repoInsert_('PENGATURAN', { kunci: 'UJI', nilai: 'a', keterangan: 'k' });
  assert.deepEqual(polos(p), { kunci: 'UJI', nilai: 'a', keterangan: 'k' });
});

test('repoInsert_ mengambil nomor id di dalam kunci dan membaca ulang sheet', () => {
  const d = siap();
  const g = d.g;
  g.repoInsert_('LOKASI', LOKASI);
  // eksekusi lain menambah baris di belakang cache
  const baris = d.sheets.LOKASI.grid[1].slice();
  baris[0] = 'LOK-000050';
  d.sheets.LOKASI.grid.push(baris);
  const sebelum = d.kunci.tunggu;
  assert.equal(g.repoInsert_('LOKASI', LOKASI).id, 'LOK-000051');
  assert.equal(d.kunci.tunggu, sebelum + 1);
  assert.equal(d.kunci.dipegang, false);
});

test('header tidak cocok atau sheet hilang melempar galat Setup awal', () => {
  const d = siap();
  const g = d.g;
  d.sheets.ASET.grid[0][2] = 'nama';
  g.repoInvalidate_();
  assert.throws(() => g.repoGetAll_('ASET'), { message: PESAN_STRUKTUR('ASET') });
  assert.throws(() => g.repoInsert_('ASET', { nama_barang: 'x' }), { message: PESAN_STRUKTUR('ASET') });
  assert.equal(d.kunci.dipegang, false, 'kunci dilepas walau gagal');

  // kolom baru belum ada (sheet versi lama)
  d.sheets.LOKASI.grid[0].length = 10;
  g.repoInvalidate_();
  assert.throws(() => g.repoGetAll_('LOKASI'), { message: PESAN_STRUKTUR('LOKASI') });

  delete d.sheets.PAKET;
  g.repoInvalidate_();
  assert.throws(() => g.repoGetAll_('PAKET'), { message: PESAN_STRUKTUR('PAKET') });
  assert.throws(() => g.repoGetAll_('TIDAK_ADA'), /tidak dikenal/);

  // header diperiksa sekali per eksekusi: sheet lain yang sehat tetap jalan
  assert.deepEqual(polos(g.repoGetAll_('PINJAM_ITEM')), []);
});

test('penjaga rumus: awalan = + - @ diberi kutip, angka sah tidak', () => {
  const d = siap();
  const g = d.g;
  const s = d.sheets.LOKASI;
  const kasus = {
    nama_lokasi: '=HYPERLINK("http://jahat","klik")',
    jenis_lokasi: '+620000000000',
    kecamatan: '-',
    desa: '@SUM(A1)',
    alamat: ' \t\r=1+1',
    keterangan: 'Jalan biasa - dekat pasar = ramai',
    lat: '-3.4135',
    lng: 114.849
  };
  const a = g.repoInsert_('LOKASI', kasus);
  const m = s.mentah[s.mentah.length - 1];
  const kol = g.SIPAKAT.HEADERS.LOKASI;
  const mentah = (k) => m[kol.indexOf(k)];
  assert.equal(mentah('nama_lokasi'), "'" + kasus.nama_lokasi);
  assert.equal(mentah('jenis_lokasi'), "'+620000000000");
  assert.equal(mentah('kecamatan'), "'-");
  assert.equal(mentah('desa'), "'@SUM(A1)");
  assert.equal(mentah('alamat'), "' \t\r=1+1");
  assert.equal(mentah('keterangan'), "'" + kasus.keterangan, 'semua teks dikirim sebagai teks');
  assert.equal(mentah('lat'), -3.4135, 'teks angka negatif bukan rumus: dikirim sebagai angka, tanpa kutip');
  assert.equal(a.lat, -3.4135);
  assert.equal(mentah('lng'), 114.849, 'number tidak disentuh');
  assert.equal(mentah('id'), "'LOK-000001");
  assert.equal(s.rumus.length, 0, 'tidak ada sel yang ditafsir sebagai rumus');

  // yang dikembalikan dan yang dibaca ulang = teks asli, tanpa kutip
  assert.equal(a.nama_lokasi, kasus.nama_lokasi);
  g.repoInvalidate_();
  const b = g.repoGetById_('LOKASI', a.id);
  assert.equal(b.nama_lokasi, kasus.nama_lokasi);
  assert.equal(b.jenis_lokasi, '+620000000000');
  assert.equal(b.kecamatan, '-');
  assert.equal(b.desa, '@SUM(A1)');
  assert.equal(b.alamat, ' \t\r=1+1');
  assert.equal(b.lat, -3.4135);

  // baris yang dimuat dari sheet lalu ditulis ulang tetap dijaga
  g.repoUpdate_('LOKASI', a.id, { keterangan: 'diubah' });
  assert.equal(s.rumus.length, 0);
  assert.equal(s.grid[1][kol.indexOf('nama_lokasi')], kasus.nama_lokasi);

  // update dan pengaturan lewat penjaga yang sama
  g.repoUpdate_('LOKASI', a.id, { desa: '=2+2' });
  assert.equal(s.mentah[s.mentah.length - 1][kol.indexOf('desa')], "'=2+2");
  g.pengaturanSet_('KONTAK_PUBLIK', '=IMPORTXML("x")');
  g.pengaturanSet_('KUNCI_BARU', '-cmd');
  const sp = d.sheets.PENGATURAN;
  assert.equal(sp.rumus.length, 0);
  assert.equal(g.pengaturanGet_('KONTAK_PUBLIK', ''), '=IMPORTXML("x")');
  g.logAksi_('UJI', 'LOKASI', a.id, '=jahat()');
  assert.equal(d.sheets.LOG.mentah[d.sheets.LOG.mentah.length - 1][5], "'=jahat()");
  assert.equal(d.sheets.LOG.rumus.length, 0);
  assert.equal(s.rumus.length, 0);
});

test('teks angka yang akan dirusak Sheets (nol di depan, NIP 18 digit) disimpan sebagai teks', () => {
  const d = siap();
  const g = d.g;
  const a = g.repoInsert_('PEMINJAMAN', { telepon: '080000000001', nip_pj: '000000000000000001', lat: '12', kecamatan: '-0',
    nomor_surat_permohonan: '1234567890123456', lng: '114.849', keperluan: '3.50' });
  assert.equal(a.lat, 12);
  assert.equal(a.lng, 114.849, 'teks angka sah dikirim sebagai angka, tidak bergantung locale spreadsheet');
  const m = d.sheets.PEMINJAMAN.mentah[d.sheets.PEMINJAMAN.mentah.length - 1];
  assert.equal(m[g.SIPAKAT.HEADERS.PEMINJAMAN.indexOf('lng')], 114.849);
  assert.equal(m[g.SIPAKAT.HEADERS.PEMINJAMAN.indexOf('telepon')], "'080000000001");
  g.repoInvalidate_();
  const b = g.repoGetById_('PEMINJAMAN', a.id);
  assert.equal(b.telepon, '080000000001');
  assert.equal(b.nip_pj, '000000000000000001');
  assert.equal(b.lat, 12, 'angka biasa boleh menjadi number');
  assert.equal(b.kecamatan, '-0');
  assert.equal(b.nomor_surat_permohonan, '1234567890123456', 'lebih dari 15 digit tetap teks');
  assert.equal(b.keperluan, '3.50');
  assert.equal(b.lng, 114.849);
});

test('tanggal: Date dari sheet dibaca sebagai teks yyyy-MM-dd', () => {
  const d = siap();
  const g = d.g;
  const a = g.repoInsert_('PEMINJAMAN', { tanggal_mulai: '2026-12-20', tanggal_selesai: new Date('2026-12-25T03:00:00Z') });
  assert.equal(a.tanggal_selesai, '2026-12-25');
  const kol = g.SIPAKAT.HEADERS.PEMINJAMAN;
  assert.equal(d.sheets.PEMINJAMAN.grid[1][kol.indexOf('tanggal_mulai')], '2026-12-20', 'tersimpan sebagai teks');
  d.sheets.PEMINJAMAN.grid[1][kol.indexOf('tanggal_mulai')] = new Date('2026-12-20T00:00:00+08:00'); // diketik admin di sheet
  g.repoInvalidate_();
  const b = g.repoGetById_('PEMINJAMAN', a.id);
  assert.equal(b.tanggal_mulai, '2026-12-20');
  assert.equal(b.tanggal_selesai, '2026-12-25');
  assert.equal(b.dibuat, '2026-12-19T10:00:00');
});

test('repoWithLock_: bersarang hanya mengunci dan melepas sekali', () => {
  const d = siap();
  const g = d.g;
  const t0 = d.kunci.tunggu, l0 = d.kunci.lepas;
  const hasil = g.repoWithLock_(() => {
    assert.equal(d.kunci.dipegang, true);
    const dalam = g.repoWithLock_(() => {
      g.repoInsert_('LOKASI', LOKASI); // insert juga mengunci, tetap bersarang
      return 7;
    });
    assert.equal(d.kunci.dipegang, true, 'kunci luar tidak boleh lepas oleh yang dalam');
    assert.equal(d.kunci.lepas, l0);
    return dalam + 1;
  });
  assert.equal(hasil, 8);
  assert.equal(d.kunci.tunggu, t0 + 1);
  assert.equal(d.kunci.lepas, l0 + 1);
  assert.equal(d.kunci.dipegang, false);
  assert.ok(d.flush >= 1, 'perubahan di-flush sebelum kunci dilepas');
});

test('repoWithLock_: galat tetap melepas kunci dan kedalaman pulih', () => {
  const d = siap();
  const g = d.g;
  const l0 = d.kunci.lepas;
  assert.throws(() => g.repoWithLock_(() => g.repoWithLock_(() => { throw new Error('gagal di dalam'); })), /gagal di dalam/);
  assert.equal(d.kunci.lepas, l0 + 1);
  assert.equal(d.kunci.dipegang, false);
  const t0 = d.kunci.tunggu;
  g.repoWithLock_(() => 1);
  assert.equal(d.kunci.tunggu, t0 + 1, 'sesudah galat, panggilan berikut mengunci lagi dari kedalaman 0');
  assert.equal(d.kunci.lepas, l0 + 2);

  d.kunci.gagal = true;
  let dipanggil = false;
  assert.throws(() => g.repoWithLock_(() => { dipanggil = true; }), /sibuk/i);
  assert.equal(dipanggil, false);
  d.kunci.gagal = false;
  assert.equal(g.repoWithLock_(() => 'ok'), 'ok');
});

test('repoWithLock_: cache dibuang tepat setelah kunci didapat', () => {
  const d = siap();
  const g = d.g;
  g.repoInsert_('LOKASI', LOKASI);
  assert.equal(g.repoGetAll_('LOKASI').length, 1);
  const baris = d.sheets.LOKASI.grid[1].slice();
  baris[0] = 'LOK-000002';
  d.sheets.LOKASI.grid.push(baris);
  assert.equal(g.repoGetAll_('LOKASI').length, 1, 'di luar kunci masih cache lama');
  g.repoWithLock_(() => {
    assert.equal(g.repoGetAll_('LOKASI').length, 2);
    d.sheets.LOKASI.grid.push(baris.slice());
    g.repoWithLock_(() => assert.equal(g.repoGetAll_('LOKASI').length, 2, 'kunci bersarang tidak membuang cache'));
  });
});

test('pastikanSheet_: sheet baru diberi header dan baris 1 dibekukan', () => {
  const d = buatDunia();
  const s = d.g.pastikanSheet_('PEMINJAMAN');
  assert.equal(s, d.sheets.PEMINJAMAN);
  assert.deepEqual(s.grid[0], d.g.SIPAKAT.HEADERS.PEMINJAMAN);
  assert.equal(s.beku, 1);
  assert.equal(d.props.SPREADSHEET_ID, 'SS-1', 'id spreadsheet aktif disimpan');
});

test('pastikanSheet_: mengisi sel header kosong di tempatnya tanpa menggeser data', () => {
  const d = buatDunia();
  const g = d.g;
  const h = g.SIPAKAT.HEADERS.LOKASI;
  const s = d.ss.insertSheet('LOKASI');
  const header = h.slice(0, 10); // versi lama: belum ada dibuat/diubah
  header[3] = '';
  const data = ['LOK-000001', 'Gudang Lama', 'Gudang', 'Martapura', 'Desa', 'Alamat', -3.4, 114.8, true, 'ket'];
  s.grid = [header, data.slice(), [], data.slice()];
  s.grid[3][0] = 'LOK-000002';

  assert.throws(() => g.repoGetAll_('LOKASI'), { message: PESAN_STRUKTUR('LOKASI') });
  g.pastikanSheet_('LOKASI');

  assert.deepEqual(s.grid[0], h);
  assert.deepEqual(s.grid[1], data);
  assert.deepEqual(s.grid[2], []);
  assert.equal(s.grid[3][0], 'LOK-000002');
  assert.equal(s.grid.length, 4);
  assert.deepEqual(s.tulisSel, [[1, 4], [1, 11], [1, 12]], 'hanya sel header kosong yang ditulis');
  assert.equal(s.hitung.appendRow + s.hitung.deleteRow, 0);

  const semua = g.repoGetAll_('LOKASI');
  assert.equal(semua.length, 2);
  assert.equal(semua[0].kecamatan, 'Martapura');
  assert.equal(semua[0].dibuat, '');
});

test('pastikanSheet_: header berisi nama lain tidak ditimpa dan dilaporkan setup', () => {
  const d = siap();
  const g = d.g;
  d.sheets.ASET.grid[0][2] = 'nama';
  d.sheets.ASET.grid.push(['AST-000001', 'K1', 'Pompa']);
  const hasil = g.setupSipakat();
  assert.equal(d.sheets.ASET.grid[0][2], 'nama');
  assert.equal(d.sheets.ASET.grid[1][2], 'Pompa');
  assert.equal(hasil.peringatan.length, 1);
  assert.match(hasil.peringatan[0], /ASET/);
  assert.match(hasil.peringatan[0], /nama_barang/);
});

test('setupSipakat: membuat sheet, folder, pengaturan bawaan, garam', () => {
  const d = siap();
  const g = d.g;
  Object.keys(g.SIPAKAT.SHEETS).forEach((k) => {
    assert.deepEqual(d.sheets[g.SIPAKAT.SHEETS[k]].grid[0], g.SIPAKAT.HEADERS[k], 'header ' + k);
    assert.equal(d.sheets[g.SIPAKAT.SHEETS[k]].beku, 1);
  });
  // folder: satu akar + semua anak, id tersimpan
  const kunciFolder = Object.keys(g.SIPAKAT.FOLDERS);
  assert.equal(d.folder.length, kunciFolder.length);
  const akar = d.folder.find((f) => f.nama === g.SIPAKAT.FOLDERS.ROOT);
  assert.equal(akar.induk, null);
  kunciFolder.forEach((k) => {
    const f = d.folder.find((x) => x.nama === g.SIPAKAT.FOLDERS[k]);
    assert.ok(f, 'folder ' + k);
    if (k !== 'ROOT') assert.equal(f.induk, akar);
    assert.equal(d.props['FOLDER_' + k], f.id);
    assert.equal(g.getFolderId_(k), f.id);
  });
  assert.throws(() => g.getFolderId_('TIDAK_ADA'), /Setup awal/);
  assert.equal(d.props.GARAM_TIKET, 'uuid-1uuid-2');

  // pengaturan bawaan (kontrak bagian 7)
  const wajib = ['NAMA_INSTANSI', 'ALAMAT_KANTOR', 'KONTAK_PUBLIK', 'EMAIL_ADMIN', 'PORTAL_AKTIF', 'URL_PORTAL', 'STATUS_SIAGA_KARHUTLA',
    'HARI_PENGINGAT', 'MAKS_HARI_PENEMPATAN', 'MAKS_PERMOHONAN_PER_JAM', 'NAMA_KEPALA_PELAKSANA', 'NIP_KEPALA_PELAKSANA',
    'NAMA_PENGELOLA_BARANG', 'NIP_PENGELOLA_BARANG', 'JABATAN_PENGELOLA_BARANG', 'NAMA_PETUGAS_BPBD', 'NIP_PETUGAS_BPBD',
    'JABATAN_PETUGAS_BPBD'].concat(Object.keys(g.SIPAKAT.FORMAT_NOMOR).map((k) => 'FORMAT_NOMOR_' + k));
  const baris = g.repoGetAll_('PENGATURAN');
  assert.deepEqual(polos(baris.map((b) => b.kunci)).sort(), polos(wajib).sort());
  baris.forEach((b) => assert.ok(String(b.keterangan).length > 5, 'keterangan ' + b.kunci));
  assert.equal(g.pengaturanGet_('PORTAL_AKTIF', ''), 'TRUE');
  assert.equal(g.pengaturanGet_('STATUS_SIAGA_KARHUTLA', ''), 'Normal');
  assert.equal(g.pengaturanGet_('HARI_PENGINGAT', ''), '3');
  assert.equal(g.pengaturanGet_('MAKS_HARI_PENEMPATAN', ''), '30');
  assert.equal(g.pengaturanGet_('MAKS_PERMOHONAN_PER_JAM', ''), '20');
  assert.equal(g.pengaturanGet_('JABATAN_PENGELOLA_BARANG', ''), 'Sekretaris Daerah Kabupaten Banjar selaku Pengelola Barang Milik Daerah');
  assert.equal(g.pengaturanGet_('FORMAT_NOMOR_BAST', ''), g.SIPAKAT.FORMAT_NOMOR.BAST);
  assert.equal(g.pengaturanGet_('FORMAT_NOMOR_SURAT_PERNYATAAN', 'x'), 'x');
  ['NAMA_KEPALA_PELAKSANA', 'NIP_KEPALA_PELAKSANA', 'NAMA_PENGELOLA_BARANG', 'NIP_PENGELOLA_BARANG', 'NAMA_PETUGAS_BPBD',
    'NIP_PETUGAS_BPBD'].forEach((k) => assert.equal(g.pengaturanGet_(k, ''), '', k + ' harus kosong'));
  assert.equal(d.kunci.dipegang, false);
});

test('setupSipakat: idempoten dan tidak menimpa nilai PENGATURAN yang sudah diubah', () => {
  const d = siap();
  const g = d.g;
  g.pengaturanSet_('STATUS_SIAGA_KARHUTLA', 'Siaga Darurat');
  g.pengaturanSet_('HARI_PENGINGAT', '');
  g.repoInsert_('LOKASI', LOKASI);
  const potret = () => JSON.stringify({
    sheets: Object.keys(d.sheets).map((n) => [n, d.sheets[n].grid.length, d.sheets[n].grid[0]]),
    folder: d.folder.map((f) => f.id + f.nama),
    props: d.props,
    pengaturan: d.sheets.PENGATURAN.grid
  });
  const sebelum = potret();
  const logSebelum = d.sheets.LOG.grid.length;
  d.sheets.LOG.grid.length = 1; // LOG bertambah tiap setup; keluarkan dari perbandingan
  const acuan = potret();
  g.setupSipakat();
  d.sheets.LOG.grid.length = 1;
  assert.equal(potret(), acuan);
  assert.ok(sebelum && logSebelum >= 2, 'setup pertama tercatat di LOG');
  assert.equal(g.pengaturanGet_('STATUS_SIAGA_KARHUTLA', ''), 'Siaga Darurat');
  assert.equal(g.pengaturanGet_('HARI_PENGINGAT', '3'), '3', 'nilai kosong memakai bawaan pemanggil, baris tidak ditimpa');
  assert.equal(g.repoGetAll_('LOKASI').length, 1);
});

test('setupSipakat: memakai ulang folder bernama sama dan membuat ulang bila id tersimpan hilang', () => {
  const d = buatDunia();
  const g = d.g;
  const akar = d.global.DriveApp.createFolder(g.SIPAKAT.FOLDERS.ROOT);
  const masuk = akar.createFolder(g.SIPAKAT.FOLDERS.BA_MASUK);
  d.props.FOLDER_DOKUMEN = 'F-sudah-dihapus';
  g.setupSipakat();
  assert.equal(d.props.FOLDER_ROOT, akar.id);
  assert.equal(d.props.FOLDER_BA_MASUK, masuk.id);
  assert.equal(d.folder.filter((f) => f.nama === g.SIPAKAT.FOLDERS.ROOT).length, 1);
  assert.equal(d.folder.filter((f) => f.nama === g.SIPAKAT.FOLDERS.DOKUMEN).length, 1);
  assert.notEqual(d.props.FOLDER_DOKUMEN, 'F-sudah-dihapus');
});

test('setupSipakat: berhenti bila folder akar tercatat tetapi tidak bisa dibuka, tanpa membuat atau menimpa apa pun', () => {
  const d = buatDunia();
  d.props.FOLDER_ROOT = 'F-milik-akun-lain';
  d.props.FOLDER_DOKUMEN = 'F-dokumen-pemilik';
  assert.throws(() => d.g.setupSipakat(), /tidak bisa dibuka dari akun ini/);
  assert.equal(d.props.FOLDER_ROOT, 'F-milik-akun-lain');
  assert.equal(d.props.FOLDER_DOKUMEN, 'F-dokumen-pemilik');
  assert.equal(d.folder.length, 0);
});

test('pastikanSheet_: sheet lama 26 kolom dilebarkan sebelum header di kolom ke-27 dan seterusnya diisi', () => {
  const d = buatDunia();
  const g = d.g;
  const kol = g.SIPAKAT.HEADERS.PEMINJAMAN;
  assert.ok(kol.length > 26);
  const s = d.ss.insertSheet(g.SIPAKAT.SHEETS.PEMINJAMAN);
  s.appendRow(kol.slice(0, 20));
  g.pastikanSheet_('PEMINJAMAN');
  assert.deepEqual(polos(s.grid[0]), polos(kol));
});

test('teks mirip tanggal, jam, dan persen kembali persis seperti ditulis', () => {
  const d = siap();
  const teks = { nama_lokasi: '1/2', desa: '08:30', alamat: '50%', keterangan: 'Mei 2026' };
  const a = d.g.repoInsert_('LOKASI', teks);
  const kol = d.g.SIPAKAT.HEADERS.LOKASI;
  const mentah = d.sheets.LOKASI.mentah[d.sheets.LOKASI.mentah.length - 1];
  Object.keys(teks).forEach((k) => assert.equal(mentah[kol.indexOf(k)], "'" + teks[k], k));
  d.g.repoInvalidate_();
  Object.keys(teks).forEach((k) => assert.equal(d.g.repoGetById_('LOKASI', a.id)[k], teks[k], k));
});

test('getSpreadsheet_: memakai SPREADSHEET_ID; tanpa spreadsheet memberi galat yang jelas', () => {
  const d = buatDunia({ adaAktif: false });
  assert.throws(() => d.g.getSpreadsheet_(), /Setup awal/);
  d.props.SPREADSHEET_ID = 'SS-1';
  assert.equal(d.g.getSpreadsheet_(), d.ss);
});

test('fungsi admin Setup menolak pengunjung anonim dan bukan admin', () => {
  const d = siap();
  ['setupSipakat', 'seedContoh', 'pasangPemicuOtomatis'].forEach((n) => {
    d.email = '';
    assert.throws(() => d.g[n](), /Akses ditolak/, n);
    d.email = 'orang@lain.test';
    assert.throws(() => d.g[n](), /Akses ditolak/, n);
  });
  assert.equal(d.pemicu.length, 0);
});

test('pengaturanGet_ dan pengaturanSet_', () => {
  const d = siap();
  const g = d.g;
  const s = d.sheets.PENGATURAN;
  const n = s.grid.length;
  assert.equal(g.pengaturanGet_('TIDAK_ADA', 'bawaan'), 'bawaan');
  assert.equal(g.pengaturanGet_('TIDAK_ADA'), '');
  assert.equal(g.pengaturanGet_('TIDAK_ADA', 5), '5');
  g.pengaturanSet_('HARI_PENGINGAT', 7);
  assert.equal(g.pengaturanGet_('HARI_PENGINGAT', '3'), '7');
  assert.equal(s.grid.length, n, 'kunci yang ada diubah di tempat');
  const baris = s.grid.find((b) => b[0] === 'HARI_PENGINGAT');
  assert.equal(baris[1], 7);
  assert.ok(String(baris[2]).length > 5, 'keterangan tidak hilang');
  g.pengaturanSet_('KUNCI_BARU', 'nilai baru');
  assert.equal(s.grid.length, n + 1);
  assert.equal(g.pengaturanGet_('KUNCI_BARU', ''), 'nilai baru');
  g.pengaturanSet_('PORTAL_AKTIF', 'FALSE');
  g.repoInvalidate_();
  assert.equal(g.pengaturanGet_('PORTAL_AKTIF', 'TRUE'), 'FALSE', 'boolean sheet dikembalikan sebagai TRUE/FALSE');
  assert.equal(g.pengaturanGet_('KUNCI_BARU', ''), 'nilai baru');
  g.pengaturanSet_('NIP_PETUGAS_BPBD', '000000000000000001');
  g.repoInvalidate_();
  assert.equal(g.pengaturanGet_('NIP_PETUGAS_BPBD', ''), '000000000000000001');
});

test('logAksi_: menambah baris, memotong ringkasan, pengguna publik bila tanpa email', () => {
  const d = siap();
  const g = d.g;
  const s = d.sheets.LOG;
  const n = s.grid.length;
  g.logAksi_('UBAH', 'ASET', 'AST-000001', 'x'.repeat(700));
  assert.equal(s.grid.length, n + 1);
  const b = s.grid[n];
  assert.deepEqual(polos(b.slice(0, 5)), ['2026-12-19T10:00:00', 'admin@contoh.test', 'UBAH', 'ASET', 'AST-000001']);
  assert.equal(b[5].length, 500);
  d.email = '';
  g.logAksi_('AJUKAN', 'PEMINJAMAN', 'PJM-000001');
  assert.equal(s.grid[n + 1][1], 'publik');
  assert.equal(s.grid[n + 1][5], '');
  // cache LOG yang sudah termuat ikut bertambah
  d.email = 'admin@contoh.test';
  const jumlah = g.repoGetAll_('LOG').length;
  g.logAksi_('A', 'B', 'C', 'D');
  assert.equal(g.repoGetAll_('LOG').length, jumlah + 1);
});

test('logAksi_ tidak pernah melempar', () => {
  const d = siap();
  const g = d.g;
  d.sesiRusak = true;
  assert.doesNotThrow(() => g.logAksi_('A', 'B', 'C', 'D'));
  d.sesiRusak = false;
  delete d.sheets.LOG;
  g.repoInvalidate_();
  assert.doesNotThrow(() => g.logAksi_('A', 'B', 'C', { objek: 1 }));
  assert.doesNotThrow(() => g.logAksi_());
  const kosong = buatDunia({ adaAktif: false });
  assert.doesNotThrow(() => kosong.g.logAksi_('A', 'B', 'C', 'D'));
});

test('seedContoh: bertanda CONTOH, isi karhutla, idempoten', () => {
  const d = siap();
  const g = d.g;
  const hasil = g.seedContoh();
  assert.equal(hasil.ok, true);
  const lokasi = g.repoGetAll_('LOKASI');
  const aset = g.repoGetAll_('ASET');
  const paket = g.repoGetAll_('PAKET');
  const isi = g.repoGetAll_('PAKET_ITEM');
  assert.equal(lokasi.length, 2);
  assert.ok(aset.length >= 7 && aset.length <= 9, 'sekitar 8 aset');
  assert.equal(paket.length, 1);
  assert.ok(isi.length >= 2);
  const idLokasi = lokasi.map((l) => l.id);
  const idAset = aset.map((a) => a.id);
  aset.forEach((a) => {
    assert.equal(a.keterangan, 'CONTOH');
    assert.ok(g.SIPAKAT.KATEGORI_ASET.includes(a.kategori), a.kategori);
    assert.ok(g.SIPAKAT.KONDISI.includes(a.kondisi), a.kondisi);
    assert.ok(idLokasi.includes(a.lokasi_id));
    assert.ok(Number(a.jumlah) > 0);
    assert.ok(Number(a.cadangan_siaga) <= Number(a.jumlah));
    assert.equal(a.merk, '', 'merek tidak dikarang');
  });
  const nama = aset.map((a) => a.nama_barang.toLowerCase()).join('|');
  ['pompa', 'selang', 'nozzle', 'tandon', 'tenda'].forEach((k) => assert.ok(nama.includes(k), 'ada ' + k));
  assert.ok(aset.some((a) => a.kritis_karhutla === true && Number(a.cadangan_siaga) > 0));
  lokasi.forEach((l) => {
    assert.match(String(l.keterangan), /CONTOH/);
    assert.ok(g.SIPAKAT.JENIS_LOKASI.includes(l.jenis_lokasi));
    assert.ok(g.SIPAKAT.KECAMATAN.includes(l.kecamatan));
    assert.ok(l.lat > -4.5 && l.lat < -1 && l.lng > 114 && l.lng < 117);
  });
  assert.match(paket[0].nama_paket + ' ' + paket[0].deskripsi, /CONTOH/);
  isi.forEach((i) => {
    assert.equal(i.paket_id, paket[0].id);
    assert.ok(idAset.includes(i.aset_id));
    assert.ok(i.jumlah >= 1);
  });

  const kedua = g.seedContoh();
  assert.equal(kedua.dilewati, true);
  assert.equal(g.repoGetAll_('ASET').length, aset.length);
  assert.equal(g.repoGetAll_('LOKASI').length, 2);
  assert.equal(g.repoGetAll_('PAKET').length, 1);
  assert.equal(d.kunci.dipegang, false);
});

test('pasangPemicuOtomatis: membuang pemicu lama kedua penangan lalu memasang ulang', () => {
  const d = siap();
  const g = d.g;
  const lain = { getHandlerFunction: () => 'fungsiLain', getUniqueId: () => 'X', getEventType: () => 'CLOCK' };
  d.pemicu.push(lain);
  g.pasangPemicuOtomatis();
  g.pasangPemicuOtomatis();
  assert.equal(d.pemicu.length, 3);
  assert.ok(d.pemicu.includes(lain), 'pemicu lain tidak disentuh');
  const scan = d.pemicu.filter((t) => t.fn === 'scanBaFolder');
  const ingat = d.pemicu.filter((t) => t.fn === 'pengingatHarian');
  assert.equal(scan.length, 1);
  assert.equal(ingat.length, 1);
  assert.deepEqual(scan[0].jadwal, { menit: 15 });
  assert.deepEqual(ingat[0].jadwal, { hari: 1, jam: 7 });
});

test('pasangPemicuOtomatis: akun kedua ditolak agar pemicu tidak ganda', () => {
  const d = siap();
  d.g.pasangPemicuOtomatis();
  const jumlah = d.pemicu.length;
  d.email = d.pemilik = 'admin2@contoh.test';
  assert.throws(() => d.g.pasangPemicuOtomatis(), /sudah dipasang oleh admin@contoh\.test/);
  assert.equal(d.pemicu.length, jumlah);
});

test('appsscript.json sesuai kebutuhan web app', () => {
  const m = JSON.parse(fs.readFileSync(path.join(SRC, 'appsscript.json'), 'utf8'));
  assert.equal(m.timeZone, 'Asia/Makassar');
  assert.equal(m.runtimeVersion, 'V8');
  assert.deepEqual(m.webapp, { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' });
  assert.deepEqual(m.dependencies.enabledAdvancedServices, [{ userSymbol: 'Drive', version: 'v3', serviceId: 'drive' }]);
  const awalan = 'https://www.googleapis.com/auth/';
  assert.deepEqual(m.oauthScopes.slice().sort(), ['spreadsheets', 'drive', 'documents', 'script.scriptapp',
    'script.send_mail', 'script.container.ui', 'userinfo.email'].map((s) => awalan + s).sort());
});
