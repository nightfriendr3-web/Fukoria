PATCH FITUR TUGAS HARI INI — FUKORIA
====================================

Isi patch:
- halaman/01-workspace-utama-idle-state.html
- aset/fukoria.js
- aset/firestore-sync.js
- Fukoria-Android/www/halaman/01-workspace-utama-idle-state.html
- Fukoria-Android/www/aset/fukoria.js
- Fukoria-Android/www/aset/firestore-sync.js

Cara menerapkan:
1. Buat salinan/cadangan folder proyek Fukoria terlebih dahulu.
2. Ekstrak ZIP ini ke folder utama repository Fukoria.
3. Izinkan Windows mengganti keenam file dengan file dari patch.
4. Pastikan folder `halaman`, `aset`, dan `Fukoria-Android` berada di lokasi yang sama seperti di repository.
5. Uji halaman Workspace versi Web dan Android.

Perubahan:
- Tombol (+) menambahkan tugas.
- Tombol Enter pada kolom input menambahkan tugas.
- Checkbox menandai tugas selesai/belum selesai.
- Ikon tempat sampah menghapus tugas.
- Tugas tersimpan di cache lokal dan masuk ke sinkronisasi Firestore melalui key fk_tasks.
- Daftar tugas Web dan Android dibuat identik.
- Tiga tugas contoh hardcoded dihapus.

Catatan:
Patch ini hanya mengganti enam file di atas. File lain, termasuk konfigurasi Firebase,
Worker Cloudflare/Tigris, dan halaman lain tidak disentuh.
