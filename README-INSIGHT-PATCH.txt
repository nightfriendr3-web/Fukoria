FUKORIA — INSIGHT REAL DATA PATCH (WEB + ANDROID)

Tujuan
- Menghapus angka contoh statis dari halaman Insight.
- Menampilkan ringkasan dari timer fokus, check-in energi/kejernihan, dan timer jeda mata 20 detik.
- Menyimpan riwayat insight sebagai fk_history dan fk_wellness melalui FukoriaData/Firestore.
- Menyamakan file terkait pada Web dan Android.

File yang diganti (13 file)
- halaman/01-workspace-utama-idle-state.html
- halaman/02-pre-session-cognitive-check-in.html
- halaman/04-micro-break-overlay-20-20-20.html
- halaman/05-post-session-check-in.html
- halaman/06-insights-dan-burnout-radar.html
- aset/fukoria.js
- aset/firestore-sync.js
- Salinan yang sama di Fukoria-Android/www/

Catatan data
- Waktu fokus adalah waktu yang tercatat oleh timer Fukoria, BUKAN total screen time seluruh perangkat.
- Check-in lama sebelum patch tidak dapat direkonstruksi. Data mulai terkumpul setelah patch dipakai.
- Burnout Radar hanya menampilkan skor setelah ada minimal 3 catatan energi, 2 catatan jeda, dan aktivitas fokus pada minimal 2 hari. Skor adalah indikator kebiasaan, bukan diagnosis medis.
- Latihan mata/jeda dihitung selesai hanya jika timer 20 detik mencapai nol.
- Data Insight baru disimpan di fk_history dan fk_wellness serta dimasukkan ke daftar sinkronisasi Firestore.

Penerapan
1. Cadangkan proyek Fukoria terlebih dahulu.
2. Ekstrak ZIP ke folder utama Fukoria Git dengan mempertahankan struktur folder.
3. Jalankan node --check pada aset/fukoria.js dan aset/firestore-sync.js.
4. Uji lokal: check-in sebelum sesi, jalankan sesi fokus, selesaikan jeda 20 detik, isi check-in setelah sesi, lalu buka Insight.
5. Jangan push sebelum pengujian lokal dan sinkronisasi akun selesai.

Pengujian
- Sintaks JavaScript Web dan Android diperiksa dengan node --check.
- Arsip ZIP diperiksa dengan unzip -t.
- File Web dan Android untuk file yang dipatch harus identik.
- Interaksi runtime di browser dan sinkronisasi Firestore masih perlu diuji di komputer pengguna.
