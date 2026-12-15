/* ================= SIREK Views: splash, landing, login, register ================= */

/* ---------- Splash screen (logo tunggal, 3 detik) ---------- */
function splashHTML(){
  return '<div class="splash" id="splash">' +
    '<div class="sp-logo">' + logoSVG('icon', 'min(150px, 42vw)') + '</div>' +
    '</div>';
}
function showSplashThen(cb){
  var root = document.getElementById('root');
  root.innerHTML = splashHTML();
  var done = false;
  function finish(){
    if(done) return; done = true;
    var sp = document.getElementById('splash');
    if(sp) sp.classList.add('gone');
    setTimeout(function(){ cb(); }, 500);
  }
  setTimeout(finish, 3000);
}

/* ---------- Landing (publik) ---------- */
function landingHTML(){
  var aktif = DB.lowongan.filter(function(lo){ return lo.status === 'aktif'; });
  return '<div>' +
  '<div class="landing-top"><a href="#/" style="line-height:0">' + logoSVG('full', 34) + '</a>' +
    '<div class="row"><button class="btn btn-out btn-sm" data-nav="#/login">Masuk</button><button class="btn btn-pri btn-sm" data-nav="#/register">Daftar</button></div></div>' +
  '<section class="landing-hero"><div class="lh-inner">' +
    '<span class="lh-badge">' + I('shield') + ' Platform Resmi Rekrutmen ' + esc(DB.settings.instansi) + '</span>' +
    '<h1>Bergabunglah menjadi bagian dari<br>layanan kesehatan terbaik</h1>' +
    '<p class="lh-sub">SIREK menghadirkan proses rekrutmen pegawai yang transparan, teraudit, dan efisien — dari seleksi berkas, test kompetensi berbasis komputer, wawancara, hingga pengumuman hasil akhir.</p>' +
    '<div class="lh-actions"><button class="btn btn-white btn-lg" data-nav="#/pelamar/lowongan-guest">Lihat Lowongan</button><button class="btn btn-white-out btn-lg" data-nav="#/register">Buat Akun</button></div>' +
  '</div></section>' +
  '<section class="landing-sec"><h2>Alur Rekrutmen</h2><p class="ls-sub">Lima tahap seleksi yang terstruktur dengan verifikasi berlapis dan audit log penuh.</p>' +
    '<div class="steps-flow">' + STAGES.map(function(s,i){
      return '<div class="step-card"><div class="sc-num">' + (i+1) + '</div><h4>' + s.label + '</h4><p>' + s.desc + '</p></div>';
    }).join('') + '</div></section>' +
  '<section class="landing-sec" id="lowongan"><h2>Lowongan Terbuka — Periode ' + esc(DB.settings.periode) + '</h2><p class="ls-sub">Semua jalur rekrutmen: BLUD, Penugasan Khusus Daerah, BKKD, Kontrak Perorangan, dan Pihak Ketiga.</p>' +
    '<div class="mt-24 grid-auto">' + (aktif.length ? aktif.map(jobCardHTML).join('') : '<div class="card" style="grid-column:1/-1">' + emptyState('brief','Belum ada lowongan aktif','Lowongan akan dibuka oleh unit SDM — pantau halaman ini.','') + '</div>') + '</div></section>' +
  /* v2.3.1 MODUL PENGUMUMAN: bagian "Pengumuman Resmi" di landing publik.
     Isi kartu diambil dari Supabase oleh js/announcements.js (fillLanding,
     RLS patch 19: hanya terbit + waktu publikasi tiba + flag publik).
     Seksi disembunyikan otomatis bila belum ada pengumuman publik. */
  '<section class="landing-sec" id="pengumuman"><h2>Pengumuman Resmi</h2><p class="ls-sub">Informasi resmi ' + esc(DB.settings.instansi) + ' seputar pelaksanaan rekrutmen — pantau terus halaman ini.</p>' +
    '<div class="mt-24 grid-auto" id="ann-publik"></div></section>' +
  '<section class="landing-sec" style="padding-top:0"><div class="hero-card">' +
    '<div class="hc-eyebrow">Transparansi & Keandalan</div><h2>Siap diaudit, adil untuk semua pelamar</h2>' +
    '<p>Setiap keputusan berkas, nilai test, dan perubahan tahap tercatat dalam audit log yang tidak dapat diubah. Hasil akhir dihitung dari bobot terstandar yang ditetapkan komite.</p>' +
    '<div class="hc-actions"><button class="btn btn-white" data-nav="#/register">Mulai Lamar Sekarang ' + I('arrowR') + '</button></div>' +
  '</div></section>' +
  '<footer class="landing-foot"><div style="line-height:0;margin-bottom:12px">' + logoSVG('icon', 30) + '</div>' +
    '<b class="h-font">' + esc(DB.settings.appName) + ' — Sistem Rekrutmen Kesehatan</b><br>' + esc(DB.settings.instansi) + ' · Periode ' + esc(DB.settings.periode) + '<br><span class="tiny">© ' + new Date().getFullYear() + ' Semua proses rekrutmen terdokumentasi dan teraudit.</span></footer>' +
  '</div>';
}
function jalurBadge(jalur){
  var map = {'BLUD':'b-em','Penugasan Khusus Daerah':'b-purple','Penugasan Khusus':'b-purple','BKKD':'b-info','Kontrak Perorangan':'b-teal','Pihak Ketiga':'b-warn','Formasi Umum':'b-info','Formasi Khusus':'b-teal'}; /* kunci lama dipertahankan utk baris DB lama */
  return '<span class="badge ' + (map[jalur]||'b-gray') + '">' + esc(jalur) + '</span>';
}
/* Badge persyaratan formasi/sertifikasi: STR (formasi Named dan Nakes),
   BTCLS (formasi Perawat), KKMN/PPGDON (formasi Bidan) — tampil di kartu
   lowongan (publik, pelamar) dan tabel superadmin. */
function certBadges(lo){
  var out = [];
  if(lo && lo.nakes) out.push('<span class="badge b-teal">' + I('shield') + ' Wajib STR</span>');
  if(lo && lo.certs && lo.certs.indexOf('btcls') >= 0) out.push('<span class="badge b-purple">' + I('shield') + ' Wajib BTCLS</span>');
  if(lo && lo.certs && lo.certs.indexOf('kkmn') >= 0) out.push('<span class="badge b-warn">' + I('shield') + ' Wajib KKMN/PPGDON</span>');
  if(lo && lo.jalur === JALUR_PKD) out.push('<span class="badge b-info">' + I('file') + ' Dokumen PKD</span>');
  return out.join(' ');
}
function jobCardHTML(lo){
  var sisa = lo.kuota;
  /* v1.5.0: status jadwal (BELUM DIBUKA / DIBUKA / DITUTUP) dihitung dari
     waktu sekarang vs jadwal; batas ditampilkan dalam WITA. */
  var st = loWindow(lo);
  var jadwal = '';
  if(st.key === 'belum' && st.target) jadwal = 'Dibuka ' + fmtDTWita(st.target);
  else if(st.key === 'buka' && lo.deadline) jadwal = 'Tutup ' + fmtDTWita(lo.deadline);
  else if(st.key === 'tutup' && lo.deadline) jadwal = 'Ditutup ' + fmtDTWita(lo.deadline);
  return '<div class="job-card">' +
    '<div class="jc-top"><div><h4 class="h-font">' + esc(lo.jabatan) + '</h4><div class="jc-kode">' + esc(lo.kode) + ' · ' + esc(lo.unit) + '</div></div>' + jalurBadge(lo.jalur) + '</div>' +
    '<div class="small muted" style="min-height:34px">' + esc(lo.kualifikasi) + '</div>' +
    '<div class="jc-meta">' + certBadges(lo) + '<span class="badge ' + (st.key === 'buka' ? 'b-ok' : 'b-gray') + '">' + I('clock') + ' ' + st.label + '</span></div>' +
    '<div class="jc-quot"><span>Kuota: <b>' + sisa + '</b> formasi</span><span>' + (jadwal ? '<span class="tiny">' + jadwal + '</span>' : '') + '</span></div>' +
    '<button class="btn btn-pri btn-w" data-nav="' + (me() ? '#/pelamar/lowongan' : '#/register') + '">Lihat Detail & Lamar</button>' +
  '</div>';
}

/* ---------- Login ---------- */
function loginHTML(){
  return '<div class="auth-wrap">' +
  '<aside class="auth-side"><div class="as-logo">' + logoSVG('white', 46) + '</div>' +
    '<p class="as-quote">“SIREK memastikan setiap tahapan rekrutmen berjalan transparan — dari verifikasi berkas hingga pengumuman hasil akhir — dengan jejak audit yang lengkap.”</p>' +
    '<div class="as-feats">' +
      '<div class="as-feat">' + I('checkc') + '<div><b>Seleksi berkas</b> — verifikasi dokumen standar dengan hak sanggah 3 hari.</div></div>' +
      '<div class="as-feat">' + I('checkc') + '<div><b>CBT kompetensi</b> — Exit Exam berbasis komputer dengan penilaian otomatis.</div></div>' +
      '<div class="as-feat">' + I('checkc') + '<div><b>Wawancara & test kesehatan</b> — penilaian kepribadian, loyalitas, MMPI, dan laboratorium.</div></div>' +
      '<div class="as-feat">' + I('checkc') + '<div><b>Hasil akhir</b> — skor gabungan berbobot dan pengumuman resmi.</div></div>' +
    '</div></aside>' +
  '<main class="auth-main"><div class="auth-card">' +
    '<div class="ac-logo-m">' + logoSVG('full', 42) + '</div>' +
    '<h2 class="h-font">Selamat datang kembali</h2><p class="muted small mb-16">Masuk untuk melanjutkan proses rekrutmen Anda.</p>' +
    '<form data-form="login" novalidate>' +
      '<div class="field"><label>Email</label><input class="input" id="lg-email" type="email" placeholder="nama@sirek.go.id" autocomplete="username" required><div class="f-err" id="lg-email-err"></div></div>' +
      '<div class="field"><label>Kata Sandi</label><input class="input" id="lg-pass" type="password" placeholder="••••••••" autocomplete="current-password" required><div class="f-err" id="lg-pass-err"></div></div>' +
      /* v1.12.0: kolom OTP 2FA — tampil otomatis saat server menjawab NEED_2FA */
      '<div class="field" id="lg-otp-wrap" style="display:none"><label>Kode Verifikasi Dua Langkah (OTP)</label><input class="input" id="lg-otp" inputmode="numeric" placeholder="6 digit / recovery code" autocomplete="one-time-code"><div class="f-hint">Buka aplikasi authenticator Anda (Google/Microsoft Authenticator). Recovery code sekali-pakai juga dapat dipakai.</div></div>' +
      '<button class="btn btn-pri btn-w btn-lg mt-8" type="submit">Masuk ke SIREK ' + I('arrowR') + '</button>' +
    '</form>' +
    '<p class="small muted mt-16" style="text-align:center">Belum punya akun? <a href="#/register" class="semi">Daftar sebagai Pelamar</a> · <a href="#/" class="semi">Lihat lowongan</a></p>' +
  '</main></div>';
}

/* ---------- Register ---------- */
function registerHTML(){
  return '<div class="auth-wrap">' +
  '<aside class="auth-side"><div class="as-logo">' + logoSVG('white', 46) + '</div>' +
    '<p class="as-quote">“Buat akun, lengkapi biodata, unggah dokumen standar — dan pantau setiap tahapan seleksi Anda secara real-time.”</p>' +
    '<div class="as-feats">' +
      '<div class="as-feat">' + I('lock') + '<div>Data Anda tersimpan aman dan hanya digunakan untuk proses rekrutmen.</div></div>' +
      '<div class="as-feat">' + I('bell') + '<div>Notifikasi otomatis setiap kali tahapan Anda berubah.</div></div>' +
      '<div class="as-feat">' + I('shield') + '<div>Hak sanggah 3 hari apabila berkas Anda ditolak.</div></div>' +
    '</div></aside>' +
  '<main class="auth-main"><div class="auth-card">' +
    '<div class="ac-logo-m">' + logoSVG('full', 42) + '</div>' +
    '<h2 class="h-font">Buat Akun Pelamar</h2><p class="muted small mb-16">Satu akun untuk seluruh tahapan rekrutmen periode ' + esc(DB.settings.periode) + '.</p>' +
    '<form data-form="register" novalidate>' +
      '<div class="field"><label>Nama Lengkap <span class="f-req">*</span></label><input class="input" id="rg-name" placeholder="Sesuai KTP / ijazah" required><div class="f-err" id="rg-name-err"></div></div>' +
      '<div class="field"><label>Email <span class="f-req">*</span></label><input class="input" id="rg-email" type="email" placeholder="email@aktif.anda" required><div class="f-err" id="rg-email-err"></div></div>' +
      '<div class="field"><label>Nomor WhatsApp <span class="f-req">*</span></label><input class="input" id="rg-phone" placeholder="08xx-xxxx-xxxx" required><div class="f-err" id="rg-phone-err"></div></div>' +
      '<div class="form-grid"><div class="field"><label>Kata Sandi <span class="f-req">*</span></label><input class="input" id="rg-pass" type="password" placeholder="Min. 8 karakter" required><div class="f-err" id="rg-pass-err"></div></div>' +
      '<div class="field"><label>Ulangi Sandi <span class="f-req">*</span></label><input class="input" id="rg-pass2" type="password" placeholder="Ulangi kata sandi" required><div class="f-err" id="rg-pass2-err"></div></div></div>' +
      '<label class="check-row mb-16"><input type="checkbox" id="rg-agree"><span>Saya menyatakan seluruh data dan dokumen yang saya isikan adalah <b>benar dan dapat dipertanggungjawabkan</b>, serta bersedia mengikuti seluruh tahapan seleksi.</span></label>' +
      '<div class="f-err" id="rg-agree-err"></div>' +
      '<button class="btn btn-pri btn-w btn-lg" type="submit">Daftar & Mulai Lamaran ' + I('arrowR') + '</button>' +
    '</form>' +
    '<p class="small muted mt-16" style="text-align:center">Sudah punya akun? <a href="#/login" class="semi">Masuk di sini</a></p>' +
  '</main></div>';
}

/* ---------- v1.9.1 KEAMANAN: Atur Ulang Kata Sandi (publik, token sekali pakai) ----------
   Diakses dari tautan yang diterbitkan Superadmin: #/reset?token=<64 hex> —
   token berlaku 15 menit, sekali pakai, dan mencabut seluruh sesi lama. */
function resetTokenFromHash(){
  var h = (location.hash || '');
  var m = h.match(/[?#&]token=([0-9a-fA-F]{64})/);
  return m ? m[1] : '';
}
function resetHTML(){
  var tok = resetTokenFromHash();
  return '<div class="auth-wrap">' +
  '<aside class="auth-side"><div class="as-logo">' + logoSVG('white', 46) + '</div>' +
    '<p class="as-quote">“Keamanan akun Anda adalah prioritas kami — kata sandi disimpan sebagai hash dan seluruh sesi lama dicabut setelah atur ulang.”</p>' +
  '</aside>' +
  '<main class="auth-main"><div class="auth-card">' +
    '<div class="ac-logo-m">' + logoSVG('full', 42) + '</div>' +
    '<h2 class="h-font">Atur Ulang Kata Sandi</h2>' +
    (tok
      ? '<p class="muted small mb-16">Tautan pemulihan terdeteksi. Buat kata sandi baru Anda (minimal 8 karakter).</p>' +
        '<form data-form="reset-pass" novalidate>' +
        '<div class="field"><label>Kata Sandi Baru <span class="f-req">*</span></label><input class="input" id="rp-pass" type="password" placeholder="Min. 8 karakter" autocomplete="new-password" required><div class="f-err" id="rp-pass-err"></div></div>' +
        '<div class="field"><label>Ulangi Kata Sandi <span class="f-req">*</span></label><input class="input" id="rp-pass2" type="password" placeholder="Ulangi kata sandi" autocomplete="new-password" required><div class="f-err" id="rp-pass2-err"></div></div>' +
        '<button class="btn btn-pri btn-w btn-lg mt-8" type="submit">Simpan Kata Sandi Baru ' + I('arrowR') + '</button></form>' +
        '<p class="tiny muted mt-12">Tautan ini <b>sekali pakai</b> dan kedaluwarsa dalam 15 menit sejak diterbitkan Superadmin.</p>'
      : '<p class="small muted mb-16">Tautan pemulihan tidak valid. Minta tautan/token baru kepada Superadmin melalui kanal resmi panitia, atau masuk dengan kata sandi Anda.</p>' +
        '<div class="btns" style="display:flex;gap:10px;justify-content:center"><a class="btn btn-pri" href="#/login">Kembali ke Halaman Masuk</a></div>') +
    '<p class="small muted mt-16" style="text-align:center">Sudah ingat kata sandi? <a href="#/login" class="semi">Masuk di sini</a></p>' +
  '</main></div>';
}
function doResetPass(e){
  e.preventDefault();
  var tok = resetTokenFromHash();
  var p1 = document.getElementById('rp-pass').value;
  var p2 = document.getElementById('rp-pass2').value;
  var ok = true;
  if(p1.length < 8){ fieldErr('rp-pass','Kata sandi minimal 8 karakter.'); ok = false; }
  if(p1 !== p2){ fieldErr('rp-pass2','Ulangi kata sandi tidak sama.'); ok = false; }
  if(!ok) return;
  fetch('api/reset', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ token: tok, pass: p1 }) })
    .then(function(r){ return r.json().then(function(b){ return { status: r.status, b: b }; }); })
    .then(function(x){
      if(x.status === 200 && x.b && x.b.ok){
        toast('Kata sandi berhasil diatur ulang — silakan masuk.', 'ok');
        audit('unknown','RESET_OK', '', 'Pemulihan sandi via token sekali pakai'); saveDB();
        location.hash = '#/login';
        return;
      }
      var msg = (x.b && x.b.message) || 'Tautan pemulihan tidak valid atau sudah digunakan.';
      toast(msg, 'err');
      audit('unknown','RESET_TOLAK', '', 'Token pemulihan ditolak server'); saveDB();
      location.hash = '#/login';
    })
    .catch(function(){ toast('Layanan tidak dapat dihubungi — coba lagi sebentar.', 'err'); });
}
registerRoute('#/reset', {fn:resetHTML, public:true, guest:true, title:'Atur Ulang Kata Sandi'});

function finishLogin(u, via){
  /* u dari serverLogin/serverRegister adalah userFull (TANPA hash pass —
     desain keamanan v1.3.0). JANGAN menimpa baris lokal dengan bentuk ini:
     shape berbeda dapat menandai baris pending saat race push/pull dan
     men-trigger push users dengan pass=null → di server (pass NOT NULL) →
     400 → baris dibuang klien → me() hilang → dead-end "tidak memiliki
     akses". Merge field saja; pertahankan shape baris penuh (pass, dll). */
  var i = DB.users.findIndex(function(x){ return x.id === u.id; });
  if(i >= 0){
    var cur = DB.users[i];
    ['name','email','role','roles','active','foto','createdAt'].forEach(function(k){
      if(u[k] !== undefined) cur[k] = u[k];
    });
  }
  /* Baris belum ada di cache lokal (mis. perangkat baru): JANGAN membuat
     baris dari userFull — pull reconnect akan mengisi baris lengkapnya;
     me() punya fallback token (uid cocok) untuk render sementara. */
  DB.session = {userId:u.id, at:now()};
  /* v1.4.0: role AKTIF = role utama saat login; pengguna multi-role dapat
     berganti lewat role switcher di sidebar (tersimpan di sesi). */
  if(Array.isArray(u.roles) && u.roles.length) DB.session.activeRole = u.roles[0];
  else if(u.role) DB.session.activeRole = u.role;
  audit(u.id,'LOGIN', u.email, 'Login berhasil sebagai ' + (ROLES[u.role] ? ROLES[u.role].label : u.role) + (Array.isArray(u.roles) && u.roles.length > 1 ? ' (multi-role: ' + u.roles.length + ' role)' : '') + (via ? ' (' + via + ')' : ''));
  saveDB();
  if(window.SirekSync && window.SirekSync.reconnect) window.SirekSync.reconnect(); /* tarik seluruh data dengan token baru */
  toast('Selamat datang, ' + (u.name || '').split(',')[0], 'ok');
  location.hash = '#/app';
}
function localLogin(email, pass){
  var res = login(email, pass);
  if(res.err){ toast(res.err, 'err'); audit('unknown','LOGIN_GAGAL', email, 'Percobaan login gagal'); saveDB(); return; }
  finishLogin(res.user, 'cache');
}
function doLogin(e){
  e.preventDefault();
  var f = e.target; clearErrs(f);
  var email = document.getElementById('lg-email').value.trim();
  var pass = document.getElementById('lg-pass').value;
  var otpEl = document.getElementById('lg-otp');
  var otp = otpEl ? otpEl.value.trim() : '';
  var ok = true;
  if(!email){ fieldErr('lg-email','Email wajib diisi.'); ok = false; }
  if(!pass){ fieldErr('lg-pass','Kata sandi wajib diisi.'); ok = false; }
  if(!ok) return;
  /* Server-first: kredensial diverifikasi di server pusat oleh backend */
  if(window.SirekSync && window.SirekSync.serverLogin){
    window.SirekSync.serverLogin(email, pass, otp).then(function(r){
      /* v1.12.0: server menuntut OTP → tampilkan kolom OTP (sekali), audit percobaan */
      if(r && r.need2fa){
        var w = document.getElementById('lg-otp-wrap');
        if(w){ w.style.display = 'block'; var o = document.getElementById('lg-otp'); if(o){ o.focus(); } }
        toast('Akun Anda memakai 2FA — masukkan kode OTP dari aplikasi authenticator.', 'info');
        audit('unknown','LOGIN_2FA_PERLU', email, 'Login dituntut OTP (2FA aktif)'); saveDB();
        return;
      }
      if(r && r.ok){ finishLogin(r.user, 'server'); return; }
      if(r && r.code === 'EMAIL_NOT_FOUND'){
        /* Akun hanya ada di perangkat ini (dibuat saat server mati / versi lama)
           → daftarkan ke server pusat memakai sandi yang baru diketik (khusus pelamar). */
        var lu = null;
        for(var i = 0; i < DB.users.length; i++){ if(DB.users[i].email.toLowerCase() === email){ lu = DB.users[i]; break; } }
        if(lu && lu.role === 'pelamar' && lu.pass === hashPass(pass)){
          var prof = DB.profiles[lu.id] || {};
          window.SirekSync.serverRegister({ id:lu.id, name:lu.name, email:email, phone:prof.phone || '', pass:pass, createdAt:lu.createdAt }).then(function(rr){
            if(rr && rr.ok){ finishLogin(lu, 'server'); toast('Selamat datang kembali, ' + lu.name.split(',')[0] + '.', 'ok'); }
            else {
              /* v2.0.1 FIX: 409 = email sudah ada di server tetapi tidak cocok
                 dengan sandi yang diketik. Pesan lama ("silakan masuk dengan
                 akun tersebut") membuat pengguna berputar pada loop yang sama
                 tanpa henti — sekarang diarahkan ke jalur perbaikan yang benar. */
              var m409 = (rr && rr.status === 409)
                ? 'Email sudah terdaftar di server, tetapi tidak cocok dengan kata sandi ini. Minta Superadmin mereset kata sandi Anda (menu Pengguna → Reset Kata Sandi).'
                : ((rr && rr.err) || 'Tidak dapat memverifikasi akun. Coba beberapa saat lagi.');
              toast(m409, 'err'); audit('unknown','LOGIN_GAGAL', email, (rr && rr.status === 409) ? 'Daftar-ulang ditolak: email sudah ada di server (409)' : 'Verifikasi akun gagal'); saveDB();
            }
          });
          return;
        }
        /* v2.0.5 FIX: bila tidak ada baris lokal, JANGAN mengatakan "Email
           tidak terdaftar." — server baru saja menyatakan sesi autentikasi
           TERBUKA tetapi baris users belum tertaut (auth_uid kosong, kasus
           akun impor data lama). Tampilkan pesan server yang akurat. */
        toast(lu ? 'Email atau kata sandi salah.' : (r.err || 'Email tidak terdaftar.'), 'err');
        audit('unknown','LOGIN_GAGAL', email, lu ? 'Sandi tidak cocok dengan akun lokal' : (r.err || 'Email tidak terdaftar di server')); saveDB();
        return;
      }
      if(r && r.err && !r.off){ toast(r.err, 'err'); audit('unknown','LOGIN_GAGAL', email, 'Percobaan login gagal'); saveDB(); return; }
      /* v2.0.1 FIX: server tak terjangkau atau konfigurasi kosong (r.off)
         → fallback cache lokal HANYA bila email memang ada di perangkat ini
         (mode offline yang sah). Bila tidak, tampilkan penyebab ASLINYA —
         tanpa ini semua kegagalan tampil sebagai "Email atau kata sandi
         salah." padahal sandi benar (SIREK_CONFIG kosong / Supabase tidak
         terjangkau dari jaringan pengguna). */
      if(r && r.off && r.err && !DB.users.some(function(x){ return (x.email||'').toLowerCase() === email.toLowerCase(); })){
        toast(r.err, 'err'); audit('unknown','LOGIN_GAGAL', email, 'Server tidak terjangkau / konfigurasi kosong: ' + r.err); saveDB(); return;
      }
      localLogin(email, pass); /* offline → verifikasi cache lokal */
    });
    return;
  }
  localLogin(email, pass);
}
function createAccount(payload, serverCreated){
  /* v1.6.0 KEAMANAN: serverCreated=true (registrasi sukses via /api/register) →
     baris lokal TANPA hash sandi. Sebelumnya baris ber-hash legacy DJB2 ikut
     di-push dan MENIMPA hash PBKDF2 yang baru dibuat server (hash lemah
     menggantikan hash kuat!). Baris tanpa pass hanya dipakai untuk render
     me() sebelum pull; sinkronisasi mengadopsi baris resmi dari server. */
  var u = {id:payload.id, name:payload.name, email:payload.email, role:'pelamar', roles:['pelamar'], active:true, createdAt:payload.createdAt};
  if(!serverCreated) u.pass = hashPass(payload.pass);
  DB.users.push(u);
  DB.profiles[u.id] = { nik:'', tempatLahir:'', tglLahir:'', gender:'', agama:'', statusNikah:'', tinggi:null, berat:null, alamat:'', domisili:'', phone:payload.phone, pendidikan:[], pengalaman:[], org:[] };
  DB.files[u.id] = {};
  audit(u.id,'REGISTER', payload.email, 'Registrasi akun pelamar baru');
  notify(u.id,'Selamat datang di SIREK','Lengkapi biodata dan unggah dokumen standar, lalu pilih lowongan yang tersedia.','ok','#/pelamar/biodata');
  DB.session = {userId:u.id, at:now(), activeRole:'pelamar'};
  saveDB();
  if(window.SirekSync && window.SirekSync.reconnect) window.SirekSync.reconnect(); /* tarik data dengan token pelamar */
  toast('Akun berhasil dibuat. Silakan lengkapi biodata.', 'ok');
  location.hash = '#/app';
}
function doRegister(e){
  e.preventDefault();
  clearErrs(e.target);
  var name = document.getElementById('rg-name').value.trim();
  var email = document.getElementById('rg-email').value.trim().toLowerCase();
  var phone = document.getElementById('rg-phone').value.trim();
  var pass = document.getElementById('rg-pass').value;
  var pass2 = document.getElementById('rg-pass2').value;
  var agree = document.getElementById('rg-agree').checked;
  var ok = true;
  if(name.length < 3){ fieldErr('rg-name','Nama minimal 3 karakter.'); ok = false; }
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ fieldErr('rg-email','Format email tidak valid.'); ok = false; }
  else if(DB.users.some(function(u){ return u.email.toLowerCase() === email; })){ fieldErr('rg-email','Email sudah terdaftar.'); ok = false; }
  if(phone.replace(/\D/g,'').length < 9){ fieldErr('rg-phone','Nomor WhatsApp tidak valid.'); ok = false; }
  if(pass.length < 8){ fieldErr('rg-pass','Kata sandi minimal 8 karakter.'); ok = false; }
  if(pass !== pass2){ fieldErr('rg-pass2','Konfirmasi sandi tidak sama.'); ok = false; }
  if(!agree){ document.getElementById('rg-agree-err').textContent = 'Anda harus menyetujui pernyataan.'; document.getElementById('rg-agree-err').classList.add('show'); ok = false; }
  if(!ok) return;
  var payload = { id:uid('u'), name:name, email:email, phone:phone, pass:pass, createdAt:now() };
  /* Server-first: akun dibuat di server pusat oleh backend (email duplikat ditolak 409) */
  if(window.SirekSync && window.SirekSync.serverRegister){
    window.SirekSync.serverRegister(payload).then(function(r){
      if(r && r.ok){ createAccount(payload, true); return; }
      if(r && r.err && !r.off){ toast(r.err, r.status === 409 ? 'err' : 'warn'); return; }
      createAccount(payload); /* offline → akun lokal dulu */
      if(window.SirekSync.queueOfflineRegister){
        window.SirekSync.queueOfflineRegister(payload); /* dicoba ulang otomatis saat server aktif */
        toast('Akun berhasil dibuat. Silakan lengkapi biodata.', 'ok');
      }
    });
    return;
  }
  createAccount(payload);
}
