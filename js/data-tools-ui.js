/* ================= SIREK DATA TOOLS — UI & REGISTRY (v2.2.0) =================
   DTUI: wizard Upload Massal CSV (template → unggah → peta kolom → pratinjau →
   validasi per baris → deteksi duplikat → strategi duplikat → konfirmasi →
   impor bertahap → laporan hasil), registry menu Superadmin (kolom ekspor,
   pembangun baris mengikuti filter aktif, konfigurasi impor), dan penangan
   aksi tombol (dt-export / dt-import / dt-tpl).

   KEAMANAN: ekspor TIDAK PERNAH menyertakan kolom kredensial (pass, auth_uid,
   reset_token, totp_*, sess_ver). Impor akun LAMA yang cocok email HANYA bisa
   dilewati — role/hak akses akun terdaftar tidak pernah diubah massal. Impor
   pelamar memakai RPC server resmi sirek_daftar_pelamar (validasi + bcrypt di
   server). Impor bank soal memakai saluran push resmi aplikasi (RPC
   sirek_soal_*); tanpa tulis langsung ke tabel questions. */
(function () {
  'use strict';
  var UI = {};
  if (typeof window !== 'undefined') window.DTUI = UI;

  /* ============ WIZARD IMPOR MASSAL ============ */
  /* cfg: {
       title, desc, fileName,
       cols: [{key,label,required,type:'text|number|email|date|enum|bool',options,aliases,example,note}],
       maxRows, maxKB,
       buildRow(values, rowIndex) -> {obj, errors:[string], dupeOf:obj|null, note}
       strategies: ['skip','update','abort'] (default ['skip','abort'])
       doImport(objs, mode, onProgress) -> Promise({imported,updated,skipped,failed:[{row,reason}],note})
     } */
  UI.wizard = function (cfg) {
    if (typeof openModal !== 'function') return;
    var state = { parsed: null, delim: ';', map: {}, results: null, mode: 'skip' };
    var strategies = cfg.strategies && cfg.strategies.length ? cfg.strategies : ['skip', 'abort'];
    var SLBL = { skip: 'Lewati baris duplikat', update: 'Perbarui baris lama dengan data baru', abort: 'Batalkan seluruh impor' };
    var html =
      '<div class="callout info">' + I('info') + '<div><b>Alur aman:</b> unduh template → isi → unggah → periksa pratinjau & validasi → pilih tindakan duplikat → konfirmasi. ' +
      (cfg.desc || '') + ' Maksimal ' + (cfg.maxRows || 2000) + ' baris / ' + (cfg.maxKB || 2048) + ' KB per unggahan. Impor TIDAK PERNAH menghapus data lama.</div></div>' +
      '<div class="row wrap mb-12" style="gap:8px">' +
      '<button class="btn btn-out btn-sm" data-action="dtwiz-tpl">' + I('download') + ' Unduh Template CSV</button>' +
      '<span class="tiny muted">delimiter ; (atau ,) · UTF-8 · kompatibel Excel</span></div>' +
      '<div class="field"><label>Berkas CSV <span class="f-req">*</span></label><input class="input" type="file" id="dtwiz-file" accept=".csv,text/csv"></div>' +
      '<div id="dtwiz-body"></div>';
    openModal({ title: cfg.title || 'Upload Massal CSV', wide: true, body: html, okText: 'Periksa & Lanjut', onOk: function () {
      /* Tahap 1: ok = parse+validate; Tahap 2 (setelah results) ok = konfirmasi impor */
      if (!state.results) { wizardAnalyze(); return false; }
      wizardConfirm();
      return false;
    }});
    function el(id) { return document.getElementById(id); }
    function body() { return el('dtwiz-body'); }
    function readData(cb) {
      var f = el('dtwiz-file') && el('dtwiz-file').files && el('dtwiz-file').files[0];
      if (!f) { toast('Pilih berkas CSV terlebih dahulu.', 'err'); return; }
      if (f.size > (cfg.maxKB || 2048) * 1024) { toast('Berkas melebihi ' + (cfg.maxKB || 2048) + ' KB — pecah menjadi beberapa unggahan.', 'err'); return; }
      var r = new FileReader();
      r.onerror = function () { toast('Berkas tidak dapat dibaca — coba lagi.', 'err'); };
      r.onload = function () { cb(String(r.result || '')); };
      r.readAsText(f, 'UTF-8');
    }
    /* tombol template diikat langsung pada modal (bukan listener dokumen yang
       menumpuk setiap kali wizard dibuka) */
    document.querySelectorAll('[data-action="dtwiz-tpl"]').forEach(function (b) {
      b.addEventListener('click', function () {
        var hdr = cfg.cols.map(function (c) { return c.label; });
        var ex = cfg.cols.map(function (c) { return c.example !== undefined ? c.example : ''; });
        DT.downloadCSV(cfg.fileName || 'template-sirek.csv', [hdr, ex]);
        toast('Template CSV diunduh.', 'ok');
      });
    });
    function wizardAnalyze() {
      readData(function (text) {
        var p = DT.parseCSV(text);
        if (!p.rows.length) { toast('CSV kosong atau tidak terbaca.', 'err'); return; }
        state.parsed = p;
        var headers = p.rows[0].slice();
        /* auto-map: cocok persis (case-ins) → alias */
        state.map = {};
        cfg.cols.forEach(function (c) {
          var idx = -1;
          headers.forEach(function (h, i) { if (idx === -1 && String(h).trim().toLowerCase() === String(c.label).trim().toLowerCase()) idx = i; });
          if (idx === -1 && c.aliases) {
            headers.forEach(function (h, i) {
              if (idx === -1 && c.aliases.some(function (a) { return String(h).trim().toLowerCase() === String(a).toLowerCase(); })) idx = i;
            });
          }
          state.map[c.key] = idx; /* -1 = tak dipetakan */
        });
        renderMapping();
      });
    }
    function renderMapping() {
      var headers = state.parsed.rows[0];
      var mk = function (c) {
        var opts = '<option value="-1">— tidak diimpor —</option>' + headers.map(function (h, i) {
          return '<option value="' + i + '"' + (state.map[c.key] === i ? ' selected' : '') + '>' + esc(String(h).slice(0, 40)) + '</option>';
        }).join('');
        var req = c.required ? ' <span class="f-req">*</span>' : '';
        return '<div><label class="tiny semi">' + esc(c.label) + req + '</label><select class="select" style="width:100%" data-dtwiz-map="' + esc(c.key) + '">' + opts + '</select></div>';
      };
      body().innerHTML =
        '<div class="card mb-12"><div class="card-b"><div class="tiny semi mb-8">Pemetaan kolom CSV → kolom database (' + (state.parsed.rows.length - 1) + ' baris terbaca, delimiter "' + (state.parsed.delimiter || ';') + '")</div>' +
        '<div class="grid-auto">' + cfg.cols.map(mk).join('') + '</div>' +
        '<div class="mt-8"><button class="btn btn-pri btn-sm" data-action="dtwiz-validate">' + I('check') + ' Validasi & Pratinjau</button></div>' +
        '</div></div><div id="dtwiz-valid"></div>';
      body().querySelectorAll('[data-dtwiz-map]').forEach(function (sel) {
        sel.addEventListener('change', function () { state.map[sel.getAttribute('data-dtwiz-map')] = Number(sel.value); });
      });
      var vb = body().querySelector('[data-action="dtwiz-validate"]');
      if (vb) vb.addEventListener('click', validate);
    }
    function validate() {
      var rows = state.parsed.rows.slice(1);
      if (!rows.length) { toast('Tidak ada baris data pada CSV.', 'err'); return; }
      if (rows.length > (cfg.maxRows || 2000)) { toast('Jumlah baris (' + rows.length + ') melebihi batas ' + (cfg.maxRows || 2000) + ' — pecah berkas.', 'err'); return; }
      var ok = 0, bad = 0, dup = 0, errs = [], objs = [], seenKey = {};
      rows.forEach(function (r, ri) {
        var values = {};
        cfg.cols.forEach(function (c) {
          var idx = state.map[c.key];
          values[c.key] = (idx >= 0 && idx < r.length) ? String(r[idx]).trim() : '';
        });
        var res = cfg.buildRow(values, ri + 2) || {};
        var errors = res.errors || [];
        if (!errors.length && res.obj) {
          var uk = res.obj.__uk || ((res.obj.email || res.obj.kode || res.obj.text || res.obj.nama || '') + '').toLowerCase();
          if (uk && seenKey[uk]) { errors.push('Duplikat di dalam berkas (baris ' + seenKey[uk] + ')'); res.dupeOf = res.dupeOf || { __file: true }; }
          else if (uk) seenKey[uk] = ri + 2;
        }
        if (res.dupeOf) dup++;
        if (errors.length) { bad++; if (errs.length < 40) errs.push('<b>Baris ' + (ri + 2) + '</b> — ' + errors.map(esc).join('; ')); }
        else { ok++; if (res.obj) res.obj.__row = ri + 2; objs.push({ obj: res.obj, dupeOf: res.dupeOf || null, row: ri + 2 }); }
      });
      state.results = { ok: ok, bad: bad, dup: dup, errs: errs, objs: objs };
      renderValid();
    }
    function renderValid() {
      var R = state.results;
      var needStrategy = R.dup > 0 && strategies.indexOf('skip') !== -1;
      var html = '<div class="card mb-12"><div class="card-b">' +
        '<div class="row wrap" style="gap:14px">' +
        '<span class="badge b-ok">Valid: ' + R.ok + '</span>' +
        '<span class="badge b-dan">Tidak valid: ' + R.bad + '</span>' +
        '<span class="badge ' + (R.dup ? 'b-warn' : 'b-gray') + '">Duplikat terdeteksi: ' + R.dup + '</span>' +
        '<span class="badge b-info">Baris dibatalkan: ' + R.bad + '</span></div>';
      if (R.errs.length) html += '<div class="tiny muted mt-8 mb-4 semi">Alasan kesalahan per baris:</div><div class="small" style="max-height:150px;overflow:auto;border:1px solid #eee;border-radius:6px;padding:8px">' + R.errs.map(function (e) { return '<div class="mt-4">' + e + '</div>'; }).join('') + '</div>';
      if (R.dup) {
        html += '<div class="mt-12"><div class="tiny semi mb-4">Tindakan terhadap data duplikat:</div>' +
          strategies.map(function (s) {
            return '<label class="row" style="gap:6px;margin-bottom:4px"><input type="radio" name="dtwiz-mode" value="' + s + '"' + (state.mode === s ? ' checked' : '') + '> <span class="small">' + SLBL[s] + '</span></label>';
          }).join('') + '</div>';
      }
      html += '</div></div>';
      if (R.ok) html += '<div class="callout warn">' + I('alert') + '<div>Konfirmasi terakhir: <b>' + R.ok + ' baris valid</b> akan diimpor ke database Supabase' + (R.dup ? ' sesuai strategi duplikat yang dipilih' : '') + '. Data lama tidak dihapus.</div></div>';
      else html += '<div class="callout warn">' + I('alert') + '<div>Tidak ada baris valid — perbaiki berkas lalu validasi ulang.</div></div>';
      body().querySelector('#dtwiz-valid').innerHTML = html;
      body().querySelectorAll('input[name="dtwiz-mode"]').forEach(function (rd) {
        rd.addEventListener('change', function () { state.mode = rd.value; });
      });
      var okBtn = document.querySelector('[data-action="modal-ok"]');
      if (okBtn) okBtn.textContent = R.ok ? ('Konfirmasi & Impor ' + R.ok + ' Baris') : 'Periksa & Lanjut';
      toast('Validasi selesai: ' + R.ok + ' valid, ' + R.bad + ' tidak valid, ' + R.dup + ' duplikat.', R.bad ? 'warn' : 'ok');
    }
    function wizardConfirm() {
      var R = state.results;
      if (!R || !R.ok) return;
      var mode = state.mode;
      /* batalkan jika ada duplikat dan strategi abort dipilih */
      if (R.dup && mode === 'abort') { toast('Impor dibatalkan — masih ada data duplikat.', 'warn'); return; }
      var okBtn = document.querySelector('[data-action="modal-ok"]');
      if (okBtn) { okBtn.disabled = true; okBtn.textContent = 'Mengimpor…'; }
      var toSend = R.objs.filter(function (o) { return !(o.dupeOf && mode === 'skip'); });
      var skippedDupes = R.objs.length - toSend.length;
      Promise.resolve(cfg.doImport(toSend.map(function (o) { return o.obj; }), mode, function (done, total) {
        if (okBtn) okBtn.textContent = 'Mengimpor… ' + done + '/' + total;
      })).then(function (rep) {
        if (okBtn) { okBtn.disabled = true; okBtn.textContent = 'Impor Selesai'; }
        renderReport(rep, skippedDupes);
        if (typeof audit === 'function' && me()) {
          audit(me().id, 'IMPORT_CSV', cfg.title || 'data', 'Berhasil ' + (rep.imported || 0) + ' · diperbarui ' + (rep.updated || 0) + ' · dilewati ' + ((rep.skipped || 0) + skippedDupes) + ' · gagal ' + ((rep.failed || []).length));
          saveDB();
        }
        if (window.SirekSync && window.SirekSync.pullNow) {
          window.SirekSync.pullNow({ silent: true }).then(function () { render(); }).catch(function () { if (typeof render === 'function') render(); });
        } else if (typeof render === 'function') render();
      }).catch(function (e) {
        if (okBtn) { okBtn.disabled = false; okBtn.textContent = 'Konfirmasi & Impor'; }
        toast('Impor gagal: ' + String(e && e.message || e), 'err');
      });
    }
    function renderReport(rep, skippedDupes) {
      var failed = rep.failed || [];
      var html = '<div class="card"><div class="card-b">' +
        '<div class="h-font semi mb-8">' + I('check') + ' Laporan Hasil Impor</div>' +
        '<div class="row wrap" style="gap:10px">' +
        '<span class="badge b-ok">Berhasil: ' + (rep.imported || 0) + '</span>' +
        '<span class="badge b-info">Diperbarui: ' + (rep.updated || 0) + '</span>' +
        '<span class="badge b-gray">Dilewati: ' + ((rep.skipped || 0) + skippedDupes) + '</span>' +
        '<span class="badge ' + (failed.length ? 'b-dan' : 'b-gray') + '">Gagal: ' + failed.length + '</span></div>' +
        (rep.note ? '<div class="tiny muted mt-8">' + esc(rep.note) + '</div>' : '') +
        (failed.length ? '<div class="tiny muted mt-8 mb-4 semi">Baris gagal:</div><div class="small" style="max-height:170px;overflow:auto;border:1px solid #eee;border-radius:6px;padding:8px">' +
          failed.slice(0, 40).map(function (f) { return '<div class="mt-4"><b>Baris ' + f.row + '</b> — ' + esc(f.reason || '') + '</div>'; }).join('') + '</div>' : '') +
        '</div></div>';
      body().innerHTML = html;
      var vb = body().parentElement.querySelector('#dtwiz-valid'); if (vb) vb.innerHTML = '';
    }
  };

  /* ============ REGISTRY MENU SUPERADMIN ============ */
  /* Setiap entri: export(fmt)->opts DT.exporters, import()->cfg wizard, hasTpl */
  var M = {};
  UI.menus = M;

  function usersFiltered() {
    var q = (window._usQ || '').trim().toLowerCase();
    var fRole = window._usRole || '';
    var fUnit = window._usUnit || '';
    return DB.users.filter(function (u) {
      if (q && ((u.name || '') + ' ' + (u.email || '')).toLowerCase().indexOf(q) === -1) return false;
      if (fRole && userRoles(u).indexOf(fRole) === -1) return false;
      if (fUnit) { var us = Array.isArray(u.units) ? u.units : []; if (us.indexOf(fUnit) === -1) return false; }
      return true;
    });
  }
  function rolesOf(u) {
    return (Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role]).filter(Boolean);
  }

  /* ---------- Pengguna & Role ---------- */
  M.users = {
    exportOpts: function (fmt) {
      var rows = usersFiltered().map(function (u) {
        return [u.id, u.name, u.email || '', rolesOf(u).join('; '), (Array.isArray(u.units) ? u.units : []).join('; '),
          u.active ? 'Aktif' : 'Nonaktif', u.foto ? 'ada' : '-', fmtDate(u.createdAt)];
      });
      return { name: 'pengguna-role', title: 'Data Pengguna & Role', subtitle: 'Ekspor mengikuti filter aktif menu Pengguna & Role',
        cols: [{label:'ID',width:8},{label:'Nama',width:16},{label:'Email',width:18},{label:'Roles',width:14},{label:'Unit Kewenangan',width:20},{label:'Status',width:8},{label:'Foto',width:6},{label:'Terdaftar',width:10}],
        rows: rows,
        meta: ['Total baris: ' + rows.length + ' (seluruh pengguna: ' + DB.users.length + ')', 'Dicetak: ' + DT.witaStamp(), 'Kolom kredensial tidak diekspor (keamanan)'] };
    },
    import: function () {
      var ROLE_KEYS = Object.keys(ROLES);
      return {
        title: 'Upload Massal CSV — Pengguna', fileName: 'template-pengguna-sirek.csv', maxRows: 1000,
        desc: 'Impor membuat akun BARU saja. Akun dengan email yang sudah terdaftar dapat <b>dilewati</b> atau impor dibatalkan — role/hak akses akun lama tidak pernah diubah massal. Akun impor belum punya sandi: terbitkan <b>Reset Kata Sandi</b> (menu ini) agar pemilik dapat menetapkan sandinya.',
        cols: [
          { key: 'name', label: 'nama', required: true, aliases: ['nama lengkap', 'name'], example: 'Budi Santoso' },
          { key: 'email', label: 'email', required: true, type: 'email', example: 'budi@contoh.id' },
          { key: 'roles', label: 'roles', aliases: ['role'], example: 'operator', note: 'pisahkan dengan ; (maks 3)' },
          { key: 'units', label: 'unit', aliases: ['units', 'unit kewenangan'], example: 'RSUD Aji Muhammad Idris', note: 'pisahkan dengan ;' },
          { key: 'active', label: 'status', aliases: ['aktif'], example: 'aktif', note: 'aktif / nonaktif' }
        ],
        strategies: ['skip', 'abort'],
        buildRow: function (v) {
          var errors = [];
          if (!v.name || v.name.length < 3) errors.push('Nama wajib (min 3 karakter)');
          var em = (v.email || '').toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) errors.push('Email tidak valid');
          var rl = (v.roles || 'pelamar').split(/[;,]/).map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
          if (!rl.length) rl = ['pelamar'];
          if (rl.length > 3) errors.push('Maksimal 3 role');
          rl.forEach(function (r) { if (ROLE_KEYS.indexOf(r) === -1) errors.push('Role tidak dikenal: ' + r); });
          var units = (v.units || '').split(/[;]/).map(function (s) { return s.trim(); }).filter(Boolean);
          var dupe = DB.users.find(function (u) { return String(u.email || '').toLowerCase() === em; }) || null;
          if (dupe) errors.length = 0; /* duplikat ditangani strategi */
          if (errors.length) return { errors: errors };
          return { obj: { name: v.name, email: em, roles: rl, units: units,
              active: String(v.active || 'aktif').toLowerCase() !== 'nonaktif',
              __uk: em }, dupeOf: dupe };
        },
        doImport: function (objs, mode) {
          var imported = 0; var failed = [];
          var sbc = window.sb;
          if (!sbc) return Promise.reject(new Error('Supabase belum terhubung.'));
          return objs.reduce(function (chain, o) {
            return chain.then(function () {
              var dupe = DB.users.find(function (u) { return String(u.email || '').toLowerCase() === o.email; });
              if (dupe) { /* dilewati (skip) — hanya strategi skip yang sampai sini */ return null; }
              var nu = { id: uid('u'), name: o.name, email: o.email, role: o.roles[0], roles: o.roles,
                units: o.units, active: o.active !== false, createdAt: now() };
              return sbc.from('users').upsert({ id: nu.id, name: nu.name, email: nu.email, role: nu.role,
                  roles: nu.roles, units: nu.units, active: nu.active }, { onConflict: 'id' })
                .then(function (res) {
                  if (res && res.error) { failed.push({ row: o.__row || '-', reason: res.error.message || 'ditolak server' }); return; }
                  DB.users.push(nu); imported++;
                });
            });
          }, Promise.resolve()).then(function () {
            saveDB();
            return { imported: imported, updated: 0, skipped: 0, failed: failed,
              note: 'Akun baru belum memiliki kata sandi: gunakan tombol Reset Kata Sandi di menu Pengguna untuk menerbitkan token pemulihan kepada pemilik akun.' };
          });
        }
      };
    }
  };

  /* ---------- Kelola Data Pelamar ---------- */
  M.pelamar = {
    exportOpts: function () {
      var STATUS_TXT = { menunggu: 'Menunggu Verifikasi', diterima: 'Berkas Diterima', ditolak: 'Berkas Ditolak' };
      var rows = plApplyFilters(plJoinRows()).map(function (r) {
        var bs = r.lUtama && r.lUtama.berkas && r.lUtama.berkas.status;
        var st = !r.lams.length ? 'Belum Mengajukan' : (STATUS_TXT[bs] || 'Mengajukan');
        return [r.u.name, r.u.email || '', r.p.nik || '', r.p.gender === 'L' ? 'L' : (r.p.gender === 'P' ? 'P' : ''),
          r.p.tglLahir || '', r.p.phone || '',
          r.pendLast ? r.pendLast.jenjang : '', r.pendLast ? (r.pendLast.jurusan || '') : '', r.pendLast ? (r.pendLast.institusi || '') : '',
          (r.pendLast && typeof r.pendLast.ipk === 'number') ? r.pendLast.ipk : '',
          r.biodataOk ? 'Lengkap' : 'Kurang', st,
          r.lo ? r.lo.jabatan : '', r.unit || '', r.per ? r.per.nama : '', fmtDate(r.u.createdAt)];
      });
      return { name: 'kelola-data-pelamar', title: 'Kelola Data Pelamar', subtitle: 'Ekspor mengikuti filter aktif (pencarian, pendidikan, biodata, periode, formasi, unit, status)',
        cols: [{label:'Nama',width:13},{label:'Email',width:13},{label:'NIK',width:11},{label:'L/P',width:4},{label:'Tgl Lahir',width:8},{label:'No HP/WA',width:9},{label:'Pendidikan',width:7},{label:'Jurusan',width:10},{label:'Institusi',width:12},{label:'IPK',width:4},{label:'Biodata',width:6},{label:'Status Lamaran',width:9},{label:'Formasi',width:9},{label:'Unit',width:11},{label:'Periode',width:8},{label:'Registrasi',width:8}],
        rows: rows,
        meta: ['Baris diekspor: ' + rows.length + ' dari total ' + DB.users.filter(function (u) { return userHasRole(u, 'pelamar'); }).length + ' pelamar', 'Dicetak: ' + DT.witaStamp()] };
    },
    import: function () {
      return {
        title: 'Upload Massal CSV — Akun Pelamar', fileName: 'template-pelamar-sirek.csv', maxRows: 1000, maxKB: 1024,
        desc: 'Impor membuat akun pelamar melalui RPC resmi server <b>sirek_daftar_pelamar</b> (email terverifikasi, sandi ter-hash bcrypt di server). Biodata lengkap diisi pelamar setelah masuk. Sandi bersifat sementara — wajib diganti pengguna.',
        cols: [
          { key: 'name', label: 'nama', required: true, example: 'Siti Rahmadani' },
          { key: 'email', label: 'email', required: true, type: 'email', example: 'siti@contoh.id' },
          { key: 'pass', label: 'kata_sandi', required: true, example: 'Passw0rdKuat', note: 'min 8 karakter — sementara' },
          { key: 'phone', label: 'no_wa', aliases: ['no. wa', 'phone', 'hp'], example: '081234567890' }
        ],
        strategies: ['skip', 'abort'],
        buildRow: function (v) {
          var errors = [];
          if (!v.name || v.name.length < 3) errors.push('Nama wajib (min 3 karakter)');
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((v.email || '').toLowerCase())) errors.push('Email tidak valid');
          if ((v.pass || '').length < 8) errors.push('Kata sandi minimal 8 karakter');
          var em = (v.email || '').toLowerCase();
          var dupe = DB.users.find(function (u) { return String(u.email || '').toLowerCase() === em; }) || null;
          if (errors.length) return { errors: errors };
          return { obj: { name: v.name, email: em, pass: v.pass, phone: v.phone || '', __uk: em }, dupeOf: dupe };
        },
        doImport: function (objs) {
          var sbc = window.sb;
          if (!sbc) return Promise.reject(new Error('Supabase belum terhubung.'));
          var imported = 0, failed = [];
          return objs.reduce(function (chain, o) {
            return chain.then(function () {
              return sbc.rpc('sirek_daftar_pelamar', { p_name: o.name, p_email: o.email, p_pass: o.pass, p_phone: o.phone })
                .then(function (res) {
                  if (res && res.error) failed.push({ row: o.__row || '-', reason: String(res.error.message || 'ditolak server').replace(/^VALIDASI:\s*/, '') });
                  else imported++;
                });
            });
          }, Promise.resolve()).then(function () {
            return { imported: imported, updated: 0, skipped: 0, failed: failed,
              note: 'Akun langsung dapat login. Biodata dan dokumen dilengkapi pelamar melalui dashboard masing-masing.' };
          });
        }
      };
    },
    tplExtraNote: true
  };

  /* ---------- Profil Pelamar ---------- */
  M.profil = {
    exportOpts: function () {
      var rows = ppApplyFilters(ppJoinRows()).map(function (r) {
        var p = r.p || {};
        return [r.u.name, r.u.email || '', p.nik || '', p.tempatLahir || '', p.tglLahir || '', p.gender || '', p.agama || '', p.statusNikah || '',
          p.tinggi || '', p.berat || '', p.alamat || '', p.phone || '', p.profesi || '', p.str_no || '', p.str_expired || '',
          (p.pendidikan || []).length, (p.pengalaman || []).length, fmtDate(p.updated_at || p.updatedAt || null)];
      });
      return { name: 'profil-pelamar', title: 'Profil Pelamar', subtitle: 'Biodata lengkap — ekspor mengikuti filter aktif menu Profil Pelamar',
        cols: [{label:'Nama',width:12},{label:'Email',width:12},{label:'NIK',width:11},{label:'Tempat Lahir',width:9},{label:'Tgl Lahir',width:8},{label:'L/P',width:4},{label:'Agama',width:7},{label:'Status Nikah',width:8},{label:'Tinggi',width:5},{label:'Berat',width:5},{label:'Alamat',width:16},{label:'No HP',width:9},{label:'Profesi',width:9},{label:'No STR',width:11},{label:'STR Exp',width:8},{label:'Riwayat Pendidikan',width:7},{label:'Pengalaman',width:7},{label:'Pembaruan Terakhir',width:9}],
        rows: rows, meta: ['Baris: ' + rows.length, 'Dicetak: ' + DT.witaStamp()] };
    }
  };

  /* ---------- Kelola Lowongan (+ Formasi, Periode) ---------- */
  M.lowongan = {
    exportOpts: function () {
      var rows = DB.lowongan.map(function (lo) {
        var cnt = DB.lamaran.filter(function (l) { return l.lowonganId === lo.id; }).length;
        var per = DB.periode.find(function (p) { return p.id === lo.periodeId; });
        return [lo.kode, lo.jabatan, lo.jalur, lo.unit || '', lo.kuota || 0, cnt, lo.status || 'aktif',
          lo.prof_kode || lo.profKode || '', lo.buka ? new Date(lo.buka).toISOString() : '', lo.deadline ? new Date(lo.deadline).toISOString() : '',
          per ? per.nama : '', lo.nakes ? 'ya' : 'tidak', (lo.certs || []).join('; ')];
      });
      return { name: 'lowongan', title: 'Kelola Lowongan', subtitle: 'Seluruh lowongan + jumlah pelamar per lowongan',
        cols: [{label:'Kode',width:8},{label:'Jabatan',width:18},{label:'Jalur',width:11},{label:'Unit',width:15},{label:'Kuota',width:5},{label:'Pelamar',width:6},{label:'Status',width:6},{label:'Kode Profesi',width:8},{label:'Buka (ISO)',width:13},{label:'Tutup (ISO)',width:13},{label:'Periode',width:9},{label:'Nakes',width:5},{label:'Sertifikat',width:12}],
        rows: rows, meta: ['Total: ' + rows.length + ' lowongan · ' + DB.lamaran.length + ' lamaran', 'Dicetak: ' + DT.witaStamp()] };
    },
    import: function () {
      return {
        title: 'Upload Massal CSV — Lowongan', fileName: 'template-lowongan-sirek.csv', maxRows: 300,
        desc: 'Kolom <b>kode</b> adalah kunci unik (tidak peka huruf besar-kecil). Lowongan dengan kode yang sudah ada dapat <b>dilewati</b> atau <b>diperbarui</b> (kolom yang dikosongkan tidak menimpa nilai lama).',
        cols: [
          { key: 'kode', label: 'kode', required: true, example: 'PRW-BLUD-01' },
          { key: 'jabatan', label: 'jabatan', required: true, example: 'Perawat' },
          { key: 'jalur', label: 'jalur', required: true, example: 'BLUD', note: 'BLUD / Penugasan Khusus / BKKD / Kontrak / Pihak Ketiga' },
          { key: 'unit', label: 'unit', example: 'RSUD Aji Muhammad Idris' },
          { key: 'kuota', label: 'kuota', type: 'number', required: true, example: '2' },
          { key: 'status', label: 'status', example: 'aktif', note: 'aktif / nonaktif' },
          { key: 'prof_kode', label: 'kode_profesi', aliases: ['prof_kode', 'profesi'], example: 'PRW-P' },
          { key: 'kualifikasi', label: 'kualifikasi', example: 'D3 Keperawatan, IPK >= 3,00' },
          { key: 'buka', label: 'buka', example: '2026-12-20 08:00', note: 'YYYY-MM-DD HH:MM (WITA)' },
          { key: 'deadline', label: 'tutup', aliases: ['deadline', 'tutup'], example: '2026-12-31 23:59', note: 'YYYY-MM-DD HH:MM (WITA)' },
          { key: 'periode', label: 'periode', aliases: ['periode_id'], example: '2026', note: 'nama/id periode yang sudah ada' },
          { key: 'nakes', label: 'nakes', example: 'ya', note: 'ya / tidak' }
        ],
        strategies: ['skip', 'update', 'abort'],
        buildRow: function (v) {
          var errors = [];
          if (!v.kode) errors.push('Kode wajib');
          if (!v.jabatan) errors.push('Jabatan wajib');
          var ku = Number(String(v.kuota).replace(',', '.'));
          if (!isFinite(ku) || ku < 0) errors.push('Kuota harus angka >= 0');
          var st = (v.status || 'aktif').toLowerCase();
          if (['aktif', 'nonaktif'].indexOf(st) === -1) errors.push('Status harus aktif/nonaktif');
          var per = null;
          if (v.periode) {
            var pv = v.periode.toLowerCase();
            per = DB.periode.find(function (p) { return String(p.nama).toLowerCase() === pv || String(p.id).toLowerCase() === pv; });
            if (!per) errors.push('Periode tidak ditemukan: ' + v.periode);
          }
          var kodeUp = v.kode.toUpperCase();
          var dupe = DB.lowongan.find(function (l) { return String(l.kode).toUpperCase() === kodeUp; }) || null;
          function ts(s) {
            if (!s) return null;
            var m = String(s).trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/);
            if (!m) return NaN;
            return new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T' + (m[4] || '00') + ':' + (m[5] || '00') + ':00+08:00').getTime();
          }
          var buka = ts(v.buka), dl = ts(v.deadline);
          if (v.buka && isNaN(buka)) errors.push('Format buka tidak valid');
          if (v.deadline && isNaN(dl)) errors.push('Format tutup tidak valid');
          if (errors.length) return { errors: errors };
          return { obj: { kode: v.kode, jabatan: v.jabatan, jalur: v.jalur, unit: v.unit || '', kuota: Math.round(ku),
              status: st, prof_kode: (v.prof_kode || '').toUpperCase() || null, kualifikasi: v.kualifikasi || '',
              buka: buka, deadline: dl, periode: per ? per.id : null, nakes: String(v.nakes || '').toLowerCase() === 'ya',
              __uk: kodeUp }, dupeOf: dupe };
        },
        doImport: function (objs, mode) {
          var sbc = window.sb;
          if (!sbc) return Promise.reject(new Error('Supabase belum terhubung.'));
          var imported = 0, updated = 0, failed = [];
          return objs.reduce(function (chain, o) {
            return chain.then(function () {
              var kodeUp = String(o.kode).toUpperCase();
              var ex = DB.lowongan.find(function (l) { return String(l.kode).toUpperCase() === kodeUp; });
              if (ex && mode === 'skip') return null;
              var row = ex ? {
                id: ex.id, kode: ex.kode, jabatan: o.jabatan || ex.jabatan, jalur: o.jalur || ex.jalur,
                unit: o.unit || ex.unit || null, kuota: o.kuota !== undefined && o.kuota !== null ? o.kuota : ex.kuota,
                status: o.status || ex.status, prof_kode: o.prof_kode || ex.prof_kode || null,
                kualifikasi: o.kualifikasi || ex.kualifikasi || null,
                buka: o.buka || ex.buka || null, deadline: o.deadline || ex.deadline || null,
                periode_id: o.periode || ex.periodeId || ex.periode_id || null,
                nakes: typeof o.nakes === 'boolean' ? o.nakes : !!ex.nakes
              } : {
                id: uid('lo'), kode: o.kode, jabatan: o.jabatan, jalur: o.jalur, unit: o.unit || null,
                kuota: o.kuota, status: o.status, prof_kode: o.prof_kode, kualifikasi: o.kualifikasi || null,
                buka: o.buka || null, deadline: o.deadline || null, periode_id: o.periode || null,
                nakes: !!o.nakes, createdAt: now()
              };
              return sbc.from('lowongan').upsert(row, { onConflict: 'id' }).then(function (res) {
                if (res && res.error) { failed.push({ row: o.__row || o.kode, reason: res.error.message || 'ditolak server' }); return; }
                if (ex) { /* pembaruan lokal terkendali */
                  ex.jabatan = row.jabatan; ex.jalur = row.jalur; ex.unit = row.unit; ex.kuota = row.kuota;
                  ex.status = row.status; ex.profKode = row.prof_kode; ex.kualifikasi = row.kualifikasi;
                  ex.buka = row.buka; ex.deadline = row.deadline; ex.periodeId = row.periode_id; ex.nakes = row.nakes;
                  updated++;
                } else {
                  DB.lowongan.push({ id: row.id, kode: row.kode, jabatan: row.jabatan, jalur: row.jalur, unit: row.unit || '',
                    kuota: row.kuota, status: row.status, profKode: row.prof_kode || '', kualifikasi: row.kualifikasi || '',
                    buka: row.buka, deadline: row.deadline, periodeId: row.periode_id, nakes: row.nakes, certs: [], createdAt: row.createdAt });
                  imported++;
                }
              });
            });
          }, Promise.resolve()).then(function () {
            saveDB();
            return { imported: imported, updated: updated, skipped: 0, failed: failed };
          });
        }
      };
    }
  };

  /* ---------- Formasi Master ---------- */
  M.formasi = {
    exportOpts: function () {
      var rows = (DB.formasi_master || []).map(function (f) {
        return [f.kode, f.nama, f.aktif ? 'aktif' : 'nonaktif', fmtDate(f.createdAt)];
      });
      return { name: 'formasi-master', title: 'Formasi Master', subtitle: 'Daftar formasi/jabatan master',
        cols: [{label:'Kode',width:14},{label:'Nama',width:50},{label:'Status',width:16},{label:'Dibuat',width:20}],
        rows: rows, meta: ['Total: ' + rows.length, 'Dicetak: ' + DT.witaStamp()] };
    },
    import: function () {
      return {
        title: 'Upload Massal CSV — Formasi Master', fileName: 'template-formasi-sirek.csv', maxRows: 300,
        desc: 'Kode dan nama formasi unik (tidak peka huruf besar-kecil).',
        cols: [
          { key: 'kode', label: 'kode', required: true, example: 'PRW-P' },
          { key: 'nama', label: 'nama', required: true, example: 'Perawat — Penugasan Khusus' },
          { key: 'aktif', label: 'status', example: 'aktif', note: 'aktif / nonaktif' }
        ],
        strategies: ['skip', 'update', 'abort'],
        buildRow: function (v) {
          var errors = [];
          if (!v.kode) errors.push('Kode wajib');
          if (!v.nama) errors.push('Nama wajib');
          var st = (v.aktif || 'aktif').toLowerCase();
          if (['aktif', 'nonaktif'].indexOf(st) === -1) errors.push('Status harus aktif/nonaktif');
          var dupe = (DB.formasi_master || []).find(function (f) {
            return String(f.kode).toUpperCase() === v.kode.toUpperCase() || String(f.nama).toLowerCase() === v.nama.toLowerCase();
          }) || null;
          if (errors.length) return { errors: errors };
          return { obj: { kode: v.kode.toUpperCase(), nama: v.nama, aktif: st === 'aktif', __uk: v.kode.toUpperCase() }, dupeOf: dupe };
        },
        doImport: function (objs, mode) {
          var sbc = window.sb;
          if (!sbc) return Promise.reject(new Error('Supabase belum terhubung.'));
          var imported = 0, updated = 0, failed = [];
          return objs.reduce(function (chain, o) {
            return chain.then(function () {
              var ex = (DB.formasi_master || []).find(function (f) { return String(f.kode).toUpperCase() === o.kode || String(f.nama).toLowerCase() === o.nama.toLowerCase(); });
              if (ex && mode === 'skip') return null;
              var row = ex ? { id: ex.id, nama: o.nama, kode: o.kode, aktif: o.aktif, updated_at: now() }
                           : { id: uid('fm'), nama: o.nama, kode: o.kode, aktif: o.aktif, created_by: me() ? me().id : null, createdAt: now() };
              return sbc.from('formasi_master').upsert(row, { onConflict: 'id' }).then(function (res) {
                if (res && res.error) { failed.push({ row: o.kode, reason: res.error.message || 'ditolak server' }); return; }
                if (ex) { ex.nama = o.nama; ex.kode = o.kode; ex.aktif = o.aktif; updated++; }
                else { DB.formasi_master = DB.formasi_master || []; DB.formasi_master.push(row); imported++; }
              });
            });
          }, Promise.resolve()).then(function () {
            saveDB();
            return { imported: imported, updated: updated, skipped: 0, failed: failed };
          });
        }
      };
    }
  };

  /* ---------- Bank Soal CBT ---------- */
  M.soal = {
    exportOpts: function () {
      var F = window._bankF || { prof: '', q: '' };
      var list = (typeof bankMatch === 'function') ? DB.questions.filter(function (q) { return bankMatch(q, F); }) : DB.questions;
      var rows = list.map(function (q) {
        var scope = '';
        if (q.profKode) scope = String(q.profKode).toUpperCase();
        else if (q.lowonganId) { var l = DB.lowongan.find(function (x) { return x.id === q.lowonganId; }); scope = l ? l.kode : ''; }
        var o = q.options || [];
        return [scope, q.text, o[0] || '', o[1] || '', o[2] || '', o[3] || '', o[4] || '', 'ABCDE'[q.answer] || 'A',
          q.tingkat === 1 ? 'mudah' : q.tingkat === 3 ? 'sulit' : 'sedang', q.nonaktif ? 'nonaktif' : 'aktif'];
      });
      return { name: 'bank-soal', title: 'Bank Soal CBT', subtitle: 'Ekspor mengikuti filter aktif (lingkup profesi & pencarian)',
        cols: [{label:'Lingkup',width:9},{label:'Pertanyaan',width:32},{label:'Opsi A',width:11},{label:'Opsi B',width:11},{label:'Opsi C',width:11},{label:'Opsi D',width:11},{label:'Opsi E',width:8},{label:'Kunci',width:5},{label:'Tingkat',width:6},{label:'Status',width:7}],
        rows: rows, meta: ['Baris: ' + rows.length + ' dari total ' + DB.questions.length + ' soal', 'Dicetak: ' + DT.witaStamp()] };
    }
  };

  /* ---------- Verifikasi Berkas (superadmin view) ---------- */
  M.verifikasi = {
    exportOpts: function () {
      var L = staffVisibleLamaran ? staffVisibleLamaran() : DB.lamaran;
      var tab = window._opTab || 'menunggu';
      var rows = L.filter(function (l) { return l.berkas && l.berkas.status === tab; }).map(function (l) {
        var u = DB.users.find(function (x) { return x.id === l.pelamarId; }) || {};
        var lo = lowonganOf(l) || {};
        return [l.id, u.name || l.pelamarId, lo.jabatan || '', lo.unit || '', fmtDate(l.createdAt), l.berkas.status,
          l.berkas.decidedBy ? ((DB.users.find(function (x) { return x.id === l.berkas.decidedBy; }) || {}).name || '') : '',
          fmtDT(l.berkas.decidedAt), l.berkas.note || ''];
      });
      return { name: 'verifikasi-berkas', title: 'Verifikasi Berkas', subtitle: 'Tab aktif: ' + tab + ' — ekspor mengikuti filter',
        cols: [{label:'No Lamaran',width:9},{label:'Pelamar',width:16},{label:'Formasi',width:14},{label:'Unit',width:15},{label:'Diajukan',width:9},{label:'Status',width:9},{label:'Verifikator',width:12},{label:'Waktu Keputusan',width:11},{label:'Catatan',width:15}],
        rows: rows, meta: ['Baris: ' + rows.length, 'Dicetak: ' + DT.witaStamp()] };
    }
  };

  /* ---------- Distribusi Berkas ---------- */
  M.distribusi = {
    exportOpts: function () {
      var rows = distinctUnits().map(function (un) {
        var staff = function (role) {
          return DB.users.filter(function (u) { return userHasRole(u, role) && (Array.isArray(u.units) ? u.units : []).indexOf(un) !== -1; })
            .map(function (u) { return u.name; }).join('; ');
        };
        var cnt = DB.lamaran.filter(function (l) { return lowonganUnitOf(l) === un; }).length;
        return [un, staff('operator'), staff('penguji'), staff('wawancara'), cnt];
      });
      return { name: 'distribusi-berkas', title: 'Distribusi Berkas per Unit', subtitle: 'Penugasan petugas dan beban lamaran per unit',
        cols: [{label:'Unit',width:20},{label:'Operator Berkas',width:22},{label:'Tim Penguji',width:22},{label:'Pewawancara',width:22},{label:'Lamaran',width:7}],
        rows: rows, meta: ['Unit: ' + rows.length, 'Dicetak: ' + DT.witaStamp()] };
    }
  };

  /* ---------- Monitor Dokumen ---------- */
  M.dokumen = {
    exportOpts: function () {
      var rows = [];
      Object.keys(DB.files || {}).forEach(function (uid_) {
        var u = DB.users.find(function (x) { return x.id === uid_; }) || {};
        Object.keys(DB.files[uid_] || {}).forEach(function (k) {
          var f = DB.files[uid_][k];
          if (!f || f.__del) return;
          rows.push([u.name || uid_, docLabelOf ? docLabelOf(k) : k, f.name || '', Math.round((f.size || 0) / 1024) + ' KB',
            f.storagePath ? f.storagePath : '-', fmtDT(f.uploadedAt)]);
        });
      });
      return { name: 'monitor-dokumen', title: 'Monitor Dokumen (Metadata)', subtitle: 'Metadata dokumen — isi berkas tetap di Supabase Storage (tidak diekspor)',
        cols: [{label:'Pemilik',width:16},{label:'Jenis',width:20},{label:'Nama Berkas',width:22},{label:'Ukuran',width:8},{label:'Object Path (Storage)',width:26},{label:'Diunggah',width:12}],
        rows: rows, meta: ['Dokumen: ' + rows.length, 'Dicetak: ' + DT.witaStamp(), 'Path adalah metadata; berkas fisik tidak diekspor'] };
    }
  };

  /* ---------- Audit Log ---------- */
  M.audit = {
    exportOpts: function () {
      var fRole = window._audRole || '', fAct = window._audAct || '', q = (window._audQ || '').toLowerCase();
      var list = DB.audit.filter(function (a) {
        if (fRole && a.role !== fRole) return false;
        if (fAct && a.action !== fAct) return false;
        if (q && ((a.userName || '') + ' ' + (a.target || '') + ' ' + (a.detail || '')).toLowerCase().indexOf(q) === -1) return false;
        return true;
      }).reverse();
      var rows = list.map(function (a) { return [fmtDT(a.ts), new Date(a.ts).toISOString(), a.userName || a.userId, a.role || '', a.action, a.target || '', a.detail || '']; });
      return { name: 'audit-log', title: 'Log Aktivitas (Audit Trail)', subtitle: 'Ekspor mengikuti filter aktif (role, aksi, pencarian)',
        cols: [{label:'Waktu (WITA)',width:12},{label:'ISO',width:14},{label:'Pengguna',width:14},{label:'Role',width:8},{label:'Aksi',width:14},{label:'Target',width:12},{label:'Detail',width:26}],
        rows: rows, meta: ['Entri: ' + rows.length + ' dari total ' + DB.audit.length, 'Dicetak: ' + DT.witaStamp(), 'Log bersifat append-only'] };
    }
  };

  /* ---------- Jadwal, Nilai, Kesehatan, Wawancara, Hasil ---------- */
  function stageRows(filterFn, extras) {
    var L = staffVisibleLamaran ? staffVisibleLamaran() : DB.lamaran;
    return L.filter(filterFn).map(function (l) {
      var u = DB.users.find(function (x) { return x.id === l.pelamarId; }) || {};
      var lo = lowonganOf(l) || {};
      return [l.id, u.name || l.pelamarId, lo.jabatan || '', lo.unit || ''].concat(extras ? extras(l) : []);
    });
  }
  M.jadwal = {
    exportOpts: function () {
      var rows = stageRows(function (l) { return l.kompetensi; }, function (l) {
        var k = l.kompetensi || {};
        return [k.jadwal ? fmtDT(k.jadwal) : '-', k.status || 'belum'];
      });
      return { name: 'jadwal-seleksi', title: 'Jadwal Seleksi (Kompetensi)', subtitle: 'Seluruh lamaran dalam lingkup unit',
        cols: [{label:'No Lamaran',width:9},{label:'Pelamar',width:17},{label:'Formasi',width:14},{label:'Unit',width:15},{label:'Jadwal',width:14},{label:'Status',width:10}],
        rows: rows, meta: ['Baris: ' + rows.length, 'Dicetak: ' + DT.witaStamp()] };
    }
  };
  function nilaiOf(l) {
    var k = l.kompetensi || {};
    return (typeof k.nilai === 'number') ? k.nilai : (typeof k.score === 'number' ? k.score : '');
  }
  M.nilai = {
    exportOpts: function () {
      var rows = stageRows(function (l) { return l.kompetensi && l.kompetensi.status === 'selesai'; }, function (l) {
        return [nilaiOf(l), l.kompetensi.selesaiAt ? fmtDT(l.kompetensi.selesaiAt) : ''];
      });
      var vals = rows.map(function (r) { return Number(r[4]) || 0; });
      var avg = vals.length ? Math.round(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length * 10) / 10 : 0;
      return { name: 'nilai-cbt', title: 'Hasil CBT (Nilai Kompetensi)', subtitle: 'Rata-rata: ' + avg,
        cols: [{label:'No Lamaran',width:9},{label:'Pelamar',width:18},{label:'Formasi',width:15},{label:'Unit',width:15},{label:'Nilai',width:7},{label:'Selesai',width:13}],
        rows: rows, meta: ['Peserta selesai: ' + rows.length + ' · rata-rata ' + avg, 'Dicetak: ' + DT.witaStamp()] };
    }
  };
  M.kesehatan = {
    exportOpts: function () {
      var rows = stageRows(function (l) { return l.kesehatan && (l.kesehatan.status && l.kesehatan.status !== 'belum'); }, function (l) {
        var k = l.kesehatan || {};
        return [k.status || '-', typeof k.nilai === 'number' ? k.nilai : '', k.note || ''];
      });
      return { name: 'test-kesehatan', title: 'Hasil Test Kesehatan', subtitle: 'Seluruh lamaran tahap kesehatan',
        cols: [{label:'No Lamaran',width:9},{label:'Pelamar',width:17},{label:'Formasi',width:14},{label:'Unit',width:15},{label:'Status',width:9},{label:'Nilai',width:7},{label:'Catatan',width:22}],
        rows: rows, meta: ['Baris: ' + rows.length, 'Dicetak: ' + DT.witaStamp()] };
    }
  };
  M.wawancara = {
    exportOpts: function () {
      var rows = stageRows(function (l) { return l.wawancara && (l.wawancara.status && l.wawancara.status !== 'belum'); }, function (l) {
        var w = l.wawancara || {};
        return [typeof w.nilai === 'number' ? w.nilai : '', w.note || '', w.by ? ((DB.users.find(function (x) { return x.id === w.by; }) || {}).name || '') : ''];
      });
      return { name: 'penilaian-wawancara', title: 'Hasil Penilaian Wawancara', subtitle: 'Seluruh lamaran yang telah dinilai',
        cols: [{label:'No Lamaran',width:9},{label:'Pelamar',width:17},{label:'Formasi',width:14},{label:'Unit',width:15},{label:'Nilai',width:7},{label:'Catatan',width:24},{label:'Pewawancara',width:12}],
        rows: rows, meta: ['Baris: ' + rows.length, 'Dicetak: ' + DT.witaStamp()] };
    }
  };
  M.hasil = {
    exportOpts: function () {
      var L = (staffVisibleLamaran ? staffVisibleLamaran() : DB.lamaran).filter(function (l) { return l.stage === 'hasil' && l.hasil && l.hasil.final !== null; })
        .slice().sort(function (a, b) { return (b.hasil.final || 0) - (a.hasil.final || 0); });
      var rows = L.map(function (l) {
        var u = DB.users.find(function (x) { return x.id === l.pelamarId; }) || {};
        var lo = lowonganOf(l) || {};
        var k = l.kompetensi || {}, w = l.wawancara || {}, kh = l.kesehatan || {};
        return [l.hasil.rank || '', u.name || l.pelamarId, lo.jabatan || '', lo.unit || '',
          typeof k.nilai === 'number' ? k.nilai : '', typeof w.nilai === 'number' ? w.nilai : '', typeof kh.nilai === 'number' ? kh.nilai : '',
          l.hasil.final, l.hasil.statusAkhir || '-', DB.settings.resultsPublished ? 'diumumkan' : 'internal'];
      });
      var lulus = rows.filter(function (r) { return r[8] === 'LULUS'; }).length;
      return { name: 'hasil-akhir', title: 'Hasil Akhir Rekrutmen', subtitle: 'Peringkat per formasi · passing grade ' + DB.settings.passingGrade,
        cols: [{label:'Rank',width:5},{label:'Pelamar',width:17},{label:'Formasi',width:15},{label:'Unit',width:14},{label:'CBT',width:6},{label:'Wawancara',width:8},{label:'Kesehatan',width:8},{label:'Skor Akhir',width:8},{label:'Status',width:9},{label:'Publikasi',width:8}],
        rows: rows, meta: ['Peserta: ' + rows.length + ' · LULUS: ' + lulus + ' · TIDAK LULUS: ' + (rows.length - lulus), 'Dicetak: ' + DT.witaStamp()] };
    }
  };

  /* ============ HANDLER AKSI ============ */
  UI.onExport = function (menu, fmt) {
    var m = M[menu];
    if (!m || !m.exportOpts) { toast('Menu ekspor tidak dikenal.', 'err'); return; }
    if (typeof canDo === 'function' && !canDo(['superadmin', 'kapdus', 'operator', 'penguji', 'wawancara'])) { toast('Tidak berwenang.', 'err'); return; }
    try {
      var opts = m.exportOpts(fmt);
      var ex = DT.exporters(opts);
      if (!ex[fmt]) { toast('Format tidak didukung.', 'err'); return; }
      if (!opts.rows.length) { toast('Tidak ada baris untuk diekspor (periksa filter).', 'warn'); return; }
      ex[fmt]();
    } catch (e) { toast('Ekspor gagal: ' + String(e && e.message || e), 'err'); }
  };
  UI.onTemplate = function (menu) {
    var cfg = (M[menu] && M[menu].import) ? M[menu].import() : null;
    if (!cfg) { toast('Menu ini tidak memiliki impor CSV (menu monitoring/audit/konfigurasi).', 'warn'); return; }
    var hdr = cfg.cols.map(function (c) { return c.label; });
    var ex = cfg.cols.map(function (c) { return c.example !== undefined ? c.example : ''; });
    var note = cfg.cols.filter(function (c) { return c.note; }).map(function (c) { return c.label + ': ' + c.note; });
    DT.downloadCSV(cfg.fileName, [hdr, ex].concat(note.length ? [['[KETENTUAN]'].concat([])] : [], note.length ? [note] : []));
    toast('Template CSV diunduh — ikuti ketentuan kolom di dalamnya.', 'ok');
  };
  UI.onImport = function (menu) {
    var m = M[menu];
    if (!m || !m.import) { toast('Menu ini tidak memiliki impor CSV.', 'warn'); return; }
    UI.wizard(m.import());
  };
})();
