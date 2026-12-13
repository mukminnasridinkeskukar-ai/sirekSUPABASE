/* ==================================================================
   js/utils.js — UTILITAS SIREK v2 (GitHub Pages + Supabase)
   Gabungan tiga modul asli tanpa perubahan perilaku:
     1. js/10-qrcode.js  — encoder QR minimal (QR 2FA otpauth)
     2. js/11-autosave.js — autosave biodata pelamar (§3 penyimpanan permanen)
     3. api/_xlsx.js     — generator .xlsx zero-dependency (dipindah ke klien:
        ekspor Excel Kelola Data Pelamar & Profil Pelamar kini dijalankan di
        browser dan datanya diambil dari Supabase lewat sinkronisasi).
   ================================================================== */

/* ================= 1) GENERATOR .XLSX (port api/_xlsx.js → klien) =================
   ZIP store-method (tanpa kompresi) — tetap .xlsx valid untuk Excel/LibreOffice. */
(function () {
'use strict';
var CRC_TABLE = (function () {
  var t = new Uint32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  var c = 0xFFFFFFFF;
  for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function utf8Bytes(str){
  return new TextEncoder().encode(str);
}
function zipFilesStore(files) {
  var parts = [], centrals = [];
  var offset = 0;
  files.forEach(function (f) {
    var nameBuf = utf8Bytes(f.name);
    var data = utf8Bytes(f.data);
    var crc = crc32(data);
    var lh = new Uint8Array(30);
    var dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0x0800, true);
    dv.setUint16(8, 0, true);          /* method 0 = store */
    dv.setUint16(10, 0, true);
    dv.setUint16(12, 0x21, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, data.length, true);
    dv.setUint32(22, data.length, true);
    dv.setUint16(26, nameBuf.length, true);
    dv.setUint16(28, 0, true);
    parts.push(lh, nameBuf, data);
    var ch = new Uint8Array(46);
    var cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBuf.length, true);
    cv.setUint32(42, offset, true);
    var cen = new Uint8Array(46 + nameBuf.length);
    cen.set(ch, 0); cen.set(nameBuf, 46);
    centrals.push(cen);
    offset += lh.length + nameBuf.length + data.length;
  });
  var cdLen = centrals.reduce(function (a, c) { return a + c.length; }, 0);
  var eocd = new Uint8Array(22);
  var ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdLen, true);
  ev.setUint32(16, offset, true);
  var total = offset + cdLen + 22;
  var out = new Uint8Array(total);
  var pos = 0;
  parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
  centrals.forEach(function (p) { out.set(p, pos); pos += p.length; });
  out.set(eocd, pos);
  return out;
}
function xmlEsc(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ');
}
function colName(i) {
  var s = '';
  i += 1;
  while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
  return s;
}
function sheetXml(rows, widths, headerBold) {
  var cols = '';
  if (widths && widths.length) {
    cols = '<cols>' + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Number(w) + '" customWidth="1"/>'; }).join('') + '</cols>';
  }
  var body = '';
  rows.forEach(function (row, r) {
    var styleAttr = (headerBold && r === 0) ? ' s="1"' : '';
    var cells = '';
    row.forEach(function (cell, c) {
      if (cell === null || cell === undefined || cell === '') return;
      var ref = colName(c) + (r + 1);
      if (typeof cell === 'number' && isFinite(cell)) {
        cells += '<c r="' + ref + '"' + styleAttr + '><v>' + cell + '</v></c>';
      } else {
        cells += '<c r="' + ref + '" t="inlineStr"' + styleAttr + '><is><t xml:space="preserve">' + xmlEsc(cell) + '</t></is></c>';
      }
    });
    body += '<row r="' + (r + 1) + '">' + cells + '</row>';
  });
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    cols + '<sheetData>' + body + '</sheetData></worksheet>';
}
window.SirekXlsx = {
  build: function (sheets) {
    var names = sheets.map(function (s, i) { return String(s.name || 'Sheet' + (i + 1)).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31); });
    var files = [];
    files.push({ name: '[Content_Types].xml', data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>' });
    files.push({ name: '_rels/.rels', data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>' });
    files.push({ name: 'xl/workbook.xml', data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' + names.map(function (n, i) { return '<sheet name="' + xmlEsc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' });
    files.push({ name: 'xl/_rels/workbook.xml.rels', data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
      '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>' });
    files.push({ name: 'xl/styles.xml', data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border/></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
      '</styleSheet>' });
    sheets.forEach(function (s, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s.rows || [], s.widths, s.headerBold !== false) });
    });
    return zipFilesStore(files);
  }
};
})();

/* ==================================================================
   js/10-qrcode.js — ENCODER QR MINIMAL (v1.12.0, untuk QR 2FA otpauth)
   Byte mode (UTF-8), level koreksi M, versi 1-7 (muat ~121 byte).
   Digambar ke <canvas> lewat qrMatrix(). Implementasi mengikuti spesifikasi
   ISO/IEC 18004 (finder, timing, alignment, format info, zigzag, 8 mask,
   penalti) — divalidasi silang dgn lib qrcode python pada test suite.
   ================================================================== */
(function () {
  'use strict';
  var VERSIONS = [ /* [versi, ukuran, dataCodewords total, ecPerBlock, jumlahBlock] */
    [1, 21, 16, 10, 1], [2, 25, 28, 16, 1], [3, 29, 44, 26, 1],
    [4, 33, 64, 18, 2], [5, 37, 86, 24, 2], [6, 41, 108, 16, 4], [7, 45, 124, 18, 4],
  ];
  /* --- GF(256) --- */
  var EXP = new Array(256), LOG = new Array(256);
  (function () { var x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; } EXP[255] = EXP[0]; LOG[0] = 0; })();
  function gmul(a, b) { if (!a || !b) return 0; return EXP[(LOG[a] + LOG[b]) % 255]; }
  function rsGen(nec) {
    /* ∏(x + α^i): geser formal (g[j-1]) + perkalian α^i (gmul(g[j], EXP[i])) */
    var g = [1];
    for (var i = 0; i < nec; i++) {
      var ng = new Array(g.length + 1);
      for (var j = 0; j < ng.length; j++) ng[j] = (g[j - 1] || 0) ^ gmul(g[j] || 0, EXP[i]);
      g = ng;
    }
    return g;
  }
  function rsEnc(data, nec) {
    /* rsGen ascending (konst→tinggi) → dibalik utk pembagian sintetis (tinggi→konst) */
    var g = rsGen(nec).slice().reverse(), rem = data.slice().concat(new Array(nec).fill(0));
    for (var i = 0; i < data.length; i++) {
      var f = rem[i]; if (!f) continue;
      for (var j = 0; j < g.length; j++) rem[i + j] ^= gmul(g[j], f);
    }
    return rem.slice(data.length);
  }
  /* --- bit buffer --- */
  function BitBuf() { this.bits = []; }
  BitBuf.prototype.push = function (v, n) { for (var i = n - 1; i >= 0; i--) this.bits.push((v >>> i) & 1); };
  BitBuf.prototype.pushBytes = function (arr) { for (var i = 0; i < arr.length; i++) this.push(arr[i], 8); };
  /* --- data codewords byte-mode --- */
  function dataCodewords(bytes, ver) {
    var bb = new BitBuf();
    bb.push(4, 4); /* byte mode */
    bb.push(bytes.length, 8); /* v1-9 */
    bb.pushBytes(bytes);
    var total = VERSIONS[ver - 1][2] * 8;
    if (bb.bits.length > total) return null;
    for (var i = 0; i < 4 && bb.bits.length < total; i++) bb.push(0, 1); /* terminator */
    while (bb.bits.length % 8) bb.push(0, 1);
    var out = [];
    for (var j = 0; j < bb.bits.length; j += 8) {
      var b = 0; for (var k = 0; k < 8; k++) b = (b << 1) | bb.bits[j + k];
      out.push(b);
    }
    var PAD = [236, 17];
    for (var p = 0; out.length < VERSIONS[ver - 1][2]; p++) out.push(PAD[p % 2]);
    return out;
  }
  /* --- matrix helpers --- */
  function newMatrix(n) { var m = []; for (var r = 0; r < n; r++) m.push(new Array(n).fill(null)); return m; }
  function setFinder(m, r, c) {
    var n = m.length;
    for (var i = -1; i <= 7; i++) for (var j = -1; j <= 7; j++) {
      var rr = r + i, cc = c + j;
      if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
      var dark = (i >= 0 && i <= 6 && (j === 0 || j === 6)) || (j >= 0 && j <= 6 && (i === 0 || i === 6)) || (i >= 2 && i <= 4 && j >= 2 && j <= 4);
      m[rr][cc] = dark;
    }
  }
  function setAlignment(m, r, c) {
    for (var i = -2; i <= 2; i++) for (var j = -2; j <= 2; j++) {
      var d = Math.max(Math.abs(i), Math.abs(j));
      m[r + i][c + j] = d !== 1;
    }
  }
  var ALIGN_POS = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38] };
  function buildFunction(ver) {
    var n = VERSIONS[ver - 1][1], m = newMatrix(n);
    setFinder(m, 0, 0); setFinder(m, 0, n - 7); setFinder(m, n - 7, 0);
    for (var i = 8; i < n - 8; i++) { if (m[6][i] === null) m[6][i] = i % 2 === 0; if (m[i][6] === null) m[i][6] = i % 2 === 0; }
    var ap = ALIGN_POS[ver];
    for (var a = 0; a < ap.length; a++) for (var b = 0; b < ap.length; b++) {
      var r = ap[a], c = ap[b];
      if (m[r][c] !== null) continue;
      var skip = (r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6);
      if (skip) continue;
      setAlignment(m, r, c);
    }
    m[n - 8][8] = true; /* dark module */
    return m;
  }
  function reservedMap(m, ver) {
    var n = m.length, res = [];
    for (var r = 0; r < n; r++) { res.push(new Array(n).fill(false)); }
    for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (m[i][j] !== null) { res[i][j] = true; }
    /* format info areas */
    for (var k = 0; k <= 8; k++) {
      if (k !== 6) { res[8][k] = true; res[k][8] = true; }
      /* kolom 8 hanya baris n-1..n-8 (bit 0-6 + dark) — baris n-9 adalah DATA */
      if (k < 8) res[8][n - 1 - k] = true; if (k < 8) res[n - 1 - k][8] = true;
    }
    res[n - 8][8] = true; res[8][n - 8] = true; res[8][n - 7] = true;
    /* version info (v7) */
    if (ver7(ver)) {
      for (var t = 0; t < 18; t++) {
        var rr = Math.floor(t / 3), cc = n - 11 + (t % 3);
        res[rr][cc] = true; res[cc][rr] = true;
      }
    }
    return res;
  }
  var ver7cache = null;
  function ver7(v) { return v === 7; }
  function placeData(m, res, codewords) {
    var n = m.length, up = true, col = n - 1, idx = 0, bit = 0;
    var totalBits = codewords.length * 8;
    while (col > 0) {
      if (col === 6) col--;
      for (var i = 0; i < n; i++) {
        var r = up ? n - 1 - i : i;
        for (var cc = col; cc >= col - 1; cc--) {
          if (!res[r][cc]) {
            var bitv = idx < totalBits ? ((codewords[idx >> 3] >> (7 - (idx & 7))) & 1) : 0;
            idx++;
            m[r][cc] = bitv === 1;
          }
        }
      }
      up = !up; col -= 2;
    }
  }
  function maskFn(mask, r, c, n) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return (r * c) % 2 + (r * c) % 3 === 0;
      case 6: return ((r * c) % 2 + (r * c) % 3) % 2 === 0;
      default: return ((r + c) % 2 + (r * c) % 3) % 2 === 0;
    }
  }
  function fmtBits(ecl, mask) { /* M = 00; BCH(15,5) gen 0x537, XOR 0x5412 */
    var data = (ecl << 3) | mask;
    var g = data << 10, gen = 0x537;
    for (var i = 14; i >= 10; i--) if ((g >> i) & 1) g ^= gen << (i - 10);
    return ((data << 10) | (g & 0x3ff)) ^ 0x5412;
  }
  function applyFormat(m, mask) {
    var n = m.length, bits = fmtBits(0, mask); /* ECC M = 00 */
    for (var i = 0; i < 15; i++) {
      /* ISO: bit 14 (MSB) di (8,0) — urutan turun, bukan naik */
      var b = ((bits >> (14 - i)) & 1) === 1;
      var p1 = i < 6 ? [8, i] : (i === 6 ? [8, 7] : (i === 7 ? [8, 8] : (i === 8 ? [7, 8] : [14 - i, 8])));
      m[p1[0]][p1[1]] = b;
      var p2 = i < 8 ? [n - 1 - i, 8] : [8, n - 15 + i]; /* bit 14-i */
      m[p2[0]][p2[1]] = b;
    }
    m[n - 8][8] = true;
    return m;
  }
  function applyVersion(m, ver) {
    if (!ver7(ver)) return m;
    var n = m.length, rem = ver;
    for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    var bits = (ver << 12) | rem;
    for (var t = 0; t < 18; t++) {
      var b = ((bits >> t) & 1) === 1;
      var rr = Math.floor(t / 3), cc = n - 11 + (t % 3);
      m[rr][cc] = b; m[cc][rr] = b;
    }
    return m;
  }
  function penalty(m) {
    var n = m.length, p = 0, r, c, k, run, dark;
    for (r = 0; r < n; r++) {
      run = 1; dark = m[r][0];
      for (c = 1; c < n; c++) { if (m[r][c] === dark) { run++; if (run === 5) p += 3; else if (run > 5) p += 1; } else { dark = m[r][c]; run = 1; } }
    }
    for (c = 0; c < n; c++) {
      run = 1; dark = m[0][c];
      for (r = 1; r < n; r++) { if (m[r][c] === dark) { run++; if (run === 5) p += 3; else if (run > 5) p += 1; } else { dark = m[r][c]; run = 1; } }
    }
    for (r = 0; r < n - 1; r++) for (c = 0; c < n - 1; c++) {
      var v = m[r][c];
      if (m[r][c + 1] === v && m[r + 1][c] === v && m[r + 1][c + 1] === v) p += 3;
    }
    function pat(a, b, c2, d, e, f, g) { return a === 1 && b === 0 && c2 === 1 && d === 1 && e === 0 && f === 1 && g === 0; }
    for (r = 0; r < n; r++) for (c = 0; c <= n - 7; c++) {
      if (pat(m[r][c] ? 1 : 0, m[r][c + 1] ? 1 : 0, m[r][c + 2] ? 1 : 0, m[r][c + 3] ? 1 : 0, m[r][c + 4] ? 1 : 0, m[r][c + 5] ? 1 : 0, m[r][c + 6] ? 1 : 0)) p += 40;
      if (pat(m[c][r] ? 1 : 0, m[c + 1][r] ? 1 : 0, m[c + 2][r] ? 1 : 0, m[c + 3][r] ? 1 : 0, m[c + 4][r] ? 1 : 0, m[c + 5][r] ? 1 : 0, m[c + 6][r] ? 1 : 0)) p += 40;
    }
    dark = 0;
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (m[r][c]) dark++;
    var pct = dark * 100 / (n * n);
    p += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return p;
  }
  function encode(text) {
    var bytes = [];
    var s = String(text);
    /* UTF-8 */
    if (typeof TextEncoder !== 'undefined') bytes = Array.from(new TextEncoder().encode(s));
    else { for (var i0 = 0; i0 < s.length; i0++) { var c0 = s.charCodeAt(i0); bytes.push(c0 < 128 ? c0 : (c0 < 2048 ? [0xc0 | (c0 >> 6), 0x80 | (c0 & 63)] : [0xe0 | (c0 >> 12), 0x80 | ((c0 >> 6) & 63), 0x80 | (c0 & 63)])); } bytes = bytes.flat ? bytes.flat() : bytes; }
    for (var v = 1; v <= 7; v++) {
      var dc = dataCodewords(bytes, v);
      if (!dc) continue;
      var blocks = VERSIONS[v - 1][4], nec = VERSIONS[v - 1][3];
      var per = dc.length / blocks;
      var ecc = [], dbs = [];
      for (var b = 0; b < blocks; b++) {
        var chunk = dc.slice(b * per, (b + 1) * per);
        dbs.push(chunk); ecc.push(rsEnc(chunk, nec));
      }
      var fin = [];
      for (var di = 0; di < per; di++) for (var bi = 0; bi < blocks; bi++) fin.push(dbs[bi][di]);
      for (var ei = 0; ei < nec; ei++) for (var bj = 0; bj < blocks; bj++) fin.push(ecc[bj][ei]);
      var base = buildFunction(v);
      var res = reservedMap(base, v);
      var best = null, bestP = Infinity, bestMask = 0;
      var forced = (typeof window !== 'undefined' && window.__QR_FORCE_MASK >= 0) ? window.__QR_FORCE_MASK : null;
      for (var mk = 0; mk < 8; mk++) { if (forced !== null && mk !== forced) continue;
        var m2 = base.map(function (row) { return row.slice(); });
        placeData(m2, res, fin);
        for (var rr = 0; rr < m2.length; rr++) for (var cc = 0; cc < m2.length; cc++) if (!res[rr][cc] && maskFn(mk, rr, cc)) m2[rr][cc] = !m2[rr][cc];
        applyFormat(m2, mk); applyVersion(m2, v);
        var p = penalty(m2);
        if (p < bestP) { bestP = p; best = m2; bestMask = mk; }
      }
      return { m: best, mask: bestMask, ver: v };
    }
    return null;
  }
  /* kompat: qrMatrix(text) → array-of-boolean matrices untuk canvas */
  window.qrMatrix = function (text) {
    var r = encode(text);
    if (!r || !r.m) return null;
    return r.m.map(function (row) { return row.map(function (v) { return v === true; }); });
  };
  window.qrEncode = function (text) {
    var r = encode(text);
    if (!r || !r.m) return null;
    return { matrix: r.m.map(function (row) { return row.map(function (v) { return v === true; }); }), mask: r.mask, version: r.ver };
  };
})();

/* ==================================================================
   SIREK AUTOSAVE v1.13.0 — PENYIMPANAN OTOMATIS (§3 spec penyimpanan
   permanen). Modul global tanpa dependensi; dipasang pada form biodata
   pelamar dari js/03-views-pelamar.js (SirekAutosave.attachBiodata()).

   KETENTUAN YANG DIPEMENUHI:
   - Menyimpan otomatis saat pelamar mengisi/memperbarui form (debounce 1,2 dtk,
     maks 1 push per interval — tidak membanjiri database).
   - Menyimpan ulang saat pindah bagian form (visibilitychange/beforeunload
     memicu flush langsung).
   - Tombol Simpan tetap tersedia (jalur sinkron penuh dgn verifikasi).
   - Indikator status JUJUR (bukan sukses palsu):
       MENYIMPAN      — request sedang berjalan
       TERSIMPAN      — HANYA setelah database pusat mengonfirmasi (flush sukses)
       GAGAL          — push ditolak/gagal; data lokal TIDAK dihapus (antrean
                        pending model sinkronisasi dipertahankan)
       MENUNGGU KONEKSI — offline / jaringan putus; retry otomatis saat online
   - Retry aman: backoff 4s → 8s → 16s …; event online memicu flush segera.
   - Cegah penyimpanan ganda: single-flight (satu flush dalam satu waktu) +
     debounce menyatu.
   ================================================================== */
(function () {
  'use strict';
  var DELAY = 1200;            /* debounce */
  var BACKOFF_BASE = 4000;     /* retry backoff dasar */
  var BACKOFF_MAX = 60000;
  var timer = null, busy = false, backoff = BACKOFF_BASE, retryTimer = null, online = true;

  function el() { return document.getElementById('b-autosave-status'); }
  function setPill(cls, text) {
    var e = el();
    if (!e) return;
    e.className = 'badge ' + cls;
    e.textContent = text;
    e.setAttribute('data-autosave-state', text);
  }
  function state() {
    return (el() || {}).getAttribute ? el().getAttribute('data-autosave-state') : null;
  }
  function setState(kind, detail) {
    if (kind === 'saving') setPill('b-info', 'Menyimpan…');
    else if (kind === 'saved') setPill('b-em', 'Tersimpan di database' + (detail ? ' · ' + detail : ''));
    else if (kind === 'failed') setPill('b-dan', 'Gagal menyimpan — akan dicoba ulang');
    else if (kind === 'offline') setPill('b-gray', 'Menunggu koneksi…');
    else if (kind === 'dirty') setPill('b-gray', 'Perubahan belum tersimpan');
  }

  /* satu siklus push: saveDB() (mark & schedule) + flush() (push sekarang).
     flush() milik SirekSync (09-db-sync.js) mengembalikan Promise<boolean>. */
  function cycleOnce() {
    if (busy) return;
    if (typeof window.SirekSync === 'undefined' || !window.SirekSync || !window.SirekSync.flush) return;
    busy = true;
    setState('saving');
    try { window.saveDB(); } catch (e0) { /* baris tetap pending */ }
    Promise.resolve().then(function () { return window.SirekSync.flush(); }).then(function (tersimpan) {
      busy = false;
      if (tersimpan === true) {
        backoff = BACKOFF_BASE;
        var d = new Date();
        setState('saved', ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2));
      } else if (!navigator.onLine) {
        setState('offline');
        scheduleRetry();
      } else {
        setState('failed');
        scheduleRetry();
      }
    }).catch(function () {
      busy = false;
      setState(!navigator.onLine ? 'offline' : 'failed');
      scheduleRetry();
    });
  }
  function scheduleRetry() {
    if (retryTimer) return;
    retryTimer = setTimeout(function () {
      retryTimer = null;
      if (dirty) cycleOnce();
    }, Math.min(backoff, BACKOFF_MAX));
    backoff = Math.min(backoff * 2, BACKOFF_MAX);
  }

  var dirty = false;
  function markDirty() {
    dirty = true;
    if (!navigator.onLine) { setState('offline'); scheduleRetry(); return; }
    setState('dirty');
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { timer = null; cycleOnce(); }, DELAY);
  }

  /* pasang pada satu form: listener input/change/select — tidak mengubah
     nilai form; hanya menandai kotor & menjadwalkan push pipeline bawaan. */
  function attachForm(form) {
    if (!form) return;
    form.addEventListener('input', markDirty, true);
    form.addEventListener('change', markDirty, true);
  }

  /* integrasi biodata pelamar — dipanggil dari biodataView setelah render */
  function attachBiodata(form) {
    attachForm(form);
    /* pindah bagian form / tab → flush langsung (jangan tunggu debounce) */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && dirty && !busy && navigator.onLine) {
        if (timer) { clearTimeout(timer); timer = null; }
        cycleOnce();
      }
    });
    window.addEventListener('beforeunload', function () {
      if (dirty && !busy && navigator.onLine && window.SirekSync) { try { window.saveDB(); } catch (e) { } }
    });
  }

  /* jaringan mati/nyala */
  window.addEventListener('offline', function () { online = false; setState('offline'); });
  window.addEventListener('online', function () {
    online = true;
    if (dirty && !busy) { if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; } cycleOnce(); }
  });

  window.SirekAutosave = {
    attachBiodata: attachBiodata,
    attachForm: attachForm,
    markDirty: markDirty,
    /* dipakai saveBiodata() — simpan tombol menandai bersih */
    clearDirty: function () { dirty = false; if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; } },
    isDirty: function () { return dirty; },
    state: state,
    _delay: DELAY,
    _states: ['Menyimpan', 'Tersimpan', 'Gagal menyimpan', 'Menunggu koneksi']
  };
})();
