/* ==================================================================
   js/announcements.js — MODUL PENGUMUMAN (SIREK v2.3.1, tambahan baru)
   ------------------------------------------------------------------
   Fitur TAMBAHAN di atas sistem yang sudah berjalan — tidak mengubah,
   menghapus, atau membangun ulang modul apa pun:
   - Semua akun  : halaman #/pengumuman (kartu, filter prioritas & status
                   baca, detail, lampiran PDF view-only), badge belum-baca
                   di sidebar, panel "Pengumuman Terbaru" pada dashboard.
   - Publik      : v2.3.1 — pengumuman ber-flag "publik" (patch 19) tampil
                   juga di LANDING PAGE sebelum login (bagian Pengumuman
                   Resmi); lampiran PDF tetap privat (harus login).
   - Superadmin  : halaman #/admin/pengumuman (buat/edit/terbitkan/arsip/
                   hapus, upload PDF, statistik pembacaan).
   - Data       : Supabase PostgreSQL (tabel announcements +
                   announcement_reads, patch 18) via klien yang SUDAH ADA
                   (SirekSupabase.client()) — bukan localStorage.
   - Status baca tersimpan di database → konsisten lintas perangkat.
   - Lampiran   : bucket Storage PRIVAT 'pengumuman' (PDF ≤ 5 MB, satu-
                   satunya format), akses via SIGNED URL berumur pendek;
                   pengguna non-Superadmin hanya mendapat LIHAT DOKUMEN
                   di viewer dalam aplikasi, tanpa tombol unduh dan tanpa
                   URL publik permanen.
   - Keamanan   : ditegakkan server-side oleh RLS patch 18 (baca sesuai
                   sasaran role; kelola hanya superadmin) + patch 19
                   (pengunjung anon hanya melihat terbit + waktu publikasi
                   tiba + flag is_public). Role memakai identitas SIREK
                   yang sudah ada — tidak ada role baru.
   ================================================================== */

(function () {
  var BUCKET = 'pengumuman';
  var SIGNED_TTL = 600;              /* signed URL 10 menit */
  var PDF_MAX = 5 * 1024 * 1024;     /* 5 MB */
  var DASH_MAX = 3;                  /* jumlah pengumuman di dashboard */

  /* ---------- Kategori prioritas (E) — warna & ikon konsisten di seluruh akun ---------- */
  var PRI = {
    segera:  { label: 'SEGERA',  badge: 'b-dan',  icon: 'alert',  cls: 'ann-segera'  },
    penting: { label: 'PENTING', badge: 'b-warn', icon: 'alertc', cls: 'ann-penting' },
    biasa:   { label: 'BIASA',   badge: 'b-info', icon: 'info',   cls: 'ann-biasa'   }
  };
  var STATUS_LABEL = { draft: 'Draft', terbit: 'Terbit', arsip: 'Arsip' };
  var STATUS_BADGE = { draft: 'b-gray', terbit: 'b-ok', arsip: 'b-gray' };

  /* State modul — SEMUA dari Supabase; tidak ada cache localStorage sendiri */
  var S = {
    items: [],        /* seluruh baris yang boleh dilihat sesi ini (RLS) */
    reads: {},        /* announcement_id -> read_at (milik sesi) */
    readCount: {},    /* announcement_id -> jumlah pembaca (superadmin) */
    loaded: false,
    fetchedAt: 0,
    pri: '', read: '',          /* filter halaman pengumuman */
    aPri: '', aStatus: ''       /* filter halaman kelola (superadmin) */
  };

  /* ---------- Akses ke sistem yang sudah berjalan ---------- */
  function sb() { return (window.SirekSupabase && SirekSupabase.client()) || null; }
  function isSuper() {
    var u = me();
    return !!u && (u.role === 'superadmin' || (Array.isArray(u.roles) && u.roles.indexOf('superadmin') >= 0));
  }
  function myRoles() {
    var u = me(); if (!u) return [];
    var r = Array.isArray(u.roles) ? u.roles : [u.role];
    return r.filter(function (x) { return !!x; });
  }

  /* ---------- Util ringan ---------- */
  function iso(d) { return new Date(d).toISOString(); }
  function isPublished(a) { return a.status === 'terbit' && (!a.published_at || new Date(a.published_at) <= new Date()); }
  function recipientsOf(a) { return Array.isArray(a.recipient_roles) ? a.recipient_roles : []; }
  function recipientsText(arr) {
    if (!arr || !arr.length) return '—';
    if (arr.indexOf('*') >= 0) return 'Semua akun';
    return arr.map(function (r) { return (ROLES[r] && ROLES[r].label) || r; }).join(', ');
  }
  function priBadge(a) {
    var p = PRI[a.priority] || PRI.biasa;
    return '<span class="badge ' + p.badge + '">' + I(p.icon, '') + ' ' + p.label + '</span>';
  }
  function statusBadge(a) { return '<span class="badge ' + (STATUS_BADGE[a.status] || 'b-gray') + '">' + (STATUS_LABEL[a.status] || a.status) + '</span>'; }

  /* ---------- Data layer (Supabase, sesuai E.8) ----------
     Pengunjung anon (belum login, landing page) memakai jalur yang sama:
     tanpa sesi, klien Supabase memakai role anon dan RLS patch 19 hanya
     mengembalikan pengumuman terbit + is_public. Catatan baca hanya
     diambil bila pengguna sudah login. */
  function fetchVisible() {
    var c = sb(); if (!c) return Promise.resolve();
    var u = me();
    return c.from('announcements')
      .select('*')
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(200)
      .then(function (r) {
        if (r.error) { console.warn('[Pengumuman] gagal memuat:', r.error.message); return; }
        S.items = r.data || [];
        if (!u) { S.reads = {}; S.loaded = true; S.fetchedAt = Date.now(); return; }
        return c.from('announcement_reads')
          .select('announcement_id,read_at')
          .eq('user_id', u.id)
          .then(function (r2) {
            S.reads = {};
            (r2.data || []).forEach(function (x) { S.reads[x.announcement_id] = x.read_at; });
            S.loaded = true; S.fetchedAt = Date.now();
          });
      });
  }
  function ensureData() {
    if (!sb()) return Promise.resolve();
    var h = location.hash || '#/';
    if (!me() && h !== '#/' && h !== '#') return Promise.resolve();   /* anon hanya di landing */
    if (S.loaded && Date.now() - S.fetchedAt < 30000) return Promise.resolve();
    return fetchVisible();
  }
  function refreshData() { return fetchVisible(); }

  function visibleItems() { return S.items.filter(isPublished); }
  /* Layak tampil di landing publik (patch 19): terbit + waktu tiba + flag publik.
     Penegakan sesungguhnya ada di RLS server; ini penyaring tampilan klien. */
  function isPublicItem(a) { return isPublished(a) && a.is_public !== false; }
  function unreadCount() {
    return visibleItems().filter(function (a) { return !S.reads[a.id]; }).length;
  }
  function readCountOf(id) { return S.readCount[id] || 0; }

  function markRead(id) {
    if (S.reads[id]) return Promise.resolve();
    var u = me(); var c = sb();
    if (!u || !c) return Promise.resolve();
    return c.from('announcement_reads')
      .upsert({ announcement_id: id, user_id: u.id },
              { onConflict: 'announcement_id,user_id', ignoreDuplicates: true })
      .then(function (r) {
        if (r.error) { console.warn('[Pengumuman] status baca gagal:', r.error.message); return; }
        S.reads[id] = new Date().toISOString();   /* tebalik dari jawaban server agar UI responsif */
        updateBadgeDOM();
      });
  }
  function markAllRead() {
    var list = visibleItems().filter(function (a) { return !S.reads[a.id]; });
    if (!list.length) { toast('Semua pengumuman sudah ditandai dibaca.', 'info'); return Promise.resolve(); }
    return Promise.all(list.map(function (a) { return markRead(a.id); }))
      .then(function () { toast(list.length + ' pengumuman ditandai sudah dibaca.', 'ok'); });
  }

  /* ---------- Badge sidebar (indikator belum dibaca, B) ---------- */
  function updateBadgeDOM() {
    var n = unreadCount();
    var el = document.querySelector('a.nav-link[href="#/pengumuman"]');
    if (!el) return;
    var b = el.querySelector('.nav-badge');
    if (n > 0) {
      if (!b) { b = document.createElement('span'); b.className = 'nav-badge'; el.appendChild(b); }
      b.textContent = n;
    } else if (b) { b.remove(); }
  }

  /* ---------- Panel dashboard "Pengumuman Terbaru" (B) ---------- */
  function dashboardPanelHTML() {
    var list = visibleItems().slice(0, DASH_MAX);
    var body = list.length ? list.map(function (a) {
      var p = PRI[a.priority] || PRI.biasa;
      var unread = !S.reads[a.id];
      return '<div class="notif-item' + (unread ? ' unread' : '') + ' ann-card ' + p.cls + '" style="cursor:pointer" data-ann-open="' + a.id + '">' +
        '<div class="notif-ico ' + (p.badge === 'b-dan' ? 'si-dan' : p.badge === 'b-warn' ? 'si-warn' : 'si-info') + '">' + I(p.icon) + '</div>' +
        '<div style="flex:1"><div class="notif-title">' + priBadge(a) + ' ' + esc(a.title) + '</div>' +
        '<div class="notif-body">' + esc(summaryOf(a.content)) + '</div>' +
        '<div class="notif-time">' + fmtDT(a.published_at || a.created_at) + ' · ' + timeAgo(a.published_at || a.created_at) +
        (a.attachment_name ? ' · ' + I('folder') + ' PDF' : '') + '</div></div>' +
        (unread ? '<div class="unread-dot"></div>' : '') + '</div>';
    }).join('') : emptyState('mega', 'Belum ada pengumuman', 'Pengumuman resmi Dinas akan tampil di sini.', '');
    return '<div class="card mb-24" id="ann-dash"><div class="card-h between">' +
      '<b>' + I('mega') + ' Pengumuman Terbaru</b>' +
      '<button class="btn btn-out btn-sm" data-nav="#/pengumuman">Lihat Semua' + (unreadCount() ? ' (' + unreadCount() + ')' : '') + '</button></div>' +
      '<div class="card-b">' + body + '</div></div>';
  }
  function injectDashboard() {
    var content = document.querySelector('.content');
    if (!content || document.getElementById('ann-dash')) return;
    content.insertAdjacentHTML('afterbegin', dashboardPanelHTML());
  }

  function summaryOf(text) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    return t.length > 180 ? t.slice(0, 177) + '…' : t;
  }

  /* ---------- Panel landing publik (v2.3.1, patch 19: tampil sebelum login) ----------
     Mengisi <div id="ann-publik"> pada bagian "Pengumuman Resmi" landing page.
     Seksi disembunyikan bila belum ada pengumuman publik — landing page
     tampil persis seperti sebelumnya. */
  var PUB_MAX = 4;
  function publikCardsHTML() {
    var list = visibleItems().filter(function (a) { return isPublicItem(a); }).slice(0, PUB_MAX);
    if (!list.length) return '';
    return list.map(function (a) {
      var p = PRI[a.priority] || PRI.biasa;
      return '<div class="card ann-card ' + p.cls + '"><div class="card-b">' +
        priBadge(a) +
        '<h4 style="margin:10px 0 4px">' + esc(a.title) + '</h4>' +
        '<div class="muted" style="font-size:.9rem;min-height:40px">' + esc(summaryOf(a.content)) + '</div>' +
        '<div class="between mt-8" style="flex-wrap:wrap;gap:6px"><span class="small muted">' + I('clock') + ' ' + fmtDT(a.published_at || a.created_at) + '</span>' +
        '<button class="btn btn-pri btn-sm" data-ann-open="' + a.id + '">Baca Selengkapnya</button></div>' +
      '</div></div>';
    }).join('');
  }
  function fillLanding() {
    var sec = document.getElementById('pengumuman');
    var el = document.getElementById('ann-publik');
    if (!el || !sec) return;
    var html = publikCardsHTML();
    if (!html) { sec.style.display = 'none'; return; }   /* tanpa pengumuman publik → landing polos seperti sebelumnya */
    sec.style.display = '';
    el.innerHTML = html;
  }

  /* ---------- Halaman PENGUMUMAN (semua akun, C/B) ---------- */
  function pengumumanView() {
    return pageHead('Pengumuman', 'Pengumuman resmi Dinas Kesehatan Kabupaten Kutai Kartanegara untuk akun Anda.') +
      '<div class="between mb-12"><span class="small muted"><b id="ann-count">' + visibleItems().length + '</b> pengumuman · ' + unreadCount() + ' belum dibaca</span>' +
      '<span><button class="btn btn-out btn-sm" data-ann-ui="mark-all">' + I('checkc') + ' Tandai Semua Dibaca</button>' +
      '<button class="btn btn-ghost btn-sm" data-ann-ui="refresh">' + I('refresh') + ' Muat Ulang</button></span></div>' +
      '<div class="card mb-12"><div class="card-b between" style="flex-wrap:wrap;gap:8px">' +
        '<select class="select" id="ann-f-pri" aria-label="Filter prioritas"><option value="">Semua Prioritas</option>' +
          '<option value="segera"' + (S.pri === 'segera' ? ' selected' : '') + '>SEGERA</option>' +
          '<option value="penting"' + (S.pri === 'penting' ? ' selected' : '') + '>PENTING</option>' +
          '<option value="biasa"' + (S.pri === 'biasa' ? ' selected' : '') + '>BIASA</option></select>' +
        '<select class="select" id="ann-f-read" aria-label="Filter status pembacaan"><option value="">Semua Status Baca</option>' +
          '<option value="unread"' + (S.read === 'unread' ? ' selected' : '') + '>Belum Dibaca</option>' +
          '<option value="read"' + (S.read === 'read' ? ' selected' : '') + '>Sudah Dibaca</option></select>' +
      '</div></div>' +
      '<div id="ann-list">' + listHTML() + '</div>' +
      (isSuper() ? '<div class="small muted mt-8">Sebagai Superadmin: kelola pengumuman melalui menu <a href="#/admin/pengumuman"><b>Kelola Pengumuman</b></a>.</div>' : '');
  }
  function applyUserFilters(list) {
    return list.filter(function (a) {
      if (S.pri && a.priority !== S.pri) return false;
      var read = !!S.reads[a.id];
      if (S.read === 'read' && !read) return false;
      if (S.read === 'unread' && read) return false;
      return true;
    });
  }
  function listHTML() {
    var list = applyUserFilters(visibleItems());
    if (!list.length) return '<div class="card"><div class="card-b">' + emptyState('mega', 'Tidak ada pengumuman', 'Belum ada pengumuman yang cocok dengan filter Anda.', '') + '</div></div>';
    return list.map(function (a) {
      var p = PRI[a.priority] || PRI.biasa;
      var unread = !S.reads[a.id];
      return '<div class="card ann-card ' + p.cls + ' mb-12"><div class="card-b">' +
        '<div class="between" style="flex-wrap:wrap;gap:6px">' + priBadge(a) +
          (unread ? '<span class="badge b-em">Baru · Belum dibaca</span>' : '<span class="badge b-gray">Sudah dibaca</span>') +
          (a.attachment_name ? '<span class="badge b-teal">' + I('folder') + ' ' + esc(a.attachment_name) + '</span>' : '') +
        '</div>' +
        '<h4 style="margin:10px 0 4px">' + esc(a.title) + '</h4>' +
        '<div class="muted" style="font-size:.9rem">' + esc(summaryOf(a.content)) + '</div>' +
        '<div class="between mt-8" style="flex-wrap:wrap;gap:6px"><span class="small muted">' + I('clock') + ' ' + fmtDT(a.published_at || a.created_at) + ' · ' + timeAgo(a.published_at || a.created_at) +
          ' · Sasaran: ' + esc(recipientsText(recipientsOf(a))) + '</span>' +
          '<button class="btn btn-pri btn-sm" data-ann-open="' + a.id + '">Baca Selengkapnya</button></div>' +
      '</div></div>';
    }).join('');
  }
  function renderUserList() {
    var el = document.getElementById('ann-list');
    if (el) el.innerHTML = listHTML();
    var c = document.getElementById('ann-count');
    if (c) c.textContent = visibleItems().length;
    updateBadgeDOM();
  }

  /* ---------- Detail pengumuman (modal, tandai dibaca) ----------
     Pengunjung anon (landing): tanpa sasaran/status-baca; lampiran
     mengarahkan ke halaman masuk karena Storage tetap privat. */
  function openDetail(id) {
    var a = S.items.find(function (x) { return x.id === id; });
    if (!a) { toast('Pengumuman tidak ditemukan — muat ulang halaman.', 'warn'); return; }
    var anon = !me();
    if (!anon) markRead(id);
    openModal({
      title: priBadge(a) + ' ' + esc(a.title),
      body:
        '<div class="small muted mb-8">' + I('clock') + ' ' + fmtDT(a.published_at || a.created_at) +
        (anon ? '' :
          ' · Sasaran: ' + esc(recipientsText(recipientsOf(a))) +
          ' · <span class="badge ' + (S.reads[id] ? 'b-gray' : 'b-em') + '">' + (S.reads[id] ? 'Sudah dibaca' : 'Baru') + '</span>') +
        '</div>' +
        '<div style="white-space:pre-wrap;line-height:1.65">' + esc(a.content) + '</div>' +
        (a.attachment_name ?
          '<div class="callout mt-16">' + I('folder') + '<div><b>Lampiran PDF:</b> ' + esc(a.attachment_name) +
          (a.attachment_size ? ' (' + Math.ceil(a.attachment_size / 1024) + ' KB)' : '') +
          '<div class="small muted">Dokumen hanya dapat dibaca di dalam aplikasi — tidak tersedia unduhan.</div>' +
          (anon
            ? '<div class="small muted mt-8">' + I('lock') + ' Masuk ke akun Anda untuk melihat dokumen lampiran.</div>'
            : '<button class="btn btn-pri btn-sm mt-8" data-ann-pdf="' + a.id + '">' + I('eye') + ' LIHAT DOKUMEN</button>') +
          '</div></div>' : ''),
      footer: '<div class="modal-f">' + (anon ? '<button class="btn btn-pri" data-nav="#/login">Masuk ke Akun</button>' : '') +
        '<button class="btn btn-out" data-action="modal-close">Tutup</button></div>'
    });
  }

  /* ---------- PDF view-only: signed URL berumur pendek (F) ---------- */
  function openPdf(id) {
    var a = S.items.find(function (x) { return x.id === id; });
    if (!a || !a.attachment_path) { toast('Lampiran tidak tersedia.', 'warn'); return; }
    if (!me()) { toast('Masuk ke akun Anda untuk melihat dokumen lampiran.', 'warn'); nav('#/login'); return; }   /* Storage tetap privat */
    var c = sb();
    if (!c) { toast('Koneksi Supabase belum siap.', 'err'); return; }
    markRead(id);
    toast('Membuka dokumen…', 'info');
    c.storage.from(BUCKET).createSignedUrl(a.attachment_path, SIGNED_TTL)
      .then(function (r) {
        if (r.error || !r.signedURL) { toast('Dokumen tidak dapat dibuka: ' + ((r.error && r.error.message) || 'akses ditolak'), 'err'); return; }
        /* signedURL berumur 10 menit, hanya ada di memori halaman ini; viewer
           dalam aplikasi tanpa tombol unduh (toolbar penampil disembunyikan). */
        openModal({
          doc: true,
          title: I('folder') + ' ' + esc(a.attachment_name),
          body: '<iframe src="' + esc(r.signedURL + '#toolbar=0&navpanes=0') + '" title="Dokumen pengumuman" style="width:100%;height:70vh;border:0"></iframe>' +
                '<div class="small muted mt-8">' + I('lock') + ' Pratinjau view-only (tautan otomatis kedaluwarsa dalam ' + Math.round(SIGNED_TTL / 60) + ' menit).</div>',
          footer: '<div class="modal-f"><button class="btn btn-out" data-action="modal-close">Tutup</button></div>'
        });
      });
  }

  /* ================= SUPERADMIN: KELOLA (C) ================= */
  function annStats() {
    var t = S.items.length, d = 0, tb = 0, ar = 0, baca = 0;
    S.items.forEach(function (a) {
      if (a.status === 'draft') d++; else if (a.status === 'terbit') tb++; else if (a.status === 'arsip') ar++;
      baca += readCountOf(a.id);
    });
    return { total: t, draft: d, terbit: tb, arsip: ar, baca: baca };
  }
  function annAdminView() {
    var st = annStats();
    function statCard(label, val, badgeCls) {
      return '<div class="card"><div class="card-b" style="text-align:center"><div class="stat"><b style="font-size:1.6rem">' + val + '</b><div><span class="badge ' + badgeCls + '">' + label + '</span></div></div></div></div>';
    }
    var rows = S.items.filter(function (a) {
      if (S.aStatus && a.status !== S.aStatus) return false;
      if (S.aPri && a.priority !== S.aPri) return false;
      return true;
    });
    return pageHead('Kelola Pengumuman', 'Buat, terbitkan, arsipkan, dan pantau pengumuman untuk seluruh akun.') +
      '<div class="grid4 mb-16">' +
        statCard('Total', st.total, 'b-gray') + statCard('Terbit', st.terbit, 'b-ok') +
        statCard('Draft', st.draft, 'b-warn') + statCard('Total Pembacaan', st.baca, 'b-info') +
      '</div>' +
      '<div class="between mb-12" style="flex-wrap:wrap;gap:8px">' +
        '<span class="between" style="gap:8px">' +
          '<select class="select" id="ann-a-status" aria-label="Filter status"><option value="">Semua Status</option>' +
            Object.keys(STATUS_LABEL).map(function (k) { return '<option value="' + k + '"' + (S.aStatus === k ? ' selected' : '') + '>' + STATUS_LABEL[k] + '</option>'; }).join('') + '</select>' +
          '<select class="select" id="ann-a-pri" aria-label="Filter prioritas"><option value="">Semua Prioritas</option>' +
            Object.keys(PRI).map(function (k) { return '<option value="' + k + '"' + (S.aPri === k ? ' selected' : '') + '>' + PRI[k].label + '</option>'; }).join('') + '</select>' +
        '</span>' +
        '<button class="btn btn-pri" data-ann-ui="new">' + I('plus') + ' Buat Pengumuman</button>' +
      '</div>' +
      '<div class="card"><div class="card-b table-wrap"><table class="tbl"><thead><tr>' +
        '<th>Judul</th><th>Prioritas</th><th>Sasaran</th><th>Status</th><th>Publikasi</th><th>Dibaca</th><th>Aksi</th>' +
      '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (a) {
        var acts = [];
        if (a.status !== 'terbit') acts.push('<button class="btn btn-out btn-sm" data-ann-act="terbit" data-ann-id="' + a.id + '">Terbitkan</button>');
        else acts.push('<button class="btn btn-out btn-sm" data-ann-act="arsip" data-ann-id="' + a.id + '">Arsipkan</button>');
        acts.push('<button class="btn btn-ghost btn-sm" data-ann-act="edit" data-ann-id="' + a.id + '">Edit</button>');
        acts.push('<button class="btn btn-dan btn-sm" data-ann-act="hapus" data-ann-id="' + a.id + '">Hapus</button>');
        return '<tr>' +
          '<td><b>' + esc(a.title) + '</b>' +
          (a.is_public !== false ? ' <span class="badge b-purple" title="Tampil juga di landing page publik">' + I('mega') + ' Publik</span>' : '') +
          (a.attachment_name ? '<div class="small muted">' + I('folder') + ' ' + esc(a.attachment_name) + '</div>' : '') + '</td>' +
          '<td>' + priBadge(a) + '</td>' +
          '<td class="small">' + esc(recipientsText(recipientsOf(a))) + '</td>' +
          '<td>' + statusBadge(a) + '</td>' +
          '<td class="small">' + (a.published_at ? fmtDT(a.published_at) : '—') + '</td>' +
          '<td><span class="badge b-info">' + readCountOf(a.id) + '</span></td>' +
          '<td class="between" style="gap:4px;flex-wrap:wrap">' + acts.join('') + '</td>' +
        '</tr>';
      }).join('') : '<tr><td colspan="7">' + emptyState('mega', 'Belum ada pengumuman', 'Klik Buat Pengumuman untuk menerbitkan informasi kepada akun sasaran.', '') + '</td></tr>') +
      '</tbody></table></div></div>';
  }
  function renderAdminTable() {
    var el = document.getElementById('root');
    if (el && (location.hash || '') === '#/admin/pengumuman') {
      var inner = el.querySelector('.content');
      if (inner) { inner.innerHTML = annAdminView(); updateBadgeDOM(); }
    }
  }

  /* ---------- Statistik pembacaan (superadmin): ambil seluruh catatan ---------- */
  function fetchReadStats() {
    var c = sb(); if (!c || !isSuper()) return Promise.resolve();
    return c.from('announcement_reads').select('announcement_id').limit(5000)
      .then(function (r) {
        if (r.error) return;
        S.readCount = {};
        (r.data || []).forEach(function (x) { S.readCount[x.announcement_id] = (S.readCount[x.announcement_id] || 0) + 1; });
      });
  }

  /* ---------- Formulir buat/edit (C.1–C.7) ---------- */
  var _annEdit = null;   /* baris yang diedit, atau null = buat baru */
  var _annFile = null;   /* File PDF baru terpilih */
  var _annDelPath = null;/* lampiran lama yang harus dihapus saat simpan */
  function openForm(id) {
    if (!isSuper()) { toast('Hanya Superadmin yang dapat mengelola pengumuman.', 'warn'); return; }
    _annFile = null; _annDelPath = null;
    _annEdit = id ? S.items.find(function (x) { return x.id === id; }) : null;
    var a = _annEdit || { title: '', content: '', priority: 'biasa', recipient_roles: ['*'], status: 'draft' };
    var pr = Object.keys(PRI).map(function (k) {
      return '<label class="chip-opt"><input type="radio" name="ann-pri" value="' + k + '"' + (a.priority === k ? ' checked' : '') + '> ' + I(PRI[k].icon) + ' <b>' + PRI[k].label + '</b></label>';
    }).join('');
    var rc = Object.keys(ROLES).map(function (r) {
      return '<label class="chip-opt"><input type="checkbox" data-ann-rcp value="' + r + '"' + (a.recipient_roles.indexOf(r) >= 0 ? ' checked' : '') + '> ' + esc((ROLES[r] && ROLES[r].label) || r) + '</label>';
    }).join('');
    openModal({
      wide: true,
      title: (a.id ? 'Edit' : 'Buat') + ' Pengumuman',
      body:
        '<label class="f-label">Judul Pengumuman *</label>' +
        '<input class="input" id="ann-title" maxlength="150" placeholder="mis. Perpanjangan waktu verifikasi berkas periode I" value="' + esc(a.title) + '">' +
        '<label class="f-label mt-8">Isi Pengumuman *</label>' +
        '<textarea class="input" id="ann-content" rows="6" placeholder="Tulis isi pengumuman secara lengkap…">' + esc(a.content) + '</textarea>' +
        '<label class="f-label mt-8">Kategori Prioritas *</label><div class="chip-row">' + pr + '</div>' +
        '<label class="f-label mt-8">Sasaran Penerima *</label>' +
        '<div class="chip-row"><label class="chip-opt"><input type="checkbox" id="ann-rcp-all"' + (a.recipient_roles.indexOf('*') >= 0 ? ' checked' : '') + '> <b>Semua akun</b></label></div>' +
        '<div class="chip-row">' + rc + '</div>' +
        '<label class="f-label mt-8">Lampiran Dokumen PDF (opsional, maks 5 MB)</label>' +
        '<input type="file" id="ann-file" accept="application/pdf,.pdf" style="max-width:100%">' +
        '<div class="small muted mt-8" id="ann-file-info">' + (a.attachment_name ? 'Lampiran saat ini: <b>' + esc(a.attachment_name) + '</b> — unggah baru untuk mengganti, atau centang hapus.' : 'Belum ada lampiran.') + '</div>' +
        (a.attachment_name ? '<label class="chip-opt mt-8"><input type="checkbox" id="ann-file-del"> Hapus lampiran saat ini</label>' : '') +
        '<label class="f-label mt-8">Status</label>' +
        '<div class="chip-row">' +
          '<label class="chip-opt"><input type="radio" name="ann-status" value="draft"' + (a.status !== 'terbit' ? ' checked' : '') + '> <b>Draft</b> — hanya Superadmin</label>' +
          '<label class="chip-opt"><input type="radio" name="ann-status" value="terbit"' + (a.status === 'terbit' ? ' checked' : '') + '> <b>Terbit</b> — tampil pada sasaran (waktu publikasi otomatis)</label>' +
        '</div>' +
        '<label class="chip-opt mt-16"><input type="checkbox" id="ann-public"' + (a.is_public !== false ? ' checked' : '') + '> <b>Tampilkan di halaman publik</b> — muncul juga di landing page sebelum login</label>',
      okText: 'Simpan',
      onOk: function () { saveForm(); return false; }  /* modal ditutup manual setelah sukses */
    });
    /* Sinkron master "Semua akun" ↔ checkbox per role */
    var all = document.getElementById('ann-rcp-all');
    if (all) all.addEventListener('change', function () {
      document.querySelectorAll('[data-ann-rcp]').forEach(function (cb) { cb.checked = all.checked; });
    });
    var f = document.getElementById('ann-file');
    if (f) f.addEventListener('change', function () {
      _annFile = f.files && f.files[0] ? f.files[0] : null;
      var info = document.getElementById('ann-file-info');
      if (info) info.innerHTML = _annFile ? ('Berkas terpilih: <b>' + esc(_annFile.name) + '</b> (' + Math.ceil(_annFile.size / 1024) + ' KB)') : 'Belum ada berkas baru.';
      var del = document.getElementById('ann-file-del');
      if (del && _annFile) del.checked = false;
    });
  }

  /* Validasi PDF (F): hanya .pdf, MIME application/pdf, maks 5 MB */
  function validatePdf(file) {
    if (!file) return null;
    if (!/\.pdf$/i.test(file.name || '')) return 'Lampiran harus berkas PDF (ekstensi .pdf).';
    if ((file.type || '') !== 'application/pdf') return 'Tipe berkas harus application/pdf.';
    if (file.size > PDF_MAX) return 'Ukuran PDF maksimal 5 MB.';
    if (file.size <= 0) return 'Berkas kosong.';
    return null;
  }
  function collectRecipients() {
    var out = [];
    if (document.getElementById('ann-rcp-all') && document.getElementById('ann-rcp-all').checked) out.push('*');
    document.querySelectorAll('[data-ann-rcp]').forEach(function (cb) {
      if (cb.checked && out.indexOf(cb.value) < 0) out.push(cb.value);
    });
    return out;
  }
  function buildPayload(title, content, priority, recipients, status, prev, isPublic) {
    var p = {
      title: title, content: content, priority: priority,
      recipient_roles: recipients, status: status,
      is_public: isPublic !== false   /* v2.3.1: landing publik (patch 19) */
    };
    if (status === 'terbit' && !(prev && prev.published_at)) p.published_at = iso(new Date()); /* publikasi otomatis */
    return p;
  }
  function saveForm() {
    if (!isSuper()) { toast('Hanya Superadmin yang dapat mengelola pengumuman.', 'warn'); return; }
    var title = (document.getElementById('ann-title').value || '').trim();
    var content = (document.getElementById('ann-content').value || '').trim();
    var priEl = document.querySelector('input[name="ann-pri"]:checked');
    var stEl = document.querySelector('input[name="ann-status"]:checked');
    var recipients = collectRecipients();
    var status = (stEl && stEl.value) || 'draft';
    var delFile = !!(document.getElementById('ann-file-del') && document.getElementById('ann-file-del').checked);
    var isPublic = !!(document.getElementById('ann-public') && document.getElementById('ann-public').checked);

    var err = null;
    if (title.length < 4) err = 'Judul minimal 4 karakter.';
    else if (content.length < 10) err = 'Isi pengumuman minimal 10 karakter.';
    else if (!priEl) err = 'Pilih kategori prioritas.';
    else if (!recipients.length) err = 'Pilih minimal satu sasaran penerima.';
    else if (validatePdf(_annFile)) err = validatePdf(_annFile);
    if (err) { toast(err, 'warn'); return; }

    var prev = _annEdit || null;
    var payload = buildPayload(title, content, priEl.value, recipients, status, prev, isPublic);

    var btn = document.querySelector('#modal-root .modal-f .btn-pri');
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan…'; }

    var c = sb();
    var pathStem = 'ann/ann-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    var upload = _annFile
      ? c.storage.from(BUCKET).upload(pathStem + '.pdf', _annFile, { contentType: 'application/pdf', cacheControl: '3600' })
          .then(function (r) {
            if (r.error) throw new Error('Unggah PDF gagal: ' + r.error.message);
            return { path: pathStem + '.pdf', name: _annFile.name, size: _annFile.size };
          })
      : Promise.resolve(null);

    upload.then(function (att) {
      if (att) { payload.attachment_path = att.path; payload.attachment_name = att.name; payload.attachment_size = att.size; }
      else if (delFile) { payload.attachment_path = null; payload.attachment_name = null; payload.attachment_size = null; }
      return prev && prev.id
        ? c.from('announcements').update(payload).eq('id', prev.id)
        : c.from('announcements').insert(payload);
    }).then(function (r) {
      if (r.error) throw new Error(r.error.message);
      _annDelPath = (delFile || _annFile) && prev && prev.attachment_path ? prev.attachment_path : null;
      if (_annDelPath) { c.storage.from(BUCKET).remove([_annDelPath]); }  /* bersih-bersih fisik; gagal diabaikan */
      toast(prev && prev.id ? 'Pengumuman diperbarui.' : (status === 'terbit' ? 'Pengumuman diterbitkan.' : 'Pengumuman tersimpan sebagai draft.'), 'ok');
      try { audit(me().id, prev && prev.id ? 'ANN_UPDATE' : (status === 'terbit' ? 'ANN_PUBLISH' : 'ANN_DRAFT'), (r.data && r.data[0] && r.data[0].id) || '', title); } catch (e) {}
      closeModal();
      return Promise.all([refreshData(), fetchReadStats()]).then(function () {
        if ((location.hash || '') === '#/admin/pengumuman') renderAdminTable();
        else renderUserList();
        injectDashboardRefresh();
      });
    }).catch(function (e) {
      toast(e.message || 'Gagal menyimpan pengumuman.', 'err');
      if (btn) { btn.disabled = false; btn.textContent = 'Simpan'; }
    });
  }
  function injectDashboardRefresh() {
    var d = document.getElementById('ann-dash');
    if (d) { d.outerHTML = dashboardPanelHTML(); }
  }

  /* ---------- Aksi kelola: terbitkan / arsipkan / hapus ---------- */
  function adminAction(act, id) {
    if (!isSuper()) { toast('Hanya Superadmin yang dapat mengelola pengumuman.', 'warn'); return; }
    var a = S.items.find(function (x) { return x.id === id; });
    if (!a) return;
    var c = sb();
    if (act === 'edit' || act === 'new') { openForm(act === 'new' ? null : id); return; }
    if (act === 'terbit') {
      var payload = { status: 'terbit' };
      if (!a.published_at) payload.published_at = iso(new Date());
      c.from('announcements').update(payload).eq('id', id).then(function (r) {
        if (r.error) { toast('Gagal menerbitkan: ' + r.error.message, 'err'); return; }
        audit(me().id, 'ANN_PUBLISH', id, a.title);
        toast('Pengumuman diterbitkan.', 'ok');
        return Promise.all([refreshData(), fetchReadStats()]).then(function () { renderAdminTable(); });
      });
    } else if (act === 'arsip') {
      confirmDialog('Arsipkan pengumuman?', 'Pengumuman "' + a.title + '" akan disembunyikan dari seluruh akun sasaran dan dapat diterbitkan kembali.', 'Arsipkan', function () {
        c.from('announcements').update({ status: 'arsip' }).eq('id', id).then(function (r) {
          if (r.error) { toast('Gagal mengarsipkan: ' + r.error.message, 'err'); return; }
          audit(me().id, 'ANN_ARSIP', id, a.title);
          toast('Pengumuman diarsipkan.', 'ok');
          return Promise.all([refreshData(), fetchReadStats()]).then(function () { renderAdminTable(); renderUserList(); });
        });
      });
    } else if (act === 'hapus') {
      confirmDialog('Hapus pengumuman?', 'Pengumuman "' + a.title + '" beserta lampiran PDF-nya dihapus permanen. Tindakan ini tidak dapat dibatalkan.', 'Hapus', function () {
        c.from('announcements').delete().eq('id', id).then(function (r) {
          if (r.error) { toast('Gagal menghapus: ' + r.error.message, 'err'); return; }
          if (a.attachment_path) c.storage.from(BUCKET).remove([a.attachment_path]);
          audit(me().id, 'ANN_DELETE', id, a.title);
          toast('Pengumuman dihapus.', 'ok');
          return Promise.all([refreshData(), fetchReadStats()]).then(function () { renderAdminTable(); renderUserList(); updateBadgeDOM(); });
        });
      }, true);
    }
  }

  /* ---------- Delegasi aksi modul (data-ann-*) — tidak menyentuh dispatcher boot.js ---------- */
  document.addEventListener('click', function (e) {
    var t;
    if ((t = e.target.closest('[data-ann-open]'))) { openDetail(t.getAttribute('data-ann-open')); return; }
    if ((t = e.target.closest('[data-ann-pdf]')))  { openPdf(t.getAttribute('data-ann-pdf')); return; }
    if ((t = e.target.closest('[data-ann-act]')))  { adminAction(t.getAttribute('data-ann-act'), t.getAttribute('data-ann-id')); return; }
    if ((t = e.target.closest('[data-ann-ui]'))) {
      var ui = t.getAttribute('data-ann-ui');
      if (ui === 'mark-all') markAllRead().then(function () { renderUserList(); injectDashboardRefresh(); });
      else if (ui === 'refresh') refreshData().then(function () { renderUserList(); injectDashboardRefresh(); toast('Pengumuman dimuat ulang dari server.', 'info'); });
      else if (ui === 'new') openForm(null);
    }
  });
  document.addEventListener('change', function (e) {
    var id = e.target && e.target.id;
    if (id === 'ann-f-pri')  { S.pri = e.target.value; renderUserList(); }
    if (id === 'ann-f-read') { S.read = e.target.value; renderUserList(); }
    if (id === 'ann-a-pri')    { S.aPri = e.target.value; renderAdminTable(); }
    if (id === 'ann-a-status') { S.aStatus = e.target.value; renderAdminTable(); }
  });

  /* ---------- Integrasi tanpa menyentuh file inti: bungkus render() ---------- */
  function afterRender() {
    var h = location.hash || '#/';
    if (!(window.me && me())) {
      /* Pengunjung publik (belum login): isi bagian Pengumuman Resmi di landing */
      if (h === '#/' || h === '#') ensureData().then(fillLanding);
      return;
    }
    updateBadgeDOM();
    if (h === '#/app') { ensureData().then(function () { injectDashboard(); updateBadgeDOM(); }); }
    if (h === '#/pengumuman') ensureData().then(renderUserList);
    if (h === '#/admin/pengumuman' && isSuper()) ensureData().then(function () { fetchReadStats().then(renderAdminTable); });
  }
  var _render = window.render;
  window.render = function () { _render(); try { afterRender(); } catch (e) { /* modul pengumuman tidak boleh mengganggu render inti */ } };
  /* Pembaruan berkala dari Supabase (bukan localStorage) */
  setInterval(function () {
    try { if (window.me && me() && sb()) { refreshData().then(function () { updateBadgeDOM(); injectDashboardRefresh(); }); } } catch (e) {}
  }, 60000);

  /* ---------- Gaya kecil tambahan (pita prioritas pada kartu) ---------- */
  function injectStyles() {
    var st = document.createElement('style');
    st.textContent =
      '.ann-card{border-left:4px solid var(--line,#d8e2de)}' +
      '.ann-card.ann-segera{border-left-color:#dc2626}' +
      '.ann-card.ann-penting{border-left-color:#d97706}' +
      '.ann-card.ann-biasa{border-left-color:#2563eb}' +
      '.chip-row{display:flex;flex-wrap:wrap;gap:8px}' +
      '.chip-opt{display:inline-flex;align-items:center;gap:6px;border:1.5px solid var(--line,#d8e2de);border-radius:999px;padding:6px 12px;font-size:.85rem;cursor:pointer}' +
      '.chip-opt input{margin:0}' +
      '.grid4{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px}';
    document.head.appendChild(st);
  }
  if (document.head) injectStyles();
  else document.addEventListener('DOMContentLoaded', injectStyles);

  /* ---------- Registrasi rute (pola registerRoute yang sudah ada) ---------- */
  registerRoute('#/pengumuman', { fn: pengumumanView, roles: Object.keys(ROLES), title: 'Pengumuman' });
  registerRoute('#/admin/pengumuman', { fn: annAdminView, roles: ['superadmin'], title: 'Kelola Pengumuman' });

  /* ---------- API publik modul (untuk shell badge & pengujian) ---------- */
  window.SirekAnn = {
    unreadCount: unreadCount,
    refresh: function () { return fetchVisible(); },
    markAllRead: markAllRead,
    PRI: PRI,
    state: S,
    /* hook pengujian: fungsi murni tanpa efek samping DOM */
    _t: {
      isPublished: isPublished,
      isPublicItem: isPublicItem,
      visibleItems: visibleItems,
      applyUserFilters: applyUserFilters,
      recipientsText: recipientsText,
      validatePdf: validatePdf,
      buildPayload: buildPayload,
      collectRecipients: collectRecipients,
      summaryOf: summaryOf,
      publikCardsHTML: publikCardsHTML
    }
  };
})();
