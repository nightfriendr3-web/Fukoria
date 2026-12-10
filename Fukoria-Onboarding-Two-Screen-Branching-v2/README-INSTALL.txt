FUKORIA — ONBOARDING TWO-SCREEN BRANCHING v2

1. Extract this ZIP into:
   D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git

   It will create the folder:
   Fukoria-Onboarding-Two-Screen-Branching-v2

2. Open PowerShell and run:
   $installer = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git\Fukoria-Onboarding-Two-Screen-Branching-v2\INSTALL-ONBOARDING-V2.ps1"
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File $installer

3. The installer creates a timestamped backup, copies the same HTML to Web and Android,
   checks matching SHA256 hashes, and updates the known service-worker cache from v9 to v10.
   It does not commit, push, or deploy anything.

4. Test locally at:
   http://localhost:8001/halaman/20-quick-onboarding-3-langkah.html
   Keep the existing local server window open and press Ctrl+Shift+R.

5. Tautan dua halaman onboarding lama (31 dan 32) di daftar-layar dihilangkan
   agar tidak menjadi alur terpisah. File lamanya tetap disimpan sebagai arsip
   kompatibilitas; alur onboarding baru tidak mengarah ke sana.
