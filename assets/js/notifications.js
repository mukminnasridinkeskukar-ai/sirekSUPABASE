// ============================================================
// SIREK v2 — notifications.js: panel lonceng notifikasi pada shell
// dan halaman notifikasi pelamar (tandai dibaca / tandai semua).
// ============================================================
(function () {
  const U = window.U, UI = window.UI;

  const Notif = { cache: null };

  Notif.refresh = async function () {
    Notif.cache = await DB.listMyNotifications();
    return Notif.cache;
  };

  Notif.refreshCount = async function () {
    const list = await Notif.refresh();
    const unread = list.filter(n => !n.is_read).length;
    const c = document.getElementById('notif-count');
    if (c) { c.textContent = unread; c.style.display = unread ? '' : 'none'; }
    return list;
  };

  Notif.togglePanel = async function () {
    const panel = document.getElementById('notif-panel');
    if (!panel) return;
    if (panel.style.display !== 'none' && panel.classList.contains('notif-panel')) { panel.style.display = 'none'; return; }
    const list = await Notif.refreshCount();
    panel.className = 'notif-panel';
    panel.style.display = 'block';
    panel.innerHTML = `<h3 style="margin-top:0">${U.icon('bell', 16)} Notifikasi</h3>
      ${list.length ? list.map(n => `
        <div class="doc-item" style="opacity:${n.is_read ? .6 : 1}">
          <div class="d-info">
            <b style="font-size:.9rem">${U.esc(n.title)}</b>
            <div class="muted" style="font-size:.8rem">${U.esc(n.body || '')}</div>
            <div class="muted" style="font-size:.72rem">${U.fmtDateTime(n.created_at)}</div>
          </div>
          ${n.is_read ? '' : `<button class="btn small teal" data-read="${U.esc(n.id)}">Dibaca</button>`}
        </div>`).join('') : UI.empty('Tidak ada notifikasi')}
      ${list.some(n => !n.is_read) ? '<button class="btn small ghost" id="btn-read-all">Tandai semua dibaca</button>' : ''}`;
    panel.querySelectorAll('[data-read]').forEach(b => b.addEventListener('click', async () => {
      try {
        await DB.markNotificationRead(b.dataset.read);
        await Notif.refreshCount();
        Notif.togglePanel(); Notif.togglePanel(); // render ulang panel
      } catch (e) { UI.err(U.friendlyError(e)); }
    }));
    const ra = panel.querySelector('#btn-read-all');
    if (ra) ra.addEventListener('click', async () => {
      try {
        await DB.markAllNotificationsRead();
        await Notif.refreshCount();
        Notif.togglePanel(); Notif.togglePanel();
      } catch (e) { UI.err(U.friendlyError(e)); }
    });
  };

  // Halaman notifikasi pelamar
  Notif.page = async function (c) {
    c.innerHTML = UI.loading();
    const list = await Notif.refresh();
    c.innerHTML = `
      ${UI.breadcrumb(['Pelamar', 'Notifikasi'])}
      <div class="card"><h2>Notifikasi</h2>
      <div class="btn-row" style="margin-bottom:.8rem"><button class="btn small ghost" id="btn-readall">Tandai semua dibaca</button></div>
      ${list.length ? list.map(n => `<div class="doc-item" style="opacity:${n.is_read ? .65 : 1}">
        <div class="d-info"><b>${U.esc(n.title)}</b>
          <div class="muted" style="font-size:.85rem">${U.esc(n.body || '')}</div>
          <div class="muted" style="font-size:.72rem">${U.fmtDateTime(n.created_at)} · ${U.esc(n.kind)}</div></div>
        ${n.is_read ? '' : `<button class="btn small teal" data-read="${U.esc(n.id)}">Dibaca</button>`}
      </div>`).join('') : UI.empty('Belum ada notifikasi')}</div>`;
    c.querySelectorAll('[data-read]').forEach(b => b.addEventListener('click', async () => {
      await DB.markNotificationRead(b.dataset.read);
      Notif.page(c);
    }));
    document.getElementById('btn-readall').addEventListener('click', async () => {
      await DB.markAllNotificationsRead(); Notif.page(c);
    });
  };

  Notif.register = function (R) {
    R.add('app/notifikasi', Notif.page);
  };

  window.Views = window.Views || {};
  window.Views.Notifications = Notif;
})();
