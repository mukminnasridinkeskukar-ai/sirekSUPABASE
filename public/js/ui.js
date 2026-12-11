// ============================================================
// SIREK — UI kit: tabel, paginasi, modal, toast, grafik SVG, states
// ============================================================
(function () {
  const U = window.U;

  const UI = {};

  // ---------- Toast ----------
  UI.toast = function (msg, type = 'success', ms = 3800) {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, ms);
  };
  UI.err = (msg) => UI.toast(msg, 'error', 5200);

  // ---------- Modal ----------
  UI.modal = function (title, bodyHtml, actionsHtml = '') {
    const root = document.getElementById('modal-root');
    const bd = document.createElement('div');
    bd.className = 'modal-backdrop';
    bd.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <h3>${title}</h3><div class="modal-body">${bodyHtml}</div>
      <div class="modal-actions">${actionsHtml || '<button class="btn ghost" data-close>Tutup</button>'}</div>
    </div>`;
    bd.addEventListener('click', (e) => {
      if (e.target === bd || e.target.closest('[data-close]')) bd.remove();
    });
    root.appendChild(bd);
    return bd;
  };
  UI.confirm = function (msg, onYes, yesLabel = 'Ya, lanjutkan') {
    const bd = UI.modal('Konfirmasi', `<p>${U.esc(msg)}</p>`,
      `<button class="btn ghost" data-close>Batal</button>
       <button class="btn primary" data-yes>${U.esc(yesLabel)}</button>`);
    bd.querySelector('[data-yes]').addEventListener('click', () => { bd.remove(); onYes(); });
  };

  // ---------- Loading / empty / error ----------
  UI.loading = (text = 'Memuat data...') => `<div class="loading-box"><div class="spinner"></div>${U.esc(text)}</div>`;
  UI.empty = (title = 'Belum ada data', note = '') => `<div class="empty"><div class="e-icon">📭</div><div><b>${U.esc(title)}</b></div>${note ? `<div class="muted">${U.esc(note)}</div>` : ''}</div>`;
  UI.errorBox = (msg) => `<div class="error-box">${U.esc(msg)}</div>`;

  // ---------- Stat card ----------
  UI.statCard = (label, value, note = '', accent = 'accent-navy') =>
    `<div class="stat-card ${accent}"><div class="sc-label">${U.esc(label)}</div>
     <div class="sc-value">${value}</div>${note ? `<div class="sc-note">${U.esc(note)}</div>` : ''}</div>`;

  // ---------- Tabel + paginasi ----------
  UI.table = function (cols, rows, emptyTitle = 'Belum ada data') {
    if (!rows.length) return UI.empty(emptyTitle);
    return `<div class="table-wrap"><table class="data">
      <thead><tr>${cols.map(c => `<th>${U.esc(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${cols.map(c =>
        `<td${c.cls ? ` class="${c.cls}"` : ''}>${typeof c.render === 'function' ? c.render(r) : U.esc(r[c.key] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  };
  UI.pagination = function (count, page, size, onPage) {
    const pages = Math.max(1, Math.ceil(count / size));
    if (pages <= 1) return '';
    const btn = (p, label, cur = false) =>
      `<button class="btn small ${cur ? 'primary' : 'ghost'}" data-pg="${p}">${label}</button>`;
    let html = `<div class="pagination no-print">
      <span class="pg-info">${count} data — halaman ${page}/${pages}</span>`;
    if (page > 1) html += btn(page - 1, '‹ Sebelumnya');
    html += btn(1, '1', page === 1);
    if (pages > 3 && page > 2) html += '<span class="pg-info">…</span>';
    if (page !== 1 && page !== pages) html += btn(page, String(page), true);
    if (pages > 3 && page < pages - 1) html += '<span class="pg-info">…</span>';
    if (pages > 1) html += btn(pages, String(pages), page === pages);
    if (page < pages) html += btn(page + 1, 'Berikutnya ›');
    html += '</div>';
    setTimeout(() => {
      document.querySelectorAll('.pagination [data-pg]').forEach(b =>
        b.addEventListener('click', () => onPage(Number(b.dataset.pg))));
    }, 0);
    return html;
  };

  // ---------- Form field helpers ----------
  UI.field = (label, inputHtml, hint = '', full = false) =>
    `<div class="field${full ? ' full' : ''}"><label>${U.esc(label)}</label>${inputHtml}${hint ? `<span class="hint">${U.esc(hint)}</span>` : ''}</div>`;
  UI.select = (id, options, value = '', extra = '') =>
    `<select id="${U.esc(id)}" ${extra}>${options.map(o =>
      `<option value="${U.esc(o.value)}" ${String(o.value) === String(value) ? 'selected' : ''}>${U.esc(o.label)}</option>`).join('')}</select>`;
  UI.input = (id, value = '', type = 'text', extra = '') =>
    `<input id="${U.esc(id)}" type="${type}" value="${U.esc(value ?? '')}" ${extra}>`;
  UI.textarea = (id, value = '', extra = '') =>
    `<textarea id="${U.esc(id)}" ${extra}>${U.esc(value ?? '')}</textarea>`;

  // ---------- Grafik ----------
  UI.barChart = function (data, maxOverride = null) {
    // data: [{label, value, color?}]
    if (!data.length) return UI.empty('Belum ada data grafik');
    const max = maxOverride || Math.max(...data.map(d => d.value), 1);
    return `<div>${data.map(d => `
      <div class="bar-row">
        <div>${U.esc(d.label)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, Math.round(100 * d.value / max))}%;${d.color ? `background:${d.color}` : ''}"></div></div>
        <div class="bar-val">${U.fmtNum(d.value, 0)}</div>
      </div>`).join('')}</div>`;
  };
  UI.donut = function (data) {
    // data: [{label, value, color}]
    const total = data.reduce((s, d) => s + d.value, 0);
    if (!total) return UI.empty('Belum ada data grafik');
    let off = 0;
    const segs = data.map(d => {
      const frac = d.value / total;
      const seg = `<circle cx="70" cy="70" r="52" fill="none" stroke="${d.color}" stroke-width="22"
        stroke-dasharray="${(frac * 327).toFixed(1)} ${(327 - frac * 327).toFixed(1)}"
        stroke-dashoffset="${(-off * 327).toFixed(1)}" transform="rotate(-90 70 70)"></circle>`;
      off += frac;
      return seg;
    }).join('');
    return `<div style="display:flex;gap:1.4rem;align-items:center;flex-wrap:wrap">
      <svg width="140" height="140" viewBox="0 0 140 140" role="img">${segs}
        <text x="70" y="74" text-anchor="middle" font-size="20" font-weight="800" fill="#0B2447">${total}</text></svg>
      <div class="chart-legend" style="flex-direction:column">${data.map(d =>
        `<span><i style="background:${d.color}"></i>${U.esc(d.label)}: <b>${d.value}</b></span>`).join('')}</div></div>`;
  };

  // ---------- Tabs ----------
  UI.tabs = function (id, tabs) {
    // tabs: [{key, label}]
    return `<div class="tabs" id="${U.esc(id)}">${tabs.map((t, i) =>
      `<button data-tab="${U.esc(t.key)}" class="${i === 0 ? 'active' : ''}">${U.esc(t.label)}</button>`).join('')}</div>`;
  };
  UI.bindTabs = function (container, onChange) {
    container.querySelectorAll('.tabs button').forEach(b =>
      b.addEventListener('click', () => {
        container.querySelectorAll('.tabs button').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        onChange(b.dataset.tab);
      }));
  };

  // ---------- Timeline progres seleksi ----------
  UI.timeline = function (items) {
    // items: [{label, state: 'done'|'active'|'fail'|'wait', note?}]
    const cls = { done: 'done', active: 'active', fail: 'fail', wait: '' };
    return `<ul class="timeline">${items.map(i => `
      <li class="${cls[i.state] || ''}"><div class="t-dot"></div>
      <div><div style="font-weight:600">${U.esc(i.label)}</div>${i.note ? `<div class="muted" style="font-size:.82rem">${U.esc(i.note)}</div>` : ''}</div></li>`).join('')}</ul>`;
  };

  // ---------- Breadcrumb ----------
  UI.breadcrumb = function (parts) {
    return `<div class="breadcrumb">${parts.map((p, i) =>
      i === parts.length - 1 ? `<b>${U.esc(p)}</b>` : `${U.esc(p)} › `).join('')}</div>`;
  };

  // ---------- Bind helpers ----------
  UI.bindAll = function (root) {
    root.querySelectorAll('[data-action]').forEach(el => {
      const handler = el.__bound;
      if (!handler) return; // dipasang manual oleh view
    });
  };

  window.UI = UI;
})();
