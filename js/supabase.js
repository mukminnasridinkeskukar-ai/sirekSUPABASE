/* ==================================================================
   js/supabase.js — KONFIGURASI & INISIALISASI KLIEN SUPABASE (SIREK v2)
   ------------------------------------------------------------------
   Pengganti lapisan backend Vercel/Neon: seluruh operasi data, autentikasi,
   dan penyimpanan berkas kini berbicara LANGSUNG ke Supabase melalui
   Supabase JavaScript Client (PostgREST + Auth + Storage + RPC).

   Keamanan:
   - Hanya Project URL + Anon/Publishable Key yang berada di frontend.
   - Seluruh keamanan data ditegakkan oleh Row Level Security (RLS)
     dan kebijakan Storage di server Supabase (supabase/03-rls-policies.sql
     & supabase/04-storage.sql).
   - Service Role Key TIDAK PERNAH ditulis di file mana pun di frontend.
   - Konfigurasi dapat diisi lewat window.SIREK_CONFIG di index.html ATAU
     lewat localStorage "sirek_config_v1" (berguna untuk uji CTA cepat).
   ================================================================== */
'use strict';

(function () {
  /* ---------- Baca konfigurasi ---------- */
  function readConfig() {
    var c = (window.SIREK_CONFIG || {});
    try {
      var ls = JSON.parse(localStorage.getItem('sirek_config_v1') || 'null');
      if (ls && ls.supabaseUrl && ls.supabaseAnonKey) {
        if (!c.supabaseUrl || !c.supabaseAnonKey) c = Object.assign({}, c, ls);
      }
    } catch (e) { /* abaikan */ }
    var q = null;
    try { q = new URLSearchParams(location.search); } catch (e) {}
    if (q) {
      var u = q.get('sburl'), k = q.get('sbkey');
      if (u && k) c = { supabaseUrl: u.trim(), supabaseAnonKey: k.trim() };
    }
    return {
      url: String(c.supabaseUrl || '').trim().replace(/\/+$/, ''),
      key: String(c.supabaseAnonKey || '').trim()
    };
  }

  var cfg = readConfig();
  var client = null;
  var clientAnon = null;

  function valid(url, key) {
    return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(url) && key && key.length >= 20;
  }

  if (typeof window.supabase !== 'undefined' && window.supabase.createClient && valid(cfg.url, cfg.key)) {
    try {
      client = window.supabase.createClient(cfg.url, cfg.key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storageKey: 'sirek-supabase-auth-v1'
        },
        global: { headers: { 'X-Client-Info': 'sirek-ghpages/2.0.0' } }
      });
      /* Klien tamu (anon) — dipakai untuk pembacaan publik saat belum login:
         landing page & daftar lowongan publik. Session auth milik klien utama
         tetap terpisah agar tidak saling menimpa. */
      clientAnon = client; /* satu klien cukup: RLS menentukan yang terlihat
                              (tamu anon tanpa sesi = kebijakan publik). */
    } catch (e) {
      client = null;
      if (window.console) console.warn('[SIREK] Klien Supabase gagal dibuat:', e && e.message);
    }
  }

  window.SirekSupabase = {
    client: function () { return client; },
    anon: function () { return clientAnon; },
    configured: function () { return !!client; },
    config: function () { return { url: cfg.url, key: cfg.key }; },
    saveConfig: function (url, key) {
      try { localStorage.setItem('sirek_config_v1', JSON.stringify({ supabaseUrl: url, supabaseAnonKey: key })); } catch (e) {}
    },
    helperText: 'Konfigurasi Supabase belum terisi. Isi window.SIREK_CONFIG pada index.html (Project URL + Anon Key), lalu muat ulang halaman. Panduan: docs/PANDUAN-KONFIGURASI-SUPABASE.md'
  };
})();
