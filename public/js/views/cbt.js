// ============================================================
// SIREK — CBT peserta: masuk ujian (token), antarmuka ujian
// (timer, navigasi soal, autosave), pengumpulan & hasil
// ============================================================
(function () {
  const U = window.U, UI = window.UI;
  const App = () => window.App;

  const Cbt = { state: null, timer: null, saveQueue: new Set() };

  Cbt.stopTimer = function () { if (Cbt.timer) { clearInterval(Cbt.timer); Cbt.timer = null; } };

  // ---------- Pilih sesi & masuk token ----------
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
        ${finished ? `<div class="error-box" style="background:var(--info-soft);color:var(--deep-2)">Anda telah menyelesaikan ujian ini. Lihat hasil pada menu Hasil Seleksi.</div>` : `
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
          Router.go('cbt/ujian/' + payload.attempt_id);
        } catch (e) { UI.err(e.message); }
      });
    }
  };

  // ---------- Antarmuka ujian ----------
  Cbt.exam = async function (c, params) {
    Cbt.stopTimer();
    c.innerHTML = UI.loading('Memulihkan sesi ujian...');
    let payload;
    try {
      payload = await DB.backend.rpc('start_cbt_attempt', { p_session_id: params.sessionId || params.id, p_token: params.token || 'RESUME' });
    } catch (e) {
      // percobaan resume tanpa token tidak valid → minta token ulang
      c.innerHTML = `<div class="card">${UI.errorBox('Sesi tidak dapat dipulihkan: ' + U.esc(e.message))}
        <a class="btn ghost" href="#/app/cbt">Kembali ke halaman CBT</a></div>`;
      return;
    }
    // Untuk resume: RPC start dengan token salah akan ditolak; simpan token di sessionStorage hanya selama ujian.
    const token = params.token || sessionStorage.getItem('sirek-cbt-token');
    if (!token) { Router.go('app/cbt'); return; }
    try {
      payload = await DB.backend.rpc('start_cbt_attempt', { p_session_id: params.sessionId || params.id, p_token: token });
    } catch (e) {
      c.innerHTML = `<div class="card">${UI.errorBox(U.esc(e.message))}<a class="btn ghost" href="#/app/cbt">Kembali</a></div>`;
      return;
    }
    sessionStorage.setItem('sirek-cbt-token', token);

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
        `<button class="q-nav-btn ${answers[q.id] ? 'answered' : ''} ${i === idx ? 'current' : ''} ${flags[q.id] ? 'flagged' : ''}" data-i="${i}">${i + 1}</button>`).join('');
      grid.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { idx = +b.dataset.i; render(); }));
    };

    const save = async (qid) => {
      Cbt.saveQueue.add(qid);
      try {
        const r = await DB.backend.rpc('save_cbt_answer', {
          p_attempt_id: attemptId, p_question_id: qid,
          p_option_id: answers[qid] || null, p_flagged: !!flags[qid],
        });
        if (r && r.finished) { Cbt.stopTimer(); UI.toast('Waktu habis — ujian diakhiri otomatis.', 'warn'); Router.go('app/hasil'); }
      } catch (e) { UI.err('Jawaban gagal tersimpan: ' + e.message + ' — akan dicoba ulang.'); }
      finally { Cbt.saveQueue.delete(qid); }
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
      App().renderNotifications();
    } catch (e) { UI.err(e.message); }
  };

  Cbt.register = function (R) {
    R.add('app/cbt', Cbt.entry);
    R.add('cbt/ujian/:sessionId', Cbt.exam);
  };

  window.Views = window.Views || {};
  window.Views.Cbt = Cbt;
})();
