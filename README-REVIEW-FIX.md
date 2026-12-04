# Fukoria — hasil perbaikan integrasi Cloud Sync

Paket ini memperbarui kode sumber Web, Android (`www/`), dan Cloudflare Worker. Tidak ada deployment, commit, push, atau perubahan pada akun Firebase/Cloudflare/Tigris yang dilakukan dari sini.

## Perbaikan yang dikerjakan

1. **Auth state dinamis:** Cloud Sync sekarang mendengarkan `onAuthStateChanged`, sehingga sesi tamu yang berubah menjadi akun Firebase dapat memulai sinkronisasi tanpa bergantung pada satu kali boot.
2. **Migrasi tamu lebih aman:** penanda migrasi baru dihapus setelah penulisan Firestore berhasil. File Soundscape tamu diberi identitas sesi tamu, lalu diadopsi hanya oleh akun yang memang mengonversi sesi tersebut.
3. **Isolasi akun lokal:** baris IndexedDB Soundscape diberi `ownerUid`; lagu akun lain tidak ditampilkan saat akun berganti atau mode tamu dibuka.
4. **Antrean offline:** perubahan `appData`, pembaruan profil, dan riwayat fokus disimpan dalam antrean lokal per UID, menggunakan ID sesi stabil untuk mencegah duplikasi saat percobaan ulang. Sesi fokus tamu juga dipindahkan ketika sesi tamu dikonversi ke akun. Antrean dicoba kembali saat online atau halaman mendapat fokus.
5. **Riwayat fokus:** penulisan sesi fokus kini antre saat offline dan tersedia melalui `FukoriaData.listFocusSessions()`.
6. **Profil:** perubahan nama Firebase juga memperbarui dokumen profil Firestore ketika koneksi tersedia; nama Auth tetap menjadi sumber profil dasar.
7. **Upload Soundscape diproksikan:** browser tidak lagi mengunggah langsung ke Tigris. Worker memeriksa ukuran byte aktual dan meneruskan stream ke Tigris. Bucket tetap privat dan CORS bucket tidak diperlukan untuk alur upload/download ini.
8. **Kuota global sisi server:** Durable Object SQLite menghitung penggunaan storage global, reservasi upload, PUT Class A, GET Class B, serta pengurangan storage ketika file dihapus. Batas aman internal: 4,5 GiB storage, 8.500 Class A/bulan, dan 85.000 Class B/bulan.
9. **Download streaming:** audio diproksikan melalui Worker menggunakan URL bertoken singkat yang dibatasi ke UID dan ID file, agar file besar tidak perlu dimuat penuh ke RAM WebView. Permintaan Range diteruskan.
10. **Android diperbarui:** aset dan seluruh halaman Android `www/` disamakan dengan sumber Web; `index.html` Android yang khusus tetap dipertahankan. Cache script dan service worker dinaikkan versinya.

## Pengamanan kuota dan batas gratis

Tigris mempublikasikan allowance bulanan: 5 GiB Standard storage, 10.000 Class A, dan 100.000 Class B. Worker menggunakan ambang lebih rendah untuk menyediakan buffer. Referensi resmi: https://www.tigrisdata.com/pricing/.

Cloudflare Durable Objects SQLite tersedia pada Workers Free dengan batas gratis. Tetap gunakan paket Workers Free; jangan upgrade ke Paid. Referensi resmi: https://developers.cloudflare.com/workers/platform/pricing/ dan https://developers.cloudflare.com/durable-objects/platform/limits/.

**Penting:** pengaman hanya dapat menghitung objek yang diunggah melalui Worker ini. Sebelum Worker diaktifkan, pastikan bucket `fukoria-user-files` kosong. Jika sudah ada objek, inventarisasi ukuran total dan set `TIGRIS_BASELINE_BYTES` dengan jumlah byte aktual sebelum mengaktifkan upload. Jangan menganggap baseline 0 benar bila bucket berisi objek. Jangan membagikan Access Key/Secret.

Batas ini menahan penggunaan aplikasi di bawah allowance Tigris selama semua akses objek hanya melalui Worker dan bucket tetap privat. Ini bukan jaminan terhadap perubahan harga/ketentuan penyedia atau aktivitas manual di luar Worker. Jangan mengaktifkan billing/pay-as-you-go atau menambahkan metode pembayaran.

## Konfigurasi Worker

`worker/wrangler.jsonc` sekarang membuat binding Durable Object `FUKORIA_QUOTA` dan deklarasi Durable Object SQLite melalui `exports`. Variabel yang dibutuhkan:

- Secrets: `TIGRIS_ACCESS_KEY_ID`, `TIGRIS_SECRET_ACCESS_KEY`
- Text: `TIGRIS_BUCKET=fukoria-user-files`, `TIGRIS_ENDPOINT=https://t3.storage.dev`, `TIGRIS_REGION=auto`, `TIGRIS_BASELINE_BYTES=0` (hanya jika bucket memang kosong)

Worker harus dideploy dari folder `worker/` agar Wrangler membaca konfigurasi Durable Object yang benar. Deploy pertama membuat namespace SQLite. Worker menolak upload jika binding kuota tidak tersedia.

File `worker/tigris-cors.json` dipertahankan sebagai referensi lama, tetapi **tidak perlu diterapkan** untuk alur baru karena browser tidak mengakses bucket secara langsung.

## Data dan kompatibilitas

- Firebase Storage tidak digunakan; Firebase Spark tetap menjadi backend Auth/Firestore.
- Pertahankan 13 suara bawaan dan database IndexedDB `fukoria-audio`.
- Jangan menghapus localStorage, IndexedDB, dokumen `users/{uid}`, atau antrean `fk_sync_queue_*` / `fk_focus_queue_*`.
- `firebase.json` tetap hanya menargetkan Firestore. Jangan deploy `storage.rules`.
- Data antrean offline disimpan per UID pada perangkat yang membuatnya. Perangkat harus online kembali agar antrean terkirim.

## Validasi yang dijalankan pada paket ini

- Pemeriksaan sintaks JavaScript seluruh file Web, Android `www`, dan Worker.
- Pemeriksaan referensi script lokal HTML.
- Pemeriksaan kesamaan `aset/` dan `halaman/` Web vs Android `www/`.
- Pemeriksaan kesamaan `firestore-sync.js`, `auth.js`, dan `sound.js` pada kedua platform.
- Pemeriksaan struktur JSON konfigurasi Wrangler, package Android, Firestore rules, serta arsip ZIP.

Pemeriksaan sintaks dan statis tidak menggantikan pengujian nyata dengan Firebase, Cloudflare, dan bucket Tigris. Belum ada upload/download lintas perangkat yang dapat diklaim berhasil sebelum Worker baru dideploy dan dites.
