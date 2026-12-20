'use strict';
// Mencetak contoh enam dokumen otomatis ke docs/hukum/templat/<JENIS_DOK>.md untuk ditelaah.
// Sumber isi: src/DokumenTemplate.gs. Jalankan ulang setiap templat berubah: node tools/cetak-templat.js
const fs = require('node:fs');
const path = require('node:path');
const { muatGs } = require('../tests/helpers/muatGs');

const G = muatGs(['Config.gs', 'DokumenTemplate.gs']);
const KELUARAN = path.join(__dirname, '..', 'docs', 'hukum', 'templat');

// Skema yang dipakai untuk contoh tiap jenis dokumen.
const SKEMA_CONTOH = {
  PERJANJIAN_PINJAM_PAKAI: G.SIPAKAT.SKEMA.PINJAM_PAKAI,
  KESEPAKATAN_PENGGUNAAN_SEMENTARA: G.SIPAKAT.SKEMA.PENGGUNAAN_SEMENTARA,
  BAST: G.SIPAKAT.SKEMA.PINJAM_PAKAI,
  BA_PENEMPATAN: G.SIPAKAT.SKEMA.PENEMPATAN,
  SURAT_PERNYATAAN: G.SIPAKAT.SKEMA.PENEMPATAN,
  BA_PENGEMBALIAN: G.SIPAKAT.SKEMA.PINJAM_PAKAI
};

/** Data contoh yang jelas palsu. Nama dan NIP pejabat dikosongkan agar terlihat cetakan titik-titiknya. */
function dataContoh(jenisDok) {
  const skema = SKEMA_CONTOH[jenisDok];
  const pokok = G.dokDaftarUntukSkema(skema)[0];
  return {
    pinjam: {
      skema,
      instansi_peminjam: 'CONTOH INSTANSI PEMINJAM',
      nama_pj: 'CONTOH NAMA PENANGGUNG JAWAB',
      jabatan_pj: 'CONTOH JABATAN',
      nip_pj: '',
      keperluan: 'CONTOH keperluan',
      jenis_kejadian: 'Karhutla',
      lokasi_penggunaan: 'CONTOH LOKASI',
      kecamatan: 'CONTOH KECAMATAN',
      tanggal_mulai: '2099-01-05',
      tanggal_selesai: '2099-01-14',
      nomor_surat_permohonan: 'CONTOH/NOMOR/SURAT',
      tanggal_surat_permohonan: '2099-01-02'
    },
    items: [
      { nama_barang: 'CONTOH BARANG A', merk: 'CONTOH MERK', tipe: 'CONTOH TIPE', satuan: 'unit', kondisi: 'Baik',
        jumlah_diminta: 2, jumlah_disetujui: 2, jumlah_serah: 2, kondisi_serah: 'Baik',
        jumlah_kembali: 1, kondisi_kembali: 'Rusak Ringan', jumlah_rusak: 1, jumlah_hilang: 0 },
      { nama_barang: 'CONTOH BARANG B', merk: '', tipe: '', satuan: 'rol', kondisi: 'Baik',
        jumlah_diminta: 10, jumlah_disetujui: 10, jumlah_serah: 10, kondisi_serah: 'Baik',
        jumlah_kembali: 8, kondisi_kembali: 'Baik', jumlah_rusak: 0, jumlah_hilang: 1 }
    ],
    pengaturan: {},
    nomor: G.dokNomorBerikut(G.SIPAKAT.FORMAT_NOMOR[jenisDok], [], 2099, 1),
    tanggal: '2099-01-05',
    rujukan: pokok === jenisDok ? null : { jenis_dok: pokok, nomor: G.dokNomorBerikut(G.SIPAKAT.FORMAT_NOMOR[pokok], [], 2099, 1), tanggal: '2099-01-05' }
  };
}

const sel = (teks) => String(teks).replace(/\s+/g, ' ').replace(/\|/g, '\\|');
const barisTabel = (kolom) => '| ' + kolom.map(sel).join(' | ') + ' |';

function keMarkdown(jenisDok, dok) {
  const bagian = [
    '<!-- BERKAS HASIL GENERATE dari src/DokumenTemplate.gs oleh tools/cetak-templat.js. JANGAN disunting tangan: ubah templatnya lalu jalankan ulang skripnya. -->',
    '> Contoh `' + jenisDok + '` (' + G.SIPAKAT.JENIS_DOK[jenisDok] + '), skema ' + SKEMA_CONTOH[jenisDok] + '. ' +
      'Semua isian bertanda CONTOH dan bertahun 2099 adalah data palsu. Titik-titik adalah isian yang kosong di data. ' +
      'Butir "Dasar" di sini adalah daftar bawaan templat; di aplikasi, butir itu diambil dari `src/DasarHukum.gs` bila tersedia.'
  ];
  for (const b of dok.blok) {
    if (b.tipe === 'judul') bagian.push('# ' + b.teks);
    else if (b.tipe === 'paragraf') bagian.push(b.tebal ? '**' + b.teks + '**' : b.teks);
    else if (b.tipe === 'daftar') bagian.push(b.butir.map((x, i) => (b.bernomor ? (i + 1) + '. ' : '- ') + x).join('\n'));
    else if (b.tipe === 'tabel') {
      bagian.push([barisTabel(b.kepala), barisTabel(b.kepala.map(() => '---'))].concat(b.baris.map(barisTabel)).join('\n'));
    } else if (b.tipe === 'ttd') {
      bagian.push(b.pihak.map((p) => ['**' + p.sebutan + '**', p.jabatan, '', '(tanda tangan)', '', p.nama]
        .concat(p.nip ? ['NIP. ' + p.nip] : []).join('  \n')).join('\n\n'));
    }
  }
  return bagian.join('\n\n') + '\n';
}

fs.mkdirSync(KELUARAN, { recursive: true });
for (const jenisDok of Object.keys(G.SIPAKAT.JENIS_DOK)) {
  const berkas = path.join(KELUARAN, jenisDok + '.md');
  fs.writeFileSync(berkas, keMarkdown(jenisDok, G.dokIsi(jenisDok, dataContoh(jenisDok))));
  console.log('ditulis: ' + path.relative(path.join(__dirname, '..'), berkas));
}
