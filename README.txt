FUKORIA SETTINGS FIX — WEB + ANDROID

Tujuan:
- Mengaktifkan penyimpanan/pemulihan kontrol Settings (08).
- Menyimpan object fk_settings melalui FukoriaData sehingga ikut sinkron ke Firestore saat login.
- Memigrasikan fk_settings dari perangkat guest ketika login, melalui LOCAL_KEYS.
- Mengaktifkan fungsi tombol modal, ekspor/impor JSON, tema dasar, aksesibilitas, izin kamera, kalibrasi awal, ringkasan PNG, dan preset Soundscape.
- Menjaga file fukoria.js/auth.js/firebase-config.js tidak disentuh.

CARA PASANG:
1. Ekstrak ZIP ini langsung ke root repository Fukoria (folder yang berisi aset, halaman, dan Fukoria-Android).
2. Buka PowerShell pada root repository.
3. Jalankan:
   powershell -ExecutionPolicy Bypass -File .\install-settings-fix.ps1
4. Baca hasil verifikasi. Script membuat backup file HTML dan firestore-sync.js sebelum mengubahnya.
5. Jalankan server lokal dan buka halaman Settings dengan hard refresh (Ctrl+F5).

CATATAN JUJUR:
- Pengaturan tersimpan lokal dan disinkronkan ke Firestore untuk akun yang sudah terhubung melalui FukoriaData.
- Notifikasi permission meminta izin browser; penjadwalan notifikasi ketika browser tertutup memerlukan service worker/background scheduling tambahan.
- Posture Check saat ini meminta izin kamera dan menyimpan waktu kalibrasi; deteksi pose otomatis belum diaktifkan oleh patch ini.
- Tombol Mode Demo hanya menandai mode demo aktif/nonaktif. Ia tidak membuat data statistik palsu, agar data asli tidak tercampur.
- Penghapusan cloud menghapus dokumen appData dan focusSessions pada akun aktif; akun Firebase tetap ada.
- Tidak ada commit atau push GitHub otomatis.
