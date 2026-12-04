# Fukoria Soundscape — Tigris + Cloudflare Worker

## Arsitektur baru

Browser Web dan Android hanya berkomunikasi dengan Cloudflare Worker. Worker memverifikasi Firebase ID token, meneruskan upload/download ke bucket Tigris privat, dan memakai Durable Object SQLite sebagai penghitung kuota global.

- Bucket: `fukoria-user-files` (Private)
- Worker: `https://fukoria-storage-api.nightfriendr.workers.dev`
- Object key: `users/{firebaseUid}/soundscape/{uuid}`
- Maksimum file: 80 MiB
- Batas global internal: 4,5 GiB storage, 8.500 PUT Class A/bulan, 85.000 GET Class B/bulan
- Batas tambahan: maksimum 4 GiB metadata lagu per akun

## Konfigurasi Worker

Di folder `worker/`, jalankan deploy menggunakan Wrangler setelah memastikan akun tetap di Workers Free. Konfigurasi `wrangler.jsonc` sudah menambahkan binding `FUKORIA_QUOTA` dan deklarasi Durable Object SQLite melalui `exports`.

Environment:
- Secret `TIGRIS_ACCESS_KEY_ID`
- Secret `TIGRIS_SECRET_ACCESS_KEY`
- Text `TIGRIS_BUCKET=fukoria-user-files`
- Text `TIGRIS_ENDPOINT=https://t3.storage.dev`
- Text `TIGRIS_REGION=auto`
- Text `TIGRIS_BASELINE_BYTES=0` hanya jika bucket kosong

Jangan menaruh credential di source code. Jangan mengaktifkan Workers Paid atau Tigris pay-as-you-go.

## Kuota

Tigris memberi 5 GiB Standard, 10.000 Class A, dan 100.000 Class B per bulan. Ambang Worker sengaja lebih rendah untuk buffer. Cloudflare DO SQLite tersedia di Workers Free; jangan upgrade. Lihat:
- https://www.tigrisdata.com/pricing/
- https://developers.cloudflare.com/workers/platform/pricing/

Pastikan bucket kosong sebelum penggunaan pertama. Jika ada objek lama, hitung total byte dan set `TIGRIS_BASELINE_BYTES` ke angka aktual sebelum deploy. Penghitung hanya mengetahui objek yang dikelola Worker. Bucket wajib tetap privat.

## CORS

CORS bucket Tigris tidak diperlukan pada alur baru. Browser tidak lagi mengakses bucket secara langsung; seluruh transfer melewati Worker.
