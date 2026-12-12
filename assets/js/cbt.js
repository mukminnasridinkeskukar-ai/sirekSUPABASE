// ============================================================
// SIREK v2 — cbt.js: modul CBT dua sisi.
//  1) Admin: bank soal, soal + import CSV, sesi ujian, hasil & terbitkan nilai.
//  2) Peserta: masuk token, antarmuka ujian (timer, navigasi, autosave
//     ke database, pemulihan sesi), pengumpulan & hasil.
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Cbt = { timer: null };
  Cbt.stopTimer = function () { if (Cbt.timer) { clearInterval(Cbt.timer); Cbt.timer = null; } };

  // ================= ADMIN: BANK SOAL =================
  Cbt.banks = async function (c, params) {
    c.innerHTML = UI.loading();
    if (params && params.bankId) return Cbt.questions(c, params);
    const banks = await DB.listBanks();
    c.innerHTML = `
      ${UI.breadcrumb(['CBT', 'Bank Soal'])}
      <div class="card"><h2>Bank Soal</h2>
      ${banks.length ? UI.table([
        { label: 'Bank', render: r => `<b>${U.esc(r.name)}</b><br><small class="muted">${U.esc(r.category)} · ${U.esc(r.description || '')}</small>` },
        { label: 'Aksi', cls: 'actions', render: r => `<a class="btn small primary" href="#/admin/bank-soal/${U.esc(r.id)}">Kelola Soal</a>` },
      ], banks) : UI.empty('Belum ada bank soal')}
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
        UI.toast('Bank soal tersimpan.'); Cbt.banks(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  Cbt.questions = async function (c, params, page = 1) {
    c.innerHTML = UI.loading();
    const banks = await DB.listBanks();
    const bank = banks.find(b => b.id === params.bankId);
    const { rows, count } = await DB.listQuestions(params.bankId, page);
    c.innerHTML = `
      ${UI.breadcrumb(['CBT', 'Bank Soal', U.esc(bank?.name || '')])}
      <div class="card"><h2>Soal — ${U.esc(bank?.name || '')}</h2>
      ${rows.length ? rows.map(q => `<div class="doc-item"><div class="d-info">
        <b>${U.esc(q.question_text)}</b>
        <div class="muted" style="font-size:.8rem">${U.esc(q.difficulty)} · ${U.esc(q.topic || '')} · bobot ${U.fmtNum(q.weight)} ${q.is_active ? '' : '· NONAKTIF'}</div>
        <div style="font-size:.82rem;margin-top:.3rem">${(q.cbt_options || []).map(o =>
          `${U.esc(o.option_label)}. ${U.esc(o.option_text)} ${o.is_correct ? '<span class="badge ok">kunci</span>' : ''}`).join('<br>')}</div>
      </div>
      <div class="d-actions"><button class="btn small danger" data-off="${U.esc(q.id)}">Nonaktifkan</button></div></div>`).join('') : UI.empty('Belum ada soal')}
      <div>${UI.pagination(count, page, window.SIREK_CONFIG.TABLE_PAGE_SIZE, p => Cbt.questions(c, params, p))}</div>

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
      </div>
      <p class="hint muted">Format CSV: <code>text,a,b,c,d,e,correct,difficulty,topic,weight</code> (pisah ; atau ,)</p></div>`;
    c.querySelectorAll('[data-off]').forEach(b => b.addEventListener('click', async () => {
      await DB.deactivateQuestion(b.dataset.off); UI.toast('Soal dinonaktifkan.'); Cbt.questions(c, params, page);
    }));
    document.getElementById('btn-add-q').addEventListener('click', async () => {
      const E = id => document.getElementById(id);
      const text = E('q-text').value.trim();
      if (!text) return UI.err('Teks soal wajib diisi.');
      const options = ['A', 'B', 'C', 'D'].map(L => ({ label: L, text: E('q-opt-' + L).value.trim(), is_correct: E('q-key').value === L }));
      if (options.filter(o => o.text).length < 2) return UI.err('Minimal 2 pilihan terisi.');
      try {
        await DB.saveQuestion({ bank_id: params.bankId, question_text: text, difficulty: E('q-diff').value, topic: E('q-topic').value.trim(), weight: +E('q-weight').value || 1, explanation: E('q-exp').value.trim(), options });
        UI.toast('Soal tersimpan.'); Cbt.questions(c, params, page);
      } catch (e) { UI.err(U.friendlyError(e)); }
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
          UI.toast(n + ' soal diimpor.'); Cbt.questions(c, params, 1);
        } catch (e) { UI.err(U.friendlyError(e)); }
      });
      inp.click();
    });
  };

  // ================= ADMIN: SESI UJIAN =================
  Cbt.sessions = async function (c) {
    c.innerHTML = UI.loading();
    const [periods, banks, sessions] = await Promise.all([DB.listPeriodsAll(), DB.listBanks(), DB.listSessions(null)]);
    c.innerHTML = `
      ${UI.breadcrumb(['CBT', 'Sesi Ujian'])}
      <div class="card"><h2>Sesi Ujian</h2>
      ${sessions.length ? UI.table([
        { label: 'Sesi', render: r => `<b>${U.esc(r.title)}</b><br><small class="muted">${U.fmtDateTime(r.start_at)} → ${U.fmtDateTime(r.end_at)} · ${r.duration_minutes} menit · ${r.question_count} soal · token <code>${U.esc(r.token)}</code></small>` },
        { label: 'Status', render: r => U.esc(r.status) + (r.is_published ? ' · <span class="badge ok">terbit</span>' : '') },
        { label: 'Aksi', cls: 'actions', render: r => `
          ${r.is_published ? '' : `<button class="btn small teal" data-pub="${U.esc(r.id)}">Terbitkan</button>`}
          <button class="btn small ghost" data-results="${U.esc(r.id)}">Hasil & Terbitkan Nilai</button>` },
      ], sessions) : UI.empty('Belum ada sesi ujian')}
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
        ${UI.field('Bank soal (Ctrl = multi pilih)', UI.select('s-banks', banks.map(b => ({ value: b.id, label: b.name })), '', 'multiple size="3"'))}
        ${UI.field('Acak soal', UI.select('s-sq', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }]))}
        ${UI.field('Acak jawaban', UI.select('s-sa', [{ value: 'true', label: 'Ya' }, { value: 'false', label: 'Tidak' }]))}
      </div>
      <button class="btn primary" id="btn-add-sess" style="margin-top:.6rem">Simpan Sesi</button></div>`;
    c.querySelectorAll('[data-pub]').forEach(b => b.addEventListener('click', async () => {
      try { await DB.saveSession(b.dataset.pub, { is_published: true, status: 'aktif' }); UI.toast('Sesi diterbitkan.'); Cbt.sessions(c); }
      catch (e) { UI.err(U.friendlyError(e)); }
    }));
    c.querySelectorAll('[data-results]').forEach(b => b.addEventListener('click', () => Cbt.results(c, { sessionId: b.dataset.results })));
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
        UI.toast('Sesi dibuat & diterbitkan.'); Cbt.sessions(c);
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  Cbt.results = async function (c, params) {
    c.innerHTML = UI.loading();
    const { rows } = await DB.backend.list('cbt_results', {
      eq: { session_id: params.sessionId },
      select: '*, applications(applicants(full_name), job_vacancies(formation_name))',
      order: { col: 'score', asc: false },
    });
    c.innerHTML = `
      ${UI.breadcrumb(['CBT', 'Sesi Ujian', 'Hasil'])}
      <div class="card"><h2>Hasil CBT</h2>
      ${rows.length ? UI.table([
        { label: 'Peserta', render: r => `<b>${U.esc(r.applications?.applicants?.full_name || '-')}</b><br><small>${U.esc(r.applications?.job_vacancies?.formation_name || '')}</small>` },
        { label: 'Skor', render: r => `<b>${U.fmtNum(r.score)}</b> ${r.is_passed ? '<span class="badge ok">lulus</span>' : r.is_passed === false ? '<span class="badge danger">tidak</span>' : ''}` },
        { label: 'B/S/K', render: r => `${r.correct_count}/${r.wrong_count}/${r.blank_count}` },
        { label: 'Terbit', render: r => r.published_at ? U.fmtDateTime(r.published_at) : '<span class="badge warn">belum</span>' },
      ], rows) : UI.empty('Belum ada hasil pada sesi ini')}
      <div class="btn-row"><button class="btn teal" id="btn-pub-res">Terbitkan Hasil ke Peserta</button>
      <a class="btn ghost" href="#/admin/sesi-cbt">Kembali</a></div></div>`;
    document.getElementById('btn-pub-res').addEventListener('click', () =>
      UI.confirm('Terbitkan hasil CBT sesi ini? Peserta akan dinotifikasi.', async () => {
        try { const n = await DB.publishCbtResults(params.sessionId); UI.toast((n || 0) + ' hasil diterbitkan.'); Cbt.results(c, params); }
        catch (e) { UI.err(U.friendlyError(e)); }
      }, 'Terbitkan'));
  };

  // ================= PESERTA: MASUK UJIAN =================
  Cbt.entry = async function (c) {
    Cbt.stopTimer();
    c.innerHTML = UI.loading();
    const apps = (await DB.myApplications()).filter(a => ['verifikasi_ms', 'diproses'].includes(a.status));
    if (!apps.length) {
      c.innerHTML = `${UI.breadcrumb(['Pelamar', 'CBT'])}<div class="card">${UI.empty('Belum dapat mengikuti CBT', 'CBT tersedia bagi pelamar yang dinyatakan MS administrasi')}</div>`;
      return;
    }
    const app = apps[0];
    const session = await DB.findMyCbtSession(app).catch(() => null);
    if (!session) {
      c.innerHTML = `${UI.breadcrumb(['Pelamar', 'CBT'])}<div class="card">${UI.empty('Belum ada sesi CBT aktif', 'Tunggu jadwal CBT diterbitkan panitia')}</div>`;
      return;
    }
    const results = await DB.myCbtResults(app.id).catch(() => []);
    const finished = results.some(r => r.attempt_id);
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'CBT', session.title])}
      <div class="card"><h2>${U.esc(session.title)}</h2>
        <div class="grid cols-3">
          ${UI.statCard('Jendela Ujian', U.fmtDateTime(session.start_at), 's.d. ' + U.fmtDateTime(session.end_at), 'accent-navy')}
          ${UI.statCard('Durasi', session.duration_minutes + ' menit', session.question_count + ' soal', 'accent-teal')}
          ${UI.statCard('Passing Grade', U.fmtNum(session.passing_grade), '', 'accent-ok')}
        </div>
        ${finished ? `<div class="success-box">Anda telah menyelesaikan ujian ini. Lihat hasil pada menu Hasil Seleksi.</div>` : `
        <div class="form-grid">
          ${UI.field('Token Ujian', UI.input('cbt-token', '', 'text', 'placeholder="Diberikan panitia saat ujian" autocomplete="off"'))}
        </div>
        <div class="btn-row"><button class="btn teal" id="btn-start">Mulai Ujian</button></div>
        <p class="muted">Sesi dipulihkan otomatis bila browser tertutup di tengah ujian — jawaban tersimpan di server setiap kali dipilih.</p>`}
      </div>`;
    if (!finished) {
      document.getElementById('btn-start').addEventListener('click', async () => {
        const token = document.getElementById('cbt-token').value.trim();
        if (!token) return UI.err('Masukkan token ujian.');
        try {
          const payload = await DB.backend.rpc('start_cbt_attempt', { p_session_id: session.id, p_token: token });
          if (!payload || !payload.questions) throw new Error('Gagal memulai ujian.');
          sessionStorage.setItem('sirek-cbt-token', token);
          Router.go('cbt/ujian/' + payload.attempt_id);
        } catch (e) { UI.err(U.friendlyError(e)); }
      });
    }
  };

  // ================= PESERTA: ANTARMUKA UJIAN =================
  Cbt.exam = async function (c, params) {
    Cbt.stopTimer();
    c.innerHTML = UI.loading('Memulihkan sesi ujian...');
    const token = sessionStorage.getItem('sirek-cbt-token');
    if (!token) { Router.go('app/cbt'); return; }
    let payload;
    try {
      payload = await DB.backend.rpc('start_cbt_attempt', { p_session_id: params.sessionId, p_token: token });
    } catch (e) {
      c.innerHTML = `<div class="card">${UI.errorBox(U.friendlyError(e))}<a class="btn ghost" href="#/app/cbt">Kembali ke halaman CBT</a></div>`;
      return;
    }
    const attemptId = payload.attempt_id;
    const deadline = new Date(payload.deadline).getTime();
    const questions = payload.questions;
    const answers = {};   // qid -> optionId
    const flags = {};     // qid -> bool
    let idx = 0;

    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'CBT', payload.title])}
      <div class="cbt-wrap">
        <div class="card cbt-header">
          <div><h2 style="margin:0">${U.esc(payload.title)}</h2>
          <small class="muted">${U.esc(Auth.fullName())} · ${questions.length} soal</small></div>
          <div class="cbt-timer" id="cbt-timer">--:--</div>
        </div>
        <div class="card">
          <div class="q-grid" id="q-grid"></div>
          <div class="btn-row" style="justify-content:space-between">
            <button class="btn ghost" id="btn-prev">‹ Sebelumnya</button>
            <button class="btn danger" id="btn-finish">Selesai Ujian</button>
            <button class="btn ghost" id="btn-next">Berikutnya ›</button>
          </div>
        </div>
        <div class="q-card" id="q-card"></div>
      </div>`;

    const grid = document.getElementById('q-grid');
    const qcard = document.getElementById('q-card');
    const timerEl = document.getElementById('cbt-timer');

    const renderGrid = () => {
      grid.innerHTML = questions.map((q, i) =>
        `<button class="q-nav-btn ${answers[q.id] ? 'answered' : ''} ${i === idx ? 'current' : ''} ${flags[q.id] ? 'flagged' : ''}" data-i="${i}" aria-label="Soal ${i + 1}">${i + 1}</button>`).join('');
      grid.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { idx = +b.dataset.i; render(); }));
    };

    const save = async (qid) => {
      try {
        const r = await DB.backend.rpc('save_cbt_answer', {
          p_attempt_id: attemptId, p_question_id: qid,
          p_option_id: answers[qid] || null, p_flagged: !!flags[qid],
        });
        if (r && r.finished) { Cbt.stopTimer(); UI.toast('Waktu habis — ujian diakhiri otomatis.', 'warn'); Router.go('app/hasil'); }
      } catch (e) { UI.err('Jawaban gagal tersimpan: ' + U.friendlyError(e)); }
    };

    const render = () => {
      const q = questions[idx];
      qcard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem">
          <b>Soal ${idx + 1} dari ${questions.length}</b>
          <label class="checkbox-row"><input type="checkbox" id="cbt-flag" ${flags[q.id] ? 'checked' : ''}> Tandai untuk ditinjau</label>
        </div>
        <p style="font-size:1.02rem">${U.esc(q.text)}</p>
        ${q.options.map(o => `
          <label class="opt-row ${answers[q.id] === o.id ? 'selected' : ''}">
            <input type="radio" name="opt" value="${U.esc(o.id)}" ${answers[q.id] === o.id ? 'checked' : ''}>
            <span class="opt-label">${U.esc(o.label)}</span><span>${U.esc(o.text)}</span>
          </label>`).join('')}
        <div class="btn-row" style="margin-top:.8rem">
          <button class="btn warn small" id="btn-clear">Bersihkan Jawaban</button>
        </div>`;
      qcard.querySelectorAll('input[name="opt"]').forEach(r => r.addEventListener('change', () => {
        answers[q.id] = r.value;
        save(q.id); renderGrid();
        qcard.querySelectorAll('.opt-row').forEach(el => el.classList.toggle('selected', el.querySelector('input').checked));
      }));
      document.getElementById('cbt-flag').addEventListener('change', (e) => {
        flags[q.id] = e.target.checked; save(q.id); renderGrid();
      });
      document.getElementById('btn-clear').addEventListener('click', () => {
        delete answers[q.id]; save(q.id); render(); renderGrid();
      });
      renderGrid();
      document.getElementById('btn-prev').disabled = idx === 0;
      document.getElementById('btn-next').disabled = idx === questions.length - 1;
    };

    document.getElementById('btn-prev').addEventListener('click', () => { if (idx > 0) { idx--; render(); } });
    document.getElementById('btn-next').addEventListener('click', () => { if (idx < questions.length - 1) { idx++; render(); } });
    document.getElementById('btn-finish').addEventListener('click', () =>
      UI.confirm(`Kumpulkan jawaban sekarang? ${Object.keys(answers).length}/${questions.length} soal terjawab. Jawaban yang belum terjawap dianggap kosong.`,
        () => Cbt.doFinish(c, attemptId), 'Kumpulkan'));

    const tick = () => {
      const remain = deadline - Date.now();
      if (remain <= 0) {
        timerEl.textContent = 'WAKTU HABIS';
        UI.toast('Waktu ujian berakhir. Jawaban dikumpulkan otomatis.', 'warn');
        Cbt.doFinish(c, attemptId);
        return;
      }
      const m = Math.floor(remain / 60000), s = Math.floor((remain % 60000) / 1000);
      timerEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      timerEl.classList.toggle('warning', remain < 5 * 60000);
    };
    tick();
    Cbt.timer = setInterval(tick, 1000);
    render();
  };

  Cbt.doFinish = async function (c, attemptId) {
    Cbt.stopTimer();
    sessionStorage.removeItem('sirek-cbt-token');
    try {
      const res = await DB.backend.rpc('finish_cbt_attempt', { p_attempt_id: attemptId });
      await DB.logActivity('selesai_cbt', 'cbt_attempts', attemptId);
      c.innerHTML = `${UI.breadcrumb(['Pelamar', 'CBT', 'Hasil'])}
        <div class="card" style="text-align:center">
          <h2>Ujian Selesai</h2>
          <div class="grid cols-4">
            ${UI.statCard('Skor', U.fmtNum(res.score), res.is_passed === null ? 'Passing grade belum ditetapkan' : res.is_passed ? 'Melewati passing grade' : 'Di bawah passing grade', 'accent-teal')}
            ${UI.statCard('Benar', res.correct_count, 'dari ' + res.question_count, 'accent-ok')}
            ${UI.statCard('Salah', res.wrong_count, '', 'accent-warn')}
            ${UI.statCard('Kosong', res.blank_count, '', 'accent-navy')}
          </div>
          <p class="muted">Hasil resmi diumumkan panitia melalui notifikasi.</p>
          <a class="btn primary" href="#/app/dashboard">Kembali ke Dashboard</a>
        </div>`;
      Notifications.refreshCount();
    } catch (e) { UI.err(U.friendlyError(e)); }
  };

  Cbt.register = function (R) {
    R.add('admin/bank-soal', Cbt.banks);
    R.add('admin/bank-soal/:bankId', Cbt.questions);
    R.add('admin/sesi-cbt', Cbt.sessions);
    R.add('app/cbt', Cbt.entry);
    R.add('cbt/ujian/:sessionId', Cbt.exam);
  };

  window.Views = window.Views || {};
  window.Views.Cbt = Cbt;
})();
