// ============================================================
// SIREK v2 — recruitment.js: pengelolaan rekrutmen (superadmin)
// — periode, unit, profesi, lowongan & persyaratan, jenis dokumen,
// pengguna & peran, penugasan rekrutmen, jadwal, pengumuman,
// monitoring dokumen, audit log, pengaturan sistem.
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Rec = {};

  // ================= PERIODE =================
  Rec.periode = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsAll();
    c.innerHTML = `
      ${UI.breadcrumb(['Master', 'Periode Rekrutmen'])}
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
        ${UI.field('Tahun', UI.input('p-year', String(new Date().getFullYear()), 'number', 'min="2000" max="2100"'))}
        ${UI.field('Tanggal pendaftaran dibuka', UI.input('p-open', '', 'datetime-local'))}
        ${UI.field('Tanggal penutupan', UI.input('p-close', '', 'datetime-local'))}
        ${UI.field('Deskripsi', UI.textarea('p-desc'), '', true)}
      </div>
      <button class="btn primary" id="btn-add-period" style="margin-top:.6rem">Simpan Periode</button></div>`;
    const changeStatus = (id, cur) => {
      const opts = ['draft', 'terjadwal', 'dibuka', 'ditutup', 'dalam_seleksi', 'selesai', 'diarsipkan'];
      const bd = UI.modal('Ubah status periode', UI.select('m-status', opts.map(o => ({ value: o, label: U.STATUS[o]?.label || o })), cur),
        '<button class="btn ghost" data-close>Batal</button><button class="btn primary" data-ok>Simpan</button>');
      bd.querySelector('[data-ok]').addEventListener('click', async () => {
        try {
          await DB.backend.update('recruitment_periods', id, { status: bd.querySelector('#m-status').value });
          UI.toast('Status periode diubah (terekam audit).'); bd.remove(); Rec.periode(c);
        } catch (e) { UI.err(U.friendlyError(e)); }
      });
    };
    c.querySelectorAll('[data-status]').forEach(b => b.addEventListener('click', () => {
      const p = periods.find(x => x.id === b.dataset.status); changeStatus(p.id, p.status);
    }));
    c.querySelectorAll('[data-arch]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Arsipkan periode ini? Periode arsip tidak lagi tampil publik; data tetap tersimpan.', async () => {
        try { await DB.backend.update('recruitment_periods', b.dataset.arch, { status: 'diarsipkan' }); Rec.periode(c); }
        catch (e) { UI.err(U.friendlyError(e)); }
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
          UI.toast('Periode diperbarui.'); bd.remove(); Rec.periode(c);
        } catch (e) { UI.err(U.friendlyError(e)); }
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
        UI.toast('Periode dibuat (draft).'); Rec.periode(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  // ================= UNIT & PROFESI =================
  Rec.unit = async function (c) {
    c.innerHTML = UI.loading();
    const units = await DB.listUnits();
    c.innerHTML = `
      ${UI.breadcrumb(['Master', 'Unit Kerja'])}
      <div class="card"><h2>Unit Pelayanan Kesehatan</h2>
      ${UI.table([
        { label: 'Nama', render: r => `<b>${U.esc(r.name)}</b> <small class="muted">(${U.esc(r.code)})</small><br><small class="muted">${U.esc(r.address || '')}</small>` },
        { label: 'Tipe', render: r => U.esc(r.type) },
        { label: 'Aktif', render: r => r.is_active ? '<span class="badge ok">Aktif</span>' : '<span class="badge gray">Nonaktif</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `<button class="btn small ghost" data-toggle="${U.esc(r.id)}" data-v="${r.is_active ? 0 : 1}">${r.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>` },
      ], units)}
      <h3>Tambah Unit</h3>
      <div class="form-grid">
        ${UI.field('Nama', UI.input('u-name'))}${UI.field('Kode', UI.input('u-code'))}
        ${UI.field('Tipe', UI.select('u-type', [['dinas', 'Dinas'], ['puskesmas', 'Puskesmas'], ['rumah_sakit', 'Rumah Sakit'], ['laboratorium', 'Laboratorium'], ['bank_darah', 'Bank Darah'], ['lainnya', 'Lainnya']].map(([v, l]) => ({ value: v, label: l }))))}
        ${UI.field('Alamat', UI.input('u-addr'))}
      </div>
      <button class="btn primary small" id="btn-add-unit" style="margin-top:.5rem">Simpan</button></div>`;
    c.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', async () => {
      await DB.backend.update('healthcare_units', b.dataset.toggle, { is_active: b.dataset.v === '1' }); Rec.unit(c);
    }));
    document.getElementById('btn-add-unit').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.backend.insert('healthcare_units', { name: E('u-name').value.trim(), code: E('u-code').value.trim(), type: E('u-type').value, address: E('u-addr').value.trim() });
        UI.toast('Unit tersimpan.'); Rec.unit(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  Rec.profesi = async function (c) {
    c.innerHTML = UI.loading();
    const profs = await DB.listProfessions();
    c.innerHTML = `
      ${UI.breadcrumb(['Master', 'Profesi'])}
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
      await DB.backend.update('healthcare_professions', b.dataset.toggle, { is_active: b.dataset.v === '1' }); Rec.profesi(c);
    }));
    document.getElementById('btn-add-pr').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.backend.insert('healthcare_professions', { name: E('pr-name').value.trim(), code: E('pr-code').value.trim(), requires_str: E('pr-str').value === 'true' });
        UI.toast('Profesi tersimpan.'); Rec.profesi(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  // ================= LOWONGAN & PERSYARATAN =================
  Rec.lowongan = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, units, profs, vacancies] = await Promise.all([DB.listPeriodsAll(), DB.listUnits(), DB.listProfessions(), DB.listVacancies(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Master', 'Lowongan & Formasi'])}
      <div class="card"><h2>Lowongan / Formasi</h2>
      ${UI.table([
        { label: 'Formasi', render: r => `<b>${U.esc(r.formation_name)}</b><br><small class="muted">${U.esc(r.healthcare_professions?.name || '')}</small>` },
        { label: 'Unit', render: r => U.esc(r.healthcare_units?.name || '') },
        { label: 'Kebutuhan', render: r => `${r.quota}${r.reserve_quota ? ' + ' + r.reserve_quota + ' cad.' : ''}` },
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
        ${UI.field('Jumlah Kebutuhan', UI.input('v-quota', '1', 'number', 'min="1"'))}
        ${UI.field('Kuota Cadangan', UI.input('v-res', '0', 'number', 'min="0"'))}
        ${UI.field('Kualifikasi', UI.textarea('v-qual'), '', true)}
        ${UI.field('Deskripsi Tugas', UI.textarea('v-desc'), '', true)}
      </div>
      <button class="btn primary" id="btn-add-vac" style="margin-top:.6rem">Simpan Lowongan</button></div>`;
    c.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => {
      const bd = UI.modal('Status lowongan', UI.select('m-vst', [['draft', 'Draft'], ['aktif', 'Aktif'], ['ditutup', 'Ditutup']].map(([v, l]) => ({ value: v, label: l })), b.dataset.cur),
        '<button class="btn ghost" data-close>Batal</button><button class="btn primary" data-ok>Simpan</button>');
      bd.querySelector('[data-ok]').addEventListener('click', async () => {
        try { await DB.backend.update('job_vacancies', b.dataset.st, { status: bd.querySelector('#m-vst').value }); UI.toast('Status diubah.'); bd.remove(); Rec.lowongan(c); }
        catch (e) { UI.err(U.friendlyError(e)); }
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
        UI.toast('Lowongan dibuat.'); Rec.lowongan(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  Rec.lowonganPersyaratan = async function (c, params) {
    c.innerHTML = UI.loading();
    const [v, reqs] = await Promise.all([DB.getVacancy(params.id), DB.getRequirements(params.id)]);
    c.innerHTML = `
      ${UI.breadcrumb(['Master', 'Lowongan', 'Persyaratan'])}
      <div class="card"><h2>Persyaratan — ${U.esc(v?.formation_name || '')}</h2>
      ${reqs.length ? UI.table([
        { label: 'Tipe', render: r => U.esc(r.requirement_type) },
        { label: 'Deskripsi', render: r => U.esc(r.description) },
        { label: 'Wajib', render: r => r.is_mandatory ? '<span class="badge danger">Wajib</span>' : '<span class="badge gray">Tambahan</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `<button class="btn small danger" data-rm="${U.esc(r.id)}">Hapus</button>` },
      ], reqs) : UI.empty('Belum ada persyaratan khusus')}
      <h3>Tambah Persyaratan</h3>
      <div class="form-grid">
        ${UI.field('Tipe', UI.select('r-type', [['pendidikan', 'Pendidikan'], ['str', 'STR'], ['kompetensi', 'Kompetensi'], ['pengalaman', 'Pengalaman'], ['usia', 'Usia'], ['dokumen', 'Dokumen'], ['lainnya', 'Lainnya']].map(([val, l]) => ({ value: val, label: l }))))}
        ${UI.field('Deskripsi', UI.input('r-desc'))}
        ${UI.field('Wajib', UI.select('r-mand', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }]))}
      </div>
      <button class="btn primary small" id="btn-add-req" style="margin-top:.5rem">Simpan</button></div>`;
    c.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', async () => {
      await DB.backend.remove('vacancy_requirements', b.dataset.rm); Rec.lowonganPersyaratan(c, params);
    }));
    document.getElementById('btn-add-req').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.backend.insert('vacancy_requirements', {
          vacancy_id: params.id, requirement_type: E('r-type').value,
          description: E('r-desc').value.trim(), is_mandatory: E('r-mand').value === 'true',
        });
        UI.toast('Persyaratan tersimpan.'); Rec.lowonganPersyaratan(c, params);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  // ================= JENIS DOKUMEN =================
  Rec.persyaratan = async function (c) {
    c.innerHTML = UI.loading();
    const docTypes = await DB.listDocumentTypes();
    c.innerHTML = `
      ${UI.breadcrumb(['Master', 'Persyaratan & Dokumen'])}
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
      await DB.backend.update('document_types', b.dataset.tg, { is_active: b.dataset.v === '1' }); Rec.persyaratan(c);
    }));
    document.getElementById('btn-add-dt').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.backend.insert('document_types', {
          code: E('d-code').value.trim(), name: E('d-name').value.trim(),
          max_size_mb: +E('d-max').value || 5, is_mandatory_default: E('d-mand').value === 'true',
        });
        UI.toast('Jenis dokumen tersimpan.'); Rec.persyaratan(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  // ================= PENGGUNA & PENUGASAN =================
  Rec.pengguna = async function (c, params, page = 1) {
    c.innerHTML = UI.loading();
    const { rows, count } = await DB.listProfiles('', page);
    c.innerHTML = `
      ${UI.breadcrumb(['Pengguna', 'Pengguna & Peran'])}
      <div class="card"><h2>Pengguna</h2>
      ${UI.table([
        { label: 'Nama', render: r => `<b>${U.esc(r.full_name || '-')}</b><br><small class="muted">${U.esc(r.email || '')}</small>` },
        { label: 'Peran', render: r => (r.user_roles || []).map(ur =>
          `<span class="badge ${ur.roles?.key === 'superadmin' ? 'danger' : ur.roles?.key === 'recruiter' ? 'info' : 'teal'}">${U.esc(ur.roles?.label || '?')}</span>
           ${ur.roles?.key !== 'superadmin' ? `<button class="btn small danger" data-rmrole="${U.esc(ur.role_id)}" title="Hapus peran">×</button>` : ''}`).join(' ') || '-' },
        { label: 'Status', render: r => r.is_active ? '<span class="badge ok">Aktif</span>' : '<span class="badge danger">Nonaktif</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `
          <button class="btn small ghost" data-tg="${U.esc(r.id)}" data-v="${r.is_active ? 0 : 1}">${r.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
          <button class="btn small teal" data-addrole="${U.esc(r.id)}">+ Peran</button>` },
      ], rows)}
      <div>${UI.pagination(count, page, window.SIREK_CONFIG.TABLE_PAGE_SIZE, p => Rec.pengguna(c, params, p))}</div></div>`;
    c.querySelectorAll('[data-tg]').forEach(b => b.addEventListener('click', async () => {
      try { await DB.setUserActive(b.dataset.tg, b.dataset.v === '1'); UI.toast('Status akun diubah (terekam audit).'); Rec.pengguna(c, params, page); }
      catch (e) { UI.err(U.friendlyError(e)); }
    }));
    c.querySelectorAll('[data-addrole]').forEach(b => b.addEventListener('click', () => {
      const bd = UI.modal('Tambah peran pengguna', UI.select('m-role', [{ value: 'applicant', label: 'Pelamar' }, { value: 'recruiter', label: 'Tim Rekrutmen' }, { value: 'superadmin', label: 'Superadmin' }]),
        '<button class="btn ghost" data-close>Batal</button><button class="btn primary" data-ok>Simpan</button>');
      bd.querySelector('[data-ok]').addEventListener('click', async () => {
        try { await DB.addRole(b.dataset.addrole, bd.querySelector('#m-role').value); UI.toast('Peran ditambahkan.'); bd.remove(); Rec.pengguna(c, params, page); }
        catch (e) { UI.err(U.friendlyError(e)); }
      });
    }));
    c.querySelectorAll('[data-rmrole]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Hapus peran pengguna ini?', async () => {
        try { await DB.removeRole(b.dataset.rmrole); Rec.pengguna(c, params, page); }
        catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Hapus')));
  };

  Rec.penugasan = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, units, assignments, profilesRes] = await Promise.all([DB.listPeriodsAll(), DB.listUnits(), DB.listAssignments(null), DB.listProfiles('', 1)]);
    const profiles = profilesRes.rows;
    c.innerHTML = `
      ${UI.breadcrumb(['Pengguna', 'Penugasan Rekrutmen'])}
      <div class="card"><h2>Penugasan Tim Rekrutmen</h2>
      <p class="muted">Menentukan unit/periode/tahap yang dapat dikerjakan setiap operator. Tanpa penugasan,
      data unit lain tidak terlihat (Row Level Security).</p>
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
        ${UI.field('Tahap', UI.select('a-stage', [['semua', 'Semua tahap'], ['administrasi', 'Administrasi'], ['cbt', 'CBT'], ['skill', 'Tes skill'], ['wawancara', 'Wawancara'], ['kesehatan', 'Kesehatan']].map(([v, l]) => ({ value: v, label: l }))))}
      </div>
      <button class="btn primary small" id="btn-add-as" style="margin-top:.5rem">Simpan</button></div>`;
    c.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', async () => {
      await DB.removeAssignment(b.dataset.rm); Rec.penugasan(c);
    }));
    document.getElementById('btn-add-as').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveAssignment(null, {
          user_id: E('a-user').value, period_id: E('a-period').value || null,
          unit_id: E('a-unit').value || null, stage_scope: E('a-stage').value,
        });
        UI.toast('Penugasan tersimpan.'); Rec.penugasan(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  // ================= JADWAL SELEKSI =================
  Rec.jadwal = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, scheds, stages] = await Promise.all([
      DB.listPeriodsAll(), DB.listSchedules(null),
      DB.backend.list('selection_stages', {}).then(r => r.rows).catch(() => []),
    ]);
    const stageMap = Object.fromEntries(stages.map(s => [s.id, s]));
    c.innerHTML = `
      ${UI.breadcrumb(['Seleksi', 'Jadwal Seleksi'])}
      <div class="card"><h2>Jadwal Seleksi</h2>
      ${UI.table([
        { label: 'Tahap', render: r => `<span class="badge info">${U.esc(stageMap[r.stage_id]?.name || r.stage_id)}</span>` },
        { label: 'Kegiatan', render: r => `<b>${U.esc(r.title)}</b><br><small class="muted">${U.esc(r.location || '')}</small>` },
        { label: 'Waktu', render: r => `${U.fmtDateTime(r.start_at)}<br><small>s.d. ${U.fmtDateTime(r.end_at)}</small>` },
        { label: 'Terbit', render: r => r.is_published ? '<span class="badge ok">Diterbitkan</span>' : '<span class="badge gray">Draft</span>' },
        { label: 'Aksi', cls: 'actions', render: r => `
          ${r.is_published ? '' : `<button class="btn small teal" data-pub="${U.esc(r.id)}">Terbitkan</button>`}
          <button class="btn small ghost" data-invite="${U.esc(r.id)}">Undang Peserta</button>` },
      ], scheds)}
      <h3>Buat Jadwal Baru</h3>
      <div class="form-grid">
        ${UI.field('Periode', UI.select('s-period', periods.map(p => ({ value: p.id, label: p.name }))))}
        ${UI.field('Tahap', UI.select('s-stage', stages.map(s => ({ value: s.id, label: s.name }))))}
        ${UI.field('Judul', UI.input('s-title'))}
        ${UI.field('Lokasi', UI.input('s-loc'))}
        ${UI.field('Mulai', UI.input('s-start', '', 'datetime-local'))}
        ${UI.field('Selesai', UI.input('s-end', '', 'datetime-local'))}
      </div>
      <button class="btn primary" id="btn-add-sched" style="margin-top:.6rem">Simpan Jadwal</button></div>`;

    const rel = () => Rec.jadwal(c);
    c.querySelectorAll('[data-pub]').forEach(b => b.addEventListener('click', async () => {
      try { await DB.updateSchedule(b.dataset.pub, { is_published: true }); UI.toast('Jadwal diterbitkan; peserta terundang dinotifikasi.'); rel(); }
      catch (e) { UI.err(U.friendlyError(e)); }
    }));
    c.querySelectorAll('[data-invite]').forEach(b => b.addEventListener('click', async () => {
      const ids = (prompt('ID lamaran (application_id) yang diundang, pisahkan dengan koma:') || '').split(',').map(s => s.trim()).filter(Boolean);
      if (!ids.length) return;
      try { await DB.inviteToSchedule(b.dataset.invite, ids); UI.toast(ids.length + ' peserta diundang.'); }
      catch (e) { UI.err(U.friendlyError(e)); }
    }));
    document.getElementById('btn-add-sched').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.createSchedule({
          period_id: E('s-period').value, stage_id: +E('s-stage').value,
          title: E('s-title').value.trim(), location: E('s-loc').value.trim(),
          start_at: E('s-start').value ? new Date(E('s-start').value).toISOString() : null,
          end_at: E('s-end').value ? new Date(E('s-end').value).toISOString() : null,
          is_published: false,
        });
        UI.toast('Jadwal tersimpan (draft).'); rel();
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  // ================= PENGUMUMAN =================
  Rec.pengumuman = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, anns] = await Promise.all([DB.listPeriodsAll(), DB.listAllAnnouncements()]);
    c.innerHTML = `
      ${UI.breadcrumb(['Administrasi', 'Kelola Pengumuman'])}
      <div class="card"><h2>Pengumuman</h2>
      ${anns.length ? anns.map(a => `<div class="doc-item"><div class="d-info">
        <b>${U.esc(a.title)}</b> ${a.is_published ? '<span class="badge ok">terbit</span>' : '<span class="badge gray">draft</span>'} ${a.show_public ? '' : '<span class="badge gray">internal</span>'}
        <div style="font-size:.86rem">${U.esc((a.body || '').slice(0, 150))}${(a.body || '').length > 150 ? '…' : ''}</div></div>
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
      UI.toast('Pengumuman diterbitkan.'); Rec.pengumuman(c);
    }));
    c.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () =>
      UI.confirm('Hapus pengumuman?', async () => { await DB.removeAnnouncement(b.dataset.rm); Rec.pengumuman(c); }, 'Hapus')));
    document.getElementById('btn-add-an').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      try {
        await DB.saveAnnouncement(null, {
          period_id: E('an-period').value || null, title: E('an-title').value.trim(),
          body: E('an-body').value.trim(), show_public: E('an-public').value === 'true', is_published: false,
        });
        UI.toast('Pengumuman tersimpan sebagai draft.'); Rec.pengumuman(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  // ================= MONITORING DOKUMEN =================
  Rec.dokumenR2 = async function (c) {
    c.innerHTML = UI.loading();
    const { rows } = await DB.backend.list('application_documents', { order: { col: 'created_at', asc: false } });
    const totalBytes = rows.reduce((s, r) => s + (r.size_bytes || 0), 0);
    c.innerHTML = `
      ${UI.breadcrumb(['Administrasi', 'Monitoring Dokumen (R2)'])}
      <div class="card"><h2>Monitoring Penyimpanan Dokumen</h2>
      <div class="grid cols-4">
        ${UI.statCard('Objek Dokumen', rows.length, 'metadata di Supabase', 'accent-teal')}
        ${UI.statCard('Total Ukuran', U.fmtBytes(totalBytes), 'tercatat dari metadata', 'accent-navy')}
        ${UI.statCard('Status Valid', rows.filter(r => r.status === 'valid').length, '', 'accent-ok')}
        ${UI.statCard('Perlu Perbaikan', rows.filter(r => r.status === 'perlu_perbaikan').length, '', 'accent-warn')}
      </div>
      <p class="muted">File tersimpan pada bucket privat Cloudflare R2 (akses hanya via Worker dengan otorisasi dan
      signed URL berumur pendek). Supabase menyimpan metadata: object key unik, nama, mime, ukuran, versi, checksum,
      status verifikasi. Metadata tanpa file atau file tanpa metadata dapat dideteksi di sini.</p>
      ${UI.table([
        { label: 'Object Key', render: r => `<small><code>${U.esc(r.object_key || '')}</code></small>` },
        { label: 'Berkas', render: r => `${U.esc(r.file_name)}<br><small class="muted">${U.fmtBytes(r.size_bytes)} · v${r.version || 1}</small>` },
        { label: 'Status', render: r => U.st(r.status) },
        { label: 'Diunggah', render: r => U.fmtDateTime(r.uploaded_at) },
      ], rows.slice(0, 50))}
      </div>`;
  };

  // ================= AUDIT LOG =================
  Rec.audit = async function (c, params, page = 1) {
    c.innerHTML = UI.loading();
    const tab = sessionStorage.getItem('v2-audit-tab') || 'audit';
    const filters = { entity: sessionStorage.getItem('v2-audit-entity') || '' };
    const { rows, count } = tab === 'audit' ? await DB.listAuditLogs(filters, page) : await DB.listActivityLogs({}, page);
    c.innerHTML = `
      ${UI.breadcrumb(['Administrasi', 'Audit Log'])}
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
        <div>${UI.pagination(count, page, window.SIREK_CONFIG.TABLE_PAGE_SIZE, p => Rec.audit(c, params, p))}</div></div>`;
    UI.bindTabs(c.querySelector('#audit-tabs'), async (t) => {
      sessionStorage.setItem('v2-audit-tab', t); Rec.audit(c, params, 1);
    });
    const eIn = c.querySelector('#audit-entity');
    if (eIn) eIn.addEventListener('input', U.debounce(() => {
      sessionStorage.setItem('v2-audit-entity', eIn.value.trim()); Rec.audit(c, params, 1);
    }, 400));
    c.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
      const row = rows.find(r => r.id === b.dataset.view);
      UI.modal('Detail Audit — ' + U.esc(row.entity),
        `<p><b>Aksi:</b> ${U.esc(row.action)} · <b>Entitas:</b> ${U.esc(row.entity)} · <b>ID:</b> ${U.esc(row.entity_id || '-')} · ${U.fmtDateTime(row.created_at)}</p>
         <h4>Sebelum</h4><pre>${U.esc(JSON.stringify(row.before_data || {}, null, 2))}</pre>
         <h4>Sesudah</h4><pre>${U.esc(JSON.stringify(row.after_data || {}, null, 2))}</pre>`);
    }));
  };

  // ================= PENGATURAN =================
  Rec.pengaturan = async function (c) {
    c.innerHTML = UI.loading();
    const s = await DB.getSettings();
    c.innerHTML = `
      ${UI.breadcrumb(['Administrasi', 'Pengaturan Sistem'])}
      <div class="card"><h2>Pengaturan Sistem</h2>
      <h3>Identitas Platform</h3>
      <div class="form-grid">
        ${UI.field('Nama singkat', UI.input('s-name', s.platform?.name || 'SIREK'))}
        ${UI.field('Nama panjang', UI.input('s-long', s.platform?.long_name || ''))}
        ${UI.field('Organisasi', UI.input('s-org', s.platform?.org || ''))}
      </div>
      <button class="btn primary" id="btn-save-set" style="margin-top:.6rem">Simpan Pengaturan</button>
      <h3>Backup & Pemulihan</h3>
      <p class="muted">Backup database: pg_dump berkala (lihat docs/OPERATIONS.md). Ekspor data utama sekarang:</p>
      <div class="btn-row">
        <button class="btn ghost" id="btn-backup">Unduh Ekspor JSON (data inti)</button>
      </div>
      <h3>Secret & Konfigurasi</h3>
      <p class="muted">Anon/publishable key boleh di frontend; <b>service role key, kredensial R2, dan secret lain
      hanya berada di Cloudflare Worker</b> (wrangler secret) — tidak pernah di JavaScript frontend maupun repository.</p>
      </div>`;
    document.getElementById('btn-save-set').addEventListener('click', async () => {
      const E = id => document.getElementById(id).value.trim();
      try {
        await DB.saveSetting('platform', { name: E('s-name'), long_name: E('s-long'), org: E('s-org') });
        UI.toast('Pengaturan tersimpan.');
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
    document.getElementById('btn-backup').addEventListener('click', async () => {
      const tables = ['recruitment_periods', 'healthcare_units', 'healthcare_professions', 'job_vacancies', 'vacancy_requirements'];
      const dump = {};
      for (const t of tables) dump[t] = (await DB.backend.list(t, {})).rows;
      U.download('sirek-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(dump, null, 2), 'application/json');
    });
  };

  Rec.register = function (R) {
    R.add('admin/periode', Rec.periode);
    R.add('admin/unit', Rec.unit);
    R.add('admin/profesi', Rec.profesi);
    R.add('admin/lowongan', Rec.lowongan);
    R.add('admin/lowongan/:id', Rec.lowonganPersyaratan);
    R.add('admin/persyaratan', Rec.persyaratan);
    R.add('admin/pengguna', Rec.pengguna);
    R.add('admin/penugasan', Rec.penugasan);
    R.add('admin/jadwal', Rec.jadwal);
    R.add('rec/jadwal', Rec.jadwal);
    R.add('admin/pengumuman', Rec.pengumuman);
    R.add('admin/dokumen-r2', Rec.dokumenR2);
    R.add('admin/audit', Rec.audit);
    R.add('admin/pengaturan', Rec.pengaturan);
  };

  window.Views = window.Views || {};
  window.Views.Recruitment = Rec;
})();
