/* SIREK Service Worker — app shell cache + offline fallback.
   Catatan: aktif saat aplikasi di-hosting via HTTPS (mis. GitHub Pages / Vercel static)
   atau localhost. Pada file:// pendaftaran SW dilewati otomatis oleh index.html. */
'use strict';
/* v1.7.4: cache dinaikkan (v30 → v31). Instalasi SHELL tidak lagi memakai
   cache.addAll(): addAll mengambil aset dengan mode HTTP-cache default, sehingga
   saat /js/* dilayani dengan "max-age=86400, immutable" (header lama), SW BARU
   bisa berisi JS LAMA yang masih segar di HTTP cache peramban — pelamar tetap
   melihat form lama walau SW-nya sudah ter-update. Sekarang setiap aset SHELL
   diambil dengan query ?v=<CACHE> (URL itu tidak pernah ada di HTTP cache) lalu
   disimpan di bawah URL bersih agar cocok dengan request runtime. Fallback
   jaringan pada cache-miss juga memakai query-bust yang sama. */
/* v1.7.6: cache dinaikkan (v31 → v32) — pratinjau dokumen besar + tombol
   "Buka di Tab Baru" (08-boot/03-views-pelamar/01-app-core/styles.css baru). */
/* v1.7.7: cache dinaikkan (v32 → v33) — bank soal pilihan ganda sampai huruf E
   (05-views-penguji form bank + 03-views-pelamar render exam). */
/* v1.7.8: cache dinaikkan (v33 → v34) — Upload CSV massal di Bank Soal
   (05-views-penguji tombol+modal, 08-boot dispatcher). */
/* v1.8.0: cache dinaikkan (v60 → v61) — perbaikan pesan kegagalan login:
   mapping GoTrue "Invalid login credentials" → WRONG_PASS (bukan lagi
   "Email tidak terdaftar."), fallback offline tidak lagi menyembunyikan
   penyebab server, pesan 409 memutus loop daftar-ulang pelamar. */
/* v1.8.2 FIX KRITIS: cache dinaikkan (v61 → v62) — handler fetch LAMA ikut
   mencegat GET lintas-origin (Supabase REST/Auth) dan pada cache-miss
   mengulang permintaan via fetch(url) TANPA header → apikey/Authorization
   hilang → Supabase menjawab 401 {"message":"No API key found in request"}
   → fetchAppUser() gagal → aplikasi sign-out → toast "Email tidak terdaftar."
   padahal kata sandi benar (dan seluruh data pull juga 401). Sekarang
   permintaan lintas-origin TIDAK diproses sama sekali — lewat apa adanya. */
/* v2.0.4: cache dinaikkan (v62 → v63) — pull berpaginasi (PostgREST memotong
   1000 baris/request): data pengguna/lamaran/audit dkk. kini termuat UTUH
   sesuai jumlah di Supabase; daftar Pengguna berpaginasi di sisi tampilan;
   Status Sistem menampilkan server vs salinan lokal. */
/* v2.0.5: cache dinaikkan (v63 → v64) — pesan kegagalan login kini akurat:
   akun terautentikasi tetapi BELUM TAUT dengan data aplikasi (auth_uid kosong,
   kasus akun impor data lama) tidak lagi tampil sebagai "Email tidak
   terdaftar." — sekarang menyebut penyebab & solusi (skrip penautan akun).
   Perbaikan inti ada di sisi database: supabase/13-tautkan-akun-auth.sql. */
/* v2.2.0: cache dinaikkan (v68 → v69) — FITUR MANAJEMEN DATA SUPERADMIN:
   toolkit ekspor XLSX/CSV/PDF + wizard impor CSV massal + dashboard statistik
   pada menu kelolaan Superadmin; ekspor/impor sepenuhnya sisi klien. Patch 16 &
   17 tetap wajib dijalankan di database. */
/* v2.1.2: cache dinaikkan (v67 → v68) — AUDIT STABILISASI: pengajuan lamaran
   menunggu konfirmasi server sebelum dinyatakan berhasil (ketentuan D),
   kegagalan push kini terlihat pengguna (toast sinkronisasi), trigger
   riwayat status server-side (patch 17). Wajib: jalankan patch 16 & 17. */
/* v2.1.1: cache dinaikkan (v66 → v67) — PERBAIKAN LOGIN 403: grant
   users_view/profiles_view dikembalikan (patch 16), penautan mandiri akun
   impor saat login (RPC sirek_tautkan_akun_saya), pesan galat login jujur
   (beda "query ditolak" vs "belum tertaut"). Wajib: jalankan
   supabase/16-perbaikan-login.sql. */
/* v2.1.0: cache dinaikkan (v65 → v66) — RESTRUKTURISASI TOTAL DOKUMEN:
   standar resmi tinggal 5 unggahan wajib (4 PDF maks. 100 KB + pasfoto
   JPG/JPEG/PNG 50–200 KB); validasi ketat browser+server (magic bytes,
   whitelist jenis di trigger files, bucket limit/MIME); alur template
   panitia dihapus; arsip jenis lama read-only. Patch DB wajib: 15-standar-dokumen.sql. */
/* v2.0.6: cache dinaikkan (v64 → v65) — patch integritas 14 Des 2026:
   (1) execDelete users via RPC sirek_admin_delete_user (auth + Storage
       ikut dibersihkan); (2) retry alokasi nomor lamaran pada benturan
       UNIQUE (race dua perangkat); (3) tombol dev "Reset Seluruh Data"
       dihapus; (4) teks validasi sandi 8 karakter diselaraskan.
   PATCH DATABASE WAJIB JALAN DULU: supabase/14-perbaikan-integritas.sql. */
/* v2.4.0: cache dinaikkan (v72 → v73) — rebuild backend dokumen (Google Drive
   via Edge Functions): js/sync.js, js/boot.js, js/app.js, index.html berubah;
   tombol layar penuh + Unduh terbatas pemilik/superadmin pada viewer dokumen. */
var CACHE = 'sirek-v73-drive';
var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './css/dashboard.css',
  './css/responsive.css',
  './js/supabase.js',
  './js/app.js',
  './js/views-public.js',
  './js/views-pelamar.js',
  './js/views-operator.js',
  './js/views-penguji.js',
  './js/views-wawancara-kapdus.js',
  './js/views-superadmin.js',
  './js/announcements.js',
  './js/data-tools.js',
  './js/data-tools-ui.js',
  './js/sync.js',
  './js/utils.js',
  './js/boot.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon.svg'
];

function shellURL(u) { return new URL(u, self.registration.scope).href; }

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return fetch(shellURL(u) + '?v=' + CACHE).then(function (res) {
          if (!res.ok) throw new Error('SHELL ' + u + ' → HTTP ' + res.status);
          return c.put(shellURL(u), res);
        });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* Strategi: navigation → network-first dengan fallback cache & halaman utama offline;
   aset lain → cache-first lalu network. */
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  /* v1.8.2 FIX KRITIS: permintaan LINTAS-ORIGIN (Supabase REST/Auth/Storage
     di *.supabase.co) TIDAK BOLEH disentuh — membawa header apikey /
     Authorization yang wajib utuh. Mencegatnya berarti membuang header itu
     (fetch(url) polos) → 401 "No API key found in request" → login gagal
     dengan pesan keliru "Email tidak terdaftar" dan data tidak terunggah.
     Caching shell hanya untuk aset origin sendiri (GitHub Pages). */
  var __u = new URL(req.url);
  if (__u.origin !== self.location.origin) return;
  /* v1.3.17: GET /api/* (mis. /api/health) SELALU jaringan — tidak pernah
     disajikan dari cache. Data/status dari database pusat harus selalu
     terbaru agar semua perangkat melihat kondisi yang sama. */
  if (__u.pathname.indexOf('/api/') === 0) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(function (res) {
          /* Hanya cache respons 200 — halaman error/502 dari jaringan tidak
             boleh menimpa shell offline di cache. */
          if (res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
          }
          return res;
        })
        .catch(function () {
          return caches.match('./index.html').then(function (r) {
            return r || new Response('<h1 style="font-family:sans-serif;padding:2rem">SIREK — Anda sedang offline. Buka kembali saat terhubung internet.</h1>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
          });
        })
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      /* v1.7.4: cache-miss → ambil dengan query-bust agar salinan lama di HTTP
         cache peramban tidak masuk ke cache SW; disimpan di bawah URL asli
         (tanpa query) supaya request berikutnya cocok. */
      var fresh = req.url + (req.url.indexOf('?') < 0 ? '?v=' + CACHE : '');
      return fetch(fresh).then(function (res) {
        if (res.ok && new URL(req.url).origin === self.location.origin) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        /* v2.2.1 FIX: cache-miss + jaringan gagal (offline / sertifikat / DNS).
           respondWith WAJIB menerima Response — mengembalikan `hit` yang
           undefined melempar "Failed to convert value to 'Response'" di
           console dan request mati net::ERR_FAILED tanpa fallback apa pun. */
        if (hit) return hit;
        return new Response('SIREK — sumber daya tidak dapat dimuat (perangkat sedang offline).', { status: 504, statusText: 'Offline', headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      });
    })
  );
});
