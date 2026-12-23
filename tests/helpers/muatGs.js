'use strict';
// Memuat file .gs (scope global bersama, seperti Apps Script) ke satu konteks vm.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', '..', 'src');

/**
 * @param {string[]} berkas nama file di src/, mis. ['Config.gs', 'Stok.gs']
 * @param {object} [tiruan] global tambahan (tiruan API Google) untuk konteks
 * @returns {object} konteks; fungsi dan `var` top-level menjadi propertinya
 */
function muatGs(berkas, tiruan) {
  const konteks = vm.createContext(Object.assign({ console }, tiruan || {}));
  for (const nama of berkas) {
    const kode = fs.readFileSync(path.join(SRC, nama), 'utf8');
    vm.runInContext(kode, konteks, { filename: nama });
  }
  return konteks;
}

/** Tiruan minimal untuk helper Config.gs yang memakai Utilities.formatDate (zona WITA = UTC+8). */
function tiruanUtilities(sekarang) {
  return {
    Utilities: {
      formatDate(d, _tz, pola) {
        const w = new Date(d.getTime() + 8 * 3600 * 1000).toISOString();
        return pola.indexOf('HH') === -1 ? w.slice(0, 10) : w.slice(0, 19);
      }
    },
    Date: sekarang ? class extends Date { constructor(...a) { super(...(a.length ? a : [sekarang])); } } : Date
  };
}

module.exports = { muatGs, tiruanUtilities, SRC };
