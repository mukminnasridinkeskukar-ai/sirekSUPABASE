/* ================= SIREK Boot: event delegation, splash, tickers, SW ================= */

/* ---------- View-doc preview (operator/pelamar) ---------- */
/* v1.7.6: pratinjau dokumen dibesarkan minimal 3/4 layar (modal .doc: lebar ±94vw,
   tinggi ±92vh — area gambar/PDF mengisi penuh sisa tinggi modal) + tombol
   "Buka di Tab Baru". Tab baru memakai Blob URL: navigasi top-level ke data: URL
   diblokir Chrome/Firefox, sehingga dataURL dikonversi ke Blob dahulu. Konteks
   dokumen disimpan di _openDocCtx saat modal dibuka dan dibaca aksi
   'doc-open-tab' — dataURL TIDAK pernah diletakkan di atribut DOM. */
var _openDocCtx = null;
/* v1.8.0: pratinjau ON-DEMAND — isi berkas (dataURL) diambil dari
   GET /api/file?id=… saat modal dibuka (cache SirekSync), BUKAN lagi dari
   payload polling /api/sync (kolom files.data di-strip server). Semua
   parameter url bersifat opsional: bila pemanggil masih mengirim f.data
   (berkas legacy di cache lokal), perilaku lama tetap bekerja. */
/* v1.9.9: STATUS TAMPILAN pratinjau aktif — zoom (0.5–3.0), rotasi (0/90/180/
   270), dan halaman PDF. Reset setiap kali modal dibuka; perubahan hanya
   me-render ulang area media TANPA mengambil ulang berkas dari server. */
var _docViewState = { zoom: 1, rot: 0, page: 1, pages: 0, isPdf: false };
function docIsPdf(f){
  return /^application\/pdf\b/.test(f.type || '') || /\.pdf$/i.test(f.name || '');
}
/* Estimasi jumlah halaman PDF: hitung objek /Type /Page (bukan /Pages) pada
   isi ter-dekode. Gagal hitung → 0 (navigasi bebas tanpa batas). */
function pdfPageCountOf(url){
  try{
    var comma = url.indexOf(',');
    if(comma < 0 || url.slice(5, url.indexOf(';')) !== 'application/pdf') return 0;
    var bin = atob(url.slice(comma + 1));
    var m = bin.match(/\/Type\s*\/Page[^s]/g);
    return m ? m.length : 0;
  }catch(e){ return 0; }
}
function docPreviewInner(f, url){
  var src = url || f.data || '';
  var pdf = docIsPdf(f);
  _docViewState.isPdf = pdf;
  if(pdf && _docViewState.page > 1) src += '#page=' + _docViewState.page;
  /* v1.6.0: dataURL di-escape (defense-in-depth). Media dibungkus .doc-media
     agar zoom/rotasi diterapkan tanpa menyentuh sumber berkas. */
  var media = pdf
    ? '<iframe src="' + esc(src) + '" title="Pratinjau dokumen"></iframe>'
    : '<img src="' + esc(src) + '" alt="pratinjau">';
  return '<div class="doc-view"><div class="doc-media" style="transform:scale(' + _docViewState.zoom + ') rotate(' + _docViewState.rot + 'deg)">' + media + '</div></div>';
}
function docToolbarHTML(f){
  var pageInfo = '';
  if(_docViewState.isPdf){
    pageInfo = '<span class="doc-page"><button class="btn btn-ghost btn-sm" data-action="doc-page-prev" title="Halaman sebelumnya">' + I('chevL') + '</button>' +
      '<input class="input doc-page-in" id="doc-page-in" type="number" min="1" value="' + _docViewState.page + '" title="Nomor halaman">' +
      '<span class="tiny muted">' + (_docViewState.pages ? '/ ' + _docViewState.pages : 'hal.') + '</span>' +
      '<button class="btn btn-ghost btn-sm" data-action="doc-page-next" title="Halaman berikutnya">' + I('chevR') + '</button></span>';
  }
  return '<div class="doc-toolbar">' +
    '<button class="btn btn-ghost btn-sm" data-action="doc-zout" title="Perkecil">' + I('zoomout') + '</button>' +
    '<span class="tiny muted" id="doc-zoom-lb" style="min-width:44px;text-align:center">' + Math.round(_docViewState.zoom * 100) + '%</span>' +
    '<button class="btn btn-ghost btn-sm" data-action="doc-zin" title="Perbesar">' + I('zoomin') + '</button>' +
    '<button class="btn btn-ghost btn-sm" data-action="doc-rot" title="Putar Dokumen">' + I('rotate') + '</button>' +
    '<button class="btn btn-ghost btn-sm" data-action="doc-fit" title="Reset tampilan">' + I('refresh') + '</button>' +
    '<button class="btn btn-ghost btn-sm" data-action="doc-fs" title="Layar penuh">' + I('fs') + '</button>' +
    pageInfo + '</div>';
}
/* Render ulang area media + toolbar (zoom/putar/halaman) tanpa refetch */
function docRerenderMedia(){
  var f = (_openDocCtx && (DB.files[_openDocCtx.uid] || {})[_openDocCtx.k]) || null;
  if(!f) return;
  var v = document.querySelector('.modal-overlay .doc-view');
  if(v) v.outerHTML = docPreviewInner(f, _openDocCtx.url || f.data || '');
  var tb = document.querySelector('.modal-overlay .doc-toolbar');
  if(tb) tb.outerHTML = docToolbarHTML(f);
}
/* v2.4.0 (brief §6): viewer dokumen mendukung LAYAR PENUH. */
function docToggleFullscreen(){
  var overlay = document.querySelector('.modal-overlay');
  if(!overlay) return;
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      return;
    }
    if (overlay.requestFullscreen) overlay.requestFullscreen();
    else if (overlay.webkitRequestFullscreen) overlay.webkitRequestFullscreen();
    else toast('Mode layar penuh tidak didukung perangkat ini.', 'warn');
  } catch(e){ toast('Mode layar penuh tidak didukung perangkat ini.', 'warn'); }
}
/* v2.4.0 (brief §6): tombol Unduh hanya untuk yang berhak menyimpan berkas
   — pemilik dokumen atau Superadmin. Tim Rekrutmen/Penguji/Pewawancara
   memperoleh HAK PRATINJAU (tombol Unduh disembunyikan); template panitia
   tetap dapat diunduh seluruh akun (parity kebijakan templates_read). */
function docViewerCanDownload(){
  try {
    var tp = (window.SirekSync && window.SirekSync.tokenPayload && window.SirekSync.tokenPayload()) || {};
    var roles = Array.isArray(tp.roles) ? tp.roles : [];
    if (roles.indexOf('superadmin') !== -1) return true;
    if (_openDocCtx && _openDocCtx.uid === '(template)') return true;
    if (_openDocCtx && tp.uid && _openDocCtx.uid === tp.uid) return true;
  } catch(e){}
  return false;
}
function docModalFooter(f, url){
  var src = url || f.data || '';
  var dl = docViewerCanDownload();
  return '<div class="modal-f">' +
    (dl ? '<a class="btn btn-ghost" download="' + esc(f.name) + '" href="' + esc(src) + '">' + I('download') + ' Unduh</a>' : '') +
    '<button class="btn btn-out" data-action="doc-open-tab">' + I('ext') + ' Buka di Tab Baru</button>' +
    '<button class="btn btn-pri" data-action="modal-close">Tutup</button></div>';
}
function openFileInNewTab(f, url){
  if(!url || url.indexOf('data:') !== 0){ toast('Berkas tidak tersedia untuk dibuka.', 'warn'); return; }
  try{
    var bin = atob(url.slice(url.indexOf(',') + 1));
    var buf = new Uint8Array(bin.length);
    for(var i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    var mime = url.slice(5, url.indexOf(';')) || (f && f.type) || 'application/octet-stream';
    var url = URL.createObjectURL(new Blob([buf], { type: mime }));
    var w = window.open(url, '_blank');
    if(!w) toast('Popup diblokir browser — izinkan popup untuk situs ini, lalu coba lagi.', 'warn');
    setTimeout(function(){ try{ URL.revokeObjectURL(url); }catch(e2){} }, 120000);
  }catch(e){ toast('Gagal membuka berkas di tab baru.', 'err'); }
}
/* v1.10.0: buka modal pratinjau utk template — memakai mesin pratinjau standar
   (docPreviewInner/docToolbar) lewat salinan memori di DB.files['(template)'];
   _openDocCtx berkind khusus agar aksi zoom/putar/halaman tetap bekerja. */
function tplPreviewOpen(key, label, dataUrl){
  DB.files['(template)'] = DB.files['(template)'] || {};
  var mimeT = (DB.templates[key] || {}).mime || 'application/pdf';
  DB.files['(template)'][key] = { name: (DB.templates[key] || {}).name || (key + '-template'), type: mimeT, size: (DB.templates[key] || {}).size || 0, data: dataUrl, uploadedAt: (DB.templates[key] || {}).uploadedAt || now() };
  _openDocCtx = { uid: '(template)', k: key, title: label };
  openDocModalAsync(DB.files['(template)'][key], 'Pratinjau Template — ' + label);
}
/* v1.8.0: modal pratinjau async — terbuka instan dengan status "Memuat
   pratinjau…", isi + footer diganti saat berkas tiba (cache hit = instan).
   Pemanggil WAJIB mengisi _openDocCtx SEBELUM memanggil fungsi ini. */
function openDocModalAsync(f, title){
  if(!f){ toast('Dokumen belum diunggah.', 'warn'); return; }
  /* v1.9.4: konteks juga di-ekspos untuk self-heal fetchFileData (id basi →
     pull ulang → ambil ulang berkas dengan id segar dari DB). */
  if(_openDocCtx){ window.__sirekDocCtx = { uid: _openDocCtx.uid, k: _openDocCtx.k }; _openDocCtx.title = title; }
  /* Urutan sumber: (1) data lokal pada baris itu sendiri — baris yang baru
     diunggah sesi ini belum punya id server tetapi SUDAH punya dataURL lokal;
     (2) cache memori hasil fetch sebelumnya; (3) GET /api/file on-demand. */
  _docViewState = { zoom: 1, rot: 0, page: 1, pages: 0, isPdf: docIsPdf(f) };
  var localData = (f.data && f.data.indexOf('data:') === 0) ? f.data : null;
  var cached = localData;
  try{ if(!cached && window.SirekSync) cached = SirekSync.fileDataPeek(f); }catch(e){}
  if(cached){
    _openDocCtx.url = cached;
    _docViewState.pages = pdfPageCountOf(cached);
    openModal({ title:title, doc:true, body:docToolbarHTML(f) + docPreviewInner(f, cached), footer:docModalFooter(f, cached) });
    return;
  }
  /* WAJIB tetap memakai class .doc-view — penggantian isi modal saat berkas
     tiba mencari elemen ini (doc-loading hanya menambah spinner). */
  openModal({ title:title, doc:true,
    body:'<div class="doc-view doc-loading"><div class="doc-spin"></div><div class="small muted mt-8">Memuat pratinjau…</div></div>',
    footer:'<div class="modal-f"><button class="btn btn-out" data-action="modal-close">Tutup</button></div>' });
  window.SirekSync.fileData(f).then(function(url){
    if(!url){ toast('Berkas tidak tersedia untuk dibuka.', 'warn'); return; }
    if(_openDocCtx) _openDocCtx.url = url;
    _docViewState.pages = pdfPageCountOf(url);
    var v = document.querySelector('.modal-overlay .doc-view');
    var wrap = '<div style="display:flex;flex-direction:column;flex:1;min-height:0">' + docToolbarHTML(f) + docPreviewInner(f, url) + '</div>';
    if(v){ var holder = document.createElement('div'); holder.innerHTML = wrap; v.parentNode.replaceChild(holder.firstChild, v); }
    var ft = document.querySelector('.modal-overlay .modal-f');
    if(ft) ft.outerHTML = docModalFooter(f, url);
  }).catch(function(e){
    /* v1.9.4: gagal muat TIDAK lagi meninggalkan modal menggantung di
       "Memuat pratinjau…" — isi modal diganti panel error yang menjelaskan
       penyebab (server lama / berkas tak ditemukan / jaringan) + tombol
       "Coba Lagi" (self-heal: tarik ulang data lalu muat berkas segar). */
    /* v1.9.5: EMPTY_FILE = baris tercatat tapi isi tidak ada di database pusat —
       tarik-ulang tidak akan membantu; arahkan unggah ulang secara eksplisit. */
    /* v1.9.9: PESAN PER PENYEBAB — jangan menyalahkan "belum diunggah" bila
       masalahnya jaringan/autentikasi/server. Kode dari GET /api/file:
       NO_FILE (baris tidak ada), EMPTY_FILE (baris ada, isi hilang),
       FORBIDDEN_FILE / UNIT_FORBIDDEN (akses), selainnya = server/jaringan. */
    var msg = (e && e.message) || 'Terjadi kesalahan — coba lagi.';
    var hint = '';
    if (e && e.code === 'EMPTY_FILE'){ hint = 'Isi dokumen hilang di penyimpanan pusat (metadata tercatat). Panitia dapat memeriksanya di <b>Monitor Dokumen</b>; pemilik akun dapat mengunggah ulang melalui menu Dokumen bila diminta.'; }
    else if (e && e.code === 'NO_FILE'){ hint = 'Dokumen belum terunggah oleh pemilik akun melalui menu Dokumen.'; }
    else if (e && e.code === 'FORBIDDEN_FILE' || e && e.code === 'UNIT_FORBIDDEN'){ hint = 'Akses ditolak — berkas berada di luar kewenangan Anda.'; }
    else if (e && e.status && e.status >= 500){ hint = 'Layanan berkas sedang bermasalah (kesalahan server ' + e.status + ') — coba beberapa saat lagi.'; }
    else if (!e || !e.status){ hint = 'Koneksi ke server pusat gagal — periksa jaringan Anda, lalu klik Coba Lagi.'; }
    if(hint) msg = hint + '<div class="tiny muted mt-4">' + esc((e && e.message) || '') + '</div>';
    var v2 = document.querySelector('.modal-overlay .doc-view');
    if(v2) v2.outerHTML = '<div class="doc-view" style="display:flex;align-items:center;justify-content:center;min-height:40vh">' +
      '<div style="text-align:center;max-width:460px;padding:16px">' +
      '<div style="color:var(--warn,#b45309)">' + I('alert') + '</div>' +
      '<div class="small muted mt-8" style="text-align:left">' + msg + '</div>' +
      '<button class="btn btn-out btn-sm mt-8" data-action="doc-retry">' + I('refresh') + ' Coba Lagi</button>' +
      '</div></div>';
    var ft2 = document.querySelector('.modal-overlay .modal-f');
    if(ft2) ft2.outerHTML = '<div class="modal-f"><button class="btn btn-out" data-action="modal-close">Tutup</button></div>';
    toast('Gagal memuat pratinjau: ' + msg, 'err');
  });
}
/* v1.9.4: ulang pratinjau dengan BERKAS TERBARU dari DB — setelah self-heal
   pull (di dalam fetchFileData), baris DB.files sudah memuat id segar. */
function docRetryLoad(){
  if(!_openDocCtx) return;
  _docViewState = { zoom: 1, rot: 0, page: 1, pages: 0, isPdf: false };
  var f = (DB.files[_openDocCtx.uid] || {})[_openDocCtx.k];
  if(!f){ toast('Berkas tidak diunggah oleh pelamar.', 'warn'); return; }
  openDocModalAsync(f, _openDocCtx.title || 'Pratinjau Dokumen');
}
function viewDocOp(k){
  var l = DB.lamaran.find(function(x){ return x.id === _reviewLamId; });
  if(!l) return;
  var f = (DB.files[l.pelamarId] || {})[k];
  if(!f){ toast('Berkas tidak diunggah oleh pelamar.', 'warn'); return; }
  /* v2.1.0: docLabelOf — label resmi 5 kategori + arsip jenis lama */
  _openDocCtx = { uid: l.pelamarId, k: k };
  openDocModalAsync(f, docLabelOf(k) + ' — ' + l.id); /* v1.8.0: on-demand */
}

/* ---------- v1.7.8: daftar + pratinjau dokumen peserta (Tim Penguji & Tim Wawancara) ----------
   Kedua role ini sebelumnya tidak punya akses pratinjau dokumen sama sekali;
   kini tiap baris peserta memiliki tombol "Dokumen" → modal daftar dokumen
   (status Terunggah/Kosong) → tombol "Pratinjau" memakai modal .doc yang sama
   dengan Operator Berkas (3/4+ layar per device + "Buka di Tab Baru").
   Akses data aman: role penguji & wawancara membaca tabel files penuh via
   sync (whitelist baca api/_lib.js — staf murni tanpa pembatasan baris). */
function stafDocsModal(lamId){
  var l = DB.lamaran.find(function(x){ return x.id === lamId; });
  if(!l) return;
  var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
  var files = DB.files[l.pelamarId] || {};
  var ada = 0;
  var rows = DOC_TYPES.map(function(t){
    var f = files[t.key];
    if(f) ada++;
    return '<div class="doc-item"><div class="doc-ico' + (f ? '' : ' warn') + '">' + I(f ? 'file' : 'alert') + '</div>' +
      '<div class="doc-info"><div class="doc-name">' + esc(t.label) + '</div>' +
      '<div class="doc-meta">' + (f ? esc(f.name) + ' · ' + (f.size/1024).toFixed(0) + ' KB · ' + fmtDate(f.uploadedAt) : 'Belum diunggah') + '</div></div>' +
      (f ? '<span class="badge b-em">Terunggah</span>' : '<span class="badge b-gray">Kosong</span>') +
      (f ? '<button class="btn btn-ghost btn-sm" data-action="staf-view-doc" data-id="' + l.id + '" data-k="' + t.key + '">' + I('eye') + ' Pratinjau</button>' : '') +
      '</div>';
  }).join('');
  openModal({ title: 'Dokumen Peserta — ' + (u2 ? u2.name : l.id), wide:true,
    body: rows,
    footer:'<div class="modal-f"><span class="small muted">' + ada + ' dari ' + DOC_TYPES.length + ' dokumen terunggah</span><button class="btn btn-pri" data-action="modal-close">Tutup</button></div>' });
}
function stafViewDoc(lamId, k){
  var l = DB.lamaran.find(function(x){ return x.id === lamId; });
  if(!l) return;
  var f = (DB.files[l.pelamarId] || {})[k];
  if(!f){ toast('Berkas tidak diunggah oleh pelamar.', 'warn'); return; }
  var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
  _openDocCtx = { uid: l.pelamarId, k: k };
  openDocModalAsync(f, docLabelOf(k) + ' — ' + (u2 ? u2.name : l.id)); /* v1.8.0: on-demand */
}

/* ---------- Broadcast ---------- */
function doBroadcast(e){
  e.preventDefault();
  var u = me();
  if(!userHasRole(u, 'superadmin')){ toast('Hanya Superadmin.', 'err'); return; }
  var target = document.getElementById('bc-target').value;
  var title = document.getElementById('bc-title').value.trim();
  var body = document.getElementById('bc-body').value.trim();
  if(!title || !body){ toast('Judul & isi pengumuman wajib diisi.', 'err'); return; }
  /* v1.4.0: sasaran berdasar role yang DIPEGANG (multi-role), bukan role utama saja */
  var targets = target === 'all' ? DB.users : DB.users.filter(function(x){ return userHasRole(x, target); });
  targets.forEach(function(x){ notify(x.id, title, body, 'info', null); });
  audit(u.id,'BROADCAST', target, title + ' — ' + targets.length + ' penerima');
  saveDB();
  document.getElementById('bc-title').value = ''; document.getElementById('bc-body').value = '';
  toast('Broadcast terkirim ke ' + targets.length + ' pengguna.', 'ok');
  render();
}

/* ---------- Count-down tickers ---------- */
/* v1.5.0: status jadwal lowongan diperbarui REAL-TIME (tick 1 detik) tanpa
   reload: teks badge, chip hitung mundur hari terakhir, dan transisi status
   BELUM DIBUKA → DIBUKA → DITUTUP otomatis memicu render ulang. */
var _loWinKey = {};
function updateCountdowns(){
  document.querySelectorAll('[data-cd]').forEach(function(el){
    var dl = Number(el.getAttribute('data-cd'));
    var left = dl - now();
    var wrapEl = el.closest('.count-chip, .cd-chip');
    if(wrapEl){ wrapEl.classList.toggle('crit', left < 12*3600e3); }
    if(el.getAttribute('data-cd-fmt') === 'long'){
      var label = el.getAttribute('data-cd-label') || 'Sisa waktu';
      el.textContent = left > 0 ? (label ? label + ': ' : '') + fmtCdLong(left) : (label ? label + ': habis' : 'habis');
    } else {
      el.textContent = left > 0 ? countdown(left) : 'berakhir';
    }
  });
  /* status & countdown jadwal lowongan (v1.5.0) */
  var transisi = false;
  document.querySelectorAll('[data-lo-window]').forEach(function(el){
    var id = el.getAttribute('data-lo-window');
    var lo = DB.lowongan.find(function(x){ return x.id === id; });
    if(!lo) return;
    var st = loWindow(lo);
    if(el.getAttribute('data-lo-key')){
      var prev = _loWinKey[id];
      _loWinKey[id] = st.key;
      if(prev && prev !== st.key) transisi = true;
      el.setAttribute('data-lo-key', st.key);
      var txt = el.querySelector('[data-lo-status-txt]');
      if(txt) txt.textContent = st.label;
      /* badge pelamar di kartu (span pembungkus) */
      var bwrap = el.getAttribute('data-lo-badge') !== null ? el : null;
      if(bwrap){
        var nb = document.createElement('span');
        nb.innerHTML = badge(st.key === 'buka' ? 'aktif' : 'ditutup');
        if(bwrap.firstElementChild) bwrap.replaceChild(nb.firstElementChild, bwrap.firstElementChild);
      }
    }
    /* chip hitung mundur hari terakhir → diakhiri otomatis saat waktu penutupan tercapai */
    if(st.key === 'tutup' && el.getAttribute('data-lo-mode') === 'lastday'){
      var w = el.querySelector('.cd-long');
      if(w) w.textContent = 'Sisa waktu: habis';
    }
  });
  if(transisi){
    /* status berubah otomatis (mis. penutupan tercapai) — render ulang sekali.
       maybeRender() hidup di dalam IIFE 09-db-sync — di sini dipakai guard yang
       setara: jangan ganggu modal terbuka maupun ujian CBT yang sedang berjalan. */
    if(typeof render === 'function' && !document.querySelector('.modal-overlay') &&
       !(DB && DB.session && location.hash.indexOf('/ujian') >= 0)){
      render();
    }
  }
  var cbt = document.getElementById('cbt-count');
  if(cbt){
    var t = Number(cbt.getAttribute('data-cb-count'));
    var mode = cbt.getAttribute('data-mode');
    var left = t - now();
    if(mode === 'finish'){
      if(left > 0){ cbt.innerHTML = 'Sisa waktu ujian Anda: <b>' + countdown(left) + '</b> — segera kumpulkan.'; }
    } else {
      cbt.innerHTML = left > 0 ? 'Ujian terbuka dalam <b>' + countdown(left) + '</b>' : 'Ujian telah terbuka — silakan masuk.';
    }
  }
  var examTime = document.getElementById('exam-time');
  if(examTime && window._exam){
    var lam = myLamaran().find(function(l){ return l.id === window._exam.lamId; });
    if(lam){
      var left = lam.kompetensi.startedAt + lam.kompetensi.jadwal.durMin*60e3 - now();
      if(left <= 0){ finalizeExam(lam, true); return; }
      var mm = Math.floor(left/60e3), ss = Math.floor(left%60e3/1000);
      examTime.textContent = dstr(mm) + ':' + dstr(ss);
      var chipEl = document.getElementById('exam-timer');
      if(chipEl) chipEl.classList.toggle('low', mm < 5);
    }
  }
  var sg = document.getElementById('sg-text');
  if(sg && !sg.dataset.bound){ sg.dataset.bound = '1'; }
}

/* ---------- Global event delegation ---------- */
function bindGlobalEvents(){
/* ==================================================================
   v1.12.0 — 2FA (TOTP) UI + SHIELD + BANK SOAL backup/restore
   ================================================================== */
async function refresh2faStatus(){
  try {
    var r = await window.SirekSync.fetchAuthed('api/2fa/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    var j = await r.json();
    var badge = document.getElementById('2fa-status-badge');
    if(!badge) return;
    if(j && j.ok){
      badge.textContent = j.enabled ? 'Aktif' : (j.enforced ? 'WAJIB — belum aktif' : 'Tidak diperlukan');
      badge.className = 'badge ' + (j.enabled ? 'b-ok' : (j.enforced ? 'b-warn' : 'b-gray'));
    } else {
      badge.textContent = 'Status tidak diketahui';
    }
  } catch(e) {
    var b2 = document.getElementById('2fa-status-badge');
    if(b2) b2.textContent = 'Server tidak terjangkau';
  }
}
function qrDraw(canvasId, text){
  var cv = document.getElementById(canvasId);
  if(!cv) return;
  var m = (window.qrMatrix ? window.qrMatrix(text) : null);
  var ctx = cv.getContext('2d');
  if(!m){ ctx.clearRect(0, 0, cv.width, cv.height); ctx.fillStyle = '#222'; ctx.font = '12px sans-serif'; ctx.fillText('QR melebihi kapasitas — gunakan entri manual secret di bawah.', 10, 24); return; }
  var n = m.length, cell = Math.max(2, Math.floor(Math.min(cv.width, cv.height) / (n + 8)));
  var size = (n + 8) * cell;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#000000';
  var ox = Math.floor((cv.width - size) / 2) + 4 * cell, oy = Math.floor((cv.height - size) / 2) + 4 * cell;
  for(var r = 0; r < n; r++) for(var c = 0; c < n; c++) if(m[r][c]) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
}
function open2faSetup(){
  openModal({ title: 'Aktivasi 2FA (TOTP)',
    body:'<div class="field"><label>Kata Sandi (verifikasi ulang) <span class="f-req">*</span></label><input class="input" type="password" id="f2-pass" autocomplete="current-password"></div>' +
      '<div id="f2-setup-result"></div>',
    okText:'Lanjut', onOk: function(){
      var pass = document.getElementById('f2-pass').value;
      if(!pass){ toast('Kata sandi wajib untuk verifikasi ulang.', 'err'); return false; }
      window.SirekSync.fetchAuthed('api/2fa/setup', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ pass: pass }) })
        .then(function(r){ return r.json().then(function(j){ return { status:r.status, j:j }; }); })
        .then(function(res){
          if(res.status === 200 && res.j && res.j.ok){
            var box = document.getElementById('f2-setup-result');
            box.innerHTML = '<div class="callout info">' + I('info') + '<div><b>1. Pindai QR</b> dengan Google/Microsoft Authenticator (tap + → Pindai QR).</div>' +
              '<canvas id="f2-qr" width="220" height="220" style="display:block;margin:12px auto;border:1px solid #ddd;border-radius:8px;background:#fff"></canvas>' +
              '<div class="tiny mono" style="word-break:break-all">URI: ' + esc(res.j.uri) + '</div>' +
              '<div class="mt-8"><b>2. Entri manual</b> (bila QR sulit): secret <b class="mono">' + esc(res.j.secret) + '</b> · jenis TOTP · SHA1 · 6 digit · 30 dtk.</div>' +
              '<div class="mt-8"><b>3. Verifikasi</b>: masukkan kode 6 digit saat ini untuk menyelesaikan aktivasi.</div></div>' +
              '<div class="field mt-8"><label>Kode OTP saat ini</label><input class="input" id="f2-otp-act" inputmode="numeric" placeholder="6 digit"></div>' +
              '<button class="btn btn-pri btn-sm" data-action="2fa-activate-go">Aktifkan Sekarang</button></div>';
            qrDraw('f2-qr', res.j.uri);
            try { localStorage.setItem('sirek-2fa-nag', me().id); } catch(e){}
          } else {
            toast((res.j && res.j.message) || 'Setup 2FA gagal.', 'err');
          }
        }).catch(function(e){ toast('Gagal menghubungi server: ' + (e && e.message || e), 'err'); });
      return false; /* biarkan modal terbuka utk langkah verifikasi */
    }});
}
function open2faActivateGo(){
  var otp = (document.getElementById('f2-otp-act') || {}).value || '';
  var pass = (document.getElementById('f2-pass') || {}).value || '';
  if(!otp){ toast('Masukkan kode OTP dari authenticator.', 'err'); return; }
  window.SirekSync.fetchAuthed('api/2fa/setup', { method:'POST', headers:{'Content-Type':'application/json'}, body: '{}' })
    .catch(function(){ return null; });
  window.SirekSync.fetchAuthed('api/2fa/activate', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ pass: pass, otp: otp }) })
    .then(function(r){ return r.json().then(function(j){ return { status:r.status, j:j }; }); })
    .then(function(res){
      if(res.status === 200 && res.j && res.j.ok){
        var codes = res.j.recoveryCodes || [];
        var box = document.getElementById('f2-setup-result');
        box.innerHTML = '<div class="callout ok">' + I('checkc') + '<div><b>2FA AKTIF.</b> Simpan recovery codes berikut di tempat aman — masing-masing hanya bisa dipakai SEKALI untuk login bila OTP tidak tersedia:</div>' +
          '<div class="mono small mt-8" style="columns:2;max-width:380px">' + codes.map(function(c){ return '<div>' + esc(c) + '</div>'; }).join('') + '</div>' +
          '<div class="tiny muted mt-8">Kode ini tidak akan ditampilkan lagi. Catat sekarang.</div></div>';
        try { localStorage.removeItem('sirek-2fa-nag'); } catch(e){}
        audit(me().id, '2FA_AKTIF', me().email, '2FA diaktifkan (TOTP) via UI profil'); saveDB();
        refresh2faStatus();
      } else {
        toast((res.j && res.j.message) || 'Aktivasi gagal — periksa kode OTP.', 'err');
      }
    }).catch(function(e){ toast('Gagal: ' + (e && e.message || e), 'err'); });
}
function open2faActivate(){ toast('Buka Profil → 2FA → Aktivasi / Pasang 2FA terlebih dahulu.', 'info'); }
function open2faDisable(){
  openModal({ title: 'Nonaktifkan 2FA',
    body:'<div class="callout warn">' + I('alert') + '<div>Menonaktifkan 2FA mengurangi keamanan akun. Wajib: kata sandi + OTP/recovery code.</div></div>' +
      '<div class="field mt-8"><label>Kata Sandi <span class="f-req">*</span></label><input class="input" type="password" id="f2-d-pass" autocomplete="current-password"></div>' +
      '<div class="field"><label>OTP / Recovery code <span class="f-req">*</span></label><input class="input" id="f2-d-otp" placeholder="6 digit atau RC-…"></div>',
    okText:'Nonaktifkan', onOk: function(){
      var pass = document.getElementById('f2-d-pass').value;
      var otp = document.getElementById('f2-d-otp').value.trim();
      if(!pass || !otp){ toast('Kata sandi dan verifikasi kedua wajib.', 'err'); return false; }
      window.SirekSync.fetchAuthed('api/2fa/disable', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ pass: pass, otp: otp }) })
        .then(function(r){ return r.json().then(function(j){ return { status:r.status, j:j }; }); })
        .then(function(res){
          if(res.status === 200 && res.j && res.j.ok){
            closeModal(); toast('2FA dinonaktifkan.', 'ok');
            audit(me().id, '2FA_NONAKTIF', me().email, '2FA dimatikan via UI profil'); saveDB();
            render(); refresh2faStatus();
          } else toast((res.j && res.j.message) || 'Gagal menonaktifkan 2FA.', 'err');
        }).catch(function(e){ toast('Gagal: ' + (e && e.message || e), 'err'); });
      return true;
    }});
}
function qSoftDel(id){
  var q = DB.questions.find(function(x){ return x.id === id; });
  if(!q){ toast('Soal tidak ditemukan.', 'err'); return; }
  var cur = DB.questions.findIndex(function(x){ return x.id === id; });
  if(cur < 0) return;
  DB.questions[cur].nonaktif = !DB.questions[cur].nonaktif;
  audit(me().id, DB.questions[cur].nonaktif ? 'SOAL_NONAKTIF' : 'SOAL_AKTIF', id, (q.text || '').slice(0, 60) + (DB.questions[cur].nonaktif ? ' — keluar dari sampling CBT (soft delete)' : ' — diaktifkan kembali'));
  saveDB(); render();
  toast(DB.questions[cur].nonaktif ? 'Soal dinonaktifkan (soft delete) — tidak dipakai CBT baru; hasil ujian lama tidak berubah.' : 'Soal diaktifkan kembali.', 'ok');
}
function qExportJSON(){
  if(!canDo(['superadmin'])){ toast('Hanya Superadmin.', 'err'); return; }
  toast('Menyiapkan backup JSON dari server pusat…', 'info');
  window.SirekSync.fetchAuthed('api/soal-ekspor', { method:'GET' })
    .then(function(r){ return r.json(); })
    .then(function(j){
      if(!j || !j.ok){ toast((j && j.message) || 'Ekspor gagal.', 'err'); return; }
      var blob = new Blob([JSON.stringify(j, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'sirek-bank-soal-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      toast(j.jumlah + ' soal diekspor (backup terpisah dari database).', 'ok');
    }).catch(function(e){ toast('Gagal: ' + (e && e.message || e), 'err'); });
}
function qRestoreJSON(){
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = function(){
    var f = inp.files && inp.files[0];
    if(!f) return;
    var rd = new FileReader();
    rd.onload = function(){
      var data;
      try { data = JSON.parse(String(rd.result || '')); } catch(e){ toast('Berkas JSON tidak valid.', 'err'); return; }
      if(!(data && (Array.isArray(data.soal) || Array.isArray(data.data)))){ toast('Struktur bukan hasil ekspor SIREK.', 'err'); return; }
      confirmDialog('Restore bank soal?', 'Soal yang ID/isi-duplikatnya sudah ada AKAN DILEWATI (insert-only, tidak pernah menimpa/menghapus). Snapshot pra-restore otomatis tersimpan di server. Lanjutkan?', 'Restore', function(){
        window.SirekSync.fetchAuthed('api/soal-ekspor', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(data) })
          .then(function(r){ return r.json(); })
          .then(function(j){
            if(j && j.ok){ toast('Restore selesai: ' + j.restored + ' soal dipulihkan, ' + j.skipped + ' dilewati.', 'ok'); if(window.SirekSync.pullNow) window.SirekSync.pullNow({ silent:true }).then(function(){ render(); }); else render(); }
            else toast((j && j.message) || 'Restore gagal.', 'err');
          }).catch(function(e){ toast('Gagal: ' + (e && e.message || e), 'err'); });
      });
    };
    rd.readAsText(f);
  };
  inp.click();
}
  document.addEventListener('click', function(e){
    var navEl = e.target.closest('[data-nav]');
    if(navEl){ e.preventDefault(); nav(navEl.getAttribute('data-nav')); return; }
    /* v1.9.0 UBAC: kartu statistik per unit pada dashboard staf — klik kartu
       membuka pop-up daftar pelamar unit tersebut (profil singkat view-only). */
    var puEl = e.target.closest('[data-pu-unit]');
    if(puEl){
      var puUnit = puEl.getAttribute('data-pu-unit');
      pelamarUnitModal(puUnit === '__ALL__' ? null : puUnit);
      return;
    }
    var el = e.target.closest('[data-action]');
    if(!el) return;
    var a = el.getAttribute('data-action');
    var id = el.getAttribute('data-id');
    var k = el.getAttribute('data-k');
    var stop = el.closest('[data-stop]');
    switch(a){
      case 'open-sidebar': var sb = document.getElementById('sidebar'); if(sb) sb.classList.add('open'); var bd = document.getElementById('sbBackdrop'); if(bd) bd.style.display = 'block'; break;
      case 'close-sidebar': var sb2 = document.getElementById('sidebar'); if(sb2) sb2.classList.remove('open'); var bd2 = document.getElementById('sbBackdrop'); if(bd2) bd2.style.display = 'none'; break;
      case 'toggle-theme': toggleTheme(); break;
      case 'logout': confirmDialog('Keluar dari akun?', 'Sesi Anda akan diakhiri. Data tetap tersimpan.', 'Keluar', function(){ logout(); }); break;
      case 'modal-close': closeModal(); break;
      case 'modal-backdrop': if(e.target.classList.contains('modal-overlay')) closeModal(); break;
      case 'modal-ok': if(_modalCb){ var r = _modalCb(); if(r !== false) closeModal(); } break;
      case 'pick-foto': pickFoto(); break;
      case 'del-foto': removeFoto(); break;
      /* v1.3.20: tambah baris pendidikan baru dengan DOM API (bukan string
         replace). Sebelumnya memakai .replace('mb-8 pend-row','pend-row')
         untuk menghapus margin-bottom — pendekatan ini rapuh karena bila
         format HTML pendRows berubah, kelas `pend-row` bisa ikut hilang &
         baris baru tidak terbaca saat Simpan Biodata (penyebab diam-diam
         keluhan "data tidak tersimpan"). Kini kita buat elemen lewat
         template, lalu pastikan kelas `pend-row` ada secara eksplisit. */
      case 'add-pendidikan': {
        var pc = document.getElementById('pend-container');
        if(pc){
          var tpl = document.createElement('div');
          tpl.innerHTML = pendRows([{}]);
          var newRow = tpl.firstElementChild;
          if(newRow){
            newRow.classList.remove('mb-8');  /* hapus margin bawah untuk baris baru */
            if(!newRow.classList.contains('pend-row')) newRow.classList.add('pend-row');
            pc.appendChild(newRow);
          }
        }
        break;
      }
      case 'add-pengalaman': document.getElementById('peng-container').insertAdjacentHTML('beforeend', pengRow({})); break;
      case 'add-org': document.getElementById('org-container').insertAdjacentHTML('beforeend', orgRow({})); break;
      case 'del-row': var row = el.closest('.mini-card'); if(row) row.remove(); break;
      case 'view-doc': viewDoc(k); break;
      case 'view-doc-op': viewDocOp(k); break;
      /* v1.7.8: dokumen peserta utk Tim Penguji (pj-docs) & Tim Wawancara (wa-docs);
         pratinjau memakai modal .doc 3/4+ layar + "Buka di Tab Baru" yang sama. */
      case 'pj-docs': case 'wa-docs': stafDocsModal(id); break;
      case 'staf-view-doc': stafViewDoc(id, k); break;
      /* v1.7.6: buka dokumen pada pratinjau di tab baru (Blob URL) */
      /* v1.8.0: isi berkas diambil on-demand dari cache/api/file */
      case 'doc-open-tab': if(_openDocCtx){ var _f9 = (DB.files[_openDocCtx.uid] || {})[_openDocCtx.k]; if(_f9){ window.SirekSync.fileData(_f9).then(function(_u9){ openFileInNewTab(_f9, _u9); }).catch(function(_e9){ toast('Gagal memuat berkas: ' + (_e9 && _e9.message || 'coba lagi'), 'err'); }); } } break;
      /* v1.9.4: coba lagi setelah gagal muat pratinjau — ambil baris TERBARU dari
         DB (id segar hasil self-heal pull) lalu buka modal sekali lagi */
      case 'doc-retry': docRetryLoad(); break;
      /* v1.9.9: kontrol pratinjau — zoom/putar/reset/halaman (tanpa refetch) */
      case 'doc-zin': _docViewState.zoom = Math.min(3, Math.round((_docViewState.zoom + 0.25) * 100) / 100); docRerenderMedia(); break;
      case 'doc-zout': _docViewState.zoom = Math.max(0.5, Math.round((_docViewState.zoom - 0.25) * 100) / 100); docRerenderMedia(); break;
      case 'doc-rot': _docViewState.rot = (_docViewState.rot + 90) % 360; docRerenderMedia(); break;
      case 'doc-fit': _docViewState.zoom = 1; _docViewState.rot = 0; docRerenderMedia(); break;
      /* v2.4.0 (brief §6): layar penuh pada viewer dokumen */
      case 'doc-fs': docToggleFullscreen(); break;
      case 'doc-page-prev': if(_docViewState.page > 1){ _docViewState.page--; docRerenderMedia(); } break;
      case 'doc-page-next': if(!_docViewState.pages || _docViewState.page < _docViewState.pages){ _docViewState.page++; docRerenderMedia(); } break;
      /* v1.12.0: 2FA + shield data + bank soal soft-delete/backup */
      case '2fa-setup': open2faSetup(); break;
      case '2fa-activate-go': open2faActivateGo(); break;
      case '2fa-activate': open2faActivate(); break;
      case '2fa-disable': open2faDisable(); break;
      case '2fa-refresh': refresh2faStatus(); toast('Status 2FA diperbarui.', 'ok'); break;
      case 'mass-apply': confirmDialog('Konfirmasi penghapusan massal?', 'Anda akan MENGHAPUS PERMANEN baris yang di-blokir shield dari server. Data yang terhapus harus dipulihkan dari backup Neon (PITR). Lanjutkan hanya bila Anda memahami konsekuensinya.', 'Ya, hapus', function(){
          if(window.SirekSync && window.SirekSync.applyMassHold){ window.SirekSync.applyMassHold(); audit(me().id,'MASS_DELETE_KONFIRMASI', '-', 'Superadmin mengonfirmasi penghapusan yang sebelumnya ditahan.'); saveDB(); render(); }
        }, true); break;
      case 'mass-discard': if(window.SirekSync && window.SirekSync.discardMassHold){ window.SirekSync.discardMassHold(); toast('Maksud penghapusan dibuang — data server tidak diubah.', 'ok'); audit(me().id,'MASS_DELETE_BATAL', '-', 'Karantina penghapusan dibatalkan.'); saveDB(); render(); } break;
      case 'alert-clear': if(window.SirekSync && window.SirekSync.clearDataAlert){ window.SirekSync.clearDataAlert(); toast('Alert data ditandai pulih.', 'ok'); render(); } break;
      case 'q-softdel': qSoftDel(id); break;
      case 'q-export-json': qExportJSON(); break;
      case 'q-restore-json': qRestoreJSON(); break;
      /* v1.11.0: aksi Master Posisi/Jabatan (Formasi) — superadmin saja
         (route & kartu sudah dibatasi; server menegakkan FORBIDDEN_FORMASI) */
      case 'fm-add': formasiModal(null); break;
      case 'fm-edit': formasiModal(id); break;
      case 'fm-status': formasiToggle(id); break;
      /* v1.9.9: aksi Monitor Dokumen (superadmin) */
      case 'docmon-scan': docMonScan(false); break;
      case 'docmon-recheck': {
        var btnRC = e.target.closest('[data-action]');
        docMonAct('recheck', 'id=' + id, btnRC, I('refresh')).then(function(b){
          toast(b.found === false ? 'Berkas tidak ada lagi di server.' : 'Status: ' + (b.category || '-') + (b.issues && b.issues.length ? ' — ' + b.issues.join('; ') : ' — sehat.'), 'ok');
          docMonScan(true);
        }).catch(function(er){ toast(String(er.message || er), 'err'); });
        break; }
      case 'docmon-fixsize': {
        var btnFS = e.target.closest('[data-action]');
        docMonAct('fix-size', 'id=' + id, btnFS).then(function(b){
          toast('Ukuran diperbaiki: ' + b.sizeBefore + ' → ' + b.sizeAfter + ' B.', 'ok');
          docMonScan(true);
        }).catch(function(er){ toast(String(er.message || er), 'err'); });
        break; }
      case 'docmon-dedupe': {
        var btnDD = e.target.closest('[data-action]');
        var du = e.target.getAttribute('data-user'), dk = e.target.getAttribute('data-key');
        confirmDialog('Bersihkan duplikat?', 'Baris TANPA isi untuk ' + esc(dk) + ' milik ' + esc(du) + ' akan dihapus. Baris yang berisi dipertahankan.', 'Bersihkan', function(){
          docMonAct('dedupe', 'user_id=' + encodeURIComponent(du) + '&key=' + encodeURIComponent(dk), btnDD).then(function(b){
            toast(b.removed + ' baris duplikat tanpa isi dihapus.', 'ok');
            docMonScan(true);
          }).catch(function(er){ toast(String(er.message || er), 'err'); });
        });
        break; }
      case 'docmon-restore': {
        var btnRS = e.target.closest('[data-action]');
        docMonAct('restore', 'id=' + id, btnRS).then(function(b){
          toast(b.restored === false ? (b.reason || 'Tidak dipulihkan.') : 'Isi dokumen dipulihkan ke tabel files.', 'ok');
          docMonScan(true);
        }).catch(function(er){ toast(String(er.message || er), 'err'); });
        break; }
      /* v1.10.2: verifikasi integritas massal — SHA-256 seluruh berkas berisi;
         checksum kosong di-backfill, tidak cocok = CORRUPTED (dilaporkan,
         TIDAK pernah diganti isi kosong/palsu). */
      case 'docmon-verify': {
        var btnVF = e.target.closest('[data-action]');
        docMonAct('verify', '', btnVF).then(function(b){
          toast('Verifikasi selesai: ' + b.checked + ' berkas berisi diperiksa — ' + b.available + ' AVAILABLE, ' + b.backfilled + ' checksum di-backfill, ' + b.corrupted + ' CORRUPTED, ' + b.missing + ' metadata tanpa isi.', (b.corrupted > 0 ? 'warn' : 'ok'));
          docMonScan(true);
        }).catch(function(er){ toast(String(er.message || er), 'err'); });
        break; }
      case 'del-doc': confirmDialog('Hapus dokumen?', 'Dokumen akan dihapus; status verifikasinya kembali menunggu.', 'Hapus', function(){
          delete DB.files[me().id][k];
          myLamaran().forEach(function(l){ if(l.berkas.docs && l.berkas.docs[k]) l.berkas.docs[k] = {status:'menunggu', note:null}; });
          audit(me().id,'HAPUS_DOKUMEN', k, 'Dokumen dihapus pelamar'); saveDB(); toast('Dokumen dihapus.', 'ok'); render();
        }, true); break;
      /* v2.1.0: aksi template (dl-template/tpl-preview/tpl-refresh/tpl-del)
         DIHAPUS dari alur aktif — standar dokumen 5 kategori tidak memakai
         template panitia. Baris templates historis tetap tersimpan di database
         sebagai arsip; baris arsip jenis lama tetap dapat dipratinjau. */
      case 'open-detail-lo': openDetailLowongan(id); break;
      case 'apply-lo': applyLowongan(id); break;
      case 'op-tab': window._opTab = el.getAttribute('data-t'); resetPage('verif'); render(); break;
      /* v1.9.2 KINERJA: navigasi halaman tabel (pagination klien) */
      case 'pg-nav': window._pgPages = window._pgPages || {}; window._pgPages[el.getAttribute('data-key')] = Number(el.getAttribute('data-p')) || 1; render(); break;
      case 'open-review': openReview(id); break;
      case 'review-save-draft': reviewSaveDraft(); break;
      case 'review-finalize': reviewFinalize(); break;
      case 'review-back': nav('#/operator/verifikasi'); break;
      case 'review-next': { var nid = reviewNextId(); if(nid){ nav('#/operator/review/' + encodeURIComponent(nid)); } else { toast('Tidak ada pelamar lain yang menunggu verifikasi.', 'info'); } break; }
      case 'accept-berkas': acceptBerkas(id); break;
      case 'reject-berkas-ask': rejectBerkasAsk(id); break;
      case 'accept-sanggah': acceptSanggah(id); break;
      case 'reject-sanggah': rejectSanggah(id); break;
      /* v1.9.0 UBAC: manajemen kewenangan unit pengguna (Superadmin) */
      /* v1.9.3 DISTRIBUSI: atur Operator Berkas untuk satu unit */
      case 'dist-assign': distAssignModal(el.getAttribute('data-unit')); break;
      case 'user-unit': userUnitModal(id); break;
      /* v1.9.1 KEAMANAN: terbitkan token pemulihan sandi (Superadmin) */
      case 'user-reset': userResetModal(id); break;
      case 'user-unit-hist': userUnitHistModal(id); break;
      case 'q-add': qModal(null); break;
      /* v1.7.8: upload soal massal via CSV — Superadmin-only (UI + server) */
      case 'q-import-csv': qImportModal(); break;
      case 'q-template-csv': qTemplateCSV(); break;
      /* v1.9.8: ekspor CSV + pengaturan CBT + filter profesi bank soal */
      case 'q-export-csv': qExportCSV(); break;
      case 'cbt-set': cbtSetSave(); break;
      case 'bank-prof': window._bankF = { prof: (window._bankF && window._bankF.prof === id ? '' : id), q: (window._bankF && window._bankF.q) || '', group: !!(window._bankF && window._bankF.group) }; render(); break;
      case 'bank-reset': window._bankF = { prof:'', q:'', group:false }; render(); break;
      case 'q-edit': qModal(id); break;
      case 'q-del': confirmDialog('Hapus soal?', 'Soal dihapus dari bank; riwayat jawaban peserta tetap tersimpan.', 'Hapus', function(){
          var q = DB.questions.find(function(x){ return x.id === id; });
          DB.questions = DB.questions.filter(function(x){ return x.id !== id; });
          audit(me().id,'DELETE_SOAL', id, q ? q.text.slice(0,50) : id);
          saveDB(); toast('Soal dihapus.', 'ok'); render();
        }, true); break;
      case 'cbt-bulk': cbtScheduleModal(null); break;
      case 'cbt-schedule': cbtScheduleModal(id); break;
      case 'cbt-reset': confirmDialog('Batalkan jadwal CBT?', 'Peserta kembali ke status belum dijadwalkan.', 'Batalkan', function(){
          var l = DB.lamaran.find(function(x){ return x.id === id; });
          if(!l) return;
          l.kompetensi = {status:'belum'};
          audit(me().id,'BATAL_CBT', id, 'Jadwal dibatalkan');
          notify(l.pelamarId,'Jadwal CBT dibatalkan','Penjadwalan Test Kompetensi untuk ' + id + ' dibatalkan oleh panitia. Menunggu jadwal baru.', 'warn', '#/pelamar/cbt');
          saveDB(); toast('Jadwal dibatalkan.', 'warn'); render();
        }, true); break;
      case 'nilai-edit': nilaiModal(id); break;
      case 'pass-kompetensi': confirmDialog('Lolos Test Kompetensi?', 'Peserta akan lanjut ke tahap <b>Wawancara</b> dan masuk daftar penjadwalan Tim Wawancara.', 'Lolos & Lanjutkan', function(){
          var l = DB.lamaran.find(function(x){ return x.id === id; });
          if(!l) return;
          l.kompetensi.lolos = true; l.stage = 'wawancara';
          var lo = lowonganOf(l);
          audit(me().id,'KEPUTUSAN_KOMPETENSI', id, 'LOLOS — lanjut wawancara');
          notify(l.pelamarId,'Anda lolos Test Kompetensi','Selamat! Anda dinyatakan lolos Test Kompetensi ' + id + ' (' + lo.jabatan + '). Menunggu penjadwalan wawancara.', 'ok', '#/pelamar/lamaran');
          DB.users.filter(function(x){ return userHasRole(x, 'wawancara'); }).forEach(function(wa){
            notify(wa.id,'Perlu penjadwalan wawancara', l.id + ' (' + lo.jabatan + ') lolos kompetensi — masuk daftar penjadwalan wawancara.', 'info', '#/wawancara/jadwal');
          });
          saveDB(); toast('Peserta lolos — lanjut wawancara.', 'ok'); render();
        }); break;
      case 'fail-kompetensi': confirmDialog('Tidak Lolos Test Kompetensi?', 'Proses seleksi peserta <b>berakhir</b> pada tahap ini dan bersifat final.', 'Tetapkan Tidak Lolos', function(){
          var l = DB.lamaran.find(function(x){ return x.id === id; });
          if(!l) return;
          l.kompetensi.lolos = false;
          audit(me().id,'KEPUTUSAN_KOMPETENSI', id, 'TIDAK LOLOS — seleksi berakhir');
          notify(l.pelamarId,'Hasil Test Kompetensi','Mohon maaf, Anda belum lolos pada tahap Test Kompetensi ' + id + '. Terima kasih atas partisipasi Anda.', 'dan', '#/pelamar/lamaran');
          saveDB(); toast('Peserta dinyatakan tidak lolos.', 'warn'); render();
        }, true); break;
      case 'ks-schedule': ksScheduleModal(id); break;
      case 'ks-input': ksInputModal(id); break;
      case 'wa-bulk': waScheduleModal(null); break;
      case 'wa-schedule': waScheduleModal(id); break;
      case 'wa-score': waScoreModal(id); break;
      case 'export-hasil': exportHasilCSV(); break;
      case 'export-audit': exportAuditCSV(); break;
      case 'user-add': userModal(null); break;
      case 'user-edit': userModal(id); break;
      case 'user-del': userDelete(id); break;
      /* v1.4.0: pindah tampilan role aktif (multi-role) */
      case 'switch-role': switchRole(el.getAttribute('data-r')); break;
      case 'lo-add': lowonganModal(null); break;
      case 'lo-edit': lowonganModal(id); break;
      case 'lo-del': lowonganDelete(id); break;
      /* v1.5.0: kelola periode rekrutmen + menu Kelola Data Pelamar */
      case 'periode-add': periodeAddModal(); break;
      case 'periode-aktif': periodeSetActive(id); break;
      case 'periode-del': periodeDelete(id); break;
      case 'pl-detail': openPelamarDetail(id); break;
      case 'pl-view-doc': viewDocPelamar(id, k); break;
      case 'pl-foto-zoom': plFotoZoom(id); break;
      case 'export-pelamar': exportPelamarXlsx(); break;
      /* v2.2.0: ALAT MANAJEMEN DATA SUPERADMIN — ekspor (xlsx/csv/pdf), wizard
         impor CSV massal, dan unduh template; registry per menu di DTUI */
      case 'dt-export': DTUI.onExport(el.getAttribute('data-menu'), el.getAttribute('data-fmt')); break;
      case 'dt-import': DTUI.onImport(el.getAttribute('data-menu')); break;
      case 'dt-tpl': DTUI.onTemplate(el.getAttribute('data-menu')); break;
      case 'sa-pelamar-add': saPelamarAddModal(); break;
      case 'pl-reset': window._plQ = ''; window._plPend = ''; window._plBio = ''; window._plPeriode = ''; window._plLo = ''; window._plStatus = ''; window._plSort = 'nama-asc'; window._plUnit = ''; resetPage('adm-pel'); render(); break;
      /* v1.7.0: menu PROFIL PELAMAR (superadmin) */
      case 'pp-detail': ppOpenDetail(id); break;
      case 'pp-view-doc': viewDocPelamar(id, k); break;
      case 'pp-foto-zoom': plFotoZoom(id); break;
      case 'export-profil-pelamar': ppExportXlsx(); break;
      /* v1.9.0 UBAC: reset filter manajemen pengguna */
      case 'us-reset': window._usQ = ''; window._usRole = ''; window._usUnit = ''; resetPage('us-list'); render(); break;
      case 'pp-reset': window._ppQ = ''; window._ppPendSt = ''; window._ppYear = ''; window._ppSort = 'nama-asc'; window._ppUnit = ''; render(); break;
      /* FIX AUDIT 14 Des 2026: aksi 'reset-data' DIHAPUS — sisa alat pengembangan
         (seedDB prototipe + mass delete). Tombolnya sudah dihapus dari
         Pengaturan; handler mati pun dikeluarkan agar tidak dapat dipanggil
         dari konsol/tombol lama yang ter-cache Service Worker. */
      case 'publish-results': publishResults(); break;
      case 'unpublish': unpublishResults(); break;
      case 'del-notifs': clearNotifs(); break;
      case 'db-test': dbTest(); break;
      case 'confirm-submit-exam': confirmSubmitExam(); break;
      case 'exam-answer': examAnswer(el.getAttribute('data-qid'), Number(el.getAttribute('data-i'))); break;
      case 'exam-goto': examGoto(Number(el.getAttribute('data-i'))); break;
      case 'exam-next': examNext(); break;
      case 'exam-prev': examPrev(); break;
      case 'exam-flag': examFlag(); break;
    }
  });

  document.addEventListener('submit', function(e){
    var form = e.target;
    var name = form.getAttribute('data-form');
    if(!name) return;
    e.preventDefault();
    /* v1.9.2 KINERJA: guard double-submit — klik ganda pada tombol kirim tidak
       lagi mengirim permintaan duplikat (mencegah data ganda). Flag dilepas
       otomatis setelah 4 dtk agar percobaan sah berikutnya tetap bisa. */
    if(form.getAttribute('data-busy') === '1') return;
    form.setAttribute('data-busy', '1');
    setTimeout(function(){ try { form.removeAttribute('data-busy'); } catch(err){} }, 4000);
    switch(name){
      case 'login': doLogin(e); break;
      case 'register': doRegister(e); break;
      case 'biodata': saveBiodata(e); break;
      case 'sanggah': submitSanggah(e); break;
      case 'ganti-pass': changePass(e); break;
      /* v1.9.1 KEAMANAN: atur ulang kata sandi publik (token sekali pakai) */
      case 'reset-pass': doResetPass(e); break;
      case 'broadcast': doBroadcast(e); break;
      case 'settings': saveSettings(e); break;
    }
  });

  document.addEventListener('change', function(e){
    var inp = e.target.closest('[data-doc-upload]');
    if(inp){ handleDocUpload(inp, inp.getAttribute('data-doc-upload')); }
    /* v2.1.0: input data-tpl-upload dihapus — alur template panitia tidak lagi
       ada pada standar dokumen 5 kategori. */
    /* v1.8.2: draft verifikasi — pilihan keputusan memicu render (kolom alasan
       muncul), sisanya cukup dicatat ke draft TANPA render agar fokus input
       tidak hilang. Draft hidup di _reviewDrafts sehingga aman dari render()
       maupun buka-tutup pratinjau dokumen. */
    var rvDec = e.target.closest('[data-review-decision]');
    if(rvDec){ rvCaptureDraft(e.target); rvCaptureDecision(rvDec); }
    else if(e.target.closest('[data-doc-status],[data-doc-note],[data-review-note],[data-review-alasan]')){ rvCaptureDraft(e.target); }
    if(e.target.id === 'aud-role'){ window._audRole = e.target.value; render(); }
    if(e.target.id === 'aud-act'){ window._audAct = e.target.value; render(); }
    /* v1.9.8: filter & pengelompokan Bank Soal per kode profesi */
    if(e.target.id === 'doc-page-in'){ var pn = Math.max(1, Math.round(Number(e.target.value) || 1)); if(!_docViewState.pages || pn <= _docViewState.pages){ _docViewState.page = pn; docRerenderMedia(); } }
    if(e.target.id === 'q-f-prof'){ window._bankF = window._bankF || { prof:'', q:'', group:false }; window._bankF.prof = e.target.value; render(); }
    if(e.target.id === 'q-f-group'){ window._bankF = window._bankF || { prof:'', q:'', group:false }; window._bankF.group = !!e.target.checked; render(); }
    /* v1.5.0: filter & urutan Kelola Data Pelamar */
    if(e.target.id === 'pl-f-pend'){ window._plPend = e.target.value; render(); }
    if(e.target.id === 'pl-f-bio'){ window._plBio = e.target.value; render(); }
    if(e.target.id === 'pl-f-per'){ window._plPeriode = e.target.value; render(); }
    if(e.target.id === 'pl-f-lo'){ window._plLo = e.target.value; render(); }
    if(e.target.id === 'pl-f-status'){ window._plStatus = e.target.value; render(); }
    if(e.target.id === 'pl-sort'){ window._plSort = e.target.value; render(); }
    /* v1.7.0: filter & urutan Profil Pelamar */
    if(e.target.id === 'pp-f-pend'){ window._ppPendSt = e.target.value; render(); }
    if(e.target.id === 'pp-f-per'){ window._ppYear = e.target.value; render(); }
    if(e.target.id === 'pp-sort'){ window._ppSort = e.target.value; render(); }
    /* v1.9.0 UBAC: filter unit/penempatan seluruh daftar staf + filter
       manajemen pengguna (role & unit) oleh Superadmin */
    if(e.target.id === 'op-unit'){ window._opUnit = e.target.value; render(); }
    if(e.target.id === 'pj-unit'){ window._pjUnit = e.target.value; render(); }
    if(e.target.id === 'pj-unit2'){ window._pjUnit2 = e.target.value; render(); }
    if(e.target.id === 'pj-unit3'){ window._pjUnit3 = e.target.value; render(); }
    if(e.target.id === 'wa-unit'){ window._waUnit = e.target.value; render(); }
    if(e.target.id === 'wa-unit2'){ window._waUnit2 = e.target.value; render(); }
    if(e.target.id === 'rk-unit'){ window._rkUnit = e.target.value; render(); }
    if(e.target.id === 'pl-unit'){ window._plUnit = e.target.value; render(); }
    if(e.target.id === 'pp-unit'){ window._ppUnit = e.target.value; render(); }
    if(e.target.id === 'us-role'){ window._usRole = e.target.value; resetPage('us-list'); render(); }
    if(e.target.id === 'us-unit'){ window._usUnit = e.target.value; resetPage('us-list'); render(); }
  });

  /* v1.8.2: capture draft verifikasi berkas pada input & change (tanpa
     render — nilai tetap hidup di _reviewDrafts dan ikut saat disimpan) */
  function rvCaptureDraft(t){
    var lam = _reviewLamId; if(!lam) return;
    var d = _reviewDrafts[lam]; if(!d) return;
    if(t.hasAttribute && t.hasAttribute('data-doc-status')){ var k = t.getAttribute('data-doc-status'); if(d.docs[k]) d.docs[k].status = t.value; }
    else if(t.hasAttribute && t.hasAttribute('data-doc-note')){ var k2 = t.getAttribute('data-doc-note'); if(d.docs[k2]) d.docs[k2].note = t.value; }
    else if(t.id === 'rv-note'){ d.noteUmum = t.value; }
    else if(t.id === 'rv-alasan'){ d.alasan = t.value; }
  }
  function rvCaptureDecision(sel){
    var lam = _reviewLamId; if(!lam) return;
    var d = _reviewDrafts[lam]; if(!d) return;
    d.decision = sel.value || '';
    render();
  }
  var searchDebounce = null;
  document.addEventListener('input', function(e){
    if(e.target.id === 'op-search'){
      resetPage('verif');
      window._opQ = e.target.value;
      clearTimeout(searchDebounce);
      var pos = e.target.selectionStart;
      searchDebounce = setTimeout(function(){ render(); var inp = document.getElementById('op-search'); if(inp){ inp.focus(); inp.setSelectionRange(pos,pos); } }, 420);
    }
    /* v1.11.0: pencarian master formasi (nama/kode) di Kelola Lowongan */
    if(e.target.id === 'fm-q'){
      window._fmQ = e.target.value;
      clearTimeout(searchDebounce);
      var posF = e.target.selectionStart;
      searchDebounce = setTimeout(function(){ render(); var inpF = document.getElementById('fm-q'); if(inpF){ inpF.focus(); inpF.setSelectionRange(posF,posF); } }, 380);
    }
    if(e.target.id === 'aud-q'){
      window._audQ = e.target.value;
      clearTimeout(searchDebounce);
      var pos2 = e.target.selectionStart;
      searchDebounce = setTimeout(function(){ render(); var inp = document.getElementById('aud-q'); if(inp){ inp.focus(); inp.setSelectionRange(pos2,pos2); } }, 420);
    }
    /* v1.9.8: pencarian Bank Soal (pertanyaan/opsi) per kode profesi */
    if(e.target.id === 'q-search'){
      window._bankF = window._bankF || { prof:'', q:'', group:false };
      window._bankF.q = e.target.value;
      clearTimeout(searchDebounce);
      var posQ = e.target.selectionStart;
      searchDebounce = setTimeout(function(){ render(); var inp2 = document.getElementById('q-search'); if(inp2){ inp2.focus(); inp2.setSelectionRange(posQ,posQ); } }, 380);
    }
    /* v1.5.0: pencarian Kelola Data Pelamar (nama/NIK/email/HP) */
    if(e.target.id === 'pl-search'){
      resetPage('adm-pel');
      window._plQ = e.target.value;
      clearTimeout(searchDebounce);
      var pos3 = e.target.selectionStart;
      searchDebounce = setTimeout(function(){ render(); var inp = document.getElementById('pl-search'); if(inp){ inp.focus(); inp.setSelectionRange(pos3,pos3); } }, 380);
    }
    /* v1.9.0 UBAC: pencarian manajemen pengguna (Superadmin) */
    if(e.target.id === 'us-search'){
      window._usQ = e.target.value;
      clearTimeout(searchDebounce);
      var posS = e.target.selectionStart;
      searchDebounce = setTimeout(function(){ render(); var inpS = document.getElementById('us-search'); if(inpS){ inpS.focus(); inpS.setSelectionRange(posS,posS); } }, 380);
    }
    /* v1.9.0 UBAC: pencarian daftar peserta Tim Penguji & Tim Wawancara */
    if(e.target.id === 'pj-search' || e.target.id === 'wa-search'){
      window[e.target.id === 'pj-search' ? '_pjQ' : '_waQ'] = e.target.value;
      clearTimeout(searchDebounce);
      var posU = e.target.selectionStart;
      searchDebounce = setTimeout(function(){ render(); var inpU = document.getElementById(e.target.id); if(inpU){ inpU.focus(); inpU.setSelectionRange(posU,posU); } }, 400);
    }
    /* v1.7.0: pencarian Profil Pelamar (nama/NIK/email/HP) */
    if(e.target.id === 'pp-search'){
      window._ppQ = e.target.value;
      clearTimeout(searchDebounce);
      var pos4 = e.target.selectionStart;
      searchDebounce = setTimeout(function(){ render(); var inp = document.getElementById('pp-search'); if(inp){ inp.focus(); inp.setSelectionRange(pos4,pos4); } }, 380);
    }
  });

  window.addEventListener('hashchange', render);
}

/* ---------- Boot ---------- */
(function boot(){
  getDB();
  if(window.SirekSync) window.SirekSync.init();
  applyTheme();
  bindGlobalEvents();
  setInterval(updateCountdowns, 1000);
  /* v1.8.0: hidrasi thumbnail dokumen (fetch on-demand + cache) */
  setInterval(function(){ try{ if(window.SirekSync) SirekSync.hydrateDocThumbs(); }catch(e){} }, 1200);
  /* daftarkan after-hook exam runner */
  if(ROUTES['#/pelamar/ujian']) ROUTES['#/pelamar/ujian'].after = function(){ setTimeout(updateCountdowns, 100); };
  /* route default */
  if(!location.hash) location.hash = '#/';
  /* Logo tunggal SELALU tampil di awal (3 detik) sebelum masuk dashboard/login */
  showSplashThen(function(){
    var target = me() ? '#/app' : '#/login';
    if(location.hash === '#/' || location.hash === '' || location.hash === '#'){ location.hash = target; }
    render();
  });
  /* ---------- v1.9.1 KEAMANAN & KETAHANAN ----------
     (a) Idle auto-logout: sesi mati otomatis setelah 30 menit tanpa aktivitas
         (pointer/keyboard/touch dianggap aktivitas) — token juga dicabut
         server-side melalui logout() (bumpSessionVer).
     (b) FAILSAFE REDIRECT: health check berkala. Fallback HANYA dipicu bila
         platform benar-benar tidak dapat diakses (kegagalan JARINGAN ≥3 kali
         berturut-turut, BUKAN HTTP 500 tunggal dan BUKAN kegagalan satu API),
         setelah pernah sehat, bukan saat pengguna mengerjakan CBT (jawaban
         tersimpan aman lokal dan tidak diganggu), dan hanya SEKALI per sesi
         browser (sessionStorage) → anti infinite redirect loop. Pengguna yang
         belum login / salah sandi TIDAK pernah memicu fallback. */
  (function(){
    var lastAct = Date.now();
    ['pointerdown','keydown','wheel','touchstart'].forEach(function(ev){
      document.addEventListener(ev, function(){ lastAct = Date.now(); }, { passive: true });
    });
    setInterval(function(){
      if(DB.session && Date.now() - lastAct > 30 * 60e3){
        audit((me() && me().id) || '', 'IDLE_LOGOUT', (me() && me().email) || '', 'Sesi diakhiri otomatis — tidak ada aktivitas 30 menit');
        saveDB();
        logout();
        toast('Sesi diakhiri otomatis karena tidak ada aktivitas 30 menit.', 'warn');
      }
    }, 60e3);
  })();
  (function(){
    if(!window.SirekSync || !SirekSync.enabled()) return;
    if(location.protocol === 'file:') return; /* offline lokal — tanpa fallback */
    /* v2.1 DIAGNOSTIK: halaman via HTTP (bukan HTTPS/localhost) → bukan secure
       context; Chrome memblokir seluruh fetch ke Supabase (CORS/PNA: "not a
       secure context … more-private address space 'local'"). Beri peringatan
       yang jelas di layar, bukan hanya error console. */
    var _localhost = (location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname === '[::1]');
    if (location.protocol === 'http:' && !_localhost) {
      var _httpsUrl = 'https://' + location.host + '/';
      console.warn('SIREK: halaman dibuka via HTTP — bukan secure context. Chrome akan memblokir fetch ke Supabase. Buka via ' + _httpsUrl);
      setTimeout(function(){ try { toast('Halaman ini harus dibuka via HTTPS agar dapat terhubung ke server. Buka ' + _httpsUrl, 'err'); } catch(e){} }, 600);
    }
    var fails = 0, everOk = false, shown = false;
    try { shown = !!sessionStorage.getItem('sirek-failsafe-shown'); } catch(e){ shown = false; }
    function probe(){
      var h = (location.hash || '#/').split('?')[0];
      if(h === '#/pelamar/ujian') return; /* CBT berlangsung: JANGAN ganggu */
      if(shown) return;                   /* anti-loop: sekali per sesi */
      var done = false;
      var to = setTimeout(function(){ if(!done){ done = true; fail(); } }, 8000);
      /* v2.2.1: probe lewat RPC Supabase di dalam halaman (SirekSync.probeHealth),
         BUKAN GET api/health ke origin sendiri — endpoint itu tidak ada di
         GitHub Pages; kegagalannya (404, bahkan ERR_CERT_* saat sertifikat
         domain baru belum terbit) memenuhi console dan menghalangi
         health-check hosting statis. */
      function onProbe(h){
        if(to) clearTimeout(to);
        if(done) return; done = true;
        if(h && h.db && h.db.reachable){
          everOk = true; fails = 0;
          if(document.getElementById('failsafe-overlay')) removeFailsafe();
        } else fail();
      }
      function probeFail(){
        if(!done){ done = true; if(to) clearTimeout(to); fail(); }
      }
      try { SirekSync.probeHealth(true).then(onProbe, probeFail); }
      catch(e){ probeFail(); }
    }
    function fail(){
      /* HTTP error bukan mati; hanya network error (fetch throw/abort) dihitung */
      fails++;
      if(!everOk || fails < 3) return;   /* wajib pernah sehat + 3× gagal jaringan */
      try { sessionStorage.setItem('sirek-failsafe-shown', '1'); } catch(e){}
      shown = true;
      showFailsafe();
    }
    function showFailsafe(){
      if(document.getElementById('failsafe-overlay')) return;
      var o = document.createElement('div');
      o.id = 'failsafe-overlay';
      o.style.cssText = 'position:fixed;inset:0;z-index:100000;background:linear-gradient(160deg,#f2f7f5,#e6f0ec);display:flex;align-items:center;justify-content:center;padding:24px';
      o.innerHTML = '<div style="max-width:520px;width:100%;background:#fff;border-radius:16px;box-shadow:0 12px 40px rgba(18,47,38,.14);padding:clamp(20px,5vw,40px);text-align:center;font-family:system-ui,sans-serif">' +
        '<span style="display:inline-block;background:#fef3c7;color:#92400e;border-radius:999px;padding:6px 14px;font-size:13px;font-weight:600;margin-bottom:14px">Pemberitahuan Layanan</span>' +
        '<h2 style="font-size:22px;margin:0 0 8px;color:#122f26">SIREK Sementara Tidak Tersedia</h2>' +
        '<p style="color:#5c7a70;font-size:14px;line-height:1.6;margin:0 0 14px">Koneksi ke layanan SIREK terputus beberapa kali. Jika Anda sedang mengerjakan CBT, jawaban Anda tersimpan aman di perangkat ini. Anda akan diarahkan ke situs utama, atau tetap di sini untuk mencoba lagi.</p>' +
        '<p style="font-size:13px;color:#5c7a70;margin:0 0 16px">Mengarahkan dalam <b id="fs-t" style="color:#0f766e;font-size:17px">20</b> detik…</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">' +
        '<a href="https://mukminnasri.com" style="padding:12px 20px;border-radius:10px;background:#0f766e;color:#fff;text-decoration:none;font-weight:600;font-size:14px">Buka Situs Utama</a>' +
        '<button id="fs-stay" type="button" style="padding:12px 20px;border-radius:10px;background:#fff;color:#0f766e;border:1.5px solid #0f766e;font-weight:600;font-size:14px;cursor:pointer">Tetap di SIREK &amp; Coba Lagi</button></div></div>';
      document.body.appendChild(o);
      var n = 20, t = document.getElementById('fs-t');
      var iv = setInterval(function(){ n--; if(t) t.textContent = n; if(n <= 0){ clearInterval(iv); location.href = 'https://mukminnasri.com'; } }, 1000);
      var b = document.getElementById('fs-stay');
      if(b) b.addEventListener('click', function(){
        clearInterval(iv);
        try { sessionStorage.setItem('sirek-failsafe-dismissed', '1'); } catch(e){}
        removeFailsafe();
        toast('Mencoba menyambung ulang ke layanan SIREK…', 'warn');
      });
    }
    function removeFailsafe(){
      var o = document.getElementById('failsafe-overlay');
      if(o && o.parentNode) o.parentNode.removeChild(o);
      fails = 0; /* pengguna memilih tetap — probe lanjut tapi overlay tak muncul lagi sesi ini */
    }
    setInterval(probe, 45000);
    setTimeout(probe, 6000);
  })();
  /* PWA: service worker (berfungsi saat di-hosting via HTTPS/localhost) */
  if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')){
    var dikendalikan = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(function(reg){
      /* cek sw.js baru tiap 15 menit agar deploy berikutnya terdeteksi tanpa buka-tutup tab */
      setInterval(function(){ reg.update().catch(function(){ /* offline — abaikan */ }); }, 15*60*1000);
    }).catch(function(){ /* offline cache tidak tersedia pada file:// */ });
    /* Saat SW baru mengambil alih halaman lama (skipWaiting+claim), tampilkan
       pita "Muat Ulang" — tanpa reload otomatis agar tidak mengganggu ujian. */
    navigator.serviceWorker.addEventListener('controllerchange', function(){
      if(!dikendalikan){ dikendalikan = true; return; } /* klaim pertama pada muatan halaman baru — bukan pembaruan */
      if(document.getElementById('sw-update-bar')) return;
      var bar = document.createElement('div');
      bar.id = 'sw-update-bar';
      bar.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;max-width:520px;margin:0 auto;display:flex;gap:12px;align-items:center;justify-content:space-between;background:#122f26;color:#fff;padding:12px 16px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.35);font-size:14px';
      bar.innerHTML = '<span>Versi baru SIREK tersedia — muat ulang untuk memakainya.</span>';
      var btn = document.createElement('button');
      btn.textContent = 'Muat Ulang';
      btn.style.cssText = 'background:#fff;color:#122f26;border:0;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;white-space:nowrap';
      btn.onclick = function(){ location.reload(); };
      bar.appendChild(btn);
      document.body.appendChild(bar);
    });
  }
})();
