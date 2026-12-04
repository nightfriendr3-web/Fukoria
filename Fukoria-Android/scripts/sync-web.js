// Salin versi web terbaru ke folder www/ (jalankan: npm run sync-web -- "C:\jalur\ke\isi-repo-Fukoria")
const fs = require("fs"), path = require("path");
const src = process.argv[2];
if (!src || !fs.existsSync(path.join(src, "halaman"))) { console.error("Beri jalur folder web (yang berisi folder 'halaman'), contoh:\n  npm run sync-web -- ../isi-repo-Fukoria"); process.exit(1); }
const dst = path.join(__dirname, "..", "www"), keepIndex = fs.readFileSync(path.join(dst, "index.html"));
for (const n of ["aset", "halaman"]) { fs.rmSync(path.join(dst, n), { recursive: true, force: true }); fs.cpSync(path.join(src, n), path.join(dst, n), { recursive: true }); }
for (const n of ["manifest.webmanifest", "sw.js"]) fs.copyFileSync(path.join(src, n), path.join(dst, n));
fs.writeFileSync(path.join(dst, "index.html"), keepIndex); // index.html Android = pengalih ke layar login
console.log("www/ diperbarui dari", src, "-> lanjut: npm run android:sync");
