'use strict';
// Tes emulator pratinjau (tools/pratinjau). Memakai sumber .gs/.html kecil di direktori sementara,
// jadi tidak bergantung pada kelengkapan src/ milik agen lain (kecuali Config.gs untuk requireAdmin_).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const { buatLingkungan } = require('../tools/pratinjau/gas-palsu.js');
const { mulai, SKRIP_KLIEN } = require('../tools/pratinjau/server.js');

const ADMIN = 'admin@uji.local';
const SRC_ASLI = path.join(__dirname, '..', 'src');

function tulis(dir, nama, isi) {
  const p = path.join(dir, nama);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, isi);
}

function buatSumberUji() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pratinjau-uji-'));
  const src = path.join(dir, 'src');
  const fix = path.join(dir, 'fixtures');
  fs.mkdirSync(src);
  fs.mkdirSync(fix);
  fs.copyFileSync(path.join(SRC_ASLI, 'Config.gs'), path.join(src, 'Config.gs'));
  tulis(src, 'Uji.gs', `
var DATA_UJI = 1;
function include_(nama) { return HtmlService.createHtmlOutputFromFile(nama).getContent(); }
function doGet(e) {
  if (e.parameter.format === 'json') {
    return ContentService.createTextOutput(JSON.stringify({ ok: true, q: e.queryString }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var t = HtmlService.createTemplateFromFile('Index');
  t.nama = '<b>&"x\\'';
  return t.evaluate().setTitle('Judul Uji').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function gema(x) { return { x: x, tanggal: new Date(0), daftar: Array.isArray(x.daftar) }; }
function siapa() { return [Session.getActiveUser().getEmail(), Session.getEffectiveUser().getEmail()]; }
function rahasia() { requireAdmin_(); return 'rahasia'; }
function internal_() { return 'tidak boleh'; }
function lempar() { throw new Error('galat sengaja'); }
function siram() { SpreadsheetApp.getActiveSheet(); }
function lembar_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName('UJI') || ss.insertSheet('UJI');
}
function setupSipakat() {
  requireAdmin_();
  var sh = lembar_();
  if (sh.getLastRow() === 0) sh.appendRow(['id', 'nilai']);
  return { ok: true };
}
function seedContoh() { requireAdmin_(); lembar_().appendRow(['1', 'contoh']); return { ok: true }; }
function tambahBaris(nilai) { requireAdmin_(); lembar_().appendRow([String(lembar_().getLastRow()), nilai]); return lembar_().getLastRow(); }
`);
  tulis(src, 'Rusak.gs', 'function setengah( {');
  tulis(src, 'Index.html', `<!DOCTYPE html>
<html><head><title>lama</title></head><body>
<p id="nama"><?= nama ?></p>
<?!= include_('bagian/Sisip') ?>
<ul><? for (var i = 0; i < 3; i++) { ?><li><?= i ?></li><? } ?></ul>
<p id="mentah"><?!= '<em>mentah</em>' ?></p>
</body></html>`);
  tulis(src, 'bagian/Sisip.html', '<p id="sisip">disisipkan <?= tidak_dievaluasi ?></p>');
  tulis(src, 'admin/App.html', '<html><head></head><body><p id="adm"><?= Session.getActiveUser().getEmail() ?></p></body></html>');
  tulis(fix, 'ba-uji.txt', 'BERITA ACARA UJI\nbaris kedua');
  return { dir, src, fix };
}

let srv;
let sumber;

test.before(async () => {
  sumber = buatSumberUji();
  srv = await mulai({ port: 0, seed: 'kosong', srcDir: sumber.src, fixturesDir: sumber.fix, adminEmail: ADMIN });
});

test.after(async () => {
  if (srv) await srv.tutup();
  fs.rmSync(sumber.dir, { recursive: true, force: true });
});

async function rpc(fn, args, referer) {
  const headers = { 'Content-Type': 'application/json' };
  if (referer) headers.Referer = srv.url + referer;
  const r = await fetch(srv.url + '/__rpc', { method: 'POST', headers, body: JSON.stringify({ fn, args: args || [] }) });
  return r.json();
}

test('templat: scriptlet, include_, escaping, judul, meta, skrip google.script.run disisipkan', async () => {
  const r = await fetch(srv.url + '/');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  const html = await r.text();
  assert.match(html, /<p id="nama">&lt;b&gt;&amp;&quot;x&#39;<\/p>/);
  assert.match(html, /<p id="sisip">disisipkan <\?= tidak_dievaluasi \?><\/p>/, 'createHtmlOutputFromFile tidak mengevaluasi scriptlet');
  assert.match(html, /<li>0<\/li><li>1<\/li><li>2<\/li>/);
  assert.match(html, /<p id="mentah"><em>mentah<\/em><\/p>/);
  assert.match(html, /<title>Judul Uji<\/title>/);
  assert.doesNotMatch(html, /<title>lama<\/title>/);
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.ok(html.indexOf('google.script') < html.indexOf('id="nama"'), 'skrip klien sebelum isi halaman');
});

test('doGet TextOutput JSON dan parameter', async () => {
  const r = await fetch(srv.url + '/?format=json&a=1');
  assert.match(r.headers.get('content-type'), /application\/json/);
  assert.deepEqual(await r.json(), { ok: true, q: 'format=json&a=1' });
});

test('/admin dirender sebagai admin', async () => {
  const html = await (await fetch(srv.url + '/admin')).text();
  assert.match(html, new RegExp('<p id="adm">' + ADMIN.replace('.', '\\.') + '</p>'));
  assert.match(html, /google\.script/);
});

test('rpc: pulang-pergi JSON, Date menjadi teks, galat diserialkan', async () => {
  const j = await rpc('gema', [{ a: 1, daftar: [1, 'dua', null] }]);
  assert.equal(j.ok, true);
  assert.deepEqual(j.hasil.x, { a: 1, daftar: [1, 'dua', null] });
  assert.equal(j.hasil.tanggal, '1970-01-01T00:00:00.000Z');
  assert.equal(j.hasil.daftar, true);
  const g = await rpc('lempar', []);
  assert.deepEqual(g, { ok: false, galat: 'galat sengaja' });
});

test('rpc: peran ditentukan server dari Referer', async () => {
  const anon = await rpc('siapa', []);
  assert.deepEqual(anon.hasil, ['', ADMIN]);
  const adm = await rpc('siapa', [], '/admin');
  assert.deepEqual(adm.hasil, [ADMIN, ADMIN]);
  const ditolak = await rpc('rahasia', [], '/');
  assert.equal(ditolak.ok, false);
  assert.match(ditolak.galat, /Akses ditolak/);
  const boleh = await rpc('rahasia', [], '/admin?x=1');
  assert.deepEqual(boleh, { ok: true, hasil: 'rahasia' });
});

test('rpc: fungsi berakhiran _, bukan fungsi, atau tidak ada tidak bisa dipanggil', async () => {
  for (const fn of ['internal_', 'DATA_UJI', 'tidakAda', 'SpreadsheetApp', 'eval']) {
    const j = await rpc(fn, [], '/admin');
    assert.equal(j.ok, false, fn);
    assert.match(j.galat, /Script function not found/, fn);
  }
});

test('API di luar kontrak melempar galat yang menyebut namanya', async () => {
  const k = buatLingkungan({ adminEmail: ADMIN }).buatKonteks();
  assert.throws(() => k.SpreadsheetApp.getActiveSheet(), /SpreadsheetApp\.getActiveSheet tidak diemulasikan/);
  assert.doesNotThrow(() => k.SpreadsheetApp.flush(), 'flush dipakai Repo.gs; ditiru no-op dengan peringatan');
  assert.throws(() => k.Utilities.parseCsv('a'), /Utilities\.parseCsv tidak diemulasikan/);
  const sh = k.SpreadsheetApp.getActiveSpreadsheet().insertSheet('X');
  assert.throws(() => sh.getRange(1, 1).clearContent(), /Range\.clearContent tidak diemulasikan/);
  const j = await rpc('siram', [], '/admin');
  assert.match(j.galat, /SpreadsheetApp\.getActiveSheet tidak diemulasikan/);
});

test('sheet: appendRow, kutip awal, konversi nilai, deleteRow menggeser, dimensi', () => {
  const k = buatLingkungan({ adminEmail: ADMIN }).buatKonteks();
  const ss = k.SpreadsheetApp.getActiveSpreadsheet();
  assert.equal(k.SpreadsheetApp.openById(ss.getId()).getId(), ss.getId());
  const sh = ss.insertSheet('A');
  assert.throws(() => ss.insertSheet('A'), /sudah ada/);
  assert.equal(ss.getSheetByName('B'), null);
  assert.equal(sh.getLastRow(), 0);
  assert.deepEqual(sh.getDataRange().getValues(), [['']]);
  sh.appendRow(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7']);
  sh.appendRow(['teks', "'=1+1", "'0812", '0812', 'true', '5.5', '2026-12-19']);
  sh.appendRow(['ketiga']);
  assert.equal(sh.getLastRow(), 3);
  assert.equal(sh.getLastColumn(), 7);
  const b = sh.getRange(2, 1, 1, 7).getValues()[0];
  assert.deepEqual(b.slice(0, 6), ['teks', '=1+1', '0812', 812, true, 5.5]);
  assert.equal(Object.prototype.toString.call(b[6]), '[object Date]');
  assert.equal(k.Utilities.formatDate(b[6], 'Asia/Makassar', 'yyyy-MM-dd'), '2026-12-19');
  assert.deepEqual(sh.getRange(3, 1, 1, 3).getValues(), [['ketiga', '', '']]);
  sh.getRange(3, 2).setNumberFormat('@');
  sh.getRange(3, 2).setValue('007');
  assert.equal(sh.getRange(3, 2).getValue(), '007');
  sh.deleteRow(2);
  assert.equal(sh.getLastRow(), 2);
  assert.equal(sh.getRange(2, 1).getValue(), 'ketiga');
  assert.throws(() => sh.getRange(1, 1, 1, 2).setValues([[1, 2, 3]]), /kolom/);
  assert.throws(() => sh.getRange(0, 1), /tidak sah/);
  sh.getRange(5, 2, 1, 2).setValues([['x', 'y']]);
  assert.equal(sh.getLastRow(), 5);
  sh.appendRow(['akhir']);
  assert.equal(sh.getRange(6, 1).getValue(), 'akhir');
  const ui = k.SpreadsheetApp.getUi();
  ui.createMenu('M').addItem('a', 'b').addSeparator().addToUi();
  ui.alert('halo');
});

test('properti, cache dengan TTL waktu nyata, kunci bersarang', async () => {
  const ling = buatLingkungan({ adminEmail: ADMIN });
  const k = ling.buatKonteks();
  const p = k.PropertiesService.getScriptProperties();
  assert.equal(p.getProperty('X'), null);
  p.setProperty('X', 5);
  assert.equal(ling.buatKonteks().PropertiesService.getScriptProperties().getProperty('X'), '5');
  assert.deepEqual(p.getProperties(), { X: '5' });
  p.deleteProperty('X');
  assert.equal(p.getProperty('X'), null);

  const c = k.CacheService.getScriptCache();
  c.put('a', 'satu', 1);
  c.put('b', 'dua');
  assert.equal(c.get('a'), 'satu');
  c.remove('b');
  assert.equal(c.get('b'), null);
  await new Promise((s) => setTimeout(s, 1100));
  assert.equal(c.get('a'), null);

  const l = k.LockService.getScriptLock();
  assert.equal(l.hasLock(), false);
  l.waitLock(1000);
  assert.equal(l.tryLock(10), true);
  l.releaseLock();
  assert.equal(k.LockService.getScriptLock().hasLock(), true);
  l.releaseLock();
  assert.equal(l.hasLock(), false);
});

test('Utilities: digest bertanda, HMAC, base64, formatDate WITA, blob', () => {
  const k = buatLingkungan({ adminEmail: ADMIN }).buatKonteks();
  const U = k.Utilities;
  const keHex = (b) => b.map((x) => ((x + 256) % 256).toString(16).padStart(2, '0')).join('');
  const dig = U.computeDigest(U.DigestAlgorithm.SHA_256, 'SIPAKAT 123');
  assert.equal(keHex(dig), crypto.createHash('sha256').update('SIPAKAT 123').digest('hex'));
  assert.ok(dig.some((x) => x < 0) && dig.every((x) => x >= -128 && x <= 127));
  const h = U.computeHmacSha256Signature('pesan', 'kunci');
  assert.equal(keHex(h), crypto.createHmac('sha256', 'kunci').update('pesan').digest('hex'));
  assert.equal(U.base64Encode('ÿ?>'), Buffer.from('ÿ?>').toString('base64'));
  assert.equal(U.base64EncodeWebSafe([-1, -2, -3]), '__79');
  assert.deepEqual(U.base64Decode('//79'), [-1, -2, -3]);
  const d = new Date('2026-12-19T16:30:05Z');
  assert.equal(U.formatDate(d, 'Asia/Makassar', 'yyyy-MM-dd'), '2026-12-20');
  assert.equal(U.formatDate(d, 'Asia/Makassar', "yyyy-MM-dd'T'HH:mm:ss"), '2026-12-20T00:30:05');
  assert.match(U.getUuid(), /^[0-9a-f-]{36}$/);
  const blob = U.newBlob([104, 105], 'text/plain', 'a.txt');
  assert.equal(blob.getDataAsString(), 'hi');
  assert.equal(blob.getName(), 'a.txt');
  assert.equal(blob.getContentType(), 'text/plain');
  assert.deepEqual(U.newBlob('hi').getBytes(), [104, 105]);
  U.sleep(10);
});

test('Drive, OCR dari fixture, DocumentApp, MailApp, ScriptApp, dan rute berkas/email', async () => {
  const ling = buatLingkungan({ adminEmail: ADMIN, fixturesDir: sumber.fix, urlDasar: 'http://x' });
  const g = ling.buatKonteks();
  const akar = g.DriveApp.getRootFolder();
  const f = akar.createFolder('SIPAKAT');
  assert.equal(g.DriveApp.getFoldersByName('SIPAKAT').next().getId(), f.getId());
  assert.equal(f.getFoldersByName('tidak').hasNext(), false);
  const berkas = f.createFile(g.Utilities.newBlob('isi pdf', 'application/pdf', 'ba-uji.pdf'));
  berkas.setSharing(g.DriveApp.Access.PRIVATE, g.DriveApp.Permission.NONE);
  assert.equal(f.getFilesByType('application/pdf').next().getName(), 'ba-uji.pdf');
  const salin = g.Drive.Files.copy({ name: 'ocr', mimeType: 'application/vnd.google-apps.document' }, berkas.getId(), { ocrLanguage: 'id' });
  assert.equal(g.DocumentApp.openById(salin.id).getBody().getText(), 'BERITA ACARA UJI\nbaris kedua');
  const lain = f.createFile(g.Utilities.newBlob('teks sendiri', 'image/png', 'acak.png'));
  const salin2 = g.Drive.Files.copy({ mimeType: 'application/vnd.google-apps.document' }, lain.getId());
  assert.equal(g.DocumentApp.openById(salin2.id).getBody().getText(), 'teks sendiri');
  const sub = f.createFolder('Proses');
  berkas.moveTo(sub);
  assert.equal(sub.getFiles().next().getId(), berkas.getId());
  berkas.setTrashed(true);
  assert.equal(sub.getFiles().hasNext(), false);
  assert.throws(() => g.DriveApp.getFileById('tidak-ada'), /tidak ditemukan/);

  const doc = g.DocumentApp.create('Perjanjian Uji');
  const body = doc.getBody();
  body.setMarginTop(72);
  body.appendParagraph('JUDUL').setAlignment(g.DocumentApp.HorizontalAlignment.CENTER).setBold(true);
  body.appendListItem('butir satu');
  body.appendTable([['A', 'B'], ['1', '2']]);
  doc.saveAndClose();
  assert.equal(g.DocumentApp.openById(doc.getId()).getBody().getText(), 'JUDUL\nbutir satu\nA\tB\n1\t2');
  assert.equal(doc.getUrl(), 'http://x/__berkas/' + doc.getId());

  g.MailApp.sendEmail({ to: 'a@b.c', subject: 'S <1>', body: 'isi', name: 'SIPAKAT' });
  assert.equal(g.MailApp.getRemainingDailyQuota(), 100);
  assert.equal(ling.keadaan.email.length, 1);

  const t = g.ScriptApp.newTrigger('pengingatHarian').timeBased().everyDays(1).atHour(7).create();
  assert.equal(g.ScriptApp.getProjectTriggers()[0].getHandlerFunction(), 'pengingatHarian');
  assert.equal(t.getEventType(), g.ScriptApp.EventType.CLOCK);
  g.ScriptApp.deleteTrigger(t);
  assert.equal(g.ScriptApp.getProjectTriggers().length, 0);
  assert.equal(g.ScriptApp.getService().getUrl(), 'http://x/');

  // Rute server memakai keadaannya sendiri; buat dokumen lewat RPC tidak ada, jadi cek rute kosong + email.
  const r404 = await fetch(srv.url + '/__berkas/tidak-ada');
  assert.equal(r404.status, 404);
  const email = await fetch(srv.url + '/__email');
  assert.equal(email.status, 200);
  assert.match(await email.text(), /<h1>/);
});

test('/__berkas menampilkan dokumen sebagai HTML dengan tabel', async () => {
  const ling = srv.lingkungan();
  const g = ling.buatKonteks();
  const doc = g.DocumentApp.create('Dok <Uji>');
  doc.getBody().appendParagraph('Paragraf & satu');
  doc.getBody().appendTable([['Kolom', 'Isi'], ['a', 'b\nc']]);
  const r = await fetch(srv.url + '/__berkas/' + doc.getId());
  const html = await r.text();
  assert.match(html, /<title>Dok &lt;Uji&gt;<\/title>/);
  assert.match(html, /Paragraf &amp; satu/);
  assert.match(html, /<table>[\s\S]*<td>Kolom<\/td>[\s\S]*<td>b<br>c<\/td>/);
});

test('/__reset membangun ulang keadaan; /__keadaan membuang isi sheet', async () => {
  const awal = await (await fetch(srv.url + '/__keadaan')).json();
  assert.deepEqual(awal.sheets.UJI, [['id', 'nilai']]);
  const j = await rpc('tambahBaris', ['baru'], '/admin');
  assert.equal(j.hasil, 2);
  const setelah = await (await fetch(srv.url + '/__keadaan')).json();
  assert.deepEqual(setelah.sheets.UJI, [['id', 'nilai'], [1, 'baru']]);
  const r = await (await fetch(srv.url + '/__reset?seed=contoh')).json();
  assert.equal(r.ok, true);
  const ulang = await (await fetch(srv.url + '/__keadaan')).json();
  assert.deepEqual(ulang.sheets.UJI, [['id', 'nilai'], [1, 'contoh']]);
  await fetch(srv.url + '/__reset?seed=kosong');
  const kosong = await (await fetch(srv.url + '/__keadaan')).json();
  assert.deepEqual(kosong.sheets.UJI, [['id', 'nilai']]);
});

test('skrip klien: rantai withSuccessHandler/withFailureHandler/withUserObject, asinkron', async () => {
  const kiriman = [];
  const jendela = {
    location: { search: '?a=1&a=2&b=3', hash: '#/lacak' },
    fetch: (url, o) => {
      const isi = JSON.parse(o.body);
      kiriman.push([url, isi]);
      const balas = isi.fn === 'gagal' ? { ok: false, galat: 'tidak boleh' } : { ok: true, hasil: isi.args[0] * 2 };
      return Promise.resolve({ json: () => Promise.resolve(balas) });
    },
    console,
    setTimeout
  };
  jendela.window = jendela;
  const ctx = vm.createContext(jendela);
  vm.runInContext(SKRIP_KLIEN, ctx);
  const run = ctx.google.script.run;
  const hasil = await new Promise((selesai) => {
    let segera = true;
    run.withUserObject({ u: 1 }).withSuccessHandler((h, uo) => selesai([h, uo, segera])).kali(21);
    segera = false;
  });
  assert.deepEqual(hasil, [42, { u: 1 }, false]);
  const err = await new Promise((selesai) => run.withFailureHandler((e) => selesai(e)).gagal());
  assert.equal(err.message, 'tidak boleh');
  assert.ok(err instanceof vm.runInContext('Error', ctx));
  assert.deepEqual(kiriman[0], ['/__rpc', { fn: 'kali', args: [21] }]);
  const lok = await new Promise((s) => ctx.google.script.url.getLocation(s));
  assert.equal(lok.hash, '/lacak');
  assert.equal(lok.parameter.a, '1');
  assert.deepEqual(Array.from(lok.parameters.a), ['1', '2']);
  ctx.google.script.host.close();
});

test('berkas .gs rusak tidak menggagalkan server; berkas lain tetap dimuat', async () => {
  const j = await rpc('siapa', []);
  assert.equal(j.ok, true);
  assert.ok(srv.dimuat().includes('Config.gs'));
  assert.equal(srv.dimuat()[0], 'Config.gs');
  assert.ok(!srv.dimuat().includes('Rusak.gs'));
});

test('/__taruh-ba menaruh fixture sebagai PDF di folder BA_MASUK; OCR membaca isi fixture', async () => {
  const g = srv.lingkungan();
  const ak = g.buatKonteks();
  const folder = ak.DriveApp.getRootFolder().createFolder('01_BA_Masuk');
  ak.PropertiesService.getScriptProperties().setProperty('FOLDER_BA_MASUK', folder.getId());
  const r = await (await fetch(srv.url + '/__taruh-ba?fixture=ba-uji')).json();
  assert.equal(r.ok, true);
  const f = folder.getFiles().next();
  assert.equal(f.getName(), 'ba-uji.pdf');
  assert.equal(f.getMimeType(), 'application/pdf');
  const salin = ak.Drive.Files.copy({ mimeType: 'application/vnd.google-apps.document' }, f.getId());
  assert.match(ak.DocumentApp.openById(salin.id).getBody().getText(), /^BERITA ACARA UJI/);
  const salah = await fetch(srv.url + '/__taruh-ba?fixture=../rahasia');
  assert.equal(salah.status, 400);
});
