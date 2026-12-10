FUKORIA — PATCH PERBAIKAN ONBOARDING
Tanggal: 10 Desember 2026

ISI PATCH
- Perbaikan pemetaan profil berdasarkan jenis aktivitas.
- Perbaikan pemetaan preferensi fokus dan gaya perencanaan.
- Durasi istirahat rekomendasi sekarang membaca angka dari pilihan seperti "15 menit".
- Penyimpanan profil/tugas/pengaturan memeriksa keberhasilan tulis lokal.
- Draft onboarding dimasukkan ke daftar data yang dipisahkan saat pergantian akun.
- Pertanyaan cabang sekolah, mahasiswa, pekerja, freelancer, wirausaha, dan pencari kerja dilengkapi.
- Validasi usia, semester, tanggal lahir, dan pemilih waktu diperketat.
- Tampilan indikator progres ditampilkan kembali.
- Pemilih waktu mempertahankan daftar 24–00 dan 60–00, tetapi nilai tersimpan dinormalisasi menjadi jam 00–23 dan menit 00–59.
- Halaman 32 menyimpan pilihan waktu produktif dan memetakan tujuan ke kode yang digunakan mesin rekomendasi.
- Pilihan pengingat tidak lagi diklaim aktif: hanya preferensi yang disimpan sampai sistem notifikasi sungguhan tersedia.
- Versi cache aset diperbarui pada halaman yang terkait.
- File Web dan Android yang dipatch disamakan.

CARA MEMASANG
1. Ekstrak seluruh ZIP ini ke satu folder, jangan mengubah struktur folder.
2. Buka PowerShell.
3. Jalankan:
   Set-Location "<folder hasil ekstrak patch>"
   .\PATCH-INSTALLER.ps1
4. Installer membuat backup otomatis di dalam folder proyek sebelum menimpa file.
5. Installer memeriksa hash Web dan Android setelah penyalinan.

TARGET PROYEK installer:
D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git

CATATAN PENTING
- Patch ini hanya mencakup file yang tersedia dalam ZIP audit saat ini.
- Tidak ada Firebase Rules, Worker, commit Git, push, atau deploy yang diubah.
- File firebase-config.js dan sound.js tidak ada dalam ZIP audit, sehingga integrasi lengkapnya belum dapat diuji dari arsip ini.
- Pengingat otomatis belum diimplementasikan; antarmuka sekarang jujur menyebut bahwa yang disimpan baru preferensi.
- Pengujian browser interaktif belum dapat dilakukan di lingkungan audit. Lakukan uji lokal setelah memasang patch.
