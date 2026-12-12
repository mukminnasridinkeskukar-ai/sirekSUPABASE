// ============================================================
// SIREK v2 — utils.js: utilitas umum (escape XSS, format, ikon SVG
// konsisten, ekspor CSV/Excel/cetak-PDF, unduh berkas).
// ============================================================
(function () {
  const ICONS = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    bell: '<path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5 5h14l3 7v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15v-4M12 15V7M17 15v-7"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17h.01"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  };

  const U = {
    /** Ikon SVG konsisten (stroke currentColor) */
    icon(name, size = 18) {
      const body = ICONS[name] || ICONS.inbox;
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
    },

    /** Escape HTML — WAJIB untuk seluruh data dinamis (proteksi XSS) */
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

    /** Peta status → label & warna badge */
    STATUS: {
      draft: { label: 'Draft', badge: 'gray' },
      terjadwal: { label: 'Terjadwal', badge: 'info' },
      segera_dibuka: { label: 'Segera Dibuka', badge: 'info' },
      dibuka: { label: 'Dibuka', badge: 'ok' },
      ditutup: { label: 'Ditutup', badge: 'warn' },
      dalam_seleksi: { label: 'Seleksi Berlangsung', badge: 'info' },
      selesai: { label: 'Selesai', badge: 'teal' },
      diarsipkan: { label: 'Diarsipkan', badge: 'gray' },
      submitted: { label: 'Menunggu Verifikasi', badge: 'info' },
      need_fix: { label: 'Perlu Perbaikan', badge: 'warn' },
      verifikasi_ms: { label: 'MS Administrasi', badge: 'ok' },
      verifikasi_tms: { label: 'TMS Administrasi', badge: 'danger' },
      diproses: { label: 'Diproses', badge: 'info' },
      final_lulus: { label: 'LULUS', badge: 'ok' },
      final_tidak_lulus: { label: 'Tidak Lulus', badge: 'danger' },
      final_cadangan: { label: 'Cadangan', badge: 'warn' },
      dibatalkan: { label: 'Dibatalkan', badge: 'gray' },
      menunggu: { label: 'Menunggu', badge: 'gray' },
      sedang_diverifikasi: { label: 'Sedang Diverifikasi', badge: 'info' },
      ms: { label: 'MS', badge: 'ok' },
      tms: { label: 'TMS', badge: 'danger' },
      perlu_perbaikan: { label: 'Perlu Perbaikan', badge: 'warn' },
      menunggu_hasil: { label: 'Menunggu Hasil', badge: 'info' },
      perlu_lanjutan: { label: 'Perlu Tindak Lanjut', badge: 'warn' },
      belum_diperiksa: { label: 'Belum Diperiksa', badge: 'gray' },
      diundang: { label: 'Diundang', badge: 'info' },
      hadir: { label: 'Hadir', badge: 'teal' },
      terhitung: { label: 'Terhitung', badge: 'teal' },
      belum_dinilai: { label: 'Belum Dinilai', badge: 'warn' },
      lulus: { label: 'Lulus', badge: 'ok' },
      tidak_lulus: { label: 'Tidak Lulus', badge: 'danger' },
      cadangan: { label: 'Cadangan', badge: 'warn' },
      diajukan: { label: 'Diajukan', badge: 'info' },
      ditinjau: { label: 'Ditinjau', badge: 'info' },
      disetujui: { label: 'Disetujui', badge: 'ok' },
      ditolak: { label: 'Ditolak', badge: 'danger' },
    },
    st(key) {
      const s = U.STATUS[key];
      if (!s) return `<span class="badge gray">${U.esc(key)}</span>`;
      return `<span class="badge ${s.badge}">${s.label}</span>`;
    },

    debounce(fn, ms = 300) {
      let t;
      return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
    },

    download(filename, content, mime = 'text/plain') {
      const blob = new Blob(["\uFEFF" + content], { type: mime });
      U.downloadBlob(filename, blob);
    },
    downloadBlob(filename, blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    },

    /** rows: array objek; cols: [{key,label,fmt?}] */
    toCSV(rows, cols) {
      const esc = (v) => {
        const s = v === null || v === undefined ? '' : String(v);
        return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      };
      const head = cols.map(c => esc(c.label)).join(';');
      const body = rows.map(r => cols.map(c => esc(typeof c.fmt === 'function' ? c.fmt(r[c.key], r) : r[c.key])).join(';'));
      return [head, ...body].join('\n');
    },
    exportCSV(name, rows, cols) { U.download(name + '.csv', U.toCSV(rows, cols), 'text/csv;charset=utf-8'); },
    /** Excel tanpa library: SpreadsheetML 2003 (terbuka di Excel/LibreOffice) */
    exportXLS(name, rows, cols, title) {
      const cell = v => `<Cell><Data ss:Type="String">${U.esc(v === null || v === undefined ? '' : String(v))}</Data></Cell>`;
      const head = cols.map(c => `<Cell ss:StyleID="h"><Data ss:Type="String">${U.esc(c.label)}</Data></Cell>`).join('');
      const body = rows.map(r => '<Row>' + cols.map(c => cell(typeof c.fmt === 'function' ? c.fmt(r[c.key], r) : r[c.key])).join('') + '</Row>').join('');
      const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/></Style></Styles>
<Worksheet ss:Name="${U.esc((title || name).slice(0, 28))}"><Table><Row>${head}</Row>${body}</Table></Worksheet></Workbook>`;
      U.download(name + '.xls', xml, 'application/vnd.ms-excel');
    },
    /** Cetak → pengguna menyimpan sebagai PDF dari dialog cetak */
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

    /** Parse CSV sederhana (; atau ,) → array of array */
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

    age(birth) {
      if (!birth) return null;
      const b = new Date(birth), n = new Date();
      let a = n.getFullYear() - b.getFullYear();
      const m = n.getMonth() - b.getMonth();
      if (m < 0 || (m === 0 && n.getDate() < b.getDate())) a--;
      return a;
    },

    /** Pesan error ramah pengguna — tanpa detail teknis sensitif */
    friendlyError(e) {
      const m = String(e && e.message || e);
      if (/Failed to fetch|NetworkError|load failed/i.test(m)) return 'Koneksi ke server gagal. Periksa internet Anda lalu coba lagi.';
      if (/JWT|session|401/i.test(m)) return 'Sesi berakhir. Silakan masuk kembali.';
      if (/row-level security|42501/i.test(m)) return 'Anda tidak memiliki izin untuk tindakan ini.';
      if (/duplicate key/i.test(m)) return 'Data sudah ada / duplikat tidak diizinkan.';
      if (/check constraint/i.test(m)) return 'Data tidak memenuhi ketentuan yang berlaku.';
      return m.length > 200 ? 'Terjadi kesalahan. Coba lagi atau hubungi panitia.' : m;
    },
  };

  window.U = U;
})();
