'use strict';
// Mesin templat HtmlService: <? kode ?>, <?= dicetak dengan escape HTML ?>, <?!= dicetak mentah ?>.
// Templat dikompilasi menjadi fungsi di konteks vm yang sama dengan kode .gs, jadi include_ dan
// fungsi global lain bisa dipanggil dari scriptlet. Properti templat menjadi variabel (lewat `with`).
const vm = require('node:vm');

function escapeHtml(v) {
  return teks(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function teks(v) {
  return v === undefined || v === null ? '' : String(v);
}

/** Mengubah sumber templat menjadi badan fungsi JavaScript. */
function kompilasi(sumber) {
  const pola = /<\?(!=|=)?([\s\S]*?)\?>/g;
  let kode = 'var __o = "";\n';
  let akhir = 0;
  let m;
  while ((m = pola.exec(sumber))) {
    if (m.index > akhir) kode += '__o += ' + JSON.stringify(sumber.slice(akhir, m.index)) + ';\n';
    const isi = m[2].trim().replace(/;+$/, '');
    if (m[1] === '=') kode += '__o += __esc((' + isi + '));\n';
    else if (m[1] === '!=') kode += '__o += __teks((' + isi + '));\n';
    else kode += m[2] + '\n';
    akhir = pola.lastIndex;
  }
  if (akhir < sumber.length) kode += '__o += ' + JSON.stringify(sumber.slice(akhir)) + ';\n';
  return kode + 'return __o;';
}

/**
 * @param {string} sumber isi berkas HTML
 * @param {string} nama nama berkas (untuk pesan galat)
 * @param {object} konteks konteks vm tempat kode .gs berjalan
 * @returns {function(object): string} fungsi yang menerima data templat dan mengembalikan HTML
 */
function buatTemplat(sumber, nama, konteks) {
  const badan = '(function (__data, __esc, __teks) { with (__data) {\n' + kompilasi(sumber) + '\n} })';
  const fn = vm.runInContext(badan, konteks, { filename: nama + '.html' });
  return (data) => fn(data || {}, escapeHtml, teks);
}

module.exports = { buatTemplat, kompilasi, escapeHtml };
