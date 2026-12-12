// ============================================================
// SIREK v2 — verification.js: verifikasi administrasi
// (daftar + detail + penetapan MS/TMS + riwayat). Dipakai
// operator & superadmin; akses dibatasi RLS per penugasan.
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Ver = {};
  Ver.filters = () => ({
    periodId: sessionStorage.getItem('v2-f-period') || '',
    unitId: sessionStorage.getItem('v2-f-unit') || '',
    search: sessionStorage.getItem('v2-f-search') || '',
    status: sessionStorage.getItem('v2-f-status') || '',
  });

  // ---------- Daftar verifikasi ----------
  Ver.list = async function (c, params, page = 1) {
    c.innerHTML = UI.loading();
    const f = Ver.filters();
    const [periods, units] = await Promise.all([DB.listPeriodsAll(), DB.listUnits()]);
    c.innerHTML = `
      ${UI.breadcrumb(['Seleksi', 'Verifikasi Berkas'])}
      <div class="card">
        <div class="filters">
          ${UI.field('Periode', UI.select('v-f-period', [{ value: '', label: 'Semua periode' }, ...periods.map(p => ({ value: p.id, label: p.name + ' ' + p.year }))], f.periodId))}
          ${UI.field('Unit', UI.select('v-f-unit', [{ value: '', label: 'Semua unit' }, ...units.map(u => ({ value: u.id, label: u.name }))], f.unitId))}
          ${UI.field('Status', UI.select('v-f-status', [{ value: '', label: 'Semua status' }, ...Object.entries({ submitted: 'Menunggu Verifikasi', need_fix: 'Perlu Perbaikan', verifikasi_ms: 'MS', verifikasi_tms: 'TMS' }).map(([v, l]) => ({ value: v, label: l }))], f.status))}
          ${UI.field('Cari (nama/NIK)', UI.input('v-f-search', f.search, 'text'))}
        </div>
        <div class="btn-row" style="margin-bottom:.6rem">
          <button class="btn small ghost" id="btn-export-ver">${U.icon('download', 14)} Ekspor CSV</button>
          <button class="btn small ghost" id="btn-ba-ver">Cetak Berita Acara</button>
        </div>
        <div id="verif-table">${UI.loading()}</div>
        <div id="verif-page"></div>
      </div>`;
    const bindFilters = () => {
      ['v-f-period', 'v-f-unit', 'v-f-status'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', () => {
          sessionStorage.setItem('v2-f-' + id.replace('v-f-', ''), el.value);
          Ver.list(c, params, 1);
        });
      });
      const s = document.getElementById('v-f-search');
      if (s) s.addEventListener('input', U.debounce(() => {
        sessionStorage.setItem('v2-f-search', s.value);
        Ver.list(c, params, 1);
      }, 400));
    };
    bindFilters();

    const load = async (page) => {
      const f2 = Ver.filters();
      const { rows, count } = await DB.listApplications({
        periodId: f2.periodId, unitId: f2.unitId, search: f2.search, status: f2.status,
      }, page);
      document.getElementById('verif-table').innerHTML = rows.length ? UI.table([
        { label: 'Pelamar', render: r => `<b>${U.esc(r.applicants?.full_name || '-')}</b><br><small class="muted">NIK ${U.esc(r.applicants?.nik || '-')}</small>` },
        { label: 'Formasi / Unit', render: r => `${U.esc(r.job_vacancies?.formation_name || '-')}<br><small class="muted">${U.esc(r.job_vacancies?.healthcare_units?.name || '')}</small>` },
        { label: 'Diajukan', render: r => U.fmtDateTime(r.submitted_at) },
        { label: 'Verifikasi', render: r => U.st(r.verification_results?.status || 'menunggu') },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/rec/verifikasi/${U.esc(r.id)}">Periksa</a>` },
      ], rows) : UI.empty('Tidak ada data sesuai filter');
      document.getElementById('verif-page').innerHTML = UI.pagination(count, page, window.SIREK_CONFIG.TABLE_PAGE_SIZE, p => Ver.list(c, params, p));
    };
    await load(page);

    document.getElementById('btn-export-ver').addEventListener('click', async () => {
      const all = [];
      for (let p = 1; p <= 30; p++) {
        const f2 = Ver.filters();
        const r = await DB.listApplications({ periodId: f2.periodId, unitId: f2.unitId, search: f2.search, status: f2.status }, p);
        all.push(...r.rows);
        if (all.length >= r.count) break;
      }
      U.exportCSV('verifikasi-berkas', all.map(r => ({
        nama: r.applicants?.full_name, nik: r.applicants?.nik, formasi: r.job_vacancies?.formation_name,
        unit: r.job_vacancies?.healthcare_units?.name, status: r.status,
        verifikasi: r.verification_results?.status || 'menunggu',
      })), [
        { key: 'nama', label: 'Nama' }, { key: 'nik', label: 'NIK' }, { key: 'formasi', label: 'Formasi' },
        { key: 'unit', label: 'Unit' }, { key: 'status', label: 'Status' }, { key: 'verifikasi', label: 'Verifikasi' },
      ]);
    });
    document.getElementById('btn-ba-ver').addEventListener('click', () => Views.Reports.printVerificationBA());
  };

  // ---------- Detail verifikasi ----------
  Ver.detail = async function (c, params) {
    c.innerHTML = UI.loading();
    let d;
    try { d = await DB.getApplicationDetail(params.id); }
    catch (e) { c.innerHTML = `<div class="card">${UI.errorBox(U.friendlyError(e))}</div>`; return; }
    const a = d.application;
    const vf = d.verification || { status: 'menunggu', checklist: {}, notes: '' };
    c.innerHTML = `
      ${UI.breadcrumb(['Seleksi', 'Verifikasi', U.esc(a.applicants?.full_name || '')])}
      <div class="card"><h2>Identitas Pelamar</h2>
        <div class="grid cols-3">
          ${UI.statCard('Nama', U.esc(a.applicants?.full_name || '-'), 'NIK ' + U.esc(a.applicants?.nik || '-'))}
          ${UI.statCard('Formasi', U.esc(a.job_vacancies?.formation_name || '-'), U.esc(a.job_vacancies?.healthcare_units?.name || ''))}
          ${UI.statCard('Status Lamaran', U.esc(U.STATUS[a.status]?.label || a.status), 'Diajukan ' + U.fmtDateTime(a.submitted_at))}
        </div>
        <h3>Pendidikan</h3>${d.educations.length ? d.educations.map(e => `<p class="muted">• ${U.esc(e.level.toUpperCase())} ${U.esc(e.institution)} — ${U.esc(e.major || '')} (${e.start_year || '?'}–${e.end_year || '?'}, IPK ${U.fmtNum(e.gpa)})</p>`).join('') : '<p class="muted">Tidak ada.</p>'}
        <h3>Pengalaman</h3>${d.experiences.length ? d.experiences.map(e => `<p class="muted">• ${U.esc(e.position)} di ${U.esc(e.employer)} (${U.fmtDate(e.start_date)}–${e.end_date ? U.fmtDate(e.end_date) : 'sekarang'})</p>`).join('') : '<p class="muted">Tidak ada.</p>'}
        <h3>STR / Sertifikasi</h3>${d.certifications.length ? d.certifications.map(e => `<p class="muted">• ${U.esc(e.kind)} ${U.esc(e.number || '')} — ${U.esc(e.issuer || '')} ${e.expires_date ? '(s.d. ' + U.fmtDate(e.expires_date) + ')' : ''}</p>`).join('') : '<p class="muted">Tidak ada.</p>'}
      </div>
      <div class="card"><h2>Dokumen &amp; Checklist</h2>
        ${d.documents.length ? d.documents.map(doc => `<div class="doc-item">
          <div class="d-info"><b>${U.esc(doc.document_types?.name || doc.document_type_id)}</b>
            <div class="muted" style="font-size:.8rem">${U.esc(doc.file_name)} · ${U.fmtBytes(doc.size_bytes)} · v${doc.version || 1}</div></div>
          <div class="d-actions">
            ${U.st(doc.status)}
            <button class="btn small ghost" data-doc="${U.esc(doc.id)}">${U.icon('eye', 14)} Pratinjau</button>
            <button class="btn small warn" data-bad="${U.esc(doc.id)}">Perlu Perbaikan</button>
            <button class="btn small teal" data-good="${U.esc(doc.id)}">Valid</button>
          </div></div>`).join('') : UI.empty('Belum ada dokumen diunggah')}
      </div>
      <div class="card"><h2>Penetapan Hasil Verifikasi</h2>
        <div class="form-grid">
          ${UI.field('Status', UI.select('v-status', [
            { value: 'sedang_diverifikasi', label: 'Sedang Diverifikasi' },
            { value: 'perlu_perbaikan', label: 'Perlu Perbaikan' },
            { value: 'ms', label: 'Memenuhi Syarat (MS)' },
            { value: 'tms', label: 'Tidak Memenuhi Syarat (TMS)' },
          ], vf.status === 'menunggu' ? 'sedang_diverifikasi' : vf.status))}
          ${UI.field('Catatan verifikator', UI.textarea('v-notes', vf.notes || ''))}
        </div>
        <div class="btn-row" style="margin-top:.8rem">
          <button class="btn primary" id="btn-save-verif">Simpan Penetapan</button>
        </div>
        <h3>Riwayat Verifikasi</h3>
        ${d.verification_logs.length ? UI.table([
          { label: 'Waktu', render: r => U.fmtDateTime(r.created_at) },
          { label: 'Aksi', render: r => U.esc(r.action) },
          { label: 'Dari → Ke', render: r => `${U.esc(r.from_status || '-')} → ${U.esc(r.to_status || '-')}` },
          { label: 'Catatan', render: r => U.esc(r.note || '-') },
        ], d.verification_logs) : '<p class="muted">Belum ada riwayat.</p>'}
      </div>`;

    const rerender = () => Ver.detail(c, params);
    Views.Documents.bindStaff(c, rerender);
    document.getElementById('btn-save-verif').addEventListener('click', () => {
      const status = document.getElementById('v-status').value;
      const notes = document.getElementById('v-notes').value.trim();
      UI.confirm(`Tetapkan status verifikasi: ${U.STATUS[status]?.label || status}? Tindakan ini terekam audit dan peserta akan dinotifikasi.`,
        async () => {
          try {
            await DB.saveVerification({ application_id: a.id, status, notes });
            await DB.logActivity('verifikasi', 'verification_results', a.id, { status });
            UI.toast('Penetapan tersimpan & peserta dinotifikasi.');
            rerender();
          } catch (e) { UI.err(U.friendlyError(e)); }
        }, 'Tetapkan');
    });
  };

  Ver.register = function (R) {
    R.add('rec/verifikasi', Ver.list);
    R.add('rec/verifikasi/:id', Ver.detail);
    R.add('admin/verifikasi', Ver.list);
    R.add('admin/verifikasi/:id', Ver.detail);
  };

  window.Views = window.Views || {};
  window.Views.Verification = Ver;
})();
