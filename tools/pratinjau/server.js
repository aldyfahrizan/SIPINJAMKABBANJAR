'use strict';
// Server pratinjau lokal SIPAKAT: menjalankan src/*.gs asli di konteks vm Node di atas tiruan API
// Google (gas-palsu.js) dan menyajikan src/**/*.html lewat emulasi HtmlService. Tanpa dependensi npm.
// Setiap permintaan = satu eksekusi Apps Script: konteks vm baru, keadaan (Sheet, Drive, dll.) tetap.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buatLingkungan, DALAM, MIME_DOC } = require('./gas-palsu.js');
const { escapeHtml } = require('./templat.js');

const AKAR = path.join(__dirname, '..', '..');

/** Skrip yang disisipkan ke setiap halaman HTML: google.script.run, host, url. */
const SKRIP_KLIEN = `(function () {
  function runner(o) {
    return new Proxy({}, { get: function (_, nama) {
      if (typeof nama !== 'string') return undefined;
      if (nama === 'withSuccessHandler') return function (f) { return runner(gabung(o, { sukses: f })); };
      if (nama === 'withFailureHandler') return function (f) { return runner(gabung(o, { gagal: f })); };
      if (nama === 'withUserObject') return function (u) { return runner(gabung(o, { objek: u, adaObjek: true })); };
      return function () { kirim(nama, Array.prototype.slice.call(arguments), o); };
    } });
  }
  function gabung(a, b) { var h = {}, k; for (k in a) h[k] = a[k]; for (k in b) h[k] = b[k]; return h; }
  function kirim(fn, args, o) {
    function gagal(err) {
      if (o.gagal) o.gagal(err, o.objek); else console.error('google.script.run.' + fn + ' gagal:', err);
    }
    window.fetch('/__rpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fn: fn, args: args }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j.ok) { if (o.sukses) o.sukses(j.hasil, o.objek); }
        else { var g = new Error(j.galat); g.name = 'ScriptError'; gagal(g); }
      }, function (e) { gagal(new Error('Gagal menghubungi server pratinjau: ' + (e && e.message))); });
  }
  function lokasi() {
    var parameter = {}, parameters = {};
    String(window.location.search || '').replace(/^\\?/, '').split('&').forEach(function (p) {
      if (!p) return;
      var i = p.indexOf('='), k = decodeURIComponent((i < 0 ? p : p.slice(0, i)).replace(/\\+/g, ' '));
      var v = i < 0 ? '' : decodeURIComponent(p.slice(i + 1).replace(/\\+/g, ' '));
      if (!(k in parameter)) { parameter[k] = v; parameters[k] = []; }
      parameters[k].push(v);
    });
    return { hash: String(window.location.hash || '').replace(/^#/, ''), parameter: parameter, parameters: parameters };
  }
  window.google = window.google || {};
  window.google.script = {
    run: runner({}),
    host: { close: function () {} },
    url: { getLocation: function (cb) { setTimeout(function () { cb(lokasi()); }, 0); } }
  };
})();`;

/** Menyisipkan skrip klien, judul, dan meta dari HtmlOutput ke kepala dokumen. */
function sisipkan(html, d) {
  let kepala = '<script>' + SKRIP_KLIEN + '</script>';
  if (d && d.meta) d.meta.forEach((m) => { kepala += '<meta name="' + escapeHtml(m.nama) + '" content="' + escapeHtml(m.isi) + '">'; });
  if (d && d.judul !== null && d.judul !== undefined) {
    html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, '');
    kepala += '<title>' + escapeHtml(d.judul) + '</title>';
  }
  const m = /<head[^>]*>/i.exec(html);
  if (m) return html.slice(0, m.index + m[0].length) + kepala + html.slice(m.index + m[0].length);
  return kepala + html;
}

function halamanPesan(judul, pesan) {
  return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>' + escapeHtml(judul) +
    '</title></head><body style="font-family:sans-serif;margin:2rem"><h1>' + escapeHtml(judul) + '</h1><pre style="white-space:pre-wrap">' +
    escapeHtml(pesan) + '</pre></body></html>';
}

function htmlDokumen(judul, dok) {
  const tag = { HEADING1: 'h1', HEADING2: 'h2', HEADING3: 'h3', HEADING4: 'h4', HEADING5: 'h5', HEADING6: 'h6', TITLE: 'h1', SUBTITLE: 'h2' };
  const rata = { LEFT: 'left', CENTER: 'center', RIGHT: 'right', JUSTIFY: 'justify' };
  const sel = (t) => escapeHtml(t).replace(/\r?\n/g, '<br>');
  let isi = '';
  let dalamDaftar = false;
  dok.isi.forEach((e) => {
    if (e.tipe !== 'butir' && dalamDaftar) { isi += '</ol>'; dalamDaftar = false; }
    if (e.tipe === 'tabel') {
      isi += '<table>' + e.baris.map((b) => '<tr>' + b.map((c) => '<td>' + sel(c) + '</td>').join('') + '</tr>').join('') + '</table>';
      return;
    }
    const gaya = e.rata ? ' style="text-align:' + rata[e.rata] + '"' : '';
    let t = sel(e.teks);
    if (e.tebal) t = '<b>' + t + '</b>';
    if (e.tipe === 'butir') {
      if (!dalamDaftar) { isi += '<ol>'; dalamDaftar = true; }
      isi += '<li' + gaya + '>' + t + '</li>';
      return;
    }
    const nama = tag[e.heading] || 'p';
    isi += '<' + nama + gaya + '>' + (t || '&nbsp;') + '</' + nama + '>';
  });
  if (dalamDaftar) isi += '</ol>';
  return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    escapeHtml(judul) + '</title><style>body{font-family:"Times New Roman",serif;font-size:12pt;line-height:1.5;max-width:21cm;' +
    'margin:1.5cm auto;padding:0 1.5cm;color:#000;background:#fff}p{margin:0 0 .4em}table{border-collapse:collapse;width:100%;' +
    'margin:.5em 0}td{border:1px solid #000;padding:4px 6px;vertical-align:top}</style></head><body>' + isi + '</body></html>';
}

/** Urutan muat: Config.gs dulu, lalu sisanya menurut abjad. */
function daftarGs(srcDir) {
  if (!fs.existsSync(srcDir)) return [];
  const semua = fs.readdirSync(srcDir).filter((n) => n.endsWith('.gs')).sort();
  return semua.includes('Config.gs') ? ['Config.gs'].concat(semua.filter((n) => n !== 'Config.gs')) : semua;
}

/**
 * Menyalakan server pratinjau.
 * @param {{port?: number, seed?: string, srcDir?: string, fixturesDir?: string, adminEmail?: string}} opsi
 * @returns {Promise<{url: string, tutup: function(): Promise<void>, lingkungan: function(): object, dimuat: function(): string[]}>}
 */
function mulai(opsi) {
  opsi = opsi || {};
  const srcDir = path.resolve(opsi.srcDir || path.join(AKAR, 'src'));
  const fixturesDir = path.resolve(opsi.fixturesDir || path.join(AKAR, 'tests', 'fixtures'));
  const adminEmail = opsi.adminEmail || 'admin@pratinjau.local';
  const port = opsi.port !== undefined ? opsi.port : (process.env.PORT ? Number(process.env.PORT) : 8787);
  const seedAwal = opsi.seed || process.env.SEED || 'contoh';
  let urlDasar = '';
  let ling = null;
  let dimuat = [];
  const tembolok = {}; // nama -> {waktu, skrip|null}
  const sudahDilaporkan = new Set();

  function laporSekali(kunci, pesan) {
    if (sudahDilaporkan.has(kunci)) return;
    sudahDilaporkan.add(kunci);
    console.error('[pratinjau] ' + pesan);
  }

  /** Satu eksekusi: konteks baru, semua .gs dijalankan, lalu kerja(konteks, namaFungsiGlobal). */
  function eksekusi(email, kerja) {
    ling.aturPengguna(email);
    const konteks = ling.buatKonteks();
    const awal = new Set(Object.keys(konteks));
    const termuat = [];
    daftarGs(srcDir).forEach((nama) => {
      const p = path.join(srcDir, nama);
      const waktu = fs.statSync(p).mtimeMs;
      let t = tembolok[nama];
      if (!t || t.waktu !== waktu) {
        t = { waktu, skrip: null };
        try {
          t.skrip = new vm.Script(fs.readFileSync(p, 'utf8'), { filename: nama });
        } catch (e) {
          laporSekali(nama + waktu, 'Gagal mengompilasi ' + nama + ' (dilewati): ' + e.message);
        }
        tembolok[nama] = t;
      }
      if (!t.skrip) return;
      try {
        t.skrip.runInContext(konteks);
        termuat.push(nama);
      } catch (e) {
        laporSekali(nama + waktu + 'jalan', 'Galat saat menjalankan bagian atas ' + nama + ': ' + e.message);
        termuat.push(nama);
      }
    });
    dimuat = termuat;
    const publik = new Set(Object.keys(konteks).filter((n) => !awal.has(n) && typeof konteks[n] === 'function' && !n.endsWith('_')));
    return kerja(konteks, publik);
  }

  function bangunUlang(seed) {
    ling = buatLingkungan({ adminEmail, srcDir, fixturesDir, urlDasar });
    const hasil = { ok: true, seed };
    const langkah = ['setupSipakat'].concat(seed === 'contoh' ? ['seedContoh'] : []);
    langkah.forEach((fn) => {
      if (!hasil.ok) return;
      try {
        hasil[fn] = eksekusi(adminEmail, (k) => {
          if (typeof k[fn] !== 'function') return { dilewati: true, pesan: fn + ' belum ada di src/' };
          const h = k[fn]();
          return h === undefined ? null : JSON.parse(JSON.stringify(h));
        });
      } catch (e) {
        hasil.ok = false;
        hasil[fn] = { galat: e.message };
        console.error('[pratinjau] ' + fn + ' gagal: ' + (e.stack || e.message));
      }
    });
    return hasil;
  }

  function kirim(res, status, jenis, isi) {
    res.writeHead(status, { 'Content-Type': jenis, 'Cache-Control': 'no-store' });
    res.end(isi);
  }
  const kirimJson = (res, status, obj) => kirim(res, status, 'application/json; charset=utf-8', JSON.stringify(obj));
  const kirimHtml = (res, status, html) => kirim(res, status, 'text/html; charset=utf-8', html);

  function kirimKeluaran(res, out) {
    const d = out && out[DALAM];
    if (d && d.jenis === 'html') return kirimHtml(res, 200, sisipkan(d.isi, d));
    if (d && d.jenis === 'teks') return kirim(res, 200, d.mime + '; charset=utf-8', d.isi);
    return kirimHtml(res, 500, halamanPesan('Keluaran tidak sah', 'Fungsi harus mengembalikan HtmlOutput atau TextOutput.'));
  }

  function rpc(req, res, badan) {
    let permintaan;
    try {
      permintaan = JSON.parse(badan);
    } catch (e) {
      return kirimJson(res, 400, { ok: false, galat: 'Badan permintaan bukan JSON.' });
    }
    const fn = permintaan && permintaan.fn;
    const args = Array.isArray(permintaan && permintaan.args) ? permintaan.args : [];
    let peran = '';
    try {
      if (req.headers.referer && new URL(req.headers.referer).pathname.startsWith('/admin')) peran = adminEmail;
    } catch (e) { peran = ''; }
    try {
      const teks = eksekusi(peran, (k, publik) => {
        if (typeof fn !== 'string' || !publik.has(fn)) throw new Error('Script function not found: ' + fn);
        const argsKonteks = vm.runInContext('JSON.parse', k)(JSON.stringify(args));
        let adaTanggal = false;
        const hasil = k[fn].apply(null, argsKonteks);
        const s = JSON.stringify({ ok: true, hasil }, function (kunci, v) {
          if (Object.prototype.toString.call(this[kunci]) === '[object Date]') adaTanggal = true;
          return v;
        });
        if (adaTanggal) {
          console.warn('[pratinjau] ' + fn + ' mengembalikan Date. Di Apps Script asli google.script.run menolak Date (hasil bisa null); kirim teks.');
        }
        return s;
      });
      kirim(res, 200, 'application/json; charset=utf-8', teks);
    } catch (e) {
      const pesan = e && e.message !== undefined ? e.message : String(e);
      if (!/^Script function not found/.test(pesan)) console.error('[pratinjau] rpc ' + fn + ': ' + ((e && e.stack) || pesan));
      kirimJson(res, 200, { ok: false, galat: pesan });
    }
  }

  function dumpKeadaan() {
    const k = ling.keadaan;
    const ss = k.spreadsheet[k.aktifId];
    const sheets = {};
    ss.sheets.forEach((s) => {
      const lebar = s.baris.reduce((m, b) => Math.max(m, b.length), 0);
      let akhir = s.baris.length;
      while (akhir > 0 && !s.baris[akhir - 1].some((v) => v !== '')) akhir--;
      sheets[s.nama] = s.baris.slice(0, akhir).map((b) => {
        const salin = b.slice();
        while (salin.length < lebar) salin.push('');
        while (salin.length && salin[salin.length - 1] === '') salin.pop();
        return salin;
      });
    });
    return {
      sheets,
      properti: k.properti,
      email: k.email,
      pemicu: k.pemicu,
      ui: k.ui,
      berkas: Object.values(k.berkas).map((f) => ({ id: f.id, nama: f.nama, mime: f.mime, induk: f.induk, sampah: f.sampah, akses: f.akses })),
      folder: Object.values(k.folder).map((f) => ({ id: f.id, nama: f.nama, induk: f.induk }))
    };
  }

  function berkas(res, id) {
    const k = ling.keadaan;
    const f = k.berkas[id];
    if (f && f.mime === MIME_DOC) return kirimHtml(res, 200, htmlDokumen(f.nama, k.dokumen[id]));
    if (f) return kirim(res, 200, f.mime || 'application/octet-stream', f.isi || '');
    const folder = k.folder[id];
    if (folder) {
      const isi = Object.values(k.folder).filter((x) => x.induk === id).map((x) => '<li>[folder] <a href="/__berkas/' + x.id + '">' + escapeHtml(x.nama) + '</a></li>')
        .concat(Object.values(k.berkas).filter((x) => x.induk === id).map((x) => '<li><a href="/__berkas/' + x.id + '">' + escapeHtml(x.nama) + '</a> ' +
          escapeHtml(x.mime) + (x.sampah ? ' (sampah)' : '') + '</li>'));
      return kirimHtml(res, 200, '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>' + escapeHtml(folder.nama) +
        '</title></head><body style="font-family:sans-serif;margin:2rem"><h1>' + escapeHtml(folder.nama) + '</h1><ul>' + isi.join('') + '</ul></body></html>');
    }
    return kirimHtml(res, 404, halamanPesan('Tidak ditemukan', 'Berkas atau folder ' + id + ' tidak ada di Drive pratinjau.'));
  }

  /** Menaruh <fixture>.pdf di folder BA_MASUK (isi = teks fixture) agar scanBaFolder punya bahan. */
  function taruhBa(res, nama) {
    if (!/^[A-Za-z0-9_-]+$/.test(nama) || !fs.existsSync(path.join(fixturesDir, nama + '.txt'))) {
      return kirimJson(res, 400, { ok: false, galat: 'Fixture tidak ada: ' + nama });
    }
    const k = ling.keadaan;
    const folderId = k.properti.FOLDER_BA_MASUK;
    if (!folderId || !k.folder[folderId]) return kirimJson(res, 409, { ok: false, galat: 'Folder BA_MASUK belum disiapkan (jalankan /__reset).' });
    const konteks = ling.buatKonteks();
    const blob = konteks.Utilities.newBlob(fs.readFileSync(path.join(fixturesDir, nama + '.txt'), 'utf8'), 'application/pdf', nama + '.pdf');
    const f = konteks.DriveApp.getFolderById(folderId).createFile(blob);
    return kirimJson(res, 200, { ok: true, id: f.getId(), nama: f.getName() });
  }

  function email(res) {
    const daftar = ling.keadaan.email.map((m) => '<li><p><b>' + escapeHtml(m.subject) + '</b></p><p>Kepada: ' + escapeHtml(m.to) +
      (m.name ? ' | Pengirim: ' + escapeHtml(m.name) : '') + ' | ' + escapeHtml(m.waktu) + '</p><pre style="white-space:pre-wrap">' +
      escapeHtml(m.body) + '</pre></li>').join('');
    kirimHtml(res, 200, '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Kotak keluar pratinjau</title></head>' +
      '<body style="font-family:sans-serif;margin:2rem"><h1>Kotak keluar pratinjau (' + ling.keadaan.email.length + ' email)</h1>' +
      (daftar ? '<ol>' + daftar + '</ol>' : '<p>Belum ada email terkirim.</p>') + '</body></html>');
  }

  function tangani(req, res, badan) {
    const u = new URL(req.url, 'http://localhost');
    const p = u.pathname;
    if (req.method === 'POST' && p === '/__rpc') return rpc(req, res, badan);
    if (req.method !== 'GET') return kirimJson(res, 405, { ok: false, galat: 'Metode tidak didukung.' });
    if (p === '/' || p === '/exec') {
      const parameter = {};
      const parameters = {};
      u.searchParams.forEach((v, k) => {
        if (!(k in parameter)) { parameter[k] = v; parameters[k] = []; }
        parameters[k].push(v);
      });
      try {
        return eksekusi('', (k) => {
          if (typeof k.doGet !== 'function') {
            return kirimHtml(res, 200, halamanPesan('SIPAKAT pratinjau', 'doGet belum ada di src/ (PublicApi.gs belum ditulis). Panel admin: /admin'));
          }
          return kirimKeluaran(res, k.doGet({ parameter, parameters, queryString: u.search.replace(/^\?/, ''), contextPath: '', contentLength: -1 }));
        });
      } catch (e) {
        console.error('[pratinjau] doGet: ' + (e.stack || e.message));
        return kirimHtml(res, 500, halamanPesan('Galat doGet', e.message));
      }
    }
    if (p === '/admin') {
      try {
        return eksekusi(adminEmail, (k) => kirimKeluaran(res, k.HtmlService.createTemplateFromFile('admin/App').evaluate()));
      } catch (e) {
        console.error('[pratinjau] admin/App: ' + (e.stack || e.message));
        return kirimHtml(res, 500, halamanPesan('Galat panel admin', e.message));
      }
    }
    if (p === '/__reset') {
      const seed = u.searchParams.get('seed') === 'kosong' ? 'kosong' : 'contoh';
      const hasil = bangunUlang(seed);
      return kirimJson(res, hasil.ok ? 200 : 500, hasil);
    }
    if (p === '/__taruh-ba') return taruhBa(res, u.searchParams.get('fixture') || '');
    if (p === '/__keadaan') return kirimJson(res, 200, dumpKeadaan());
    if (p === '/__email') return email(res);
    if (p.startsWith('/__berkas/')) return berkas(res, decodeURIComponent(p.slice('/__berkas/'.length)));
    return kirimHtml(res, 404, halamanPesan('Tidak ditemukan', p));
  }

  const server = http.createServer((req, res) => {
    const potongan = [];
    let ukuran = 0;
    req.on('data', (c) => {
      ukuran += c.length;
      if (ukuran > 20 * 1024 * 1024) { kirimJson(res, 413, { ok: false, galat: 'Permintaan terlalu besar.' }); req.destroy(); return; }
      potongan.push(c);
    });
    req.on('end', () => {
      try {
        tangani(req, res, Buffer.concat(potongan).toString('utf8'));
      } catch (e) {
        console.error('[pratinjau] ' + (e.stack || e.message));
        if (!res.headersSent) kirimHtml(res, 500, halamanPesan('Galat server pratinjau', e.message));
      }
    });
  });

  return new Promise((selesai, gagal) => {
    server.once('error', gagal);
    server.listen(port, '127.0.0.1', () => {
      urlDasar = 'http://127.0.0.1:' + server.address().port;
      const hasil = bangunUlang(seedAwal);
      console.log('[pratinjau] berkas .gs dimuat: ' + (dimuat.join(', ') || '(tidak ada)'));
      if (!hasil.ok) console.error('[pratinjau] penyiapan awal belum berhasil; lihat galat di atas. Server tetap jalan.');
      selesai({
        url: urlDasar,
        lingkungan: () => ling,
        dimuat: () => dimuat.slice(),
        tutup: () => new Promise((s) => { server.closeAllConnections(); server.close(() => s()); })
      });
    });
  });
}

module.exports = { mulai, SKRIP_KLIEN, sisipkan, htmlDokumen };

if (require.main === module) {
  mulai().then(({ url }) => {
    console.log('[pratinjau] SIPAKAT pratinjau: portal publik ' + url + '/  | panel admin ' + url + '/admin');
    console.log('[pratinjau] alat: ' + url + '/__reset?seed=contoh|kosong  ' + url + '/__keadaan  ' + url + '/__email');
  }, (e) => {
    console.error('[pratinjau] gagal menyalakan server: ' + e.message);
    process.exit(1);
  });
}
