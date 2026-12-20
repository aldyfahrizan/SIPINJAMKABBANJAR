'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { muatGs, SRC } = require('./helpers/muatGs.js');

const g = muatGs(['Config.gs', 'DasarHukum.gs']);
const S = g.SIPAKAT;
const DH = g.DASAR_HUKUM;
const nilaiSkema = Object.keys(S.SKEMA).map((k) => S.SKEMA[k]);
const semuaEntri = () => Object.keys(DH).flatMap((k) => DH[k].dasar);

test('kunci DASAR_HUKUM = nilai SKEMA + umum', () => {
  assert.deepEqual(Object.keys(DH).sort(), nilaiSkema.concat(['umum']).sort());
});

test('setiap skema punya judul, ringkas, dasar tidak kosong', () => {
  for (const k of Object.keys(DH)) {
    assert.equal(typeof DH[k].judul, 'string');
    assert.ok(DH[k].judul.length > 0);
    assert.ok(DH[k].ringkas.length > 0);
    assert.ok(Array.isArray(DH[k].dasar) && DH[k].dasar.length > 0);
  }
});

test('setiap entri punya empat field dan status valid', () => {
  for (const e of semuaEntri()) {
    assert.deepEqual(Object.keys(e).sort(), ['isi', 'pasal', 'peraturan', 'status']);
    for (const f of ['peraturan', 'pasal', 'isi']) assert.ok(typeof e[f] === 'string' && e[f].length > 0, f);
    assert.ok(['T', 'S', 'V'].includes(e.status), e.status);
  }
});

test('setiap JENIS_DOK punya daftar Dasar tidak kosong; kunci tak dikenal -> []', () => {
  for (const k of Object.keys(S.JENIS_DOK)) {
    const d = g.dasarHukumUntukDokumen(k);
    assert.ok(Array.isArray(d) && d.length > 0, k);
    for (const s of d) assert.ok(typeof s === 'string' && s.length > 10);
  }
  assert.equal(g.dasarHukumUntukDokumen('TIDAK_ADA').length, 0);
  assert.equal(g.dasarHukumUntukDokumen(undefined).length, 0);
  assert.equal(g.dasarHukumUntukDokumen('toString').length, 0);
});

test('tidak ada em dash di sumber', () => {
  const kode = fs.readFileSync(path.join(SRC, 'DasarHukum.gs'), 'utf8');
  assert.ok(!kode.includes('\u2014'));
});

test('Permendagri 19/2016 dan 7/2024 tidak berstatus T selama 01-bmd-pusat.md menandainya V', () => {
  const pengetahuan = fs.readFileSync(path.join(__dirname, '..', 'knowledge', 'jdih', '01-bmd-pusat.md'), 'utf8');
  const v7 = /\| Permendagri 7\/2024 \|[^\n]*\| V \|/.test(pengetahuan);
  const v19 = /\| Permendagri 19\/2016 \|[^\n]*\| V \|/.test(pengetahuan);
  for (const e of semuaEntri()) {
    if (v7 && /Permendagri 7\/2024/.test(e.peraturan)) assert.notEqual(e.status, 'T', e.pasal);
    if (v19 && /Permendagri 19\/2016/.test(e.peraturan)) assert.notEqual(e.status, 'T', e.pasal);
  }
  assert.ok(v7 && v19, 'fakta saat ini: keduanya belum terbaca (V)');
});

test('skemaInfo dari Skema.gs memakai DASAR_HUKUM', { skip: !fs.existsSync(path.join(SRC, 'Skema.gs')) }, () => {
  const h = muatGs(['Config.gs', 'DasarHukum.gs', 'Skema.gs']);
  for (const s of nilaiSkema) {
    const info = h.skemaInfo(s);
    assert.equal(info.judul, h.DASAR_HUKUM[s].judul);
    assert.equal(info.dasar.length, h.DASAR_HUKUM[s].dasar.length);
  }
  assert.equal(h.skemaInfo('umum').dasar.length, 0);
});
