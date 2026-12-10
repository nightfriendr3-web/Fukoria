FUKORIA WEB BRAIN v1 — PATCH

Isi patch:
- aset/web-brain.js: mesin personalisasi berbasis aturan, terpisah dari AI Assistant.
- halaman/20-quick-onboarding-3-langkah.html: onboarding A–G bertahap dan bercabang, rekomendasi tugas terima/tolak/tambah.
- aset/fukoria.js + halaman/03-active-focus-session-flow-mode.html: Focus Session membaca tugas aktif dari sumber fk_tasks yang sama dengan Dashboard.
- aset/firestore-sync.js: memasukkan profil, analisis, dan pengingat ke migrasi/sinkronisasi Firebase.
- halaman/01-workspace-utama-idle-state.html: pembaruan versi aset.

Instalasi: backup folder proyek terlebih dahulu. Ekstrak ZIP ke folder utama Fukoria Git dengan opsi overwrite. Salin file aset dan halaman yang sama ke Fukoria-Android\www dengan struktur path identik.

Batasan v1: aturan pengingat disimpan per pengguna, tetapi pengiriman notifikasi saat browser/aplikasi tertutup belum dijamin. Itu membutuhkan Web Push + Service Worker + backend pengiriman. Tidak ada notifikasi yang dikirim atau izin yang diminta otomatis oleh patch ini.
