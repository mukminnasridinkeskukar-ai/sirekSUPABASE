/* ================= SIREK Views: Tim Penguji ================= */

/* ---------- Penguji: Dashboard ---------- */
function pengujiDashboard(){
  /* v1.8.5 RBAC BANK SOAL: dashboard penguji tidak lagi menampilkan data
     bank soal (jumlah soal / kartu "Bank Soal" / tombol "Kelola Soal") —
     fitur eksklusif Superadmin dan DB.questions tidak lagi tersinkron ke
     browser penguji (lihat 09-db-sync.js pullTableNames).
     v1.9.0 UBAC: seluruh daftar dibatasi unit kewenangan (users.units ×
     lowongan.unit) — server menegakkan di /api/sql & /api/sync. */
  var L = staffVisibleLamaran();
  var totalPeserta = L.filter(function(l){ return l.stage === 'kompetensi' || l.kompetensi.status !== 'belum'; }).length;
  var belum = L.filter(function(l){ return l.stage === 'kompetensi' && l.kompetensi.status === 'belum'; });
  var dijadwalkan = L.filter(function(l){ return l.kompetensi.status === 'dijadwalkan'; });
  var selesai = L.filter(function(l){ return l.kompetensi.status === 'selesai'; });
  var avg = selesai.length ? Math.round(selesai.reduce(function(a,l){ return a+(l.kompetensi.score||0); },0)/selesai.length*10)/10 : 0;
  var kesehatan = L.filter(function(l){ return l.stage === 'kesehatan'; });
  var html = '<div class="hero-card mb-24"><div class="hc-eyebrow">Test Kompetensi & Kesehatan</div>' +
    '<h2>' + dijadwalkan.length + ' ujian CBT terjadwal</h2>' +
    '<p>Melaksanakan penjadwalan CBT, pemantauan peserta, input nilai kompetensi, serta pelaksanaan test kesehatan (MMPI & laboratorium).</p>' +
    '<div class="hc-actions"><button class="btn btn-white" data-nav="#/penguji/jadwal">' + I('cal') + ' Jadwalkan Ujian</button><button class="btn btn-white-out" data-nav="#/penguji/nilai">' + I('award') + ' Nilai Kompetensi</button></div></div>';
  /* v1.9.0 UBAC: jumlah peserta per unit kewenangan — kartu dapat diklik →
     pop-up daftar pelamar unit (profil singkat view-only, tanpa NIK) */
  html += unitStatCards('pg', L, 'brief');
  html += '<div class="g4 mb-24">' +
    statCard('p1', totalPeserta, 'Total Peserta Ujian', 'users', 'si-teal', '#/penguji/jadwal') +
    statCard('p2', belum.length, 'Belum Mengikuti Ujian', 'cal', 'si-warn', '#/penguji/jadwal') +
    statCard('p3', dijadwalkan.length, 'Sedang Mengikuti Ujian', 'timer', 'si-info', '#/penguji/jadwal') +
    statCard('p4', selesai.length, 'Sudah Menyelesaikan (rata-rata ' + avg + ')', 'award', 'si-em', '#/penguji/nilai') +
  '</div>';
  var upcoming = dijadwalkan.slice().sort(function(a,b){ return a.kompetensi.jadwal.start - b.kompetensi.jadwal.start; });
  html += '<div class="card"><div class="card-h"><h3 class="h-font">Ujian Terdekat</h3><a class="small semi" href="#/penguji/jadwal">Kelola</a></div>' +
    (upcoming.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Posisi</th><th>Mulai</th><th>Durasi</th><th>Status</th></tr></thead><tbody>' +
      upcoming.slice(0,6).map(function(l){
        var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
        var lo = lowonganOf(l);
        return '<tr><td class="mono">' + l.id + '</td><td>' + esc(u2 ? u2.name : '-') + '</td><td>' + esc(lo ? lo.jabatan : '-') + '</td>' +
          '<td class="td-nowrap">' + fmtDT(l.kompetensi.jadwal.start) + '</td><td>' + l.kompetensi.jadwal.durMin + ' mnt</td><td>' + badge('dijadwalkan') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : emptyState('cal','Belum ada ujian terjadwal','Jadwalkan peserta yang berkasnya telah diterima.','<button class="btn btn-pri" data-nav="#/penguji/jadwal">Buka Penjadwalan</button>')) + '</div>';
  return html;
}

/* ---------- Penguji: Bank soal ---------- */
function bankView(){
  var lo = DB.lowongan;
  /* v1.8.4: panel ketersediaan bank soal. v1.9.8: ambang mengikuti
     Pengaturan CBT (jumlah soal & tingkat kesulitan diatur Superadmin). */
  var av = bankAvailability();
  var cfg = av.cfg;
  var kurang = av.perKode.filter(function(x){ return !x.cukup; });
  /* v1.9.8: filter/pencarian/pengelompokan per kode profesi */
  var F = window._bankF || (window._bankF = { prof:'', q:'', group:false });
  var totalKomposisi = cfg.jmlUmum + cfg.jmlKhusus;
  var kesLabel = cfg.kesulitan === 'semua' ? '' : ' (tingkat ' + cfg.kesulitan + ')';
  var html = pageHead('Bank Soal — Exit Exam (CBT)',
    'Soal pilihan ganda dengan kunci jawaban, dikelompokkan per <b>19 kode profesi resmi</b>. Soal "Umum" dipakai untuk semua formasi; soal ber-tag KODE PROFESI dipakai bersama oleh <b>seluruh formasi profesi itu di unit mana pun</b> (mis. PRW-P untuk Perawat Profesi di RSUD maupun Puskesmas). Komposisi ujian mengikuti Pengaturan CBT: <b>' + totalKomposisi + ' soal (' + cfg.jmlUmum + ' umum + ' + cfg.jmlKhusus + ' khusus per kode profesi)' + kesLabel + '</b>.') +
    /* ---- Ketersediaan untuk CBT (ambang = Pengaturan CBT) ---- */
    '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Ketersediaan Bank Soal untuk CBT</h3><span class="tiny muted">Wajib: ' + cfg.jmlUmum + ' umum + ' + cfg.jmlKhusus + ' khusus per kode profesi' + kesLabel + '</span></div><div class="card-b">' +
    '<div class="row wrap" style="gap:10px">' +
    '<span class="badge ' + (av.umumCukup ? 'b-ok' : 'b-dan') + '">' + (av.umumCukup ? '✓' : '✗') + ' Soal umum: ' + av.umum + '/' + cfg.jmlUmum + '</span>' +
    av.perKode.map(function(x){
      return '<span class="badge ' + (x.cukup ? 'b-ok' : 'b-dan') + '">' + (x.cukup ? '✓' : '✗') + ' ' + esc(x.kode) + ' — ' + x.khusus + '/' + cfg.jmlKhusus + ' khusus' + (x.profKode && x.units ? ' <span class="tiny">(' + esc(x.units) + ')</span>' : '') + '</span>';
    }).join('') +
    '</div>' +
    (kurang.length || !av.umumCukup ? '<div class="callout warn mt-12">' + I('alert') + '<div><b>Ujian belum dapat dimulai</b> untuk ' +
      (av.umumCukup ? '' : 'soal umum (kurang ' + (cfg.jmlUmum - av.umum) + ')') +
      (kurang.length ? (av.umumCukup ? '' : ' dan ') + 'kode: ' + kurang.map(function(x){ return '<b>' + esc(x.kode) + '</b> (kurang ' + (cfg.jmlKhusus - x.khusus) + ')'; }).join(', ') : '') +
      '. Lengkapi bank soal dengan tag kode profesi yang bersangkutan — kekurangan <b>tidak</b> diganti soal dari kelompok lain.</div></div>' : '') +
    (Object.keys(av.orphan).length ? '<div class="callout warn mt-12">' + I('alert') + '<div>Ada ' + Object.keys(av.orphan).reduce(function(a,k){ return a+av.orphan[k]; },0) + ' soal ber-tag kode profesi yang tidak dipakai formasi mana pun (' + Object.keys(av.orphan).join(', ') + ') — periksa tag kode profesi soal.</div></div>' : '') +
    '</div></div>' +
    /* ---- Jumlah soal per profesi (19 kode master) — klik = filter ---- */
    '<div class="card mb-16"><div class="card-h"><h3 class="h-font">Jumlah Soal per Profesi (19 Kode Resmi)</h3><span class="tiny muted">Klik untuk memfilter daftar</span></div><div class="card-b"><div class="row wrap" style="gap:8px">' +
    av.perProfesi.map(function(p){
      var akt = F.prof === p.kode;
      return '<button class="badge ' + (akt ? 'b-teal' : (p.khusus ? 'b-info' : 'b-gray')) + '" data-action="bank-prof" data-k="' + p.kode + '" title="' + esc(p.jabatan) + '">' + p.kode + ' · ' + p.khusus + '</button>';
    }).join('') +
    '<button class="badge ' + (F.prof === 'UMUM' ? 'b-teal' : 'b-gray') + '" data-action="bank-prof" data-k="UMUM">Umum · ' + DB.questions.filter(function(q){ return !q.profKode && !q.lowonganId; }).length + '</button>' +
    '</div></div></div>' +
    /* ---- Pengaturan CBT (Superadmin) ---- */
    (canDo(['superadmin'])
      ? '<div class="card mb-16"><div class="card-h"><h3 class="h-font">' + I('filter') + ' Pengaturan CBT</h3><span class="tiny muted">Berlaku untuk semua peserta — sesi yang sudah berjalan tidak berubah</span></div><div class="card-b">' +
        '<div class="form-grid">' +
        '<div class="field"><label>Jumlah Soal Umum</label><input class="input" type="number" min="1" max="200" id="cs-umum" value="' + cfg.jmlUmum + '"></div>' +
        '<div class="field"><label>Jumlah Soal Khusus (per profesi)</label><input class="input" type="number" min="1" max="300" id="cs-khusus" value="' + cfg.jmlKhusus + '"></div>' +
        '<div class="field"><label>Durasi Default (menit)</label><input class="input" type="number" min="5" max="300" id="cs-dur" value="' + cfg.durMin + '"><div class="f-hint">Dipakai bila penjadwalan tanpa durasi khusus.</div></div>' +
        '<div class="field"><label>Tingkat Kesulitan Ujian</label><select class="select" id="cs-kesulitan">' +
          ['semua','mudah','sedang','sulit'].map(function(k){ return '<option value="' + k + '"' + (cfg.kesulitan === k ? ' selected' : '') + '>' + (k === 'semua' ? 'Semua tingkat (campuran)' : k.charAt(0).toUpperCase() + k.slice(1)) + '</option>'; }).join('') +
        '</select><div class="f-hint">Soal tanpa tingkat dianggap <b>Sedang</b>. Bank dihitung ulang sesuai tingkat ini.</div></div>' +
        '<div class="field"><label>Pengacakan</label><label class="row" style="gap:8px"><input type="checkbox" id="cs-acak-soal"' + (cfg.acakSoal ? ' checked' : '') + ' style="accent-color:var(--teal);width:16px;height:16px"> Acak urutan soal per peserta</label>' +
        '<label class="row" style="gap:8px mt-8"><input type="checkbox" id="cs-acak-opsi"' + (cfg.acakOpsi ? ' checked' : '') + ' style="accent-color:var(--teal);width:16px;height:16px"> Acak urutan pilihan jawaban (per sesi)</label></div>' +
        '<div class="field"><label>&nbsp;</label><button class="btn btn-pri" data-action="cbt-set">' + I('checkc') + ' Simpan Pengaturan CBT</button></div>' +
        '</div>' +
        '<div class="callout info mt-8">' + I('info') + '<div>CBT otomatis mengambil soal <b>sesuai kode profesi lowongan peserta</b> — soal profesi lain tidak pernah muncul. Perubahan berlaku untuk sesi/alokasi baru; peserta yang ujiannya sudah berjalan tetap memakai komposisi saat alokasinya dibuat (riwayat &amp; nilai aman).</div></div>' +
        '</div></div>'
      : '') +
    /* ---- Toolbar filter + aksi ---- */
    '<div class="between wrap mb-16"><span class="small muted">' + DB.questions.length + ' soal tersimpan' + (F.prof || F.q ? ' · ' + DB.questions.filter(function(q){ return bankMatch(q, F); }).length + ' cocok filter' : '') + '</span>' +
    (canDo(['superadmin'])
      ? '<div class="row" style="gap:8px">' +
        '<button class="btn btn-out btn-sm" data-action="q-template-csv">' + I('download') + ' Unduh Template CSV</button>' +
        '<button class="btn btn-out btn-sm" data-action="q-import-csv">' + I('upload') + ' Upload CSV</button>' +
        '<button class="btn btn-out btn-sm" data-action="q-export-csv">' + I('ext') + ' Ekspor CSV' + (F.prof ? ' (' + F.prof + ')' : '') + '</button>' +
        /* v2.2.0: ekspor Excel & PDF mengikuti filter aktif (registry DTUI 'soal') */
        '<button class="btn btn-ghost btn-sm" data-action="dt-export" data-menu="soal" data-fmt="xlsx">' + I('download') + ' Excel</button>' +
        '<button class="btn btn-ghost btn-sm" data-action="dt-export" data-menu="soal" data-fmt="pdf">' + I('download') + ' PDF</button>' +
        '<button class="btn btn-out btn-sm" data-action="q-export-json">' + I('download') + ' Ekspor JSON (backup)</button>' +
        '<button class="btn btn-out btn-sm" data-action="q-restore-json">' + I('upload') + ' Restore JSON</button>' +
        '<button class="btn btn-pri" data-action="q-add">' + I('plus') + ' Tambah Soal</button></div>'
      : '<button class="btn btn-pri" data-action="q-add">' + I('plus') + ' Tambah Soal</button>') +
    '</div>' +
    /* v2.2.0: statistik bank soal dari data aktual */
    DT.statsSection(
      [statCard('q-a', DB.questions.length, 'Total Soal', 'grid', 'si-teal', ''),
       statCard('q-b', DB.questions.filter(function(q){ return q.nonaktif; }).length, 'Soal Nonaktif', 'x', 'si-dan', ''),
       statCard('q-c', DB.questions.filter(function(q){ return !q.profKode && !q.lowonganId; }).length, 'Soal Umum', 'brief', 'si-info', ''),
       statCard('q-d', DB.questions.filter(function(q){ return q.profKode || q.lowonganId; }).length, 'Soal Profesi/Lowongan', 'usercheck', 'si-purple', '')],
      [{ title: 'Soal per Lingkup', sub: 'Umum + kode profesi (8 teratas)', html: DT.barChart((function(){
          var m = { 'Umum': 0 };
          DB.questions.forEach(function(q){ if(q.profKode){ var k = String(q.profKode).toUpperCase(); m[k] = (m[k]||0)+1; } else if(q.lowonganId){ m['(legacy)'] = (m['(legacy)']||0)+1; } else { m['Umum']++; } });
          return Object.keys(m).sort(function(a,b){ return m[b]-m[a]; }).slice(0,9).map(function(k){ return { label: k, value: m[k] }; });
        })()) },
       { title: 'Tingkat Kesulitan', html: DT.donut([
          { label: 'Mudah', value: DB.questions.filter(function(q){ return q.tingkat === 1; }).length },
          { label: 'Sedang / default', value: DB.questions.filter(function(q){ return q.tingkat === 2 || !q.tingkat; }).length },
          { label: 'Sulit', value: DB.questions.filter(function(q){ return q.tingkat === 3; }).length }]) }]) +
    '<div class="card mb-16"><div class="row wrap" style="gap:10px">' +
      '<select class="select" id="q-f-prof" style="width:auto">' +
      '<option value=""' + (!F.prof ? ' selected' : '') + '>Semua kategori</option>' +
      '<option value="UMUM"' + (F.prof === 'UMUM' ? ' selected' : '') + '>Umum (semua profesi)</option>' +
      profesiDaftar().map(function(p){ return '<option value="' + p.kode + '"' + (F.prof === p.kode ? ' selected' : '') + '>' + esc(p.jabatan) + ' — ' + p.kode + (p.aktif === false ? ' (tidak aktif)' : '') + '</option>'; }).join('') +
      '<option value="LEGACY"' + (F.prof === 'LEGACY' ? ' selected' : '') + '>Legacy (lowongan tanpa kode)</option>' +
      '</select>' +
      '<input class="input" id="q-search" placeholder="Cari pertanyaan / opsi…" value="' + esc(F.q) + '" style="max-width:320px">' +
      '<label class="row" style="gap:8px"><input type="checkbox" id="q-f-group"' + (F.group ? ' checked' : '') + ' style="accent-color:var(--teal);width:16px;height:16px"> Kelompokkan per profesi</label>' +
      '<button class="btn btn-ghost btn-sm" data-action="bank-reset">' + I('x') + ' Reset Filter</button>' +
    '</div></div>';
  var filtered = DB.questions.filter(function(q){ return bankMatch(q, F); });
  if(!DB.questions.length){
    html += '<div class="card">' + emptyState('book','Bank soal kosong','Tambahkan soal sebelum menjadwalkan CBT — ujian tanpa soal tidak dapat dibuka.','') + '</div>';
  } else if(!filtered.length){
    html += '<div class="card">' + emptyState('search','Tidak ada soal yang cocok','Ubah filter profesi atau kata kunci pencarian.','') + '</div>';
  } else if(F.group){
    /* v1.9.8: tampilan KELOMPOK per profesi — urut master 19 kode, lalu Umum, lalu Legacy */
    var qRow = function(q, i){
      var unt = 'Umum (semua)';
      if(q.profKode){ var pp = PROFESI.find(function(p){ return p.kode === String(q.profKode).toUpperCase(); }); unt = esc((pp ? pp.jabatan + ' — ' : '') + String(q.profKode).toUpperCase()); }
      else if(q.lowonganId){ var ll = lo.find(function(x){return x.id===q.lowonganId;}) || {}; unt = esc(ll.jabatan || 'Lowongan') + ' <span class="tiny muted">(' + esc(ll.kode || 'legacy') + ')</span>'; }
      return '<tr><td>' + (i+1) + '</td><td style="min-width:260px">' + (q.nonaktif ? '<span style="text-decoration:line-through;opacity:.6" title="Soal nonaktif — keluar dari sampling CBT">' + esc(q.text) + '</span>' : esc(q.text)) + '<div class="tiny muted mt-4">' + (q.options||[]).map(function(o, oi){ return 'ABCDE'[oi] + '. ' + esc(o); }).join(' · ') + '</div></td>' +
        '<td><span class="badge b-ok">' + 'ABCDE'[q.answer] + '</span></td><td>' + tingkatBadge(q.tingkat) + '</td>' +
        '<td>' + (q.profKode ? '<span class="badge b-teal">' + unt + '</span>' : (q.lowonganId ? '<span class="badge b-info">' + unt + '</span>' : '<span class="badge b-gray">Umum</span>')) + '</td>' +
        '<td><div class="td-actions"><button class="btn btn-out btn-sm" data-action="q-edit" data-id="' + q.id + '">' + I('edit') + '</button>' +
        (q.nonaktif
          ? '<button class="btn btn-out btn-sm" data-action="q-softdel" data-id="' + q.id + '">Aktifkan</button>'
          : '<button class="btn btn-out btn-sm" data-action="q-softdel" data-id="' + q.id + '">Nonaktifkan</button>') +
        '<button class="btn btn-out-dan btn-sm" data-action="q-del" data-id="' + q.id + '">' + I('trash') + '</button></div></td></tr>';
    };
    var tblHead = '<div class="table-wrap"><table class="tbl"><thead><tr><th style="width:52px">No</th><th>Pertanyaan</th><th>Kunci</th><th>Tingkat</th><th>Untuk</th><th></th></tr></thead><tbody>';
    var sections = [];
    PROFESI.forEach(function(p){
      var qs = filtered.filter(function(q){ return (q.profKode || '').toUpperCase() === p.kode; });
      if(qs.length) sections.push('<div class="card mb-16"><div class="card-h"><h3 class="h-font">' + esc(p.jabatan) + '</h3><span class="badge b-teal">' + p.kode + ' · ' + qs.length + ' soal</span></div><div class="card-b">' + tblHead + qs.map(qRow).join('') + '</tbody></table></div></div></div>');
    });
    var qu = filtered.filter(function(q){ return !q.profKode && !q.lowonganId; });
    if(qu.length) sections.push('<div class="card mb-16"><div class="card-h"><h3 class="h-font">Soal Umum</h3><span class="badge b-gray">Semua profesi · ' + qu.length + ' soal</span></div><div class="card-b">' + tblHead + qu.map(qRow).join('') + '</tbody></table></div></div></div>');
    var ql = filtered.filter(function(q){ return !q.profKode && q.lowonganId; });
    if(ql.length) sections.push('<div class="card mb-16"><div class="card-h"><h3 class="h-font">Legacy (lowongan tanpa kode)</h3><span class="badge b-info">' + ql.length + ' soal</span></div><div class="card-b">' + tblHead + ql.map(qRow).join('') + '</tbody></table></div></div></div>');
    html += sections.join('');
  } else {
    html += '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th style="width:52px">No</th><th>Pertanyaan</th><th>Kunci</th><th>Tingkat</th><th>Untuk</th><th></th></tr></thead><tbody>' +
      filtered.map(function(q, i){
        var unt = 'Umum (semua)';
        if(q.profKode){ var pp = PROFESI.find(function(p){ return p.kode === String(q.profKode).toUpperCase(); }); unt = esc((pp ? pp.jabatan + ' — ' : '') + String(q.profKode).toUpperCase()); }
        else if(q.lowonganId){ var ll = lo.find(function(x){return x.id===q.lowonganId;}) || {}; unt = esc(ll.jabatan || 'Lowongan') + ' <span class="tiny muted">(' + esc(ll.kode || 'legacy') + ')</span>'; }
        /* v1.7.7: opsi pilihan ganda sampai huruf E — preview mengikuti jumlah opsi soal */
        return '<tr><td>' + (i+1) + '</td><td style="min-width:260px">' + (q.nonaktif ? '<span style="text-decoration:line-through;opacity:.6" title="Soal nonaktif — keluar dari sampling CBT">' + esc(q.text) + '</span>' : esc(q.text)) + '<div class="tiny muted mt-4">' + (q.options||[]).map(function(o, oi){ return 'ABCDE'[oi] + '. ' + esc(o); }).join(' · ') + '</div></td>' +
          '<td><span class="badge b-ok">' + 'ABCDE'[q.answer] + '</span></td><td>' + tingkatBadge(q.tingkat) + '</td><td>' + (q.profKode ? '<span class="badge b-teal">' + unt + '</span>' : (q.lowonganId ? '<span class="badge b-info">' + unt + '</span>' : '<span class="badge b-gray">Umum</span>')) + '</td>' +
          '<td><div class="td-actions"><button class="btn btn-out btn-sm" data-action="q-edit" data-id="' + q.id + '">' + I('edit') + '</button>' +
          '<button class="btn btn-out-dan btn-sm" data-action="q-del" data-id="' + q.id + '">' + I('trash') + '</button></div></td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }
  return html;
}
/* v1.9.8: predikat filter bank soal (profesi / umum / legacy + pencarian teks) */
function bankMatch(q, F){
  if(F.prof){
    if(F.prof === 'UMUM'){ if(q.profKode || q.lowonganId) return false; }
    else if(F.prof === 'LEGACY'){ if(q.profKode || !q.lowonganId) return false; }
    else if((q.profKode || '').toUpperCase() !== F.prof) return false;
  }
  if(F.q){
    var hay = (String(q.text || '') + ' ' + (q.options || []).join(' ')).toLowerCase();
    if(hay.indexOf(F.q.toLowerCase()) === -1) return false;
  }
  return true;
}
/* v1.9.8: EKSPOR CSV bank soal — mengikuti filter aktif; kolom lowongan berisi
   KODE PROFESI (atau kode lowongan legacy) sehingga berkas dapat diunggah
   kembali lewat Upload CSV tanpa perubahan. */
function qExportCSV(){
  if(!canDo(['superadmin'])){ toast('Hanya Superadmin yang dapat mengekspor soal.', 'err'); return; }
  var F = window._bankF || { prof:'', q:'' };
  var rows = [['lowongan','pertanyaan','opsi_a','opsi_b','opsi_c','opsi_d','opsi_e','kunci','tingkat']];
  var list = DB.questions.filter(function(q){ return bankMatch(q, F); });
  list.forEach(function(q){
    var scope = '';
    if(q.profKode) scope = String(q.profKode).toUpperCase();
    else if(q.lowonganId){ var l = DB.lowongan.find(function(x){ return x.id === q.lowonganId; }); scope = l ? l.kode : ''; }
    var opts = q.options || [];
    rows.push([scope, q.text, opts[0] || '', opts[1] || '', opts[2] || '', opts[3] || '', opts[4] || '', 'ABCDE'[q.answer] || 'A', tingkatLabel(q.tingkat).toLowerCase()]);
  });
  var fname = 'sirek-ekspor-soal' + (F.prof && F.prof !== 'UMUM' && F.prof !== 'LEGACY' ? '-' + F.prof.toLowerCase() : '') + '.csv';
  if(typeof downloadCSV === 'function'){ downloadCSV(fname, rows); }
  else {
    var csv = rows.map(function(r){ return r.map(function(c){ return '"' + String(c === null || c === undefined ? '' : c).replace(/"/g,'""') + '"'; }).join(';'); }).join('\n');
    var blob = new Blob(['\ufeff' + csv], {type:'text/csv;charset=utf-8'});
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = fname;
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }
  toast(list.length + ' soal diekspor ke ' + fname + '.', 'ok');
}
/* v1.9.8: simpan Pengaturan CBT ke settings.cbt (tersinkron ke database pusat;
   /api/cbt membaca settings yang sama — satu sumber kebenaran). */
function cbtSetSave(){
  if(!canDo(['superadmin'])){ toast('Hanya Superadmin yang dapat mengubah Pengaturan CBT.', 'err'); return; }
  var g = function(id){ return document.getElementById(id); };
  var umum = Math.round(Number(g('cs-umum').value));
  var khusus = Math.round(Number(g('cs-khusus').value));
  var dur = Math.round(Number(g('cs-dur').value));
  if(!isFinite(umum) || umum < 1 || umum > 200){ toast('Jumlah soal umum harus 1–200.', 'err'); return false; }
  if(!isFinite(khusus) || khusus < 1 || khusus > 300){ toast('Jumlah soal khusus harus 1–300.', 'err'); return false; }
  if(!isFinite(dur) || dur < 5 || dur > 300){ toast('Durasi harus 5–300 menit.', 'err'); return false; }
  DB.settings.cbt = {
    jmlUmum: umum, jmlKhusus: khusus, durMin: dur,
    kesulitan: g('cs-kesulitan').value,
    acakSoal: !!g('cs-acak-soal').checked,
    acakOpsi: !!g('cs-acak-opsi').checked
  };
  audit(me().id,'UPDATE_CBT_SETTINGS', 'settings.cbt', 'Komposisi ' + umum + '+' + khusus + ' · ' + dur + ' menit · kesulitan ' + DB.settings.cbt.kesulitan + ' · acak soal ' + (DB.settings.cbt.acakSoal ? 'ya' : 'tidak') + ' · acak opsi ' + (DB.settings.cbt.acakOpsi ? 'ya' : 'tidak'));
  saveDB();
  toast('Pengaturan CBT tersimpan — berlaku untuk alokasi ujian baru.', 'ok');
  render(); return true;
}
function qModal(existingId){
  var q = existingId ? DB.questions.find(function(x){ return x.id === existingId; }) : null;
  /* v1.9.7 KODE PROFESI: lingkup soal = Umum / per kode profesi (bank dipakai
     bersama seluruh formasi profesi itu lintas unit) / per lowongan legacy
     (formasi tanpa kode profesi). Nilai select: '' | 'P:<kode>' | '<lowonganId>'. */
  var qScope = q ? (q.profKode ? 'P:' + q.profKode : (q.lowonganId || '')) : '';
  var scopeOpts = '<option value=""' + (!qScope ? ' selected' : '') + '>Umum (semua formasi)</option>' +
    PROFESI.map(function(p){
      var inUse = DB.lowongan.some(function(l){ return l.profKode === p.kode; });
      if(!inUse && !(q && q.profKode === p.kode)) return ''; /* kode tanpa formasi aktif: sembunyikan agar pilihan bersih */
      return '<option value="P:' + p.kode + '"' + (qScope === 'P:' + p.kode ? ' selected' : '') + '>' + esc(p.jabatan) + ' — ' + p.kode + '</option>';
    }).join('') +
    DB.lowongan.filter(function(l){ return !l.profKode; }).map(function(l){
      return '<option value="' + l.id + '"' + (qScope === l.id ? ' selected' : '') + '>' + esc(l.jabatan) + ' (' + esc(l.kode) + ') — legacy tanpa kode</option>';
    }).join('');
  openModal({ title: q ? 'Ubah Soal' : 'Tambah Soal', wide:true,
    body:'<form id="q-form" novalidate>' +
      '<div class="field"><label>Untuk Formasi / Profesi</label><select class="select" id="q-lo">' + scopeOpts + '</select>' +
      '<div class="f-hint">Soal ber-tag <b>kode profesi</b> (mis. PRW-P) menjadi bank khusus bersama — berlaku untuk formasi profesi itu di SEMUA unit.</div></div>' +
      '<div class="field"><label>Tingkat Kesulitan</label><select class="select" id="q-ting">' +
      [[1,'Mudah'],[2,'Sedang'],[3,'Sulit']].map(function(t){ return '<option value="' + t[0] + '"' + ((q ? q.tingkat : 2) === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') +
      '</select><div class="f-hint">Dipakai Pengaturan CBT bila tingkat ujian dibatasi (soal tanpa tingkat dianggap Sedang).</div></div>' +
      '<div class="field"><label>Pertanyaan <span class="f-req">*</span></label><textarea class="textarea" id="q-text" placeholder="Tulis pertanyaan…">' + esc(q ? q.text : '') + '</textarea></div>' +
      /* v1.7.7: lima baris opsi (A–E) — E opsional, soal 4 opsi tetap didukung */
      [0,1,2,3,4].map(function(i){
        var L = 'ABCDE'[i];
        return '<div class="field"><label>Opsi ' + L + (i === 0 ? ' <span class="f-req">*</span>' : (i === 4 ? ' <span class="tiny muted">(opsional)</span>' : '')) + '</label><div class="row" style="gap:8px"><input type="radio" name="q-key" value="' + i + '"' + (q && q.answer === i ? ' checked' : '') + (i === 0 && !q ? ' required' : '') + ' style="accent-color:var(--teal);width:17px;height:17px"><input class="input" id="q-opt' + i + '" value="' + esc(q ? q.options[i] : '') + '" placeholder="Teks opsi ' + L + '"></div></div>';
      }).join('') +
      '<div class="callout info">' + I('info') + '<div>Centang radio di samping opsi yang menjadi <b>kunci jawaban</b>. Penilaian CBT otomatis berdasarkan kunci ini. Opsi A–D wajib; <b>Opsi E opsional</b> — isi hanya bila soal memakai lima pilihan.</div></div>' +
      '</form>',
    okText: q ? 'Simpan Perubahan' : 'Tambah Soal', onOk:function(){
      var text = document.getElementById('q-text').value.trim();
      var raw = [0,1,2,3,4].map(function(i){ return document.getElementById('q-opt' + i).value.trim(); });
      var keyEl = document.querySelector('input[name="q-key"]:checked');
      if(!text){ toast('Pertanyaan wajib diisi.', 'err'); return false; }
      if(raw.slice(0,4).some(function(o){ return !o; })){ toast('Opsi A–D wajib diisi.', 'err'); return false; }
      if(!keyEl){ toast('Pilih kunci jawaban (radio).', 'err'); return false; }
      if(Number(keyEl.value) === 4 && !raw[4]){ toast('Kunci jawaban E dipilih, tetapi opsi E kosong.', 'err'); return false; }
      var opts = raw[4] ? raw : raw.slice(0,4);
      var ting = Number(document.getElementById('q-ting').value);
      if([1,2,3].indexOf(ting) === -1) ting = 2;
      /* v1.9.7: parsing lingkup — P:<kode profesi> → profKode; selain itu
         lowonganId (legacy). Kode profesi divalidasi terhadap master. */
      var scopeVal = document.getElementById('q-lo').value || '';
      var profKode = null, loId = null;
      if(scopeVal.charAt(0) === 'P' && scopeVal.charAt(1) === ':'){
        profKode = scopeVal.slice(2).toUpperCase();
        if(!PROFESI.some(function(p){ return p.kode === profKode; })){ toast('Kode profesi tidak dikenal.', 'err'); return false; }
      } else if(scopeVal){ loId = scopeVal; }
      if(q){ q.text = text; q.options = opts; q.answer = Number(keyEl.value); q.profKode = profKode; q.lowonganId = profKode ? null : loId; q.tingkat = ting; audit(me().id,'UPDATE_SOAL', q.id, text.slice(0,60) + ' — tingkat ' + ting); }
      else { var nq = {id:uid('q'), lowonganId: profKode ? null : loId, profKode: profKode, tingkat: ting, text:text, options:opts, answer:Number(keyEl.value), createdAt:now()}; DB.questions.push(nq); audit(me().id,'CREATE_SOAL', nq.id, text.slice(0,60) + (profKode ? ' — profesi ' + profKode : '') + ' — tingkat ' + ting); }
      saveDB(); closeModal(); toast('Soal tersimpan.', 'ok'); render(); return true;
    }});
}

/* ---------- v1.7.8: Upload soal massal via CSV — Superadmin-only ----------
   Template CSV mengikuti konvensi ekspor CSV SIREK (delimiter ';', seluruh
   field dikutip, BOM UTF-8 di downloadCSV). Parsing, validasi per baris, dan
   penulisan atomik dilakukan server-side di /api/soal-import — klien hanya
   meneruskan teks berkas; laporan error menyebut nomor baris + alasan. */
function qTemplateCSV(){
  /* v1.9.7: kolom `lowongan` menerima KODE PROFESI (mis. PRW-P) atau kode
     lowongan (legacy). Kode profesi → bank khusus lintas unit.
     v1.10.1: contoh diambil per KODE (bukan indeks array) agar kebal
     perubahan urutan/panjang master PROFESI. */
  var profRow = (PROFESI.find(function(p){ return p.kode === 'PRW-P'; }) || {}).kode || 'PRW-P';
  /* v1.9.8: kolom `tingkat` OPSIONAL (mudah/sedang/sulit) — kosongkan = Sedang */
  var rows = [
    ['lowongan', 'pertanyaan', 'opsi_a', 'opsi_b', 'opsi_c', 'opsi_d', 'opsi_e', 'kunci', 'tingkat'],
    ['[CONTOH — hapus baris ini]', '[CONTOH — hapus baris ini] Cek Tanda Vital (TTV) dewasa normal mencakup…', 'Tekanan darah, nadi, pernapasan, suhu', 'Berat badan dan tinggi badan', 'Gula darah puasa saja', 'Kadar hemoglobin saja', '', 'A', 'mudah'],
    ['[CONTOH — hapus baris ini]', '[CONTOH — hapus baris ini] Soal lima opsi: huruf kunci E hanya dipakai bila kolom opsi_e terisi…', 'Opsi A', 'Opsi B', 'Opsi C', 'Opsi D', 'Opsi E', 'E', 'sedang'],
    [profRow, '[CONTOH — hapus baris ini] Soal ber-tag KODE PROFESI: bank khusus dipakai bersama seluruh formasi profesi itu lintas unit…', 'Opsi A', 'Opsi B', 'Opsi C', 'Opsi D', '', 'C', 'sulit'],
  ];
  if(typeof downloadCSV === 'function'){
    downloadCSV('sirek-template-soal.csv', rows);
  } else {
    /* fallback bila helper ekspor (06-views) tidak tersedia */
    var csv = rows.map(function(r){ return r.map(function(c){ return '"' + String(c === null || c === undefined ? '' : c).replace(/"/g,'""') + '"'; }).join(';'); }).join('\n');
    var blob = new Blob(['\ufeff' + csv], {type:'text/csv;charset=utf-8'});
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sirek-template-soal.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }
  toast('Template CSV diunduh — hapus baris [CONTOH] sebelum mengunggah.', 'ok');
}

function qImportModal(){
  /* v2.2.0 REWRITE (endpoint mati): impor soal lama memanggil POST api/soal-import
     — backend tersebut sudah tidak ada di arsitektur GitHub Pages + Supabase,
     sehingga tombol selalu gagal. Kini sepenuhnya sisi klien: pratinjau, peta
     kolom, validasi per baris, deteksi duplikat + strategi, lalu penyimpanan
     per baris via RPC resmi server sirek_soal_upsert (laporan per baris). */
  if(!canDo(['superadmin'])){ toast('Hanya Superadmin yang dapat mengunggah soal via CSV.', 'err'); return; }
  DTUI.wizard({
    title: 'Upload Soal Massal via CSV', fileName: 'sirek-template-soal.csv', maxRows: 200, maxKB: 512,
    desc: 'Kolom <b>lowongan</b> = kode profesi (mis. PRW-P) / kode lowongan legacy / kosong atau "umum". Opsi A–D wajib, E opsional; kunci A–E; tingkat mudah/sedang/sulit (kosong = sedang). Duplikat dideteksi dari teks soal dalam lingkup yang sama.',
    cols: [
      { key: 'scope', label: 'lowongan', aliases: ['lingkup', 'profesi'], example: 'PRW-P' },
      { key: 'text', label: 'pertanyaan', required: true, aliases: ['soal', 'pertanyaan soal'] },
      { key: 'a', label: 'opsi_a', required: true }, { key: 'b', label: 'opsi_b', required: true },
      { key: 'c', label: 'opsi_c', required: true }, { key: 'd', label: 'opsi_d', required: true },
      { key: 'e', label: 'opsi_e' },
      { key: 'kunci', label: 'kunci', required: true, example: 'A' },
      { key: 'tingkat', label: 'tingkat', example: 'sedang' }
    ],
    strategies: ['skip', 'abort'],
    buildRow: function (v) {
      var errors = [];
      var scope = String(v.scope || '').trim();
      var profKode = null, lowonganId = null;
      if (scope && !/^(umum|semua)$/i.test(scope)) {
        var sup = scope.toUpperCase();
        var pp = (typeof PROFESI !== 'undefined') ? PROFESI.find(function (p) { return p.kode === sup; }) : null;
        var lo = DB.lowongan.find(function (x) { return String(x.kode || '').toUpperCase() === sup; });
        if (pp) profKode = sup; else if (lo) lowonganId = lo.id; else errors.push('Lingkup tidak dikenal: ' + scope);
      }
      if (!v.text || v.text.length < 5) errors.push('Pertanyaan wajib (min 5 karakter)');
      var opts = [v.a, v.b, v.c, v.d, v.e || ''].map(function (s) { return String(s).trim(); });
      if (!opts[0] || !opts[1] || !opts[2] || !opts[3]) errors.push('Opsi A–D wajib terisi');
      var kunci = String(v.kunci || '').trim().toUpperCase();
      var kIdx = 'ABCDE'.indexOf(kunci);
      if (kIdx === -1) errors.push('Kunci harus huruf A–E');
      if (kIdx === 4 && !opts[4]) errors.push('Kunci E dipilih tetapi opsi E kosong');
      var tingkat = { mudah: 1, sedang: 2, sulit: 3 }[String(v.tingkat || 'sedang').toLowerCase()];
      if (!tingkat) errors.push('Tingkat harus mudah/sedang/sulit');
      var norm = String(v.text || '').toLowerCase().replace(/\s+/g, ' ').trim();
      var dupe = DB.questions.find(function (q) {
        if ((q.profKode || '') !== (profKode || '')) return false;
        if ((q.lowonganId || '') !== (lowonganId || '')) return false;
        return String(q.text || '').toLowerCase().replace(/\s+/g, ' ').trim() === norm;
      }) || null;
      if (errors.length) return { errors: errors };
      return { obj: { profKode: profKode, lowonganId: lowonganId, text: String(v.text).trim(),
          options: opts.slice(0, opts[4] ? 5 : 4), answer: kIdx, tingkat: tingkat, __uk: (profKode || lowonganId || 'umum') + '::' + norm },
        dupeOf: dupe };
    },
    doImport: function (objs) {
      var sbc = window.sb;
      if (!sbc) return Promise.reject(new Error('Supabase belum terhubung.'));
      var imported = 0, failed = [];
      return objs.reduce(function (chain, o) {
        return chain.then(function () {
          var q = { id: uid('q'), lowonganId: o.lowonganId, profKode: o.profKode, text: o.text,
            options: o.options, answer: o.answer, tingkat: o.tingkat, nonaktif: false, createdAt: now() };
          var payload = [{ id: q.id, lowongan_id: q.lowonganId || null,
            prof_kode: q.profKode ? String(q.profKode).trim().toUpperCase() : null,
            text: q.text, options: q.options, answer: q.answer, tingkat: q.tingkat,
            nonaktif: false, created_at: iso(q.createdAt) }];
          return sbc.rpc('sirek_soal_upsert', { p_rows: payload }).then(function (res) {
            if (res && res.error) failed.push({ row: o.__row || '-', reason: String(res.error.message || 'ditolak server').slice(0, 160) });
            else { DB.questions.push(q); imported++; }
          });
        });
      }, Promise.resolve()).then(function () {
        saveDB();
        audit(me().id, 'IMPORT_SOAL_CSV', 'bank-soal', imported + ' soal diimpor via wizard CSV');
        return { imported: imported, updated: 0, skipped: 0, failed: failed };
      });
    }
  });
}

/* ---------- Penguji: Jadwal CBT ---------- */
function jadwalView(){
  /* v1.9.0 UBAC: hanya peserta unit kewenangan + filter unit + pencarian nama */
  var fUnit = window._pjUnit || '';
  var q = (window._pjQ || '').toLowerCase();
  var list = staffVisibleLamaran().filter(function(l){ return l.stage === 'kompetensi'; });
  if(fUnit){ list = list.filter(function(l){ return lowonganUnitOf(l) === fUnit; }); }
  if(q){ list = list.filter(function(l){ var u2 = userOf(l), lo = lowonganOf(l);
    return ((u2 && u2.name) || '').toLowerCase().indexOf(q) !== -1 || l.id.toLowerCase().indexOf(q) !== -1 || ((lo && lo.jabatan) || '').toLowerCase().indexOf(q) !== -1; }); }
  var belum = list.filter(function(l){ return l.kompetensi.status === 'belum'; });
  /* v2.2.0: kartu statistik jadwal + ekspor daftar peserta */
  var dijadwalkan = list.filter(function(l){ return l.kompetensi.status === 'dijadwalkan'; }).length;
  var selesaiK = list.filter(function(l){ return l.kompetensi.status === 'selesai'; }).length;
  var html = pageHead('Jadwal & Peserta CBT', 'Jadwalkan Test Kompetensi bagi peserta pada unit kewenangan Anda yang berkasnya diterima. Peserta baru dapat masuk ujian hanya pada jendela waktu jadwal.') +
    DT.statsSection(
      [statCard('pj-a', list.length, 'Peserta Tahap CBT', 'users', 'si-teal', ''),
       statCard('pj-b', belum.length, 'Belum Dijadwalkan', 'clock', 'si-warn', ''),
       statCard('pj-c', dijadwalkan, 'Sudah Dijadwalkan', 'timer', 'si-info', ''),
       statCard('pj-d', selesaiK, 'Ujian Selesai', 'usercheck', 'si-em', '')],
      [{ title: 'Status Peserta CBT', html: DT.donut([
          { label: 'Belum', value: belum.length },
          { label: 'Dijadwalkan', value: dijadwalkan },
          { label: 'Selesai', value: selesaiK }]) }]) +
    /* v1.8.5 RBAC BANK SOAL: informasi jumlah bank soal dihapus dari view
       penguji (data tidak lagi tersinkron); kelengkapan soal ditegakkan
       server saat peserta masuk ujian (/api/cbt) — penguji tidak perlu
       (dan tidak dapat) melihat bank soal. */
    '<div class="between wrap mb-16"><span class="small muted">' + belum.length + ' peserta belum dijadwalkan</span>' +
    DT.toolbar('jadwal', { import: false }) +
    unitFilterSelect('pj-unit', fUnit) +
    '<div style="min-width:220px;flex:1;max-width:300px"><div class="row" style="gap:0">' +
    '<span class="row" style="margin-left:1px;padding:0 12px 0 14px;background:var(--card);border:1.5px solid var(--border-2);border-right:none;border-radius:10px 0 0 10px;color:var(--muted)">' + I('search') + '</span>' +
    '<input class="input" id="pj-search" placeholder="Cari peserta / ID / posisi…" value="' + esc(window._pjQ||'') + '" style="border-radius:0 10px 10px 0"></div></div>' +
    '<button class="btn btn-pri" data-action="cbt-bulk"' + (belum.length ? '' : ' disabled') + '>' + I('cal') + ' Jadwalkan Semua (' + belum.length + ')</button></div>';
  if(!list.length) return html + '<div class="card">' + emptyState('users','Belum ada peserta','Peserta muncul setelah Operator Berkas menerima berkas peserta pada unit kewenangan Anda.','') + '</div>';
  html += '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Posisi</th><th>Unit/Penempatan</th><th>Jadwal</th><th>Durasi</th><th>Status</th><th>Nilai</th><th></th></tr></thead><tbody>' +
    list.map(function(l){
      var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
      var lo = lowonganOf(l);
      var k = l.kompetensi;
      return '<tr><td class="mono">' + l.id + '</td><td>' + esc(u2 ? u2.name : '-') + '</td><td>' + esc(lo ? lo.jabatan : '-') + '</td>' +
        '<td>' + unitBadge(lowonganUnitOf(l)) + '</td>' +
        '<td class="td-nowrap">' + (k.jadwal ? fmtDT(k.jadwal.start) : '—') + '</td><td>' + (k.jadwal ? k.jadwal.durMin + ' mnt' : '—') + '</td>' +
        '<td>' + badge(k.status) + '</td><td><b>' + (k.status === 'selesai' ? fmtNum(k.score) : '—') + '</b>' + (k.auto ? ' <span class="tiny muted">(auto)</span>' : (k.status === 'selesai' ? ' <span class="tiny muted">(manual)</span>' : '')) + '</td>' +
        '<td><div class="td-actions">' +
        '<button class="btn btn-ghost btn-sm" data-action="pj-docs" data-id="' + l.id + '">' + I('file') + ' Dokumen</button>' +
        (k.status === 'belum' || k.status === 'dijadwalkan' ? '<button class="btn btn-out btn-sm" data-action="cbt-schedule" data-id="' + l.id + '">' + I('cal') + ' ' + (k.status === 'belum' ? 'Jadwalkan' : 'Ubah') + '</button>' : '') +
        (k.status === 'dijadwalkan' && canDo(['superadmin']) ? '<button class="btn btn-out-dan btn-sm" data-action="cbt-reset" data-id="' + l.id + '" title="Batalkan jadwal">' + I('refresh') + '</button>' : '') +
        '</div></td></tr>';
    }).join('') + '</tbody></table></div></div>';
  return html;
}
var _cbtBulk = false;
function cbtScheduleModal(lamId){
  var d = new Date(now() + 3600e3);
  var defaultStart = toLocalInput(new Date(now() + 3600e3));
  var defDur = 60;
  var isBulk = !lamId;
  openModal({ title: isBulk ? 'Jadwalkan CBT — Semua Peserta Belum' : 'Jadwalkan CBT',
    body:'<div class="field"><label>Waktu Mulai <span class="f-req">*</span></label><input class="input" type="datetime-local" id="cbt-start" value="' + defaultStart + '"></div>' +
      '<div class="field"><label>Durasi Ujian (menit) <span class="f-req">*</span></label><input class="input" type="number" id="cbt-dur" min="15" max="240" value="' + defDur + '"></div>' +
      '<div class="callout info">' + I('info') + '<div>' + (isBulk ? 'Semua lamaran pada tahap Test Kompetensi yang belum dijadwalkan akan mendapat jadwal ini.' : 'Peserta hanya dapat masuk ujian dari waktu mulai hingga mulai + durasi.') + '</div></div>',
    okText:'Simpan Jadwal', onOk:function(){
      var start = document.getElementById('cbt-start').value;
      var dur = Number(document.getElementById('cbt-dur').value);
      if(!start){ toast('Waktu mulai wajib diisi.', 'err'); return false; }
      if(!dur || dur < 15){ toast('Durasi minimal 15 menit.', 'err'); return false; }
      var startTs = new Date(start).getTime();
      if(isNaN(startTs)){ toast('Format waktu tidak valid.', 'err'); return false; }
      /* v1.9.0 UBAC: penjadwalan massal hanya menyentuh peserta unit kewenangan */
      var targets = isBulk ? staffVisibleLamaran().filter(function(l){ return l.stage === 'kompetensi' && l.kompetensi.status === 'belum'; }) : [staffVisibleLamaran().find(function(l){ return l.id === lamId; }) || DB.lamaran.find(function(l){ return l.id === lamId; })];
      targets.forEach(function(l){
        if(!l) return;
        l.kompetensi = {status:'dijadwalkan', jadwal:{start:startTs, durMin:dur}};
        notify(l.pelamarId,'Jadwal Test Kompetensi','CBT Anda dijadwalkan ' + fmtDT(startTs) + ' (durasi ' + dur + ' menit). Masuk pada jendela waktu tersebut.', 'info', '#/pelamar/cbt');
        audit(me().id,'SCHEDULE_CBT', l.id, fmtDT(startTs) + ' · ' + dur + ' menit — Unit: ' + (lowonganUnitOf(l) || 'Umum'));
      });
      saveDB(); closeModal();
      toast(targets.length + ' peserta dijadwalkan.', 'ok');
      render(); return true;
    }});
}

/* ---------- Penguji: Nilai kompetensi ---------- */
function nilaiView(){
  /* v1.9.0 UBAC: daftar nilai dibatasi unit kewenangan + filter unit */
  var fUnit = window._pjUnit2 || '';
  var list = staffVisibleLamaran().filter(function(l){ return l.kompetensi.status === 'selesai'; });
  if(fUnit){ list = list.filter(function(l){ return lowonganUnitOf(l) === fUnit; }); }
  list = list.slice().sort(function(a,b){ return b.kompetensi.completedAt - a.kompetensi.completedAt; });
  return pageHead('Nilai Test Kompetensi', 'Nilai CBT terisi otomatis. Gunakan input manual hanya untuk ujian luring (kertas) yang dilaksanakan di luar sistem — seluruh perubahan tercatat di audit log.') +
    '<div class="between wrap mb-16">' + unitFilterSelect('pj-unit2', fUnit) + '<span class="small muted">' + list.length + ' peserta selesai ujian</span>' + DT.toolbar('nilai', { import: false }) + '</div>' +
    '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Posisi</th><th>Unit/Penempatan</th><th>Skor</th><th>Mode</th><th>Selesai</th><th></th></tr></thead><tbody>' +
    (list.length ? list.map(function(l){
      var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
      var lo = lowonganOf(l);
      var k = l.kompetensi;
      return '<tr><td class="mono">' + l.id + '</td><td>' + esc(u2 ? u2.name : '-') + '</td><td>' + esc(lo ? lo.jabatan : '-') + '</td>' +
        '<td>' + unitBadge(lowonganUnitOf(l)) + '</td>' +
        '<td><b class="h-font" style="color:var(--teal)">' + fmtNum(k.score) + '</b></td>' +
        '<td>' + (k.mode === 'manual' ? '<span class="badge b-warn">Manual</span>' : '<span class="badge b-em">CBT Auto</span>') + '</td>' +
        '<td class="small td-nowrap">' + fmtDT(k.completedAt) + '</td>' +
        '<td><div class="td-actions">' +
        (l.stage === 'kompetensi' && k.lolos === undefined ?
          '<button class="btn btn-em btn-sm" data-action="pass-kompetensi" data-id="' + l.id + '">' + I('check') + ' Lolos</button>' +
          '<button class="btn btn-out-dan btn-sm" data-action="fail-kompetensi" data-id="' + l.id + '">Tidak Lolos</button>' :
          (k.lolos === true ? '<span class="badge b-ok">Lolos → Wawancara</span>' : '<span class="badge b-dan">Tidak Lolos</span>')) +
        '<button class="btn btn-out btn-sm" data-action="nilai-edit" data-id="' + l.id + '">' + I('edit') + '</button></div></td></tr>';
    }).join('') : '<tr><td colspan="8">' + emptyState('award','Belum ada nilai','Nilai muncul setelah peserta menyelesaikan CBT.','') + '</td></tr>') +
    '</tbody></table></div></div>';
}
function nilaiModal(lamId){
  var l = DB.lamaran.find(function(x){ return x.id === lamId; });
  if(!l) return;
  var k = l.kompetensi;
  openModal({ title:'Nilai Kompetensi — ' + l.id,
    body:'<div class="field"><label>Nilai (0 — 100) <span class="f-req">*</span></label><input class="input" type="number" id="nv-score" min="0" max="100" step="0.1" value="' + (k.score||0) + '"></div>' +
      '<div class="field"><label>Catatan (wajib bila mengubah)</label><textarea class="textarea" id="nv-note" style="min-height:64px" placeholder="' + (k.mode === 'manual' ? esc(k.note||'') : 'Alasan perubahan / hasil ujian luring…') + '">' + esc(k.note||'') + '</textarea></div>' +
      '<div class="callout warn">' + I('alert') + '<div>Perubahan nilai mencatat <b>audit log</b> dengan identitas Anda.</div></div>',
    okText:'Simpan Nilai', onOk:function(){
      var s = Number(document.getElementById('nv-score').value);
      var note = document.getElementById('nv-note').value.trim();
      if(isNaN(s) || s < 0 || s > 100){ toast('Nilai harus 0 — 100.', 'err'); return false; }
      var changed = s !== k.score;
      k.score = Math.round(s*10)/10;
      if(note) k.note = note;
      if(changed){ k.mode = 'manual'; }
      audit(me().id,'INPUT_NILAI_CBT', l.id, 'Nilai ' + k.score + (changed ? ' (diubah manual)' : '') + (note ? ' — ' + note : '') + ' — Unit: ' + (lowonganUnitOf(l) || 'Umum'));
      notify(l.pelamarId,'Nilai kompetensi diperbarui','Nilai Test Kompetensi Anda: ' + k.score + '.', 'info', '#/pelamar/cbt');
      saveDB(); closeModal(); toast('Nilai tersimpan.', 'ok'); render(); return true;
    }});
}

/* ---------- Penguji: Test Kesehatan (MMPI + Lab) ---------- */
function kesehatanView(){
  /* v1.9.0 UBAC: daftar kesehatan dibatasi unit kewenangan + filter unit */
  var fUnit = window._pjUnit3 || '';
  var list = staffVisibleLamaran().filter(function(l){ return l.stage === 'kesehatan' || l.kesehatan.status === 'selesai'; });
  if(fUnit){ list = list.filter(function(l){ return lowonganUnitOf(l) === fUnit; }); }
  var w = DB.settings.wKesehatan;
  var html = pageHead('Test Kesehatan — MMPI & Laboratorium',
    'Jadwalkan pelaksanaan test, kemudian input hasil MMPI dan Laboratorium (skala 0—100). Nilai akhir kesehatan = ' + w.mmpi + '% MMPI + ' + w.lab + '% Lab.') +
    '<div class="between wrap mb-16">' + unitFilterSelect('pj-unit3', fUnit) + '<span class="small muted">' + list.length + ' peserta</span>' + DT.toolbar('kesehatan', { import: false }) + '</div>' +
    '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Pelamar</th><th>Posisi</th><th>Unit/Penempatan</th><th>Jadwal</th><th>MMPI</th><th>Lab</th><th>Akhir</th><th>Status</th><th></th></tr></thead><tbody>' +
    (list.length ? list.map(function(l){
      var u2 = DB.users.find(function(x){ return x.id === l.pelamarId; });
      var lo = lowonganOf(l);
      var ks = l.kesehatan;
      return '<tr><td class="mono">' + l.id + '</td><td>' + esc(u2 ? u2.name : '-') + '</td><td>' + esc(lo ? lo.jabatan : '-') + '</td>' +
        '<td>' + unitBadge(lowonganUnitOf(l)) + '</td>' +
        '<td class="td-nowrap">' + (ks.jadwal ? fmtDT(ks.jadwal.start) : '—') + '</td>' +
        '<td>' + (ks.mmpi !== undefined && ks.mmpi !== null ? fmtNum(ks.mmpi) : '—') + '</td>' +
        '<td>' + (ks.lab !== undefined && ks.lab !== null ? fmtNum(ks.lab) : '—') + '</td>' +
        '<td><b>' + (ks.final !== undefined && ks.final !== null ? fmtNum(ks.final) : '—') + '</b></td>' +
        '<td>' + badge(ks.status) + '</td>' +
        '<td><div class="td-actions">' +
        (ks.status === 'belum' || ks.status === 'dijadwalkan' ? '<button class="btn btn-out btn-sm" data-action="ks-schedule" data-id="' + l.id + '">' + I('cal') + ' Jadwal</button>' : '') +
        (ks.status === 'dijadwalkan' ? '<button class="btn btn-pri btn-sm" data-action="ks-input" data-id="' + l.id + '">' + I('edit') + ' Input Hasil</button>' : '') +
        (ks.status === 'selesai' ? '<button class="btn btn-out btn-sm" data-action="ks-input" data-id="' + l.id + '">' + I('edit') + '</button>' : '') +
        '</div></td></tr>';
    }).join('') : '<tr><td colspan="10">' + emptyState('heart','Belum ada peserta tahap kesehatan','Peserta muncul setelah tahap wawancara selesai dinilai.','') + '</td></tr>') +
    '</tbody></table></div></div>';
  return html;
}
function ksScheduleModal(lamId){
  var l = DB.lamaran.find(function(x){ return x.id === lamId; });
  if(!l) return;
  openModal({ title:'Jadwal Test Kesehatan — ' + l.id,
    body:'<div class="field"><label>Tanggal & Jam <span class="f-req">*</span></label><input class="input" type="datetime-local" id="ks-start" value="' + toLocalInput(new Date(now()+86400e3)) + '"></div>' +
      '<div class="field"><label>Lokasi Laboratorium <span class="f-req">*</span></label><input class="input" id="ks-lok" placeholder="contoh: Lab Kesehatan Daerah — Jl. Cendana No. 5"></div>' +
      '<div class="field"><label>Instruksi untuk Peserta</label><textarea class="textarea" id="ks-ins" style="min-height:60px" placeholder="contoh: Puasa 10 jam sebelum pengambilan darah…"></textarea></div>',
    okText:'Simpan Jadwal', onOk:function(){
      var start = document.getElementById('ks-start').value;
      var lok = document.getElementById('ks-lok').value.trim();
      if(!start || !lok){ toast('Tanggal & lokasi wajib diisi.', 'err'); return false; }
      var ts = new Date(start).getTime();
      if(isNaN(ts)){ toast('Tanggal tidak valid.', 'err'); return false; }
      l.kesehatan = {status:'dijadwalkan', jadwal:{start:ts, lokasi:lok, instruksi:document.getElementById('ks-ins').value.trim()}};
      audit(me().id,'SCHEDULE_KESEHATAN', l.id, fmtDT(ts) + ' · ' + lok + ' — Unit: ' + (lowonganUnitOf(l) || 'Umum'));
      notify(l.pelamarId,'Jadwal Test Kesehatan','Test kesehatan (MMPI & Laboratorium) Anda dijadwalkan ' + fmtDT(ts) + ' di ' + lok + '. ' + (l.kesehatan.jadwal.instruksi||''), 'info', '#/pelamar/lamaran');
      saveDB(); closeModal(); toast('Jadwal kesehatan tersimpan.', 'ok'); render(); return true;
    }});
}
function ksInputModal(lamId){
  var l = DB.lamaran.find(function(x){ return x.id === lamId; });
  if(!l) return;
  var ks = l.kesehatan;
  var w = DB.settings.wKesehatan;
  openModal({ title:'Input Hasil Kesehatan — ' + l.id, wide:true,
    body:'<div class="form-grid">' +
      '<div class="field"><label>Nilai MMPI (0—100) <span class="f-req">*</span></label><input class="input" type="number" id="ks-mmpi" min="0" max="100" step="0.1" value="' + (ks.mmpi !== undefined && ks.mmpi !== null ? ks.mmpi : '') + '"><div class="f-hint">Interpretasi MMPI dinormalisasi ke skala 0—100 oleh psikolog.</div></div>' +
      '<div class="field"><label>Nilai Laboratorium (0—100) <span class="f-req">*</span></label><input class="input" type="number" id="ks-lab" min="0" max="100" step="0.1" value="' + (ks.lab !== undefined && ks.lab !== null ? ks.lab : '') + '"><div class="f-hint">Hasil laboratorium dinormalisasi: normal penuh = 100.</div></div>' +
      '</div><div class="field"><label>Catatan Medis</label><textarea class="textarea" id="ks-note" style="min-height:56px" placeholder="' + esc(ks.note||'') + '">' + esc(ks.note||'') + '</textarea></div>' +
      '<div class="callout info">' + I('info') + '<div>Nilai akhir = MMPI×' + w.mmpi + '% + Lab×' + w.lab + '%. Setelah disimpan, lamaran otomatis masuk tahap <b>Hasil Akhir</b>.</div></div>',
    okText:'Simpan & Lanjut ke Hasil', onOk:function(){
      var mmpi = Number(document.getElementById('ks-mmpi').value);
      var lab = Number(document.getElementById('ks-lab').value);
      var note = document.getElementById('ks-note').value.trim();
      if(isNaN(mmpi) || mmpi < 0 || mmpi > 100 || isNaN(lab) || lab < 0 || lab > 100){ toast('Nilai MMPI & Lab harus 0 — 100.', 'err'); return false; }
      var tot = w.mmpi + w.lab;
      ks.mmpi = Math.round(mmpi*10)/10; ks.lab = Math.round(lab*10)/10; ks.note = note;
      ks.final = Math.round((mmpi*w.mmpi + lab*w.lab)/tot*10)/10;
      ks.status = 'selesai';
      l.stage = 'hasil';
      l.hasil.final = calcFinal(l);
      audit(me().id,'INPUT_NILAI_KESEHATAN', l.id, 'MMPI ' + ks.mmpi + ' · Lab ' + ks.lab + ' · Akhir ' + ks.final + ' — Unit: ' + (lowonganUnitOf(l) || 'Umum'));
      notify(l.pelamarId,'Test kesehatan selesai','Seluruh tahapan seleksi telah Anda selesaikan. Hasil akhir menunggu pengumuman resmi.', 'ok', '#/pelamar/hasil');
      saveDB(); closeModal(); toast('Hasil kesehatan tersimpan — masuk tahap Hasil Akhir.', 'ok'); render(); return true;
    }});
}

/* ---------- Route registration ----------
   v1.8.5 RBAC BANK SOAL: route #/penguji/bank hanya untuk SUPERADMIN —
   akun penguji yang membuka URL langsung dialihkan ke Dashboard dengan
   peringatan oleh router (render() → redirect '#/app'), bukan sekadar
   menu yang disembunyikan. bankView tetap dipakai superadmin
   (nav superadmin "Bank Soal & CBT" menunjuk route ini). */
registerRoute('#/penguji/bank',       {fn:bankView, roles:['superadmin'], title:'Bank Soal'});
registerRoute('#/penguji/jadwal',     {fn:jadwalView, roles:['penguji','superadmin'], title:'Jadwal CBT'});
registerRoute('#/penguji/nilai',      {fn:nilaiView, roles:['penguji','superadmin'], title:'Nilai Kompetensi'});
registerRoute('#/penguji/kesehatan',  {fn:kesehatanView, roles:['penguji','superadmin'], title:'Test Kesehatan'});
