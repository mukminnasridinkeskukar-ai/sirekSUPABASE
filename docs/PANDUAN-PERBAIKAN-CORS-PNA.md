# PANDUAN PERBAIKAN — Error CORS "more-private address space `local`" di SIREK

Tanggal pemeriksaan: 14 Desember 2026
Objek: paket SIREK v2.0 (GitHub Pages + Supabase) pada `http://sirekv1.sdmkdinkeskukar.org`

---

## 1. Gejala

Saat membuka SIREK di browser Chrome/Edge, di Console (DevTools) muncul:

```
Access to CSS stylesheet at 'http://sirekv1.sdmkdinkeskukar.org/css/responsive.css'
from origin 'http://sirekv1.sdmkdinkeskukar.org' has been blocked by CORS policy:
The request client is not a secure context and the resource is in more-private
address space `local`.

Access to internal resource at 'http://sirekv1.sdmkdinkeskukar.org/manifest.webmanifest'
from origin 'http://sirekv1.sdmkdinkeskukar.org' has been blocked by CORS policy:
The request client is not a secure context and the resource is in more-private
address space `local`.
```

Akibatnya halaman tampil tanpa gaya (CSS diblokir) dan manifest PWA tidak terbaca.

---

## 2. Hasil Diagnosis: BUKAN Bug pada Kode SIREK

Kode SIREK telah diperiksa menyeluruh dan **dinyatakan tidak bermasalah**:

| Pemeriksaan | Hasil |
|---|---|
| Referensi `css/responsive.css` di `index.html` | Path **relatif** (`css/responsive.css`) — benar |
| Referensi `manifest.webmanifest` | Path **relatif** — benar, file ada di root |
| URL absolut hardcoded ke domain | Tidak ada (yang ada hanya namespace XML standar dan basis parsing `http://sirek.local` yang tidak pernah diakses) |
| Registrasi Service Worker (`js/boot.js`) | Sudah dibatasi otomatis ke `https:` / `localhost` — benar |
| Isi zip vs situs yang live di GitHub Pages | **Identik** (index.html 3710 bytes sama persis) |
| Respons `https://sirekv1.sdmkdinkeskukar.org` dari jaringan publik | **200 OK, sertifikat valid** (GitHub Pages) |

### 2.1 Penyebab Sebenarnya: Fitur keamanan Chrome "Private Network Access (PNA)"

Error tersebut berasal dari perlindungan **Private Network Access** Chrome, yang muncul ketika **dua syarat terpenuhi sekaligus**:

1. **Halaman dibuka lewat `http://`** (bukan `https://`) → Chrome menyebutnya *not a secure context*.
2. **Dari komputer pengguna, host `sirekv1.sdmkdinkeskukar.org` terdeteksi berada di ruang alamat `local`** — artinya Chrome menyelesaikan (resolve) nama domain tersebut ke **IP privat/LAN** (mis. `192.168.x.x`, `10.x.x.x`, `172.16–31.x.x`, atau `127.0.0.1`).

Kombinasi "klien tidak aman (HTTP) + target berada di jaringan lokal" membuat Chrome memblokir permintaan CSS/manifest — walau keduanya berasal dari **origin yang sama**.

### 2.2 Bukti Pendukung dari Sisi Jaringan Publik

- DNS publik: `sirekv1.sdmkdinkeskukar.org` adalah **CNAME ke `mukminnasridinkeskukar-ai.github.io`** (GitHub Pages, IP publik `185.199.108–111.153` / `2606:50c0::`).
- Dari internet publik, situs **sudah berfungsi penuh via HTTPS** dengan sertifikat valid.
- GitHub Pages saat ini masih menyajikan versi HTTP **tanpa mengalihkan otomatis ke HTTPS** (*Enforce HTTPS* belum diaktifkan).

Karena dari luar semuanya normal, maka error `local` hampir pasti berasal dari lingkungan di jaringan/komputer pengguna, yaitu salah satu dari:

- **DNS internal kantor** yang meng-override domain `sirekv1` menuju server LAN internal;
- **File hosts** di komputer klien yang memetakan domain ke IP privat;
- **Proxy/VPN/aplikasi pemfilter** di PC klien (mis. AdGuard, NekoBox, Psiphon, proxy transparan kantor) sehingga Chrome menganggap sumber daya berada di jaringan privat.

---

## 3. SOLUSI 1 — Utama dan Paling Disarankan: Gunakan HTTPS penuh

HTTPS membuat halaman menjadi *secure context*, sehingga kondisi "not a secure context" hilang dan blokir PNA tidak pernah terjadi. **Bonusnya: fitur offline (Service Worker/PWA) SIREK baru aktif pada HTTPS/localhost** — jadi dengan HTTP pun saat ini fitur offline tidak berjalan.

### Langkah (GitHub Pages — sesuai infrastruktur saat ini)

1. Buka repository GitHub SIREK → **Settings** → **Pages**.
2. Pada bagian **HTTPS certificate**, pastikan statusnya *certificate is ready* (DNS A/CNAME sudah benar, sertifikat sudah terbit — telah diverifikasi valid).
3. Centang / aktifkan **Enforce HTTPS**.
4. Sejak saat itu, setiap akses `http://sirekv1.sdmkdinkeskukar.org` otomatis dialihkan (301) ke `https://sirekv1.sdmkdinkeskukar.org`.
5. **Beritahu seluruh pengguna** agar memakai alamat `https://` (bookmark bar yang baru).

### Verifikasi di komputer pengguna

1. Tutup semua tab SIREK, lalu bersihkan cache DNS:
   - Windows: buka CMD → `ipconfig /flushdns`
   - Chrome: buka `chrome://net-internals/#dns` → tombol **Clear host cache**
2. Buka kembali `https://sirekv1.sdmkdinkeskukar.org`.
3. Buka DevTools (F12) → tab Console → tidak ada lagi pesan blokir; CSS tampil normal.

> Catatan: jika setelah beralih ke HTTPS masih ada kegagalan, berarti ada DNS internal kantor yang mengarahkan domain ini ke server LAN berbeda — lanjutkan ke Solusi 2/3 dan pastikan sertifikat di server internal tersebut juga dipasang.

---

## 4. SOLUSI 2 — Jika SIREK Sengaja Di-hosting di Server Internal (LAN)

Jika memang ada kebijakan bahwa kantor mengakses SIREK dari server lokal (DNS internal mengarahkan `sirekv1` ke server LAN), pilih salah satu:

### Opsi A — Pasang HTTPS di server internal (solusi tuntas)

- Gunakan sertifikat internal (self-signed / mkcert yang di-trust di PC klien) atau Let's Encrypt metode **DNS-01** (tidak butuh port 80 publik).
- Contoh konfigurasi tersedia di folder `deploy/`:
  - `deploy/htaccess-internal-server.example` (Apache)
  - `deploy/nginx-internal-server.conf.example` (Nginx)

### Opsi B — Kebijakan Chrome/Edge untuk organisasi (cocok untuk PC kantor yang dikelola)

Jalankan di CMD sebagai **Administrator** pada PC klien (atau deploy lewat GPO):

```bat
:: Google Chrome — izinkan khusus untuk SIREK
reg add "HKLM\SOFTWARE\Policies\Google\Chrome\InsecurePrivateNetworkRequestsAllowedForUrls" /v 1 /t REG_SZ /d "http://sirekv1.sdmkdinkeskukar.org" /f

:: Microsoft Edge — izinkan khusus untuk SIREK
reg add "HKLM\SOFTWARE\Policies\Microsoft\Edge\InsecurePrivateNetworkRequestsAllowedForUrls" /v 1 /t REG_SZ /d "http://sirekv1.sdmkdinkeskukar.org" /f
```

Lalu tutup dan buka ulang browser. (Alternatif global, kurang disarankan karena melonggarkan proteksi untuk semua situs: `reg add "HKLM\SOFTWARE\Policies\Google\Chrome" /v InsecurePrivateNetworkRequestsAllowed /t REG_DWORD /d 1 /f`.)

### Opsi C — Pengaturan per pengguna (uji cepat)

Buka `chrome://flags/#block-insecure-private-network-requests` → ubah ke **Disabled** → Relaunch.
(Flag ini dapat hilang di versi Chrome terbaru; jika tidak ada, gunakan Opsi B.)

### Opsi D — Akses langsung tanpa nama domain

Buka lewat IP privat server langsung, mis. `http://192.168.1.10/` (dokumen dianggap berada di ruang alamat yang sama, tidak terjadi penurunan privasi), atau `localhost` bila dilihat dari server itu sendiri.

---

## 5. SOLUSI 3 — Rapikan DNS / Proxy di Jaringan Kantor

1. Di PC klien, jalankan: `nslookup sirekv1.sdmkdinkeskukar.org`
   - Jika jawabannya **IP publik GitHub Pages** (`185.199.108–111.153`) → aman; langsung pakai Solusi 1.
   - Jika jawabannya **IP privat** → ada override DNS internal (disengaja atau tidak). Pastikan server yang dituju memang server SIREK yang benar dan terpasang HTTPS (Opsi A), atau hapus override agar domain mengikuti DNS publik.
2. Jika PC memakai **proxy/VPN/aplikasi pemfilter** (AdGuard, NekoBox, dsb.), masukkan `sirekv1.sdmkdinkeskukar.org` ke daftar **bypass**.
3. Pastikan **semua pengguna** memakai satu alamat yang konsisten (disarankan `https://sirekv1.sdmkdinkeskukar.org`).

---

## 6. Header Server Pendukung (Untuk Server Internal Apache/Nginx)

File contoh disertakan di folder `deploy/`:

- `deploy/htaccess-internal-server.example` — menyeting header CORS + **`Access-Control-Allow-Private-Network: true`** + tipe MIME yang benar untuk `manifest.webmanifest` pada Apache.
- `deploy/nginx-internal-server.conf.example` — padanan untuk Nginx.

> Header ini membantu pada skenario preflight PNA dan mengoreksi MIME manifest, namun **tidak menggantikan** solusi utama: halaman HTTP dari jaringan privat tetap bisa diblokir keras oleh Chrome. Solusi tuntas tetap HTTPS (Solusi 1/Opsi A) atau kebijakan peramban (Opsi B/C).

---

## 7. Temuan Tambahan Saat Pemeriksaan

1. **`window.SIREK_CONFIG` masih kosong** di `index.html` (baik di zip maupun di situs yang live). Akibatnya aplikasi menampilkan kartu *"Sistem belum terhubung"*. Sebelum go-live, isi:
   ```js
   window.SIREK_CONFIG = {
     supabaseUrl: 'https://xxxxxxxxxxxx.supabase.co',
     supabaseAnonKey: '<Anon / Publishable Key>'
   };
   ```
2. Versi yang live di GitHub Pages sudah sinkron dengan isi zip (tidak perlu deploy ulang hanya karena isu ini).
3. Saat masih HTTP, ikon *install* PWA dan mode offline tidak akan aktif — alasan tambahan untuk wajib HTTPS.

---

## 8. Ringkasan Tindakan (Checklist)

- [ ] Aktifkan **Enforce HTTPS** di GitHub Pages → akses wajib `https://sirekv1.sdmkdinkeskukar.org`
- [ ] Beritahu seluruh pengguna memakai alamat `https://`
- [ ] Flush DNS klien (`ipconfig /flushdns` + *Clear host cache* Chrome) saat uji
- [ ] (Opsional, server internal) Terapkan HTTPS internal atau kebijakan Chrome/Edge (registry)
- [ ] (Opsional, server internal) Terapkan contoh konfigurasi di `deploy/`
- [ ] Cek `nslookup` di klien untuk memastikan tidak ada override DNS yang tidak disengaja
- [ ] Isi `window.SIREK_CONFIG` di `index.html` sebelum go-live
