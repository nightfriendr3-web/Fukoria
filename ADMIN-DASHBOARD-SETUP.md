# Fukoria Assistant Cloud Archive & Admin Dashboard

## Arsitektur akses
- Chat milik pengguna berada di `users/{uid}/assistantChats/{chatId}`.
- Pengguna terverifikasi hanya dapat membaca chat miliknya yang `userDeleted == false`.
- Arsip tidak dihapus permanen ketika pengguna mengarsipkan chat.
- Admin Dashboard adalah situs statis Cloudflare Pages terpisah.
- Browser Admin Dashboard hanya mengirim Firebase ID token ke Admin API.
- Admin API memvalidasi token melalui Firebase Identity Toolkit, memeriksa email terverifikasi, lalu mencocokkan UID dengan secret Worker `ADMIN_UIDS`.
- Admin API membaca Firestore memakai Google Service Account yang hanya disimpan sebagai Cloudflare Worker secrets. Service Account tidak pernah dimasukkan ke browser atau repository.
- Firestore rules tetap memblokir akses langsung admin melalui browser kecuali ada custom claim admin yang ditetapkan lewat lingkungan tepercaya. Dashboard yang disediakan memakai Admin API, bukan akses Firestore langsung.

## Persiapan sebelum deploy
1. Checkout branch `feature/assistant-cloud-archive-admin`.
2. Pastikan Node.js/npm dan Wrangler tersedia, lalu login Cloudflare dengan `npx.cmd wrangler login`.
3. Di Google Cloud project `fukoria`, aktifkan Cloud Firestore API.
4. Buat Service Account khusus Admin API dan beri role **Cloud Datastore Viewer**. Unduh JSON key secara lokal. Jangan commit, unggah, atau kirim file key tersebut.
5. Ambil UID akun Firebase administrator. Email akun harus terverifikasi.
6. Tambahkan `fukoria-admin.pages.dev` ke Firebase Authentication > Settings > Authorized domains.
7. Pastikan Cloudflare Workers account menggunakan subdomain `nightfriendr` (sama seperti Worker Fukoria yang telah ada). Jika berbeda, ubah URL API pada `admin-dashboard/admin.js`.

## Deploy
Jalankan dari root repository:

```powershell
Set-Location "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
git switch feature/assistant-cloud-archive-admin
git pull
Set-ExecutionPolicy -Scope Process Bypass
.\admin-api\DEPLOY-ADMIN.ps1
```

Skrip:
- membuat backup lokal file yang disentuh;
- menjalankan `node --check` untuk JavaScript dan Worker ES module;
- membandingkan SHA256 Web/Android untuk assistant.js, assistant.css, assistant-cloud.js;
- memasang secrets Worker dari JSON Service Account dan UID admin;
- deploy Worker `fukoria-admin-api`;
- deploy folder `admin-dashboard` sebagai Pages project `fukoria-admin`.

## Secrets Worker
- `SERVICE_ACCOUNT_EMAIL`
- `SERVICE_ACCOUNT_PRIVATE_KEY`
- `FIREBASE_WEB_API_KEY`
- `ADMIN_UIDS`

`FIREBASE_WEB_API_KEY` adalah web API key publik Firebase yang dipakai untuk memvalidasi Firebase ID token. Tiga secret lain tidak boleh ditaruh di source code.

## URL yang dikonfigurasi
- Dashboard: `https://fukoria-admin.pages.dev`
- API: `https://fukoria-admin-api.nightfriendr.workers.dev`

Alamat tersebut baru aktif setelah deployment sukses dan sesuai subdomain Cloudflare yang digunakan akun.

## Firestore rules
Perubahan `firestore.rules` di branch ini belum diterapkan ke Firebase produksi. Tinjau diff terlebih dahulu. Setelah disetujui, deploy secara terpisah:

```powershell
firebase deploy --only firestore:rules --project fukoria
```

Pastikan Firebase CLI login ke project yang benar. Jangan deploy rules secara otomatis dari skrip ini.

## Status pengujian dan batasan
Skrip memeriksa sintaks dan parity file, tetapi tidak menggantikan pengujian integrasi nyata. Setelah deploy, uji dengan:
- akun pengguna A hanya dapat melihat chat A;
- akun pengguna B tidak dapat membuka chat A;
- chat yang diarsipkan hilang dari daftar pengguna, tetapi masih terlihat oleh admin;
- UID yang tidak ada di `ADMIN_UIDS` mendapat HTTP 403;
- akun belum terverifikasi ditolak;
- Worker gagal tertutup jika secret atau akses Firestore tidak tersedia.

Profil saat ini menyimpan `displayName`; belum ada bukti field nama lengkap terpisah. Dashboard menampilkan `displayName` dan email, bukan mengklaimnya sebagai nama legal.
