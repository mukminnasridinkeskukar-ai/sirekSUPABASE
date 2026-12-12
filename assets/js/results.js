// ============================================================
// SIREK v2 — results.js: hasil akhir dua sisi.
//  1) Admin: bobot penilaian, rekapitulasi & ranking (RPC server),
//     finalisasi (kunci), penetapan hasil, publikasi pengumuman, sanggahan.
//  2) Pelamar: hasil CBT, status kesehatan, hasil akhir, ajukan sanggahan.
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Res = {};

  // ================= ADMIN: REKAPITULASI =================
  Res.rekapitulasi = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsAll();
    const p = periods[0];
    if (!p) { c.innerHTML = `<div class="card">${UI.empty('Buat periode terlebih dahulu')}</div>`; return; }
    const weights = await DB.getWeights(p.id);
    let rankings = [];
    try { rankings = await DB.listRankings(p.id); } catch (e) { /* belum dihitung */ }
    c.innerHTML = `
      ${UI.breadcrumb(['Hasil Akhir', 'Rekap & Pemeringkatan'])}
      <div class="card"><h2>Bobot Penilaian — ${U.esc(p.name)}</h2>
      <p class="muted">Rumus: Nilai Akhir = (CBT × bobot CBT) + (Uji Praktik × bobot Praktik) + (Wawancara × bobot Wawancara), skala 0–100.
      Total bobot wajib 100%. Administrasi &amp; kesehatan menjadi gerbang kelayakan — peserta yang gagal gerbang
      tidak pernah diusulkan lulus walaupun nilainya tertinggi.</p>
      <div class="form-grid">
        ${UI.field('Bobot CBT (%)', UI.input('w-cbt', weights?.cbt_weight ?? 40, 'number', 'min="0" max="100"'))}
        ${UI.field('Bobot Uji Praktik (%)', UI.input('w-skill', weights?.skill_weight ?? 35, 'number', 'min="0" max="100"'))}
        ${UI.field('Bobot Wawancara (%)', UI.input('w-iv', weights?.interview_weight ?? 25, 'number', 'min="0" max="100"'))}
        ${UI.field('Passing grade akhir', UI.input('w-pg', weights?.passing_grade ?? 0, 'number', 'min="0" max="100"'))}
        ${UI.field('Aturan nilai seri (tie-break)', UI.select('w-tie', [{ value: 'cbt_then_age', label: 'Skor sama → CBT tinggi, lalu usia lebih tua' }, { value: 'cbt_then_interview', label: '→ CBT tinggi, lalu wawancara' }, { value: 'cbt_then_skill', label: '→ CBT tinggi, lalu uji praktik' }], weights?.tie_break_rule || 'cbt_then_age'))}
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
        { label: 'Praktik', render: r => U.fmtNum(r.skill_score) },
        { label: 'Wawancara', render: r => U.fmtNum(r.interview_score) },
        { label: 'Nilai Akhir', render: r => `<b>${U.fmtNum(r.final_score)}</b>` },
        { label: 'Gerbang', render: r => `${r.admin_status ? 'adm:' + U.esc(r.admin_status) : ''} ${r.medical_status ? 'med:' + U.esc(r.medical_status) : ''}` },
        { label: 'Rekomendasi', render: r => r.recommendation ? U.st(r.recommendation) : '-' },
        { label: 'Status', render: r => U.st(r.status) + (r.is_locked ? ' 🔒' : '') },
      ], rankings) : UI.empty('Belum dihitung', 'Klik "Hitung Ulang Rekapitulasi"')}
      <div class="btn-row"><button class="btn small ghost" id="btn-exp-rank">${U.icon('download', 14)} Ekspor Ranking (CSV)</button></div></div>`;
    document.getElementById('btn-save-w').addEventListener('click', async () => {
      const E = id => +document.getElementById(id).value;
      const cbt = E('w-cbt'), skill = E('w-skill'), iv = E('w-iv');
      if (cbt + skill + iv !== 100) return UI.err('Total bobot wajib tepat 100%.');
      try {
        await DB.saveWeights({ period_id: p.id, cbt_weight: cbt, skill_weight: skill, interview_weight: iv, passing_grade: E('w-pg'), tie_break_rule: document.getElementById('w-tie').value, admin_required: document.getElementById('w-admin').value === 'true', medical_required: document.getElementById('w-med').value === 'true' });
        await DB.logActivity('ubah_bobot', 'assessment_weights', p.id, { cbt, skill, iv });
        UI.toast('Bobot tersimpan (terekam audit).'); Res.rekapitulasi(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
    document.getElementById('btn-recompute').addEventListener('click', () =>
      UI.confirm('Hitung ulang seluruh rekapitulasi periode ini?', async () => {
        try {
          const n = await DB.recompute(p.id);
          UI.toast((n || 0) + ' baris rekapitulasi dihitung.'); Res.rekapitulasi(c);
        } catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Hitung'));
    document.getElementById('btn-finalize').addEventListener('click', () =>
      UI.confirm('Kunci rekapitulasi? Setelah dikunci, perhitungan tidak dapat diubah tanpa membuka kunci dengan otorisasi.', async () => {
        try { const n = await DB.finalize(p.id); UI.toast((n || 0) + ' baris dikunci.'); Res.rekapitulasi(c); }
        catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Kunci'));
    document.getElementById('btn-exp-rank').addEventListener('click', () => {
      const cols = [{ key: 'rank', label: 'Rank' }, { key: 'nama', label: 'Nama' }, { key: 'formasi', label: 'Formasi' },
        { key: 'cbt', label: 'CBT' }, { key: 'skill', label: 'Praktik' }, { key: 'wawancara', label: 'Wawancara' },
        { key: 'final', label: 'Nilai Akhir' }, { key: 'rekomendasi', label: 'Rekomendasi' }, { key: 'status', label: 'Status' }];
      const rows = rankings.map(r => ({
        rank: r.rank, nama: r.applications?.applicants?.full_name, formasi: r.applications?.job_vacancies?.formation_name,
        cbt: r.cbt_score, skill: r.skill_score, wawancara: r.interview_score, final: r.final_score,
        rekomendasi: r.recommendation, status: r.status,
      }));
      U.exportCSV('ranking-' + p.year, rows, cols);
    });
  };

  // ================= ADMIN: PENETAPAN & PENGUMUMAN =================
  Res.keputusan = async function (c) {
    c.innerHTML = UI.loading();
    const periods = await DB.listPeriodsAll();
    const p = periods[0];
    if (!p) { c.innerHTML = `<div class="card">${UI.empty('Buat periode terlebih dahulu')}</div>`; return; }
    const decisions = await DB.listDecisions(p.id).catch(() => []);
    c.innerHTML = `
      ${UI.breadcrumb(['Hasil Akhir', 'Penetapan & Pengumuman'])}
      <div class="card"><h2>Penetapan Hasil — ${U.esc(p.name)}</h2>
      <div class="btn-row">
        <button class="btn primary" id="btn-apply">Tetapkan Sesuai Rekomendasi Sistem</button>
        <button class="btn teal" id="btn-publish">Terbitkan Pengumuman Hasil</button>
      </div>
      <p class="muted">Penetapan menyalin rekomendasi sistem (ranking × kuota dengan persyaratan wajib) menjadi keputusan resmi
      dengan alasan tertulis. Publikasi membuat hasil terbaca peserta beserta notifikasi. Setelah finalisasi, perubahan
      hanya melalui otorisasi superadmin dengan alasan — seluruhnya terekam audit.</p>
      ${decisions.length ? UI.table([
        { label: 'Peserta', render: r => `<b>${U.esc(r.applications?.applicants?.full_name || '-')}</b><br><small class="muted">${U.esc(r.applications?.job_vacancies?.formation_name || '')}</small>` },
        { label: 'Keputusan', render: r => U.st(r.decision) },
        { label: 'Nilai', render: r => U.fmtNum(r.final_score) },
        { label: 'Rank', render: r => r.rank || '-' },
        { label: 'Publikasi', render: r => r.published ? '<span class="badge ok">terbit</span>' : '<span class="badge warn">belum</span>' },
        { label: 'Alasan', render: r => `<small>${U.esc((r.reason || '').slice(0, 80))}${(r.reason || '').length > 80 ? '…' : ''}</small>` },
      ], decisions) : UI.empty('Belum ada keputusan', 'Lakukan rekapitulasi lalu tetapkan hasil')}</div>`;
    document.getElementById('btn-apply').addEventListener('click', () =>
      UI.confirm('Tetapkan keputusan resmi sesuai rekomendasi sistem?', async () => {
        try { const n = await DB.applyRecommendations(p.id); UI.toast((n || 0) + ' keputusan ditetapkan.'); Res.keputusan(c); }
        catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Tetapkan'));
    document.getElementById('btn-publish').addEventListener('click', () =>
      UI.confirm('Terbitkan pengumuman hasil akhir ke peserta?', async () => {
        try { const n = await DB.publishDecisions(p.id); UI.toast((n || 0) + ' hasil diterbitkan.'); Res.keputusan(c); }
        catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Terbitkan'));
  };

  // ================= ADMIN: SANGGAHAN =================
  Res.sanggahan = async function (c) {
    c.innerHTML = UI.loading();
    const appeals = await DB.listAppeals();
    c.innerHTML = `
      ${UI.breadcrumb(['Hasil Akhir', 'Sanggahan'])}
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
        UI.toast('Sanggahan diperbarui (terekam audit).'); Res.sanggahan(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    }));
  };

  // ================= PELAMAR: HASIL =================
  Res.applicant = async function (c) {
    c.innerHTML = UI.loading();
    const apps = (await DB.myApplications()).filter(a => !['draft', 'dibatalkan'].includes(a.status));
    const app = apps[0];
    let cbtHtml = UI.empty('Belum ada hasil CBT'), medHtml = '<span class="muted">Belum diperiksa</span>', decHtml = '';
    if (app) {
      const [cbtRes, medRes] = await Promise.all([
        DB.myCbtResults(app.id).catch(() => []),
        DB.myMedicalStatus(app.id).catch(() => []),
      ]);
      if (cbtRes.length) {
        const r = cbtRes[cbtRes.length - 1];
        cbtHtml = `<div class="grid cols-4">
          ${UI.statCard('Skor CBT', U.fmtNum(r.score), r.published_at ? 'Telah diumumkan' : 'Menunggu pengumuman resmi', 'accent-teal')}
          ${UI.statCard('Benar', r.correct_count, 'dari ' + r.question_count + ' soal', 'accent-ok')}
          ${UI.statCard('Salah', r.wrong_count, '', 'accent-warn')}
          ${UI.statCard('Kosong', r.blank_count, '', 'accent-navy')}</div>
          ${r.is_passed === null ? '' : r.is_passed ? '<span class="badge ok">Melewati passing grade</span>' : '<span class="badge danger">Di bawah passing grade</span>'}`;
      }
      medHtml = medRes.length ? `<span class="badge ${medRes[0].status === 'ms' ? 'ok' : medRes[0].status === 'tms' ? 'danger' : 'warn'}">${U.esc(U.STATUS[medRes[0].status]?.label || medRes[0].status)}</span>` : medHtml;
      const decs = (await DB.backend.list('final_decisions', { eq: { application_id: app.id } }).catch(() => ({ rows: [] }))).rows;
      if (decs[0]) decHtml = `<span class="badge ${decs[0].decision === 'lulus' ? 'ok' : decs[0].decision === 'cadangan' ? 'warn' : 'danger'}">${U.esc(decs[0].decision.toUpperCase())}</span> <span class="muted">${U.esc(decs[0].reason || '')}</span>`;
      const appeals = (await DB.backend.list('selection_appeals', { eq: { application_id: app.id } }).catch(() => ({ rows: [] }))).rows;
      c.innerHTML = `
        ${UI.breadcrumb(['Pelamar', 'Hasil Seleksi'])}
        <div class="card"><h2>Hasil CBT</h2>${cbtHtml}</div>
        <div class="card"><h2>Status Kesehatan</h2>${medHtml}</div>
        <div class="card"><h2>Hasil Akhir</h2>${decHtml || UI.empty('Belum ada pengumuman hasil akhir untuk lamaran Anda')}</div>
        <div class="card"><h2>Sanggahan / Keberatan</h2>
          <p class="muted">Ajukan sanggahan jika Anda meyakini terdapat kesalahan penilaian pada tahap tertentu.
          Keputusan panitia bersifat final dan terekam audit.</p>
          ${UI.field('Tahap', UI.select('sp-stage', ['administrasi', 'cbt', 'skill', 'wawancara', 'kesehatan'].map(s => ({ value: s, label: U.esc(s) }))))}
          ${UI.field('Alasan sanggahan', UI.textarea('sp-reason'))}
          <button class="btn warn small" id="btn-appeal">Kirim Sanggahan</button>
          ${appeals.length ? UI.table([
            { label: 'Tahap', render: r => U.esc(r.stage_code) },
            { label: 'Status', render: r => U.st(r.status) },
            { label: 'Respons', render: r => U.esc(r.response || '-') },
          ], appeals) : ''}
        </div>`;
      document.getElementById('btn-appeal').addEventListener('click', async () => {
        const reason = document.getElementById('sp-reason').value.trim();
        if (!reason) return UI.err('Tuliskan alasan sanggahan.');
        try {
          await DB.submitAppeal(app.id, document.getElementById('sp-stage').value, reason);
          UI.toast('Sanggahan terkirim, akan ditinjau panitia.');
          Res.applicant(c);
        } catch (e) { UI.err(U.friendlyError(e)); }
      });
      return;
    }
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Hasil Seleksi'])}
      <div class="card">${UI.empty('Belum ada pengajuan untuk dipantau', 'Hasil seleksi akan tampil di sini setelah Anda mengajukan lamaran')}</div>`;
  };

  Res.register = function (R) {
    R.add('admin/rekapitulasi', Res.rekapitulasi);
    R.add('admin/keputusan', Res.keputusan);
    R.add('admin/sanggahan', Res.sanggahan);
    R.add('app/hasil', Res.applicant);
  };

  window.Views = window.Views || {};
  window.Views.Results = Res;
})();
