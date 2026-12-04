# Fukoria — Firebase Cloud Sync + Tigris Soundscape

## Data model

- `users/{uid}`: profil Firebase Auth.
- `users/{uid}/appData/{key}`: preferensi, profil aplikasi, dan status aplikasi.
- `users/{uid}/focusSessions/{sessionId}`: riwayat sesi fokus.
- `users/{uid}/soundscapes/{trackId}`: metadata lagu custom; file audio sebenarnya berada di bucket privat Tigris.

Firebase Authentication tetap menjadi identitas akun. Cloud Firestore menyinkronkan data aplikasi dan metadata lagu. Cloudflare Worker memverifikasi Firebase ID token, mem-proxy transfer file, dan memakai Durable Object SQLite untuk menghitung kuota global. Firebase Storage tidak digunakan.

## Layanan file Soundscape

- Bucket: `fukoria-user-files` (wajib Private).
- Worker: `https://fukoria-storage-api.nightfriendr.workers.dev`.
- Object key: `users/{uid}/soundscape/{uuid}`.
- Maksimum file: 80 MiB.
- Batas per akun tambahan: 4 GiB berdasarkan metadata Firestore.
- Batas global Worker: 4,5 GiB storage, 8.500 Class A, 85.000 Class B per bulan.
- Browser tidak mengakses Tigris langsung. Upload dan streaming download melewati Worker.

## Persiapan

1. Pastikan Firebase Authentication Email/Password aktif dan Firestore `(default)` tersedia.
2. Periksa `aset/firebase-config.js` mengarah ke project `fukoria`.
3. Publikasikan `firestore.rules` setelah meninjau perubahan. Jangan deploy `storage.rules`; Firebase Storage tidak dipakai.
4. Pastikan bucket `fukoria-user-files` tetap Private.
5. Sebelum Worker kuota baru digunakan, periksa apakah bucket kosong. Jika kosong, set Text variable `TIGRIS_BASELINE_BYTES=0`. Jika sudah berisi objek, inventarisasi ukuran total dalam byte dan gunakan angka aktual. **Jangan set 0 bila ada objek.**
6. Di Worker `fukoria-storage-api`, pastikan Secrets `TIGRIS_ACCESS_KEY_ID` dan `TIGRIS_SECRET_ACCESS_KEY` tersedia. Text variables: `TIGRIS_BUCKET`, `TIGRIS_ENDPOINT`, `TIGRIS_REGION`, dan `TIGRIS_BASELINE_BYTES`.
7. Deploy Worker dari folder `worker/` memakai konfigurasi `wrangler.jsonc`. Konfigurasi membuat binding Durable Object `FUKORIA_QUOTA` dan deklarasi Durable Object SQLite melalui `exports`.
8. Periksa `https://fukoria-storage-api.nightfriendr.workers.dev/health`. Nilai `storageConfigured`, `quotaGuardConfigured`, dan `baselineConfigured` harus `true` sebelum uji upload.

CORS bucket Tigris tidak diperlukan pada alur baru karena browser tidak mengakses bucket secara langsung. File `worker/tigris-cors.json` hanya referensi lama.

## Pengujian setelah deployment

1. Login dengan akun Firebase yang emailnya sudah diverifikasi.
2. Ubah durasi fokus/volume; periksa `users/{UID}/appData/`.
3. Selesaikan sesi fokus; periksa `users/{UID}/focusSessions/`.
4. Uji offline: ubah preferensi dan selesaikan sesi, lalu online kembali. Pastikan antrean terkirim satu kali.
5. Upload satu file audio kecil; periksa metadata `users/{UID}/soundscapes/` dan objek di bucket.
6. Login dengan akun sama pada perangkat kedua; pastikan lagu dapat diputar.
7. Uji akun berbeda; data Soundscape tidak boleh terlihat atau diakses lintas UID.
8. Hapus file uji; pastikan metadata dan objek terhapus serta penghitung storage berkurang.

## Batas gratis

Tigris menyediakan 5 GiB Standard storage, 10.000 Class A, dan 100.000 Class B per bulan. Worker berhenti pada ambang yang lebih rendah untuk menyediakan buffer. Cloudflare Durable Objects SQLite tersedia pada Workers Free dengan kuota gratis; tetap gunakan Workers Free. Referensi resmi:

- https://www.tigrisdata.com/pricing/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/durable-objects/platform/limits/

Semua akses objek harus melalui Worker dan bucket harus tetap Private. Penghitung hanya mengetahui objek yang dikelola Worker; jangan mengunggah/menghapus objek secara manual setelah baseline ditetapkan. Jangan upgrade Cloudflare Workers, jangan aktifkan Tigris pay-as-you-go, jangan aktifkan Firebase Blaze, dan jangan menambahkan metode pembayaran.
