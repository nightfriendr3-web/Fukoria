# Fukoria Assistant Cloud Archive & Admin Dashboard

## Yang tersedia di branch ini
- Riwayat chat Assistant disimpan pada `users/{uid}/assistantChats/{chatId}`.
- Daftar pengguna hanya memuat chat dengan `userDeleted == false`; arsip pengguna tetap ada di Firestore.
- Admin API terpisah dari JavaScript publik. API memvalidasi Firebase ID token, email terverifikasi, lalu mencocokkan UID dengan secret `ADMIN_UIDS`.
- Kredensial Service Account hanya dibaca dari Worker secrets, tidak disertakan di dashboard.
- Admin Dashboard statis terpisah pada proyek Pages `fukoria-admin`.
- Android mendapat salinan `assistant-cloud.js`; assistant.js/css sudah identik antara Web dan Android.

## Prasyarat deployment
1. Checkout branch `feature/assistant-cloud-archive-admin` dan pull perubahan terbaru.
2. Node.js/npm, Git, Wrangler, dan login Cloudflare:
   `npx.cmd wrangler login`.
3. Buat Google Cloud Service Account untuk project Firebase `fukoria`, aktifkan Firestore API, dan beri role **Cloud Datastore Viewer**. Unduh JSON key secara lokal; jangan commit atau kirim file itu ke chat.
4. Ambil UID Firebase akun admin dari Firebase Authentication. Akun harus memakai Email/Password dan email sudah terverifikasi.
5. Firebase Authentication > Settings > Authorized domains: tambahkan `fukoria-admin.pages.dev`.

## Deploy dengan satu skrip PowerShell
Jalankan dari root repository setelah checkout branch:

```powershell
Set-Location "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
git switch feature/assistant-cloud-archive-admin
git pull
Set-ExecutionPolicy -Scope Process Bypass
.\admin-api\DEPLOY-ADMIN.ps1
```

Skrip membuat backup lokal, memeriksa sintaks JavaScript, memeriksa SHA256 Web/Android, memasang secrets ke Worker, lalu deploy Worker dan Pages. Ia meminta path JSON Service Account dan UID admin. File rahasia sementara dihapus setelah dipakai.

## Secret Worker
Skrip memasang:
- `SERVICE_ACCOUNT_EMAIL`
- `SERVICE_ACCOUNT_PRIVATE_KEY`
- `FIREBASE_WEB_API_KEY`
- `ADMIN_UIDS`

Tidak ada private key/service account di folder dashboard atau kode browser.

## URL setelah deployment
- Dashboard: `https://fukoria-admin.pages.dev`
- API: `https://fukoria-admin-api.nightfriendr.workers.dev`

URL di atas mengikuti nama proyek dan subdomain workers.dev yang dipakai Worker Fukoria yang sudah ada. Jika subdomain akun Cloudflare berbeda, sesuaikan `admin-dashboard/admin.js` dan `ADMIN_ORIGIN` pada `admin-api/wrangler.toml` sebelum deploy.

## Firestore rules
Perubahan `firestore.rules` pada branch ini belum diterapkan ke Firebase produksi. Tinjau terlebih dahulu; setelah disetujui, jalankan:
```powershell
firebase deploy --only firestore:rules --project fukoria
```
Jangan deploy rules tanpa memastikan project Firebase aktif benar.

## Batas verifikasi
Skrip melakukan pemeriksaan sintaks dan parity file, bukan uji browser, uji Firestore Emulator, atau uji kredensial Cloudflare/Google. Setelah deployment, lakukan pengujian dengan akun pengguna biasa dan akun admin: pengguna hanya melihat chat miliknya; chat yang diarsipkan hilang dari daftar pengguna; admin dapat membacanya; UID non-admin mendapat HTTP 403.
