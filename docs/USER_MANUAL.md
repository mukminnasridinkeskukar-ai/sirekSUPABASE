# SIREK v2 — Manual Pengguna

## A. PELAMAR

### A.1 Registrasi & masuk
1. Buka halaman SIREK → **Daftar**. Isi nama lengkap, email aktif, kata sandi (≥8 karakter).
2. Verifikasi email bila diminta, lalu **Masuk**.
3. Lupa kata sandi: halaman Masuk → isi email → **Lupa kata sandi?** → ikuti tautan di email.

### A.2 Melengkapi profil (wajib sebelum mendaftar)
Menu **Profil & Identitas**:
- **Identitas**: NIK (16 digit, sesuai KTP), nama, tempat/tanggal lahir, jenis kelamin, telepon, alamat.
- **Riwayat Pendidikan**: tambahkan jenjang, institusi, jurusan, tahun, IPK.
- **Pengalaman Kerja**: instansi, posisi, periode.
- **STR & Sertifikasi**: STR/sertifikat kompetensi/pelatihan beserta masa berlaku.

### A.3 Mendaftar lowongan
1. Menu **Lowongan & Daftar** → pilih formasi yang terbuka → **Daftar**.
   Sistem membuat lamaran berstatus *draft* (bisa lebih dari satu formasi, tidak boleh formasi sama dua kali).
2. Di halaman kelola lamaran, unggah seluruh dokumen wajib sesuai jenisnya
   (PDF/JPG/PNG, ukuran sesuai ketentuan per jenis dokumen). Pratinjau tersedia.
3. Periksa kembali → tulis catatan (opsional) → **Kirim Lamaran** sebelum periode ditutup.
4. Setelah dikirim, dokumen terkunci. Bila verifikator menandai *Perlu Perbaikan*,
   unggah ulang dokumen yang diminta dan kirim ulang.

### A.4 Memantau progres
- **Dashboard**: kartu status, progres tahapan (timeline), notifikasi terbaru.
- **Notifikasi**: pemberitahuan verifikasi, jadwal, hasil.
- **Hasil Seleksi**: skor CBT (setelah diumumkan), status tes kesehatan, hasil akhir.
- **Sanggahan**: jika merasa ada kesalahan, kirim sanggahan per tahap — panitia menjawab resmi.

### A.5 Mengikuti CBT
1. Setelah MS administrasi dan sesi CBT diterbitkan, buka **CBT** dari dashboard.
2. Masukkan **token ujian** dari panitia → **Mulai Ujian**.
3. Jawab soal — setiap jawaban **tersimpan otomatis** di server. Gunakan penanda (flag)
   untuk soal yang ingin ditinjau; navigasi via kisi nomor soal.
4. **Selesai Ujian** → konfirmasi → skor tampil (bila hasil diterbitkan).
   Bila waktu habis, ujian diakhiri otomatis dan jawaban yang tersimpan dinilai.
5. Browser tertutup di tengah ujian? Masuk kembali dengan token yang sama —
   sesi dan jawaban dipulihkan sampai waktu habis.

### A.6 Hal yang dilarang
- Berbagi akun/menggunakan NIK orang lain (semua tindakan terekam audit).
- Mengunggah dokumen yang bukan milik sendiri atau telah diedit menyesatkan.
- Mencoba mengakses sesi/kunci ujian (terdeteksi dan dinyatakan TMS bila terbukti).

## B. TIM REKRUTMEN

> Akses Anda ditentukan **penugasan** dari superadmin: unit kerja, periode, dan tahap.
> Di luar penugasan, data tidak dapat dilihat (RLS).

### B.1 Verifikasi administrasi
1. **Verifikasi Berkas** → daftar lamaran sesuai penugasan (filter periode/unit/status/pencarian).
2. **Periksa** → telaah identitas, pendidikan, STR, dan dokumen (pratinjau per dokumen).
3. Tandai tiap dokumen **Valid** / **Perlu Perbaikan** (dengan catatan).
4. **Penetapan Hasil**: Sedang Diverifikasi → MS / TMS / Perlu Perbaikan + catatan → Simpan.
   Peserta otomatis dinotifikasi; MS melanjutkan ke CBT, TMS terkunci dari tahap berikutnya
   kecuali ada pembukaan kembali resmi (oleh superadmin, terekam audit).
5. Riwayat verifikasi tampil di bagian bawah halaman.

### B.2 Jadwal & undangan
- **Jadwal Seleksi** → buat jadwal per tahap (draft) → **Terbitkan** (peserta terundang dinotifikasi)
  → **Undang Peserta** dengan memasukkan lamaran terkait.

### B.3 Penilaian tes skill
1. **Tes Skill** → buat sesi + pilih instrumen (indikator & skor maksimal ditetapkan admin).
2. **Nilai Peserta** → input skor per peserta → **Simpan** (draft) → **Finalisasi**
   (terkunci; perubahan hanya oleh superadmin).

### B.4 Penilaian wawancara
Sama dengan tes skill, ditambah **rekomendasi** (sangat rekomendasi … tidak rekomendasi).
Catatan internal hanya terlihat panel & admin — tidak pernah ditampilkan ke peserta.
Nilai tiap pewawancara disimpan terpisah; rekap = rata-rata nilai final.

### B.5 Tes kesehatan
- **Tes Kesehatan** → buat sesi (fasilitas, petugas, waktu) → **Input Hasil** per peserta:
  Belum Diperiksa / Menunggu Hasil / MS / TMS / Perlu Pemeriksaan Lanjutan.
- Detail klinis hanya dapat dibaca pemeriksa, peserta bersangkutan, dan superadmin.

### B.6 Rekap & laporan unit
- **Rekap Hasil Unit** → tabel seluruh lamaran unit Anda → ekspor CSV/Excel/PDF.

## C. SUPERADMIN

### C.1 Setup master
1. **Unit Kerja** & **Profesi** → tambahkan/aktifkan-nonaktifkan.
2. **Periode Rekrutmen** → buat periode (draft) → set jadwal → ubah status:
   Draft → Segera Dibuka → Dibuka → Ditutup → Dalam Seleksi → Selesai → Diarsipkan.
3. **Lowongan & Formasi** → buat lowongan per unit/profesi/formasi (kuota + cadangan) →
   status **aktif** saat pendaftaran dibuka → **Persyaratan** per lowongan.
4. **Persyaratan & Dokumen** → kelola jenis dokumen (batas ukuran, wajib default).

### C.2 Pengguna & penugasan
- **Pengguna & Peran**: aktif/nonaktifkan akun; tambah/hapus peran.
- **Penugasan Rekrutmen**: tetapkan verifikator → periode + unit + tahap
  (kosong = "semua"). Tanpa penugasan, rekrutmen tidak melihat apa pun.

### C.3 CBT
1. **Bank Soal CBT** → kelompokkan per kategori/profesi → kelola soal (input manual atau
   **Import CSV**: kolom `text,a,b,c,d,e,correct,difficulty,topic,weight`) → nonaktifkan soal.
2. **Sesi Ujian CBT** → jadwal, durasi, jumlah soal, bank soal, token, passing grade,
   pengacakan soal/jawaban → terbitkan.
3. **Hasil & Terbitkan Nilai** → pantau hasil per sesi → terbitkan ke peserta.

### C.4 Rekapitulasi & hasil akhir
1. **Rekap & Pemeringkatan** → tetapkan bobot (total wajib 100%), passing grade, gate wajib,
   aturan tie-break → **Hitung Ulang Rekapitulasi** → periksa ranking per formasi dan
   peserta `belum_dinilai` (gate gagal: administrasi/kesehatan).
2. **Kunci (Finalisasi)** → ranking terkunci.
3. **Penetapan & Pengumuman** → **Tetapkan Sesuai Rekomendasi Sistem** (keputusan resmi
   dengan alasan; peserta yang gagal gate tidak pernah diusulkan lulus) →
   **Terbitkan Pengumuman Hasil** (peserta dinotifikasi, hasil terbaca di dashboardnya).
4. Koreksi resmi setelah penetapan: hanya superadmin, dengan alasan — seluruhnya terekam audit.

### C.5 Administrasi & pengawasan
- **Sanggahan**: tinjau, setujui/tolak dengan respons resmi.
- **Berita Acara**: daftarkan nomor/judul per tahap; cetak template BA (simpan sebagai PDF);
  berkas BA hasil scan dapat direferensikan (disimpan di R2).
- **Kelola Pengumuman**: draft → terbitkan (tampil di halaman publik bila ditandai publik).
- **Monitoring Dokumen**: statistik objek/ukuran, status validasi.
- **Audit Log**: seluruh perubahan data (nilai lama/baru) dan log aktivitas — filter entitas.
- **Pengaturan Sistem**: identitas platform, ekspor JSON backup inti.
- **Laporan & Ekspor**: 12 jenis laporan dengan filter periode/unit, ekspor CSV/Excel.

## D. Pertanyaan umum

**Jawaban CBT hilang saat internet putus?** Tidak — setiap jawaban tersimpan di server saat dipilih;
saat sambungan pulih, buka kembali ujian dengan token yang sama.

**Kenapa saya TMS administrasi?** Buka dashboard → detail lamaran: catatan verifikator dan status
per dokumen ditampilkan. Jika berkeberatan, gunakan menu Sanggahan di Hasil Seleksi.

**Bisa daftar dua formasi?** Boleh, selama formasi berbeda. Batal yang tidak diteruskan agar data tetap rapi.

**Kata sandi lupa?** Halaman Masuk → Lupa kata sandi (email reset dikirim otomatis).
