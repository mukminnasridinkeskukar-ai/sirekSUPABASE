/* ================= SIREK Core: icons, utils, DB, seed, auth, router, shell ================= */
'use strict';

/* ---------- Icons (feather-style, inline SVG) ---------- */
var IC = {
  home:'<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  clipboard:'<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
  clipcheck:'<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><polyline points="9 14 11 16 15 11.5"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  userplus:'<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
  usercheck:'<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/>',
  msg:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  heart:'<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  sliders:'<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  bell:'<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  search:'<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  check:'<polyline points="20 6 9 17 4 12"/>',
  checkc:'<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  x:'<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  xc:'<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
  alert:'<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  alertc:'<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  clock:'<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  award:'<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
  download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  plus:'<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  edit:'<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash:'<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  eye:'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  /* v1.7.6: ikon external-link untuk tombol "Buka di Tab Baru" pada pratinjau dokumen */
  ext:'<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  menu:'<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  sun:'<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
  moon:'<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  chevR:'<polyline points="9 18 15 12 9 6"/>',
  chevL:'<polyline points="15 18 9 12 15 6"/>',
  chevD:'<polyline points="6 9 12 15 18 9"/>',
  send:'<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/>',
  pin:'<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  brief:'<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  book:'<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  activity:'<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  list:'<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  refresh:'<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
  lock:'<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  arrowR:'<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  info:'<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  filter:'<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
  save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  ext:'<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  folder:'<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  flag:'<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  phone:'<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  zap:'<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  star:'<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  timer:'<circle cx="12" cy="13" r="8"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="10" y1="2" x2="14" y2="2"/>',
  /* v1.9.9: kontrol pratinjau dokumen (zoom & putar) */
  zoomin:'<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>',
  zoomout:'<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>',
  rotate:'<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
  /* v2.4.0: layar penuh (viewer dokumen, brief §6) */
  fs:'<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  /* v1.7.0: kartu identitas — menu Profil Pelamar (superadmin) */
  idcard:'<rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="8.5" cy="11" r="2.5"/><path d="M4.5 17c.6-1.8 2.1-3 4-3s3.4 1.2 4 3"/><line x1="15.5" y1="9" x2="19.5" y2="9"/><line x1="15.5" y1="12.5" x2="19.5" y2="12.5"/><line x1="15.5" y1="16" x2="17.5" y2="16"/>',
  /* v2.3.0: modul Pengumuman — ikon megafon (menu semua akun) */
  mega:'<path d="M3 10v4a1 1 0 0 0 1 1h2l4 4a1 1 0 0 0 1.7-.7V5.7A1 1 0 0 0 10 5l-4 4H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9.5 9.5 0 0 1 0 13"/>'
};
function I(name, cls){
  return '<svg class="ic ' + (cls||'') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[name]||IC.info) + '</svg>';
}

/* ---------- Logo SIREK (SVG, tiga varian) ---------- */
function logoSVG(variant, h){
  var hh = h || 40;
  var uid = 'g' + Math.random().toString(36).slice(2,8);
  var defs = '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#10B981"/><stop offset="0.55" stop-color="#0F766E"/><stop offset="1" stop-color="#0B4A45"/></linearGradient></defs>';
  var crossPath = '<rect x="59" y="27" width="26" height="90" rx="9" fill="{CF}"/><rect x="27" y="59" width="90" height="26" rx="9" fill="{CF}"/>';
  var sPath = 'M 88 44 C 78 30 56 32 52 48 C 49 61 61 64 72 69 C 83 74 95 78 92 92 C 88 107 63 105 55 94';
  var iconFull = '<rect x="8" y="8" width="128" height="128" rx="34" fill="url(#' + uid + ')"/>' +
    '<rect x="59" y="27" width="26" height="90" rx="9" fill="#fff"/>' +
    '<rect x="27" y="59" width="90" height="26" rx="9" fill="#fff"/>' +
    '<path d="' + sPath + '" fill="none" stroke="#0B4A45" stroke-width="12" stroke-linecap="round"/>';
  if(variant === 'icon'){
    return '<svg height="' + hh + '" viewBox="0 0 144 144" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Logo SIREK">' + defs + iconFull + '</svg>';
  }
  var white = (variant === 'white');
  var iconW = '<rect x="8" y="8" width="128" height="128" rx="34" fill="' + (white ? 'rgba(255,255,255,0.14)' : 'url(#' + uid + ')') + '" ' + (white ? 'stroke="rgba(255,255,255,0.85)" stroke-width="2.5"' : '') + '/>' +
    '<rect x="59" y="27" width="26" height="90" rx="9" fill="#fff"/>' +
    '<rect x="27" y="59" width="90" height="26" rx="9" fill="#fff"/>' +
    '<path d="' + sPath + '" fill="none" stroke="#0B4A45" stroke-width="12" stroke-linecap="round"/>';
  var wordFill = white ? '#FFFFFF' : 'var(--teal)';
  var tagFill  = white ? 'rgba(255,255,255,0.8)' : 'var(--muted)';
  var word = '<text x="156" y="92" font-family="Plus Jakarta Sans,Inter,system-ui,sans-serif" font-weight="800" font-size="66" letter-spacing="3" fill="' + wordFill + '">SIREK</text>' +
    '<text x="159" y="122" font-family="Inter,system-ui,sans-serif" font-weight="600" font-size="15.5" letter-spacing="4.6" fill="' + tagFill + '">SISTEM REKRUTMEN KESEHATAN</text>';
  return '<svg height="' + hh + '" viewBox="0 0 600 140" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SIREK — Sistem Rekrutmen Kesehatan">' + defs + iconW + word + '</svg>';
}

/* ---------- Utils ---------- */
function esc(s){
  if(s === null || s === undefined) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function now(){ return Date.now(); }
/* v1.9.5: pencarian pengguna berdasar id — dipakai penampil identitas petugas
   pada riwayat verifikasi (04-views-operator) tanpa duplikasi find. */
function userById(id){ return DB.users.find(function(x){ return x && x.id === id; }) || null; }
function uid(p){ return (p||'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
function fmtDate(iso){
  if(!iso) return '-';
  var d = new Date(iso); if(isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
}
function fmtDT(iso){
  if(!iso) return '-';
  var d = new Date(iso); if(isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}) + ', ' +
    d.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
}
function fmtNum(n){ return (Math.round(n*10)/10).toLocaleString('id-ID'); }
function timeAgo(ts){
  var diff = now() - ts;
  if(diff < 60e3) return 'baru saja';
  if(diff < 3600e3) return Math.floor(diff/60e3) + ' mnt lalu';
  if(diff < 86400e3) return Math.floor(diff/3600e3) + ' jam lalu';
  return Math.floor(diff/86400e3) + ' hari lalu';
}
function countdown(ms){
  if(ms <= 0) return 'habis';
  var s = Math.floor(ms/1000), d = Math.floor(s/86400), h = Math.floor(s%86400/3600), m = Math.floor(s%3600/60), sec = s%60;
  if(d > 0) return d + 'h ' + h + 'j ' + m + 'm';
  if(h > 0) return h + 'j ' + m + 'm ' + sec + 'd';
  return m + 'm ' + sec + 'd';
}
/* Hash legacy (DJB2) — AUDIT v1.3.14: KHUSUS mode lokal file:// (tanpa server).
   Server pusat memakai PBKDF2 (api/_lib.js passHash); passVerify() di server
   menerima format legacy ini sehingga akun lokal tetap bisa login via /api/login. */
function hashPass(p){
  var h = 5381;
  p = 'sirek$' + p;
  for(var i=0;i<p.length;i++){ h = ((h<<5)+h) ^ p.charCodeAt(i); }
  return 'h' + (h>>>0).toString(36);
}
function initials(name){
  return String(name||'?').split(' ').filter(Boolean).slice(0,2).map(function(w){return w[0].toUpperCase();}).join('');
}
/* Avatar dengan dukungan foto profil (u.foto = dataURL) */
function avatarHTML(u, style){
  if(u && u.foto) return '<div class="avatar avatar-img"' + (style ? ' style="' + style + '"' : '') + '><img src="' + esc(u.foto) + '" alt="' + esc(u.name) + '" draggable="false"></div>';
  return '<div class="avatar"' + (style ? ' style="' + style + '"' : '') + '>' + initials(u ? u.name : '') + '</div>';
}
/* Pilih & proses foto profil: potong persegi (cover), kompres JPEG 256×256, simpan di akun */
function pickFoto(){
  var u = me();
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = function(){
    var f = inp.files && inp.files[0];
    if(!f) return;
    if(!/^image\//.test(f.type)){ toast('File harus berupa gambar (JPG/PNG/WebP).', 'err'); return; }
    if(f.size > 8*1024*1024){ toast('Ukuran file maksimal 8 MB.', 'err'); return; }
    var img = new Image();
    var url = URL.createObjectURL(f);
    img.onload = function(){
      try{
        var S = 256, cv = document.createElement('canvas');
        cv.width = S; cv.height = S;
        var ctx = cv.getContext('2d');
        var side = Math.min(img.width, img.height); /* cover-crop ke tengah */
        ctx.drawImage(img, (img.width-side)/2, (img.height-side)/2, side, side, 0, 0, S, S);
        u.foto = cv.toDataURL('image/jpeg', 0.85);
        audit(u.id, 'UBAH_FOTO', u.email, 'Foto profil diperbarui');
        saveDB();
        toast('Foto profil diperbarui.', 'ok');
        render();
      }catch(err){ toast('Gagal memproses gambar.', 'err'); }
      URL.revokeObjectURL(url);
    };
    img.onerror = function(){ URL.revokeObjectURL(url); toast('Gambar tidak dapat dibaca.', 'err'); };
    img.src = url;
  };
  inp.click();
}
function removeFoto(){
  var u = me();
  confirmDialog('Hapus foto profil?', 'Foto akan dihapus dan diganti inisial nama Anda.', 'Hapus', function(){
    u.foto = null;
    audit(u.id, 'HAPUS_FOTO', u.email, 'Foto profil dihapus');
    saveDB(); toast('Foto profil dihapus.', 'ok'); render();
  }, true);
}
function dstr(n){ return n < 10 ? '0'+n : ''+n; }
function toLocalInput(d){
  return d.getFullYear()+'-'+dstr(d.getMonth()+1)+'-'+dstr(d.getDate())+'T'+dstr(d.getHours())+':'+dstr(d.getMinutes());
}

/* ---------- v1.5.0: Zona waktu platform = WITA (Asia/Makassar, UTC+8 tetap) ----------
   Seluruh jadwal (buka/tutup lowongan) disimpan sebagai timestamp absolut;
   INPUT superadmin diinterpretasi sebagai jam WITA, dan seluruh TAMPILAN
   diformat dalam WITA — konsisten di desktop/laptop/tablet/smartphone
   apa pun zona waktu perangkat. */
var WITA_OFFSET_MIN = 8 * 60;
function witaParts(ts){
  var d = new Date(Number(ts) + WITA_OFFSET_MIN * 60e3);
  return { y:d.getUTCFullYear(), mo:d.getUTCMonth()+1, d:d.getUTCDate(), hh:d.getUTCHours(), mi:d.getUTCMinutes(), ss:d.getUTCSeconds() };
}
/* Timestamp absolut → nilai input date/time dalam jam WITA */
function toWitaInput(ts){
  var p = witaParts(ts);
  return { date: p.y+'-'+dstr(p.mo)+'-'+dstr(p.d), time: dstr(p.hh)+':'+dstr(p.mi) };
}
/* Input tanggal+jam WITA → timestamp absolut (interpretasi UTC+8) */
function witaToTs(dateStr, timeStr){
  if(!dateStr) return null;
  return Date.parse(dateStr + 'T' + (timeStr || '00:00') + ':00+08:00');
}
/* Nomor hari kalender WITA — untuk deteksi "hari terakhir pembukaan" */
function witaDay(ts){ return Math.floor((Number(ts) + WITA_OFFSET_MIN*60e3) / 86400e3); }
function fmtDTWita(ts){
  if(!ts) return '—';
  var d = new Date(ts); if(isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID',{ timeZone:'Asia/Makassar', day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) + ' WITA';
}
/* Hitung mundur panjang: "Sisa waktu: 08 Jam 35 Menit 20 Detik" */
function fmtCdLong(ms){
  if(ms <= 0) return '';
  var s = Math.floor(ms/1000);
  var d = Math.floor(s/86400), h = Math.floor(s%86400/3600), m = Math.floor(s%3600/60), sec = s%60;
  if(d > 0) return d + ' Hari ' + dstr(h) + ' Jam ' + dstr(m) + ' Menit ' + dstr(sec) + ' Detik';
  return dstr(h) + ' Jam ' + dstr(m) + ' Menit ' + dstr(sec) + ' Detik';
}

/* ---------- v1.5.0: Status jadwal lowongan (dihitung dari waktu klien yang
   dibandingkan timestamp absolut — validasi final TETAP di server waktu) ----------
   key: 'belum' (BELUM DIBUKA) | 'buka' (DIBUKA) | 'tutup' (DITUTUP) | 'draft' */
function loWindow(lo, tNow){
  var t = tNow || now();
  if(lo.status === 'draft') return { key:'draft', label:'DRAF', open:false };
  if(lo.status !== 'aktif') return { key:'tutup', label:'DITUTUP', open:false };
  if(lo.buka && t < lo.buka) return { key:'belum', label:'BELUM DIBUKA', open:false, sisa:lo.buka - t, target:lo.buka };
  if(lo.deadline && t > lo.deadline) return { key:'tutup', label:'DITUTUP', open:false, sisa:0 };
  return { key:'buka', label:'DIBUKA', open:true, sisa:lo.deadline ? lo.deadline - t : null, target:lo.deadline || null };
}
/* Hari terakhir pembukaan = hari kalender WITA penutupan == hari sekarang,
   dan penutupan belum terlewati. */
function loLastDay(lo, tNow){
  var t = tNow || now();
  if(!lo.deadline || t > lo.deadline) return false;
  return witaDay(lo.deadline) === witaDay(t);
}

/* ---------- v1.5.0: Periode aktif & lamaran pelamar pada periode aktif ---------- */
function activePeriode(){
  var p = (DB.periode || []).find(function(x){ return x.aktif; });
  if(p) return p;
  return { id:null, nama:DB.settings.periode || '-', mulai:null, selesai:null, aktif:false };
}
/* Lamaran milik pengguna aktif pada PERIODE REKRUTMEN AKTIF — mencakup
   lamaran baru (periodeId terisi) dan lamaran lama (disimpulkan dari
   periode lowongannya). Ini sumber kebenaran UI; server menegakkan ulang. */
function myPeriodApplication(){
  var u = me(); if(!u) return null;
  var ap = activePeriode();
  return DB.lamaran.find(function(l){
    if(l.pelamarId !== u.id) return false;
    if(l.periodeId) return ap.id ? l.periodeId === ap.id : false;
    var lo = lowonganOf(l);
    return !!(lo && lo.periodeId && lo.periodeId === ap.id);
  }) || null;
}

/* ---------- Konstanta domain ---------- */
var STAGES = [
  {key:'berkas',     label:'Seleksi Berkas',  icon:'file',       desc:'Verifikasi biodata & dokumen standar'},
  {key:'kompetensi', label:'Test Kompetensi', icon:'clipcheck',  desc:'Exit Exam / CBT berbasis komputer'},
  {key:'wawancara',  label:'Wawancara',       icon:'users',      desc:'Penilaian kepribadian & loyalitas'},
  {key:'kesehatan',  label:'Test Kesehatan',  icon:'heart',      desc:'MMPI & pemeriksaan laboratorium'},
  {key:'hasil',      label:'Hasil Akhir',     icon:'award',      desc:'Skor gabungan & pengumuman'}
];
var JALUR = ['BLUD','Penugasan Khusus Daerah','BKKD','Kontrak Perorangan','Pihak Ketiga'];
var JALUR_PKD = 'Penugasan Khusus Daerah'; /* jalur dengan dokumen wajib khusus (PKD) */
var ROLES = {
  pelamar:    {label:'Pelamar',          icon:'user'},
  operator:   {label:'Operator Berkas',  icon:'clipcheck'},
  penguji:    {label:'Tim Penguji',      icon:'help'},
  wawancara:  {label:'Tim Wawancara',    icon:'msg'},
  kapdus:     {label:'Kepala Dinas',     icon:'eye'},
  superadmin: {label:'Superadmin',       icon:'shield'}
};
/* Label role yang AMAN: role di luar ROLES (mis. 'guest' dari token tamu,
   atau role lama dari data tersinkron) tidak boleh membuat render crash. */
function roleLabel(r){
  var R = ROLES[r];
  return R ? R.label : (r || '—');
}

/* ---------- v1.4.0: MULTI-ROLE (satu pengguna maksimal 3 role) ----------
   - userRoles(u): seluruh role yang dipegang pengguna. Baris lama tanpa kolom
     roles → fallback [u.role]. SUPERADMIN = FULL ROLE: implisit memegang
     SELURUH role (akses penuh ke semua halaman sistem).
   - userHasRole(u, r): apakah pengguna memegang role r (untuk filter notif,
     broadcast, dan tampilan tabel).
   - activeRole(): role AKTIF sesi ini (pilihan pengguna via role switcher);
     router, menu samping, dashboard, dan canDo() semuanya menuruni role ini.
   - switchRole(r): ganti role aktif (disimpan di sesi, bukan di data pengguna —
     kolom role utama di database TIDAK pernah diubah oleh pergantian tampilan). */
function userRoles(u){
  var arr = (u && Array.isArray(u.roles)) ? u.roles.filter(function(r){ return !!ROLES[r]; }) : [];
  if(!arr.length && u && ROLES[u.role]) arr = [u.role];
  if(arr.indexOf('superadmin') >= 0){
    /* Superadmin: full akses & full role — implisit seluruh role */
    arr = Object.keys(ROLES).slice();
  }
  return arr;
}
function userHasRole(u, r){ return userRoles(u).indexOf(r) !== -1; }
function activeRole(){
  var u = me();
  if(!u) return null;
  var rs = userRoles(u);
  var a = DB.session && DB.session.activeRole;
  if(a && ROLES[a] && rs.indexOf(a) !== -1) return a;
  return rs[0] || u.role || null;
}
function switchRole(r){
  var u = me();
  if(!u || !ROLES[r]) return;
  if(userRoles(u).indexOf(r) === -1){ toast('Anda tidak memegang role tersebut.', 'warn'); return; }
  if(DB.session){ DB.session.activeRole = r; }
  audit(u.id,'GANTI_ROLE', r, 'Berpindah tampilan ke role ' + roleLabel(r));
  saveDB();
  toast('Tampilan aktif: ' + roleLabel(r) + '.', 'info');
  location.hash = '#/app';
  render();
}
/* Deretan chip role aktif — tampil di sidebar & halaman Profil bila pengguna
   memegang lebih dari satu role. */
function roleChipsHTML(u){
  var rs = userRoles(u);
  if(rs.length < 2) return '';
  var cur = activeRole();
  return '<div class="role-switch" role="group" aria-label="Ganti role aktif">' +
    rs.map(function(r){
      return '<button class="role-chip' + (r === cur ? ' active' : '') + '" data-action="switch-role" data-r="' + r + '"' +
        (r === cur ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + I(ROLES[r].icon) + roleLabel(r) + '</button>';
    }).join('') + '</div>';
}
/* ============================================================
   v2.1.0 RESTRUKTURISASI TOTAL DOKUMEN (14 Des 2026)
   SATU-SATUNYA standar dokumen pelamar: TEPAT 5 jenis unggahan wajib.
   Empat dokumen pertama = PDF maksimal 100 KB; pasfoto = JPG/JPEG/PNG
   50–200 KB (latar biru, 4x6 cm). Dokumen gabungan WAJIB sudah disatukan
   menjadi satu file PDF sebelum diunggah — tidak ada lagi slot terpisah
   untuk KTP/NPWP/KK/ijazah/transkrip/STR/CV/sertifikat/pengalaman kerja.
   kind: 'pdf' | 'img' — menentukan validasi ekstensi/MIME/magic bytes.
   ---------------------------------------------------------------
   Data historis (jenis lama: ktp, kk, npwp, tabungan, ijazah, transkrip,
   cv, skck, sksehat, sp, foto, str, sertifikat, skpengalaman, pkd-sedia,
   pkd-kontrak, suratlamaran) TETAP tersimpan sebagai arsip di database
   dan Storage — tidak dihapus; tampil read-only pada bagian "Arsip".
   ============================================================ */
var DOC_PDF_MAX  = 100 * 1024;   /* PDF dokumen: maksimal 100 KB (inklusif) */
var DOC_FOTO_MIN = 50  * 1024;   /* pasfoto: minimal 50 KB */
var DOC_FOTO_MAX = 200 * 1024;   /* pasfoto: maksimal 200 KB (inklusif) */
var DOC_TYPES = [
  { key: 'surat_lamaran', label: 'Surat Lamaran', kind: 'pdf', req: true,
    isi: 'Satu file untuk satu surat lamaran' },
  { key: 'identitas_ktp_npwp_kk', label: 'KTP, NPWP, dan Kartu Keluarga', kind: 'pdf', req: true,
    isi: 'Digabung satu file PDF — urutan isi: KTP, NPWP, kemudian Kartu Keluarga' },
  { key: 'pendidikan_ijazah_transkrip_str', label: 'Ijazah, Transkrip Nilai, dan STR', kind: 'pdf', req: true,
    isi: 'Digabung satu file PDF — urutan isi: Ijazah, transkrip nilai, kemudian STR' },
  { key: 'cv_sertifikat_pengalaman', label: 'CV, Sertifikat Keahlian/Pelatihan, dan Pengalaman Kerja', kind: 'pdf', req: true,
    isi: 'Digabung satu file PDF — urutan isi: CV, sertifikat keahlian/pelatihan, kemudian dokumen pengalaman kerja (jika ada)' },
  { key: 'pasfoto', label: 'Pasfoto Terbaru', kind: 'img', req: true,
    isi: 'Latar belakang biru, ukuran 4 x 6 cm, wajah terlihat jelas — JPG/JPEG/PNG 50–200 KB' }
];
/* Kunci jenis dokumen lama (pra-v2.1.0) — hanya untuk tampilan arsip baca-saja;
   tidak pernah dipakai sebagai slot unggah aktif. */
var DOC_ARSIP_KEYS = ['suratlamaran','ktp','kk','npwp','tabungan','ijazah','transkrip','cv','skck','sksehat','sp','foto','str','sertifikat','skpengalaman','pkd-sedia','pkd-kontrak'];
function docTypeOf(k){
  return DOC_TYPES.find(function(t){ return t.key === k; }) || null;
}
/* Label jenis dokumen apa pun (resmi atau arsip lama) */
function docLabelOf(k){
  var ARSIP_LABEL = { suratlamaran:'Surat Lamaran (arsip jenis lama)', ktp:'KTP (arsip jenis lama)', kk:'Kartu Keluarga (arsip jenis lama)', npwp:'NPWP (arsip jenis lama)',
    tabungan:'Buku Tabungan (arsip jenis lama)', ijazah:'Ijazah (arsip jenis lama)', transkrip:'Transkrip Nilai (arsip jenis lama)',
    cv:'CV (arsip jenis lama)', skck:'SKCK (arsip jenis lama)', sksehat:'Surat Keterangan Sehat (arsip jenis lama)',
    sp:'Surat Pernyataan (arsip jenis lama)', foto:'Pas Foto 3x4 (arsip jenis lama)', str:'STR (arsip jenis lama)',
    sertifikat:'Sertifikat (arsip jenis lama)', skpengalaman:'Surat Pengalaman Kerja (arsip jenis lama)',
    'pkd-sedia':'Surat Kesediaan PKD (arsip jenis lama)', 'pkd-kontrak':'Surat Bebas Ikatan Kontrak (arsip jenis lama)' };
  var t = docTypeOf(k);
  return t ? t.label : (ARSIP_LABEL[k] || k);
}
var KEPRI_CRITERIA = ['Penampilan & Sopan Santun','Kemampuan Komunikasi','Stabilitas Emosi','Motivasi Kerja'];
var LOYAL_CRITERIA = ['Kesetiaan pada Institusi','Integritas & Kehonestan','Kedisiplinan','Komitmen Pengembangan Diri'];

/* ---------- DB (in-memory ONLY; sumber kebenaran = server pusat) ----------
   TIDAK ADA localStorage untuk data. Semua data (users, lamaran, lowongan,
   dll) hidup di memori selama sesi, dan setiap perubahan di-push ke server pusat
   via /api/sql. Pada reload halaman, data ditarik ulang dari server pusat.
   Yang disimpan di localStorage hanyalah: token sesi (auth credential)
   dan session userId (auth state) — BUKAN data aplikasi. */
var DB = null;
var SESSION_KEY = 'sirek_session_v1';
var THEME_KEY = 'sirek_theme_v1';

function saveDB(){
  /* Push diff ke server pusat via /api/sql. TIDAK menulis localStorage untuk data. */
  if(window.SirekSync) window.SirekSync.queuePush();
  /* Session (auth state, bukan data) tetap persist agar reload tidak logout. */
  try{ if(DB.session) localStorage.setItem(SESSION_KEY, JSON.stringify(DB.session)); else localStorage.removeItem(SESSION_KEY); }catch(e){}
}
function loadSession(){
  try{ return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }catch(e){ return null; }
}
function loadThemePref(){
  try{ return localStorage.getItem(THEME_KEY); }catch(e){ return null; }
}
function saveThemePref(t){
  try{ if(t) localStorage.setItem(THEME_KEY, t); else localStorage.removeItem(THEME_KEY); }catch(e){}
}

function seedDB(){
  var d = { v:1, createdAt: now(),
    settings:{ appName:'SIREK', instansi:'Dinas Kesehatan Kabupaten Kutai Kartanegara', periode:'2026',
      weights:{kompetensi:40, wawancara:30, kesehatan:30},
      wWawancara:{kepribadian:60, loyalitas:40},
      wKesehatan:{mmpi:40, lab:60},
      /* v1.9.8 PENGATURAN CBT — diatur Superadmin di menu Bank Soal & CBT */
      cbt:{ jmlUmum:20, jmlKhusus:100, durMin:60, kesulitan:'semua', acakSoal:true, acakOpsi:false },
      passingGrade:70, sanggahDays:3, resultsPublished:false, publishedAt:null },
    users:[], lowongan:[], periode:[], formasi_master:[], questions:[], lamaran:[], notifs:[], audit:[],
    profiles:{}, files:{}, templates:{}, session:null, theme:null, counters:{lam:0}
  };
  function U(id,name,email,role,extra){
    var u = {id:id,name:name,email:email,role:role,active:true,createdAt:now()}; Object.assign(u,extra||{});
    /* AUDIT v1.3.9: sandi sandbox LOKAL (mode file://) — jangan pakai di
       produksi; string sandi produksi tidak boleh tercetak di JS publik. */
    u.pass = hashPass('DevLokal#2026'); d.users.push(u); return u;
  }
  U('u-sa','Dr. Hana Wijaya, M.M.','superadmin@sirek.go.id','superadmin');
  U('u-op','Rina Marlina','operator@sirek.go.id','operator');
  U('u-pg','drg. Yusuf Hakim, S.Kep.','penguji@sirek.go.id','penguji');
  U('u-wa','Indah Permata, M.Psi.','wawancara@sirek.go.id','wawancara');
  U('u-kd','dr. Bastian Nugraha','kapdus@sirek.go.id','kapdus');
  U('u-p1','Budi Santoso','pelamar@sirek.go.id','pelamar');
  U('u-p2','Siti Rahmadani','siti.rahma@contoh.id','pelamar');
  U('u-p3','Andi Prasetyo','andi.p@contoh.id','pelamar');
  U('u-p4','Dewi Lestari','dewi.l@contoh.id','pelamar');

  d.profiles['u-p1'] = { nik:'6402010101900001', tempatLahir:'Bandung', tglLahir:'1990-01-01', gender:'L', agama:'Islam', statusNikah:'Menikah', tinggi:172, berat:68,
    alamat:'Jl. Kutai Mulia No. 12, Kec. Tenggarong, Kab. Kutai Kartanegara', domisili:'Jl. Kutai Mulia No. 12, Kec. Tenggarong, Kab. Kutai Kartanegara', phone:'0812-3456-7890',
    pendidikan:[{jenjang:'D3',institusi:'Poltekkes Kemenkes Bandung',jurusan:'Keperawatan',tahun:2013}],
    pengalaman:[{pos:'Perawat Ruang IGD',inst:'RSUD Kab. Sukamaju',tahun:'2015 — 2025'}], org:[] };
  d.profiles['u-p2'] = { nik:'6402020202920002', tempatLahir:'Bogor', tglLahir:'1992-02-02', gender:'P', agama:'Islam', statusNikah:'Belum Menikah', tinggi:160, berat:52,
    alamat:'Jl. Pahlawan No. 8, Kec. Tenggarong Seberang, Kab. Kutai Kartanegara', domisili:'Jl. Pahlawan No. 8, Kec. Tenggarong Seberang, Kab. Kutai Kartanegara', phone:'0813-2222-1010',
    pendidikan:[{jenjang:'D3',institusi:'Poltekkes Kemenkes Jakarta II',jurusan:'Keperawatan',tahun:2015}],
    pengalaman:[{pos:'Perawat Rawat Inap',inst:'RSIA Harapan Bunda',tahun:'2017 — 2025'}], org:[] };
  d.profiles['u-p3'] = { nik:'6402030303930003', tempatLahir:'Cirebon', tglLahir:'1993-03-03', gender:'L', agama:'Kristen', statusNikah:'Belum Menikah', tinggi:168, berat:64,
    alamat:'Jl. Diponegoro No. 21, Kec. Loa Janan, Kab. Kutai Kartanegara', domisili:'Jl. Diponegoro No. 21, Kec. Loa Janan, Kab. Kutai Kartanegara', phone:'0857-1111-2020',
    pendidikan:[{jenjang:'S1',institusi:'Universitas Padjadjaran',jurusan:'Analisi Pangan Pertanian',tahun:2017}],
    pengalaman:[{pos:'Analis Laboratorium',inst:'UPTD Laboratorium Kesehatan Daerah',tahun:'2019 — 2025'}], org:[] };
  d.profiles['u-p4'] = { nik:'6402040404960004', tempatLahir:'Semarang', tglLahir:'1996-04-04', gender:'P', agama:'Katolik', statusNikah:'Belum Menikah', tinggi:158, berat:50,
    alamat:'Jl. R. Moti No. 3, Kec. Tenggarong, Kab. Kutai Kartanegara', domisili:'Jl. R. Moti No. 3, Kec. Tenggarong, Kab. Kutai Kartanegara', phone:'0896-3333-3030',
    pendidikan:[{jenjang:'S1',institusi:'Universitas Diponegoro',jurusan:'Gizi Masyarakat',tahun:2020}],
    pengalaman:[], org:[{nama:'HIMA Gizi Undip',pos:'Sekretaris',tahun:'2018 — 2019'}] };

  /* v1.9.7: formasi mengikuti master KODE PROFESI — profKode = param terakhir.
     Satu kode profesi dipakai BERSAMA antar unit (lo1 & lo4 sama-sama PRW-P);
     lo2 Analis Kesehatan di luar daftar kanonik → tanpa kode (jalur legacy). */
  function LO(id,kode,jabatan,jalur,unit,kuota,kualifikasi,deskripsi,syarat,nakes,deadline,status,certs,profKode){
    d.lowongan.push({id:id,kode:kode,jabatan:jabatan,jalur:jalur,unit:unit,kuota:kuota,kualifikasi:kualifikasi,deskripsi:deskripsi,syarat:syarat,nakes:nakes,deadline:deadline,buka:now()-86400e3,periodeId:'p-2026',status:status||'aktif',certs:certs||[],profKode:profKode||null,createdAt:now()-86400e3*20});
  }
  d.periode.push({id:'p-2026', nama:'2026', mulai:'2026-01-01', selesai:'2026-12-31', aktif:true, createdAt:now()-86400e3*20});
  LO('lo1','DINKES-KUKAR/BLUD/01/2026','Perawat Profesi','BLUD','RSUD Kabupaten Kutai Kartanegara',12,
    'D3/S1 Keperawatan, lulusan Poltekkes/Universitas terakreditasi, STR aktif',
    'Melaksanakan asuhan keperawatan di unit rawat inap, IGD, dan ICU RSUD Kabupaten Kutai Kartanegara di bawah BLUD (Badan Layanan Umum Daerah). Penempatan dapat bergilir sesuai kebutuhan pelayanan.',
    'Usia maksimal 30 tahun per 31 Des 2026\nBersedia dijadwalkan shift (pagi/siang/malam)\nMemiliki STR aktif dan sertifikat BHD / PPI diutamakan\nSehat jasmani dan rohani (dibuktikan dengan test kesehatan)', true,
    now()+86400e3*30, null, ['btcls'], 'PRW-P');
  LO('lo2','DINKES-KUKAR/FU/02/2026','Analis Kesehatan','BKKD','UPTD Laboratorium Kesehatan Daerah Kabupaten Kutai Kartanegara',4,
    'S1 Analis Kesehatan / Analisi Pangan / Kimia, IPK ≥ 3,00',
    'Melaksanakan pemeriksaan laboratorium lingkungan, sanitasi, dan uji sampel makanan untuk mendukung surveilans kesehatan lingkungan Dinas Kesehatan.',
    'IPK minimal 3,00\nBerpengalaman di laboratorium kesehatan/lingkungan diutamakan\nMenguasai instrumen AAS dan mikrobiologi dasar\nBersedia ditempatkan di UPTD Laboratorium Daerah', false,
    now()+86400e3*25);
  LO('lo3','DINKES-KUKAR/PK/03/2026','Tenaga Gizi','Penugasan Khusus Daerah','Puskesmas Kawasan Penurunan Stunting Kabupaten Kutai Kartanegara',2,
    'S1 Gizi / Gizi Klinik / Gizi Masyarakat',
    'Penugasan khusus intervensi gizi pada 1000 HPK di kawasan prioritas penurunan stunting. Melaksanakan konseling gizi, pemantauan PMT, dan pendampingan kader posyandu.',
    'Bersedia ditugaskan minimal 2 tahun di kawasan prioritas stunting\nMemiliki sertifikat konselor gizi (diutamakan)\nMemiliki kendaraan pribadi (diutamakan)', false,
    now()+86400e3*20, null, null, 'GIZ');
  /* v1.9.7 DEMO MULTI-UNIT: formasi yang SAMA (Perawat Profesi, kode PRW-P)
     dibuka di unit BERBEDA dari lo1 — bank soal khusus PRW-P dipakai bersama. */
  LO('lo4','DINKES-KUKAR/BLUD/04/2026','Perawat Profesi','BLUD','Puskesmas Tenggarong Seberang',6,
    'D3/S1 Keperawatan, lulusan Poltekkes/Universitas terakreditasi, STR aktif',
    'Melaksanakan asuhan keperawatan di UKM Puskesmas Tenggarong Seberang di bawah BLUD, termasuk pelayanan RAWAT INAP, gawat darurat sederhana, dan program kesehatan sekolah.',
    'Usia maksimal 30 tahun per 31 Des 2026\nBersedia ditugaskan di Puskesmas\nMemiliki STR aktif; sertifikat BHD diutamakan\nSehat jasmani dan rohani (dibuktikan dengan test kesehatan)', true,
    now()+86400e3*40, null, ['btcls'], 'PRW-P');

  /* v1.9.7: soal khusus ber-tag KODE PROFESI (param terakhir) — bank PRW-P
     dipakai bersama lo1 (RSUD) & lo4 (Puskesmas); soal tanpa kode = umum. */
  function Q(id,lowonganId,text,options,answer,profKode,tingkat){
    d.questions.push({id:id,lowonganId:lowonganId,text:text,options:options,answer:answer,profKode:profKode||null,tingkat:([1,2,3].indexOf(Number(tingkat))!==-1?Number(tingkat):2),createdAt:now()});
  }
  Q('q1',null,'Protokol pertama saat menemukan pasien henti jantung di unit pelayanan adalah…',
    ['Memanggil code blue dan memulai RPP segera','Mengantar pasien ke ruang radiologi','Menunggu atasan datang sebelum bertindak','Mencatat di lembar resume medis terlebih dahulu'],0);
  Q('q2',null,'Prinsip dasar Pencegahan dan Pengendalian Infeksi (PPI) di fasilitas pelayanan kesehatan adalah…',
    ['Menggunakan APD hanya untuk pasien positif HIV','Hand hygiene lima momen cuci tangan WHO','Mengsterilisasi semua linens dengan air panas 60°C','Meng isolir seluruh pasien rawat inap'],1,null,1);
  Q('q3',null,'Tanda vital normal orang dewasa untuk denyut nadi per menit adalah…',
    ['40 — 60 kali','60 — 100 kali','100 — 140 kali','140 — 180 kali'],1);
  Q('q4',null,'Komponen utama dalam Surveilans Kesehatan Lingkungan meliputi…',
    ['Pencatatan, pengolahan, analisis, dan diseminasi data','Pemberian obat massal kepada masyarakat','Vaksinasi rutin anak dan ibu hamil','Pemantauan berat badan balita'],0);
  Q('q5',null,'Intervensi prioritas untuk pencegahan stunting pada periode 1000 Hari Pertama Kehidupan (HPK) adalah…',
    ['Pemberian tablet tambah darah untuk remaja laki-laki','ASI eksklusif, MP-ASI tepat, dan gizi ibu hamil','Program bedah plastik craniofacial','Imunisasi rabies massal'],1);
  Q('q6',null,'Dokumen yang wajib ditandatangani pasien sebelum tindakan berisiko tinggi berdasarkan prinsip informed consent adalah…',
    ['Resume medis','Formulir persetujuan tindakan (consent form)','Kartu status gizi','Surat jalan farmasi'],1);
  /* Contoh soal khusus per kode profesi (bank PRW-P dipakai lintas unit) */
  Q('q7',null,'Tujuan utama asuhan keperawatan periode operatif (pre, intra, post) adalah…',
    ['Mempercepat pemulangan pasien tanpa edukasi','Menjaga keamanan dan meminimalkan komplikasi pada pasien bedah','Mengganti seluruh peran dokter bedah','Membatasi kunjungan keluarga'],1,'PRW-P',2);
  Q('q8',null,'Skala nyeri yang paling tepat digunakan pada pasien dewasa yang dapat berkomunikasi adalah…',
    ['Skala FLACC','Skala NRS (Numeric Rating Scale)','Skala PIPP','Skala COMFORT'],1,'PRW-P',1);
  Q('q9',null,'Langkah pertama dalam pengkajian kebutuhan dasar manusia (adl) pada pasien baru dirawat adalah…',
    ['Melakukan anamnesis dan pengkajian sistemik','Langsung memberikan obat sesuai resep','Menjadwalkan cek laboratorium','Mengisi lembar serah terima jaga'],0,'PRW-P',1);
  Q('q10',null,'Komplikasi utama yang dipantau pada pasien dengan infus perifer jangka panjang adalah…',
    ['Infiltrasi dan flebitis','Retinopati','Disfagia','Epistaksis'],0,'PRW-P',2);
  Q('q11',null,'Prioritas tindakan keperawatan pada pasien syok hipovolemik adalah…',
    ['Resusitasi cairan sesuai protokol dan monitoring hemodinamik','Fisioterapi dada rutin','Edukasi diet rendah garam','Pemberian vitamin harian'],0,'PRW-P',3);
  Q('q12',null,'Prinsip pengelolaan limbah infeksius di fasilitas pelayanan kesehatan adalah…',
    ['Dicampur limbah domestik agar cepat membusuk','Dipilah, disimpan pada wadah khusus berkode kuning, dan diolah sesuai regulasi','Dibuang langsung ke saluran air','Dibakar di halaman fasilitas'],1,'PRW-P',1);
  /* Contoh soal khusus GIZ */
  Q('q13',null,'Indikator antropometri yang paling sensitif menunjukkan kekurangan gizi kronis pada balita adalah…',
    ['BB/U (underweight)','TB/U (stunting)','BB/TB (wasting)','IMT/U'],1,'GIZ',2);
  Q('q14',null,'Intervensi spesifik gizi pada 1000 HPK yang paling berdampak menurunkan stunting adalah…',
    ['Pemberian susu kedelai dewasa','ASI eksklusif, MP-ASI tepat gizi, dan edukasi gizi ibu','Suplemen zinc untuk orang tua','Penyuluhan jasan sehat'],1,'GIZ',3);

  /* Contoh lamaran pada berbagai tahap */
  d.counters.lam = 4;
  var dayMs = 86400e3;
  d.lamaran.push({ id:'L-0001', pelamarId:'u-p1', lowonganId:'lo1', createdAt: now()-dayMs*6, stage:'kompetensi',
    berkas:{status:'diterima', decidedBy:'u-op', decidedAt: now()-dayMs*4, note:'Berkas lengkap & valid.',
      docs:{surat_lamaran:{status:'valid'},identitas_ktp_npwp_kk:{status:'valid'},pendidikan_ijazah_transkrip_str:{status:'valid'},cv_sertifikat_pengalaman:{status:'perlu_perbaikan',note:'Halaman sertifikat tidak terbaca — mohon unggah ulang berkas gabungan.'},pasfoto:{status:'valid'}}},
    sanggah:{status:'none'},
    kompetensi:{status:'dijadwalkan', jadwal:{start: now()-600e3, durMin:60}},
    wawancara:{status:'belum'}, kesehatan:{status:'belum'}, hasil:{status:null} });
  d.lamaran.push({ id:'L-0002', pelamarId:'u-p2', lowonganId:'lo1', createdAt: now()-dayMs*9, stage:'kesehatan',
    berkas:{status:'diterima', decidedBy:'u-op', decidedAt: now()-dayMs*8, note:'Berkas lengkap.',
      docs:{surat_lamaran:{status:'valid'},identitas_ktp_npwp_kk:{status:'valid'},pendidikan_ijazah_transkrip_str:{status:'valid'},cv_sertifikat_pengalaman:{status:'valid'},pasfoto:{status:'valid'}}},
    sanggah:{status:'none'},
    kompetensi:{status:'selesai', score:82, mode:'cbt', completedAt: now()-dayMs*2},
    wawancara:{status:'selesai', jadwal:{start: now()-dayMs*1, durMin:30, lokasi:'Ruang Rapat Dinas', pewawancara:'Indah Permata, M.Psi. & drg. Yusuf Hakim'},
      scores:{kepribadian:{'Penampilan & Sopan Santun':9,'Kemampuan Komunikasi':8,'Stabilitas Emosi':8,'Motivasi Kerja':9}, loyalitas:{'Kesetiaan pada Institusi':9,'Integritas & Kehonestan':9,'Kedisiplinan':8,'Komitmen Pengembangan Diri':8}, note:'Komunikasi baik, motivasi tinggi.', final:85, by:'u-wa', at: now()-dayMs*0.8}},
    kesehatan:{status:'dijadwalkan', jadwal:{start: now()+dayMs*1, lokasi:'UPTD Laboratorium Kesehatan Daerah Kab. Kutai Kartanegara — Jl. Cendana No. 5, Tenggarong', instruksi:'Puasa 10 jam sebelum pengambilan sampel darah. Bawa kartu identitas.'}},
    hasil:{status:null} });
  d.lamaran.push({ id:'L-0003', pelamarId:'u-p3', lowonganId:'lo2', createdAt: now()-dayMs*7, stage:'berkas',
    berkas:{status:'ditolak', decidedBy:'u-op', decidedAt: now()-dayMs*1, note:'Transkrip nilai tidak ditemukan dan STR tidak relevan dengan formasi Analis Kesehatan.',
      docs:{surat_lamaran:{status:'valid'},identitas_ktp_npwp_kk:{status:'valid'},pendidikan_ijazah_transkrip_str:{status:'perlu_perbaikan',note:'Halaman transkrip tidak terbaca pada berkas gabungan — unggah ulang.'},cv_sertifikat_pengalaman:{status:'valid'},pasfoto:{status:'valid'}}},
    sanggah:{status:'terbuka', deadline: now()+dayMs*3-3600e3*5,
      alasanPenolakan:'Transkrip nilai tidak ditemukan dan STR tidak relevan dengan formasi Analis Kesehatan.'},
    kompetensi:{status:'belum'}, wawancara:{status:'belum'}, kesehatan:{status:'belum'}, hasil:{status:null} });
  d.lamaran.push({ id:'L-0004', pelamarId:'u-p4', lowonganId:'lo3', createdAt: now()-dayMs*2, stage:'berkas',
    berkas:{status:'menunggu', decidedBy:null, decidedAt:null, note:null,
      docs:{surat_lamaran:{status:'menunggu'},identitas_ktp_npwp_kk:{status:'menunggu'},pendidikan_ijazah_transkrip_str:{status:'menunggu'},cv_sertifikat_pengalaman:{status:'menunggu'},pasfoto:{status:'menunggu'}}},
    sanggah:{status:'none'},
    kompetensi:{status:'belum'}, wawancara:{status:'belum'}, kesehatan:{status:'belum'}, hasil:{status:null} });

  ['u-p1','u-p2','u-p3','u-p4'].forEach(function(pid){ d.files[pid] = {}; });
  d.audit.push({id:uid('a'), ts:now()-dayMs*20, userId:'system', userName:'Sistem', role:'system', action:'INIT_DB', target:'database', detail:'Inisialisasi basis data SIREK + data awal contoh'});
  d.audit.push({id:uid('a'), ts:now()-dayMs*4, userId:'u-op', userName:'Rina Marlina', role:'operator', action:'KEPUTUSAN_BERKAS', target:'L-0001', detail:'DITERIMA — berkas lengkap & valid'});
  d.audit.push({id:uid('a'), ts:now()-dayMs*1, userId:'u-op', userName:'Rina Marlina', role:'operator', action:'KEPUTUSAN_BERKAS', target:'L-0003', detail:'DITOLAK — Transkrip tidak ditemukan; STR tidak relevan'});
  d.notifs.push({id:uid('n'), userId:'u-p3', title:'Berkas Anda ditolak', body:'Lamaran L-0003 (Analis Kesehatan) ditolak: Transkrip nilai tidak ditemukan. Anda berhak mengajukan sanggah dalam 3 hari.', ts:now()-dayMs*1, read:false, type:'dan', link:'#/pelamar/lamaran'});
  d.notifs.push({id:uid('n'), userId:'u-p1', title:'Jadwal Test Kompetensi', body:'CBT Test Kompetensi Anda dijadwalkan hari ini. Siapkan diri dan masuk tepat waktu.', ts:now()-3600e3*10, read:false, type:'info', link:'#/pelamar/cbt'});
  d.notifs.push({id:uid('n'), userId:'u-op', title:'Lamaran baru masuk', body:'Dewi Lestari mengajukan lamaran Ahli Gizi (Penugasan Khusus Daerah) — menunggu verifikasi.', ts:now()-dayMs*2, read:false, type:'info', link:'#/operator/verifikasi'});
  return d;
}

function getDB(){
  if(DB) return DB;
  /* Mulai dengan DB KOSONG — data ditarik dari server pusat via SirekSync.init().
     Tidak baca localStorage, tidak buat seed demo lokal. */
  DB = { v:1, createdAt: now(),
    settings:{ appName:'SIREK', instansi:'Dinas Kesehatan Kabupaten Kutai Kartanegara', periode:'2026',
      weights:{kompetensi:40, wawancara:30, kesehatan:30},
      wWawancara:{kepribadian:60, loyalitas:40},
      wKesehatan:{mmpi:40, lab:60},
      /* v1.9.8 PENGATURAN CBT — diatur Superadmin di menu Bank Soal & CBT */
      cbt:{ jmlUmum:20, jmlKhusus:100, durMin:60, kesulitan:'semua', acakSoal:true, acakOpsi:false },
      passingGrade:70, sanggahDays:3, resultsPublished:false, publishedAt:null },
    users:[], lowongan:[], periode:[], formasi_master:[], questions:[], lamaran:[], notifs:[], audit:[],
    profiles:{}, files:{}, templates:{}, session:loadSession(), theme:null, counters:{lam:0}
  };
  return DB;
}
function refreshSanggah(){
  var changed = false;
  DB.lamaran.forEach(function(l){
    if(l.sanggah && l.sanggah.status === 'terbuka' && now() > l.sanggah.deadline){
      l.sanggah.status = 'kadaluarsa'; changed = true;
      audit('SYSTEM','SANGGAH_KADALUARSA', l.id, 'Batas 3 hari terlampaui — sanggah ditutup otomatis');
      notify(l.pelamarId,'Batas sanggah berlalu','Batas pengajuan sanggah untuk lamaran ' + l.id + ' telah berlalu. Keputusan berkas bersifat final.','warn','#/pelamar/lamaran');
    }
  });
  if(changed) saveDB();
}

/* ---------- Session & auth ---------- */
function me(){
  if(!DB.session) return null;
  var u = DB.users.find(function(x){return x.id === DB.session.userId;});
  if(u) return u;
  /* User belum ada di DB.users (pull server belum selesai) → gunakan info dari
     token agar UI tetap bisa render (role-based routing) tanpa redirect ke login.
     PENTING: hanya bila token benar-benar MILIK sesi ini (payload.uid ===
     session.userId). Tanpa cek ini, token tamu — yang diambil otomatis oleh
     db-sync saat token staf kedaluwarsa — membuat me() mengembalikan stub
     ber-role 'guest' untuk sesi staf. Semua route menolak role 'guest' →
     redirect ke '#/app' (hash sama, tidak ada hashchange) → render berhenti
     tanpa menggambar apa pun → HALAMAN BLANK dengan toast "tidak memiliki
     akses" berulang, dan tidak ada jalan kembali ke halaman login (dead-end). */
  if(window.SirekSync && window.SirekSync.tokenPayload){
    var tok = window.SirekSync.tokenPayload();
    if(tok && tok.t){
      try{
        var parts = tok.t.split('.');
        var payload = JSON.parse(atob(parts[0].replace(/-/g,'+').replace(/_/g,'/')));
        var stubRole = payload.role || 'pelamar';
        /* Hanya role STAF yang dikenal ROLES boleh jadi stub. Token tamu
           (role 'guest') bukan pengguna yang login: kembalikan null agar UI
           tampil sebagai pengunjung (landing/login). Tanpa gerbang ini,
           shellHTML membaca ROLES['guest'].label → TypeError → blank putih
           di browser yang belum pernah login. */
        if(ROLES[stubRole] && payload.uid && payload.exp && Date.now() < payload.exp && payload.uid === DB.session.userId){
          return { id: payload.uid, role: stubRole, roles: Array.isArray(payload.roles) && payload.roles.length ? payload.roles : [stubRole], name: '', email: '', active: true, pass: '', foto: null, createdAt: Date.now() };
        }
      }catch(e){}
    }
  }
  return null;
}
function login(email, pass){
  var u = DB.users.find(function(x){ return x.email.toLowerCase() === email.trim().toLowerCase(); });
  if(!u || u.pass !== hashPass(pass)) return {err:'Email atau kata sandi salah.'};
  if(!u.active) return {err:'Akun Anda dinonaktifkan. Hubungi Superadmin.'};
  DB.session = {userId:u.id, at:now(), activeRole:(Array.isArray(u.roles) && u.roles.length ? u.roles[0] : u.role)};
  audit(u.id,'LOGIN', u.email, 'Login berhasil sebagai ' + roleLabel(u.role));
  saveDB();
  return {ok:true, user:u};
}
function logout(){
  var u = me();
  if(u) audit(u.id,'LOGOUT', u.email, 'Logout');
  /* v1.6.0: revocation server-side — naikkan sess_ver sehingga SELURUH token
     pengguna (semua perangkat) mati; bukan hanya menghapus localStorage.
     Fire-and-forget: logout lokal tetap berjalan walau jaringan lambat. */
  if(window.SirekSync && window.SirekSync.serverLogout) { try { window.SirekSync.serverLogout(); } catch(e2){} }
  DB.session = null; saveDB();
  try { localStorage.removeItem('sirek_api_token'); } catch(e3){}
  if(window.SirekSync && window.SirekSync._resetTok) { try { window.SirekSync._resetTok(); } catch(e4){} }
  location.hash = '#/login';
}
function canDo(roles){ var r = activeRole(); return !!r && roles.indexOf(r) !== -1; }

/* ---------- Audit & notify ---------- */
function audit(userId, action, target, detail){
  var u = DB.users.find(function(x){return x.id === userId;});
  /* v1.4.0: role yang tercatat = role AKTIF saat aksi dilakukan (bukan selalu
     role utama) — jejak audit multi-role tetap bermakna. */
  var rAct = (u && me() && u.id === me().id) ? activeRole() : (u ? u.role : null);
  DB.audit.push({id:uid('a'), ts:now(), userId:userId, userName:u?u.name:userId, role:rAct || 'system', action:action, target:target, detail:detail||''});
  if(DB.audit.length > 800) DB.audit = DB.audit.slice(-700);
}
function notify(userId, title, body, type, link){
  DB.notifs.push({id:uid('n'), userId:userId, title:title, body:body, ts:now(), read:false, type:type||'info', link:link||null});
}
function unreadCount(){ var u = me(); if(!u) return 0; return DB.notifs.filter(function(n){return n.userId === u.id && !n.read;}).length; }

/* ---------- Toast & modal ---------- */
function toast(msg, type, title){
  var t = document.createElement('div');
  t.className = 'toast ' + (type||'info');
  var ic = {ok:'checkc', err:'xc', warn:'alert', info:'info'}[type||'info'];
  t.innerHTML = I(ic) + '<div><b>' + esc(title || ({ok:'Berhasil',err:'Gagal',warn:'Perhatian',info:'Informasi'}[type||'info'])) + '</b><div class="t-msg">' + esc(msg) + '</div></div>';
  document.getElementById('toasts').appendChild(t);
  setTimeout(function(){ t.classList.add('out'); setTimeout(function(){ t.remove(); }, 240); }, 4200);
}
var _modalCb = null;
function openModal(opt){
  var root = document.getElementById('modal-root');
  _modalCb = opt.onOk || null;
  /* v1.7.6: opt.doc — pratinjau dokumen besar (≥ 3/4 layar, lihat .modal.doc
     di styles.css); opt.wide tetap untuk modal lain. */
  root.innerHTML = '<div class="modal-overlay" data-action="modal-backdrop"><div class="modal ' + (opt.doc?'doc':(opt.wide?'wide':'')) + '" data-stop="1">' +
    '<div class="modal-h"><h3>' + opt.title + '</h3><button class="icon-btn" data-action="modal-close" aria-label="Tutup">' + I('x') + '</button></div>' +
    '<div class="modal-b">' + opt.body + '</div>' +
    (opt.footer !== undefined ? opt.footer :
      '<div class="modal-f"><button class="btn btn-ghost" data-action="modal-close">Batal</button>' +
      (opt.okText ? '<button class="btn ' + (opt.okClass||'btn-pri') + '" data-action="modal-ok">' + opt.okText + '</button>' : '') + '</div>') +
    '</div></div>';
  if(opt.onOpen) opt.onOpen();
}
function closeModal(){
  document.getElementById('modal-root').innerHTML = '';
  _modalCb = null;
}
function confirmDialog(title, msg, okText, onOk, danger){
  openModal({title:title, body:'<p class="muted" style="font-size:.88rem">' + msg + '</p>', okText:okText||'Ya, Lanjutkan', okClass:danger?'btn-dan':'btn-pri', onOk:onOk});
}

/* ---------- Form helpers ---------- */
function fieldErr(id, msg){
  var el = document.getElementById(id);
  if(el){ el.classList.toggle('invalid', !!msg); }
  var er = document.getElementById(id + '-err');
  if(er){ er.textContent = msg || ''; er.classList.toggle('show', !!msg); }
}
function clearErrs(form){
  form.querySelectorAll('.invalid').forEach(function(e){ e.classList.remove('invalid'); });
  form.querySelectorAll('.f-err.show').forEach(function(e){ e.classList.remove('show'); });
}
function badge(status, extra){
  var map = {
    menunggu:['b-gray','Menunggu'], diterima:['b-ok','Diterima'], ditolak:['b-dan','Ditolak'],
    dijadwalkan:['b-info','Dijadwalkan'], selesai:['b-ok','Selesai'], belum:['b-gray','Belum'],
    terbuka:['b-warn','Terbuka'], diajukan:['b-info','Diajukan'], kadaluarsa:['b-gray','Kadaluarsa'],
    valid:['b-ok','Valid'], perlu_perbaikan:['b-warn','Perlu Perbaikan'], aktif:['b-em','Aktif'], ditutup:['b-gray','Ditutup'], draft:['b-gray','Draf'],
    LULUS:['b-ok','LULUS'], 'TIDAK LULUS':['b-dan','TIDAK LULUS']
  };
  var m = map[status] || ['b-gray', status];
  return '<span class="badge ' + m[0] + ' ' + (extra||'') + '">' + esc(m[1]) + '</span>';
}

/* ---------- Komponen shared ---------- */
function emptyState(icon, title, desc, actionHTML){
  return '<div class="empty"><div class="em-ico">' + I(icon) + '</div><h4>' + esc(title) + '</h4><p>' + esc(desc) + '</p>' + (actionHTML||'') + '</div>';
}
/* ---------- v1.9.2 KINERJA: pagination klien untuk tabel besar ----------
   Tabel dengan ratusan baris (verifikasi operator, kelola data pelamar) kini
   hanya merender halaman aktif (15 baris) — rendering tetap cepat saat data
   pelamar bertambah banyak. State halaman per-tabel disimpan di
   window._pgPages dan direset saat tab/pencarian/filter berganti. */
var PG_SIZE = 15;
function pageSlice(list, key){
  window._pgPages = window._pgPages || {};
  var n = Math.max(1, Math.ceil(list.length / PG_SIZE));
  var p = Math.min(Math.max(1, Number(window._pgPages[key]) || 1), n);
  window._pgPages[key] = p;
  return { slice: list.slice((p - 1) * PG_SIZE, p * PG_SIZE), page: p, pages: n, total: list.length };
}
function resetPage(key){
  if(window._pgPages && window._pgPages[key]) delete window._pgPages[key];
}
function pagerBar(pg, key, label){
  if(!pg || pg.pages <= 1) return '';
  return '<div class="between wrap" style="padding:10px 4px 2px"><span class="small muted">' + pg.total + ' ' + (label || 'data') + ' — halaman ' + pg.page + ' dari ' + pg.pages + '</span><div class="row" style="gap:6px">' +
    (pg.page > 1 ? '<button class="btn btn-out btn-sm" data-action="pg-nav" data-key="' + key + '" data-p="' + (pg.page - 1) + '">&lsaquo; Sebelumnya</button>' : '') +
    (pg.page < pg.pages ? '<button class="btn btn-out btn-sm" data-action="pg-nav" data-key="' + key + '" data-p="' + (pg.page + 1) + '">Berikutnya &rsaquo;</button>' : '') +
    '</div></div>';
}
function pageHead(title, desc, actions){
  return '<div class="page-head between"><div><h2>' + title + '</h2>' + (desc ? '<div class="ph-desc">' + desc + '</div>' : '') + '</div>' +
    '<div class="row wrap">' + (actions||'') + '</div></div>';
}
function stepperHTML(currentIdx, rejectedAtIdx){
  var cur = currentIdx;
  return '<div class="stepper">' + STAGES.map(function(s, i){
    var cls = i < cur ? 'done' : (i === cur ? 'active' : '');
    if(rejectedAtIdx !== undefined && rejectedAtIdx !== null && i >= rejectedAtIdx && i > 0) cls = 'rejected';
    var dot = cls === 'done' ? I('check') : I(s.icon);
    if(cls === 'active') dot = I(s.icon);
    return '<div class="step ' + cls + '"><div class="step-dot">' + dot + '</div><div class="s-title">' + s.label + '</div><div class="s-sub">' + s.desc + '</div></div>';
  }).join('') + '</div>';
}
function stageOf(l){ return STAGES.findIndex(function(s){ return s.key === l.stage; }); }
function avgCriteria(obj){
  var vals = Object.keys(obj).map(function(k){ return Number(obj[k]) || 0; });
  if(!vals.length) return 0;
  return vals.reduce(function(a,b){ return a+b; }, 0) / vals.length;
}
function calcWawancaraFinal(kepAvg, loyAvg){
  /* kepAvg, loyAvg pada skala 1-10; hasil skala 0-100 */
  var w = DB.settings.wWawancara;
  var tot = w.kepribadian + w.loyalitas;
  return Math.round((kepAvg * 10 * w.kepribadian + loyAvg * 10 * w.loyalitas) / tot * 10) / 10;
}
function calcFinal(l){
  var w = DB.settings.weights;
  var k = l.kompetensi && l.kompetensi.status === 'selesai' ? (l.kompetensi.score || 0) : null;
  var wv = l.wawancara && l.wawancara.scores ? l.wawancara.scores.final : null;
  var sh = l.kesehatan && l.kesehatan.status === 'selesai' ? l.kesehatan.final : null;
  if(k === null || wv === null || sh === null) return null;
  return Math.round((k * w.kompetensi + wv * w.wawancara + sh * w.kesehatan) / (w.kompetensi + w.wawancara + w.kesehatan) * 10) / 10;
}
function recomputeHasil(){
  DB.lamaran.forEach(function(l){ if(l.stage === 'hasil'){ l.hasil.final = calcFinal(l); } });
}
function userName(id){ var u = DB.users.find(function(x){return x.id===id;}); return u ? u.name : id; }
function lowonganOf(l){ return DB.lowongan.find(function(x){return x.id === l.lowonganId;}); }
/* v1.8.4: SATU entri per kode lowongan — kode adalah identitas utama
   pemetaan bank soal khusus & dropdown Bank Soal/CBT. Baris dengan kode
   sama (data lama) digabung menjadi satu pilihan; validasi server
   (validateLowonganWrite + unique index) mencegah duplikat baru. */
function lowonganUnikByKode(){
  var seen = {}; var out = [];
  (DB.lowongan || []).forEach(function(l){
    var key = String(l.kode || '').trim().toLowerCase();
    if(key && !seen[key]){ seen[key] = true; out.push(l); }
  });
  return out;
}
/* v1.8.4: ketersediaan bank soal per kode lowongan — komposisi CBT wajib
   20 umum + 100 khusus; ditampilkan di Bank Soal (informasi panitia) dan
   ditegakkan server saat pelamar masuk ujian. */
/* ---------- v1.9.7 KODE PROFESI (master jabatan ↔ kode) ----------
   Daftar kanonik formasi fungsional Dinas Kesehatan. SATU kode dipakai
   bersama oleh banyak formasi yang dibuka di unit berbeda (mis. Perawat
   Profesi di RSUD dan di Puskesmas sama-sama PRW-P) — kode profesi BUKAN
   identitas unik formasi (itu kode lowongan). Kode ini juga menjadi kunci
   bank soal khusus CBT per profesi (questions.profKode). Server menegakkan
   daftar yang sama (PROFESI_MASTER di api/_lib.js). */
var PROFESI = [
  { kode:'SPOG',  jabatan:'Dokter Spesialis Obstetri dan Ginekologi' },
  { kode:'SPB',   jabatan:'Dokter Spesialis Bedah' },
  { kode:'SPPK',  jabatan:'Dokter Spesialis Patologi Klinik' },
  { kode:'SPRAD', jabatan:'Dokter Spesialis Radiologi' },
  { kode:'SPAN',  jabatan:'Dokter Spesialis Anestesiologi dan Terapi Intensif' },
  { kode:'SPA',   jabatan:'Dokter Spesialis Anak' },
  { kode:'SPPD',  jabatan:'Dokter Spesialis Penyakit Dalam' },
  { kode:'SPN',   jabatan:'Dokter Spesialis Neurologi' },
  { kode:'DRU',   jabatan:'Dokter Umum' },
  { kode:'DRG',   jabatan:'Dokter Gigi' },
  { kode:'PRW-P', jabatan:'Perawat Profesi' },
  { kode:'PRW-V', jabatan:'Perawat Vokasional' },
  { kode:'BDN-P', jabatan:'Bidan Profesi' },
  { kode:'APT',   jabatan:'Apoteker' },
  { kode:'ELM',   jabatan:'Teknisi Elektromedis' },
  { kode:'PSI-K', jabatan:'Psikolog Klinis' },
  { kode:'FTR',   jabatan:'Fisioterapis' },
  { kode:'GIZ',   jabatan:'Tenaga Gizi' },
  { kode:'RMIK',  jabatan:'Perekam Medis dan Informasi Kesehatan' },
];
/* v1.11.0: daftar profesi efektif = master DATABASE (formasi_master —
   dikelola Superadmin dari Kelola Lowongan) yang menimpa/menambah daftar
   statis PROFESI. Formasi nonaktif tetap masuk daftar (dipakai bank soal
   dan lowongan lama), penanda .aktif dipakai UI untuk memilah pilihan baru.
   Master kosong (offline awal) → daftar statis sebagai fallback. */
function profesiDaftar(){
  var out = [];
  var seen = {};
  for(var i = 0; i < PROFESI.length; i++){ out.push({ kode:PROFESI[i].kode, jabatan:PROFESI[i].jabatan, aktif:true, statis:true }); seen[PROFESI[i].kode.toUpperCase()] = i; }
  var fm = DB.formasi_master || [];
  for(var j = 0; j < fm.length; j++){
    var f = fm[j];
    if(!f || !f.kode) continue;
    var k = String(f.kode).trim().toUpperCase();
    var nm = String(f.nama || '').trim() || k;
    if(seen[k] !== undefined){ out[seen[k]] = { kode:k, jabatan:nm, aktif:f.aktif !== false, statis:false }; }
    else { seen[k] = out.length; out.push({ kode:k, jabatan:nm, aktif:f.aktif !== false, statis:false }); }
  }
  return out;
}
/* kode profesi untuk sebuah jabatan (pencocokan persis, case-insensitive);
   jabatan di luar daftar (legacy) → null */
function profKodeOfJabatan(jab){
  if(!jab) return null;
  var s = String(jab).trim().toLowerCase();
  var daftar = profesiDaftar();
  for(var i = 0; i < daftar.length; i++){ if(daftar[i].jabatan.toLowerCase() === s) return daftar[i].kode; }
  return null;
}
/* badge kode profesi untuk daftar lowongan/bank soal */
function profKodeBadge(lo){
  if(!lo) return '';
  return lo.profKode
    ? '<span class="badge b-teal" title="Kode Profesi — dipakai bersama seluruh formasi profesi ini lintas unit">' + esc(lo.profKode) + '</span>'
    : '<span class="badge b-gray" title="Tanpa kode profesi (formasi legacy) — bank soal khusus mengikuti kode lowongan">Legacy</span>';
}
/* jumlah soal khusus yang tersedia untuk sebuah lowongan:
   bank kode profesi (profKode) bila ada, atau bank lowongan_id (legacy) */
function khususCountFor(lo){
  if(!lo) return 0;
  if(lo.profKode){
    return DB.questions.filter(function(q){ return (q.profKode || '').toUpperCase() === lo.profKode; }).length;
  }
  return DB.questions.filter(function(q){ return !q.profKode && q.lowonganId === lo.id; }).length;
}
/* v1.9.8: konfigurasi CBT efektif (settings.cbt + default aman) — dipakai
   di UI bank soal, panel ketersediaan, dan kartu ujian pelamar. Server
   membaca settings yang sama di /api/cbt (satu sumber kebenaran). */
function cbtCfg(){
  var c = (DB.settings && DB.settings.cbt) || {};
  var clampInt = function(v, lo, hi, fb){ var n = Math.round(Number(v)); return isFinite(n) && n >= lo && n <= hi ? n : fb; };
  return {
    jmlUmum: clampInt(c.jmlUmum, 1, 200, 20),
    jmlKhusus: clampInt(c.jmlKhusus, 1, 300, 100),
    durMin: clampInt(c.durMin, 5, 300, 60),
    kesulitan: (['semua','mudah','sedang','sulit'].indexOf(c.kesulitan) !== -1) ? c.kesulitan : 'semua',
    acakSoal: c.acakSoal !== false,
    acakOpsi: c.acakOpsi === true
  };
}
function tingkatLabel(t){ return t === 1 ? 'Mudah' : t === 3 ? 'Sulit' : 'Sedang'; }
function tingkatBadge(t){ var l = tingkatLabel(t); return '<span class="badge ' + (t === 1 ? 'b-ok' : t === 3 ? 'b-dan' : 'b-info') + '">' + l + '</span>'; }
function bankAvailability(){
  /* v1.9.7: umum = soal tanpa profKode & tanpa lowonganId; khusus
     dikelompokkan per KODE PROFESI (digabung lintas unit) untuk formasi
     berkode, atau per lowongan (legacy) untuk formasi tanpa kode.
     v1.9.8: ambang "cukup" mengikuti Pengaturan CBT (jmlUmum/jmlKhusus). */
  var cfg = cbtCfg();
  var nUmum = DB.questions.filter(function(q){ return !q.profKode && !q.lowonganId; }).length;
  var groups = {}; var order = [];
  (DB.lowongan || []).forEach(function(lo){
    var key = lo.profKode ? 'P:' + lo.profKode : 'L:' + lo.id;
    if(groups[key]) { groups[key].units += (lo.unit && groups[key].units.indexOf(lo.unit) === -1 ? ' · ' + lo.unit : ''); return; }
    groups[key] = { key:key, kode: lo.profKode || lo.kode, profKode: lo.profKode || null, jabatan: lo.jabatan, id: lo.id, khusus: 0, cukup: false, units: lo.unit || '' };
    order.push(key);
  });
  var mappedProf = {}, mappedLo = {};
  order.forEach(function(k){ if(k.charAt(0) === 'P') mappedProf[k.slice(2)] = true; else mappedLo[k.slice(2)] = true; });
  var orphan = {};
  DB.questions.forEach(function(q){
    if(q.profKode){
      var pk = String(q.profKode).toUpperCase();
      if(groups['P:' + pk]) groups['P:' + pk].khusus++;
      else orphan[pk] = (orphan[pk] || 0) + 1;
    } else if(q.lowonganId){
      if(groups['L:' + q.lowonganId]) groups['L:' + q.lowonganId].khusus++;
    }
  });
  var perKode = order.map(function(k){ var g = groups[k]; g.cukup = g.khusus >= cfg.jmlKhusus; return g; });
  /* v1.9.8: jumlah soal untuk SETIAP profesi master (termasuk 0) — filter
     bank soal memakai daftar ini; formasi/tanpa-formasi sama-sama tampil. */
  var perProfesi = profesiDaftar().map(function(p){
    var kode = p.kode;
    var n = DB.questions.filter(function(q){ return (q.profKode || '').toUpperCase() === kode; }).length;
    return { kode: kode, jabatan: p.jabatan, khusus: n };
  });
  return { umum: nUmum, umumCukup: nUmum >= cfg.jmlUmum, perKode: perKode, orphan: orphan, perProfesi: perProfesi, cfg: cfg };
}

function myLamaran(){ var u = me(); return DB.lamaran.filter(function(l){return l.pelamarId === u.id;}); }

/* ---------- Router ---------- */
var ROUTES = {};  /* route -> {fn, roles, public, guest, title, bare} */
var viewTimers = [];
function clearTimers(){ viewTimers.forEach(function(x){ if(x.i){ clearInterval(x.t); } else { clearTimeout(x.t); } }); viewTimers = []; }
function registerRoute(path, opt){ ROUTES[path] = opt; }
function nav(hash){ if(location.hash === hash){ render(); } else { location.hash = hash; } }

function render(){
  clearTimers();
  refreshSanggah();
  /* v1.12.0: muat status 2FA saat Profil terbuka */
  try { if((location.hash || '') === '#/profil' && typeof refresh2faStatus === 'function') setTimeout(refresh2faStatus, 60); } catch(e){}
  var hash = location.hash || '#/';
  if(hash === '#' || hash === '#/') hash = '#/';
  /* v1.8.2: dukungan route BERPARAMETER — kunci route diakhiri '/' dianggap
     prefix; sisa hash dikirim ke fn sebagai argumen (dipakai
     #/operator/review/<idLamaran>). Pemilih prefix TERPANJANG dan '#/'
     (halaman publik root) TIDAK dianggap prefix agar tidak menelan semua
     hash. Route eksak tetap diprioritaskan. */
  var route = ROUTES[hash];
  var routeArg = null;
  if(!route){
    var bestPk = null, bestLen = 0;
    for(var rk in ROUTES){
      if(rk.length > 1 && rk !== '#/' && rk.charAt(rk.length - 1) === '/' && hash.indexOf(rk) === 0 && rk.length > bestLen){
        bestPk = rk; bestLen = rk.length;
      }
    }
    if(bestPk){ route = ROUTES[bestPk]; routeArg = hash.slice(bestPk.length); }
  }
  var root = document.getElementById('root');
  if(!route){ root.innerHTML = notFoundHTML(); return; }
  var u = me();
  if(route.bare){
    root.innerHTML = route.fn(u, routeArg);
    if(route.after) route.after(u);
    window.scrollTo(0,0);
    return;
  }
  var redirect = null;
  if(!route.public && !u) redirect = '#/login';
  if(route.guest && u) redirect = '#/app';
  /* v1.4.0: pemeriksaan role memakai role AKTIF (bukan hanya role utama).
     Superadmin otomatis lolos semua route karena userRoles() memuat seluruh
     role dan role aktif default-nya 'superadmin' (full akses). */
  var rAct = activeRole();
  if(u && route.roles && route.roles.indexOf(rAct) === -1) redirect = '#/app';
  if(redirect){
    if(redirect === '#/app' && u) toast('Anda tidak memiliki akses ke halaman tersebut.', 'warn');
    if(redirect === '#/login' && DB.session && !u && !render._sessionToast){
      render._sessionToast = true;
      toast('Sesi Anda telah berakhir. Silakan masuk kembali.', 'warn');
    }
    location.hash = redirect; return;
  }
  var title = route.title || 'Dashboard';
  root.innerHTML = shellHTML(route.fn(u, routeArg), title, hash);
  if(route.after) route.after(u);
  window.scrollTo(0,0);
}
function notFoundHTML(){
  return shellHTML('<div class="card"><div class="card-b">' + emptyState('search','Halaman tidak ditemukan','Alamat yang Anda tuju tidak tersedia dalam sistem.','<button class="btn btn-pri" data-nav="#/app">Kembali ke Dashboard</button>') + '</div></div>', 'Tidak Ditemukan', '#/app');
}

/* ---------- v1.9.0 UBAC: unit/penempatan (sumber unit = lowongan.unit) ----------
   Kewenangan unit ditetapkan Superadmin (users.units). Klien memfilter daftar
   untuk tampilan; SERVER menegakkan hal yang sama di /api/sql, /api/sync, dan
   /api/file — pembatasan tidak pernah hanya frontend. Lowongan TANPA unit
   dibaca semua staf (umum). meUnits() null = tidak dibatasi (superadmin,
   kapdus, atau DB pra-migrasi). */
function unitScopedActive(){
  var r = activeRole();
  return r === 'operator' || r === 'penguji' || r === 'wawancara';
}
function meUnits(){
  var u = me();
  if(!u) return [];
  if(!unitScopedActive()) return null;           /* superadmin/kapdus: seluruh unit */
  if(u.units === undefined) return null;         /* DB pra-migrasi (legacy) — konsisten dengan server */
  return Array.isArray(u.units) ? u.units.filter(function(x){ return typeof x === 'string' && x; }) : [];
}
function userOf(l){ return DB.users.find(function(x){ return x.id === l.pelamarId; }); }
function lowonganUnitOf(l){ var lo = lowonganOf(l); return lo && lo.unit ? String(lo.unit) : ''; }
function lamaranInScope(l){
  if(!unitScopedActive()) return true;
  var mu = meUnits();
  if(mu === null) return true;
  var un = lowonganUnitOf(l);
  return !un || mu.indexOf(un) !== -1;
}
function staffVisibleLamaran(){ return DB.lamaran.filter(lamaranInScope); }
function distinctUnits(){
  var s = [], seen = {};
  DB.lowongan.forEach(function(lo){ var u = lo && lo.unit; if(u && !seen[u]){ seen[u] = 1; s.push(String(u)); } });
  return s;
}
function unitBadge(un){
  return un ? '<span class="badge b-info" title="Unit/Penempatan">' + esc(un) + '</span>'
            : '<span class="badge b-gray" title="Tanpa unit (umum)">Umum</span>';
}
/* Dropdown filter unit untuk daftar staf — opsi = unit kewenangan (staf)
   atau seluruh unit (superadmin/kapdus). */
function unitOptionsFor(){
  var mu = meUnits();
  if(mu === null) return distinctUnits();
  return mu.slice();
}
function unitFilterSelect(id, cur){
  var opts = unitOptionsFor();
  if(opts.length <= 1 && unitScopedActive()) return '';
  return '<select class="select" id="' + id + '" style="max-width:260px" aria-label="Filter unit/penempatan">' +
    '<option value="">Semua Unit' + (meUnits() === null ? '' : ' Kewenangan') + '</option>' +
    opts.map(function(u){ return '<option value="' + esc(u) + '"' + (cur === u ? ' selected' : '') + '>' + esc(u) + '</option>'; }).join('') +
    '</select>';
}
/* ---------- Modal daftar pelamar per unit (POP-UP PROFIL SINGKAT) ----------
   Dipanggil dari kartu statistik dashboard staf. Mode VIEW ONLY — tanpa NIK
   (NIK eksklusif Superadmin dan tidak pernah turun dari server ke staf),
   tanpa tombol edit; pencarian nama + pagination. */
var _puModal = { unit: null, q: '', page: 1 };
var PU_PAGE_SIZE = 8;
function puRows(){
  var q = _puModal.q.toLowerCase();
  return staffVisibleLamaran().filter(function(l){
    var un = lowonganUnitOf(l);
    if(_puModal.unit !== null && un !== _puModal.unit) return false;
    if(q){
      var u2 = userOf(l), lo = lowonganOf(l);
      var hay = ((u2 && u2.name) || '') + ' ' + l.id + ' ' + ((lo && lo.jabatan) || '') + ' ' + ((lo && lo.kode) || '');
      if(hay.toLowerCase().indexOf(q) === -1) return false;
    }
    return true;
  }).sort(function(a,b){ return (a.createdAt || 0) - (b.createdAt || 0); });
}
function puPendidikanHTML(p){
  var pd = (p && p.pendidikan) || [];
  if(!pd.length) return '—';
  var last = pd[pd.length - 1];
  return esc((last.jenjang || '—') + (last.jurusan ? ' — ' + last.jurusan : '') + (last.institusi ? ' · ' + last.institusi : ''));
}
function puRowHTML(l){
  var u2 = userOf(l), lo = lowonganOf(l), p = DB.profiles[l.pelamarId] || {};
  var ttl = (p.tempatLahir || '—') + ', ' + (p.tglLahir ? fmtDate(p.tglLahir) : '—');
  var kontak = esc(p.phone || '—') + '<div class="tiny muted">' + esc((u2 && u2.email) || '—') + '</div>';
  return '<tr>' +
    '<td><div class="row" style="gap:8px">' + avatarHTML(u2 || { name: '-', foto: null }, 34) +
    '<div><b>' + esc(u2 ? u2.name : '-') + '</b><div class="tiny muted mono">' + l.id + '</div></div></div></td>' +
    '<td class="small">' + esc(ttl) + '</td>' +
    '<td class="small">' + (p.gender === 'L' ? 'Laki-laki' : p.gender === 'P' ? 'Perempuan' : '—') + '</td>' +
    '<td class="small">' + puPendidikanHTML(p) + '</td>' +
    '<td class="small">' + esc(lo ? lo.jabatan : '-') + '<div class="tiny muted mono">' + esc(lo ? lo.kode : '-') + '</div></td>' +
    '<td>' + unitBadge(lowonganUnitOf(l)) + '</td>' +
    '<td class="small">' + kontak + '</td>' +
    '<td>' + badge(STAGES[Math.max(stageOf(l), 0)].key) + '</td>' +
    '</tr>';
}
function puListHTML(){
  var rows = puRows();
  var pages = Math.max(1, Math.ceil(rows.length / PU_PAGE_SIZE));
  if(_puModal.page > pages) _puModal.page = pages;
  var slice = rows.slice((_puModal.page - 1) * PU_PAGE_SIZE, _puModal.page * PU_PAGE_SIZE);
  var html =
    '<div class="callout info mb-12">' + I('eye') + '<div><b>Mode VIEW ONLY</b> — profil pelamar hanya dapat dilihat. NIK tidak ditampilkan (hanya Superadmin) dan tidak ada akses edit data pribadi pelamar.</div></div>' +
    '<div class="row wrap mb-12" style="justify-content:space-between">' +
    '<input class="input" id="pu-q" placeholder="Cari nama / ID / formasi…" value="' + esc(_puModal.q) + '" style="max-width:280px">' +
    '<span class="small muted">' + rows.length + ' pelamar' + (_puModal.unit !== null ? ' — ' + esc(_puModal.unit) : '') + '</span></div>' +
    (rows.length ?
      '<div class="table-wrap"><table class="tbl tbl-mini"><thead><tr><th>Pelamar</th><th>Tempat & Tanggal Lahir</th><th>Jenis Kelamin</th><th>Pendidikan Terakhir</th><th>Formasi / Kode</th><th>Unit/Penempatan</th><th>Kontak</th><th>Status Tahapan</th></tr></thead><tbody>' +
      slice.map(puRowHTML).join('') + '</tbody></table></div>' +
      (pages > 1 ? '<div class="between wrap mt-12"><button class="btn btn-out btn-sm" id="pu-prev"' + (_puModal.page <= 1 ? ' disabled' : '') + '>&#8249; Sebelumnya</button><span class="tiny muted">Halaman ' + _puModal.page + '/' + pages + '</span><button class="btn btn-out btn-sm" id="pu-next"' + (_puModal.page >= pages ? ' disabled' : '') + '>Selanjutnya &#8250;</button></div>' : '')
      : emptyState('users', 'Belum ada pelamar', 'Pelamar akan muncul otomatis setelah ada pengajuan lamaran pada unit ini.', ''));
  return html;
}
function puBind(){
  var qEl = document.getElementById('pu-q');
  if(qEl){
    qEl.addEventListener('input', function(){
      _puModal.q = qEl.value; _puModal.page = 1;
      var body = document.getElementById('pu-body');
      if(body){ body.innerHTML = puListHTML(); puBind(); }
    });
  }
  function nav2(d){
    _puModal.page += d;
    var body = document.getElementById('pu-body');
    if(body){ body.innerHTML = puListHTML(); puBind(); }
  }
  var prev = document.getElementById('pu-prev');
  var next = document.getElementById('pu-next');
  if(prev) prev.addEventListener('click', function(){ nav2(-1); });
  if(next) next.addEventListener('click', function(){ nav2(1); });
}
function pelamarUnitModal(unit, title){
  _puModal = { unit: unit, q: '', page: 1 };
  openModal({ title: title || ('Pelamar — ' + (unit || 'Semua Unit Kewenangan')), wide: true,
    body: '<div id="pu-body">' + puListHTML() + '</div>',
    okText: 'Tutup', okClass: 'btn-out',
    onOpen: puBind,
    onOk: function(){ return true; } });
}
/* Kartu statistik per unit yang dapat DIKLIK → modal daftar pelamar unit.
   Dipakai dashboard Operator/Penguji/Wawancara (dan rekap Superadmin).
   Berbasis div + data-pu-unit (delegasi klik global di 08-boot.js) — bukan
   <a href>, agar klik kartu tidak mengubah hash navigasi. */
function unitStatCard(id, val, lbl, unitKey, icon, color){
  return '<div class="stat" role="button" tabindex="0" data-pu-unit="' + esc(unitKey) + '" style="cursor:pointer">' +
    '<div class="stat-icon ' + color + '">' + I(icon) + '</div><div>' +
    '<div class="st-val">' + val + '</div><div class="st-lbl">' + esc(lbl) + '</div></div></div>';
}
function unitStatCards(prefix, lams, icon){
  var mu = meUnits();
  if(unitScopedActive() && mu !== null && mu.length === 0){
    return '<div class="callout warn mb-24">' + I('shield') + '<div><b>Belum ada unit penugasan.</b> Akun Anda belum diberi kewenangan unit/penempatan oleh Superadmin — daftar pelamar akan muncul setelah unit ditetapkan. Hubungi Superadmin melalui menu Pengguna &amp; Role.</div></div>';
  }
  var units = (mu === null) ? distinctUnits() : mu;
  var cards = unitStatCard(prefix + 'u0', lams.length, 'Pelamar — Semua Unit', '__ALL__', icon || 'users', 'si-purple') +
    units.map(function(u, i){
      var n = lams.filter(function(l){ return lowonganUnitOf(l) === u; }).length;
      return unitStatCard(prefix + 'u' + (i + 1), n, u, u, 'brief', 'si-teal');
    }).join('');
  return '<div class="g4 mb-24">' + cards + '</div>';
}

/* ---------- Shell (sidebar + topbar) ---------- */
function navItemsFor(role){
  var items = [];
  var admin = role === 'superadmin';
  var dev = role === 'kapdus';
  if(role === 'pelamar'){
    items.push({s:'Menu Utama'});
    items.push({p:'#/app', t:'Dashboard', i:'grid'});
    items.push({p:'#/pelamar/panduan', t:'Panduan Pelamar', i:'book'});
    items.push({p:'#/pelamar/biodata', t:'Biodata', i:'user'});
    items.push({p:'#/pelamar/dokumen', t:'Dokumen', i:'folder'});
    items.push({p:'#/pelamar/lowongan', t:'Lowongan', i:'brief'});
    items.push({p:'#/pelamar/lamaran', t:'Status Lamaran', i:'activity'});
    items.push({p:'#/pelamar/cbt', t:'Test Kompetensi', i:'timer'});
    items.push({s:'Lainnya'});
  } else if(role === 'operator'){
    items.push({s:'Verifikasi'});
    items.push({p:'#/app', t:'Dashboard', i:'grid'});
    items.push({p:'#/operator/verifikasi', t:'Verifikasi Berkas', i:'clipcheck'});
    items.push({p:'#/operator/sanggah', t:'Sanggah', i:'msg'});
    items.push({s:'Lainnya'});
  } else if(role === 'penguji'){
    /* v1.8.5 RBAC BANK SOAL: menu Bank Soal DIHAPUS dari navigasi Tim Penguji —
       fitur eksklusif Superadmin (nav superadmin tetap "Bank Soal & CBT").
       Route #/penguji/bank menolak role penguji (05-views-penguji.js) dan
       seluruh endpoint questions menolak 403 di server — bukan sekadar
       menyembunyikan tombol. */
    items.push({s:'Test Kompetensi'});
    items.push({p:'#/app', t:'Dashboard', i:'grid'});
    items.push({p:'#/penguji/jadwal', t:'Jadwal & Peserta CBT', i:'cal'});
    items.push({p:'#/penguji/nilai', t:'Nilai Kompetensi', i:'award'});
    items.push({s:'Test Kesehatan'});
    items.push({p:'#/penguji/kesehatan', t:'MMPI & Laboratorium', i:'heart'});
    items.push({s:'Lainnya'});
  } else if(role === 'wawancara'){
    items.push({s:'Wawancara'});
    items.push({p:'#/app', t:'Dashboard', i:'grid'});
    items.push({p:'#/wawancara/jadwal', t:'Jadwal Wawancara', i:'cal'});
    items.push({p:'#/wawancara/penilaian', t:'Penilaian', i:'clipcheck'});
    items.push({s:'Lainnya'});
  } else if(role === 'kapdus'){
    items.push({s:'Pemantauan'});
    items.push({p:'#/app', t:'Dashboard', i:'grid'});
    items.push({p:'#/kapdus/hasil', t:'Hasil Akhir', i:'award'});
    items.push({p:'#/audit', t:'Audit Log', i:'list'});
    items.push({s:'Lainnya'});
  } else if(admin){
    /* v1.9.5 FULL ACCESS: seluruh menu operasional setiap role tampil pada
       superadmin, dikelompokkan mengikuti TAHAPAN SELEKSI (verifikasi berkas →
       uji kompetensi → kesehatan → wawancara → rekap/penetapan → pengumuman).
       Route & endpoint tiap menu sudah mengizinkan superadmin sejak lama;
       pengelompokan ini membuat kendali operasional penuh terlihat tanpa
       berpindah akun maupun role aktif. */
    items.push({s:'Administrasi'});
    items.push({p:'#/app', t:'Dashboard', i:'grid'});
    items.push({p:'#/admin/pengguna', t:'Pengguna & Role', i:'users'});
    items.push({p:'#/admin/pelamar', t:'Kelola Data Pelamar', i:'usercheck'});
    items.push({p:'#/admin/lowongan', t:'Kelola Lowongan', i:'brief'});
    /* v1.9.9: monitor kondisi & pemulihan dokumen */
    items.push({p:'#/admin/dokumen', t:'Monitor Dokumen', i:'folder'});
    /* v1.9.3 DISTRIBUSI: kendali penugasan berkas → Operator Berkas per unit */
    items.push({p:'#/admin/distribusi', t:'Distribusi Berkas', i:'send'});
    items.push({s:'Alur Seleksi — Operasional'});
    items.push({p:'#/operator/verifikasi', t:'1. Verifikasi Berkas', i:'clipcheck'});
    items.push({p:'#/operator/sanggah', t:'2. Sanggah', i:'msg'});
    items.push({p:'#/penguji/bank', t:'3. Bank Soal & CBT', i:'book'});
    items.push({p:'#/penguji/jadwal', t:'4. Jadwal & Peserta CBT', i:'cal'});
    items.push({p:'#/penguji/nilai', t:'5. Nilai Kompetensi', i:'award'});
    items.push({p:'#/penguji/kesehatan', t:'6. Test Kesehatan', i:'heart'});
    items.push({p:'#/wawancara/jadwal', t:'7. Jadwal Wawancara', i:'msg'});
    items.push({p:'#/wawancara/penilaian', t:'8. Penilaian Wawancara', i:'clipcheck'});
    items.push({p:'#/kapdus/hasil', t:'9. Rekapitulasi Hasil', i:'award'});
    items.push({p:'#/admin/hasil', t:'10. Publikasi Hasil', i:'send'});
    items.push({s:'Sistem'});
    items.push({p:'#/admin/pengaturan', t:'Pengaturan', i:'sliders'});
    /* v2.3.0 MODUL PENGUMUMAN: pengelolaan eksklusif Superadmin */
    items.push({p:'#/admin/pengumuman', t:'Kelola Pengumuman', i:'mega'});
    items.push({p:'#/audit', t:'Audit Log', i:'list'});
    items.push({s:'Lainnya'});
    /* v1.7.0: PROFIL PELAMAR — pusat pemantauan biodata seluruh pelamar.
      Hanya tampil (dan hanya dapat diakses) untuk role superadmin;
      otorisasi ditegakkan pula di backend (route guard + endpoint ekspor). */
    items.push({p:'#/admin/profil-pelamar', t:'Profil Pelamar', i:'idcard'});
  }
  /* v2.3.0 MODUL PENGUMUMAN: satu menu untuk SELURUH role (badge belum-baca
     diisi modul js/announcements.js via SirekAnn.unreadCount()). */
  items.push({p:'#/pengumuman', t:'Pengumuman', i:'mega'});
  items.push({p:'#/notifikasi', t:'Notifikasi', i:'bell'});
  items.push({p:'#/profil', t:'Profil Akun', i:'user'});
  return items;
}
function bottomNavFor(role, activeHash){
  var map = {
    pelamar:[['#/app','Beranda','grid'],['#/pelamar/lamaran','Lamaran','activity'],['#/pelamar/cbt','CBT','timer'],['#/pelamar/dokumen','Dokumen','folder'],['#/notifikasi','Notif','bell']],
    operator:[['#/app','Beranda','grid'],['#/operator/verifikasi','Berkas','clipcheck'],['#/operator/sanggah','Sanggah','msg'],['#/notifikasi','Notif','bell'],['#/profil','Profil','user']],
    /* v1.8.5: Bank Soal diganti Nilai pada bottom-nav penguji (eksklusif Superadmin) */
    penguji:[['#/app','Beranda','grid'],['#/penguji/jadwal','Jadwal','cal'],['#/penguji/nilai','Nilai','award'],['#/penguji/kesehatan','Kesehatan','heart'],['#/notifikasi','Notif','bell']],
    wawancara:[['#/app','Beranda','grid'],['#/wawancara/jadwal','Jadwal','cal'],['#/wawancara/penilaian','Nilai','clipcheck'],['#/notifikasi','Notif','bell'],['#/profil','Profil','user']],
    kapdus:[['#/app','Beranda','grid'],['#/kapdus/hasil','Hasil','award'],['#/audit','Audit','list'],['#/notifikasi','Notif','bell'],['#/profil','Profil','user']],
    /* v1.9.5 FULL ACCESS: bottom-nav superadmin memuat tugas operasional
       frekuensi-tinggi; administrasi tetap lengkap di sidebar. */
    superadmin:[['#/app','Beranda','grid'],['#/operator/verifikasi','Berkas','clipcheck'],['#/penguji/jadwal','CBT','cal'],['#/wawancara/penilaian','Wawancara','msg'],['#/notifikasi','Notif','bell']]
  };
  return (map[role]||[]).map(function(it){
    var act = activeHash === it[0] ? ' active' : '';
    var badge = (it[0] === '#/notifikasi' && unreadCount()) ? '<span class="nav-badge">' + unreadCount() + '</span>' : '';
    return '<button class="bn-item' + act + '" data-nav="' + it[0] + '">' + I(it[2]) + it[1] + badge + '</button>';
  }).join('');
}
function shellHTML(content, title, activeHash){
  var u = me();
  if(!u){ return content; }
  /* v1.4.0: UI menuruni role AKTIF (role utama default; dapat diganti via
     role switcher bila pengguna memegang lebih dari satu role). */
  var rAct = activeRole();
  var R = ROLES[rAct] || { label: roleLabel(rAct), icon:'shield' }; /* role tak dikenal tidak boleh meledak */
  var unread = unreadCount();
  var navs = navItemsFor(rAct).map(function(it){
    if(it.s) return '<div class="nav-section">' + it.s + '</div>';
    var act = activeHash === it.p ? ' active' : '';
    /* v2.3.0: badge belum-baca Notifikasi + Pengumuman (dari SirekAnn) */
    var annUnread = (it.p === '#/pengumuman' && window.SirekAnn && SirekAnn.unreadCount()) ? SirekAnn.unreadCount() : 0;
    var badge = (it.p === '#/notifikasi' && unread) ? '<span class="nav-badge">' + unread + '</span>'
              : (annUnread ? '<span class="nav-badge">' + annUnread + '</span>' : '');
    return '<a class="nav-link' + act + '" href="' + it.p + '">' + I(it.i) + it.t + badge + '</a>';
  }).join('');
  return '<div class="app-shell">' +
    '<aside class="sidebar" id="sidebar"><div class="sidebar-brand"><a href="#/" data-nav="#/app" style="line-height:0">' + logoSVG('icon', 40) + '</a><div class="brand-txt"><div class="b-name">SIREK</div><div class="b-tag">Sistem Rekrutmen Kesehatan</div></div></div>' +
    '<nav class="nav-scroll">' + navs + '</nav>' +
    '<div class="sidebar-user">' + avatarHTML(u) + '<div class="su-info"><div class="su-name">' + esc(u.name) + '</div><div class="su-role">' + R.label + '</div></div><button class="su-out" data-action="logout" title="Keluar">' + I('logout') + '</button></div>' +
    roleChipsHTML(u) +
    '</aside>' +
    '<div class="sb-backdrop" id="sbBackdrop" style="display:none" data-action="close-sidebar"></div>' +
    '<div class="main"><header class="topbar"><button class="icon-btn menu-btn" data-action="open-sidebar" aria-label="Menu">' + I('menu') + '</button>' +
    '<div class="tb-title">' + esc(title) + '</div><div class="tb-actions">' +
    '<button class="icon-btn switch-theme" data-action="toggle-theme" title="Mode terang/gelap"><span class="sun-i">' + I('sun') + '</span><span class="moon-i">' + I('moon') + '</span></button>' +
    '<button class="icon-btn" data-nav="#/notifikasi" title="Notifikasi">' + I('bell') + (unread ? '<span class="dot-badge">' + unread + '</span>' : '') + '</button>' +
    '<div class="tb-user">' + avatarHTML(u) + '<span class="u-n">' + esc(u.name) + '</span><span class="badge b-teal">' + R.label + '</span></div>' +
    '</div></header><main class="content">' + content + '</main></div>' +
    '<nav class="bottom-nav">' + bottomNavFor(rAct, activeHash) + '</nav></div>';
}

/* ---------- Theme ---------- */
function applyTheme(){
  var t = loadThemePref() || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', t);
}
function toggleTheme(){
  var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  var next = cur === 'dark' ? 'light' : 'dark';
  saveThemePref(next);
  applyTheme();
}
