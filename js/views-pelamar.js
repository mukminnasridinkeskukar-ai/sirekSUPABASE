/* ================= SIREK Views: Pelamar + shared (notifikasi, profil, dashboard dispatch) ================= */

/* ---------- Biodata helpers ---------- */
/* v1.3.18: pengganti indikator persentase kelengkapan (dihilangkan sesuai
   permintaan). Syarat pengisian biodata kini jelas: seluruh kolom bertanda *
   (wajib) terisi.
   v1.3.20: HEAL defensif — pendidikan non-array (null/string/objek) diperlakukan
   sebagai [] agar biodataReq tidak crash & pelamar tidak macet di 92% hanya
   karena data jsonb rusak/legacy. */
function normalizePendidikan(p){
  if(!p) return [];
  if(Array.isArray(p)) return p;
  try {
    if(typeof p === 'string') { var j = JSON.parse(p); return Array.isArray(j) ? j : []; }
  } catch(e){}
  return [];
}
function biodataReq(p){
  p = p || {};
  var req = [['nik','NIK'],['tempatLahir','Tempat Lahir'],['tglLahir','Tanggal Lahir'],['gender','Jenis Kelamin'],
    ['agama','Agama'],['statusNikah','Status Pernikahan'],['tinggi','Tinggi Badan'],['berat','Berat Badan'],
    ['alamat','Alamat KTP'],['domisili','Alamat Domisili'],['phone','No. WhatsApp']];
  var missing = req.filter(function(kv){
    var v = p[kv[0]];
    return v === undefined || v === null || v === '';
  }).map(function(kv){ return kv[1]; });
  var pend = normalizePendidikan(p.pendidikan);
  if(!pend.length) missing.push('Riwayat Pendidikan');
  /* v1.7.3: IPK bagian dari kelengkapan biodata — setiap baris dengan
     Institusi terisi wajib memuat IPK valid ≥ 3,00 (skala 4,00). Data lama
     tanpa IPK dihitung belum lengkap agar pelamar mengisinya sebelum melamar. */
  var pendNoIpk = pend.filter(function(r){
    return r && r.institusi && !(typeof r.ipk === 'number' && isFinite(r.ipk) && r.ipk >= 3 && r.ipk <= 4);
  });
  if(pendNoIpk.length) missing.push('IPK Riwayat Pendidikan');
  return { ok: missing.length === 0, missing: missing };
}
function docsStatus(uid_){
  var files = DB.files[uid_] || {};
  var needed = DOC_TYPES.filter(function(t){ return t.req || t.nakes; });
  var have = needed.filter(function(t){ return files[t.key]; }).length;
  return { have: have, total: needed.length, files: files };
}
function canApply(uid_, lo){
  var p = DB.profiles[uid_];
  var b = biodataReq(p || {});
  if(!b.ok){
    /* v1.3.20: pesan spesifik untuk Riwayat Pendidikan — beri tahu pelamar
       penyebab paling umum (Institusi kosong di salah satu baris) agar mereka
       tahu langkah konkrit yang harus diperbaiki, bukan sekadar "lengkapi".
       v1.7.3: pesan spesifik IPK di bawah 3,00 — persyaratan pengajuan. */
    if(b.missing.indexOf('IPK Riwayat Pendidikan') >= 0){
      return { ok:false, msg:'Maaf, pengajuan tidak dapat dilanjutkan karena IPK minimal yang dipersyaratkan adalah 3,00. Periksa menu Biodata — pastikan setiap Riwayat Pendidikan memuat IPK minimal 3,00 dari skala 4,00.', go:'#/pelamar/biodata' };
    }
    var msg = 'Lengkapi kolom wajib (*) biodata terlebih dahulu: ' + b.missing.join(', ') + '.';
    if(b.missing.indexOf('Riwayat Pendidikan') >= 0){
      msg = 'Riwayat Pendidikan belum tersimpan. Buka menu Biodata, pastikan minimal satu baris pendidikan memiliki Institusi terisi, lalu tekan Simpan. (Kolom Institusi wajib diisi — baris dengan Institusi kosong akan diabaikan.)';
    }
    return { ok:false, msg: msg, go:'#/pelamar/biodata' };
  }
  var st = docsStatus(uid_);
  var needReq = DOC_TYPES.filter(function(t){ return t.req || (t.nakes && lo.nakes) || (t.pkd && lo.jalur === JALUR_PKD); });
  var missingDoc = needReq.filter(function(t){ return !st.files[t.key]; });
  if(missingDoc.length) return { ok:false, msg:'Dokumen wajib belum lengkap: ' + missingDoc.map(function(t){return t.label;}).join(', '), go:'#/pelamar/dokumen' };
  return { ok:true };
}

/* ---------- Dashboard dispatch ---------- */
function dashboardView(){
  var u = me();
  refreshSanggah();
  /* v1.4.0: dashboard mengikuti role AKTIF (bukan hanya role utama) —
     pengguna multi-role melihat dashboard sesuai tampilan yang dipilih. */
  var r = activeRole();
  if(r === 'pelamar') return pelamarDashboard();
  if(r === 'operator') return operatorDashboard();
  if(r === 'penguji') return pengujiDashboard();
  if(r === 'wawancara') return wawancaraDashboard();
  if(r === 'kapdus') return kapdusDashboard();
  if(r === 'superadmin') return adminDashboard();
  return '';
}

/* ---------- Pelamar: Dashboard ---------- */
function pelamarDashboard(){
  var u = me();
  var p = DB.profiles[u.id] || {};
  var b = biodataReq(p);
  var st = docsStatus(u.id);
  var lams = myLamaran();
  var jam = new Date().getHours();
  var salam = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 19 ? 'Selamat sore' : 'Selamat malam';
  var html = '<div class="hero-card mb-24"><div class="hc-eyebrow">Periode Rekrutmen ' + esc(DB.settings.periode) + '</div>' +
    '<h2>' + salam + ', ' + esc(u.name.split(',')[0].split(' ')[0]) + '</h2>' +
    '<p>' + (lams.length ? 'Anda memiliki ' + lams.length + ' lamaran aktif. Pantau setiap tahapan seleksi Anda di bawah.' : 'Anda belum memiliki lamaran. Lengkapi biodata dan dokumen, lalu pilih lowongan yang tersedia.') + '</p>' +
    '<div class="hc-actions"><button class="btn btn-white" data-nav="#/pelamar/lowongan">' + I('brief') + ' Lihat Lowongan</button><button class="btn btn-white-out" data-nav="#/pelamar/lamaran">' + I('activity') + ' Status Lamaran</button></div></div>';
  html += '<div class="g4 mb-24">' +
    statCard('biodata', b.ok ? 'Lengkap' : 'Kurang', 'Biodata Wajib (*)', 'user', 'si-teal', '#/pelamar/biodata') +
    statCard('docs', st.have + '/' + st.total, 'Dokumen Terunggah', 'folder', 'si-em', '#/pelamar/dokumen') +
    statCard('lam', lams.length, 'Lamaran Aktif', 'activity', 'si-info', '#/pelamar/lamaran') +
    statCard('notifs', unreadCount(), 'Notifikasi Baru', 'bell', 'si-purple', '#/notifikasi') +
  '</div>';
  if(lams.length){
    html += '<div class="card mb-24"><div class="card-h"><div><h3 class="h-font">Progres Seleksi Anda</h3><div class="ch-desc">Lima tahapan rekrutmen — klik status lamaran untuk detail.</div></div>' +
      '<button class="btn btn-out btn-sm" data-nav="#/pelamar/lamaran">Detail ' + I('chevR') + '</button></div>' +
      '<div class="card-b">' + lams.map(function(l){ return lamaranMiniCard(l); }).join('<hr class="divider">') + '</div></div>';
  }
  html += '<div class="g2">';
  html += '<div class="card"><div class="card-h"><h3 class="h-font">Langkah Anda Selanjutnya</h3></div><div class="card-b">' + onboardingSteps(b, st) + '</div></div>';
  var notifs = DB.notifs.filter(function(n){ return n.userId === u.id; }).slice(-4).reverse();
  html += '<div class="card"><div class="card-h"><h3 class="h-font">Notifikasi Terbaru</h3><a class="small semi" href="#/notifikasi">Lihat semua</a></div>' +
    (notifs.length ? '<div>' + notifs.map(notifItemHTML).join('') + '</div>' : emptyState('bell','Belum ada notifikasi','Notifikasi tahapan seleksi akan muncul di sini.','')) + '</div>';
  html += '</div>';
  return html;
}
function statCard(id, val, lbl, icon, color, navTo){
  return '<a class="stat" href="' + navTo + '" style="text-decoration:none;color:inherit"><div class="stat-icon ' + color + '">' + I(icon) + '</div><div><div class="st-val">' + val + '</div><div class="st-lbl">' + esc(lbl) + '</div></div></a>';
}
function onboardingSteps(b, st){
  var steps = [];
  steps.push({ done: b.ok, t:'Lengkapi biodata', d: b.ok ? 'Kolom wajib (*) biodata sudah terisi.' : 'Kolom wajib (*) biodata belum terisi: ' + b.missing.join(', '), nav:'#/pelamar/biodata' });
  steps.push({ done: st.have === st.total, t:'Unggah dokumen standar', d: st.have === st.total ? 'Semua dokumen wajib terunggah.' : st.have + ' dari ' + st.total + ' dokumen wajib terunggah.', nav:'#/pelamar/dokumen' });
  var has = myLamaran().length > 0;
  steps.push({ done: has, t:'Pilih lowongan & ajukan lamaran', d: has ? 'Lamaran Anda sedang diproses.' : 'Belum ada lamaran — pilih lowongan aktif.', nav:'#/pelamar/lowongan' });
  return '<ul class="list-reset">' + steps.map(function(s){
    return '<li>' + I(s.done ? 'checkc' : 'alertc') + '<div style="flex:1"><b>' + esc(s.t) + '</b><div class="small muted">' + esc(s.d) + '</div></div>' +
      '<button class="btn btn-out btn-sm" data-nav="' + s.nav + '">' + (s.done ? 'Buka' : 'Kerjakan') + '</button></li>';
  }).join('') + '</ul>';
}
function lamaranMiniCard(l){
  var lo = lowonganOf(l);
  var idx = stageOf(l);
  var rej = l.berkas.status === 'ditolak' && (l.sanggah.status === 'terbuka' || l.sanggah.status === 'kadaluarsa') ? 0 : null;
  return '<div class="row-top wrap" style="gap:16px"><div class="flex-1" style="min-width:220px"><div class="row wrap"><b class="h-font">' + esc(lo ? lo.jabatan : '-') + '</b>' + jalurBadge(lo ? lo.jalur : '') + '<span class="mono tiny muted">' + l.id + '</span></div>' +
    '<div class="small muted mt-4">' + (l.berkas.status === 'ditolak' ? '<span style="color:var(--danger)">Berkas ditolak — ' + (l.sanggah.status === 'terbuka' ? 'sanggah terbuka' : 'final') + '</span>' : 'Tahap: <b>' + STAGES[idx].label + '</b>') + '</div></div>' +
    '<div class="hide-sm" style="flex:2">' + stepperHTML(rej === null ? idx : 0, rej) + '</div></div>';
}

/* ---------- Pelamar: Biodata ---------- */
function biodataView(){
  var u = me();
  var p = DB.profiles[u.id] || {};
  /* v1.3.20: HEAL defensif — pastikan pendidikan/pengalaman/org selalu array
     sebelum render. Menghindari crash & form kosong bila data jsonb di server
     rusak/legacy (null, string, objek). */
  if(!Array.isArray(p.pendidikan)) p.pendidikan = normalizePendidikan(p.pendidikan);
  if(!Array.isArray(p.pengalaman)) p.pengalaman = [];
  if(!Array.isArray(p.org)) p.org = [];
  var val = function(k){ return esc(p[k] || ''); };
  return pageHead('Biodata Pelamar', 'Data ini digunakan untuk verifikasi administrasi dan materi test. Pastikan sesuai dokumen resmi. Kolom bertanda <b class="semi">*</b> wajib diisi.') +
  '<form data-form="biodata" novalidate>' +
  '<div class="card mb-24"><div class="card-h"><h3 class="h-font">' + I('user') + ' Data Pribadi</h3><div class="badge b-gray">Sesuai KTP</div></div><div class="card-b">' +
    '<div class="form-grid">' +
      '<div class="field span2"><label>Nama Lengkap</label><input class="input" value="' + esc(u.name) + '" disabled><div class="f-hint">Sesuai pendaftaran akun — hubungi admin bila perlu perubahan.</div></div>' +
      '<div class="field"><label>NIK <span class="f-req">*</span></label><input class="input" id="b-nik" maxlength="16" placeholder="16 digit NIK" value="' + val('nik') + '"><div class="f-err" id="b-nik-err"></div></div>' +
      '<div class="field"><label>No. WhatsApp <span class="f-req">*</span></label><input class="input" id="b-phone" placeholder="08xx-xxxx-xxxx" value="' + val('phone') + '"><div class="f-err" id="b-phone-err"></div></div>' +
      '<div class="field"><label>Tempat Lahir <span class="f-req">*</span></label><input class="input" id="b-tmp" value="' + val('tempatLahir') + '"><div class="f-err" id="b-tmp-err"></div></div>' +
      '<div class="field"><label>Tanggal Lahir <span class="f-req">*</span></label><input class="input" id="b-tgl" type="date" value="' + val('tglLahir') + '"><div class="f-err" id="b-tgl-err"></div></div>' +
      '<div class="field"><label>Jenis Kelamin <span class="f-req">*</span></label><select class="select" id="b-gender"><option value="">— Pilih —</option><option value="L"' + (p.gender === 'L' ? ' selected' : '') + '>Laki-laki</option><option value="P"' + (p.gender === 'P' ? ' selected' : '') + '>Perempuan</option></select><div class="f-err" id="b-gender-err"></div></div>' +
      '<div class="field"><label>Agama <span class="f-req">*</span></label><select class="select" id="b-agama"><option value="">— Pilih —</option>' + ['Islam','Kristen','Katolik','Hindu','Buddha','Konghucu'].map(function(a){ return '<option' + (p.agama === a ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select><div class="f-err" id="b-agama-err"></div></div>' +
      '<div class="field"><label>Status Pernikahan <span class="f-req">*</span></label><select class="select" id="b-nikah"><option value="">— Pilih —</option>' + ['Belum Menikah','Menikah','Cerai'].map(function(a){ return '<option' + (p.statusNikah === a ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select><div class="f-err" id="b-nikah-err"></div></div>' +
      '<div class="field"><label>Tinggi (cm) <span class="f-req">*</span></label><input class="input" id="b-tinggi" type="number" min="100" max="220" value="' + (p.tinggi === undefined || p.tinggi === null ? '' : p.tinggi) + '"><div class="f-err" id="b-tinggi-err"></div></div>' +
      '<div class="field"><label>Berat (kg) <span class="f-req">*</span></label><input class="input" id="b-berat" type="number" min="30" max="200" value="' + (p.berat === undefined || p.berat === null ? '' : p.berat) + '"><div class="f-err" id="b-berat-err"></div></div>' +
      '<div class="field span2"><label>Alamat KTP <span class="f-req">*</span></label><textarea class="textarea" id="b-alamat" style="min-height:64px" placeholder="Alamat sesuai KTP">' + val('alamat') + '</textarea><div class="f-err" id="b-alamat-err"></div></div>' +
      '<div class="field span2"><label>Alamat Domisili <span class="f-req">*</span></label><textarea class="textarea" id="b-domisili" style="min-height:64px" placeholder="Alamat tempat tinggal saat ini">' + val('domisili') + '</textarea><div class="f-err" id="b-domisili-err"></div></div>' +
      /* v1.13.0 PENYIMPANAN PERMANEN — wilayah (§4B) & data profesional (§4D):
         tersimpan otomatis (autosave) + saat Simpan; kolom opsional. */
      '<div class="field"><label>Provinsi</label><input class="input" id="b-provinsi" maxlength="80" placeholder="contoh: Kalimantan Timur" value="' + val('provinsi') + '"></div>' +
      '<div class="field"><label>Kabupaten/Kota</label><input class="input" id="b-kabupaten" maxlength="80" placeholder="contoh: Kutai Kartanegara" value="' + val('kabupaten') + '"></div>' +
      '<div class="field"><label>Kecamatan</label><input class="input" id="b-kecamatan" maxlength="80" value="' + val('kecamatan') + '"></div>' +
      '<div class="field"><label>Kelurahan/Desa</label><input class="input" id="b-kelurahan" maxlength="80" value="' + val('kelurahan') + '"></div>' +
      '<div class="field"><label>Profesi (nakes)</label><input class="input" id="b-profesi" maxlength="80" placeholder="contoh: Perawat, Bidan, Analis" value="' + val('profesi') + '"></div>' +
      '<div class="field"><label>No. STR</label><input class="input" id="b-strno" maxlength="40" value="' + val('strNo') + '"></div>' +
      '<div class="field"><label>Masa Berlaku STR</label><input class="input" id="b-strexp" type="date" value="' + val('strExpired') + '"></div>' +
    '</div></div></div>' +
  '<div class="card mb-24"><div class="card-h"><h3 class="h-font">' + I('book') + ' Riwayat Pendidikan <span class="f-req">*</span></h3><button type="button" class="btn btn-out btn-sm" data-action="add-pendidikan">' + I('plus') + ' Tambah</button></div>' +
    '<div class="card-b" id="pend-container">' + pendRows(p.pendidikan||[]) + '<div class="f-err" id="b-pend-err"></div>' +
    /* v1.3.20: hint eksplisit — Institusi adalah kolom penentu (baris tanpa
       Institusi diabaikan saat simpan). Mencegah pelamar terkejut data
       Jurusan/Tahun Lulus yang mereka isi hilang karena Institusi dikosongkan. */
    '<div class="f-hint mt-8">' + I('info') + ' Setiap baris pendidikan <b>wajib memiliki Institusi dan IPK terisi</b> (IPK minimal 3,00 dari skala 4,00). Baris dengan Institusi kosong (meski Jurusan/Tahun Lulus/IPK terisi) akan diabaikan saat disimpan.</div>' +
    '</div></div>' +
  '<div class="card mb-24"><div class="card-h"><h3 class="h-font">' + I('brief') + ' Pengalaman Kerja (opsional)</h3><button type="button" class="btn btn-out btn-sm" data-action="add-pengalaman">' + I('plus') + ' Tambah</button></div>' +
    '<div class="card-b" id="peng-container">' + pengRows(p.pengalaman||[]) + '</div></div>' +
  '<div class="card mb-24"><div class="card-h"><h3 class="h-font">' + I('users') + ' Organisasi (opsional)</h3><button type="button" class="btn btn-out btn-sm" data-action="add-org">' + I('plus') + ' Tambah</button></div>' +
    '<div class="card-b" id="org-container">' + orgRows(p.org||[]) + '</div></div>' +
  '<div class="between wrap"><p class="small muted">' + I('info') + ' Data disimpan ke database pusat saat Anda menekan simpan — notifikasi sukses muncul setelah penyimpanan dikonfirmasi. Dapat diperbarui sampai berkas diverifikasi.</p>' +
    '<button class="btn btn-pri btn-lg" type="submit">' + I('save') + ' Simpan Biodata</button>' +
    /* v1.13.0 indikator status penyimpanan otomatis */
    '<span id="b-autosave-status" class="badge b-gray" style="margin-left:10px;vertical-align:middle">Autosave aktif</span></div>' +
  '</form>';
  /* v1.13.0 AUTOSAVE — pasang indikator & antrean otomatis pada form biodata */
  setTimeout(function(){ var f = document.querySelector('form[data-form="biodata"]'); if(f && window.SirekAutosave) window.SirekAutosave.attachBiodata(f); }, 0);
}
function pendRows(list){
  if(!list.length) list = [{}];
  return list.map(function(r){
    /* v1.7.3: Jenjang hanya D3–S3 (pilihan di bawah D3 dihilangkan sesuai
       ketentuan). Baris LAMA yang masih berjenjang di bawah D3 (data legacy
       yang tersimpan) tetap ditampilkan apa adanya sebagai opsi nonaktif —
       data TIDAK diubah diam-diam; pelamar memilih ulang saat menyimpan.
       Field "Status Pendidikan" DIGANTI menjadi IPK (Indeks Prestasi Kumulatif):
       input desimal koma/titik, skala 0,00–4,00, minimal 3,00. Nilai IPK lama
       (angka) ditampilkan berformat koma. */
    var LEGACY = ['SMA/SMK','SMK','SMA','Profesi','SLTA','SLTP','SD','D1','D2'];
    var jnj = r.jenjang || '';
    var legacy = LEGACY.indexOf(jnj) >= 0;
    var opts = (legacy ? ['SMA/SMK','Profesi','D3','D4','S1','S2','S3'] : ['D3','D4','S1','S2','S3']);
    var sel = opts.map(function(o){
      var cur = o === jnj || (!jnj && o === 'D3');
      return '<option' + (cur ? ' selected' : '') + (legacy && o !== jnj ? ' disabled' : '') + '>' + o + '</option>';
    }).join('');
    var ipkV = (r.ipk === 0 || r.ipk) ? String(r.ipk).replace('.', ',') : '';
    return '<div class="mini-card mb-8 pend-row form-grid" style="gap:0 14px"' + (r.status ? ' data-pend-status="' + esc(r.status) + '"' : '') + '>' +
      '<div class="field mb-8"><label>Jenjang Pendidikan</label><select class="select pd-jenjang">' + sel + '</select>' +
      (legacy ? '<div class="f-hint">' + I('info') + ' Jenjang lama ("' + esc(jnj) + '") tidak lagi tersedia — pilih ulang jenjang D3 ke atas untuk baris ini.</div>' : '') +
      '</div>' +
      '<div class="field mb-8"><label>Institusi</label><input class="input pd-inst" value="' + esc(r.institusi||'') + '" placeholder="Nama kampus/sekolah"></div>' +
      '<div class="field mb-8"><label>Jurusan</label><input class="input pd-jur" value="' + esc(r.jurusan||'') + '" placeholder="Bidang studi"></div>' +
      '<div class="field mb-8"><label>Tahun Masuk</label><input class="input pd-thnmasuk" type="number" min="1970" max="2030" value="' + (r.tahunMasuk||'') + '"></div>' +
      '<div class="field mb-8"><label>Tahun Lulus</label><input class="input pd-thn" type="number" min="1970" max="2030" value="' + (r.tahun||'') + '"></div>' +
      '<div class="field mb-8"><label>Nomor Ijazah</label><input class="input pd-ijazah" maxlength="60" value="' + esc(r.nomorIjazah||'') + '" placeholder="nomor pada ijazah"></div>' +
      '<div class="field mb-8"><label>IPK (Indeks Prestasi Kumulatif) <span class="f-req">*</span></label>' +
      '<input class="input pd-ipk" inputmode="decimal" autocomplete="off" placeholder="contoh: 3,50" value="' + esc(ipkV) + '">' +
      '<div class="f-hint">IPK minimal 3,00 dari skala 4,00. Tulis dengan koma atau titik — contoh: 3,25.</div></div>' +
      '<div style="grid-column:1/-1;text-align:right"><button type="button" class="btn btn-out-dan btn-sm" data-action="del-row">' + I('trash') + ' Hapus</button></div></div>';
  }).join('');
}
function pengRows(list){
  if(!list.length) return '<div class="small muted mb-8">Belum ada pengalaman kerja.</div>' + pengRow({});
  return list.map(pengRow).join('');
}
function pengRow(r){
  return '<div class="mini-card mb-8 peng-row form-grid" style="gap:0 14px">' +
    '<div class="field mb-8"><label>Posisi</label><input class="input pg-pos" value="' + esc(r.pos||'') + '"></div>' +
    '<div class="field mb-8"><label>Institusi</label><input class="input pg-inst" value="' + esc(r.inst||'') + '"></div>' +
    '<div class="field mb-8 span2"><label>Periode</label><input class="input pg-thn" value="' + esc(r.tahun||'') + '" placeholder="contoh: 2019 — 2025"></div>' +
    '<div style="grid-column:1/-1;text-align:right"><button type="button" class="btn btn-out-dan btn-sm" data-action="del-row">' + I('trash') + ' Hapus</button></div></div>';
}
function orgRows(list){
  if(!list.length) return '<div class="small muted mb-8">Belum ada riwayat organisasi.</div>' + orgRow({});
  return list.map(orgRow).join('');
}
function orgRow(r){
  return '<div class="mini-card mb-8 org-row form-grid" style="gap:0 14px">' +
    '<div class="field mb-8"><label>Nama Organisasi</label><input class="input or-nama" value="' + esc(r.nama||'') + '"></div>' +
    '<div class="field mb-8"><label>Posisi</label><input class="input or-pos" value="' + esc(r.pos||'') + '"></div>' +
    '<div class="field mb-8"><label>Periode</label><input class="input or-thn" value="' + esc(r.tahun||'') + '"></div>' +
    '<div style="grid-column:1/-1;text-align:right"><button type="button" class="btn btn-out-dan btn-sm" data-action="del-row">' + I('trash') + ' Hapus</button></div></div>';
}
function saveBiodata(e){
  e.preventDefault();
  var form = e.target;
  /* v1.9.4: guard dataset.busy DIHAPUS — sejak v1.9.2 handler submit global
     (08-boot) menyetel data-busy SEBELUM memanggil handler, sehingga cek ini
     selalu true → fungsi keluar tanpa melakukan apa pun → biodata PELAMAR
     tidak pernah tersimpan dari formulir (regresi senyap v1.9.2/v1.9.3).
     Double-submit kini dicegah penuh oleh guard global; guard asinkron milik
     fungsi ini (busy saat flush server, lepas di selesai()) tetap berlaku. */
  var u = me();
  var g = function(id){ return document.getElementById(id); };
  var v = {
    nik: g('b-nik').value.trim(),
    phone: g('b-phone').value.trim(),
    tempatLahir: g('b-tmp').value.trim(),
    tglLahir: g('b-tgl').value,
    gender: g('b-gender').value,
    agama: g('b-agama').value,
    statusNikah: g('b-nikah').value,
    tinggi: g('b-tinggi').value,
    berat: g('b-berat').value,
    alamat: g('b-alamat').value.trim(),
    domisili: g('b-domisili').value.trim(),
    provinsi: (g('b-provinsi') || {}).value ? g('b-provinsi').value.trim() : '',
    kabupaten: (g('b-kabupaten') || {}).value ? g('b-kabupaten').value.trim() : '',
    kecamatan: (g('b-kecamatan') || {}).value ? g('b-kecamatan').value.trim() : '',
    kelurahan: (g('b-kelurahan') || {}).value ? g('b-kelurahan').value.trim() : '',
    profesi: (g('b-profesi') || {}).value ? g('b-profesi').value.trim() : '',
    strNo: (g('b-strno') || {}).value ? g('b-strno').value.trim() : '',
    strExpired: (g('b-strexp') || {}).value || ''
  };
  /* v1.3.18: validasi menyeluruh — SEMUA kolom bertanda * wajib (sebelumnya
     hanya NIK & NoWA yang divalidasi, sisanya lolos kosong). */
  var ok = true; clearErrs(form);
  if(!/^\d{16}$/.test(v.nik)){ fieldErr('b-nik','NIK harus 16 digit angka.'); ok = false; }
  if(v.phone.replace(/\D/g,'').length < 9){ fieldErr('b-phone','Nomor WhatsApp tidak valid.'); ok = false; }
  if(!v.tempatLahir){ fieldErr('b-tmp','Tempat lahir wajib diisi.'); ok = false; }
  if(!v.tglLahir){ fieldErr('b-tgl','Tanggal lahir wajib diisi.'); ok = false; }
  if(!v.gender){ fieldErr('b-gender','Pilih jenis kelamin.'); ok = false; }
  if(!v.agama){ fieldErr('b-agama','Pilih agama.'); ok = false; }
  if(!v.statusNikah){ fieldErr('b-nikah','Pilih status pernikahan.'); ok = false; }
  var tg = Number(v.tinggi);
  if(!v.tinggi || !tg || tg < 100 || tg > 220){ fieldErr('b-tinggi','Tinggi badan wajib diisi (100–220 cm).'); ok = false; }
  var br = Number(v.berat);
  if(!v.berat || !br || br < 30 || br > 200){ fieldErr('b-berat','Berat badan wajib diisi (30–200 kg).'); ok = false; }
  if(!v.alamat){ fieldErr('b-alamat','Alamat KTP wajib diisi.'); ok = false; }
  if(!v.domisili){ fieldErr('b-domisili','Alamat domisili wajib diisi.'); ok = false; }
  /* v1.3.20: VALIDASI BARIS-PER-BARIS — sebelumnya baris dengan Institusi
     kosong dibuang DIAM-DIAM (meskipun Jurusan/Tahun Lulus terisi). Akibatnya
     pelamar bisa saja mengisi Jurusan & Tahun Lulus pada baris baru, lalu
     terkejut saat data tidak tersimpan dan kelengkapan biodata mereka jatuh
     dari 100% ke 92% (Riwayat Pendidikan dianggap hilang) saat mau melamar.
     Kini: jika ada baris dengan Jurusan/Tahun Lulus terisi TAPI Institusi
     kosong, tampilkan error eksplisit agar pelamar tahu persis baris mana
     yang harus dilengkapi — bukan drop diam-diam. */
  var pend = [];
  var pendRowsErrs = [];
  var rows = document.querySelectorAll('.pend-row');
  /* v1.7.3: IPK — parser & ketentuan yang IDENTIK dengan server (api/_lib.js):
     koma/titik desimal diterima, skala 0,00–4,00, minimal 3,00. Baris dengan
     IPK di bawah 3,00 TIDAK dapat disimpan maupun diajukan. */
  var IPK_MIN = 3;
  var IPK_MSG_MIN = 'Maaf, pengajuan tidak dapat dilanjutkan karena IPK minimal yang dipersyaratkan adalah 3,00.';
  function ipkParse(v){
    if(v === null || v === undefined || String(v).trim() === '') return {ok:false, reason:'kosong'};
    var s = String(v).trim().replace(/\s/g,'');
    if(!/^\d+(?:[.,]\d+)?$/.test(s) || (s.match(/[.,]/g)||[]).length > 1) return {ok:false, reason:'format'};
    var n = Number(s.replace(',','.'));
    if(!isFinite(n)) return {ok:false, reason:'format'};
    if(n < 0) return {ok:false, reason:'negatif'};
    if(n > 4) return {ok:false, reason:'maks'};
    return {ok:true, value:Math.round(n*100)/100};
  }
  rows.forEach(function(row, idx){
    var inst  = (row.querySelector('.pd-inst')  || {}).value || '';
    var jur   = (row.querySelector('.pd-jur')   || {}).value || '';
    var thn   = (row.querySelector('.pd-thn')   || {}).value || '';
    var jnj   = (row.querySelector('.pd-jenjang') || {}).value || '';
    var ipkS  = (row.querySelector('.pd-ipk')   || {}).value || '';
    var thnM  = (row.querySelector('.pd-thnmasuk') || {}).value || ''; /* v1.13.0 */
    var noIj  = (row.querySelector('.pd-ijazah') || {}).value || ''; /* v1.13.0 */
    inst = inst.trim(); jur = jur.trim(); thn = thn.trim();
    var thnNum = Number(thn);
    /* Tahun Lulus divalidasi bila diisi: harus angka 4-digit yang masuk akal. */
    if(thn && (!/^\d{4}$/.test(thn) || thnNum < 1970 || thnNum > 2030)){
      pendRowsErrs.push('Baris pendidikan #' + (idx+1) + ': Tahun Lulus harus 4-digit antara 1970-2030.');
      ok = false;
    }
    if(inst){
      /* Baris lengkap — validasi IPK lalu simpan (v1.7.3). */
      var ipk = ipkParse(ipkS);
      if(!ipk.ok){
        if(ipk.reason === 'kosong') pendRowsErrs.push('Baris pendidikan #' + (idx+1) + ': IPK wajib diisi (IPK minimal 3,00 dari skala 4,00).');
        else if(ipk.reason === 'negatif') pendRowsErrs.push('Baris pendidikan #' + (idx+1) + ': IPK tidak boleh negatif — isi nilai antara 0,00 sampai 4,00.');
        else if(ipk.reason === 'maks') pendRowsErrs.push('Baris pendidikan #' + (idx+1) + ': IPK tidak boleh lebih dari 4,00 — isi nilai antara 0,00 sampai 4,00.');
        else pendRowsErrs.push('Baris pendidikan #' + (idx+1) + ': Format IPK tidak valid — contoh penulisan yang benar: 3,25 (skala 0,00–4,00).');
        ok = false;
      } else if(ipk.value < IPK_MIN){
        pendRowsErrs.push('Baris pendidikan #' + (idx+1) + ': ' + IPK_MSG_MIN);
        ok = false;
      }
      /* v1.5.0→v1.7.3: nilai status baris lama (lulus/proses) DIPERTAHANKAN —
         field kini diganti IPK; data lama tidak dihapus. */
      var stLama = row.dataset ? row.dataset.pendStatus : null;
      var rec = {jenjang:jnj, institusi:inst, jurusan:jur, tahun:thnNum||null, ipk:ipk.ok ? ipk.value : null};
      /* v1.13.0 (§4C): tahun masuk & nomor ijazah — opsional, ikut jsonb */
      var thnMNum = Number(String(thnM||'').trim());
      if(String(thnM||'').trim() && /^\d{4}$/.test(String(thnM||'').trim()) && thnMNum >= 1970 && thnMNum <= 2030) rec.tahunMasuk = thnMNum;
      if(String(noIj||'').trim()) rec.nomorIjazah = String(noIj).trim();
      if(stLama) rec.status = stLama;
      pend.push(rec);
    } else if(jur || thn || ipkS.trim()){
      /* Baris dengan Jurusan/Tahun/IPK terisi TAPI Institusi kosong →
         TOLAK simpan (jangan drop diam-diam). */
      pendRowsErrs.push('Baris pendidikan #' + (idx+1) + ': Institusi wajib diisi. Baris dengan Institusi kosong akan diabaikan — mohon lengkapi atau hapus baris ini.');
      ok = false;
    }
    /* Baris kosong total (tidak ada Institusi/Jurusan/Tahun/IPK) → skip diam-diam,
       ini OK (baris baru yang belum diisi). */
  });
  if(pendRowsErrs.length){
    fieldErr('b-pend', pendRowsErrs.join(' '));
  }
  if(!pend.length && ok){
    fieldErr('b-pend','Minimal satu riwayat pendidikan dengan Institusi terisi wajib diisi.');
    ok = false;
  }
  if(!ok){
    /* v1.9.4: form DITOLAK di frontend — tidak pernah sampai ke server, maka
       lepas flag busy milik guard global seketika (bila masih dipasang) agar
       percobaan perbaikan berikutnya tidak tertelan 4 dtk. */
    try { form.removeAttribute('data-busy'); } catch (e0) {}
    toast('Lengkapi kolom wajib (*) yang ditandai.', 'err');
    return;
  }
  /* Validasi lolos → simpan dengan identitas pengguna yang sedang login
     (me().id dari sesi server — BUKAN ID acak/statis). */
  var p = DB.profiles[u.id] = DB.profiles[u.id] || {};
  p.nik = v.nik; p.phone = v.phone;
  p.tempatLahir = v.tempatLahir; p.tglLahir = v.tglLahir;
  p.gender = v.gender; p.agama = v.agama; p.statusNikah = v.statusNikah;
  p.tinggi = tg; p.berat = br;
  p.alamat = v.alamat; p.domisili = v.domisili;
  p.provinsi = v.provinsi; p.kabupaten = v.kabupaten; p.kecamatan = v.kecamatan; p.kelurahan = v.kelurahan;
  p.profesi = v.profesi; p.strNo = v.strNo; p.strExpired = v.strExpired;
  p.pendidikan = pend;
  p.pengalaman = [];
  document.querySelectorAll('.peng-row').forEach(function(row){
    var pos = row.querySelector('.pg-pos').value.trim();
    if(pos) p.pengalaman.push({pos:pos, inst:row.querySelector('.pg-inst').value.trim(), tahun:row.querySelector('.pg-thn').value.trim()});
  });
  p.org = [];
  document.querySelectorAll('.org-row').forEach(function(row){
    var n = row.querySelector('.or-nama').value.trim();
    if(n) p.org.push({nama:n, pos:row.querySelector('.or-pos').value.trim(), tahun:row.querySelector('.or-thn').value.trim()});
  });
  audit(u.id,'UPDATE_BIODATA', u.email, 'Biodata disimpan (kolom wajib terisi)');
  saveDB();
  /* v1.3.18: NOTIFIKASI JUJUR — sukses hanya SETELAH database pusat
     mengonfirmasi push, lalu data ditarik ulang untuk verifikasi akhir.
     Gagal → toast dengan alasan; baris tetap pending (tidak dibuang diam-diam). */
  form.dataset.busy = '1';
  var btn = form.querySelector('button[type="submit"]');
  if(btn) btn.disabled = true;
  var selesai = function(){ form.dataset.busy = ''; if(btn) btn.disabled = false; if(window.SirekAutosave) window.SirekAutosave.clearDirty(); render(); };
  SirekSync.flush().then(function(tersimpan){
    if(!tersimpan){
      toast('Biodata BELUM tersimpan — ' + (SirekSync.status.lastError || 'koneksi ke database bermasalah') + '. Periksa koneksi internet, lalu tekan Simpan lagi.', 'err');
      selesai();
      return;
    }
    return SirekSync.pullNow({silent:true}).then(function(){
      var cek = DB.profiles[u.id] || {};
      /* v1.3.20: VERIFIKASI MENYELURUH — sebelumnya hanya cek.nik & cek.phone.
         Jika server mengembalikan data lama (mis. push gagal diam-diam, atau
         replica lag), pendidikan bisa hilang tanpa pelamar sadar — toast
         "tersimpan" tetap muncul, tapi saat melamar kelengkapan turun ke 92%.
         Kini verifikasi juga memeriksa pendidikan: jumlah baris & institusi
         pertama harus cocok. Jika tidak cocok → tampilkan peringatan jujur
         (bukan sukses palsu) dan sarankan muat ulang. */
      var cekPend = normalizePendidikan(cek.pendidikan);
      var nikMatch    = cek.nik   === v.nik;
      var phoneMatch  = cek.phone === v.phone;
      var pendLenMatch = cekPend.length === pend.length;
      var pendInstMatch = pendLenMatch && (pend.length === 0 || cekPend[0].institusi === pend[0].institusi);
      if(nikMatch && phoneMatch && pendLenMatch && pendInstMatch){
        toast('Biodata tersimpan di database (' + pend.length + ' riwayat pendidikan).', 'ok');
      } else if(nikMatch && phoneMatch && !pendLenMatch){
        toast('Biodata tersimpan sebagian — Riwayat Pendidikan belum terbaca kembali dari server. Mohon MUAT ULANG halaman dan tekan Simpan lagi sebelum melamar.', 'warn');
      } else if(nikMatch && phoneMatch){
        toast('Biodata terkirim, namun isi Riwayat Pendidikan belum terbaca kembali. Mohon muat ulang halaman untuk memastikan.', 'warn');
      } else {
        toast('Biodata terkirim ke server, namun belum terbaca kembali — muat ulang halaman untuk memastikan.', 'warn');
      }
      selesai();
    });
  }).catch(function(err){
    toast('Biodata BELUM tersimpan — ' + String(err && err.message || err) + '.', 'err');
    selesai();
  });
}

/* ---------- Pelamar: Dokumen ---------- */
/* Status satu dokumen: menggabungkan ada/tidaknya unggahan pelamar dengan hasil
   verifikasi operator pada lamaran milik pelamar (AUDIT v1.3.15). */
function docStatusBadge(k, lams, files){
  if(!files[k]) return '<span class="badge b-gray">Belum diunggah</span>';
  var sts = lams.map(function(l){ return (l.berkas.docs && l.berkas.docs[k] || {}).status; }).filter(Boolean);
  if(sts.indexOf('valid') >= 0) return '<span class="badge b-em">Valid</span>';
  if(sts.indexOf('perlu_perbaikan') >= 0) return '<span class="badge b-dan">Perlu Perbaikan</span>';
  return '<span class="badge b-info">Terunggah</span>';
}
function tplExt(name){
  var m = /\.([a-z0-9]{2,4})$/i.exec(name || '');
  return m ? m[1].toUpperCase() : 'PDF';
}
/* v1.7.2: KONDISI JUJUR NOTIFIKASI TEMPLATE (akar keluhan "template belum
   diunggah panitia" padahal superadmin sudah mengunggah). Pesan tunggal
   (tanpa duplikat string) dan pembedaan eksplisit antara:
   1) template memang belum diunggah (baris tidak ada di server pusat),
   2) template terdaftar (metadata tiba dari pull) → badge Tersedia + tombol Unduh,
   3) GAGAL MENGAMBIL DATA dari server pusat (sinkronisasi error) — kondisi ini
      TIDAK BOLEH diklaim "belum diunggah"; tampil pesan kegagalan + tombol
      Muat Ulang Data,
   4) terdaftar tetapi berkas tidak tersedia di pusat (unduh 404) — pesan
      tersendiri pada unduhTemplate().
   Sumber data tetap database pusat (tanpa localStorage): status error dibaca
   dari state sinkronisasi SirekSync (hasil pull /api/sync terakhir). */
var TPL_MSG_WAIT = 'Template belum diunggah panitia.';
/* v1.8.1: urutan tampil slot template di menu Dokumen — dua template Jalur
   Penugasan Khusus Daerah di atas, Surat Pernyataan Keaslian Dokumen &
   Bersedia Ditempatkan ('sp') di PALING BAWAH. */
var TPL_ORDER = ['pkd-sedia', 'pkd-kontrak', 'sp'];
/* v1.8.1: badge "berkas template kosong di pusat" — metadata terdaftar tetapi
   data berkasnya hilang/tidak sah di server (kasus produksi: pkd-sedia 404).
   Tampil TANPA tombol unduh agar pengguna tidak menekan tombol yang pasti gagal;
   kartu panitia menandai baris yang sama agar diunggah ulang. */
function tplNoFileBadge(){
  return '<span class="badge b-dan">' + I('alert') + ' Berkas template tidak tersedia di pusat — panitia perlu mengunggah ulang</span>';
}
var TPL_MSG_UNCERTAIN = 'Status template tidak dapat dipastikan — data terakhir dari server pusat gagal diambil.';
function tplSyncError(){
  var st = (window.SirekSync && window.SirekSync.status) || {};
  return st.status === 'error' ? String(st.lastError || '') : '';
}
function tplBadge(){
  return '<span class="badge b-gray">' + (tplSyncError() ? 'Tidak dapat diperiksa' : 'Menunggu panitia') + '</span>';
}
function tplWaitSpan(){
  return '<span class="tiny muted" style="align-self:center">' + (tplSyncError() ? TPL_MSG_UNCERTAIN : TPL_MSG_WAIT) + '</span>';
}
/* Callout kegagalan sinkronisasi (hanya saat pull terakhir benar-benar error) */
function tplSyncErrorCallout(){
  var err = tplSyncError();
  if(!err) return '';
  return '<div class="callout warn mt-8">' + I('alert') + '<div><b>Gagal mengambil data template dari server pusat.</b> ' +
    'Template mungkin SUDAH diunggah panitia — status di bawah belum pasti. Pesan teknis: <span class="mono tiny">' + esc(err.slice(0, 160)) + '</span>. ' +
    'Coba muat ulang data; bila tetap gagal, periksa koneksi internet lalu muat ulang halaman.</div>' +
    '<button class="btn btn-out btn-sm mt-8" data-action="tpl-refresh">' + I('refresh') + ' Muat Ulang Data</button></div>';
}
function dokumenView(){
  var u = me();
  var files = DB.files[u.id] || {};
  var lams = myLamaran().slice().sort(function(a,b){ return (b.createdAt||0) - (a.createdAt||0); });
  var verNotes = {};
  lams.forEach(function(l){
    Object.keys(l.berkas.docs||{}).forEach(function(k){
      var d = l.berkas.docs[k];
      if(d.status === 'perlu_perbaikan' && d.note) verNotes[k] = d.note;
    });
  });
  /* AUDIT v1.3.15: relevansi PKD dihitung dari lamaran MILIK pelamar ini saja —
     sebelumnya global (DB.lamaran), sehingga lamaran PKD pelamar lain membuat
     dokumen/template PKD tampil sebagai relevan untuk semua pengguna. */
  var punyaPkD = lams.some(function(l){ var lo2 = lowonganOf(l); return lo2 && lo2.jalur === JALUR_PKD; });
  /* AUDIT v1.3.15: dokumen wajib aktual = standar (req) + STR bila formasi Nakes
     + dokumen khusus PKD bila melamar jalur Penugasan Khusus Daerah. */
  var wajib = DOC_TYPES.filter(function(t){
    return t.req || (t.nakes && lams.some(function(l){ var lo2 = lowonganOf(l); return lo2 && lo2.nakes; })) || (t.pkd && punyaPkD);
  });
  var kurang = wajib.filter(function(t){ return !files[t.key]; });
  var html = pageHead('Dokumen Standar', 'Unggah dokumen sesuai ketentuan resmi: <b>Dokumen persyaratan wajib PDF, ukuran 100\u2013250 KB</b> · <b>Foto pelamar wajib JPG/JPEG/PNG, ukuran 300\u2013500 KB</b>. Berkas di luar ketentuan ditolak sistem (divalidasi di browser dan server).');
  html += '<div class="callout info mb-16">' + I('info') + '<div>Dokumen yang sudah diverifikasi oleh Operator Berkas akan berstatus <b>Valid</b>. Jika berstatus <b>Perlu Perbaikan</b>, unggah ulang sesuai catatan operator.</div></div>';

  /* ===== BAGIAN SYARAT TAMBAHAN (AUDIT v1.3.15) ===== */
  html += '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Syarat Tambahan</h3><div class="ch-desc">Persyaratan dokumen &amp; ketentuan khusus untuk lowongan yang Anda pilih. Pada daftar dokumen di bawah, tanda <span class="f-req">*</span> menandai dokumen wajib; sisanya opsional.</div></div><div class="card-b">' +
    '<div class="between wrap mb-8"><b class="small h-font">Kelengkapan Dokumen Wajib</b><span class="badge ' + (kurang.length ? 'b-dan' : 'b-em') + '">' + (wajib.length - kurang.length) + '/' + wajib.length + ' Terunggah</span></div>' +
    (kurang.length
      ? '<div class="callout warn">' + I('alert') + '<div><b>' + kurang.length + ' dokumen wajib belum terunggah:</b> ' + kurang.map(function(t){ return esc(t.label); }).join('; ') + '. Lengkapi pada daftar dokumen di bawah sebelum tahap Seleksi Berkas.</div></div>'
      : '<div class="callout ok">' + I('check') + '<div><b>Semua dokumen wajib telah terunggah.</b>' + (Object.keys(verNotes).length ? ' Perhatikan catatan verifikator pada dokumen berstatus Perlu Perbaikan.' : '') + '</div></div>');
  if(!lams.length){
    html += '<div class="small muted mt-8">Anda belum memilih lowongan. Dokumen standar wajib berlaku untuk semua lowongan; syarat tambahan jalur — contoh STR untuk formasi Named &amp; Nakes atau dokumen khusus Penugasan Khusus Daerah — akan tampil di bagian ini setelah Anda mendaftar lowongan.</div>';
  } else {
    html += lams.map(function(l){
      var lo = lowonganOf(l);
      if(!lo) return '';
      var stg = STAGES[stageOf(l)];
      var pkd = lo.jalur === JALUR_PKD;
      var items = [];
      if(lo.nakes) items.push('<b>STR aktif (wajib — formasi Named &amp; Nakes)</b> ' + docStatusBadge('str', lams, files));
      if(lo.certs && lo.certs.indexOf('btcls') >= 0) items.push('Formasi mewajibkan <b>sertifikasi BTCLS</b> — cantumkan pada CV dan unggah sertifikatnya sebagai berkas tambahan.');
      if(lo.certs && lo.certs.indexOf('kkmn') >= 0) items.push('Formasi mewajibkan <b>sertifikasi KKMN/PPGDON</b> — cantumkan pada CV dan unggah sertifikatnya sebagai berkas tambahan.');
      if(pkd) DOC_TYPES.filter(function(t){ return t.pkd; }).forEach(function(t){
        items.push('<b>' + esc(t.label) + ' (wajib — jalur Penugasan Khusus Daerah)</b> ' + docStatusBadge(t.key, lams, files) + ' <span class="tiny muted">— template di bagian Dokumen Template di bawah</span>');
      });
      (lo.syarat || '').split('\n').filter(Boolean).forEach(function(s){
        items.push('Ketentuan lowongan: ' + esc(s));
      });
      return '<div class="doc-item mt-8"><div class="doc-ico">' + I('brief') + '</div>' +
        '<div class="doc-info"><div class="doc-name">' + esc(lo.jabatan) + ' <span class="mono tiny muted">' + esc(lo.kode) + '</span></div>' +
        '<div class="doc-meta">' + jalurBadge(lo.jalur) + (lo.unit ? ' · ' + esc(lo.unit) : '') + ' · Tahap: <b>' + (stg ? stg.label : esc(l.stage)) + '</b> · Batas lamaran: ' + fmtDate(lo.deadline) + '</div>' +
        (items.length
          ? '<ul class="list-reset small mt-8">' + items.map(function(x){ return '<li>' + I('check') + '<span>' + x + '</span></li>'; }).join('') + '</ul>'
          : '<div class="small muted mt-8">Tidak ada syarat tambahan di luar dokumen standar.</div>') +
        '</div></div>';
    }).join('');
  }
  html += '</div></div>';

  /* ===== BAGIAN DOKUMEN TEMPLATE (AUDIT v1.3.15) =====
     Hanya template yang relevan dengan lowongan pelamar yang ditampilkan. */
  var tplTypes = TPL_ORDER.map(function(k){ return DOC_TYPES.find(function(t){ return t.key === k; }); })
    .filter(function(t){ return t && t.tpl && (!t.pkd || punyaPkD); });
  html += '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Dokumen Template</h3><div class="ch-desc">Template resmi yang diunggah panitia. Unduh, cetak, isi &amp; tandatangani (lengkapi materai bila disyaratkan), lalu unggah hasil pindainya pada daftar dokumen di bawah.</div></div><div class="card-b">' +
    (tplTypes.length ? tplTypes.map(function(t){
      var tpl = (DB.templates || {})[t.key];
      return '<div class="doc-item"><div class="doc-ico">' + I('file') + '</div>' +
        '<div class="doc-info"><div class="doc-name">' + esc(tpl ? tpl.name : t.label) + '</div>' +
        '<div class="doc-meta">' + (tpl ? 'Format: ' + tplExt(tpl.name) + (tpl.size ? ' · ' + (tpl.size/1024).toFixed(0) + ' KB' : '') + ' · Diunggah panitia ' + fmtDate(tpl.uploadedAt) : 'Fungsi: ' + esc(t.label) + ' — menunggu unggahan panitia') + '</div>' +
        '<div class="doc-meta tiny">' + (t.pkd ? 'Khusus jalur Penugasan Khusus Daerah · ' : '') + 'setelah diisi &amp; ditandatangani, unggah sebagai dokumen <b>' + esc(t.label) + '</b></div></div>' +
        (tpl ? (tpl.hasFile === false
          ? tplNoFileBadge()
          : '<span class="badge b-em">Tersedia</span><button class="btn btn-ghost btn-sm" data-action="dl-template" data-k="' + t.key + '">' + I('download') + ' Unduh Template</button>')
        : tplBadge()) +
      '</div>';
    }).join('') : '<div class="small muted">Belum ada dokumen template yang diperlukan untuk lowongan yang Anda pilih. Template resmi hanya tampil di sini bila lowongan Anda memerlukannya.</div>') +
    tplSyncErrorCallout() +
    '</div></div>';

  html += DOC_TYPES.map(function(t){
    var f = files[t.key];
    var tpl = t.tpl ? (DB.templates || {})[t.key] : null;
    var isReq = t.req || t.nakes || (t.pkd && punyaPkD);
    var isImg = f && /^image\//.test(f.type);
    return '<div class="doc-item">' +
      '<div class="doc-ico">' + I(isImg ? 'eye' : 'file') + '</div>' +
      '<div class="doc-info"><div class="doc-name">' + t.label + ' ' + (t.pkd ? '<span class="badge b-info">' + I('file') + ' Jalur PKD</span>' : (isReq ? '<span class="f-req">*</span>' : '')) + '</div>' +
      '<div class="doc-meta">' + (f ? esc(f.name) + ' · ' + (f.size/1024).toFixed(0) + ' KB · ' + fmtDate(f.uploadedAt) : 'Belum diunggah' + (t.pkd ? (punyaPkD ? ' — wajib (jalur Penugasan Khusus Daerah)' : ' — wajib bila melamar jalur Penugasan Khusus Daerah') : (isReq ? ' — wajib' : ' — opsional'))) + '</div>' +
      /* v1.13.1: keterangan ketentuan upload per kolom + indikator validasi */
      '<div class="doc-meta tiny">' + (t.key === 'foto'
        ? 'Ketentuan: <b>Format JPG/JPEG/PNG · Ukuran 300\u2013500 KB</b>'
        : 'Ketentuan: <b>Format PDF · Ukuran 100\u2013250 KB</b>') + '</div>' +
      '<div class="doc-meta" data-doc-val="' + t.key + '">' + (f ? '<span class="badge b-em">' + I('check') + ' Valid \u2014 ' + esc(f.name) + ' \u00b7 ' + (f.size/1024).toFixed(0) + ' KB</span>' : '') + '</div>' +
      (verNotes[t.key] ? '<div class="doc-note">' + I('alert') + ' Catatan verifikator: ' + esc(verNotes[t.key]) + '</div>' : '') + '</div>' +
      /* v1.8.0: thumbnail on-demand (data-fid → SirekSync.hydrateDocThumbs);
         berkas legacy ber-data lokal tetap tampil langsung */
      (isImg && f ? (f.data ? '<img class="doc-thumb" src="' + f.data + '" alt="' + esc(t.label) + '">' : (f.id != null ? '<img class="doc-thumb" data-fid="' + esc(f.id) + '" data-at="' + esc(f.uploadedAt || '') + '" alt="' + esc(t.label) + '">' : '')) : '') +
      (f ? '<span class="badge b-em">Terunggah</span>' : '<span class="badge b-gray">Kosong</span>') +
      '<label class="btn btn-out btn-sm" style="cursor:pointer">' + I('upload') + ' ' + (f ? 'Unggah Ulang' : 'Unggah') + '<input type="file" ' + (t.key === 'foto' ? 'accept=".jpg,.jpeg,.png,image/jpeg,image/png"' : 'accept=".pdf,application/pdf"') + ' style="display:none" data-doc-upload="' + t.key + '"></label>' +
      (t.tpl ? (tpl ? (tpl.hasFile === false
          ? '<span class="badge b-dan">Berkas template kosong di pusat</span>'
          : '<button class="btn btn-ghost btn-sm" data-action="dl-template" data-k="' + t.key + '">' + I('download') + ' Unduh Template</button>')
        : tplWaitSpan()) : '') +
      (f ? '<button class="btn btn-ghost btn-sm" data-action="view-doc" data-k="' + t.key + '">' + I('eye') + ' Pratinjau</button>' +
           '<button class="btn btn-out-dan btn-sm" data-action="del-doc" data-k="' + t.key + '">' + I('trash') + '</button>' : '') +
    '</div>';
  }).join('');
  return html;
}
/* Unduh template dokumen (diunggah superadmin) — PKD.
   v1.7.1 AKAR PERBAIKAN "tombol Unduh Template tidak berfungsi": sebelumnya
   unduhan 100% bergantung pada payload berkas (templates.data ±2,7 MB base64)
   yang ikut polling /api/sync tiap 30 detik. Bila payload itu gagal/terputus
   (rate limit, respons melewati batas ukuran respons serverless, jaringan
   transien), template TETAP tampil di menu Dokumen (metadata lengkap) tetapi
   klik Unduh menghasilkan toast gagal / berkas korup — unduhan tidak pernah
   menyentuh server.
   KINI: klik Unduh Template mengambil berkas ASLI langsung dari database
   pusat via GET /api/template?key=… (same-origin, token wajib, tamu ditolak)
   — nama & ekstensi dokumen dijaga oleh Content-Disposition dari server,
   identik di desktop/laptop/Android/iPhone/tablet, dan setiap unduhan
   tercatat audit server-side (UNDUH_TEMPLATE).
   Fallback lokal (dekode data-URL base64 sinkron — AUDIT v1.3.15) dipertahani
   untuk: hosting legacy tanpa /api (MODE legacy), device superadmin yang
   sedang offline, dan respons server tidak terjangkau — selama payload
   lengkap memang tersedia secara lokal.
   Catatan CSP: connect-src 'self' — fetch same-origin DIIZINKAN; fetch data:
   dulu DIBLOKIR (alasan fallback lokal memakai dekode atob, bukan fetch). */
function unduhTemplate(key){
  var tpl = (DB.templates || {})[key];
  if(!tpl){ toast(TPL_MSG_WAIT, 'err'); return; }
  /* v1.8.1: guard dini — bila metadata menyatakan berkas kosong di pusat
     (has_file=false), jangan buang permintaan; laporkan langsung dan jujur. */
  if(tpl.hasFile === false){
    toast('Template "' + (tpl.name || key) + '" terdaftar tetapi berkasnya tidak tersedia di server pusat — minta panitia mengunggah ulang template ini.', 'err');
    return;
  }
  var fallbackName = tpl.name || (key + '-template');
  var syn = window.SirekSync;
  var serverMode = syn && syn.enabled && syn.enabled() && syn.fetchAuthed &&
    location.protocol.indexOf('http') === 0;
  if(!serverMode){ unduhTemplateLokal(key); return; }
  toast('Mengunduh template dari server…', 'info');
  syn.fetchAuthed('api/template?key=' + encodeURIComponent(key)).then(function(r){
    if(r.status === 404){
      /* v1.7.2: bedakan kondisi — template terdaftar di menu (metadata tiba)
         tetapi berkasnya tidak/belum sah di server pusat (unduh 404). Ini
         BERBEDA dari "belum diunggah": baris metadata ada, berkasnya hilang.
         Coba payload lokal bila memang lengkap (superadmin yang baru mengunggah
         di perangkat ini), selain itu laporkan jujur agar panitia mengunggah ulang. */
      if(tpl.data){ unduhTemplateLokal(key); return null; }
      toast('Template "' + fallbackName + '" terdaftar tetapi berkasnya tidak tersedia di server pusat — minta panitia mengunggah ulang template ini.', 'err'); return null;
    }
    if(!r.ok) throw new Error('HTTP ' + r.status);
    var cd = r.headers.get('Content-Disposition') || '';
    var nm = null;
    try{
      var m2 = /filename\*=UTF-8''([^;]+)/i.exec(cd);
      if(m2) nm = decodeURIComponent(m2[1]);
      else { var m1 = /filename="?([^";]+)"?/i.exec(cd); if(m1) nm = m1[1]; }
    }catch(e){ nm = null; }
    return r.blob().then(function(blob){
      triggerUnduh(blob, nm || fallbackName);
    });
  }).catch(function(){
    /* server tak terjangkau → payload lokal utuh? gunakan; jika tidak → gagal jujur */
    if(tpl.data){ unduhTemplateLokal(key); return; }
    toast('Template tidak dapat diunduh — pastikan koneksi stabil, lalu coba lagi.', 'err');
  });
}
/* Pemicu unduhan dari Blob + nama berkas (semua perangkat modern). */
function triggerUnduh(blob, name){
  try{
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
    toast('Template terunduh: ' + name, 'ok');
  }catch(e){ toast('Template tidak dapat diunduh.', 'err'); }
}
/* Jalur lama v1.3.15 — dekode data-URL lokal menjadi Blob (sinkron).
   Dipertahani sebagai fallback (mode legacy/offline). */
function unduhTemplateLokal(key){
  var tpl = (DB.templates || {})[key];
  if(!tpl || !tpl.data){ toast(TPL_MSG_WAIT, 'err'); return; }
  try{
    var m = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(tpl.data);
    if(!m) throw new Error('format data-url tidak dikenal');
    var mime = m[1] || 'application/octet-stream';
    var bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    var bytes = new Uint8Array(bin.length);
    for(var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    triggerUnduh(new Blob([bytes], { type: mime }), tpl.name || (key + '-template'));
  }catch(e){ toast('Template tidak dapat diunduh.', 'err'); }
}
/* ================= v1.13.1 VALIDASI UPLOAD (ketentuan resmi) =================
   Dokumen (semua kecuali 'foto'): wajib PDF, 100–250 KB.
   Foto pelamar (key 'foto')     : wajib JPG/JPEG/PNG, 300–500 KB.
   KB = 1024 byte; batas inklusif. Pesan = PERSIS aturan resmi dan identik
   dengan backend (api/_lib.js validateFileWrite) — backend TETAP memvalidasi
   ulang (MIME + magic bytes + ukuran byte nyata) sebagai sumber kebenaran. */
var UPLOAD_RULE = {
  docMin: 100*1024, docMax: 250*1024,
  fotoMin: 300*1024, fotoMax: 500*1024,
  MSG_DOC_FORMAT: 'Upload ditolak! Format dokumen wajib PDF.',
  MSG_DOC_MIN: 'Upload ditolak! Ukuran dokumen minimal 100 KB.',
  MSG_DOC_MAX: 'Upload ditolak! Ukuran dokumen maksimal 250 KB.',
  MSG_FOTO_FORMAT: 'Upload ditolak! Foto wajib menggunakan format JPG, JPEG, atau PNG.',
  MSG_FOTO_MIN: 'Upload ditolak! Ukuran foto minimal 300 KB.',
  MSG_FOTO_MAX: 'Upload ditolak! Ukuran foto maksimal 500 KB.',
  MSG_EMPTY: 'Upload ditolak! Berkas kosong atau rusak — unggah ulang berkas yang sah.'
};
/* magic bytes dari prefix base64 dataURL (tanpa dekode penuh):
   PDF 'JVBERi' · PNG 'iVBORw0' · JPEG '/9j/' · GIF 'RmlsZV8/GIF89' dll. */
function b64MagicOk(dataUrl, kind){
  try{
    var head = atob(dataUrl.slice(dataUrl.indexOf(',') + 1, dataUrl.indexOf(',') + 32));
    var b = [];
    for(var i = 0; i < Math.min(8, head.length); i++) b.push(head.charCodeAt(i) & 0xFF);
    if(kind === 'foto'){
      var png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47;
      var jpg = b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF;
      return png || jpg;
    }
    return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; /* %PDF- */
  }catch(e){ return false; }
}
/* validasi satu berkas → { ok:bool, msg:string } — pesan identik dengan server */
function validasiBerkasUpload(file, key){
  var isFoto = key === 'foto';
  var ket = isFoto ? 'ketentuan foto: JPG/JPEG/PNG, 300–500 KB' : 'ketentuan dokumen: PDF, 100–250 KB';
  var kb = function(n){ return (Math.round((n/1024)*10)/10).toLocaleString('id-ID'); };
  if(!file || file.size === 0) return { ok:false, msg:UPLOAD_RULE.MSG_EMPTY };
  /* 1) ekstensi + 2) MIME type sebenarnya */
  var ext = (/\.([a-z0-9]+)$/i.exec(file.name || '') || [])[1] || '';
  if(isFoto){
    if(!/^image\/(jpeg|png)$/.test(file.type || '') || !/^(jpg|jpeg|png)$/i.test(ext)) {
      var fmt = UPLOAD_RULE.MSG_FOTO_FORMAT + ' Berkas Anda: ' + (file.type || ext || '?') + '. (' + ket + ')';
      return { ok:false, msg:fmt };
    }
  } else {
    if(file.type !== 'application/pdf' || !/^pdf$/i.test(ext)) {
      return { ok:false, msg:UPLOAD_RULE.MSG_DOC_FORMAT + ' Berkas Anda: ' + (file.type || ext || '?') + '. (' + ket + ')' };
    }
  }
  /* 3) ukuran dalam KB (batas inklusif) */
  if(file.size < (isFoto ? UPLOAD_RULE.fotoMin : UPLOAD_RULE.docMin)) {
    return { ok:false, msg:(isFoto ? UPLOAD_RULE.MSG_FOTO_MIN : UPLOAD_RULE.MSG_DOC_MIN) + ' Ukuran berkas Anda: ' + kb(file.size) + ' KB. (' + ket + ')' };
  }
  if(file.size > (isFoto ? UPLOAD_RULE.fotoMax : UPLOAD_RULE.docMax)) {
    return { ok:false, msg:(isFoto ? UPLOAD_RULE.MSG_FOTO_MAX : UPLOAD_RULE.MSG_DOC_MAX) + ' Ukuran berkas Anda: ' + kb(file.size) + ' KB. (' + ket + ')' };
  }
  return { ok:true, msg:'' };
}
/* indikator validasi per kartu dokumen: hijau = sah · merah = ditolak */
function docValBadge(key, ok, text){
  var el = document.querySelector('[data-doc-val="' + key + '"]');
  if(!el) return;
  el.className = 'badge ' + (ok ? 'b-em' : 'b-dan');
  el.innerHTML = text;
}
function handleDocUpload(input, key){
  var u = me();
  var file = input.files && input.files[0];
  input.value = '';
  if(!file) return;
  /* ---- validasi pra-kirim: ekstensi, MIME, ukuran ---- */
  var v = validasiBerkasUpload(file, key);
  if(!v.ok){
    toast(v.msg, 'err');
    docValBadge(key, false, I('x') + ' Ditolak — ' + (file.size/1024).toFixed(0) + ' KB');
    return;
  }
  var reader = new FileReader();
  reader.onload = function(){
    /* ---- 4) berkas tidak kosong/rusak: magic bytes dari isi (base64) ---- */
    if(!b64MagicOk(reader.result, key === 'foto' ? 'foto' : 'doc')){
      toast(UPLOAD_RULE.MSG_EMPTY + (key === 'foto' ? ' (ketentuan foto: JPG/JPEG/PNG, 300–500 KB)' : ' (ketentuan dokumen: PDF, 100–250 KB)'), 'err');
      docValBadge(key, false, I('x') + ' Ditolak — isi bukan ' + (key === 'foto' ? 'JPG/PNG' : 'PDF') + ' yang sah');
      return;
    }
    DB.files[u.id] = DB.files[u.id] || {};
    DB.files[u.id][key] = { name:file.name, size:file.size, type:file.type||'application/pdf', data:reader.result, uploadedAt:now() };
    /* reset status verifikasi dokumen ini pada semua lamaran milik pelamar */
    myLamaran().forEach(function(l){
      if(l.berkas.docs && l.berkas.docs[key]){ l.berkas.docs[key] = {status:'menunggu', note:null}; if(l.berkas.status === 'ditolak'){/* tetap */} }
    });
    audit(u.id,'UPLOAD_DOKUMEN', key, file.name + ' (' + (file.size/1024).toFixed(0) + ' KB)');
    saveDB();
    docValBadge(key, true, I('check') + ' Valid — ' + esc(file.name) + ' · ' + (file.size/1024).toFixed(0) + ' KB');
    toast('Dokumen ' + DOC_TYPES.find(function(t){return t.key===key;}).label + ' valid (' + (file.size/1024).toFixed(0) + ' KB) — disimpan ke database.', 'ok');
    render();
  };
  reader.onerror = function(){
    toast(UPLOAD_RULE.MSG_EMPTY, 'err');
    docValBadge(key, false, I('x') + ' Ditolak — berkas tidak dapat dibaca');
  };
  reader.readAsDataURL(file);
}
function viewDoc(k){
  var f = (DB.files[me().id]||{})[k];
  if(!f){ toast('Dokumen belum diunggah.', 'warn'); return; }
  var t = DOC_TYPES.find(function(x){return x.key===k;});
  /* v1.6.0: dataURL di-escape (defense-in-depth — validasi konten sudah di
   backend; esc() menetralkan payload yang menyusup lewat jalur lain).
   v1.7.6: pratinjau besar (≥ 3/4 layar) + tombol "Buka di Tab Baru" —
   konsisten dengan pratinjau Operator Berkas (docPreviewInner di 08-boot). */
  _openDocCtx = { uid: me().id, k: k };
  openDocModalAsync(f, t.label); /* v1.8.0: pratinjau on-demand */
}

/* ---------- Pelamar: Lowongan ---------- */
/* Chip jadwal lowongan untuk kartu pelamar (v1.5.0): status jendela waktu +
   hitung mundur real-time hari terakhir. data-lo-window dipakai tick 1 detik
   (updateCountdowns) untuk memperbarui teks & pindah status otomatis. */
function loScheduleChip(lo, compact){
  var st = loWindow(lo);
  var chipCls = st.key === 'buka' ? 'b-ok' : st.key === 'belum' ? 'b-info' : 'b-gray';
  var html = '<span class="badge ' + chipCls + '" data-lo-window="' + lo.id + '" data-lo-key="' + st.key + '">' + I('clock') + ' ' + st.label + '</span>';
  if(st.key === 'belum' && st.target){
    html += '<div class="tiny muted mt-4">Dibuka: <b>' + fmtDTWita(st.target) + '</b>' + (st.sisa ? ' · dalam ' + countdown(st.sisa) : '') + '</div>';
  } else if(st.key === 'buka' && st.target){
    var last = loLastDay(lo);
    if(last){
      html += '<div class="cd-warn mt-4" data-lo-window="' + lo.id + '" data-lo-mode="lastday"><b>HARI TERAKHIR</b> — lowongan akan segera ditutup.' +
        '<div class="cd-long" data-cd="' + st.target + '" data-cd-fmt="long" data-cd-label="Sisa waktu">Sisa waktu: —</div></div>';
    } else {
      html += '<div class="tiny muted mt-4">Ditutup: <b>' + fmtDTWita(st.target) + '</b></div>';
    }
  } else if(st.key === 'tutup' && lo.deadline){
    html += '<div class="tiny muted mt-4">Ditutup pada ' + fmtDTWita(lo.deadline) + '</div>';
  }
  return html;
}
/* Callout pembatasan periode untuk daftar lowongan pelamar (v1.5.0) */
function periodeLimitCallout(sudahLo){
  var ap = activePeriode();
  var info = sudahLo ? ('Lowongan yang Anda pilih: <b>' + esc(sudahLo.jabatan) + '</b>' + (sudahLo.kode ? ' · ' + esc(sudahLo.kode) : '') + ' — ' + jalurBadge(sudahLo.jalur)) : '';
  return '<div class="callout info mb-16">' + I('info') + '<div>' +
    'Anda sudah mengajukan lamaran pada periode rekrutmen ini. Setiap pelamar hanya diperbolehkan memilih satu jenis formasi dalam satu periode.' +
    (info ? '<div class="mt-4">' + info + '</div>' : '') +
    (sudahLo ? '<div class="mt-4"><button class="btn btn-out btn-sm" data-nav="#/pelamar/lamaran">' + I('activity') + ' Lihat Status Lamaran</button></div>' : '') +
    '</div></div>';
}
function lowonganView(){
  var aktif = DB.lowongan.filter(function(lo){ return lo.status === 'aktif'; });
  var lams = myLamaran();
  var ap = activePeriode();
  var html = pageHead('Lowongan Tersedia', 'Periode Rekrutmen <b>' + esc(ap.nama) + '</b> — ' + esc(DB.settings.instansi) + '. Setiap pelamar hanya boleh memilih SATU jenis formasi dalam satu periode.');
  /* v1.5.0: callout pembatasan bila pelamar SUDAH mengajukan di periode ini */
  var sudah = myPeriodApplication();
  var sudahLo = sudah ? lowonganOf(sudah) : null;
  if(sudahLo) html += periodeLimitCallout(sudahLo);
  /* v1.5.0: hanya lowongan pada periode aktif yang bisa dilamar */
  var dalamPeriode = aktif.filter(function(lo){ return !ap.id || lo.periodeId === ap.id; });
  var luarPeriode = aktif.filter(function(lo){ return ap.id && lo.periodeId && lo.periodeId !== ap.id; });
  if(!dalamPeriode.length && !luarPeriode.length) return html + '<div class="card">' + emptyState('brief','Belum ada lowongan aktif','Pengumuman lowongan akan dipublikasikan oleh unit SDM Dinas Kesehatan.','') + '</div>';
  if(dalamPeriode.length){
    html += '<div class="grid-auto">' + dalamPeriode.map(function(lo){
      var sudahLoIni = lams.find(function(l){ return l.lowonganId === lo.id; });
      var st = loWindow(lo);
      var tertahan = sudah && !sudahLoIni; /* sudah mengajukan di lowongan LAIN periode ini */
      return '<div class="job-card">' +
        '<div class="jc-top"><div><h4 class="h-font">' + esc(lo.jabatan) + '</h4><div class="jc-kode">' + esc(lo.kode) + ' · ' + esc(lo.unit) + '</div></div>' + jalurBadge(lo.jalur) + '</div>' +
        '<div class="small muted">' + esc(lo.kualifikasi) + '</div>' +
        '<div class="jc-meta">' + certBadges(lo) + '<span class="badge b-gray">' + I('cal') + ' Kuota ' + lo.kuota + '</span></div>' +
        '<div class="jc-meta">' + loScheduleChip(lo, true) + '</div>' +
        '<div class="jc-quot"><span>Kuota <b>' + lo.kuota + '</b></span><span>' + (sudahLoIni ? '<span class="badge b-info">' + I('check') + ' Dilamar (' + sudahLoIni.id + ')</span>' : '<span data-lo-window="' + lo.id + '" data-lo-badge="1">' + badge(st.key === 'buka' ? 'aktif' : 'ditutup') + '</span>') + '</span></div>' +
        (sudahLoIni ? '<button class="btn btn-out btn-w" data-nav="#/pelamar/lamaran">Lihat Status</button>' :
          tertahan || !st.open ?
            /* v1.5.0: tombol PENGAJUAN dinonaktifkan (pembatasan periode/jadwal),
               tetapi Detail tetap dapat dilihat — transparansi informasi publik. */
            '<button class="btn btn-out btn-w" data-action="open-detail-lo" data-id="' + lo.id + '">Detail</button>' +
            '<button class="btn btn-pri btn-w" disabled>' + I('lock') + (tertahan ? ' Sudah Mengajukan di Periode Ini' : ' ' + st.label) + '</button>' :
            '<button class="btn btn-pri btn-w" data-action="open-detail-lo" data-id="' + lo.id + '">Detail & Lamar</button>') +
      '</div>';
    }).join('') + '</div>';
  }
  if(luarPeriode.length){
    html += '<div class="card mt-24"><div class="card-h"><h3 class="h-font">Lowongan Periode Lain</h3><div class="ch-desc">Lowongan berikut tidak termasuk periode rekrutmen aktif (' + esc(ap.nama) + ') — tidak dapat dilamar.</div></div><div class="card-b">' +
      luarPeriode.map(function(lo){
        return '<div class="between wrap mb-8"><div><b>' + esc(lo.jabatan) + '</b> <span class="mono tiny muted">' + esc(lo.kode) + '</span></div><span class="badge b-gray">Periode ' + esc((DB.periode.find(function(p){ return p.id === lo.periodeId; }) || {}).nama || '-') + '</span></div>';
      }).join('') + '</div></div>';
  }
  return html;
}
function openDetailLowongan(id){
  var lo = DB.lowongan.find(function(x){ return x.id === id; });
  if(!lo) return;
  var st = loWindow(lo);
  var sudah = myPeriodApplication();
  var tertahan = sudah && sudah.lowonganId !== id;
  var sudahLoIni = myLamaran().some(function(l){ return l.lowonganId === id; });
  var bisaLamar = st.open && !tertahan && !sudahLoIni;
  openModal({title: esc(lo.jabatan), wide:true,
    body: '<div class="row wrap mb-8">' + jalurBadge(lo.jalur) + '<span class="mono tiny muted">' + esc(lo.kode) + '</span><span class="badge ' + (st.key === 'buka' ? 'b-em' : 'b-gray') + '">' + st.label + '</span></div>' +
      '<div class="kv mt-12">' +
      '<div class="k">Unit / Instansi</div><div class="v">' + esc(lo.unit) + '</div>' +
      '<div class="k">Jalur Rekrutmen</div><div class="v">' + esc(lo.jalur) + '</div>' +
      '<div class="k">Kuota</div><div class="v">' + lo.kuota + ' orang</div>' +
      '<div class="k">Mulai Buka</div><div class="v">' + (lo.buka ? fmtDTWita(lo.buka) : 'Sudah dibuka') + '</div>' +
      '<div class="k">Batas Lamaran</div><div class="v">' + (lo.deadline ? fmtDTWita(lo.deadline) : '—') + '</div>' +
      '<div class="k">Periode Rekrutmen</div><div class="v">' + esc((DB.periode.find(function(p){ return p.id === lo.periodeId; }) || {}).nama || '-') + '</div>' +
      '<div class="k">Kualifikasi</div><div class="v">' + esc(lo.kualifikasi) + '</div>' +
      '<div class="k">Persyaratan Formasi</div><div class="v">' + (certBadges(lo) || '<span class="muted">—</span>') + '</div>' +
      '<div class="k">Dokumen Khusus</div><div class="v">' + (lo.jalur === JALUR_PKD ? 'Surat Kesediaan PKD & Surat Bebas Ikatan Kontrak — template dapat diunduh di menu Dokumen' : '<span class="muted">—</span>') + '</div></div>' +
      (st.key === 'buka' && lo.deadline ? loScheduleChip(lo) : '') +
      (tertahan ? periodeLimitCallout(lowonganOf(sudah)) : '') +
      '<h4 class="mt-16 mb-8 h-font">Deskripsi</h4><p class="small muted">' + esc(lo.deskripsi) + '</p>' +
      '<h4 class="mt-16 mb-8 h-font">Persyaratan</h4><ul class="list-reset">' + (lo.syarat||'').split('\n').filter(Boolean).map(function(s){ return '<li>' + I('check') + '<span>' + esc(s) + '</span></li>'; }).join('') + '</ul>',
    footer: '<div class="modal-f">' + (bisaLamar ? '<button class="btn btn-pri" data-action="apply-lo" data-id="' + lo.id + '">' + I('send') + ' Ajukan Lamaran</button>' :
      '<button class="btn btn-pri" disabled>' + I('lock') + (sudahLoIni ? ' Sudah Dilamar' : tertahan ? ' Sudah Mengajukan di Periode Ini' : ' ' + st.label) + '</button>') +
      '<button class="btn btn-ghost" data-action="modal-close">Tutup</button></div>' });
}
function applyLowongan(id){
  var u = me();
  if(applyLowongan._busy){ return; } /* v1.5.0: cegah klik berulang / dobel eksekusi */
  var lo = DB.lowongan.find(function(x){ return x.id === id; });
  if(!lo || lo.status !== 'aktif'){ toast('Lowongan tidak tersedia.', 'err'); return; }
  /* v1.5.0: jendela waktu — status dihitung ulang saat tombol ditekan */
  var st = loWindow(lo);
  if(!st.open){
    toast(st.key === 'belum' ? ('Lowongan belum dibuka — pembukaan ' + fmtDTWita(lo.buka) + '.') : 'Batas waktu lamaran lowongan ini telah berlalu.', 'err');
    render(); return;
  }
  if(myLamaran().some(function(l){ return l.lowonganId === id; })){ toast('Anda sudah melamar lowongan ini.', 'warn'); return; }
  /* v1.5.0: pembatasan SATU lamaran per periode rekrutmen — dicegah di UI
     DAN ditegakkan ulang di server (validateLamaranWrite) + unique index DB. */
  var sudah = myPeriodApplication();
  if(sudah){
    var loSudah = lowonganOf(sudah);
    toast('Anda sudah mengajukan lamaran pada periode rekrutmen ini. Setiap pelamar hanya diperbolehkan memilih satu jenis formasi dalam satu periode.' + (loSudah ? ' Lamaran Anda: ' + sudah.id + ' — ' + loSudah.jabatan + '.' : ''), 'err');
    closeModal(); nav('#/pelamar/lamaran'); return;
  }
  var ca = canApply(u.id, lo);
  if(!ca.ok){ closeModal(); toast(ca.msg, 'err'); nav(ca.go); return; }
  applyLowongan._busy = true;
  DB.counters.lam++;
  var l = { id:'L-' + String(DB.counters.lam).padStart(4,'0'), pelamarId:u.id, lowonganId:id, periodeId:(activePeriode().id || null), createdAt:now(), stage:'berkas',
    berkas:{status:'menunggu', decidedBy:null, decidedAt:null, note:null,
      docs: DOC_TYPES.reduce(function(acc,t){ acc[t.key] = {status:'menunggu', note:null}; return acc; }, {}) },
    sanggah:{status:'none'}, kompetensi:{status:'belum'}, wawancara:{status:'belum'}, kesehatan:{status:'belum'}, hasil:{status:null} };
  DB.lamaran.push(l);
  audit(u.id,'CREATE_LAMARAN', l.id, 'Melamar ' + lo.jabatan + ' (' + lo.jalur + ')');
  DB.users.filter(function(x){ return userHasRole(x, 'operator'); }).forEach(function(op){
    notify(op.id, 'Lamaran baru masuk', u.name + ' mengajukan lamaran ' + lo.jabatan + ' (' + lo.jalur + ') — menunggu verifikasi berkas.', 'info', '#/operator/verifikasi');
  });
  notify(u.id, 'Lamaran terkirim', 'Lamaran Anda untuk posisi ' + lo.jabatan + ' (' + l.id + ') sedang dalam proses verifikasi berkas.', 'ok', '#/pelamar/lamaran');
  saveDB(); closeModal();
  toast('Lamaran terkirim! Pantau status di halaman Lamaran.', 'ok');
  /* lepaskan kunci setelah debounce push berjalan (single-flight guard) */
  setTimeout(function(){ applyLowongan._busy = false; render(); }, 1600);
  nav('#/pelamar/lamaran');
}

/* ---------- Pelamar: Status Lamaran & Sanggah ---------- */
function lamaranView(){
  var u = me();
  var lams = myLamaran();
  if(!lams.length) return pageHead('Status Lamaran') + '<div class="card">' + emptyState('activity','Belum ada lamaran','Anda belum mengajukan lamaran pada lowongan manapun.','<button class="btn btn-pri" data-nav="#/pelamar/lowongan">' + I('brief') + ' Lihat Lowongan</button>') + '</div>';
  return pageHead('Status Lamaran', 'Pantau tahapan, jadwal test, dan hasil setiap lamaran Anda.') + lams.map(lamaranDetailCard).join('<div class="mb-24"></div>');
}
function lamaranDetailCard(l){
  var lo = lowonganOf(l);
  var idx = stageOf(l);
  var rej = l.berkas.status === 'ditolak';
  var html = '<div class="card"><div class="card-h">' +
    /* v1.9.0 UBAC: unit/penempatan tampil pada status lamaran pelamar di
       seluruh tahapan (sumber = relasi lamaran → lowongan, satu sumber) */
    '<div><h3 class="h-font">' + esc(lo ? lo.jabatan : '-') + ' ' + jalurBadge(lo ? lo.jalur : '') + '</h3><div class="ch-desc mono">' + l.id + ' · Diajukan ' + fmtDate(l.createdAt) + (lo && lo.kode ? ' · ' + esc(lo.kode) : '') + '</div></div>' +
    '<div class="row">' + unitBadge(lo ? (lo.unit || '') : '') + (rej ? '<span class="badge b-dan">' + I('x') + ' Berkas Ditolak</span>' : '<span class="badge b-teal">Tahap ' + (idx+1) + ' — ' + STAGES[idx].label + '</span>') + '</div></div>' +
    '<div class="card-b">' + stepperHTML(rej ? 0 : idx, rej ? 0 : null) + '</div>';
  /* detail tahap berkas */
  var docsOk = Object.keys(l.berkas.docs||{}).filter(function(k){ return l.berkas.docs[k].status === 'valid'; }).length;
  html += '<div class="card-b tight between wrap" style="border-top:1px solid var(--border)">' +
    '<div class="small muted">' + I('clipcheck') + ' Verifikasi dokumen: <b>' + docsOk + '/' + Object.keys(l.berkas.docs||{}).length + '</b> valid' +
    (l.berkas.note && l.berkas.status !== 'menunggu' ? ' · Catatan operator: <i>' + esc(l.berkas.note) + '</i>' : '') + '</div>' +
    badge(l.berkas.status) + '</div>';
  /* tahap kompetensi */
  if(l.stage === 'kompetensi' || l.kompetensi.status !== 'belum'){
    var k = l.kompetensi;
    html += '<div class="card-b tight between wrap" style="border-top:1px solid var(--border)">' +
      '<div class="small muted">' + I('timer') + ' Test Kompetensi (CBT): ' +
      (k.status === 'dijadwalkan' ? '<b>' + fmtDT(k.jadwal.start) + '</b> · durasi ' + k.jadwal.durMin + ' menit' :
       k.status === 'selesai' ? 'Selesai — nilai <b class="h-font" style="color:var(--teal)">' + fmtNum(k.score) + '</b>' : 'Belum dijadwalkan') + '</div>' +
      (k.lolos === false ? '<span class="badge b-dan">' + I('xc') + ' Tidak Lolos — seleksi berakhir</span>' : badge(k.status)) + '</div>';
  }
  if(l.wawancara.status !== 'belum'){
    var w = l.wawancara;
    html += '<div class="card-b tight between wrap" style="border-top:1px solid var(--border)">' +
      '<div class="small muted">' + I('users') + ' Wawancara: ' +
      (w.status === 'dijadwalkan' ? '<b>' + fmtDT(w.jadwal.start) + '</b> · ' + esc(w.jadwal.lokasi||'') :
       'Selesai — nilai <b style="color:var(--teal)">' + fmtNum(w.scores.final) + '</b>') + '</div>' + badge(w.status) + '</div>';
  }
  if(l.kesehatan.status !== 'belum'){
    var ks = l.kesehatan;
    html += '<div class="card-b tight between wrap" style="border-top:1px solid var(--border)">' +
      '<div class="small muted">' + I('heart') + ' Test Kesehatan (MMPI + Lab): ' +
      (ks.status === 'dijadwalkan' ? '<b>' + fmtDT(ks.jadwal.start) + '</b> · ' + esc(ks.jadwal.lokasi||'') :
       'Selesai — nilai <b style="color:var(--teal)">' + fmtNum(ks.final) + '</b>') + '</div>' + badge(ks.status) + '</div>';
  }
  if(l.stage === 'hasil'){
    var pub = DB.settings.resultsPublished;
    html += '<div class="card-b tight between wrap" style="border-top:1px solid var(--border)">' +
      '<div class="small muted">' + I('award') + ' Hasil akhir: ' + (pub ? 'telah diumumkan' : 'menunggu pengumuman resmi') + '</div>' +
      (pub && l.hasil.final !== null ? badge(l.hasil.statusAkhir) : '<span class="badge b-gray">' + I('clock') + ' Menunggu</span>') + '</div>';
  }
  html += '</div>';
  /* Sanggah */
  if(rej) html += sanggahSection(l);
  return html;
}
function sanggahSection(l){
  var sg = l.sanggah;
  var html = '<div class="card-b" style="border-top:1.5px solid var(--border);background:var(--card-2);border-radius:0 0 var(--r-lg) var(--r-lg)">' +
    '<div class="between wrap mb-12"><b class="h-font">' + I('msg') + ' Hak Sanggah (3 hari)</b>' +
    (sg.status === 'terbuka' ? '<span class="count-chip" id="sanggah-cd">' + I('clock') + ' <span data-cd="' + sg.deadline + '">—</span></span>' : badge(sg.status)) + '</div>';
  if(sg.status === 'terbuka'){
    html += '<p class="small muted mb-12">Alasan penolakan: <i>' + esc(sg.alasanPenolakan || l.berkas.note || '-') + '</i><br>Ajukan sanggah Anda sebelum batas waktu. Operator berkakan verifikasi ulang dalam 1×24 jam setelah sanggah diterima.</p>' +
      '<form data-form="sanggah" novalidate><div class="field"><label>Isi Sanggah (maks. 1000 karakter)</label>' +
      '<textarea class="textarea" id="sg-text" maxlength="1000" placeholder="Jelaskan secara objektif mengapa keputusan verifikasi perlu ditinjau ulang, sertakan dokumen pendukung bila ada…"></textarea><div class="f-err" id="sg-text-err"></div></div>' +
      '<button class="btn btn-pri" type="submit">' + I('send') + ' Kirim Sanggah</button></form>';
  } else if(sg.status === 'diajukan'){
    html += '<div class="callout info">' + I('info') + '<div>Sanggah Anda diterima sistem pada <b>' + fmtDT(sg.submittedAt) + '</b> dan sedang ditinjau oleh Operator Berkas.</div></div>';
  } else if(sg.status === 'diterima'){
    html += '<div class="callout ok">' + I('checkc') + '<div>Sanggah Anda <b>diterima</b> — berkas masuk verifikasi ulang. Respon operator: <i>' + esc(sg.response||'-') + '</i></div></div>';
  } else if(sg.status === 'ditolak'){
    html += '<div class="callout dan">' + I('xc') + '<div>Sanggah Anda <b>ditolak</b>. Keputusan penolakan berkas bersifat final. Respon operator: <i>' + esc(sg.response||'-') + '</i></div></div>';
  } else if(sg.status === 'kadaluarsa'){
    html += '<div class="callout warn">' + I('clock') + '<div>Batas sanggah 3 hari telah berlalu tanpa pengajuan. Keputusan bersifat final.</div></div>';
  }
  return html + '</div>';
}
function submitSanggah(e){
  e.preventDefault();
  var u = me();
  var text = document.getElementById('sg-text').value.trim();
  if(text.length < 10){ fieldErr('sg-text','Isi sanggah minimal 10 karakter.'); return; }
  var lams = myLamaran();
  var target = lams.find(function(l){ return l.sanggah.status === 'terbuka'; });
  if(!target){ toast('Tidak ada sanggah terbuka.', 'warn'); return; }
  if(now() > target.sanggah.deadline){ toast('Batas sanggah telah berlalu.', 'err'); render(); return; }
  target.sanggah.status = 'diajukan'; target.sanggah.text = text; target.sanggah.submittedAt = now();
  audit(u.id,'SUBMIT_SANGGAH', target.id, 'Sanggah diajukan (' + text.length + ' karakter)');
  DB.users.filter(function(x){ return userHasRole(x, 'operator'); }).forEach(function(op){
    notify(op.id,'Sanggah baru masuk', u.name + ' mengajukan sanggah untuk lamaran ' + target.id + '. Batas respon 1×24 jam.', 'warn', '#/operator/sanggah');
  });
  notify(u.id,'Sanggah terkirim','Sanggah Anda untuk ' + target.id + ' sedang ditinjau Operator Berkas.','info','#/pelamar/lamaran');
  saveDB();
  toast('Sanggah terkirim.', 'ok');
  render();
}

/* ---------- Pelamar: CBT ---------- */
function cbtView(){
  var u = me();
  var lams = myLamaran();
  var html = pageHead('Test Kompetensi (Exit Exam)', 'Ujian berbasis komputer (CBT) dengan penilaian otomatis. Pastikan koneksi stabil dan baterai cukup sebelum masuk.');
  var any = lams.filter(function(l){ return l.kompetensi.status !== 'belum'; });
  if(!any.length) return html + '<div class="card">' + emptyState('timer','Belum ada jadwal CBT','Test kompetensi dijadwalkan oleh Tim Penguji setelah berkas Anda diterima.','') + '</div>';
  html += any.map(function(l){
    var lo = lowonganOf(l);
    var k = l.kompetensi;
    var card = '<div class="card mb-16"><div class="card-h"><div><h3 class="h-font">' + esc(lo ? lo.jabatan : '-') + '</h3><div class="ch-desc mono">' + l.id + '</div></div>' + badge(k.status) + '</div><div class="card-b">';
    if(k.status === 'dijadwalkan'){
      var j = k.jadwal;
      var mulai = j.start - now();
      var windowOpen = now() >= j.start && now() <= j.start + j.durMin*60e3;
      var sudahMulai = k.startedAt;
      /* v1.8.4: estimasi ketersediaan bank soal (server menegakkan hal yang
         sama saat masuk ujian) — kekurangan tidak diganti soal lowongan lain */
      /* v1.8.4: estimasi ketersediaan bank soal (server menegakkan hal yang
         sama saat masuk ujian) — kekurangan tidak diganti soal kelompok lain.
         v1.9.7: bank khusus mengikuti KODE PROFESI lowongan (dipakai bersama
         seluruh formasi profesi itu lintas unit); formasi tanpa kode (legacy)
         tetap memakai bank per lowongan. */
      var nUmum = DB.questions.filter(function(q){ return !q.profKode && !q.lowonganId; }).length;
      var nKhusus = khususCountFor(lo);
      var bankLabel = (lo && lo.profKode) ? ('khusus ' + lo.profKode) : 'khusus formasi';
      /* v1.9.8: ambang & komposisi mengikuti Pengaturan CBT (server menegakkan
         hal yang sama di /api/cbt) */
      var cc = cbtCfg();
      var bankKurang = nUmum < cc.jmlUmum || nKhusus < cc.jmlKhusus;
      card += '<div class="between wrap">' +
        '<div><div class="row wrap mb-8"><span class="chip">' + I('cal') + ' ' + fmtDT(j.start) + '</span><span class="chip">' + I('clock') + ' Durasi ' + j.durMin + ' menit</span><span class="chip">' + I('book') + ' ' + (cc.jmlUmum + cc.jmlKhusus) + ' soal: ' + cc.jmlUmum + ' umum + ' + cc.jmlKhusus + ' ' + bankLabel + '</span></div>' +
        '<div class="small muted" id="cbt-count" data-cb-count="' + (sudahMulai ? (sudahMulai + j.durMin*60e3) : j.start) + '" data-mode="' + (sudahMulai ? 'finish' : 'start') + '">—</div></div>';
      if(sudahMulai || windowOpen){
        card += '<button class="btn btn-pri btn-lg" data-nav="#/pelamar/ujian">' + I('zap') + ' ' + (sudahMulai ? 'Lanjutkan Ujian' : 'Masuk Ujian') + '</button>';
      } else {
        card += '<button class="btn btn-out" disabled>' + I('lock') + ' Terkunci sampai jadwal</button>';
      }
      card += '</div>';
      if(bankKurang){
        card += '<div class="callout warn mt-12">' + I('alert') + '<div><b>Bank soal belum lengkap</b> — ujian belum dapat dimulai (soal umum ' + nUmum + '/' + cc.jmlUmum + (nKhusus < cc.jmlKhusus ? ', soal ' + bankLabel + ' ' + nKhusus + '/' + cc.jmlKhusus : '') + '). Panitia diberi tahu otomatis saat Anda mencoba masuk; kekurangan tidak diambil dari kelompok soal lain.</div></div>';
      }
      card += '<div class="callout info mt-12">' + I('info') + '<div>Ujian dimulai segera setelah Anda menekan tombol masuk; waktu berjalan meski Anda keluar. Jawaban tersimpan otomatis, komposisi soal tetap sama meski halaman dimuat ulang.</div></div>';
    } else if(k.status === 'selesai'){
      card += '<div class="between wrap"><div class="row"><div class="ring" data-ring="' + (k.score||0) + '">' + ringSVG(k.score||0) + '<div class="ring-c"><span class="ring-num">' + fmtNum(k.score||0) + '</span><span class="tiny muted">Nilai CBT</span></div></div>' +
        '<div><div class="small muted">Selesai ' + fmtDT(k.completedAt) + '<br>Mode: ' + (k.mode === 'manual' ? 'Input manual Tim Penguji' : 'CBT otomatis') +
        (k.note ? '<br>Catatan: <i>' + esc(k.note) + '</i>' : '') + '</div></div></div>' +
        '<span class="badge b-ok">' + I('checkc') + ' Terkunci</span></div>';
    }
    return card + '</div></div>';
  }).join('');
  return html;
}
function ringSVG(pct){
  var r = 50, c = 2*Math.PI*r;
  var off = c * (1 - Math.min(Math.max(pct,0),100)/100);
  return '<svg width="118" height="118" viewBox="0 0 118 118"><circle class="ring-bg" cx="59" cy="59" r="' + r + '" stroke-width="10"/><circle class="ring-val" cx="59" cy="59" r="' + r + '" stroke-width="10" stroke-dasharray="' + c + '" stroke-dashoffset="' + off + '"/></svg>';
}
/* --- Exam runner (bare route) ---
   v1.8.4: komposisi, alokasi, dan penilaian dipindah ke SERVER (/api/cbt).
   Browser pelamar tidak lagi menyusun soal sendiri dan TIDAK PERNAH menerima
   kunci jawaban (pull questions tanpa kolom answer). Alokasi 120 soal
   (20 umum + 100 khusus sesuai lowongan lamaran dari database) disimpan
   server-side (lamaran.kompetensi.qIds) — refresh/keluar-masuk memakai
   komposisi dan urutan yang sama (idempoten). */
function examView(){
  var lam = myLamaran().find(function(l){ return l.kompetensi.status === 'dijadwalkan'; });
  if(!lam) return '<div class="exam-wrap"><div class="exam-main card" style="margin-top:60px">' + emptyState('lock','Tidak ada ujian aktif','Ujian tidak ditemukan atau sudah selesai.','<button class="btn btn-pri" data-nav="#/pelamar/cbt">Kembali</button>') + '</div></div>';
  if(window._examError){
    var errHtml = window._examError;
    window._examError = null;
    return '<div class="exam-wrap"><div class="exam-main card" style="margin-top:60px">' + emptyState('alert','Ujian belum dapat dimulai',errHtml,'<button class="btn btn-pri" data-nav="#/pelamar/cbt">Kembali</button>') + '</div></div>';
  }
  if(window._exam && window._exam.lamId === lam.id && window._exam.qs && window._exam.qs.length === window._exam.qIds.length){
    return examRender();
  }
  /* ambil alokasi soal dari server — respons menyimpan qIds permanen */
  examPrepare(lam);
  return '<div class="exam-wrap"><div class="exam-main card" style="margin-top:60px"><div class="empty">' + I('timer') + '<h4>Menyiapkan ujian…</h4><p>Mengambil alokasi soal dari server — komposisi ' + cbtCfg().jmlUmum + ' soal umum + ' + cbtCfg().jmlKhusus + ' soal khusus profesi Anda (total ' + (cbtCfg().jmlUmum + cbtCfg().jmlKhusus) + ').</p></div></div></div>';
}
function examPrepare(lam){
  if(window._examLoading) return;
  window._examLoading = true;
  window.SirekSync.fetchAuthed('api/cbt', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'start' }),
  }).then(function(r){
    return r.json().then(function(j){ return { status: r.status, body: j }; });
  }).then(function(res){
    window._examLoading = false;
    if(res.status !== 200 || !res.body || !res.body.ok){
      window._examError = (res.body && res.body.message) || 'Ujian tidak dapat dimulai — muat ulang halaman atau hubungi panitia.';
      render();
      return;
    }
    var qIds = (res.body.qIds || []).map(function(x){ return String(x); });
    var byId = {};
    DB.questions.forEach(function(q){ byId[q.id] = q; });
    var qs = [];
    qIds.forEach(function(id){ if(byId[id]) qs.push(byId[id]); });
    var lam2 = DB.lamaran.find(function(l){ return l.id === res.body.lamId; });
    if(!lam2 || lam2.kompetensi.status !== 'dijadwalkan'){
      window._examError = 'Sesi ujian berubah — muat ulang halaman untuk memuat ulang status lamaran Anda.';
      render();
      return;
    }
    var k2 = lam2.kompetensi;
    k2.startedAt = res.body.startedAt;
    k2.qIds = qIds;
    k2.jmlUmum = res.body.jmlUmum; k2.jmlKhusus = res.body.jmlKhusus;
    /* v1.9.8: permutasi opsi per sesi (acakOpsi) — tanpa kunci jawaban;
       klien menampilkan opsi teracak dan mengirim indeks asli saat menjawab */
    window._examOptMap = res.body.optMap || null;
    if(!k2.answers) k2.answers = {};
    if(!k2.flags) k2.flags = [];
    /* bila sebagian soal belum tersinkron lokal (bank baru diubah), tarik
       sekali lagi lalu gunakan yang tersedia — server tetap menilai dari
       daftar lengkap yang tersimpan. */
    window._exam = { lamId: lam2.id, qIds: qIds, qs: qs, idx: 0 };
    if(qs.length < qIds.length){
      if(window.SirekSync && window.SirekSync.pullNow){
        window.SirekSync.pullNow({ silent:true }).then(function(){ render(); }).catch(function(){ render(); });
        return;
      }
    }
    audit(me().id,'START_CBT', lam2.id, 'Ujian dimulai — ' + (res.body.jmlUmum + res.body.jmlKhusus) + ' soal (' + res.body.jmlUmum + ' umum + ' + res.body.jmlKhusus + ' khusus) — batas ' + fmtDT(res.body.deadline));
    saveDB();
    render();
  }).catch(function(e){
    window._examLoading = false;
    window._examError = 'Koneksi ke layanan ujian gagal (' + esc(String(e && e.message || e)) + '). Periksa jaringan Anda, lalu muat ulang halaman.';
    render();
  });
}
function examRender(){
  var lam = DB.lamaran.find(function(l){ return l.id === window._exam.lamId; });
  var k = lam.kompetensi;
  var nowT = now();
  var deadline = Number(k.startedAt) + k.jadwal.durMin*60e3;
  if(nowT > deadline){ finalizeExam(lam, true); return '<div class="exam-wrap"><div class="exam-main card" style="margin-top:60px"><div class="empty">' + I('clock') + '<h4>Waktu ujian telah berakhir</h4><p>Jawaban Anda telah dikumpulkan otomatis.</p><button class="btn btn-pri" data-nav="#/pelamar/cbt">Kembali</button></div></div></div>'; }
  var total = window._exam.qIds.length;
  return '<div class="exam-wrap">' +
    '<div class="exam-top"><div class="row" style="line-height:0">' + logoSVG('icon', 30) + '<div style="line-height:1.3"><b class="h-font">Test Kompetensi — CBT</b><div class="tiny muted">' + lam.id + ' · ' + total + ' soal (' + (k.jmlUmum||20) + ' umum + ' + (k.jmlKhusus||100) + ' khusus profesi lowongan Anda)</div></div></div>' +
    '<div class="row"><span class="count-chip" id="exam-timer">' + I('timer') + ' <span id="exam-time">--:--</span></span>' +
    '<button class="btn btn-pri btn-sm" data-action="confirm-submit-exam">' + I('send') + ' Kumpulkan</button></div></div>' +
    '<div class="exam-main"><div class="mb-16" id="exam-pal">' + examPaletteHTML() + '</div>' +
    '<div id="exam-q">' + examQuestionHTML() + '</div></div>' +
    '<div class="exam-foot"><button class="btn btn-out" data-action="exam-prev">' + I('chevL') + ' Sebelumnya</button>' +
    '<span class="tiny muted hide-sm" style="flex:1;text-align:center">Jawaban tersimpan otomatis — jangan tutup halaman sebelum mengumpulkan</span>' +
    '<button class="btn btn-pri" data-action="exam-next">Selanjutnya ' + I('chevR') + '</button></div></div>';
}
function logoInline(){ return ''; } /* sisa stub lama — tak dipanggil (audit v1.3.14) */
function examPaletteHTML(){
  var k = myLamaran().find(function(l){ return l.id === window._exam.lamId; }).kompetensi;
  return '<div class="card card-b tight"><div class="between wrap mb-8"><b class="small h-font">Navigasi Soal</b><span class="tiny muted">' + Object.keys(k.answers).length + '/' + window._exam.qIds.length + ' terjawab</span></div>' +
    '<div class="q-pal">' + window._exam.qIds.map(function(qid, i){
      var cls = k.answers[qid] !== undefined ? ' ans' : '';
      if(i === window._exam.idx) cls += ' cur';
      var flag = k.flags.indexOf(qid) !== -1 ? '<span class="flag"></span>' : '';
      return '<button data-action="exam-goto" data-i="' + i + '">' + (i+1) + flag + '</button>';
    }).join('') + '</div></div>';
}
function examQuestionHTML(){
  var lam = myLamaran().find(function(l){ return l.id === window._exam.lamId; });
  var k = lam.kompetensi;
  var q = window._exam.qs && window._exam.qs[window._exam.idx];
  if(!q){ return '<div class="q-card"><div class="q-text">Soal tidak tersedia — menunggu sinkronisasi data…</div></div>'; }
  var sel = k.answers[q.id];
  /* v1.9.8: urutan opsi per sesi (acakOpsi) — tampilan mengikuti permutasi
     server; sel tersimpan sebagai INDEKS ASLI sehingga pembandingan memakai
     perm[i]; tanpa permutasi, urutan bank tetap. */
  var perm = (window._examOptMap && window._examOptMap[q.id]) || null;
  var optList = perm ? perm.map(function(oi){ return q.options[oi]; }) : q.options;
  var selDisp = function(i){ return perm ? (perm[i] === sel) : (sel === i); };
  return '<div class="q-card"><div class="between mb-8"><span class="q-num">Soal ' + (window._exam.idx+1) + ' dari ' + window._exam.qIds.length + '</span>' +
    '<button class="btn btn-ghost btn-sm" data-action="exam-flag">' + I('flag') + (k.flags.indexOf(q.id) !== -1 ? ' Tandai' : ' Tandai') + '</button></div>' +
    '<div class="q-text">' + esc(q.text) + '</div>' +
    /* v1.7.7: huruf opsi sampai E (soal bisa 4 atau 5 opsi) */
    optList.map(function(opt, i){
      return '<div class="q-opt' + (selDisp(i) ? ' sel' : '') + '" data-action="exam-answer" data-qid="' + q.id + '" data-i="' + i + '"><span class="opt-key">' + 'ABCDE'[i] + '</span><span>' + esc(opt) + '</span></div>';
    }).join('') + '</div>';
}
function examAnswer(qid, i){
  var lam = myLamaran().find(function(l){ return l.id === window._exam.lamId; });
  /* v1.9.8: jawaban disimpan sebagai INDEKS ASLI bank — klik pada opsi
     teracak dipetakan dulu melalui permutasi sesi (server juga memetakan
     ulang saat menilai; konsisten dua sisi). */
  var perm = (window._examOptMap && window._examOptMap[qid]) || null;
  lam.kompetensi.answers[qid] = perm ? perm[i] : i;
  saveDB();
  document.getElementById('exam-q').innerHTML = examQuestionHTML();
  document.getElementById('exam-pal').innerHTML = examPaletteHTML();
}
function examGoto(i){ window._exam.idx = i; document.getElementById('exam-q').innerHTML = examQuestionHTML(); document.getElementById('exam-pal').innerHTML = examPaletteHTML(); }
function examNext(){ if(window._exam.idx < window._exam.qIds.length-1){ examGoto(window._exam.idx+1); } else { toast('Ini soal terakhir — periksa jawaban lalu kumpulkan.','info'); } }
function examPrev(){ if(window._exam.idx > 0){ examGoto(window._exam.idx-1); } }
function examFlag(){
  var lam = myLamaran().find(function(l){ return l.id === window._exam.lamId; });
  var qid = window._exam.qIds[window._exam.idx];
  var fi = lam.kompetensi.flags.indexOf(qid);
  if(fi === -1) lam.kompetensi.flags.push(qid); else lam.kompetensi.flags.splice(fi,1);
  saveDB();
  document.getElementById('exam-q').innerHTML = examQuestionHTML();
  document.getElementById('exam-pal').innerHTML = examPaletteHTML();
}
function confirmSubmitExam(){
  var lam = myLamaran().find(function(l){ return l.id === window._exam.lamId; });
  var un = window._exam.qIds.length - Object.keys(lam.kompetensi.answers||{}).length;
  confirmDialog('Kumpulkan Jawaban?', (un > 0 ? '<b>' + un + ' soal belum terjawab.</b> ' : '') + 'Setelah dikumpulkan, jawaban tidak dapat diubah. Penilaian dilakukan di server.', 'Ya, Kumpulkan', function(){ finalizeExam(lam, false); }, false);
}
/* v1.8.4: pengumpulan & penilaian server-side — kunci jawaban tidak pernah
   ada di browser pelamar sehingga skor tidak dapat dihitung (atau dimanipulasi)
   di klien. Jawaban di luar daftar soal sesi diabaikan server. */
function finalizeExam(lam, auto){
  var u = me();
  if(!lam || lam.kompetensi.status !== 'dijadwalkan'){ closeModal(); nav('#/pelamar/cbt'); return; }
  var k = lam.kompetensi;
  var okBtn = document.querySelector('[data-action="modal-ok"]');
  if(okBtn){ okBtn.disabled = true; okBtn.textContent = 'Mengumpulkan…'; }
  window.SirekSync.fetchAuthed('api/cbt', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'submit', answers: k.answers || {} }),
  }).then(function(r){
    return r.json().then(function(j){ return { status: r.status, body: j }; });
  }).then(function(res){
    if(okBtn){ okBtn.disabled = false; okBtn.textContent = 'Ya, Kumpulkan'; }
    if(res.status !== 200 || !res.body || !res.body.ok){
      closeModal();
      toast((res.body && res.body.message) || 'Pengumpulan gagal — jawaban Anda masih tersimpan. Coba kumpulkan lagi.', 'err');
      render();
      return;
    }
    k.status = 'selesai'; k.score = res.body.score; k.mode = 'cbt'; k.completedAt = now(); k.auto = !!auto || !!res.body.auto;
    if(res.body.correct !== undefined){ k.jmlBenar = res.body.correct; k.jmlSoal = res.body.total; }
    audit(u.id,'SUBMIT_CBT', lam.id, (auto ? 'Auto-submit (waktu habis) — ' : '') + 'Nilai ' + k.score + ' — dinilai server');
    saveDB(); closeModal();
    window._exam = null;
    toast('Ujian dikumpulkan. Nilai: ' + k.score, 'ok');
    if(window.SirekSync && window.SirekSync.pullNow){
      window.SirekSync.pullNow({ silent:true }).catch(function(){});
    }
    location.hash = '#/pelamar/cbt';
    render();
  }).catch(function(e){
    if(okBtn){ okBtn.disabled = false; okBtn.textContent = 'Ya, Kumpulkan'; }
    toast('Pengumpulan gagal (' + String(e && e.message || e) + ') — jawaban Anda masih tersimpan lokal. Coba lagi.', 'err');
  });
}

/* ---------- Pelamar: Hasil akhir ---------- */
function hasilView(){
  var lams = myLamaran().filter(function(l){ return l.stage === 'hasil'; });
  if(!lams.length) return pageHead('Hasil Akhir') + '<div class="card">' + emptyState('award','Belum ada hasil','Hasil akhir muncul setelah Anda menyelesaikan seluruh tahapan seleksi.','') + '</div>';
  var w = DB.settings.weights;
  return pageHead('Hasil Akhir', 'Skor gabungan dari Test Kompetensi, Wawancara, dan Test Kesehatan sesuai bobot komite.') +
  lams.map(function(l){
    var lo = lowonganOf(l);
    var pub = DB.settings.resultsPublished;
    var f = l.hasil.final;
    var card = '<div class="card mb-16"><div class="card-h"><div><h3 class="h-font">' + esc(lo ? lo.jabatan : '-') + ' ' + jalurBadge(lo ? lo.jalur : '') + '</h3><div class="ch-desc mono">' + l.id + '</div></div>' +
      (pub && l.hasil.statusAkhir ? badge(l.hasil.statusAkhir) : '<span class="badge b-warn">' + I('clock') + ' Belum diumumkan</span>') + '</div><div class="card-b">';
    if(f === null){
      card += emptyState('clock','Skor belum lengkap','Menunggu input seluruh komponen penilaian.','');
    } else if(!pub){
      card += '<div class="between wrap"><div class="row"><div class="ring" data-ring="' + f + '">' + ringSVG(f) + '<div class="ring-c"><span class="ring-num">' + fmtNum(f) + '</span><span class="tiny muted">Skor Gabungan</span></div></div>' +
        '<div class="small muted">Skor Anda telah tersusun namun <b>belum diumumkan resmi</b> oleh komite.<br>Pengumuman akan muncul di halaman ini dan notifikasi Anda.</div></div>' + scoreBreakdown(l, w) + '</div>';
    } else {
      card += '<div class="between wrap"><div class="row"><div class="ring" data-ring="' + f + '">' + ringSVG(f) + '<div class="ring-c"><span class="ring-num">' + fmtNum(f) + '</span><span class="tiny muted">Skor Gabungan</span></div></div>' +
        '<div><div class="big-num">' + (l.hasil.statusAkhir === 'LULUS' ? '<span style="color:var(--ok)">LULUS</span>' : '<span style="color:var(--danger)">TIDAK LULUS</span>') + '</div>' +
        '<div class="small muted mt-4">Peringkat <b>' + (l.hasil.rank||'-') + '</b> dari peserta formasi yang sama<br>Passing grade: ' + DB.settings.passingGrade + ' · Diumumkan ' + fmtDT(DB.settings.publishedAt) + '</div></div></div>' +
        scoreBreakdown(l, w) + '</div>';
    }
    return card + '</div></div>';
  }).join('');
}
function scoreBreakdown(l, w){
  return '<div class="card-flat" style="min-width:260px;flex:1"><div class="table-wrap"><table class="tbl tbl-mini" style="min-width:0"><thead><tr><th>Komponen</th><th>Nilai</th><th>Bobot</th></tr></thead><tbody>' +
    '<tr><td>Test Kompetensi (CBT)</td><td><b>' + fmtNum(l.kompetensi.score||0) + '</b></td><td>' + w.kompetensi + '%</td></tr>' +
    '<tr><td>Wawancara (Kepribadian + Loyalitas)</td><td><b>' + fmtNum(l.wawancara.scores ? l.wawancara.scores.final : 0) + '</b></td><td>' + w.wawancara + '%</td></tr>' +
    '<tr><td>Test Kesehatan (MMPI + Lab)</td><td><b>' + fmtNum(l.kesehatan.final||0) + '</b></td><td>' + w.kesehatan + '%</td></tr>' +
    '<tr><td class="h-font">SKOR GABUNGAN</td><td><b class="h-font" style="color:var(--teal)">' + fmtNum(l.hasil.final) + '</b></td><td>100%</td></tr>' +
  '</tbody></table></div></div>';
}

/* ---------- Notifikasi (shared) ---------- */
function notifikasiView(){
  var u = me();
  var list = DB.notifs.filter(function(n){ return n.userId === u.id; }).slice().reverse();
  setTimeout(function(){
    var changed = false;
    list.forEach(function(n){ if(!n.read){ n.read = true; changed = true; } });
    if(changed){ saveDB(); var b = document.querySelector('[data-nav="#/notifikasi"] .dot-badge'); }
  }, 1500);
  return pageHead('Notifikasi', 'Semua pembaruan tahapan seleksi, jadwal, dan pengumuman.') +
    '<div class="between mb-12"><span class="small muted">' + list.length + ' notifikasi</span><button class="btn btn-out btn-sm" data-action="del-notifs">Bersihkan Semua</button></div>' +
    '<div class="card">' + (list.length ? list.map(notifItemHTML).join('') : emptyState('bell','Tidak ada notifikasi','Notifikasi akan muncul saat ada pembaruan.','')) + '</div>';
}
function notifItemHTML(n){
  var icMap = {ok:['checkc','si-em'], err:['xc','si-dan'], warn:['alert','si-warn'], info:['info','si-info']};
  var m = icMap[n.type] || icMap.info;
  return '<div class="notif-item' + (n.read ? '' : ' unread') + '">' +
    '<div class="notif-ico ' + m[1] + '">' + I(m[0]) + '</div>' +
    '<div style="flex:1"><div class="notif-title">' + esc(n.title) + '</div><div class="notif-body">' + esc(n.body) + '</div>' +
    '<div class="notif-time">' + fmtDT(n.ts) + ' · ' + timeAgo(n.ts) + '</div></div>' +
    (!n.read ? '<div class="unread-dot"></div>' : '') +
    (n.link ? '<button class="btn btn-out btn-sm" data-nav="' + n.link + '">Buka</button>' : '') + '</div>';
}
function clearNotifs(){
  var u = me();
  confirmDialog('Bersihkan notifikasi?', 'Seluruh notifikasi Anda akan dihapus permanen.', 'Hapus', function(){
    DB.notifs = DB.notifs.filter(function(n){ return n.userId !== u.id; });
    saveDB(); toast('Notifikasi dibersihkan.', 'ok'); render();
  }, true);
}

/* ---------- Buku Panduan Pelamar (hanya bisa dibaca) ---------- */
function panduanView(){
  var inst = esc(DB.settings.instansi);
  var W = DB.settings.weights || {}, WW = DB.settings.wWawancara || {}, WK = DB.settings.wKesehatan || {};
  function acc(no, judul, body, open){
    return '<details class="pdg-acc"' + (open ? ' open' : '') + '><summary><span class="pdg-num">' + no + '</span><b>' + judul + '</b>' + I('arrowR') + '</summary><div class="pdg-body">' + body + '</div></details>';
  }
  function ul(items){ return '<ul class="pdg-ul">' + items.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul>'; }
  var flow = STAGES.map(function(s){
    return '<div class="pdg-step">' + I(s.icon) + '<h5>' + s.label + '</h5><p>' + s.desc + '</p></div>';
  }).join('');
  var docsRows = DOC_TYPES.map(function(d){
    return '<tr><td>' + esc(d.label) + '</td><td style="width:120px">' + (d.req ? '<span class="badge b-dan">Wajib</span>' : '<span class="badge b-gray">Opsional</span>') + '</td></tr>';
  }).join('');
  var stRows =
    '<tr><td><span class="badge b-gray">menunggu</span></td><td>Dokumen sudah diunggah dan menunggu diperiksa operator.</td></tr>' +
    '<tr><td><span class="badge b-ok">valid</span></td><td>Dokumen diterima dan memenuhi ketentuan.</td></tr>' +
    '<tr><td><span class="badge b-warn">perlu_perbaikan</span></td><td>Operator mencatat masalah — unggah ulang dokumen yang benar segera.</td></tr>';

  return pageHead('Panduan Pelamar', 'Langkah demi langkah mengikuti rekrutmen ' + inst + ' — dari pembuatan akun hingga pengumuman hasil akhir.') +
  '<div class="pdg-wrap" oncontextmenu="return false">' +
    '<div class="pdg-banner">' + I('eye') + '<div><b>Panduan ini hanya dapat dibaca di dalam aplikasi</b><span class="small">Tidak tersedia tombol unduh atau cetak. Catat poin penting bila diperlukan.</span></div><span class="badge b-teal ml-auto">Hanya Baca</span></div>' +
    '<div class="card" style="margin-bottom:22px"><div class="card-b"><h3 class="h-font" style="margin-bottom:10px">Alur Seleksi — 5 Tahap</h3><div class="pdg-flow">' + flow + '</div>' +
      '<div class="pdg-formula">' +
        '<div class="pdg-fbox"><b>' + (W.kompetensi||0) + '%</b><span>Test Kompetensi</span></div><b class="muted">+</b>' +
        '<div class="pdg-fbox"><b>' + (W.wawancara||0) + '%</b><span>Wawancara</span></div><b class="muted">+</b>' +
        '<div class="pdg-fbox"><b>' + (W.kesehatan||0) + '%</b><span>Test Kesehatan</span></div><b class="muted">=</b>' +
        '<div class="pdg-fbox"><b>' + esc(String(DB.settings.passingGrade)) + '</b><span>Nilai kelulusan akhir (passing grade)</span></div>' +
      '</div></div></div>' +

    acc(1, 'Persiapan Sebelum Mendaftar', ul([
      '<b> Satu alamat email aktif</b> — seluruh notifikasi (jadwal, hasil verifikasi, pengumuman) dikirim melalui notifikasi akun yang terhubung dengan email Anda.',
      '<b>Pindai dokumen</b> menjadi berkas digital: dokumen persyaratan wajib <b>PDF</b>, foto pelamar wajib <b>JPG/JPEG/PNG</b>, jelas tidak terpotong, ukuran <b>100\u2013250 KB</b> untuk dokumen dan <b>300\u2013500 KB</b> untuk foto (unggahan di luar rentang ditolak sistem).',
      '<b>Baca persyaratan lowongan</b> di menu <b>Lowongan</b> — perhatikan kuota, kualifikasi pendidikan, batas usia, dan <b>tenggat (deadline)</b> pendaftaran.',
      'Pelamar nakes (perawat, analis, apoteker, dll.): pastikan <b>STR aktif</b> dan siapkan sertifikat pelatihan pendukung (BHD, PPI, dan sejenisnya).'
    ]), true) +

    acc(2, 'Membuat Akun & Masuk', ul([
      'Buka halaman <b>Daftar</b> dari landing page, isi nama lengkap, email, dan kata sandi (minimal 8 karakter).',
      'Setelah akun dibuat, masuk melalui halaman <b>Masuk</b> dengan email dan kata sandi Anda.',
      'Gunakan <b>satu akun untuk satu orang</b>. Akun ganda untuk orang yang sama dapat menyebabkan kebingungan status lamaran.',
      'Kata sandi dapat diganti kapan saja di menu <b>Profil</b> → Ganti Kata Sandi. Foto profil juga dapat diunggah di menu yang sama.'
    ])) +

    acc(3, 'Melengkapi Biodata', ul([
      'Buka menu <b>Biodata</b> dan isi seluruh data: NIK (16 digit sesuai KTP), tempat/tanggal lahir, alamat, nomor WhatsApp, serta data fisik (tinggi dan berat badan digunakan pada tahap test kesehatan).',
      'Tambahkan <b>riwayat pendidikan</b> (jenjang, institusi, jurusan, tahun lulus) dan <b>pengalaman kerja/organisasi</b> dengan tombol <b>+ Tambah</b>.',
      'Pastikan jurusan dan jenjang pendidikan <b>sesuai kualifikasi formasi</b> yang dipilih — ketidaksesuaian berisiko ditolak saat verifikasi berkas.',
      'Klik <b>Simpan</b> dan pastikan muncul notifikasi "tersimpan".'
    ])) +

    acc(4, 'Mengunggah Dokumen', '<p>Buka menu <b>Dokumen</b>, pilih file untuk setiap jenis dokumen berikut:</p>' +
      '<table class="pdg-tbl"><thead><tr><th>Jenis Dokumen</th><th>Wajib?</th></tr></thead><tbody>' + docsRows + '</tbody></table>' + ul([
      'Dokumen <b>PDF 100\u2013250 KB</b>, foto <b>JPG/JPEG/PNG 300\u2013500 KB</b> — kompres/pindai dengan resolusi cukup agar tetap terbaca.',
      'Dokumen wajib yang belum diunggah membuat lamaran belum dapat diverifikasi operator.',
      'STR hanya wajib bagi formasi nakes; sertifikat kompetensi diunggah bila dimiliki.',
      'Periksa <b>status tiap dokumen</b> pada tabel verifikasi di halaman Dokumen:'
    ]) +
      '<table class="pdg-tbl"><thead><tr><th>Status</th><th>Arti</th></tr></thead><tbody>' + stRows + '</tbody></table>' +
      '<div class="pdg-note">Dokumen berstatus <b>perlu_perbaikan</b> wajib diunggah ulang; selama belum diperbaiki, keputusan berkas dapat tertunda.</div>') +

    acc(5, 'Memilih Lowongan & Mengajukan Lamaran', ul([
      'Buka menu <b>Lowongan</b> — tersedia jalur <b>BLUD, Penugasan Khusus Daerah, BKKD, Kontrak Perorangan, dan Pihak Ketiga</b> sesuai kebutuhan ' + inst + '.',
      'Baca detail formasi: kode lowongan, unit penempatan, kuota, kualifikasi, rincian tugas, dan batas waktu pendaftaran.',
      'Klik <b>Lamar</b> pada formasi pilihan Anda. Sistem menerbitkan <b>nomor lamaran (L-xxxx)</b> yang menjadi acuan pada seluruh tahapan.',
      'Pantau progres di menu <b>Status Lamaran</b> — setiap tahapan bergerak otomatis setelah keputusan panitia, dan Anda menerima notifikasi pada setiap perubahan.'
    ])) +

    acc(6, 'Seleksi Berkas oleh Operator', ul([
      'Operator Berkas memeriksa kelengkapan biodata dan keabsahan dokumen yang Anda unggah.',
      'Hasil verifikasi: <b><span class="badge b-ok">diterima</span></b> (lanjut ke Test Kompetensi) atau <b><span class="badge b-dan">ditolak</span></b> beserta alasan yang tercantum jelas.',
      'Pastikan menggantikan dokumen yang ditandai perlu_perbaikan <b>sebelum</b> operator mengambil keputusan.'
    ])) +

    acc(7, 'Hak Sanggah (' + esc(String(DB.settings.sanggahDays)) + ' Hari)', ul([
      'Bila berkas Anda <b>ditolak</b>, Anda berhak mengajukan <b>sanggah</b> (keberatan) maksimal ' + esc(String(DB.settings.sanggahDays)) + ' hari sejak keputusan.',
      'Ajukan melalui menu <b>Status Lamaran</b> pada kartu lamaran yang ditolak — tulis alasan sanggah Anda, lalu kirim.',
      'Operator kembali menilai sanggah; hasilnya Anda terima melalui notifikasi.',
      'Batas ' + esc(String(DB.settings.sanggahDays)) + ' hari berlaku ketat — melewati batas, sanggah <b>ditutup otomatis</b> dan keputusan berkas bersifat final.'
    ])) +

    acc(8, 'Test Kompetensi (CBT)', ul([
      'Peserta yang lolos berkas dijadwalkan Test Kompetensi berbasis komputer oleh Tim Penguji; jadwal muncul di menu <b>Test Kompetensi</b> dan notifikasi.',
      'Ujian <b>terbuka sesuai jadwal</b> (umumnya durasi 60 menit). Masuk tepat waktu — waktu ujian berjalan sejak Anda memulai.',
      'Fitur ujian: navigasi antar soal, penanda <b>ragu-ragu</b>, dan penyimpanan jawaban otomatis. Waktu tersisa tampil di layar.',
      'Jika waktu habis, jawaban <b>dikumpulkan otomatis</b>. Skor tampil setelah pengumpulan; kelulusan tahap ini ditetapkan panitia terhadap nilai kelulusan instansi.'
    ])) +

    acc(9, 'Wawancara & Test Kesehatan', ul([
      '<b>Wawancara</b>: jadwal berisi tanggal, lokasi/ruang, dan pewawancara. Penilaian mencakup <b>kepribadian</b> (bobot ' + esc(String(WW.kepribadian||0)) + '%) dan <b>loyalitas</b> (bobot ' + esc(String(WW.loyalitas||0)) + '%) — berpakaian rapi, datang tepat waktu, jawab dengan jujur dan terstruktur.',
      '<b>Test Kesehatan</b> terdiri dari <b>MMPI</b> (bobot ' + esc(String(WK.mmpi||0)) + '%) dan <b>pemeriksaan laboratorium</b> (bobot ' + esc(String(WK.lab||0)) + '%).',
      'Ikuti instruksi jadwal: contoh <b>puasa 10 jam</b> sebelum pengambilan sampel darah dan membawa kartu identitas ke lokasi test.',
      'Perubahan jadwal oleh panitia selalu disertai notifikasi baru.'
    ])) +

    acc(10, 'Hasil Akhir & Pengumuman', ul([
      'Skor akhir dihitung berbobot: <b>' + (W.kompetensi||0) + '% Test Kompetensi + ' + (W.wawancara||0) + '% Wawancara + ' + (W.kesehatan||0) + '% Test Kesehatan</b>.',
      'Hasil dipublikasikan oleh instansi melalui menu <b>Hasil Akhir</b> — menu ini aktif (terbuka) hanya setelah pengumuman resmi, dan Anda menerima notifikasi saat hasil terbit.',
      'Kelulusan ditetapkan terhadap <b>nilai kelulusan ' + esc(String(DB.settings.passingGrade)) + '</b> dan ketersediaan kuota formasi.',
      'Seluruh nilai dan keputusan tercatat pada <b>audit log</b> yang tidak dapat diubah — proses dijamin transparan dan dapat diaudit.'
    ])) +

    acc(11, 'Ketentuan Penting', ul([
      '<b>Kejujuran dokumen</b>: dokumen palsu atau manipulasi data menyebabkan diskualifikasi seketika pada tahap mana pun.',
      'Pastikan nomor WhatsApp dan email aktif selama periode rekrutmen.',
      'Periksa notifikasi (ikon lonceng pada bilah atas) secara rutin — jadwal dan keputusan diumumkan melalui jalur ini.',
      'Bantuan: hubungi <b>Unit Pengelola Rekrutmen, Sekretariat ' + inst + '</b> melalui kanal resmi instansi.'
    ])) +
  '</div>';
}

/* ---------- Profil (shared) ---------- */
function sec2faHTML(){
  /* v1.12.0: kartu Two-Factor Authentication — wajib Superadmin & Operator */
  var u = me();
  var trs = (Array.isArray(u.roles) && u.roles.length) ? u.roles : [u.role];
  var isTarget = (trs || []).some(function(r){ return r === 'superadmin' || r === 'operator'; });
  if(!isTarget) return '';
  var nag = false;
  try { nag = localStorage.getItem('sirek-2fa-nag') === u.id; } catch(e){}
  return '<div class="card mt-16" id="card-2fa"><div class="card-h"><div><h3 class="h-font">' + I('checkc') + ' Verifikasi Dua Langkah (2FA)</h3>' +
    '<div class="ch-desc">Lapisan keamanan kedua berbasis TOTP (Google Authenticator / Microsoft Authenticator). Kode berotasi tiap 30 detik; kode pemulihan sekali-pakai disediakan saat aktivasi.</div></div>' +
    '<span id="2fa-status-badge" class="badge b-gray">Memeriksa…</span></div><div class="card-b">' +
    (nag ? '<div class="callout warn mb-8">' + I('alert') + '<div><b>Aktivasi 2FA wajib</b> untuk Superadmin dan Operator. Aktifkan sekarang melalui tombol di bawah.</div></div>' : '') +
    '<div class="row" style="gap:8px" id="2fa-actions">' +
    '<button class="btn btn-pri btn-sm" data-action="2fa-setup">' + I('checkc') + ' Aktivasi / Pasang 2FA</button>' +
    '<button class="btn btn-out btn-sm" data-action="2fa-disable">' + I('trash') + ' Nonaktifkan 2FA</button>' +
    '<button class="btn btn-out btn-sm" data-action="2fa-refresh">' + I('search') + ' Perbarui Status</button>' +
    '</div><div class="tiny muted mt-8">Secret disimpan TERENKRIPSI (AES-256-GCM) di server; penonaktifan memerlukan kata sandi + verifikasi OTP/recovery code.</div>' +
    '</div></div>';
}
function secDataHTML(){
  /* v1.12.0: panel Keamanan Data — karantina penghapusan massal + alert penurunan data */
  if(!canDo(['superadmin'])) return '';
  var ss = window.SirekSync || {};
  var hold = ss.massHoldState ? ss.massHoldState() : null;
  var alr = ss.dataAlertState ? ss.dataAlertState() : null;
  var rows = '';
  if(hold){
    Object.keys(hold).forEach(function(t){
      rows += '<div class="between wrap mb-8" style="gap:8px"><div><b>' + hold[t].length + ' baris ' + esc(t) + '</b> <span class="tiny muted">diantrikan untuk DIHAPUS dari server — ditahan oleh shield.</span></div>' +
        '<div class="row"><button class="btn btn-out-dan btn-sm" data-action="mass-apply">Konfirmasi Hapus</button>' +
        '<button class="btn btn-out btn-sm" data-action="mass-discard">Buang Maksud Hapus</button></div></div>';
    });
  }
  if(alr){
    Object.keys(alr).forEach(function(t){
      rows += '<div class="between wrap mb-8" style="gap:8px"><div><b class="t-dan">ALERT: ' + esc(t) + '</b> <span class="tiny muted">server tampak menyimpan ' + alr[t].count + ' baris (sebelumnya ' + alr[t].prev + '). Periksa branch DATABASE_URL / indikasi penghapusan. Data lokal dipertahankan.</span></div>' +
        '<button class="btn btn-out btn-sm" data-action="alert-clear">Tandai Pulih</button></div>';
    });
  }
  return '<div class="card mt-16" id="card-secdata"><div class="card-h"><div><h3 class="h-font">' + I('brief') + ' Keamanan Data (shield & alert)</h3>' +
    '<div class="ch-desc">Perlindungan anti-kehilangan: penghapusan massal dari satu perangkat ditahan (karantina) dan penurunan jumlah data server memberi alert — akar insiden kehilangan pelamar &amp; bank soal kini terjaga.</div></div></div><div class="card-b">' +
    (rows || '<div class="small muted">Tidak ada karantina penghapusan atau alert data. Semua aman.</div>') +
    '</div></div>';
}
function profilView(){
  var u = me();
  var p = DB.profiles[u.id] || {};
  return pageHead('Profil Akun') +
  sec2faHTML() + secDataHTML() +
  '<div class="g2">' +
  '<div class="card"><div class="card-h"><h3 class="h-font">Foto Profil</h3></div><div class="card-b">' +
    '<div class="foto-wrap">' + avatarHTML(u, 'width:104px;height:104px;font-size:1.7rem') + '</div>' +
    '<p class="small muted foto-hint">Format JPG/PNG/WebP, maksimal 8 MB. Foto otomatis dipotong persegi dan dikompresi.</p>' +
    '<div class="row" style="justify-content:center">' +
    '<button class="btn btn-pri btn-sm" data-action="pick-foto">' + I('upload') + ' ' + (u.foto ? 'Ganti Foto' : 'Unggah Foto') + '</button>' +
    (u.foto ? '<button class="btn btn-out-dan btn-sm" data-action="del-foto">' + I('trash') + ' Hapus</button>' : '') +
    '</div></div></div>' +
  '<div class="card"><div class="card-h"><h3 class="h-font">Informasi Akun</h3></div><div class="card-b">' +
    '<div class="row mb-16">' + avatarHTML(u, 'width:52px;height:52px;font-size:1rem') +
    '<div><b class="h-font">' + esc(u.name) + '</b><div class="small muted">' + esc(u.email) + '</div></div><span class="badge b-teal ml-auto">' + roleLabel(activeRole()) + '</span></div>' +
    /* v1.4.0: seluruh role yang dipegang + switcher role aktif (multi-role) */
    (function(){
      var rs = userRoles(u);
      var chips = rs.map(function(r){ return '<span class="badge ' + (r === 'superadmin' ? 'b-em' : 'b-gray') + '">' + ROLES[r].label + '</span>'; }).join(' ');
      return '<div class="mb-16"><div class="tiny muted mb-8">Role yang dipegang (maks 3, diatur Superadmin):</div><div class="row wrap">' + chips + '</div></div>' + roleChipsHTML(u);
    })() +
    '<div class="kv">' +
    '<div class="k">Terdaftar</div><div class="v">' + fmtDate(u.createdAt) + '</div>' +
    (userHasRole(u, 'pelamar') ? '<div class="k">NIK</div><div class="v">' + (p.nik ? esc(p.nik) : '—') + '</div><div class="k">WhatsApp</div><div class="v">' + (p.phone ? esc(p.phone) : '—') + '</div>' : '') +
    '<div class="k">Status Akun</div><div class="v">' + (u.active ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-dan">Nonaktif</span>') + '</div>' +
    '</div></div></div>' +
  '<div class="card"><div class="card-h"><h3 class="h-font">Ganti Kata Sandi</h3></div><div class="card-b">' +
    '<form data-form="ganti-pass" novalidate>' +
    '<div class="field"><label>Kata sandi lama</label><input class="input" type="password" id="pw-old" required><div class="f-err" id="pw-old-err"></div></div>' +
    '<div class="form-grid"><div class="field"><label>Sandi baru</label><input class="input" type="password" id="pw-new" required><div class="f-err" id="pw-new-err"></div></div>' +
    '<div class="field"><label>Ulangi sandi baru</label><input class="input" type="password" id="pw-new2" required><div class="f-err" id="pw-new2-err"></div></div></div>' +
    '<button class="btn btn-pri" type="submit">' + I('lock') + ' Perbarui Sandi</button></form>' +
    '<hr class="divider"><button class="btn btn-out-dan" data-action="logout">' + I('logout') + ' Keluar dari Akun</button>' +
  '</div></div></div>';
}
function doLocalPass(u, old, nw, e){
  /* Mode lokal file:// — hash legacy di perangkat (server tidak tersedia). */
  if(!u.pass || u.pass !== hashPass(old)){ fieldErr('pw-old','Kata sandi lama salah.'); return; }
  u.pass = hashPass(nw);
  audit(u.id,'GANTI_SANDI', u.email, 'Kata sandi diperbarui');
  saveDB(); toast('Kata sandi diperbarui.', 'ok'); e.target.reset();
}
function changePass(e){
  e.preventDefault();
  var u = me(); clearErrs(e.target);
  var old = document.getElementById('pw-old').value;
  var nw = document.getElementById('pw-new').value;
  var nw2 = document.getElementById('pw-new2').value;
  var ok = true;
  if(nw.length < 8){ fieldErr('pw-new','Minimal 8 karakter.'); ok = false; }
  if(nw !== nw2){ fieldErr('pw-new2','Konfirmasi tidak sama.'); ok = false; }
  if(!ok) return;
  /* AUDIT v1.3.14: mode server → verifikasi sandi lama & penyimpanan PBKDF2
     dilakukan di server pusat via /api/pass (hash tidak pernah dihitung di
     browser). Sebelum perbaikan ini, pelamar mode server tidak bisa mengganti
     sandi: u.pass tidak pernah turun ke klien (pull tanpa kolom pass) sehingga
     verifikasi lokal selalu gagal. */
  if(window.SirekSync && window.SirekSync.serverPass){
    window.SirekSync.serverPass(nw, old, null).then(function(r){
      if(r && r.ok){
        u.pass = ''; /* hash baru hanya di server — baris users tak akan di-push (guard !pass) */
        audit(u.id,'GANTI_SANDI', u.email, 'Kata sandi diperbarui (server)');
        saveDB(); toast('Kata sandi diperbarui.', 'ok'); e.target.reset();
        return;
      }
      if(r && r.off){ doLocalPass(u, old, nw, e); return; }
      if(r && r.code === 'OLD_PASS'){ fieldErr('pw-old','Kata sandi lama salah.'); return; }
      toast((r && r.err) || 'Gagal mengubah kata sandi. Coba lagi sebentar.', 'err');
    });
    return;
  }
  doLocalPass(u, old, nw, e);
}

/* ---------- Lowongan publik (guest) ---------- */
function lowonganGuestView(){
  var aktif = DB.lowongan.filter(function(lo){ return lo.status === 'aktif'; });
  return '<div class="landing-top"><a href="#/" style="line-height:0">' + logoSVG('full', 34) + '</a>' +
    '<div class="row"><button class="btn btn-out btn-sm" data-nav="#/login">Masuk</button><button class="btn btn-pri btn-sm" data-nav="#/register">Daftar</button></div></div>' +
    '<div class="landing-sec" style="padding-top:26px">' +
    pageHead('Lowongan Tersedia — Periode ' + esc(DB.settings.periode), 'Informasi publik. Untuk melamar, buat akun pelamar dan lengkapi biodata + dokumen.') +
    (aktif.length ? '<div class="grid-auto">' + aktif.map(jobCardHTML).join('') + '</div>' :
      '<div class="card">' + emptyState('brief','Belum ada lowongan aktif','Lowongan akan dibuka oleh unit SDM — pantau halaman ini.','') + '</div>') +
    '<div class="hero-card mt-24"><div class="hc-eyebrow">Siap Melamar?</div><h2>Buat akun dan lengkapi berkas Anda hari ini</h2><p>Proses pendaftaran hanya 3 menit — biodata, dokumen standar, dan pemilihan formasi.</p>' +
    '<div class="hc-actions"><button class="btn btn-white" data-nav="#/register">Daftar Sekarang ' + I('arrowR') + '</button><button class="btn btn-white-out" data-nav="#/">Beranda</button></div></div></div>';
}

/* ---------- Route registration ---------- */
registerRoute('#/',            {fn:landingHTML, public:true, title:'SIREK — Beranda'});
registerRoute('#/pelamar/lowongan-guest', {fn:lowonganGuestView, public:true, title:'Lowongan'});
registerRoute('#/login',       {fn:loginHTML, public:true, guest:true, title:'Masuk'});
registerRoute('#/register',    {fn:registerHTML, public:true, guest:true, title:'Daftar'});
registerRoute('#/app',         {fn:dashboardView, roles:Object.keys(ROLES), title:'Dashboard'});
registerRoute('#/pelamar/biodata', {fn:biodataView, roles:['pelamar'], title:'Biodata'});
registerRoute('#/pelamar/panduan', {fn:panduanView, roles:['pelamar'], title:'Panduan Pelamar'});
registerRoute('#/pelamar/dokumen', {fn:dokumenView, roles:['pelamar'], title:'Dokumen'});
registerRoute('#/pelamar/lowongan',{fn:lowonganView, roles:['pelamar'], title:'Lowongan'});
registerRoute('#/pelamar/lamaran', {fn:lamaranView, roles:['pelamar'], title:'Status Lamaran'});
registerRoute('#/pelamar/cbt',     {fn:cbtView, roles:['pelamar'], title:'Test Kompetensi'});
registerRoute('#/pelamar/ujian',   {fn:examView, bare:true, title:'CBT'});
registerRoute('#/pelamar/hasil',   {fn:hasilView, roles:['pelamar'], title:'Hasil Akhir'});
registerRoute('#/notifikasi',      {fn:notifikasiView, roles:Object.keys(ROLES), title:'Notifikasi'});
registerRoute('#/profil',          {fn:profilView, roles:Object.keys(ROLES), title:'Profil'});
