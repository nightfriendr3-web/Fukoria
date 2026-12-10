FUKORIA — PATCH ONBOARDING ONE-BOX (WEB + ANDROID)

Perubahan:
- Tahap aktivitas kini menampilkan satu pertanyaan dalam satu waktu di kotak yang sama.
- Pilihan aktivitas bercabang: Pelajar, Mahasiswa, Pekerja, Freelancer, Wirausaha, pencari kerja, tidak bekerja, dan lainnya.
- Pilihan jawaban memunculkan pertanyaan berikutnya; tombol Kembali mengembalikan pertanyaan sebelumnya.
- Jawaban tetap disimpan ke onboarding draft melalui saveDraft().
- Opsi Lainnya meminta penjelasan sebelum lanjut.
- File Web dan Android disertakan identik.

Pemasangan:
1. Ekstrak seluruh ZIP ke satu folder.
2. Buka PowerShell.
3. Jalankan:
   Set-Location "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git"
   powershell -ExecutionPolicy Bypass -File "<FOLDER_HASIL_EKSTRAK>\INSTALL-FUKORIA-ONEBOX.ps1"
   Ganti <FOLDER_HASIL_EKSTRAK> dengan lokasi folder ZIP diekstrak.
4. Installer membuat backup otomatis dan berhenti jika file Web/Android saat ini berbeda.

Pemeriksaan yang telah dilakukan pembuat patch:
- Node.js `node --check` pada JavaScript inline: LULUS.
- SHA-256 file patch Web dan Android: IDENTIK.

Catatan jujur:
- Belum dilakukan klik UI end-to-end di browser atau perangkat Android.
- Karena itu, installer ini bukan klaim bahwa semua tombol seluruh onboarding sudah lulus uji runtime.
