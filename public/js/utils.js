// ============================================================
// SIREK — Utilitas umum (escape, format, ekspor CSV/XLS/PDF, download)
// ============================================================
window.U = {
  /** Escape HTML — WAJIB untuk semua data dinamis (proteksi XSS) */
  esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },

  fmtDate(d) {
    if (!d) return '-';
    const dt = new Date(d);
    if (isNaN(dt)) return String(d);
    return dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  },
  fmtDateTime(d) {
    if (!d) return '-';
    const dt = new Date(d);
    if (isNaN(dt)) return String(d);
    return dt.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  },
  fmtBytes(b) {
    if (b === null || b === undefined) return '-';
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1048576).toFixed(2) + ' MB';
  },
  fmtNum(v, dec = 2) {
    if (v === null || v === undefined || v === '') return '-';
    const n = Number(v);
    if (isNaN(n)) return String(v);
    return n.toLocaleString('id-ID', { maximumFractionDigits: dec, minimumFractionDigits: 0 });
  },

  /** Peta status → label & badge */
  STATUS: {
    draft:            { label: 'Draft',            badge: 'gray' },
    segera_dibuka:    { label: 'Segera Dibuka',    badge: 'info' },
    dibuka:           { label: 'Dibuka',           badge: 'ok' },
    ditutup:          { label: 'Ditutup',          badge: 'warn' },
    dalam_seleksi:    { label: 'Dalam Seleksi',    badge: 'info' },
    selesai:          { label: 'Selesai',          badge: 'teal' },
    diarsipkan:       { label: 'Diarsipkan',       badge: 'gray' },
    submitted:        { label: 'Menunggu Verifikasi', badge: 'info' },
    need_fix:         { label: 'Perlu Perbaikan',  badge: 'warn' },
    verifikasi_ms:    { label: 'MS Administrasi',  badge: 'ok' },
    verifikasi_tms:   { label: 'TMS Administrasi', badge: 'danger' },
    diproses:         { label: 'Diproses',         badge: 'info' },
    final_lulus:      { label: 'LULUS',            badge: 'ok' },
    final_tidak_lulus:{ label: 'Tidak Lulus',      badge: 'danger' },
    final_cadangan:   { label: 'Cadangan',         badge: 'warn' },
    dibatalkan:       { label: 'Dibatalkan',       badge: 'gray' },
    menunggu:         { label: 'Menunggu',         badge: 'gray' },
    sedang_diverifikasi: { label: 'Sedang Diverifikasi', badge: 'info' },
    ms:               { label: 'MS',               badge: 'ok' },
    tms:              { label: 'TMS',              badge: 'danger' },
    perlu_perbaikan:  { label: 'Perlu Perbaikan',  badge: 'warn' },
    menunggu_hasil:   { label: 'Menunggu Hasil',   badge: 'info' },
    perlu_lanjutan:   { label: 'Perlu Pemeriksaan Lanjutan', badge: 'warn' },
    belum_diperiksa:  { label: 'Belum Diperiksa',  badge: 'gray' },
    diundang:         { label: 'Diundang',         badge: 'info' },
    hadir:            { label: 'Hadir',            badge: 'teal' },
    selesai_cbt:      { label: 'Selesai',          badge: 'teal' },
    terhitung:        { label: 'Terhitung',        badge: 'teal' },
    belum_dinilai:    { label: 'Belum Dinilai',    badge: 'warn' },
    lulus:            { label: 'Lulus',            badge: 'ok' },
    tidak_lulus:      { label: 'Tidak Lulus',      badge: 'danger' },
    cadangan:         { label: 'Cadangan',         badge: 'warn' },
    diajukan:         { label: 'Diajukan',         badge: 'info' },
    ditinjau:         { label: 'Ditinjau',         badge: 'info' },
    disetujui:        { label: 'Disetujui',        badge: 'ok' },
    ditolak:          { label: 'Ditolak',          badge: 'danger' },
  },
  st(key) {
    const s = window.U.STATUS[key];
    if (!s) return `<span class="badge gray">${window.U.esc(key)}</span>`;
    return `<span class="badge ${s.badge}">${s.label}</span>`;
  },

  debounce(fn, ms = 300) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  },

  /** Unduh file dari teks (CSV / XLS / HTML print) */
  download(filename, content, mime = 'text/plain') {
    const blob = new Blob(["\uFEFF" + content], { type: mime });
    this.downloadBlob(filename, blob);
  },
  downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  },

  /** rows: array of objects; cols: [{key, label}] */
  toCSV(rows, cols) {
    const esc = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const head = cols.map(c => esc(c.label)).join(';');
    const body = rows.map(r => cols.map(c => esc(typeof c.fmt === 'function' ? c.fmt(r[c.key], r) : r[c.key])).join(';'));
    return [head, ...body].join('\n');
  },
  exportCSV(name, rows, cols) {
    this.download(name + '.csv', this.toCSV(rows, cols), 'text/csv;charset=utf-8');
  },
  exportXLS(name, rows, cols, title) {
    // SpreadsheetML 2003 — terbuka langsung di Excel/LibreOffice tanpa library
    const cell = v => `<Cell><Data ss:Type="String">${this.esc(v === null || v === undefined ? '' : String(v))}</Data></Cell>`;
    const head = cols.map(c => `<Cell ss:StyleID="h"><Data ss:Type="String">${this.esc(c.label)}</Data></Cell>`).join('');
    const body = rows.map(r => '<Row>' + cols.map(c => cell(typeof c.fmt === 'function' ? c.fmt(r[c.key], r) : r[c.key])).join('') + '</Row>').join('');
    const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/></Style></Styles>
<Worksheet ss:Name="${this.esc((title || name).slice(0, 28))}">
<Table><Row>${head}</Row>${body}</Table>
</Worksheet></Workbook>`;
    this.download(name + '.xls', xml, 'application/vnd.ms-excel');
  },

  /** Buka area cetak → pengguna menyimpan sebagai PDF dari dialog print */
  printArea(title, html) {
    let el = document.getElementById('print-area');
    if (!el) { el = document.createElement('div'); el.id = 'print-area'; document.body.appendChild(el); }
    el.innerHTML = html;
    document.title = title;
    window.print();
  },

  readFileText(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = rej;
      r.readAsText(file);
    });
  },
  uid() { return (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2)); },

  /** Parse CSV sederhana (dipisah ; atau ,) → array of array */
  parseCSV(text) {
    const lines = String(text).replace(/\r/g, '').split('\n').filter(l => l.trim());
    return lines.map(line => {
      const out = []; let cur = ''; let q = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') {
          if (q && line[i + 1] === '"') { cur += '"'; i++; }
          else q = !q;
        } else if ((c === ';' || c === ',') && !q) { out.push(cur); cur = ''; }
        else cur += c;
      }
      out.push(cur);
      return out;
    });
  },

  inRange(d, start, end) {
    const t = new Date(d).getTime();
    return (!start || t >= new Date(start).getTime()) && (!end || t <= new Date(end).getTime());
  },
  age(birth) {
    if (!birth) return null;
    const b = new Date(birth), n = new Date();
    let a = n.getFullYear() - b.getFullYear();
    const m = n.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && n.getDate() < b.getDate())) a--;
    return a;
  },
};
