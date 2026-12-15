FUKORIA — PAKET PERBAIKAN AUDIT 15 DESEMBER 2026

ISI
- INSTALL-FUKORIA-AUDIT-REPAIR.ps1 : installer PowerShell dengan backup, verifikasi, dan rollback jika tes gagal.
- payload/ : hanya file yang berubah atau file konfigurasi Android yang sebelumnya belum ada.
- LAPORAN-AUDIT-PERBAIKAN.md : temuan, perbaikan, dan batas pengujian.
- SHA256-MANIFEST.csv : checksum setiap file payload.

CARA PAKAI DI WINDOWS
1. Ekstrak ZIP ini ke folder sementara.
2. Tutup Fukoria yang sedang berjalan.
3. Buka PowerShell.
4. Jalankan:
   Set-ExecutionPolicy -Scope Process Bypass
   & "<FOLDER_EKSTRAK>\INSTALL-FUKORIA-AUDIT-REPAIR.ps1"
   Jika folder proyek berbeda, gunakan:
   & "<FOLDER_EKSTRAK>\INSTALL-FUKORIA-AUDIT-REPAIR.ps1" -ProjectRoot "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
5. Pastikan output menampilkan LULUS SHA256 dan pemeriksaan sintaks.

KEAMANAN
- Installer membuat backup seluruh file target sebelum menyalin.
- Jika validasi gagal, file yang telah diganti dipulihkan dari backup dan file baru dibersihkan.
- Installer tidak menjalankan git commit/push, Firebase deploy, Wrangler deploy, atau mengubah secret.
- Firestore Rules hanya disamakan pada folder proyek; belum diterapkan ke Firebase produksi.

Catatan: paket ini tidak menggantikan pengujian runtime pada browser/perangkat Android dan uji akun Firebase/Worker nyata.
