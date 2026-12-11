// ============================================================
// SIREK — Modul superadmin: manajemen penuh platform
// ============================================================
(function () {
  const U = window.U, UI = window.UI;
  const App = () => window.App;
  const Adm = {};

  // ============ DASHBOARD ============
  Adm.dashboard = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsAll();
    const pSel = document.getElementById('adm-period-sel');
    const periodId = pSel ? pSel.value : '';
    const stats = await DB.adminStats(periodId || null);
    const unitData = Object.entries(stats.byUnit).map(([label, value]) => ({ label, value, color: '#19376D' }));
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
        <div class="card"><h3>Pelamar per Unit Kerja</h3>${UI.barChart(unitData)}</div>
        <div class="card"><h3>Status Pengajuan</h3>${UI.donut(statusData)}</div>
      </div>
      <div class="card"><h3>Progres Seleksi</h3>
        <div class="grid cols-4">
          ${UI.statCard('Peserta CBT', (stats.byStatus.diproses || 0), 'diproses', 'accent-navy')}
          ${UI.statCard('Lulus Akhir', (stats.byStatus.final_lulus || 0), '', 'accent-ok')}
          ${UI.statCard('Cadangan', (stats.byStatus.final_cadangan || 0), '', 'accent-warn')}
          ${UI.statCard('Tidak Lulus', (stats.byStatus.final_tidak_lulus || 0), '', 'accent-navy')}
        </div></div>`;
    const sel = document.getElementById('adm-period-sel2');
    if (sel) sel.addEventListener('change', () => Adm.dashboard(c));
  };

  // ============ MASTER: PERIODE ============
  Adm.periode = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsAll();
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Periode Rekrutmen'])}
      <div class="card"><h2>Periode Rekrutmen</h2>
      ${UI.table([
        { label: 'Periode', render: r => `<b>${U.esc(r.name)}</b> ${r.year}<br><small class="muted">${U.fmtDateTime(r.open_at)} → ${U.fmtDateTime(r.close_at)}</small>` },
        { label: 'Status', render: r => U.st(r.status) },
        { label: 'Aksi', cls: 'actions', render: r => `
          <button class="btn small ghost" data-edit="${U.esc(r.id)}">Ubah</button>
          <button class="btn small teal" data-status="${U.esc(r.id)}">Status</button>
          <button class="btn small danger" data-arch="${U.esc(r.id)}">Arsipkan</button>` },
      ], periods)}
      <h3>Buat Periode Baru</h3>
      <div class="form-grid">
        ${UI.field('Nama periode', UI.input('p-name'))}
        ${UI.field('Tahun', UI.input('p-year', '2026', 'number', 'min="2000" max="2100"'))}
        ${UI.field('Dibuka', UI.input('p-open', '', 'datetime-local'))}
        ${UI.field('Ditutup', UI.input('p-close', '', 'datetime-local'))}
        ${UI.field('Deskripsi', UI.textarea('p-desc'), '', true)}
      </div>
      <button class="btn primary" id="btn-add-period" style="margin-top:.6rem">Simpan Periode</button></div>`;
    const changeStatus = (id, cur) => {
      const opts = ['draft', 'segera_dibuka', 'dibuka', 'ditutup', 'dalam_seleksi', 'selesai', 'diarsipkan'];
      const bd = UI.modal('Ubah status periode', UI.select('m-status', opts.map(o => ({ value: o, label: U.STATUS[o]?.label || o })), cur),
        '<button class="btn ghost" data-close>Batal</button><button class="btn primary" data-ok>Simpan</button>');
      bd.querySelector('[data-ok]').addEventListener('click', async () => {
        try {
          await DB.backend.update('recruitment_periods', id, { status: bd.querySelector('#m-status').value });
          UI.toast('Status periode diubah (terekam audit).'); bd.remove(); Adm.periode(c);
        } catch (e) { UI.err(e.message); }
      });
    };
    c.querySelectorAll('[data-status]').forEach(b => b.addEventListener('click', () => {
      const p = periods.find(x => x.id === b.dataset.status); changeStatus(p.id, p.status);
    }));
    c.querySelectorAll('[data-arch]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Arsipkan periode ini?', async () => {
        await DB.backend.update('recruitment_periods', b.dataset.arch, { status: 'diarsipkan' });
        Adm.periode(c);
      }, 'Arsipkan')));
    c.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => {
      const p = periods.find(x => x.id === b.dataset.edit);
      const bd = UI.modal('Ubah Periode', `<div class="form-grid">
        ${UI.field('Nama', UI.input('m-name', p.name))}
        ${UI.field('Tahun', UI.input('m-year', p.year, 'number'))}
        ${UI.field('Dibuka', UI.input('m-open', (p.open_at || '').slice(0, 16), 'datetime-local'))}
        ${UI.field('Ditutup', UI.input('m-close', (p.close_at || '').slice(0, 16), 'datetime-local'))}
        ${UI.field('Deskripsi', UI.textarea('m-desc', p.description || ''))}
      </div>`, '<button class="btn ghost" data-close>Batal</button><button class="btn primary" data-ok>Simpan</button>');
      bd.querySelector('[data-ok]').addEventListener('click', async () => {
        try {
          const E = id => bd.querySelector('#' + id);
          await DB.backend.update('recruitment_periods', p.id, {
            name: E('m-name').value.trim(), year: +E('m-year').value, description: E('m-desc').value.trim(),
            open_at: E('m-open').value ? new Date(E('m-open').value).toISOString() : p.open_at,
            close_at: E('m-close').value ? new Date(E('m-close').value).toISOString() : p.close_at,
          });
          UI.toast('Periode diperbarui.'); bd.remove(); Adm.periode(c);
        } catch (e) { UI.err(e.message); }
      });
    }));
    document.getElementById('btn-add-period').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      const open = E('p-open').value ? new Date(E('p-open').value).toISOString() : null;
      const close = E('p-close').value ? new Date(E('p-close').value).toISOString() : null;
      if (!E('p-name').value.trim()) return UI.err('Nama periode wajib diisi.');
      if (!open || !close || new Date(close) <= new Date(open)) return UI.err('Tanggal penutupan harus setelah pembukaan.');
      try {
        await DB.backend.insert('recruitment_periods', {
          name: E('p-name').value.trim(), year: +E('p-year').value || new Date().getFullYear(),
          open_at: open, close_at: close, description: E('p-desc').value.trim(), status: 'draft',
        });
        await DB.logActivity('buat_periode', 'recruitment_periods');
        UI.toast('Periode dibuat (draft).'); Adm.periode(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  // ============ MASTER: UNIT & PROFESI ============
  Adm.unit = async function (c) {
    c.innerHTML = UI.loading();
    const units = await DB.listUnits();
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Unit Kerja'])}
      <div class="card"><h2>Unit Kerja</h2>
      ${UI.table([
        { label: 'Nama', render: r => `<b>${U.esc(r.name)}</b> <small class="muted">(${U.esc(r.code)})</small><br><small class="muted">${U.esc(r.address || '')}</small>` },
        { label: 'Tipe', render: r => U.esc(r.type) },
        { label: 'Aktif', render: r => r.is_active ? '<span class="badge ok">Aktif</span>' : '<span class="badge gray">Nonaktif</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `<button class="btn small ghost" data-toggle="${U.esc(r.id)}" data-v="${r.is_active ? 0 : 1}">${r.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>` },
      ], units)}
      <h3>Tambah Unit</h3>
      <div class="form-grid">
        ${UI.field('Nama', UI.input('u-name'))}${UI.field('Kode', UI.input('u-code'))}
        ${UI.field('Tipe', UI.select('u-type', [['dinas','Dinas'],['puskesmas','Puskesmas'],['rumah_sakit','Rumah Sakit'],['laboratorium','Laboratorium'],['bank_darah','Bank Darah'],['lainnya','Lainnya']].map(([v,l]) => ({ value: v, label: l }))))}
        ${UI.field('Alamat', UI.input('u-addr'))}
      </div>
      <button class="btn primary small" id="btn-add-unit" style="margin-top:.5rem">Simpan</button></div>`;
    c.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', async () => {
      await DB.backend.update('healthcare_units', b.dataset.toggle, { is_active: b.dataset.v === '1' });
      Adm.unit(c);
    }));
    document.getElementById('btn-add-unit').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.backend.insert('healthcare_units', { name: E('u-name').value.trim(), code: E('u-code').value.trim(), type: E('u-type').value, address: E('u-addr').value.trim() });
        UI.toast('Unit tersimpan.'); Adm.unit(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  Adm.profesi = async function (c) {
    c.innerHTML = UI.loading();
    const profs = await DB.listProfessions();
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Profesi'])}
      <div class="card"><h2>Profesi Kesehatan</h2>
      ${UI.table([
        { label: 'Nama', render: r => `<b>${U.esc(r.name)}</b> <small class="muted">(${U.esc(r.code)})</small>` },
        { label: 'Wajib STR', render: r => r.requires_str ? '<span class="badge danger">Ya</span>' : '<span class="badge gray">Tidak</span>' },
        { label: 'Aktif', render: r => r.is_active ? '<span class="badge ok">Aktif</span>' : '<span class="badge gray">Nonaktif</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `<button class="btn small ghost" data-toggle="${U.esc(r.id)}" data-v="${r.is_active ? 0 : 1}">${r.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>` },
      ], profs)}
      <h3>Tambah Profesi</h3>
      <div class="form-grid">
        ${UI.field('Nama', UI.input('pr-name'))}${UI.field('Kode', UI.input('pr-code'))}
        ${UI.field('Wajib STR', UI.select('pr-str', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }]))}
      </div>
      <button class="btn primary small" id="btn-add-pr" style="margin-top:.5rem">Simpan</button></div>`;
    c.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', async () => {
      await DB.backend.update('healthcare_professions', b.dataset.toggle, { is_active: b.dataset.v === '1' });
      Adm.profesi(c);
    }));
    document.getElementById('btn-add-pr').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.backend.insert('healthcare_professions', { name: E('pr-name').value.trim(), code: E('pr-code').value.trim(), requires_str: E('pr-str').value === 'true' });
        UI.toast('Profesi tersimpan.'); Adm.profesi(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  // ============ MASTER: LOWONGAN ============
  Adm.lowongan = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, units, profs, vacancies] = await Promise.all([DB.listPeriodsAll(), DB.listUnits(), DB.listProfessions(), DB.listVacancies(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Lowongan & Formasi'])}
      <div class="card"><h2>Lowongan / Formasi</h2>
      ${UI.table([
        { label: 'Formasi', render: r => `<b>${U.esc(r.formation_name)}</b><br><small class="muted">${U.esc(r.healthcare_professions?.name || '')}</small>` },
        { label: 'Unit', render: r => U.esc(r.healthcare_units?.name || '') },
        { label: 'Kuota', render: r => `${r.quota}${r.reserve_quota ? ' + ' + r.reserve_quota : ''}` },
        { label: 'Status', render: r => U.esc(r.status) },
        { label: 'Aksi', cls: 'actions', render: r => `
          <button class="btn small ghost" data-st="${U.esc(r.id)}" data-cur="${U.esc(r.status)}">Status</button>
          <a class="btn small ghost" href="#/admin/lowongan/${U.esc(r.id)}">Persyaratan</a>` },
      ], vacancies)}
      <h3>Tambah Lowongan</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('v-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Unit', UI.select('v-unit', units.map(u => ({ value: u.id, label: u.name }))))}
        ${UI.field('Profesi', UI.select('v-prof', profs.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Nama Formasi', UI.input('v-name'))}
        ${UI.field('Kuota', UI.input('v-quota', '1', 'number', 'min="1"'))}
        ${UI.field('Kuota Cadangan', UI.input('v-res', '0', 'number', 'min="0"'))}
        ${UI.field('Kualifikasi', UI.textarea('v-qual'), '', true)}
        ${UI.field('Deskripsi Tugas', UI.textarea('v-desc'), '', true)}
      </div>
      <button class="btn primary" id="btn-add-vac" style="margin-top:.6rem">Simpan Lowongan</button></div>`;
    c.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => {
      const bd = UI.modal('Status lowongan', UI.select('m-vst', [['draft', 'Draft'], ['aktif', 'Aktif'], ['ditutup', 'Ditutup']].map(([v, l]) => ({ value: v, label: l })), b.dataset.cur),
        '<button class="btn ghost" data-close>Batal</button><button class="btn primary" data-ok>Simpan</button>');
      bd.querySelector('[data-ok]').addEventListener('click', async () => {
        try { await DB.backend.update('job_vacancies', b.dataset.st, { status: bd.querySelector('#m-vst').value }); UI.toast('Status diubah.'); bd.remove(); Adm.lowongan(c); }
        catch (e) { UI.err(e.message); }
      });
    }));
    document.getElementById('btn-add-vac').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.backend.insert('job_vacancies', {
          period_id: E('v-period').value, unit_id: E('v-unit').value, profession_id: E('v-prof').value,
          formation_name: E('v-name').value.trim(), quota: +E('v-quota').value || 1, reserve_quota: +E('v-res').value || 0,
          qualification: E('v-qual').value.trim(), job_desc: E('v-desc').value.trim(), status: 'draft',
        });
        await DB.logActivity('buat_lowongan', 'job_vacancies');
        UI.toast('Lowongan dibuat.'); Adm.lowongan(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  Adm.lowonganPersyaratan = async function (c, params) {
    c.innerHTML = UI.loading();
    const [v, reqs] = await Promise.all([DB.getVacancy(params.id), DB.getRequirements(params.id)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Lowongan', 'Persyaratan'])}
      <div class="card"><h2>Persyaratan — ${U.esc(v?.formation_name || '')}</h2>
      ${reqs.length ? UI.table([
        { label: 'Tipe', render: r => U.esc(r.requirement_type) },
        { label: 'Deskripsi', render: r => U.esc(r.description) },
        { label: 'Wajib', render: r => r.is_mandatory ? '<span class="badge danger">Wajib</span>' : '<span class="badge gray">Tambahan</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `<button class="btn small danger" data-rm="${U.esc(r.id)}">Hapus</button>` },
      ], reqs) : UI.empty('Belum ada persyaratan khusus')}
      <h3>Tambah Persyaratan</h3>
      <div class="form-grid">
        ${UI.field('Tipe', UI.select('r-type', [['pendidikan','Pendidikan'],['str','STR'],['kompetensi','Kompetensi'],['pengalaman','Pengalaman'],['usia','Usia'],['dokumen','Dokumen'],['lainnya','Lainnya']].map(([val, l]) => ({ value: val, label: l }))))}
        ${UI.field('Deskripsi', UI.input('r-desc'))}
        ${UI.field('Wajib', UI.select('r-mand', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }]))}
      </div>
      <button class="btn primary small" id="btn-add-req" style="margin-top:.5rem">Simpan</button></div>`;
    c.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', async () => {
      await DB.backend.remove('vacancy_requirements', b.dataset.rm); Adm.lowonganPersyaratan(c, params);
    }));
    document.getElementById('btn-add-req').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.backend.insert('vacancy_requirements', {
          vacancy_id: params.id, requirement_type: E('r-type').value,
          description: E('r-desc').value.trim(), is_mandatory: E('r-mand').value === 'true',
        });
        UI.toast('Persyaratan tersimpan.'); Adm.lowonganPersyaratan(c, params);
      } catch (e) { UI.err(e.message); }
    });
  };

  // ============ PERSYARATAN & DOKUMEN ============
  Adm.persyaratan = async function (c) {
    c.innerHTML = UI.loading();
    const docTypes = await DB.listDocumentTypes();
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Persyaratan & Dokumen'])}
      <div class="card"><h2>Jenis Dokumen</h2>
      ${UI.table([
        { label: 'Kode', render: r => `<code>${U.esc(r.code)}</code>` },
        { label: 'Nama', render: r => U.esc(r.name) },
        { label: 'Batas Ukuran', render: r => (r.max_size_mb || 5) + ' MB' },
        { label: 'Wajib Default', render: r => r.is_mandatory_default ? '<span class="badge danger">Ya</span>' : '<span class="badge gray">Tidak</span>' },
        { label: 'Aktif', render: r => r.is_active ? '<span class="badge ok">Aktif</span>' : '<span class="badge gray">Nonaktif</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `<button class="btn small ghost" data-tg="${U.esc(r.id)}" data-v="${r.is_active ? 0 : 1}">${r.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>` },
      ], docTypes)}
      <h3>Tambah Jenis Dokumen</h3>
      <div class="form-grid">
        ${UI.field('Kode', UI.input('d-code'))}${UI.field('Nama', UI.input('d-name'))}
        ${UI.field('Batas ukuran (MB)', UI.input('d-max', '5', 'number', 'min="1" max="25"'))}
        ${UI.field('Wajib default', UI.select('d-mand', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }]))}
      </div>
      <button class="btn primary small" id="btn-add-dt" style="margin-top:.5rem">Simpan</button></div>`;
    c.querySelectorAll('[data-tg]').forEach(b => b.addEventListener('click', async () => {
      await DB.backend.update('document_types', b.dataset.tg, { is_active: b.dataset.v === '1' }); Adm.persyaratan(c);
    }));
    document.getElementById('btn-add-dt').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.backend.insert('document_types', {
          code: E('d-code').value.trim(), name: E('d-name').value.trim(),
          max_size_mb: +E('d-max').value || 5, is_mandatory_default: E('d-mand').value === 'true',
        });
        UI.toast('Jenis dokumen tersimpan.'); Adm.persyaratan(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  // ============ PENGGUNA & PERAN ============
  Adm.pengguna = async function (c, params, page = 1) {
    c.innerHTML = UI.loading();
    const { rows, count } = await DB.listProfiles('', page);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Pengguna & Peran'])}
      <div class="card"><h2>Pengguna</h2>
      ${UI.table([
        { label: 'Nama', render: r => `<b>${U.esc(r.full_name || '-')}</b><br><small class="muted">${U.esc(r.email || '')}</small>` },
        { label: 'Peran', render: r => (r.user_roles || []).map(ur =>
          `<span class="badge ${ur.roles?.key === 'superadmin' ? 'danger' : ur.roles?.key === 'recruiter' ? 'info' : 'teal'}">${U.esc(ur.roles?.label || '?')}</span>
           ${ur.roles?.key !== 'superadmin' ? `<button class="btn small danger" data-rmrole="${U.esc(ur.role_id)}" data-uid="${U.esc(r.id)}">×</button>` : ''}`).join(' ') || '-' },
        { label: 'Status', render: r => r.is_active ? '<span class="badge ok">Aktif</span>' : '<span class="badge danger">Nonaktif</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `
          <button class="btn small ghost" data-tg="${U.esc(r.id)}" data-v="${r.is_active ? 0 : 1}">${r.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
          <button class="btn small teal" data-addrole="${U.esc(r.id)}">+ Peran</button>` },
      ], rows)}
      <div id="pg">${UI.pagination(count, page, 10, p => Adm.pengguna(c, params, p))}</div></div>`;
    c.querySelectorAll('[data-tg]').forEach(b => b.addEventListener('click', async () => {
      try { await DB.setUserActive(b.dataset.tg, b.dataset.v === '1'); UI.toast('Status akun diubah.'); Adm.pengguna(c, params, page); }
      catch (e) { UI.err(e.message); }
    }));
    c.querySelectorAll('[data-addrole]').forEach(b => b.addEventListener('click', () => {
      const bd = UI.modal('Tambah peran pengguna', UI.select('m-role', [{ value: 'applicant', label: 'Pelamar' }, { value: 'recruiter', label: 'Tim Rekrutmen' }, { value: 'superadmin', label: 'Superadmin' }]),
        '<button class="btn ghost" data-close>Batal</button><button class="btn primary" data-ok>Simpan</button>');
      bd.querySelector('[data-ok]').addEventListener('click', async () => {
        try { await DB.addRole(b.dataset.addrole, bd.querySelector('#m-role').value); UI.toast('Peran ditambahkan.'); bd.remove(); Adm.pengguna(c, params, page); }
        catch (e) { UI.err(e.message); }
      });
    }));
    c.querySelectorAll('[data-rmrole]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Hapus peran pengguna ini?', async () => {
        await DB.removeRole(b.dataset.rmrole); Adm.pengguna(c, params, page);
      }, 'Hapus')));
  };

  // ============ PENUGASAN ============
  Adm.penugasan = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, units, assignments] = await Promise.all([DB.listPeriodsAll(), DB.listUnits(), DB.listAssignments(null)]);
    const profiles = (await DB.listProfiles('', 1)).rows;
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Penugasan Rekrutmen'])}
      <div class="card"><h2>Penugasan Tim Rekrutmen</h2>
      <p class="muted">Menentukan unit/periode/tahap yang dapat dikerjakan setiap verifikator. Tanpa penugasan, data unit lain tidak terlihat (RLS).</p>
      ${UI.table([
        { label: 'Pengguna', render: r => U.esc(r.profiles?.full_name || r.user_id) },
        { label: 'Periode', render: r => U.esc(r.recruitment_periods?.name || 'Semua') },
        { label: 'Unit', render: r => U.esc(r.healthcare_units?.name || 'Semua') },
        { label: 'Tahap', render: r => `<span class="badge info">${U.esc(r.stage_scope)}</span>` },
        { label: 'Aksi', cls: 'actions', render: r => `<button class="btn small danger" data-rm="${U.esc(r.id)}">Hapus</button>` },
      ], assignments)}
      <h3>Tambah Penugasan</h3>
      <div class="form-grid">
        ${UI.field('Pengguna', UI.select('a-user', profiles.map(p => ({ value: p.id, label: p.full_name + ' (' + p.email + ')' }))))}
        ${UI.field('Periode', UI.select('a-period', [{ value: '', label: 'Semua periode' }, ...periods.map(p => ({ value: p.id, label: p.name }))]))}
        ${UI.field('Unit', UI.select('a-unit', [{ value: '', label: 'Semua unit' }, ...units.map(u => ({ value: u.id, label: u.name }))]))}
        ${UI.field('Tahap', UI.select('a-stage', [['semua','Semua tahap'],['administrasi','Administrasi'],['cbt','CBT'],['skill','Tes skill'],['wawancara','Wawancara'],['kesehatan','Kesehatan']].map(([v, l]) => ({ value: v, label: l }))))}
      </div>
      <button class="btn primary small" id="btn-add-as" style="margin-top:.5rem">Simpan</button></div>`;
    c.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', async () => {
      await DB.removeAssignment(b.dataset.rm); Adm.penugasan(c);
    }));
    document.getElementById('btn-add-as').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveAssignment(null, {
          user_id: E('a-user').value, period_id: E('a-period').value || null,
          unit_id: E('a-unit').value || null, stage_scope: E('a-stage').value,
        });
        UI.toast('Penugasan tersimpan.'); Adm.penugasan(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  // ============ VERIFIKASI (admin melihat semua) ============
  Adm.verifikasi = function (c, params) {
    window.Views.Recruiter.verifikasiList(c, params || {});
  };

  // ============ BANK SOAL ============
  Adm.bankSoal = async function (c, params) {
    c.innerHTML = UI.loading();
    if (params && params.bankId) return Adm.bankQuestions(c, params);
    const banks = await DB.listBanks();
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Bank Soal CBT'])}
      <div class="card"><h2>Bank Soal</h2>
      ${UI.table([
        { label: 'Bank', render: r => `<b>${U.esc(r.name)}</b><br><small class="muted">${U.esc(r.category)} · ${U.esc(r.description || '')}</small>` },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/admin/bank-soal/${U.esc(r.id)}">Kelola Soal</a>` },
      ], banks)}
      <h3>Tambah Bank</h3>
      <div class="form-grid">
        ${UI.field('Nama', UI.input('b-name'))}
        ${UI.field('Kategori', UI.select('b-cat', [{ value: 'umum', label: 'Kompetensi Umum' }, { value: 'teknis', label: 'Kompetensi Teknis' }, { value: 'khusus', label: 'Kompetensi Khusus' }]))}
        ${UI.field('Deskripsi', UI.input('b-desc'))}
      </div>
      <button class="btn primary small" id="btn-add-bank" style="margin-top:.5rem">Simpan</button></div>`;
    document.getElementById('btn-add-bank').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveBank(null, { name: E('b-name').value.trim(), category: E('b-cat').value, description: E('b-desc').value.trim() });
        UI.toast('Bank tersimpan.'); Adm.bankSoal(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  Adm.bankQuestions = async function (c, params, page = 1) {
    c.innerHTML = UI.loading();
    const banks = await DB.listBanks();
    const bank = banks.find(b => b.id === params.bankId);
    const { rows, count } = await DB.listQuestions(params.bankId, page);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Bank Soal', U.esc(bank?.name || '')])}
      <div class="card"><h2>Soal — ${U.esc(bank?.name || '')}</h2>
      ${rows.length ? rows.map(q => `<div class="doc-item"><div class="d-info">
        <b>${U.esc(q.question_text)}</b>
        <div class="muted" style="font-size:.8rem">${U.esc(q.difficulty)} · ${U.esc(q.topic || '')} · bobot ${U.fmtNum(q.weight)} ${q.is_active ? '' : '· NONAKTIF'}</div>
        <div style="font-size:.82rem;margin-top:.3rem">${(q.cbt_options || q.options || []).map(o =>
          `${U.esc(o.option_label)}. ${U.esc(o.option_text)} ${o.is_correct ? '<span class="badge ok">kunci</span>' : ''}`).join('<br>')}</div>
      </div>
      <div class="d-actions"><button class="btn small danger" data-off="${U.esc(q.id)}">Nonaktifkan</button></div></div>`).join('') : UI.empty('Belum ada soal')}
      <div>${UI.pagination(count, page, 10, p => Adm.bankQuestions(c, params, p))}</div>

      <h3>Tambah Soal</h3>
      <div class="form-grid">
        ${UI.field('Teks soal', UI.textarea('q-text'), '', true)}
        ${UI.field('Kesulitan', UI.select('q-diff', [{ value: 'mudah', label: 'Mudah' }, { value: 'sedang', label: 'Sedang' }, { value: 'sulit', label: 'Sulit' }]))}
        ${UI.field('Materi', UI.input('q-topic'))}
        ${UI.field('Bobot', UI.input('q-weight', '1', 'number', 'min="0.1" step="0.1"'))}
        ${['A', 'B', 'C', 'D'].map(L => UI.field('Pilihan ' + L, UI.input('q-opt-' + L))).join('')}
        ${UI.field('Kunci jawaban', UI.select('q-key', ['A', 'B', 'C', 'D'].map(L => ({ value: L, label: L }))))}
        ${UI.field('Pembahasan internal', UI.textarea('q-exp'), '', true)}
      </div>
      <div class="btn-row" style="margin-top:.6rem">
        <button class="btn primary" id="btn-add-q">Simpan Soal</button>
        <button class="btn ghost" id="btn-import">Import CSV</button>
      </div></div>`;
    c.querySelectorAll('[data-off]').forEach(b => b.addEventListener('click', async () => {
      await DB.deactivateQuestion(b.dataset.off); UI.toast('Soal dinonaktifkan.'); Adm.bankQuestions(c, params, page);
    }));
    document.getElementById('btn-add-q').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      const text = E('q-text').value.trim();
      if (!text) return UI.err('Teks soal wajib diisi.');
      const options = ['A', 'B', 'C', 'D'].map(L => ({ label: L, text: E('q-opt-' + L).value.trim(), is_correct: E('q-key').value === L }));
      if (options.filter(o => o.text).length < 2) return UI.err('Minimal 2 pilihan terisi.');
      try {
        await DB.saveQuestion({ bank_id: params.bankId, question_text: text, difficulty: E('q-diff').value, topic: E('q-topic').value.trim(), weight: +E('q-weight').value || 1, explanation: E('q-exp').value.trim(), options });
        UI.toast('Soal tersimpan.'); Adm.bankQuestions(c, params, page);
      } catch (e) { UI.err(e.message); }
    });
    document.getElementById('btn-import').addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.csv';
      inp.addEventListener('change', async () => {
        const f = inp.files[0];
        if (!f) return;
        const text = await U.readFileText(f);
        const rows = U.parseCSV(text);
        const head = rows[0].map(h => h.trim().toLowerCase());
        const items = rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
        try {
          const n = await DB.importQuestions(params.bankId, items);
          UI.toast(n + ' soal diimpor.'); Adm.bankQuestions(c, params, 1);
        } catch (e) { UI.err(e.message); }
      });
      inp.click();
    });
  };

  // ============ SESI CBT ============
  Adm.sesiCbt = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, banks, sessions] = await Promise.all([DB.listPeriodsAll(), DB.listBanks(), DB.listSessions(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Sesi Ujian CBT'])}
      <div class="card"><h2>Sesi Ujian</h2>
      ${UI.table([
        { label: 'Sesi', render: r => `<b>${U.esc(r.title)}</b><br><small class="muted">${U.fmtDateTime(r.start_at)} → ${U.fmtDateTime(r.end_at)} · ${r.duration_minutes} menit · ${r.question_count} soal · token <code>${U.esc(r.token)}</code></small>` },
        { label: 'Status', render: r => U.esc(r.status) + (r.is_published ? ' · <span class="badge ok">terbit</span>' : '') },
        { label: 'Aksi', cls: 'actions', render: r => `
          <button class="btn small ghost" data-pub="${U.esc(r.id)}">${r.is_published ? 'Sudah terbit' : 'Terbitkan'}</button>
          <button class="btn small teal" data-results="${U.esc(r.id)}">Hasil & Terbitkan Nilai</button>` },
      ], sessions)}
      <h3>Buat Sesi</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('s-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Judul', UI.input('s-title'))}
        ${UI.field('Mulai', UI.input('s-start', '', 'datetime-local'))}
        ${UI.field('Selesai', UI.input('s-end', '', 'datetime-local'))}
        ${UI.field('Durasi (menit)', UI.input('s-dur', '90', 'number', 'min="5" max="300"'))}
        ${UI.field('Jumlah soal', UI.input('s-qc', '10', 'number', 'min="1" max="200"'))}
        ${UI.field('Token', UI.input('s-token', '', 'text', 'placeholder="mis. SIREK2026"'))}
        ${UI.field('Passing grade', UI.input('s-pg', '60', 'number', 'min="0" max="100"'))}
        ${UI.field('Bank soal (pilih, Ctrl=multi)', UI.select('s-banks', banks.map(b => ({ value: b.id, label: b.name })), '', 'multiple size="3"'))}
        ${UI.field('Acak soal', UI.select('s-sq', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }]))}
        ${UI.field('Acak jawaban', UI.select('s-sa', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }]))}
      </div>
      <button class="btn primary" id="btn-add-sess" style="margin-top:.6rem">Simpan Sesi</button></div>`;
    c.querySelectorAll('[data-pub]').forEach(b => b.addEventListener('click', async () => {
      try { await DB.saveSession(b.dataset.pub, { is_published: true, status: 'aktif' }); UI.toast('Sesi diterbitkan.'); Adm.sesiCbt(c); }
      catch (e) { UI.err(e.message); }
    }));
    c.querySelectorAll('[data-results]').forEach(b => b.addEventListener('click', () => Adm.cbtResults(c, { sessionId: b.dataset.results })));
    document.getElementById('btn-add-sess').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      const sel = Array.from(E('s-banks').selectedOptions).map(o => o.value);
      if (!sel.length) return UI.err('Pilih minimal satu bank soal.');
      try {
        await DB.saveSession(null, {
          period_id: E('s-period').value, title: E('s-title').value.trim(),
          start_at: E('s-start').value ? new Date(E('s-start').value).toISOString() : new Date().toISOString(),
          end_at: E('s-end').value ? new Date(E('s-end').value).toISOString() : new Date(Date.now() + 86400000).toISOString(),
          duration_minutes: +E('s-dur').value || 90, question_count: +E('s-qc').value || 10,
          bank_ids: sel, token: E('s-token').value.trim() || 'SIREK' + Math.floor(Math.random() * 9000 + 1000),
          passing_grade: +E('s-pg').value || 0, shuffle_questions: E('s-sq').value === 'true', shuffle_answers: E('s-sa').value === 'true',
          status: 'aktif', is_published: true,
        });
        UI.toast('Sesi dibuat & diterbitkan.'); Adm.sesiCbt(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  Adm.cbtResults = async function (c, params) {
    c.innerHTML = UI.loading();
    if (DB.mode === 'demo') {
      const res = (DB.backend.d.cbt_results || []);
      c.innerHTML = `<div class="card"><h2>Hasil CBT</h2>${res.length ? UI.table([
        { label: 'Aplikasi', render: r => U.esc(r.application_id) },
        { label: 'Skor', render: r => U.fmtNum(r.score) },
        { label: 'Benar/Salah/Kosong', render: r => `${r.correct_count}/${r.wrong_count}/${r.blank_count}` },
        { label: 'Terbit', render: r => r.published_at ? U.fmtDateTime(r.published_at) : '<span class="badge warn">belum</span>' },
      ], res) : UI.empty('Belum ada hasil CBT di mode demo')}<a class="btn ghost" href="#/admin/sesi-cbt">Kembali</a></div>`;
      return;
    }
    const { rows } = await DB.backend.list('cbt_results', { eq: { session_id: params.sessionId }, select: '*, applications(applicants(full_name), job_vacancies(formation_name))', order: { col: 'score', asc: false } });
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Sesi CBT', 'Hasil'])}
      <div class="card"><h2>Hasil CBT</h2>
      ${UI.table([
        { label: 'Peserta', render: r => `<b>${U.esc(r.applications?.applicants?.full_name || '-')}</b><br><small>${U.esc(r.applications?.job_vacancies?.formation_name || '')}</small>` },
        { label: 'Skor', render: r => `<b>${U.fmtNum(r.score)}</b> ${r.is_passed ? '<span class="badge ok">lulus</span>' : r.is_passed === false ? '<span class="badge danger">tidak</span>' : ''}` },
        { label: 'B/S/K', render: r => `${r.correct_count}/${r.wrong_count}/${r.blank_count}` },
        { label: 'Terbit', render: r => r.published_at ? U.fmtDateTime(r.published_at) : '<span class="badge warn">belum</span>' },
      ], rows)}
      <div class="btn-row"><button class="btn teal" id="btn-pub-res">Terbitkan Hasil ke Peserta</button>
      <a class="btn ghost" href="#/admin/sesi-cbt">Kembali</a></div></div>`;
    document.getElementById('btn-pub-res').addEventListener('click', () =>
      UI.confirm('Terbitkan hasil CBT sesi ini? Peserta akan dinotifikasi.', async () => {
        try { const n = await DB.publishCbtResults(params.sessionId); UI.toast(n + ' hasil diterbitkan.'); Adm.cbtResults(c, params); }
        catch (e) { UI.err(e.message); }
      }, 'Terbitkan'));
  };

  // ============ JADWAL (admin) ============
  Adm.jadwal = function (c) { window.Views.Recruiter.jadwal(c); };

  // ============ PENILAIAN (admin) ============
  Adm.penilaian = function (c) {
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Penilaian Skill & Wawancara'])}
      <div class="card"><h2>Instrumen Penilaian</h2>
      <p class="muted">Buat instrumen per profesi di modul Tim Rekrutmen → Tes Skill. Admin dapat memantau sesi berikut:</p>
      <div class="btn-row">
        <a class="btn primary" href="#/rec/penilaian-skill">Sesi Tes Skill</a>
        <a class="btn primary" href="#/rec/penilaian-wawancara">Sesi Wawancara</a>
      </div></div>`;
  };

  // ============ KESEHATAN (admin) ============
  Adm.kesehatan = function (c) { window.Views.Recruiter.kesehatan(c); };

  // ============ REKAPITULASI ============
  Adm.rekapitulasi = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsAll();
    const p = periods[0];
    if (!p) { c.innerHTML = `<div class="card">${UI.empty('Buat periode terlebih dahulu')}</div>`; return; }
    const weights = await DB.getWeights(p.id);
    let rankings = [];
    try { rankings = await DB.listRankings(p.id); } catch (e) { /* belum dihitung */ }
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Rekap & Pemeringkatan'])}
      <div class="card"><h2>Bobot Penilaian — ${U.esc(p.name)}</h2>
      <p class="muted">Rumus: Nilai Akhir = (CBT × bobot CBT) + (Tes Skill × bobot Skill) + (Wawancara × bobot Wawancara). Total bobot wajib 100%. Administrasi & kesehatan menjadi gerbang kelayakan.</p>
      <div class="form-grid">
        ${UI.field('Bobot CBT (%)', UI.input('w-cbt', weights?.cbt_weight ?? 40, 'number', 'min="0" max="100"'))}
        ${UI.field('Bobot Tes Skill (%)', UI.input('w-skill', weights?.skill_weight ?? 35, 'number', 'min="0" max="100"'))}
        ${UI.field('Bobot Wawancara (%)', UI.input('w-iv', weights?.interview_weight ?? 25, 'number', 'min="0" max="100"'))}
        ${UI.field('Passing grade akhir', UI.input('w-pg', weights?.passing_grade ?? 0, 'number', 'min="0" max="100"'))}
        ${UI.field('Tie-break', UI.select('w-tie', [{ value: 'cbt_then_age', label: 'Skor sama → CBT tinggi, lalu usia lebih tua' }, { value: 'cbt_then_interview', label: '→ CBT tinggi, lalu wawancara' }, { value: 'cbt_then_skill', label: '→ CBT tinggi, lalu tes skill' }], weights?.tie_break_rule || 'cbt_then_age'))}
        ${UI.field('Administrasi wajib MS', UI.select('w-admin', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }], String(weights?.admin_required ?? true)))}
        ${UI.field('Kesehatan wajib MS', UI.select('w-med', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }], String(weights?.medical_required ?? true)))}
      </div>
      <div class="btn-row" style="margin-top:.7rem">
        <button class="btn primary" id="btn-save-w">Simpan Bobot</button>
        <button class="btn teal" id="btn-recompute">Hitung Ulang Rekapitulasi</button>
        <button class="btn warn" id="btn-finalize">Kunci (Finalisasi)</button>
      </div></div>
      <div class="card"><h2>Rekapitulasi &amp; Ranking</h2>
      ${rankings.length ? UI.table([
        { label: '#', render: r => r.rank || '-' },
        { label: 'Peserta', render: r => `<b>${U.esc(r.applications?.applicants?.full_name || '-')}</b><br><small class="muted">${U.esc(r.applications?.job_vacancies?.formation_name || '')}</small>` },
        { label: 'CBT', render: r => U.fmtNum(r.cbt_score) },
        { label: 'Skill', render: r => U.fmtNum(r.skill_score) },
        { label: 'Wawancara', render: r => U.fmtNum(r.interview_score) },
        { label: 'Nilai Akhir', render: r => `<b>${U.fmtNum(r.final_score)}</b>` },
        { label: 'Gate', render: r => `${r.admin_status ? 'adm:' + U.esc(r.admin_status) : ''} ${r.medical_status ? 'med:' + U.esc(r.medical_status) : ''}` },
        { label: 'Rekomendasi', render: r => r.recommendation ? U.st(r.recommendation) : '-' },
        { label: 'Status', render: r => U.st(r.status) + (r.is_locked ? ' 🔒' : '') },
      ], rankings) : UI.empty('Belum dihitung', 'Klik "Hitung Ulang Rekapitulasi"')}
      <div class="btn-row"><button class="btn small ghost" id="btn-exp-rank">Ekspor Ranking (CSV)</button></div></div>`;
    document.getElementById('btn-save-w').addEventListener('click', async () => {
      const E = id => +document.getElementById(id).value;
      const cbt = E('w-cbt'), skill = E('w-skill'), iv = E('w-iv');
      if (cbt + skill + iv !== 100) return UI.err('Total bobot wajib tepat 100%.');
      try {
        await DB.saveWeights({ period_id: p.id, cbt_weight: cbt, skill_weight: skill, interview_weight: iv, passing_grade: E('w-pg'), tie_break_rule: document.getElementById('w-tie').value, admin_required: document.getElementById('w-admin').value === 'true', medical_required: document.getElementById('w-med').value === 'true' });
        await DB.logActivity('ubah_bobot', 'assessment_weights', p.id, { cbt, skill, iv });
        UI.toast('Bobot tersimpan (terekam audit).'); Adm.rekapitulasi(c);
      } catch (e) { UI.err(e.message); }
    });
    document.getElementById('btn-recompute').addEventListener('click', () =>
      UI.confirm('Hitung ulang seluruh rekapitulasi periode ini?', async () => {
        try {
          const n = await DB.recompute(p.id);
          UI.toast(n + ' baris rekapitulasi dihitung.'); Adm.rekapitulasi(c);
        } catch (e) { UI.err(e.message); }
      }, 'Hitung'));
    document.getElementById('btn-finalize').addEventListener('click', () =>
      UI.confirm('Kunci rekapitulasi? Setelah dikunci, perhitungan tidak dapat diubah tanpa membuka kunci.', async () => {
        try { const n = await DB.finalize(p.id); UI.toast(n + ' baris dikunci.'); Adm.rekapitulasi(c); }
        catch (e) { UI.err(e.message); }
      }, 'Kunci'));
    document.getElementById('btn-exp-rank').addEventListener('click', () => {
      const cols = [{ key: 'rank', label: 'Rank' }, { key: 'nama', label: 'Nama' }, { key: 'formasi', label: 'Formasi' },
        { key: 'cbt', label: 'CBT' }, { key: 'skill', label: 'Skill' }, { key: 'wawancara', label: 'Wawancara' },
        { key: 'final', label: 'Nilai Akhir' }, { key: 'rekomendasi', label: 'Rekomendasi' }, { key: 'status', label: 'Status' }];
      const rows = rankings.map(r => ({
        rank: r.rank, nama: r.applications?.applicants?.full_name, formasi: r.applications?.job_vacancies?.formation_name,
        cbt: r.cbt_score, skill: r.skill_score, wawancara: r.interview_score, final: r.final_score,
        rekomendasi: r.recommendation, status: r.status,
      }));
      U.exportCSV('ranking-' + p.year, rows, cols);
    });
  };

  // ============ KEPUTUSAN ============
  Adm.keputusan = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsAll();
    const p = periods[0];
    if (!p) { c.innerHTML = `<div class="card">${UI.empty('Buat periode terlebih dahulu')}</div>`; return; }
    const decisions = await DB.listDecisions(p.id).catch(() => []);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Penetapan & Pengumuman Hasil'])}
      <div class="card"><h2>Penetapan Hasil — ${U.esc(p.name)}</h2>
      <div class="btn-row">
        <button class="btn primary" id="btn-apply">Tetapkan Sesuai Rekomendasi Sistem</button>
        <button class="btn teal" id="btn-publish">Terbitkan Pengumuman Hasil</button>
      </div>
      <p class="muted">Penetapan menyalin rekomendasi sistem (ranking × kuota) menjadi keputusan resmi dengan alasan tertulis.
      Persyaratan wajib (administrasi/kesehatan) yang tidak terpenuhi tidak pernah diusulkan lulus. Publikasi menandai hasil
      terlihat oleh peserta beserta notifikasi.</p>
      ${decisions.length ? UI.table([
        { label: 'Peserta', render: r => `<b>${U.esc(r.applications?.applicants?.full_name || '-')}</b><br><small class="muted">${U.esc(r.applications?.job_vacancies?.formation_name || '')}</small>` },
        { label: 'Keputusan', render: r => U.st(r.decision) },
        { label: 'Nilai', render: r => U.fmtNum(r.final_score) },
        { label: 'Rank', render: r => r.rank || '-' },
        { label: 'Publikasi', render: r => r.published ? '<span class="badge ok">terbit</span>' : '<span class="badge warn">belum</span>' },
        { label: 'Alasan', render: r => `<small>${U.esc((r.reason || '').slice(0, 80))}…</small>` },
      ], decisions) : UI.empty('Belum ada keputusan', 'Lakukan rekapitulasi lalu tetapkan hasil')}</div>`;
    document.getElementById('btn-apply').addEventListener('click', () =>
      UI.confirm('Tetapkan keputusan resmi sesuai rekomendasi sistem?', async () => {
        try { const n = await DB.applyRecommendations(p.id); UI.toast(n + ' keputusan ditetapkan.'); Adm.keputusan(c); }
        catch (e) { UI.err(e.message); }
      }, 'Tetapkan'));
    document.getElementById('btn-publish').addEventListener('click', () =>
      UI.confirm('Terbitkan pengumuman hasil akhir ke peserta?', async () => {
        try { const n = await DB.publishDecisions(p.id); UI.toast(n + ' hasil diterbitkan.'); Adm.keputusan(c); }
        catch (e) { UI.err(e.message); }
      }, 'Terbitkan'));
  };

  // ============ SANGGAHAN ============
  Adm.sanggahan = async function (c) {
    c.innerHTML = UI.loading();
    const appeals = await DB.listAppeals();
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Sanggahan'])}
      <div class="card"><h2>Sanggahan Peserta</h2>
      ${appeals.length ? appeals.map(a => `<div class="doc-item"><div class="d-info">
        <b>${U.esc(a.applications?.applicants?.full_name || a.application_id)}</b> — tahap ${U.esc(a.stage_code || '-')} ${U.st(a.status)}
        <div style="font-size:.86rem;margin:.3rem 0">${U.esc(a.reason)}</div>
        ${a.response ? `<div class="muted" style="font-size:.82rem">Respons: ${U.esc(a.response)}</div>` : ''}
      </div>
      <div class="d-actions">
        ${a.status === 'diajukan' || a.status === 'ditinjau' ? `
          <select id="ap-${U.esc(a.id)}">
            ${[['ditinjau', 'Tandai ditinjau'], ['disetujui', 'Setujui'], ['ditolak', 'Tolak']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}
          </select>
          <button class="btn small teal" data-res="${U.esc(a.id)}">Respons</button>` : ''}
      </div></div>`).join('') : UI.empty('Tidak ada sanggahan')}</div>`;
    c.querySelectorAll('[data-res]').forEach(b => b.addEventListener('click', async () => {
      const sel = document.getElementById('ap-' + b.dataset.res);
      const status = sel.value;
      const resp = prompt('Tulis respons resmi panitia:') || '';
      try {
        await DB.resolveAppeal(b.dataset.res, { status, response: resp, responded_by: DB.user.uid, responded_at: new Date().toISOString() });
        UI.toast('Sanggahan diperbarui (terekam audit).'); Adm.sanggahan(c);
      } catch (e) { UI.err(e.message); }
    }));
  };

  // ============ BERITA ACARA ============
  Adm.beritaAcara = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, ba] = await Promise.all([DB.listPeriodsAll(), DB.listBeritaAcara(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Berita Acara & Dokumentasi'])}
      <div class="card"><h2>Berita Acara</h2>
      ${ba.length ? UI.table([
        { label: 'Nomor', render: r => `<code>${U.esc(r.code)}</code>` },
        { label: 'Judul', render: r => `<b>${U.esc(r.title)}</b><br><small class="muted">${U.esc(r.stage_code || '')} · ${U.esc(r.kind)}</small>` },
        { label: 'Berkas', render: r => r.object_key ? `<span class="badge teal">di R2</span>` : '<span class="badge gray">metadata</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `<button class="btn small danger" data-rm="${U.esc(r.id)}">Hapus</button>` },
      ], ba) : UI.empty('Belum ada berita acara')}
      <h3>Cetak / Daftarkan Berita Acara</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('ba-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Tahap', UI.select('ba-stage', [['administrasi','Administrasi'],['cbt','CBT'],['skill','Tes skill'],['wawancara','Wawancara'],['kesehatan','Tes kesehatan'],['rekapitulasi','Rekapitulasi'],['hasil_akhir','Hasil akhir']].map(([v, l]) => ({ value: v, label: l }))))}
        ${UI.field('Nomor', UI.input('ba-code', '', 'text', 'placeholder="BA/CBT/001/2026"'))}
        ${UI.field('Judul', UI.input('ba-title'))}
        ${UI.field('Jenis', UI.select('ba-kind', [['berita_acara','Berita Acara'],['daftar_hadir','Daftar Hadir'],['daftar_penguji','Daftar Penguji'],['dokumentasi','Dokumentasi']].map(([v, l]) => ({ value: v, label: l }))))}
      </div>
      <div class="btn-row" style="margin-top:.6rem">
        <button class="btn primary" id="btn-add-ba">Daftarkan</button>
        <button class="btn ghost" id="btn-print-ba">Cetak Template Berita Acara</button>
      </div></div>`;
    c.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Hapus metadata berita acara ini?', async () => { await DB.removeBeritaAcara(b.dataset.rm); Adm.beritaAcara(c); }, 'Hapus')));
    document.getElementById('btn-add-ba').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveBeritaAcara(null, {
          period_id: E('ba-period').value, stage_code: E('ba-stage').value,
          code: E('ba-code').value.trim(), title: E('ba-title').value.trim(), kind: E('ba-kind').value,
        });
        await DB.logActivity('buat_berita_acara', 'berita_acara');
        UI.toast('Berita acara didaftarkan.'); Adm.beritaAcara(c);
      } catch (e) { UI.err(e.message); }
    });
    document.getElementById('btn-print-ba').addEventListener('click', () => window.Views.Recruiter.printBA(c));
  };

  // ============ PENGUMUMAN ============
  Adm.pengumuman = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, anns] = await Promise.all([DB.listPeriodsAll(), DB.listAllAnnouncements()]);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Kelola Pengumuman'])}
      <div class="card"><h2>Pengumuman</h2>
      ${anns.length ? anns.map(a => `<div class="doc-item"><div class="d-info">
        <b>${U.esc(a.title)}</b> ${a.is_published ? '<span class="badge ok">terbit</span>' : '<span class="badge gray">draft</span>'} ${a.show_public ? '' : '<span class="badge gray">internal</span>'}
        <div style="font-size:.86rem">${U.esc((a.body || '').slice(0, 150))}…</div></div>
        <div class="d-actions">
          ${a.is_published ? '' : `<button class="btn small teal" data-pub="${U.esc(a.id)}">Terbitkan</button>`}
          <button class="btn small danger" data-rm="${U.esc(a.id)}">Hapus</button>
        </div></div>`).join('') : UI.empty('Belum ada pengumuman')}
      <h3>Buat Pengumuman</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('an-period', [{ value: '', label: 'Umum' }, ...periods.map(p => ({ value: p.id, label: p.name }))]))}
        ${UI.field('Judul', UI.input('an-title'))}
        ${UI.field('Isi', UI.textarea('an-body'), '', true)}
        ${UI.field('Tampilkan di halaman publik', UI.select('an-public', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }]))}
      </div>
      <button class="btn primary" id="btn-add-an" style="margin-top:.5rem">Simpan (draft)</button></div>`;
    c.querySelectorAll('[data-pub]').forEach(b => b.addEventListener('click', async () => {
      await DB.saveAnnouncement(b.dataset.pub, { is_published: true, published_at: new Date().toISOString() });
      UI.toast('Pengumuman diterbitkan.'); Adm.pengumuman(c);
    }));
    c.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Hapus pengumuman?', async () => { await DB.removeAnnouncement(b.dataset.rm); Adm.pengumuman(c); }, 'Hapus')));
    document.getElementById('btn-add-an').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveAnnouncement(null, {
          period_id: E('an-period').value || null, title: E('an-title').value.trim(),
          body: E('an-body').value.trim(), show_public: E('an-public').value === 'true', is_published: false,
        });
        UI.toast('Pengumuman tersimpan sebagai draft.'); Adm.pengumuman(c);
      } catch (e) { UI.err(e.message); }
    });
  };

  // ============ MONITORING DOKUMEN ============
  Adm.dokumenR2 = async function (c) {
    c.innerHTML = UI.loading();
    const { rows } = await DB.backend.list('application_documents', { order: { col: 'created_at', asc: false } });
    const totalBytes = rows.reduce((s, r) => s + (r.size_bytes || 0), 0);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Monitoring Dokumen (R2)'])}
      <div class="card"><h2>Monitoring Penyimpanan Dokumen</h2>
      <div class="grid cols-4">
        ${UI.statCard('Objek Dokumen', rows.length, 'metadata di Supabase', 'accent-teal')}
        ${UI.statCard('Total Ukuran', U.fmtBytes(totalBytes), 'tercatat dari metadata', 'accent-navy')}
        ${UI.statCard('Status Valid', rows.filter(r => r.status === 'valid').length, '', 'accent-ok')}
        ${UI.statCard('Perlu Perbaikan', rows.filter(r => r.status === 'perlu_perbaikan').length, '', 'accent-warn')}
      </div>
      <p class="muted">File tersimpan pada bucket privat Cloudflare R2 (akses hanya via Worker dengan signed URL).
      Supabase menyimpan metadata: object key unik, nama, mime, ukuran, versi, checksum, dan status verifikasi.</p>
      ${UI.table([
        { label: 'Object Key', render: r => `<small><code>${U.esc(r.object_key || '')}</code></small>` },
        { label: 'Berkas', render: r => `${U.esc(r.file_name)}<br><small class="muted">${U.fmtBytes(r.size_bytes)} · v${r.version || 1}</small>` },
        { label: 'Status', render: r => U.st(r.status) },
        { label: 'Diunggah', render: r => U.fmtDateTime(r.uploaded_at) },
      ], rows.slice(0, 50))}
      </div>`;
  };

  // ============ AUDIT LOG ============
  Adm.audit = async function (c, params, page = 1) {
    c.innerHTML = UI.loading();
    const tab = sessionStorage.getItem('adm-audit-tab') || 'audit';
    const filters = { entity: sessionStorage.getItem('adm-audit-entity') || '' };
    const { rows, count } = tab === 'audit' ? await DB.listAuditLogs(filters, page) : await DB.listActivityLogs({}, page);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Audit Log'])}
      <div class="card">
        ${UI.tabs('audit-tabs', [{ key: 'audit', label: 'Audit Perubahan Data' }, { key: 'activity', label: 'Log Aktivitas' }])}
        ${tab === 'audit' ? UI.field('Filter entitas', UI.input('audit-entity', filters.entity)) : ''}
        ${tab === 'audit' ? UI.table([
          { label: 'Waktu', render: r => U.fmtDateTime(r.created_at) },
          { label: 'Entitas', render: r => `<code>${U.esc(r.entity)}</code>` },
          { label: 'Aksi', render: r => `<span class="badge ${r.action === 'DELETE' ? 'danger' : r.action === 'INSERT' ? 'teal' : 'info'}">${U.esc(r.action)}</span>` },
          { label: 'Pengguna', render: r => `<small>${U.esc(r.user_id || 'sistem')}</small>` },
          { label: 'Detail', render: r => `<button class="btn small ghost" data-view="${U.esc(r.id)}">Lihat</button>` },
        ], rows) : UI.table([
          { label: 'Waktu', render: r => U.fmtDateTime(r.created_at) },
          { label: 'Aksi', render: r => U.esc(r.action) },
          { label: 'Entitas', render: r => U.esc(r.entity || '-') },
          { label: 'Peran', render: r => U.esc(r.role || '-') },
          { label: 'Pengguna', render: r => `<small>${U.esc(r.user_id || '-')}</small>` },
        ], rows)}
        <div>${UI.pagination(count, page, 10, p => Adm.audit(c, params, p))}</div></div>`;
    const tabEl = c.querySelector('#audit-tabs');
    UI.bindTabs(tabEl, async (t) => { sessionStorage.setItem('adm-audit-tab', t); Adm.audit(c, params, 1); });
    const eIn = c.querySelector('#audit-entity');
    if (eIn) eIn.addEventListener('input', U.debounce(() => { sessionStorage.setItem('adm-audit-entity', eIn.value.trim()); Adm.audit(c, params, 1); }, 400));
    c.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', async () => {
      const row = rows.find(r => r.id === b.dataset.view);
      const bd = UI.modal('Detail Audit — ' + row.entity,
        `<p><b>Aksi:</b> ${U.esc(row.action)} · <b>Entitas:</b> ${U.esc(row.entity)} · <b>ID:</b> ${U.esc(row.entity_id || '-')} · ${U.fmtDateTime(row.created_at)}</p>
         <h4>Sebelum</h4><pre style="white-space:pre-wrap;background:var(--bg);padding:.7rem;border-radius:8px;font-size:.75rem">${U.esc(JSON.stringify(row.before_data || {}, null, 2))}</pre>
         <h4>Sesudah</h4><pre style="white-space:pre-wrap;background:var(--bg);padding:.7rem;border-radius:8px;font-size:.75rem">${U.esc(JSON.stringify(row.after_data || {}, null, 2))}</pre>`);
    }));
  };

  // ============ PENGATURAN ============
  Adm.pengaturan = async function (c) {
    c.innerHTML = UI.loading();
    const s = await DB.getSettings();
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Pengaturan Sistem'])}
      <div class="card"><h2>Pengaturan Sistem</h2>
      <h3>Identitas Platform</h3>
      <div class="form-grid">
        ${UI.field('Nama singkat', UI.input('s-name', s.platform?.name || 'SIREK'))}
        ${UI.field('Nama panjang', UI.input('s-long', s.platform?.long_name || ''))}
        ${UI.field('Organisasi', UI.input('s-org', s.platform?.org || ''))}
      </div>
      <button class="btn primary" id="btn-save-set" style="margin-top:.6rem">Simpan Pengaturan</button>
      <h3>Backup & Pemulihan</h3>
      <p class="muted">Backup database: jalankan pg_dump berkala (lihat docs/OPERATIONS.md). Ekspor data utama sekarang:</p>
      <div class="btn-row">
        <button class="btn ghost" id="btn-backup">Unduh Ekspor JSON (data inti)</button>
      </div>
      <h3>Secret & Konfigurasi</h3>
      <p class="muted">Seluruh kredensial (Supabase anon key, URL worker) dikonfigurasi melalui <code>js/config.js</code> /
      environment variables Cloudflare Pages — tidak pernah berada di kode sumber. Service role key HANYA berada di Cloudflare Worker.</p>
      </div>`;
    document.getElementById('btn-save-set').addEventListener('click', async () => {
      const E = id => document.getElementById(id).value.trim();
      await DB.saveSetting('platform', { name: E('s-name'), long_name: E('s-long'), org: E('s-org') });
      UI.toast('Pengaturan tersimpan.');
    });
    document.getElementById('btn-backup').addEventListener('click', async () => {
      const tables = ['recruitment_periods', 'healthcare_units', 'healthcare_professions', 'job_vacancies', 'vacancy_requirements'];
      const dump = {};
      for (const t of tables) {
        dump[t] = (await DB.backend.list(t, {})).rows;
      }
      U.download('sirek-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(dump, null, 2), 'application/json');
    });
  };

  // ============ LAPORAN ============
  Adm.laporan = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, units] = await Promise.all([DB.listPeriodsAll(), DB.listUnits()]);
    c.innerHTML = `
      ${UI.breadcrumb(['Superadmin', 'Laporan & Ekspor'])}
      <div class="card"><h2>Laporan & Ekspor Data</h2>
      <p class="muted">Laporan dapat difilter per periode, unit, profesi, formasi, dan tahapan; ekspor CSV / Excel / cetak PDF.</p>
      <div class="filters">
        ${UI.field('Periode', UI.select('r-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Unit', UI.select('r-unit', [{ value: '', label: 'Semua unit' }, ...units.map(u => ({ value: u.id, label: u.name }))]))}
      </div>
      <h3>Jenis Laporan</h3>
      <div class="grid cols-3">
        ${[
          ['rekap_pendaftaran', 'Rekap Pendaftaran'], ['daftar_pelamar', 'Daftar Pelamar'],
          ['rekap_verifikasi', 'Rekap Verifikasi Berkas'], ['ms_tms', 'Daftar MS/TMS'],
          ['rekap_cbt', 'Rekap Peserta & Hasil CBT'], ['rekap_skill', 'Rekap Tes Skill'],
          ['rekap_wawancara', 'Rekap Wawancara'], ['rekap_kesehatan', 'Rekap Tes Kesehatan'],
          ['nilai_akhir', 'Rekap Nilai Akhir'], ['ranking', 'Ranking Peserta'],
          ['penetapan', 'Penetapan Hasil Akhir'], ['statistik', 'Statistik Rekrutmen'],
        ].map(([k, l]) => `<div class="stat-card"><div class="sc-label">${l}</div>
          <div class="btn-row"><button class="btn small teal" data-rep="${k}">CSV</button>
          <button class="btn small ghost" data-repx="${k}">Excel</button></div></div>`).join('')}
      </div></div>`;
    const buildRows = async (kind) => {
      const periodId = document.getElementById('r-period').value;
      const unitId = document.getElementById('r-unit').value;
      const cols = [{ key: 'nama', label: 'Nama' }, { key: 'nik', label: 'NIK' }, { key: 'formasi', label: 'Formasi' },
        { key: 'unit', label: 'Unit' }, { key: 'status', label: 'Status' }];
      let rows = [];
      if (['rekap_pendaftaran', 'daftar_pelamar', 'rekap_verifikasi', 'ms_tms', 'nilai_akhir', 'ranking', 'penetapan'].includes(kind)) {
        for (let pg = 1; pg <= 30; pg++) {
          const r = await DB.listApplications({ periodId, unitId }, pg);
          rows.push(...r.rows);
          if (rows.length >= r.count) break;
        }
        const flat = rows.map(r => ({
          nama: r.applicants?.full_name, nik: r.applicants?.nik, formasi: r.job_vacancies?.formation_name,
          unit: r.job_vacancies?.healthcare_units?.name, status: r.status,
          verif: r.verification_results?.status || '-',
        }));
        if (kind === 'rekap_verifikasi' || kind === 'ms_tms') {
          return { cols: [...cols, { key: 'verif', label: 'Verifikasi' }], rows: flat.filter(x => kind !== 'ms_tms' || ['ms', 'tms'].includes(x.verif)) };
        }
        return { cols, rows: flat };
      }
      // statistik & rekap tahap lain → ringkasan status
      const stats = await DB.adminStats(periodId || null);
      return {
        cols: [{ key: 'k', label: 'Indikator' }, { key: 'v', label: 'Nilai' }],
        rows: [
          { k: 'Total pelamar', v: stats.applicants }, { k: 'Total pengajuan', v: stats.applications },
          ...Object.entries(stats.byStatus).map(([k, v]) => ({ k: 'Status: ' + (U.STATUS[k]?.label || k), v })),
          ...Object.entries(stats.byUnit).map(([k, v]) => ({ k: 'Unit: ' + k, v })),
          { k: 'Dokumen diunggah', v: stats.documents }, { k: 'Total ukuran dokumen', v: U.fmtBytes(stats.storageBytes) },
        ],
      };
    };
    const doExport = async (kind, fmt) => {
      try {
        const { cols, rows } = await buildRows(kind);
        if (fmt === 'csv') U.exportCSV('laporan-' + kind, rows, cols);
        else U.exportXLS('laporan-' + kind, rows, cols, kind);
        UI.toast('Laporan diunduh.');
      } catch (e) { UI.err(e.message); }
    };
    c.querySelectorAll('[data-rep]').forEach(b => b.addEventListener('click', () => doExport(b.dataset.rep, 'csv')));
    c.querySelectorAll('[data-repx]').forEach(b => b.addEventListener('click', () => doExport(b.dataset.repx, 'xls')));
  };

  Adm.register = function (R) {
    R.add('admin/dashboard', Adm.dashboard);
    R.add('admin/periode', Adm.periode);
    R.add('admin/unit', Adm.unit);
    R.add('admin/profesi', Adm.profesi);
    R.add('admin/lowongan', Adm.lowongan);
    R.add('admin/lowongan/:id', Adm.lowonganPersyaratan);
    R.add('admin/persyaratan', Adm.persyaratan);
    R.add('admin/pengguna', Adm.pengguna);
    R.add('admin/penugasan', Adm.penugasan);
    R.add('admin/verifikasi', Adm.verifikasi);
    R.add('admin/verifikasi/:id', window.Views.Recruiter.verifikasiDetail);
    R.add('admin/bank-soal', Adm.bankSoal);
    R.add('admin/bank-soal/:bankId', Adm.bankQuestions);
    R.add('admin/sesi-cbt', Adm.sesiCbt);
    R.add('admin/jadwal', Adm.jadwal);
    R.add('admin/penilaian', Adm.penilaian);
    R.add('admin/kesehatan', Adm.kesehatan);
    R.add('admin/rekapitulasi', Adm.rekapitulasi);
    R.add('admin/keputusan', Adm.keputusan);
    R.add('admin/sanggahan', Adm.sanggahan);
    R.add('admin/berita-acara', Adm.beritaAcara);
    R.add('admin/pengumuman', Adm.pengumuman);
    R.add('admin/dokumen-r2', Adm.dokumenR2);
    R.add('admin/audit', Adm.audit);
    R.add('admin/pengaturan', Adm.pengaturan);
    R.add('admin/laporan', Adm.laporan);
  };

  window.Views = window.Views || {};
  window.Views.Admin = Adm;
})();
