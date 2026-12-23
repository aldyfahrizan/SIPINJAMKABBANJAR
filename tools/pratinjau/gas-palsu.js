'use strict';
// Tiruan dalam memori untuk API Google yang tercantum di docs/KONTRAK.md bagian 6, tidak lebih.
// Anggota lain melempar galat yang menyebut namanya (lewat Proxy), supaya celah terlihat.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { buatTemplat } = require('./templat.js');

/** Kunci simbol untuk data internal objek tiruan (dibaca server, tidak terlihat oleh kode .gs). */
const DALAM = Symbol.for('pratinjau.dalam');
const MIME_DOC = 'application/vnd.google-apps.document';
const MIME_FOLDER = 'application/vnd.google-apps.folder';
const PERINGATAN_SEKALI = new Set();

function ketat(nama, obj) {
  return new Proxy(obj, {
    get(target, kunci, penerima) {
      if (typeof kunci === 'symbol' || kunci in target) return Reflect.get(target, kunci, penerima);
      if (kunci === 'then' || kunci === 'toJSON') return undefined;
      throw new Error('Pratinjau: ' + nama + '.' + kunci + ' tidak diemulasikan (di luar daftar API docs/KONTRAK.md bagian 6).');
    }
  });
}

function idAcak(panjang) {
  return '1' + crypto.randomBytes(panjang).toString('base64url').slice(0, panjang - 1);
}

// ---------------------------------------------------------------- byte

function keBertanda(buf) {
  return Array.from(buf, (b) => (b > 127 ? b - 256 : b));
}

function keBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (Array.isArray(data)) return Buffer.from(data.map((b) => b & 255));
  return Buffer.from(String(data), 'utf8');
}

// ---------------------------------------------------------------- tanggal

function formatTanggal(d, tz, pola) {
  if (Object.prototype.toString.call(d) !== '[object Date]' || isNaN(d.getTime())) {
    throw new Error('Utilities.formatDate: tanggal tidak sah');
  }
  let bagian;
  try {
    bagian = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    }).formatToParts(d);
  } catch (e) {
    throw new Error('Utilities.formatDate: zona waktu tidak dikenal: ' + tz);
  }
  const p = {};
  bagian.forEach((x) => { p[x.type] = x.value; });
  const nilai = { y: p.year, M: p.month, d: p.day, H: p.hour, m: p.minute, s: p.second,
    S: String(d.getUTCMilliseconds()).padStart(3, '0') };
  let hasil = '';
  for (let i = 0; i < pola.length;) {
    const c = pola[i];
    if (c === "'") {
      const akhir = pola.indexOf("'", i + 1);
      if (akhir === -1) throw new Error('Utilities.formatDate: kutip tidak tertutup dalam pola ' + pola);
      hasil += akhir === i + 1 ? "'" : pola.slice(i + 1, akhir);
      i = akhir + 1;
      continue;
    }
    if (/[A-Za-z]/.test(c)) {
      let j = i;
      while (pola[j] === c) j++;
      const n = j - i;
      if (!(c in nilai)) throw new Error('Pratinjau: pola formatDate "' + c + '" tidak diemulasikan (pola: ' + pola + ')');
      let v = nilai[c];
      if (c === 'y') v = n === 2 ? v.slice(2) : v;
      else if (c !== 'S') v = n === 1 ? String(Number(v)) : v.padStart(n, '0');
      hasil += v;
      i = j;
      continue;
    }
    hasil += c;
    i++;
  }
  return hasil;
}

// ---------------------------------------------------------------- nilai sel

/** Nilai yang disimpan Sheets untuk masukan v (lokal en_US, zona Asia/Makassar). */
function nilaiSel(v, teksPolos) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return new Date(v.getTime());
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  v = String(v);
  if (v.charAt(0) === "'") return v.slice(1);
  if (teksPolos || v === '') return v;
  if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(v.trim())) return Number(v);
  if (/^(true|false)$/i.test(v.trim())) return v.trim().toUpperCase() === 'TRUE';
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (t) {
    const d = new Date(Date.UTC(+t[1], +t[2] - 1, +t[3]) - 8 * 3600 * 1000);
    if (formatTanggal(d, 'Asia/Makassar', 'yyyy-MM-dd') === v.trim()) return d;
  }
  // Sheets juga menafsirkan d/m, d/m/y, jam, dan persen; di sini cukup ditandai rusak agar tes menangkapnya.
  if (/^\d{1,4}[\/-]\d{1,2}([\/-]\d{1,4})?$|^\d{1,2}[:]\d{2}(:\d{2})?$|^\d+(\.\d+)?%$/.test(v.trim())) return new Date(0);
  return v;
}

function salinNilai(v) {
  return Object.prototype.toString.call(v) === '[object Date]' ? new Date(v.getTime()) : v;
}

// ---------------------------------------------------------------- keadaan

function buatKeadaan(opsi) {
  const k = {
    adminEmail: opsi.adminEmail || 'admin@pratinjau.local',
    penggunaAktif: '',
    urlDasar: opsi.urlDasar || 'http://localhost:8787',
    fixturesDir: opsi.fixturesDir || path.join(__dirname, '..', '..', 'tests', 'fixtures'),
    spreadsheet: {},
    aktifId: '',
    properti: {},
    cache: {},
    folder: {},
    berkas: {},
    dokumen: {},
    email: [],
    pemicu: [],
    ui: [],
    rootId: idAcak(19)
  };
  k.folder[k.rootId] = { id: k.rootId, nama: 'My Drive', induk: '', dibuat: Date.now() };
  k.aktifId = buatSpreadsheet(k, 'SIPAKAT BPBD Banjar (pratinjau)');
  return k;
}

function buatSpreadsheet(k, nama) {
  const id = idAcak(44);
  k.spreadsheet[id] = { id, nama, sheets: [] };
  return id;
}

// ---------------------------------------------------------------- Spreadsheet

function bungkusSpreadsheet(k, data) {
  return ketat('Spreadsheet', {
    getId: () => data.id,
    getUrl: () => k.urlDasar + '/__keadaan',
    getSheetByName(nama) {
      const s = data.sheets.find((x) => x.nama === nama);
      return s ? bungkusSheet(s) : null;
    },
    insertSheet(nama) {
      if (nama === undefined) nama = 'Sheet' + (data.sheets.length + 1);
      nama = String(nama);
      if (data.sheets.some((x) => x.nama === nama)) {
        throw new Error('Sheet dengan nama "' + nama + '" sudah ada. Masukkan nama lain.');
      }
      const s = { nama, baris: [], format: {}, beku: 0, kolomMaks: 26 };
      data.sheets.push(s);
      return bungkusSheet(s);
    }
  });
}

function barisTerakhir(s) {
  for (let r = s.baris.length - 1; r >= 0; r--) {
    if ((s.baris[r] || []).some((v) => v !== '')) return r + 1;
  }
  return 0;
}

function kolomTerakhir(s) {
  let maks = 0;
  s.baris.forEach((b) => {
    for (let c = (b || []).length - 1; c >= 0; c--) {
      if (b[c] !== '') { maks = Math.max(maks, c + 1); break; }
    }
  });
  return maks;
}

function tulisSel(s, r, c, v) {
  while (s.baris.length < r) s.baris.push([]);
  const b = s.baris[r - 1];
  while (b.length < c) b.push('');
  b[c - 1] = nilaiSel(v, s.format[r + ',' + c] === '@');
}

function bacaSel(s, r, c) {
  const b = s.baris[r - 1];
  const v = b ? b[c - 1] : undefined;
  return v === undefined ? '' : salinNilai(v);
}

function bungkusSheet(s) {
  const sheet = ketat('Sheet', {
    getName: () => s.nama,
    getLastRow: () => barisTerakhir(s),
    getLastColumn: () => kolomTerakhir(s),
    getMaxColumns: () => s.kolomMaks,
    insertColumnsAfter(sesudah, jumlah) {
      if (sesudah !== s.kolomMaks) throw new Error('Pratinjau: insertColumnsAfter hanya diemulasikan di ujung kanan.');
      s.kolomMaks += jumlah;
      return sheet;
    },
    getRange(r, c, nr, nc) {
      if (nr === undefined) nr = 1;
      if (nc === undefined) nc = 1;
      [r, c, nr, nc].forEach((x) => {
        if (typeof x !== 'number' || !Number.isInteger(x)) {
          throw new Error('Pratinjau: Sheet.getRange hanya diemulasikan untuk (baris, kolom, jumlahBaris, jumlahKolom) berupa angka.');
        }
      });
      if (r < 1 || c < 1 || nr < 1 || nc < 1) throw new Error('Koordinat atau dimensi rentang tidak sah: ' + [r, c, nr, nc].join(', '));
      if (c + nc - 1 > s.kolomMaks) throw new Error('Koordinat rentang berada di luar dimensi sheet.');
      return bungkusRange(s, r, c, nr, nc);
    },
    getDataRange() {
      return bungkusRange(s, 1, 1, Math.max(1, barisTerakhir(s)), Math.max(1, kolomTerakhir(s)));
    },
    appendRow(nilai) {
      if (!Array.isArray(nilai)) throw new Error('Sheet.appendRow: parameter harus array');
      const r = barisTerakhir(s) + 1;
      s.kolomMaks = Math.max(s.kolomMaks, nilai.length);
      s.baris.length = Math.min(s.baris.length, r - 1);
      nilai.forEach((v, i) => tulisSel(s, r, i + 1, v));
      if (!nilai.length) tulisSel(s, r, 1, '');
      return sheet;
    },
    deleteRow(r) {
      if (!Number.isInteger(r) || r < 1) throw new Error('Sheet.deleteRow: nomor baris tidak sah: ' + r);
      if (r <= s.baris.length) s.baris.splice(r - 1, 1);
      const formatBaru = {};
      Object.keys(s.format).forEach((kunci) => {
        const [fr, fc] = kunci.split(',').map(Number);
        if (fr === r) return;
        formatBaru[(fr > r ? fr - 1 : fr) + ',' + fc] = s.format[kunci];
      });
      s.format = formatBaru;
      return sheet;
    },
    setFrozenRows(n) { s.beku = n; return sheet; }
  });
  return sheet;
}

function bungkusRange(s, r, c, nr, nc) {
  const range = ketat('Range', {
    getValues() {
      const hasil = [];
      for (let i = 0; i < nr; i++) {
        const b = [];
        for (let j = 0; j < nc; j++) b.push(bacaSel(s, r + i, c + j));
        hasil.push(b);
      }
      return hasil;
    },
    setValues(nilai) {
      if (!Array.isArray(nilai) || nilai.length !== nr) {
        throw new Error('Jumlah baris data tidak cocok dengan rentang: data ' + (nilai && nilai.length) + ', rentang ' + nr + '.');
      }
      nilai.forEach((b, i) => {
        if (!Array.isArray(b) || b.length !== nc) {
          throw new Error('Jumlah kolom data tidak cocok dengan rentang: data ' + (b && b.length) + ', rentang ' + nc + '.');
        }
      });
      nilai.forEach((b, i) => b.forEach((v, j) => tulisSel(s, r + i, c + j, v)));
      return range;
    },
    getValue: () => bacaSel(s, r, c),
    setValue(v) { tulisSel(s, r, c, v); return range; },
    setNumberFormat(f) {
      for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) s.format[(r + i) + ',' + (c + j)] = String(f);
      return range;
    }
  });
  return range;
}

function buatSpreadsheetApp(k) {
  function catat(jenis, isi) { k.ui.push(Object.assign({ jenis, waktu: new Date().toISOString() }, isi)); }
  const ui = ketat('Ui', {
    createMenu(judul) {
      const butir = [];
      const menu = ketat('Menu', {
        addItem(label, fungsi) { butir.push({ label, fungsi }); return menu; },
        addSeparator() { butir.push({ pemisah: true }); return menu; },
        addToUi() { catat('menu', { judul, butir }); }
      });
      return menu;
    },
    showModalDialog(html, judul) {
      const d = html && html[DALAM];
      catat('dialog', { judul, lebar: d && d.lebar, tinggi: d && d.tinggi });
    },
    alert(...arg) { catat('alert', { arg: arg.filter((a) => typeof a === 'string') }); return 'OK'; }
  });
  return ketat('SpreadsheetApp', {
    openById(id) {
      const data = k.spreadsheet[id];
      if (!data) throw new Error('Spreadsheet dengan id ' + id + ' tidak ditemukan.');
      return bungkusSpreadsheet(k, data);
    },
    getActiveSpreadsheet: () => bungkusSpreadsheet(k, k.spreadsheet[k.aktifId]),
    create(nama) { return bungkusSpreadsheet(k, k.spreadsheet[buatSpreadsheet(k, String(nama))]); },
    getUi: () => ui,
    // Di luar daftar kontrak bagian 6, tetapi dipakai Repo.gs (repoWithLock_). Ditiru sebagai no-op
    // supaya aplikasi tetap jalan, dengan peringatan sekali per proses agar celah kontraknya terlihat.
    flush() {
      if (!PERINGATAN_SEKALI.has('flush')) {
        PERINGATAN_SEKALI.add('flush');
        console.warn('[pratinjau] SpreadsheetApp.flush dipanggil: tidak ada di docs/KONTRAK.md bagian 6 (ditiru sebagai no-op).');
      }
    }
  });
}

// ---------------------------------------------------------------- Properties, Cache, Lock, Session

function buatPropertiesService(k) {
  const p = ketat('Properties', {
    getProperty: (kunci) => (Object.prototype.hasOwnProperty.call(k.properti, kunci) ? k.properti[kunci] : null),
    setProperty(kunci, nilai) { k.properti[kunci] = String(nilai); return p; },
    getProperties: () => Object.assign({}, k.properti),
    deleteProperty(kunci) { delete k.properti[kunci]; return p; }
  });
  return ketat('PropertiesService', { getScriptProperties: () => p });
}

function buatCacheService(k) {
  const c = ketat('Cache', {
    get(kunci) {
      const e = k.cache[kunci];
      if (!e) return null;
      if (Date.now() >= e.habis) { delete k.cache[kunci]; return null; }
      return e.nilai;
    },
    put(kunci, nilai, detik) {
      nilai = String(nilai);
      if (Buffer.byteLength(nilai) > 100 * 1024) throw new Error('Argumen terlalu besar: nilai cache melebihi 100 KB (' + kunci + ').');
      const d = Math.min(21600, detik === undefined ? 600 : Number(detik));
      k.cache[kunci] = { nilai, habis: Date.now() + d * 1000 };
    },
    remove(kunci) { delete k.cache[kunci]; }
  });
  return ketat('CacheService', { getScriptCache: () => c });
}

function buatLockService() {
  let tingkat = 0;
  const kunci = ketat('Lock', {
    waitLock() { tingkat++; },
    tryLock() { tingkat++; return true; },
    releaseLock() { tingkat = Math.max(0, tingkat - 1); },
    hasLock: () => tingkat > 0
  });
  return ketat('LockService', { getScriptLock: () => kunci });
}

function buatSession(k) {
  const pengguna = (ambil) => ketat('User', { getEmail: ambil });
  return ketat('Session', {
    getActiveUser: () => pengguna(() => k.penggunaAktif),
    getEffectiveUser: () => pengguna(() => k.adminEmail)
  });
}

// ---------------------------------------------------------------- Utilities

function buatBlob(isi, mime, nama) {
  const d = { isi: keBuffer(isi), mime: mime || null, nama: nama || null };
  return ketat('Blob', {
    [DALAM]: d,
    getBytes: () => keBertanda(d.isi),
    getContentType: () => d.mime,
    getName: () => d.nama,
    getDataAsString: () => d.isi.toString('utf8')
  });
}

function buatUtilities() {
  const algoritma = { MD5: 'md5', SHA_1: 'sha1', SHA_256: 'sha256', SHA_384: 'sha384', SHA_512: 'sha512' };
  const DigestAlgorithm = ketat('DigestAlgorithm', { MD2: 'MD2', MD5: 'MD5', SHA_1: 'SHA_1', SHA_256: 'SHA_256', SHA_384: 'SHA_384', SHA_512: 'SHA_512' });
  return ketat('Utilities', {
    DigestAlgorithm,
    Charset: ketat('Charset', { UTF_8: 'UTF_8', US_ASCII: 'US_ASCII' }),
    formatDate: formatTanggal,
    getUuid: () => crypto.randomUUID(),
    computeDigest(algo, nilai) {
      if (!algoritma[algo]) throw new Error('Pratinjau: Utilities.computeDigest algoritma ' + algo + ' tidak diemulasikan.');
      return keBertanda(crypto.createHash(algoritma[algo]).update(keBuffer(nilai)).digest());
    },
    computeHmacSha256Signature(nilai, kunci) {
      return keBertanda(crypto.createHmac('sha256', keBuffer(kunci)).update(keBuffer(nilai)).digest());
    },
    base64Encode: (data) => keBuffer(data).toString('base64'),
    base64EncodeWebSafe: (data) => keBuffer(data).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64Decode(teks) {
      teks = String(teks);
      if (/[^A-Za-z0-9+/=\s]/.test(teks)) throw new Error('Tidak dapat mendekode string base64: karakter tidak sah.');
      return keBertanda(Buffer.from(teks, 'base64'));
    },
    newBlob: buatBlob,
    sleep() {}
  });
}

// ---------------------------------------------------------------- Html, Content

function buatHtmlOutput(isi) {
  const d = { jenis: 'html', isi, judul: null, meta: [], xframe: null, lebar: null, tinggi: null };
  const out = ketat('HtmlOutput', {
    [DALAM]: d,
    getContent: () => d.isi,
    setTitle(t) { d.judul = String(t); return out; },
    addMetaTag(nama, isiMeta) { d.meta.push({ nama: String(nama), isi: String(isiMeta) }); return out; },
    setXFrameOptionsMode(m) { d.xframe = m; return out; },
    setWidth(w) { d.lebar = w; return out; },
    setHeight(h) { d.tinggi = h; return out; }
  });
  return out;
}

function buatHtmlService(srcDir, ambilKonteks) {
  function baca(nama) {
    const p = path.join(srcDir, String(nama).replace(/\.html$/, '') + '.html');
    if (!p.startsWith(path.resolve(srcDir) + path.sep) || !fs.existsSync(p)) {
      throw new Error('Tidak ada berkas HTML bernama ' + nama + '.');
    }
    return fs.readFileSync(p, 'utf8');
  }
  return ketat('HtmlService', {
    XFrameOptionsMode: ketat('XFrameOptionsMode', { ALLOWALL: 'ALLOWALL', DEFAULT: 'DEFAULT' }),
    createTemplateFromFile(nama) {
      const jalankan = buatTemplat(baca(nama), String(nama), ambilKonteks());
      const t = ketat('HtmlTemplate', {
        evaluate() {
          const data = {};
          Object.keys(t).forEach((x) => { if (x !== 'evaluate') data[x] = t[x]; });
          return buatHtmlOutput(jalankan(data));
        }
      });
      return t;
    },
    createHtmlOutputFromFile: (nama) => buatHtmlOutput(baca(nama))
  });
}

function buatContentService() {
  const MimeType = ketat('MimeType', { JSON: 'application/json', TEXT: 'text/plain', JAVASCRIPT: 'application/javascript', CSV: 'text/csv' });
  return ketat('ContentService', {
    MimeType,
    createTextOutput(teks) {
      const d = { jenis: 'teks', isi: teks === undefined ? '' : String(teks), mime: MimeType.TEXT };
      const out = ketat('TextOutput', {
        [DALAM]: d,
        getContent: () => d.isi,
        getMimeType: () => d.mime,
        setMimeType(m) { d.mime = m; return out; }
      });
      return out;
    }
  });
}

// ---------------------------------------------------------------- Drive

function iterator(nama, daftar) {
  let i = 0;
  return ketat(nama, {
    hasNext: () => i < daftar.length,
    next() {
      if (i >= daftar.length) throw new Error('Tidak ada lagi item dalam iterator.');
      return daftar[i++];
    }
  });
}

function teksDokumen(dok) {
  return dok.isi.map((e) => (e.tipe === 'tabel' ? e.baris.map((b) => b.join('\t')).join('\n') : e.teks)).join('\n');
}

function bungkusBerkas(k, id) {
  const f = k.berkas[id];
  const file = ketat('File', {
    getId: () => f.id,
    getName: () => f.nama,
    getUrl: () => k.urlDasar + '/__berkas/' + f.id,
    getMimeType: () => f.mime,
    getBlob() {
      if (f.mime === MIME_DOC) return buatBlob(teksDokumen(k.dokumen[f.id]), 'text/plain', f.nama);
      return buatBlob(f.isi, f.mime, f.nama);
    },
    moveTo(folder) {
      const fid = folder.getId();
      if (!k.folder[fid]) throw new Error('Folder tujuan tidak ditemukan: ' + fid);
      f.induk = fid;
      return file;
    },
    setName(n) { f.nama = String(n); return file; },
    setSharing(akses, izin) { f.akses = akses; f.izin = izin; return file; },
    setTrashed(b) { f.sampah = !!b; return file; },
    getDateCreated: () => new Date(f.dibuat)
  });
  return file;
}

function bungkusFolder(k, id) {
  const d = k.folder[id];
  const anakFolder = () => Object.values(k.folder).filter((x) => x.induk === id && !x.sampah);
  const anakBerkas = () => Object.values(k.berkas).filter((x) => x.induk === id && !x.sampah);
  return ketat('Folder', {
    getId: () => d.id,
    getName: () => d.nama,
    getUrl: () => k.urlDasar + '/__berkas/' + d.id,
    getFoldersByName: (nama) => iterator('FolderIterator', anakFolder().filter((x) => x.nama === nama).map((x) => bungkusFolder(k, x.id))),
    createFolder: (nama) => bungkusFolder(k, buatFolder(k, nama, id)),
    createFile(blob) {
      const b = blob && blob[DALAM];
      if (!b) throw new Error('Pratinjau: Folder.createFile hanya diemulasikan untuk createFile(blob).');
      return bungkusBerkas(k, buatBerkas(k, { nama: b.nama || 'Untitled', mime: b.mime || 'application/octet-stream', isi: b.isi, induk: id }));
    },
    getFiles: () => iterator('FileIterator', anakBerkas().map((x) => bungkusBerkas(k, x.id))),
    getFilesByType: (mime) => iterator('FileIterator', anakBerkas().filter((x) => x.mime === mime).map((x) => bungkusBerkas(k, x.id)))
  });
}

function buatFolder(k, nama, induk) {
  const id = idAcak(33);
  k.folder[id] = { id, nama: String(nama), induk, dibuat: Date.now() };
  return id;
}

function buatBerkas(k, f) {
  const id = idAcak(33);
  k.berkas[id] = Object.assign({ id, dibuat: Date.now(), sampah: false, akses: 'PRIVATE', izin: 'EDIT' }, f);
  return id;
}

function buatDokumenBaru(k, nama, induk, isi) {
  const id = buatBerkas(k, { nama: String(nama), mime: MIME_DOC, isi: null, induk });
  k.dokumen[id] = { id, isi: isi || [], margin: {} };
  return id;
}

function buatDriveApp(k) {
  return ketat('DriveApp', {
    Access: ketat('Access', { ANYONE: 'ANYONE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', DOMAIN: 'DOMAIN', DOMAIN_WITH_LINK: 'DOMAIN_WITH_LINK', PRIVATE: 'PRIVATE' }),
    Permission: ketat('Permission', { VIEW: 'VIEW', EDIT: 'EDIT', COMMENT: 'COMMENT', OWNER: 'OWNER', ORGANIZER: 'ORGANIZER', FILE_ORGANIZER: 'FILE_ORGANIZER', NONE: 'NONE' }),
    getRootFolder: () => bungkusFolder(k, k.rootId),
    getFoldersByName: (nama) => iterator('FolderIterator', Object.values(k.folder)
      .filter((x) => x.nama === nama && x.id !== k.rootId && !x.sampah).map((x) => bungkusFolder(k, x.id))),
    createFolder: (nama) => bungkusFolder(k, buatFolder(k, nama, k.rootId)),
    getFolderById(id) {
      if (!k.folder[id]) throw new Error('Folder dengan id ' + id + ' tidak ditemukan atau Anda tidak punya izin.');
      return bungkusFolder(k, id);
    },
    getFileById(id) {
      if (!k.berkas[id]) throw new Error('Berkas dengan id ' + id + ' tidak ditemukan atau Anda tidak punya izin.');
      return bungkusBerkas(k, id);
    }
  });
}

function buatDrive(k) {
  return ketat('Drive', {
    Files: ketat('Drive.Files', {
      copy(resource, fileId) {
        const asal = k.berkas[fileId];
        if (!asal) throw new Error('Drive.Files.copy: berkas tidak ditemukan: ' + fileId);
        resource = resource || {};
        const nama = resource.name || ('Salinan ' + asal.nama);
        const induk = (resource.parents && resource.parents[0]) || asal.induk;
        const mime = resource.mimeType || asal.mime;
        let id;
        if (mime === MIME_DOC) {
          let teks;
          const fixture = path.join(k.fixturesDir, asal.nama.replace(/\.[^.]*$/, '') + '.txt');
          if (asal.mime === MIME_DOC) teks = teksDokumen(k.dokumen[asal.id]);
          else if (fs.existsSync(fixture)) teks = fs.readFileSync(fixture, 'utf8');
          else teks = asal.isi.toString('utf8');
          id = buatDokumenBaru(k, nama, induk, teks.split(/\r?\n/).map((t) => ({ tipe: 'paragraf', teks: t })));
        } else {
          id = buatBerkas(k, { nama, mime, isi: Buffer.from(asal.isi || ''), induk });
        }
        return { kind: 'drive#file', id, name: nama, mimeType: mime };
      }
    })
  });
}

// ---------------------------------------------------------------- DocumentApp

function buatDocumentApp(k) {
  const ParagraphHeading = ketat('ParagraphHeading', { NORMAL: 'NORMAL', HEADING1: 'HEADING1', HEADING2: 'HEADING2',
    HEADING3: 'HEADING3', HEADING4: 'HEADING4', HEADING5: 'HEADING5', HEADING6: 'HEADING6', TITLE: 'TITLE', SUBTITLE: 'SUBTITLE' });
  const HorizontalAlignment = ketat('HorizontalAlignment', { LEFT: 'LEFT', CENTER: 'CENTER', RIGHT: 'RIGHT', JUSTIFY: 'JUSTIFY' });

  function elemen(nama, e) {
    const teks = ketat('Text', {
      setBold(...a) { if (a.length === 1) e.tebal = !!a[0]; return teks; },
      getText: () => e.teks
    });
    const el = ketat(nama, {
      setHeading(h) { e.heading = h; return el; },
      setAlignment(a) { e.rata = a; return el; },
      setBold(b) { e.tebal = !!b; return el; },
      editAsText: () => teks
    });
    return el;
  }

  function bungkusDokumen(id) {
    const d = k.dokumen[id];
    const body = ketat('Body', {
      appendParagraph(t) { const e = { tipe: 'paragraf', teks: String(t) }; d.isi.push(e); return elemen('Paragraph', e); },
      appendListItem(t) { const e = { tipe: 'butir', teks: String(t) }; d.isi.push(e); return elemen('ListItem', e); },
      appendTable(baris) {
        const e = { tipe: 'tabel', baris: (baris || []).map((b) => b.map((x) => String(x))) };
        d.isi.push(e);
        const tabel = ketat('Table', { setBorderWidth(n) { e.garis = n; return tabel; } });
        return tabel;
      },
      getText: () => teksDokumen(d),
      setMarginTop(n) { d.margin.atas = n; return body; },
      setMarginBottom(n) { d.margin.bawah = n; return body; },
      setMarginLeft(n) { d.margin.kiri = n; return body; },
      setMarginRight(n) { d.margin.kanan = n; return body; }
    });
    return ketat('Document', {
      getId: () => id,
      getUrl: () => k.urlDasar + '/__berkas/' + id,
      getBody: () => body,
      saveAndClose() { d.disimpan = true; }
    });
  }

  return ketat('DocumentApp', {
    ParagraphHeading,
    HorizontalAlignment,
    create: (nama) => bungkusDokumen(buatDokumenBaru(k, nama, k.rootId)),
    openById(id) {
      if (!k.dokumen[id]) throw new Error('Dokumen dengan id ' + id + ' tidak ditemukan.');
      return bungkusDokumen(id);
    }
  });
}

// ---------------------------------------------------------------- Mail, Script, Logger, console

function buatMailApp(k) {
  return ketat('MailApp', {
    sendEmail(pesan) {
      if (!pesan || typeof pesan !== 'object') throw new Error('Pratinjau: MailApp.sendEmail hanya diemulasikan untuk bentuk objek {to, subject, body, name}.');
      if (!pesan.to) throw new Error('MailApp.sendEmail: penerima (to) kosong.');
      k.email.push(Object.assign({ waktu: new Date().toISOString() }, JSON.parse(JSON.stringify(pesan))));
    },
    getRemainingDailyQuota: () => 100
  });
}

function buatScriptApp(k) {
  const EventType = ketat('EventType', { CLOCK: 'CLOCK', ON_OPEN: 'ON_OPEN', ON_EDIT: 'ON_EDIT', ON_FORM_SUBMIT: 'ON_FORM_SUBMIT', ON_CHANGE: 'ON_CHANGE' });
  const bungkus = (t) => ketat('Trigger', {
    getHandlerFunction: () => t.fungsi,
    getUniqueId: () => t.id,
    getEventType: () => t.jenis
  });
  return ketat('ScriptApp', {
    EventType,
    getProjectTriggers: () => k.pemicu.map(bungkus),
    newTrigger(fungsi) {
      const jadwal = {};
      return ketat('TriggerBuilder', {
        timeBased() {
          const b = ketat('ClockTriggerBuilder', {
            everyMinutes(n) { jadwal.menit = n; return b; },
            everyHours(n) { jadwal.jam = n; return b; },
            everyDays(n) { jadwal.hari = n; return b; },
            atHour(n) { jadwal.padaJam = n; return b; },
            nearMinute(n) { jadwal.dekatMenit = n; return b; },
            inTimezone(tz) { jadwal.tz = tz; return b; },
            create() {
              const t = { id: String(Date.now()) + String(k.pemicu.length), fungsi: String(fungsi), jenis: 'CLOCK', jadwal };
              k.pemicu.push(t);
              return bungkus(t);
            }
          });
          return b;
        }
      });
    },
    deleteTrigger(pemicu) {
      const id = pemicu.getUniqueId();
      k.pemicu = k.pemicu.filter((t) => t.id !== id);
    },
    getService: () => ketat('Service', { getUrl: () => k.urlDasar + '/' })
  });
}

function buatConsole() {
  return ketat('console', {
    log: (...a) => console.log('[gs]', ...a),
    warn: (...a) => console.warn('[gs]', ...a),
    error: (...a) => console.error('[gs]', ...a)
  });
}

// ---------------------------------------------------------------- lingkungan

/**
 * @param {{adminEmail?: string, srcDir?: string, fixturesDir?: string, urlDasar?: string}} opsi
 * @returns {{keadaan: object, aturPengguna: function(string), buatKonteks: function(): object, konteks: object}}
 *   buatKonteks() membuat konteks vm baru (satu eksekusi Apps Script) di atas keadaan yang sama.
 */
function buatLingkungan(opsi) {
  opsi = opsi || {};
  const keadaan = buatKeadaan(opsi);
  const srcDir = path.resolve(opsi.srcDir || path.join(__dirname, '..', '..', 'src'));
  function buatKonteks() {
    let konteks = null;
    const konsol = buatConsole();
    konteks = vm.createContext({
      console: konsol,
      Logger: ketat('Logger', { log: (...a) => konsol.log(...a) }),
      SpreadsheetApp: buatSpreadsheetApp(keadaan),
      PropertiesService: buatPropertiesService(keadaan),
      CacheService: buatCacheService(keadaan),
      LockService: buatLockService(),
      Session: buatSession(keadaan),
      Utilities: buatUtilities(),
      HtmlService: buatHtmlService(srcDir, () => konteks),
      ContentService: buatContentService(),
      DriveApp: buatDriveApp(keadaan),
      Drive: buatDrive(keadaan),
      DocumentApp: buatDocumentApp(keadaan),
      MailApp: buatMailApp(keadaan),
      ScriptApp: buatScriptApp(keadaan)
    });
    return konteks;
  }
  return {
    keadaan,
    aturPengguna(email) { keadaan.penggunaAktif = email || ''; },
    buatKonteks
  };
}

module.exports = { buatLingkungan, DALAM, MIME_DOC, MIME_FOLDER, teksDokumen };
