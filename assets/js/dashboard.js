// ============================================================
// SIREK v2 — dashboard.js: dashboard per peran
// (superadmin, tim rekrutmen/operator, pelamar).
// ============================================================
(function () {
  const U = window.U, UI = window.UI;
  const STAGES = [
    { code: 'administrasi', label: 'Verifikasi Administrasi' },
    { code: 'cbt', label: 'Uji Kompetensi (CBT)' },
    { code: 'skill', label: 'Tes Skill' },
    { code: 'wawancara', label: 'Wawancara' },
    { code: 'kesehatan', label: 'Tes Kesehatan' },
    { code: 'hasil', label: 'Hasil Akhir' },
  ];

  const Dash = {};

  // ---------- Superadmin ----------
  Dash.admin = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsAll();
    const sel = document.getElementById('adm-period-sel');
    const periodId = sel ? sel.value : '';
    const stats = await DB.adminStats(periodId || null);
    const unitData = Object.entries(stats.byUnit).map(([label, value]) => ({ label, value, color: '#19376D' }));
    const profData = Object.entries(stats.byProfession).map(([label, value]) => ({ label, value, color: '#0E7C7B' }));
    const statusColors = { draft: '#94A3B8', submitted: '#2563EB', need_fix: '#F59E0B', verifikasi_ms: '#16A34A', verifikasi_tms: '#DC2626', diproses: '#0EA5E9', final_lulus: '#15803D', final_cadangan: '#D97706', final_tidak_lulus: '#DC2626', dibatalkan: '#64748B' };
    const statusData = Object.entries(stats.byStatus).map(([k, v]) => ({ label: U.STATUS[k]?.label || k, value: v, color: statusColors[k] || '#94A3B8' }));
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Dashboard'])}
      <div class="filters no-print">
        ${UI.field('Filter periode', UI.select('adm-period-sel2', [{ value: '', label: 'Semua periode' }, ...periods.map(p => ({ value: p.id, label: p.name }))], periodId))}
      </div>
      <div class="grid cols-4">
        ${UI.statCard('Total Pelamar', stats.applicants, '', 'accent-teal')}
        ${UI.statCard('Total Pengajuan', stats.applications, '', 'accent-navy')}
        ${UI.statCard('Dokumen Terunggah', stats.documents, U.fmtBytes(stats.storageBytes), 'accent-ok')}
        ${UI.statCard('MS Administrasi', (stats.byStatus.verifikasi_ms || 0), 'TMS: ' + (stats.byStatus.verifikasi_tms || 0), 'accent-warn')}
      </div>
      <div class="grid cols-2">
        <div class="card"><h3>Pelamar per Unit Pelayanan</h3>${UI.barChart(unitData)}</div>
        <div class="card"><h3>Status Pengajuan</h3>${UI.donut(statusData)}</div>
      </div>
      <div class="grid cols-2">
        <div class="card"><h3>Pelamar per Profesi</h3>${UI.barChart(profData)}</div>
        <div class="card"><h3>Progres Seleksi</h3>
          <div class="grid cols-2">
            ${UI.statCard('Peserta CBT', (stats.byStatus.diproses || 0), 'diproses', 'accent-navy')}
            ${UI.statCard('Lulus Akhir', (stats.byStatus.final_lulus || 0), '', 'accent-ok')}
            ${UI.statCard('Cadangan', (stats.byStatus.final_cadangan || 0), '', 'accent-warn')}
            ${UI.statCard('Tidak Lulus', (stats.byStatus.final_tidak_lulus || 0), '', 'accent-navy')}
          </div></div>
      </div>`;
    const sel2 = document.getElementById('adm-period-sel2');
    if (sel2) sel2.addEventListener('change', () => Dash.admin(c));
  };

  // ---------- Tim rekrutmen / operator ----------
  Dash.recruiter = async function (c) {
    c.innerHTML = UI.loading();
    const { rows: apps, count } = await DB.listApplications({}, 1);
    const countBy = (st) => apps.filter(a => a.status === st).length;
    const pending = countBy('submitted') + countBy('need_fix');
    c.innerHTML = `
      ${UI.breadcrumb(['Tim Rekrutmen', 'Dashboard'])}
      <div class="grid cols-4">
        ${UI.statCard('Lamaran Terlihat', count, 'sesuai penugasan Anda', 'accent-teal')}
        ${UI.statCard('Menunggu Verifikasi', pending, '', 'accent-warn')}
        ${UI.statCard('MS', countBy('verifikasi_ms'), '', 'accent-ok')}
        ${UI.statCard('TMS', countBy('verifikasi_tms'), '', 'accent-navy')}
      </div>
      <div class="card"><h3>Tugas Verifikasi Terbaru</h3>
      ${apps.length ? UI.table([
        { label: 'Pelamar', render: r => `<b>${U.esc(r.applicants?.full_name || '-')}</b><br><small class="muted">NIK ${U.esc(r.applicants?.nik || '-')}</small>` },
        { label: 'Formasi', render: r => U.esc(r.job_vacancies?.formation_name || '-') },
        { label: 'Unit', render: r => U.esc(r.job_vacancies?.healthcare_units?.name || '-') },
        { label: 'Status', render: r => U.st(r.status) },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/rec/verifikasi/${U.esc(r.id)}">Verifikasi</a>` },
      ], apps.slice(0, 6)) : UI.empty('Belum ada lamaran sesuai penugasan')}
      </div>
      <div class="card"><h3>Jadwal Seleksi Terbit</h3>
        ${(await DB.listSchedules(null).catch(() => [])).slice(0, 4).map(s =>
          `<div class="doc-item"><div class="d-info"><b>${U.esc(s.title)}</b>
            <div class="muted" style="font-size:.82rem">${U.fmtDateTime(s.start_at)} · ${U.esc(s.location || '')}</div></div></div>`).join('') || UI.empty('Belum ada jadwal')}
      </div>`;
  };

  // ---------- Pelamar ----------
  Dash.applicant = async function (c) {
    c.innerHTML = UI.loading();
    const apps = await DB.myApplications();
    const applicant = await DB.getMyApplicant();
    if (!applicant) { Router.go('app/profil'); return; }
    const active = apps.filter(a => a.status !== 'dibatalkan');
    const c1 = active[0];
    let timelineHtml = UI.empty('Belum ada pengajuan lamaran', 'Pilih lowongan pada menu Lowongan & Daftar');
    if (c1) {
      const map = { draft: 0, submitted: 0, need_fix: 0, verifikasi_ms: 1, verifikasi_tms: -1, diproses: 2 };
      const stageIdx = c1.status.startsWith('final') ? 5 : (map[c1.status] === 1 ? 2 : map[c1.status] === -1 ? -1 : map[c1.status] ?? 0);
      timelineHtml = UI.timeline(STAGES.map((s, i) => {
        let state = 'wait';
        if (stageIdx === -1 && i <= 0) state = 'fail';
        else if (i < stageIdx) state = 'done';
        else if (i === stageIdx) state = 'active';
        if (i === 5 && c1.status.startsWith('final')) state = c1.status === 'final_lulus' ? 'done' : 'fail';
        return { label: s.label, state };
      }));
    }
    const notifs = (await DB.listMyNotifications()).slice(0, 4);
    const unread = (await DB.listMyNotifications()).filter(n => !n.is_read).length;
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Dashboard'])}
      <div class="grid cols-4">
        ${UI.statCard('Lamaran Aktif', active.length, apps.length + ' total pengajuan', 'accent-teal')}
        ${UI.statCard('Status Terkini', c1 ? U.esc(c1.job_vacancies?.formation_name || '-') : '-', c1 ? U.esc(c1.job_vacancies?.healthcare_units?.name || '') : '', 'accent-navy')}
        ${UI.statCard('Kelengkapan Identitas', applicant.nik ? 'Lengkap' : 'Belum', applicant.nik ? 'NIK terisi' : 'Lengkapi NIK di profil', applicant.nik ? 'accent-ok' : 'accent-warn')}
        ${UI.statCard('Notifikasi Baru', unread, '', 'accent-warn')}
      </div>
      <div class="grid cols-2">
        <div class="card"><h3>Progres Seleksi</h3>${timelineHtml}</div>
        <div class="card"><h3>Notifikasi Terbaru</h3>
          ${notifs.length ? notifs.map(n => `<div class="doc-item"><div class="d-info">
            <b style="font-size:.9rem">${U.esc(n.title)}</b>
            <div class="muted" style="font-size:.82rem">${U.esc((n.body || '').slice(0, 120))}</div>
            <div class="muted" style="font-size:.72rem">${U.fmtDateTime(n.created_at)}</div></div></div>`).join('') :
          UI.empty('Belum ada notifikasi')}
          <a href="#/app/notifikasi">Semua notifikasi →</a></div>
      </div>
      <div class="card"><h3>Lamaran Saya</h3>
        ${active.length ? UI.table([
          { label: 'Formasi', render: r => `<b>${U.esc(r.job_vacancies?.formation_name || '-')}</b><br><small class="muted">${U.esc(r.job_vacancies?.healthcare_units?.name || '')}</small>` },
          { label: 'Diajukan', render: r => U.fmtDateTime(r.submitted_at) },
          { label: 'Status', render: r => U.st(r.status) },
          { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small ghost" href="#/app/lamaran-detail/${U.esc(r.id)}">Detail</a>` },
        ], active) : UI.empty('Belum ada lamaran', 'Kunjungi menu Lowongan & Daftar untuk memulai')}
      </div>`;
  };

  Dash.register = function (R) {
    R.add('admin/dashboard', Dash.admin);
    R.add('rec/dashboard', Dash.recruiter);
    R.add('app/dashboard', Dash.applicant);
  };

  window.Views = window.Views || {};
  window.Views.Dashboard = Dash;
})();
