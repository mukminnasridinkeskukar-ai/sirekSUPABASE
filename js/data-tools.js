/* ================= SIREK DATA TOOLS (v2.2.0) =================
   Perangkat manajemen data Superadmin — sisi klien, tanpa dependensi:
     DT.csv      : parser/stringifier CSV (deteksi ; atau , , RFC-quotes, BOM)
     DT.download : unduh Blob dengan nama berkas aman
     DT.zip      : penulis ZIP minimal (metode STORE + CRC32) untuk XLSX
     DT.xlsx     : generator .xlsx (string inline, header tebal, freeze baris 1)
     DT.pdf      : generator .pdf A4 (judul, identitas, tanggal cetak, nomor
                   halaman, tabel rapi multi-halaman) — font Helvetica bawaan
     DT.bar/donut/line + DT.statsSection : kartu & grafik distribusi/tren
                   (CSS/SVG, responsif, selalu dari data aktual yang dirender)
   ARSITEKTUR: tetap GitHub Pages + Supabase — tidak ada backend baru; seluruh
   ekspor dibangun dari data yang sudah ditarik dari Supabase (DB), mengikuti
   filter aktif tiap menu, dan TIDAK PERNAH mengekspor kolom kredensial. */
(function () {
  'use strict';
  var DT = {};
  if (typeof window !== 'undefined') window.DT = DT;

  /* ---------- Util byte/string ---------- */
  function u8(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
    var out = unescape(encodeURIComponent(s)), b = new Uint8Array(out.length);
    for (var i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 0xff;
    return b;
  }
  DT.u8 = u8;
  function u8join(arr) { var n = 0; arr.forEach(function (a) { n += a.length; });
    var out = new Uint8Array(n), o = 0; arr.forEach(function (a) { out.set(a, o); o += a.length; });
    return out; }

  /* ---------- CSV ---------- */
  var CSV_ESC = /[",;\n\r]/;
  function csvCell(v) {
    v = (v === null || v === undefined) ? '' : String(v);
    return CSV_ESC.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  /* Standar SIREK: delimiter ';' (kompatibel Excel lokal), baris diakhiri \r\n */
  DT.toCSV = function (rows, delim) {
    delim = delim || ';';
    return rows.map(function (r) { return r.map(csvCell).join(delim); }).join('\r\n');
  };
  /* Parser RFC4180-ish: deteksi otomatis ';' vs ',' dari baris pertama;
     dukung kutip ganda ("" = literal), baris baru dalam kutip, BOM UTF-8. */
  DT.parseCSV = function (text, delim) {
    text = String(text === null || text === undefined ? '' : text);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    if (!delim) {
      var first = text.split(/\r?\n/)[0] || '';
      var sc = (first.match(/;/g) || []).length, cc = (first.match(/,/g) || []).length;
      delim = sc >= cc ? ';' : ',';
    }
    var rows = [], row = [], cell = '', inQ = false, i = 0;
    while (i < text.length) {
      var c = text[i];
      if (inQ) {
        if (c === '"') {
          if (text[i + 1] === '"') { cell += '"'; i += 2; continue; }
          inQ = false; i++; continue;
        }
        cell += c; i++; continue;
      }
      if (c === '"') { inQ = true; i++; continue; }
      if (c === delim) { row.push(cell); cell = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
      cell += c; i++;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    /* buang baris kosong penuh */
    rows = rows.filter(function (r) { return !(r.length === 1 && String(r[0]).trim() === ''); });
    return { rows: rows, delimiter: delim };
  };

  /* ---------- Download ---------- */
  DT.safeName = function (s) { return String(s).replace(/[^\w.\-]+/g, '-').replace(/-+/g, '-'); };
  DT.download = function (filename, data, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = DT.safeName(filename);
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  DT.downloadCSV = function (filename, rows, delim) {
    /* \ufeff BOM agar Excel membaca UTF-8 dengan benar */
    DT.download(filename, '\ufeff' + DT.toCSV(rows, delim), 'text/csv;charset=utf-8');
  };

  /* ---------- ZIP (STORE) ---------- */
  var CRC_T = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  DT.zip = function (files) {
    var locals = [], centrals = [], offset = 0;
    files.forEach(function (f) {
      var name = u8(f.name), data = (f.data instanceof Uint8Array) ? f.data : u8(String(f.data));
      var crc = crc32(data);
      var lh = new Uint8Array(30 + name.length);
      var dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true); dv.setUint16(6, 0, true); dv.setUint16(8, 0, true);
      dv.setUint16(10, 0, true); dv.setUint16(12, 0x2100, true); /* waktu tetap */
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
      lh.set(name, 30);
      locals.push(lh, data);
      var ch = new Uint8Array(46 + name.length);
      var cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0, true); cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true); cv.setUint16(14, 0x2100, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      ch.set(name, 46);
      centrals.push(ch);
      offset += lh.length + data.length;
    });
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    var cdSize = 0;
    centrals.forEach(function (c) { cdSize += c.length; });
    ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    /* v2.2.0a FIX: slot 12 = ukuran central directory, slot 16 = offset awal
       central directory (sebelumnya tertukar — python zipfile menolak berkas) */
    ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    return u8join(locals.concat(centrals, [eocd]));
  };

  /* ---------- XLSX ---------- */
  function xmlEsc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
  }
  function colName(n) { /* 0 → A */
    var s = '';
    while (n >= 0) { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; }
    return s;
  }
  DT.xlsx = function (opts) {
    var sheets = opts.sheets || [];
    var files = [];
    files.push({ name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') +
      '</Types>' });
    files.push({ name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>' });
    files.push({ name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' + sheets.map(function (s, i) {
        return '<sheet name="' + xmlEsc(String(s.name || 'Data').slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
      }).join('') + '</sheets></workbook>' });
    var rels = [];
    sheets.forEach(function (_, i) {
      rels.push('<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>');
    });
    rels.push('<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>');
    files.push({ name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels.join('') + '</Relationships>' });
    files.push({ name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF1A5276"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>' });
    sheets.forEach(function (s, si) {
      var rows = s.rows || [];
      var nCol = 0;
      rows.forEach(function (r) { if (r.length > nCol) nCol = r.length; });
      /* lebar kolom aproksimasi dari panjang konten */
      var w = [];
      for (var c = 0; c < nCol; c++) {
        var mx = 8;
        rows.forEach(function (r) {
          var v = r[c] === null || r[c] === undefined ? '' : String(r[c]);
          var len = 0; v.split('\n').forEach(function (ln) { if (ln.length > len) len = ln.length; });
          if (len > mx) mx = Math.min(len + 2, 60);
        });
        w.push('<col min="' + (c + 1) + '" max="' + (c + 1) + '" width="' + mx + '" customWidth="1"/>');
      }
      var body = rows.map(function (r, ri) {
        var cells = r.map(function (v, ci) {
          if (v === null || v === undefined || v === '') return '';
          if (typeof v === 'number' && isFinite(v)) return '<c r="' + colName(ci) + (ri + 1) + '"><v>' + v + '</v></c>';
          return '<c r="' + colName(ci) + (ri + 1) + '"' + (ri === 0 ? ' s="1" t="inlineStr"' : ' t="inlineStr"') + '><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
        }).join('');
        return '<row' + (ri === 0 ? ' ht="20" customHeight="1"' : '') + '>' + cells + '</row>';
      }).join('');
      files.push({ name: 'xl/worksheets/sheet' + (si + 1) + '.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
        '<cols>' + w.join('') + '</cols><sheetData>' + body + '</sheetData></worksheet>' });
    });
    return new Blob([DT.zip(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  };

  /* ---------- PDF ---------- */
  /* v2.2.0a FIX: warna harus float RGB (hex "1A5276 rg" bukan sintaks PDF sah)
     dan seluruh teks dipaksa ASCII agar /Length (jumlah karakter) == jumlah
     byte pada stream — PDF valid di pembaca apa pun. */
  function rgb(hex) {
    var n = parseInt(String(hex).replace('#', ''), 16) || 0;
    return ((n >> 16 & 255) / 255).toFixed(3) + ' ' + ((n >> 8 & 255) / 255).toFixed(3) + ' ' + ((n & 255) / 255).toFixed(3);
  }
  var INK = rgb('1A5276'), LINE = rgb('D0DDE8'), ZEBRA = rgb('EDF3F8');
  var HELV_W = { /* lebar glyph kasar Helvetica (per 1000 unit) untuk pembungkusan */
    def: 500, i: 222, l: 222, j: 222, t: 278, f: 278, I: 278, r: 333, '(': 333, ')': 333,
    m: 833, w: 722, M: 833, W: 944, '@': 1015, ' ': 278, '.': 278, ',': 278, ':': 278, ';': 278, '\'': 191
  };
  function chW(c, size) { return ((HELV_W[c] || HELV_W.def) / 1000) * size; }
  function strW(s, size) { var w = 0; for (var i = 0; i < s.length; i++) w += chW(s[i], size); return w; }
  function pdfEsc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
      /* ASCII saja — karakter di luar itu dipetakan agar /Length (karakter)
     selalu == jumlah byte UTF-8 stream */
      .replace(/[^\x20-\x7e\n]/g, function (ch) { return /[\u2013\u2014\u2022\u00b7]/.test(ch) ? '-' : /[\u201c\u201d\u00ab\u00bb]/.test(ch) ? '"' : /[\u2018\u2019]/.test(ch) ? "'" : /[\u2192]/.test(ch) ? '->' : '?'; });
  }
  function wrapText(s, size, maxW) {
    var out = [];
    String(s === null || s === undefined ? '' : s).split(/\n/).forEach(function (line) {
      var words = line.split(' ');
      var cur = '';
      words.forEach(function (w2) {
        var cand = cur ? cur + ' ' + w2 : w2;
        if (strW(cand, size) <= maxW || !cur) { cur = cand; }
        else { out.push(cur); cur = w2; }
      });
      out.push(cur);
    });
    return out;
  }
  /* opts: {title, subtitle, meta:[], cols:[{label, width}], rows:[[...]], landscape}
     width dalam persen dari lebar tabel; kembalikan Blob. */
  DT.pdf = function (opts) {
    var PW = 595, PH = 842, M = 40;               /* A4 potret, margin 40pt */
    var TW = PW - 2 * M;
    var headSize = 8.5, cellSize = 8, rowPad = 4;
    var cols = opts.cols || [];
    var rows = opts.rows || [];
    var meta = opts.meta || [];
    var pages = [];                               /* array of op-arrays */
    var cur = [], y = PH - M;
    var footerUser = opts.by || '';
    function op(s) { cur.push(s); }
    function newPage(first) {
      if (!first) { pages.push(cur); cur = []; y = PH - M; }
      /* kop identitas + judul */
      op('BT /F2 14 Tf ' + INK + ' rg ' + M + ' ' + (y - 14) + ' Td (' + pdfEsc(opts.title || 'Laporan') + ') Tj ET');
      y -= 20;
      if (opts.subtitle) {
        op('BT /F1 9 Tf 0.2 0.2 0.2 rg ' + M + ' ' + (y - 10) + ' Td (' + pdfEsc(opts.subtitle) + ') Tj ET');
        y -= 14;
      }
      meta.forEach(function (m) {
        op('BT /F1 8 Tf 0.35 0.35 0.35 rg ' + M + ' ' + (y - 9) + ' Td (' + pdfEsc(m) + ') Tj ET');
        y -= 11;
      });
      y -= 6;
      /* header tabel */
      op('q ' + INK + ' rg ' + M + ' ' + (y - 16) + ' ' + TW + ' 16 re f Q');
      var x = M;
      cols.forEach(function (c) {
        var cw = TW * (c.width || (100 / cols.length)) / 100;
        op('BT /F2 8 Tf 1 1 1 rg ' + (x + 3) + ' ' + (y - 12) + ' Td (' + pdfEsc(c.label).slice(0, 120) + ') Tj ET');
        x += cw;
      });
      y -= 16;
      op('0.816 0.867 0.910 RG 0.5 w ' + M + ' ' + y + ' m ' + (M + TW) + ' ' + y + ' l S');
    }
    newPage(true);
    rows.forEach(function (r, ri) {
      var wrapped = r.map(function (v, ci) {
        var cw = TW * (cols[ci].width || (100 / cols.length)) / 100 - 6;
        return wrapText(v, cellSize, cw).slice(0, 4); /* maks 4 baris per sel */
      });
      var lines = 1;
      wrapped.forEach(function (wl) { if (wl.length > lines) lines = wl.length; });
      var h = lines * (cellSize + 1.5) + rowPad;
      if (y - h < M + 30) { newPage(false); }
      /* garis kolom */
      var x = M;
      /* v2.2.0a FIX: zebra digambar SEBELUM teks — sebelumnya fill menutupi
         isi sel baris genap sehingga baris tampak kosong */
      if (ri % 2 === 1) op('q ' + ZEBRA + ' rg ' + M + ' ' + (y - h) + ' ' + TW + ' ' + h + ' re f Q');
      op('0.816 0.867 0.910 RG 0.4 w');
      cols.forEach(function (c, ci) {
        var cw = TW * (cols[ci].width || (100 / cols.length)) / 100;
        var yy = y;
        wrapped[ci].forEach(function (ln) {
          if (ln) op('BT /F1 ' + cellSize + ' Tf 0 0 0 rg ' + (x + 3) + ' ' + (yy - cellSize - 2) + ' Td (' + pdfEsc(ln) + ') Tj ET');
          yy -= cellSize + 1.5;
        });
        x += cw;
      });
      y -= h;
      op('0.816 0.867 0.910 RG 0.3 w ' + M + ' ' + y + ' m ' + (M + TW) + ' ' + y + ' l S');
    });
    pages.push(cur);
    /* rakit objek PDF + footer nomor halaman */
    var n = pages.length, objs = [];
    var fontR = 4;   /* /F1 obj5? — susun: 1 katalog, 2 pages, 3 F1, 4 F2 */
    var pageObjNums = [];
    var firstObj = 5;
    pages.forEach(function (_, i) { pageObjNums.push(firstObj + i * 2); });
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[2] = '<< /Type /Pages /Kids [' + pageObjNums.map(function (num) { return num + ' 0 R'; }).join(' ') + '] /Count ' + n + ' >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    pages.forEach(function (ops, i) {
      var pn = firstObj + i * 2, cn = pn + 1;
      ops.push('q 0.45 0.45 0.5 rg BT /F1 8 Tf ' + M + ' ' + (M - 14) + ' Td (SIREK - Dinas Kesehatan Kabupaten Kutai Kartanegara) Tj ET Q');
      var right = 'Halaman ' + (i + 1) + ' dari ' + n;
      var rw = strW(right, 8);
      ops.push('q 0.45 0.45 0.5 rg BT /F1 8 Tf ' + (PW - M - rw) + ' ' + (M - 14) + ' Td (' + right + ') Tj ET Q');
      if (footerUser) {
        ops.push('q 0.55 0.55 0.6 rg BT /F1 7 Tf ' + M + ' ' + (M - 25) + ' Td (Dicetak oleh: ' + pdfEsc(footerUser) + ') Tj ET Q');
      }
      var content = ops.join('\n');
      objs[pn] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + cn + ' 0 R >>';
      objs[cn] = '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream';
    });
    var out = '%PDF-1.4\n';
    var xref = [], pos = out.length;
    for (var i2 = 1; i2 < objs.length; i2++) {
      if (!objs[i2]) continue;
      xref[i2] = pos;
      var s = i2 + ' 0 obj\n' + objs[i2] + '\nendobj\n';
      out += s; pos += s.length;
    }
    var xr = xref.map(function (p, idx) { return idx === 0 ? '0000000000 65535 f ' : ('00000000000' + p).slice(-10) + ' 00000 n '; }).join('\n');
    out += 'xref\n0 ' + objs.length + '\n' + xr + '\ntrailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + pos + '\n%%EOF';
    return new Blob([out], { type: 'application/pdf' });
  };

  /* ---------- Ekspor generik per menu ---------- */
  /* opts: {name:'nama-berkas', title, subtitle, cols:[{label,width}], rows,
            skipCsvQuote? , by} — menghasilkan 3 fungsi unduh. */
  DT.exporters = function (opts) {
    return {
      csv: function () { DT.downloadCSV(opts.name + '-' + DT.today() + '.csv', [opts.cols.map(function (c) { return c.label; })].concat(opts.rows)); },
      xlsx: function () {
        DT.download(opts.name + '-' + DT.today() + '.xlsx', DT.xlsx({
          sheets: [{ name: opts.title ? opts.title.slice(0, 28) : 'Data', rows: [opts.cols.map(function (c) { return c.label; })].concat(opts.rows) }]
        }));
        if (typeof toast === 'function') toast('Excel (.xlsx) berhasil diunduh.', 'ok');
      },
      pdf: function () {
        DT.download(opts.name + '-' + DT.today() + '.pdf', DT.pdf({
          title: opts.title || 'Laporan Data SIREK', subtitle: opts.subtitle || '',
          meta: opts.meta || [], cols: opts.cols, rows: opts.rows, by: opts.by
        }));
        if (typeof toast === 'function') toast('PDF berhasil diunduh.', 'ok');
      }
    };
  };
  DT.today = function () { return new Date().toISOString().slice(0, 10); };
  DT.witaStamp = function () {
    try { return new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'medium', timeStyle: 'short' }) + ' WITA'; }
    catch (e) { return DT.today(); }
  };

  /* ---------- Grafik (CSS/SVG, responsif, tanpa pustaka) ---------- */
  var PALETTE = ['#2E86C1', '#48C9B0', '#F5B041', '#AF7AC5', '#EC7063', '#5DADE2', '#7FB77E', '#C39BD3'];
  DT.barChart = function (data, color) {
    var mx = 1;
    data.forEach(function (d) { if (d.value > mx) mx = d.value; });
    return '<div>' + data.map(function (d, i) {
      var pct = Math.round(d.value / mx * 1000) / 10;
      return '<div class="row" style="align-items:center;gap:8px;margin-bottom:6px">' +
        '<span class="tiny muted" style="width:150px;min-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(d.label) + '">' + esc(d.label) + '</span>' +
        '<div style="flex:1;background:#EDF3F8;border-radius:4px;height:14px;overflow:hidden"><div style="width:' + pct + '%;height:100%;background:' + (color || PALETTE[i % PALETTE.length]) + ';border-radius:4px"></div></div>' +
        '<span class="tiny semi" style="width:38px;text-align:right">' + d.value + '</span></div>';
    }).join('') + '</div>';
  };
  DT.donut = function (data, size) {
    size = size || 108;
    var total = data.reduce(function (a, d) { return a + d.value; }, 0) || 1;
    var C = 2 * Math.PI * 40, off = 0;
    var segs = data.filter(function (d) { return d.value > 0; }).map(function (d, i) {
      var len = d.value / total * C;
      var s = '<circle r="40" cx="54" cy="54" fill="transparent" stroke="' + PALETTE[i % PALETTE.length] +
        '" stroke-width="16" stroke-dasharray="' + len.toFixed(1) + ' ' + (C - len).toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 54 54)"/>';
      off += len;
      return s;
    }).join('');
    var leg = data.map(function (d, i) {
      var pct = Math.round(d.value / total * 1000) / 10;
      return '<div class="row" style="align-items:center;gap:6px"><span style="width:10px;height:10px;border-radius:2px;background:' + PALETTE[i % PALETTE.length] + ';display:inline-block"></span>' +
        '<span class="tiny">' + esc(d.label) + '</span><span class="tiny semi muted">' + d.value + ' (' + pct + '%)</span></div>';
    }).join('');
    return '<div class="row wrap" style="gap:14px;align-items:center">' +
      '<svg width="' + size + '" height="' + size + '" viewBox="0 0 108 108" role="img" aria-label="Diagram lingkaran">' + segs +
      '<text x="54" y="58" text-anchor="middle" style="font-size:15px;font-weight:600" fill="#1A5276">' + total + '</text></svg>' +
      '<div style="flex:1;min-width:150px">' + leg + '</div></div>';
  };
  DT.lineChart = function (points, color) {
    /* points: [{label, value}] — garis tren harian */
    if (!points.length) return '<div class="tiny muted">Belum ada data.</div>';
    var W = 560, H = 140, P = 24;
    var mx = 1;
    points.forEach(function (p) { if (p.value > mx) mx = p.value; });
    var step = points.length > 1 ? (W - 2 * P) / (points.length - 1) : 0;
    var pts = points.map(function (p, i) {
      return [P + i * step, H - P - (p.value / mx) * (H - 2 * P)];
    });
    var poly = pts.map(function (pt) { return pt[0].toFixed(1) + ',' + pt[1].toFixed(1); }).join(' ');
    var dots = pts.map(function (pt, i) {
      return '<circle cx="' + pt[0].toFixed(1) + '" cy="' + pt[1].toFixed(1) + '" r="2.6" fill="' + (color || '#2E86C1') + '"><title>' + esc(points[i].label) + ': ' + points[i].value + '</title></circle>';
    }).join('');
    var labels = points.map(function (p, i) {
      if (points.length > 10 && i % Math.ceil(points.length / 8) !== 0) return '';
      return '<text x="' + (P + i * step).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" style="font-size:8.5px" fill="#777">' + esc(p.label) + '</text>';
    }).join('');
    var ymax = '<text x="6" y="' + (P - 6) + '" style="font-size:8.5px" fill="#777">' + mx + '</text>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto" role="img" aria-label="Grafik tren">' +
      '<line x1="' + P + '" y1="' + (H - P) + '" x2="' + (W - P) + '" y2="' + (H - P) + '" stroke="#DDD" stroke-width="1"/>' +
      '<polyline points="' + poly + '" fill="none" stroke="' + (color || '#2E86C1') + '" stroke-width="2"/>' + dots + labels + ymax + '</svg>';
  };
  /* Sektion statistik standar: kartu (grid g4/statCard) + kartu grafik */
  DT.statsSection = function (cards, charts) {
    var html = '';
    if (cards && cards.length) {
      html += '<div class="' + (cards.length % 4 === 0 ? 'g4' : 'grid-auto') + ' mb-16">' + cards.join('') + '</div>';
    }
    if (charts && charts.length) {
      html += '<div class="grid-auto mb-24">' + charts.map(function (c) {
        return '<div class="card"><div class="card-h"><h3 class="h-font" style="font-size:15px">' + c.title + '</h3></div><div class="card-b">' + (c.sub ? '<div class="tiny muted mb-8">' + c.sub + '</div>' : '') + c.html + '</div></div>';
      }).join('') + '</div>';
    }
    return html;
  };
  /* Toolbar manajemen data standar (Impor / Ekspor / Tambah) */
  DT.toolbar = function (menu, opt) {
    opt = opt || {};
    var b = '';
    if (opt.import !== false) b += '<button class="btn btn-out btn-sm" data-action="dt-import" data-menu="' + menu + '">' + I('upload') + ' Upload Massal CSV</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="dt-tpl" data-menu="' + menu + '">' + I('download') + ' Template CSV</button>';
    b += '<button class="btn btn-out btn-sm" data-action="dt-export" data-menu="' + menu + '" data-fmt="xlsx">' + I('download') + ' Excel</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="dt-export" data-menu="' + menu + '" data-fmt="csv">' + I('download') + ' CSV</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="dt-export" data-menu="' + menu + '" data-fmt="pdf">' + I('download') + ' PDF</button>';
    return '<div class="row wrap" style="gap:6px">' + b + '</div>';
  };
})();
