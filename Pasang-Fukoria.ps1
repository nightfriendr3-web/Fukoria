<#
 Fukoria - Installer perbaikan auth/onboarding (diperiksa)
 JALANKAN SEBAGAI FILE:
   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
   & "$env:USERPROFILE\Downloads\Pasang-Fukoria.ps1"               # perbaikan inti (wajib)
   & "...\Pasang-Fukoria.ps1" -Guest                               # + ikon akun tamu (hanya halaman beravatar)
   & "...\Pasang-Fukoria.ps1" -Rules                               # + aturan assistantChats di firestore.rules LOKAL (hanya jika path terbukti dari assistant-cloud.js)
   & "...\Pasang-Fukoria.ps1" -StartServer                         # jalankan server lokal tanpa cache di port 8001 bila port bebas
 Perbaikan inti: (1) sw.js selalu revalidasi, (2) semua HTML memuat auth.js?v=7 (URL baru, tidak mungkin ada di cache),
 (3) pemulihan onboarding dari profil final valid disisipkan di AWAL auth.js (jalan sebelum penjaga halaman membaca flag),
 (4) serve-nocache.py (server lokal dengan Cache-Control: no-store). Tidak menyentuh assistant.js / assistant-cloud.js.
 Tidak ada deploy, tidak ada push. Jika langkah mana pun gagal, semua file dikembalikan otomatis.
#>
[CmdletBinding()]
param(
  [string]$Repo = "D:\File Document Zen\File Zen\File Lomba Web\Fukoria Git",
  [string]$Server = "http://127.0.0.1:8001",
  [switch]$Guest, [switch]$Rules, [switch]$StartServer
)
$ErrorActionPreference = "Stop"
$AUTH_VER = "0"   # dihitung otomatis dari versi tertinggi yang sudah ada (tidak pernah menurunkan versi)
$enc  = New-Object Text.UTF8Encoding($false)
$strict = New-Object Text.UTF8Encoding($false, $true)
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$bk = Join-Path $Repo ("_backup-pasang-" + $stamp)
$log = New-Object System.Collections.ArrayList
$changed = New-Object System.Collections.ArrayList
function L($m, $c = "Gray") { [void]$log.Add($m); Write-Host $m -ForegroundColor $c }

# ---------------- PAYLOAD (SHA256 diperiksa sebelum dipakai) ----------------
$P_SW = @'
Ly8gRnVrb3JpYSBzZXJ2aWNlIHdvcmtlciB2MjAyNjEyMTU6IFNFTEFMVSBtaW50YSB2ZXJzaSB0ZXJiYXJ1IGRhcmkgc2VydmVy
IChyZXZhbGlkYXNpKSwgY2FjaGUgaGFueWEgdW50dWsgb2ZmbGluZS4KdmFyIENBQ0hFID0gImZ1a29yaWEtdjIwMjYxMjE1IjsK
c2VsZi5hZGRFdmVudExpc3RlbmVyKCJpbnN0YWxsIiwgZnVuY3Rpb24gKCkgeyBzZWxmLnNraXBXYWl0aW5nKCk7IH0pOwpzZWxm
LmFkZEV2ZW50TGlzdGVuZXIoImFjdGl2YXRlIiwgZnVuY3Rpb24gKGUpIHsKICBlLndhaXRVbnRpbChjYWNoZXMua2V5cygpLnRo
ZW4oZnVuY3Rpb24gKGtzKSB7CiAgICByZXR1cm4gUHJvbWlzZS5hbGwoa3MuZmlsdGVyKGZ1bmN0aW9uIChrKSB7IHJldHVybiBr
ICE9PSBDQUNIRTsgfSkubWFwKGZ1bmN0aW9uIChrKSB7IHJldHVybiBjYWNoZXMuZGVsZXRlKGspOyB9KSk7CiAgfSkudGhlbihm
dW5jdGlvbiAoKSB7IHJldHVybiBzZWxmLmNsaWVudHMuY2xhaW0oKTsgfSkpOwp9KTsKc2VsZi5hZGRFdmVudExpc3RlbmVyKCJm
ZXRjaCIsIGZ1bmN0aW9uIChlKSB7CiAgdmFyIHIgPSBlLnJlcXVlc3Q7CiAgaWYgKHIubWV0aG9kICE9PSAiR0VUIiB8fCAhL15o
dHRwcz86Ly50ZXN0KHIudXJsKSkgcmV0dXJuOwogIGlmIChuZXcgVVJMKHIudXJsKS5vcmlnaW4gIT09IHNlbGYubG9jYXRpb24u
b3JpZ2luKSByZXR1cm47IC8vIENETi9GaXJlYmFzZTogYmlhcmthbiBicm93c2VyCiAgdmFyIGZyZXNoID0gci5tb2RlID09PSAi
bmF2aWdhdGUiID8gbmV3IFJlcXVlc3Qoci51cmwsIHsgY2FjaGU6ICJuby1jYWNoZSIsIGNyZWRlbnRpYWxzOiAic2FtZS1vcmln
aW4iIH0pIDogbmV3IFJlcXVlc3QociwgeyBjYWNoZTogIm5vLWNhY2hlIiB9KTsKICBlLnJlc3BvbmRXaXRoKGZldGNoKGZyZXNo
KS50aGVuKGZ1bmN0aW9uIChyZXMpIHsKICAgIGlmIChyZXMgJiYgcmVzLm9rKSB7IHZhciBjb3B5ID0gcmVzLmNsb25lKCk7IGNh
Y2hlcy5vcGVuKENBQ0hFKS50aGVuKGZ1bmN0aW9uIChjKSB7IGMucHV0KHIsIGNvcHkpOyB9KS5jYXRjaChmdW5jdGlvbiAoKSB7
fSk7IH0KICAgIHJldHVybiByZXM7CiAgfSkuY2F0Y2goZnVuY3Rpb24gKCkgewogICAgcmV0dXJuIGNhY2hlcy5tYXRjaChyKS50
aGVuKGZ1bmN0aW9uICh4KSB7IHJldHVybiB4IHx8IGNhY2hlcy5tYXRjaCgiaW5kZXguaHRtbCIpOyB9KTsKICB9KSk7Cn0pOwo=
'@
$H_SW = "82993128A2D20BB1B3A94FD9D67A3AF2E855D1A0FAF272B2966A551CB8DDDAAA"
$P_GUEST = @'
LyogRnVrb3JpYTogaWtvbiBha3VuIG1vZGUgdGFtdSBiaXNhIGRpa2xpayAtPiBrYXJ0dSBpbmZvICsgdG9tYm9sIE1hc3VrL0Rh
ZnRhci4gKi8KKGZ1bmN0aW9uICgpIHsKICAndXNlIHN0cmljdCc7CiAgaWYgKHdpbmRvdy5fX2ZrR3Vlc3RQcm9maWxlKSByZXR1
cm47IHdpbmRvdy5fX2ZrR3Vlc3RQcm9maWxlID0gdHJ1ZTsKICB2YXIgZ3Vlc3QgPSBmYWxzZSwgY2FyZCA9IG51bGw7CiAgZnVu
Y3Rpb24gY2hlY2soKSB7CiAgICB0cnkgeyBpZiAobG9jYWxTdG9yYWdlLmdldEl0ZW0oJ2ZrX2d1ZXN0JykgPT09ICcxJyAmJiAh
KHdpbmRvdy5maXJlYmFzZSAmJiBmaXJlYmFzZS5hdXRoKCkuY3VycmVudFVzZXIpKSBndWVzdCA9IHRydWU7IH0gY2F0Y2ggKGUp
IHt9CiAgICBQcm9taXNlLnJlc29sdmUod2luZG93LkZ1a29yaWFBdXRoICYmIHdpbmRvdy5GdWtvcmlhQXV0aC5yZWFkeSkudGhl
bihmdW5jdGlvbiAocikgeyBpZiAociAmJiByLmtpbmQgPT09ICdndWVzdCcpIGd1ZXN0ID0gdHJ1ZTsgfSkuY2F0Y2goZnVuY3Rp
b24gKCkge30pOwogIH0KICBmdW5jdGlvbiBhdmF0YXJPZih0KSB7CiAgICB2YXIgZWwgPSB0ICYmIHQuY2xvc2VzdCAmJiB0LmNs
b3Nlc3QoJ1tkYXRhLXByb2ZpbGVdLFthcmlhLWxhYmVsXj0iUHJvZmlsIl0sW3RpdGxlPSJMb2dpbiB1bnR1ayBtZW5nZWRpdCBw
cm9maWwiXSxbdGl0bGU9IkFrdW4gdGFtdSJdJyk7CiAgICByZXR1cm4gZWwgfHwgbnVsbDsKICB9CiAgZnVuY3Rpb24gY2xvc2Uo
KSB7IGlmIChjYXJkKSB7IGNhcmQucmVtb3ZlKCk7IGNhcmQgPSBudWxsOyB9IH0KICBmdW5jdGlvbiBvcGVuKGF2KSB7CiAgICBj
bG9zZSgpOwogICAgY2FyZCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpOwogICAgY2FyZC5zZXRBdHRyaWJ1dGUoJ3Jv
bGUnLCAnZGlhbG9nJyk7IGNhcmQuc2V0QXR0cmlidXRlKCdhcmlhLWxhYmVsJywgJ0FrdW4gdGFtdScpOwogICAgY2FyZC5zdHls
ZS5jc3NUZXh0ID0gJ3Bvc2l0aW9uOmZpeGVkO3otaW5kZXg6MjE0NzQ4MzAwMDtsZWZ0OjE0cHg7Ym90dG9tOjE0cHg7d2lkdGg6
bWluKDMyMHB4LGNhbGMoMTAwdncgLSAyOHB4KSk7YmFja2dyb3VuZDojMTIxQTJFO2NvbG9yOiNFOEU2RTM7Ym9yZGVyOjFweCBz
b2xpZCAjNEE1RDhGO2JvcmRlci1yYWRpdXM6MTZweDtwYWRkaW5nOjE2cHg7Zm9udDoxNXB4LzEuNSBJbnRlcixBcmlhbCxzYW5z
LXNlcmlmO2JveC1zaGFkb3c6MCAxMnB4IDQwcHggcmdiYSgwLDAsMCwuNSknOwogICAgY2FyZC5pbm5lckhUTUwgPSAnPGRpdiBz
dHlsZT0iZGlzcGxheTpmbGV4O2dhcDoxMnB4O2FsaWduLWl0ZW1zOmNlbnRlcjttYXJnaW4tYm90dG9tOjEwcHgiPjxkaXYgc3R5
bGU9IndpZHRoOjQ0cHg7aGVpZ2h0OjQ0cHg7Ym9yZGVyLXJhZGl1czo1MCU7YmFja2dyb3VuZDojNkM3QkYwO2Rpc3BsYXk6Zmxl
eDthbGlnbi1pdGVtczpjZW50ZXI7anVzdGlmeS1jb250ZW50OmNlbnRlcjtmb250LXdlaWdodDo4MDA7Zm9udC1zaXplOjE4cHgi
Pkc8L2Rpdj48ZGl2PjxkaXYgc3R5bGU9ImZvbnQtd2VpZ2h0OjgwMDtmb250LXNpemU6MTdweCI+QWt1biBUYW11PC9kaXY+PGRp
diBzdHlsZT0iY29sb3I6I0E5QjRDQztmb250LXNpemU6MTRweCI+QmVsdW0gbWFzdWs8L2Rpdj48L2Rpdj48L2Rpdj4nICsKICAg
ICAgJzxkaXYgc3R5bGU9ImNvbG9yOiNDOUQxRTM7bWFyZ2luLWJvdHRvbTo4cHgiPlRlcmt1bmNpIGRpIG1vZGUgdGFtdTo8L2Rp
dj4nICsKICAgICAgJzx1bCBzdHlsZT0ibWFyZ2luOjAgMCAxMnB4IDE4cHg7cGFkZGluZzowO2NvbG9yOiM4RDlBQjUiPjxsaT5F
bWFpbCAoR21haWwpPC9saT48bGk+R2FudGkgcGFzc3dvcmQ8L2xpPjxsaT5CaW88L2xpPjxsaT5Gb3RvIHByb2ZpbDwvbGk+PC91
bD4nICsKICAgICAgJzxkaXYgc3R5bGU9ImRpc3BsYXk6ZmxleDtnYXA6OHB4Ij48ZGl2IGRhdGEtZ289IjE5IiBkYXRhLWZrZ3A9
ImxvZ2luIiByb2xlPSJ0YWIiIHRhYmluZGV4PSIwIiBzdHlsZT0iZmxleDoxO3RleHQtYWxpZ246Y2VudGVyO2JhY2tncm91bmQ6
IzRGNkZEODtjb2xvcjojZmZmO2JvcmRlci1yYWRpdXM6MTJweDtwYWRkaW5nOjExcHg7Zm9udC13ZWlnaHQ6NzAwO2N1cnNvcjpw
b2ludGVyO3VzZXItc2VsZWN0Om5vbmUiPk1hc3VrIC8gRGFmdGFyPC9kaXY+JyArCiAgICAgICc8ZGl2IGRhdGEtZmtncD0iY2xv
c2UiIHJvbGU9InRhYiIgdGFiaW5kZXg9IjAiIHN0eWxlPSJib3JkZXI6MXB4IHNvbGlkICM0QTVEOEY7Ym9yZGVyLXJhZGl1czox
MnB4O3BhZGRpbmc6MTFweCAxNHB4O2N1cnNvcjpwb2ludGVyO3VzZXItc2VsZWN0Om5vbmUiPlR1dHVwPC9kaXY+PC9kaXY+JzsK
ICAgIGRvY3VtZW50LmJvZHkuYXBwZW5kQ2hpbGQoY2FyZCk7CiAgfQogIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycs
IGZ1bmN0aW9uIChlKSB7CiAgICBpZiAoY2FyZCAmJiAhY2FyZC5jb250YWlucyhlLnRhcmdldCkgJiYgIWF2YXRhck9mKGUudGFy
Z2V0KSkgeyBjbG9zZSgpOyByZXR1cm47IH0KICAgIHZhciBhY3QgPSBlLnRhcmdldC5jbG9zZXN0ICYmIGUudGFyZ2V0LmNsb3Nl
c3QoJ1tkYXRhLWZrZ3BdJyk7CiAgICBpZiAoYWN0KSB7CiAgICAgIGlmIChhY3QuZ2V0QXR0cmlidXRlKCdkYXRhLWZrZ3AnKSA9
PT0gJ2Nsb3NlJykgeyBjbG9zZSgpOyByZXR1cm47IH0KICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpOyBjbG9zZSgpOwogICAgICBp
ZiAoL2FwcFwuaHRtbCQvLnRlc3QobG9jYXRpb24ucGF0aG5hbWUpKSBsb2NhdGlvbi5oYXNoID0gJ2hhbGFtYW4vMTktbGFuZGlu
Zy1sb2dpbi1mdWtvcmlhLmh0bWwnOyBlbHNlIGxvY2F0aW9uLmhyZWYgPSAobG9jYXRpb24ucGF0aG5hbWUuaW5kZXhPZignL2hh
bGFtYW4vJykgPj0gMCA/ICcnIDogJ2hhbGFtYW4vJykgKyAnMTktbGFuZGluZy1sb2dpbi1mdWtvcmlhLmh0bWwnOwogICAgICBy
ZXR1cm47CiAgICB9CiAgICB2YXIgYXYgPSBndWVzdCAmJiBhdmF0YXJPZihlLnRhcmdldCk7CiAgICBpZiAoYXYpIHsgZS5wcmV2
ZW50RGVmYXVsdCgpOyBlLnN0b3BJbW1lZGlhdGVQcm9wYWdhdGlvbigpOyBvcGVuKGF2KTsgfQogIH0sIHRydWUpOwogIHdpbmRv
dy5hZGRFdmVudExpc3RlbmVyKCdrZXlkb3duJywgZnVuY3Rpb24gKGUpIHsgaWYgKGUua2V5ID09PSAnRXNjYXBlJykgY2xvc2Uo
KTsgfSk7CiAgdmFyIG4gPSAwOyBjaGVjaygpOwogIHZhciBpdiA9IHNldEludGVydmFsKGZ1bmN0aW9uICgpIHsgLy8gamFkaWth
biBhdmF0YXIgdGFtdSB0ZXJsaWhhdCBiaXNhIGRpa2xpawogICAgY2hlY2soKTsKICAgIGlmIChndWVzdCkgW10uZm9yRWFjaC5j
YWxsKGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3JBbGwoJ1tkYXRhLXByb2ZpbGVdLFthcmlhLWxhYmVsXj0iUHJvZmlsIl0nKSwgZnVu
Y3Rpb24gKGEpIHsgYS5zdHlsZS5jdXJzb3IgPSAncG9pbnRlcic7IGEuc3R5bGUub3BhY2l0eSA9ICcxJzsgYS5yZW1vdmVBdHRy
aWJ1dGUoJ2FyaWEtZGlzYWJsZWQnKTsgYS50aXRsZSA9ICdBa3VuIHRhbXUnOyBhLnNldEF0dHJpYnV0ZSgndGFiaW5kZXgnLCAn
MCcpOyB9KTsKICAgIGlmICgrK24gPiA0MCkgY2xlYXJJbnRlcnZhbChpdik7CiAgfSwgNTAwKTsKfSkoKTsK
'@
$H_GUEST = "FCD392A24ED804DC42295C4A0FAF1464F325AE510BB3BB7BB900CF0D23E09CDB"

# Pemulihan onboarding: disisipkan di AWAL auth.js. Hanya menulis flag bila flag BELUM ada (null),
# pemilik data = fk_data_owner_uid, dan profil final valid. Tidak menghapus / menimpa data apa pun.
$RECOVERY = @'
/* FUKORIA-ONB-RECOVERY v1 begin */
(function () {
  try {
    var ls = window.localStorage, uid = ls.getItem("fk_data_owner_uid");
    if (!uid || ls.getItem("fk_onb_" + uid) !== null) return;
    var p = JSON.parse(ls.getItem("fk_profile") || "null");
    if (!p || typeof p !== "object") return;
    function pick(k) {
      var s = [p, p.identity, p.profile, p.context, p.answers];
      for (var i = 0; i < s.length; i++) if (s[i] && typeof s[i] === "object" && s[i][k]) return s[i][k];
      return null;
    }
    if (Number(p.completedAt) > 0 && Number(p.schemaVersion) >= 2 && pick("nickname") && pick("activityStatus")) ls.setItem("fk_onb_" + uid, "1");
  } catch (e) {}
})();
/* FUKORIA-ONB-RECOVERY v1 end */
'@

$NOCACHE_PY = @'
# Server lokal Fukoria tanpa cache (hanya untuk pengembangan). Jalankan: py -3 serve-nocache.py
import http.server, socketserver
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()
socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("127.0.0.1", 8001), H) as s:
    print("Fukoria tanpa-cache di http://127.0.0.1:8001  (Ctrl+C untuk berhenti)")
    s.serve_forever()
'@

$BROWSER_TEST = @'
(async()=>{
 const V='@@V@@', R={}, F=document.getElementById('isi');
 const tags=win=>[...win.document.scripts].map(s=>s.getAttribute('src')||'').filter(x=>/auth\.js/.test(x));
 const loaded=win=>win.performance.getEntriesByType('resource').map(e=>e.name).filter(x=>/\/auth\.js/.test(x));
 const bad=[]; const need=(c,m)=>{ if(!c) bad.push(m); };
 need(!!F,'iframe #isi tidak ditemukan (buka lewat app.html)');
 const W=F&&F.contentWindow; let doc=null; try{ doc=W.document }catch(e){ bad.push('iframe tidak dapat dibaca') }
 R.topTags=tags(window); R.iframeTags=doc?tags(W):[]; R.iframeUrl=W?W.location.href:null;
 R.topLoaded=loaded(window); R.iframeLoaded=doc?loaded(W):[];
 need(R.topTags.length<=1,'halaman utama: tag auth.js maksimal 1, ditemukan '+R.topTags.length);
 need(R.iframeTags.length===1,'iframe: tag auth.js harus tepat 1, ditemukan '+R.iframeTags.length);
 need(R.topTags.every(x=>x.endsWith('auth.js?v='+V)),'halaman utama bukan v='+V+': '+R.topTags);
 need(R.iframeTags.every(x=>x.endsWith('auth.js?v='+V)),'iframe bukan v='+V+': '+R.iframeTags);
 need([].concat(R.topLoaded||[],R.iframeLoaded||[]).every(x=>x.includes('auth.js?v='+V)),'ada auth.js versi lain yang benar-benar diunduh: '+[].concat(R.topLoaded||[],R.iframeLoaded||[]));
 const A=W&&W.FukoriaAuth; need(!!A&&typeof A.isOnboarded==='function','FukoriaAuth tidak ada di iframe');
 let s=null; try{ s=await A.ready }catch(e){}
 R.kind=s&&s.kind; R.uid=s&&s.user&&s.user.uid;
 need(R.kind==='user','status akun bukan user terdaftar: '+R.kind);
 R.flag=R.uid?W.localStorage.getItem('fk_onb_'+R.uid):null; R.onboarded=A?A.isOnboarded():null;
 need(R.flag==='1','flag fk_onb_ tidak 1: '+R.flag); need(R.onboarded===true,'isOnboarded() bukan true');
 R.alasanGagal=bad; R.PASS=bad.length===0;
 console.log(R.PASS?'LULUS: auth.js v='+V+' dimuat tepat sekali di halaman utama dan iframe; akun user; onboarding selesai':'GAGAL:\n - '+bad.join('\n - '),R); return R;
})()
'@

$UNIT_TEST = @'
const fs = require("fs"); const code = fs.readFileSync(process.argv[2], "utf8"); let fail = 0;
function run(store) {
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  new Function("window", code)({ localStorage: ls }); return store;
}
function t(name, store, key, expect) { const r = run(store)[key]; const ok = (r === undefined ? null : r) === expect; if (!ok) fail++; console.log((ok ? "OK    " : "GAGAL ") + name); }
const good = { fk_data_owner_uid: "U1", fk_profile: JSON.stringify({ completedAt: 1796885611434, schemaVersion: 2, identity: { nickname: "1" }, activityStatus: "school" }) };
t("profil valid + flag null -> flag 1", Object.assign({}, good), "fk_onb_U1", "1");
t("profil valid (field datar) -> flag 1", { fk_data_owner_uid: "U1", fk_profile: JSON.stringify({ completedAt: 5, schemaVersion: 2, nickname: "a", activityStatus: "school" }) }, "fk_onb_U1", "1");
t("flag sudah 0 -> tidak ditimpa", Object.assign({ fk_onb_U1: "0" }, good), "fk_onb_U1", "0");
t("flag sudah 1 -> tetap 1", Object.assign({ fk_onb_U1: "1" }, good), "fk_onb_U1", "1");
t("tanpa completedAt -> tidak ditulis", { fk_data_owner_uid: "U1", fk_profile: JSON.stringify({ schemaVersion: 2, nickname: "a", activityStatus: "school" }) }, "fk_onb_U1", null);
t("schemaVersion 1 -> tidak ditulis", { fk_data_owner_uid: "U1", fk_profile: JSON.stringify({ completedAt: 5, schemaVersion: 1, nickname: "a", activityStatus: "school" }) }, "fk_onb_U1", null);
t("tanpa nickname -> tidak ditulis", { fk_data_owner_uid: "U1", fk_profile: JSON.stringify({ completedAt: 5, schemaVersion: 2, activityStatus: "school" }) }, "fk_onb_U1", null);
t("tanpa pemilik data -> tidak ditulis", { fk_profile: good.fk_profile }, "fk_onb_U1", null);
t("profil rusak (bukan JSON) -> aman, tidak ditulis", { fk_data_owner_uid: "U1", fk_profile: "{rusak" }, "fk_onb_U1", null);
process.exit(fail ? 1 : 0);
'@

function Get-Payload([string]$name, [string]$b64, [string]$hash, [string]$marker) {
  if ([string]::IsNullOrWhiteSpace($b64)) { throw "Payload $name kosong." }
  $bytes = [Convert]::FromBase64String(($b64 -replace '\s', ''))
  if ($bytes.Length -lt 200) { throw "Payload $name terlalu pendek ($($bytes.Length) byte)." }
  $sha = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($bytes)).Replace("-", "")
  if ($sha -ne $hash) { throw "SHA256 payload $name tidak cocok. Diharapkan $hash, didapat $sha." }
  $text = $strict.GetString($bytes)
  if ($text.Contains([string][char]0xFFFD)) { throw "Payload $name mengandung karakter pengganti (U+FFFD)." }
  if (-not $text.Contains($marker)) { throw "Payload $name tidak memuat penanda '$marker'." }
  return ,$bytes
}
function Rel([string]$p) { return $p.Substring($Repo.Length).TrimStart('\') }
function Backup-File([string]$p) {
  foreach ($c in $changed) {
    if ($c.Path -eq $p) { return }
  }

  $existed = Test-Path -LiteralPath $p
  $b = $null
  $originalHash = $null

  if ($existed) {
    $originalHash = (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash
    $b = Join-Path $bk (Rel $p)
    New-Item -ItemType Directory -Path (Split-Path $b -Parent) -Force | Out-Null
    Copy-Item -LiteralPath $p -Destination $b -Force

    if (-not (Test-Path -LiteralPath $b)) {
      throw "Backup tidak terbentuk: $b"
    }

    $backupHash = (Get-FileHash -LiteralPath $b -Algorithm SHA256).Hash
    if ($backupHash -ne $originalHash) {
      throw "SHA256 backup berbeda dari file asli: $p"
    }
  }

  [void]$changed.Add(@{
    Path = $p
    Backup = $b
    Existed = $existed
    OriginalHash = $originalHash
  })
}

function Write-Bytes([string]$p, [byte[]]$bytes) {
  if ($null -eq $bytes -or $bytes.Length -eq 0) {
    throw "Menolak menulis file kosong: $p"
  }
  Backup-File $p
  New-Item -ItemType Directory -Path (Split-Path $p -Parent) -Force | Out-Null
  [IO.File]::WriteAllBytes($p, $bytes)
}

function Edit-Text([string]$p, [scriptblock]$fn) {
  $old = [IO.File]::ReadAllText($p, $strict)
  $new = & $fn $old
  if ([string]::IsNullOrWhiteSpace($new)) {
    throw "Hasil edit kosong: $p"
  }
  if ($new -ne $old) {
    Backup-File $p
    [IO.File]::WriteAllText($p, $new, $enc)
    return $true
  }
  return $false
}

function Rollback {
  L "ROLLBACK: mengembalikan $($changed.Count) file..." "Yellow"
  $script:rollbackFailed = $false

  for ($i = $changed.Count - 1; $i -ge 0; $i--) {
    $c = $changed[$i]

    try {
      if ($c.Existed) {
        if (-not (Test-Path -LiteralPath $c.Backup)) {
          throw "File backup tidak ditemukan: $($c.Backup)"
        }

        Copy-Item -LiteralPath $c.Backup -Destination $c.Path -Force

        $restoredHash = (Get-FileHash -LiteralPath $c.Path -Algorithm SHA256).Hash
        if ($restoredHash -ne $c.OriginalHash) {
          throw "SHA256 hasil pemulihan tidak cocok."
        }
      }
      elseif (Test-Path -LiteralPath $c.Path) {
        Remove-Item -LiteralPath $c.Path -Force
        if (Test-Path -LiteralPath $c.Path) {
          throw "File baru gagal dihapus."
        }
      }

      L "  PULIH: $($c.Path)" "Green"
    }
    catch {
      $script:rollbackFailed = $true
      L "  GAGAL MEMULIHKAN $($c.Path): $($_.Exception.Message)" "Red"
    }
  }

  if ($script:rollbackFailed) {
    L "PERINGATAN: ROLLBACK TIDAK SEPENUHNYA BERHASIL." "Red"
  }
  else {
    L "VERIFIKASI ROLLBACK: semua file berhasil dipulihkan." "Green"
  }
}
function Sha([string]$p) { return (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash }
function Check-Js([string]$p) {
  & node --check $p 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Sintaks JavaScript salah: $p" }
}
function Html-List([string]$t) {
  $r = @()
  $r += Get-ChildItem -LiteralPath $t -Filter *.html -File -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath "$t\halaman") { $r += Get-ChildItem -LiteralPath "$t\halaman" -Filter *.html -File }
  return $r
}

function Audit([string]$title, [string]$file, [string]$pat, [int]$max = 25) {
  L "--- $title [$(Rel $file)] ---" "Cyan"
  if (-not (Test-Path -LiteralPath $file)) { L "  (file tidak ada)" "Yellow"; return }
  $hits = Select-String -LiteralPath $file -Pattern $pat | Select-Object -First $max
  foreach ($h in $hits) { $t = $h.Line.Trim(); if ($t.Length -gt 200) { $t = $t.Substring(0, 200) + "..." }; L ("  " + $h.LineNumber + ": " + $t) }
  if (-not $hits) { L "  (tidak ada baris cocok)" "Yellow" }
}

$ok = $false; $verdict = @()
try {
  # ---------- Prasyarat ----------
  if (-not (Test-Path -LiteralPath "$Repo\halaman\33-fukoria-assistant.html")) { throw "Folder proyek tidak valid: $Repo" }
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js tidak ditemukan (dibutuhkan untuk uji sintaks dan uji logika)." }
  New-Item -ItemType Directory -Path $bk -Force | Out-Null
  $web = $Repo
  $and = $null
  $hasAnd = $false
  $targets = @($web)
  L "MODE WEB PC SAJA: Android tidak menjadi target pemasangan." "Green"
  foreach ($t in $targets) { if (-not (Test-Path -LiteralPath "$t\aset\auth.js")) { throw "auth.js tidak ada di $t\aset" } }

  # ---------- Versi auth.js: selalu LEBIH BARU dari yang pernah ada (v=9 -> v=10), agar cache lama tidak terpakai ----------
  $maxV = 0; $allVs = @{}
  foreach ($t in $targets) { foreach ($f in (Html-List $t)) { foreach ($m in [regex]::Matches([IO.File]::ReadAllText($f.FullName, $strict), 'auth\.js\?v=(\d+)')) { $n = [int]$m.Groups[1].Value; $allVs[$n] = 1; if ($n -gt $maxV) { $maxV = $n } } } }
  $recDone = $true
  foreach ($t in $targets) {
    $existingRecovery = [IO.File]::ReadAllText("$t\aset\auth.js", $strict)
    $validV1 = $existingRecovery.Contains("FUKORIA-ONB-RECOVERY v1 begin") -and $existingRecovery.Contains("FUKORIA-ONB-RECOVERY v1 end")
    $validV2 = $existingRecovery.Contains("FUKORIA-ONB-RECOVERY v2 begin") -and $existingRecovery.Contains("FUKORIA-ONB-RECOVERY v2 end")
    if (-not ($validV1 -or $validV2)) { $recDone = $false }
  }
  $AUTH_VER = if ($recDone -and $allVs.Count -le 1 -and $maxV -gt 0) { [string]$maxV } else { [string]($maxV + 1) }
  L ("Versi auth.js: ditemukan [" + (($allVs.Keys | Sort-Object) -join ",") + "] -> dipakai v=$AUTH_VER") "Cyan"

  # ---------- Validasi SEMUA payload + uji logika pemulihan SEBELUM menulis apa pun ----------
  $bSW = Get-Payload "sw.js" $P_SW $H_SW "fukoria-v20261215"
  if ($Guest) { $bGU = Get-Payload "guest-profile.js" $P_GUEST $H_GUEST "__fkGuestProfile" }
  if ([string]::IsNullOrWhiteSpace($RECOVERY) -or -not $RECOVERY.Contains("FUKORIA-ONB-RECOVERY")) { throw "Payload pemulihan kosong/salah." }
  $tmp = Join-Path $env:TEMP ("fk-rec-" + $stamp)
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  [IO.File]::WriteAllText("$tmp\rec.js", $RECOVERY, $enc); [IO.File]::WriteAllText("$tmp\unit.js", $UNIT_TEST, $enc)
  Check-Js "$tmp\rec.js"
  $ut = & node "$tmp\unit.js" "$tmp\rec.js" 2>&1
  foreach ($line in $ut) { L ("  uji logika: " + $line) $(if ("$line" -like "GAGAL*") { "Red" } else { "Gray" }) }
  if ($LASTEXITCODE -ne 0) { throw "Uji logika pemulihan onboarding GAGAL; tidak ada file yang diubah." }
  L "Payload valid dan uji logika pemulihan onboarding lulus (9 kasus)." "Green"

  # ---------- Kondisi awal auth.js ----------
  $authSame = $hasAnd -and ((Sha "$web\aset\auth.js") -eq (Sha "$and\aset\auth.js"))
  foreach ($t in $targets) { L ("auth.js [" + (Rel "$t\aset\auth.js") + "] hasCompletedProfile=" + ([IO.File]::ReadAllText("$t\aset\auth.js", $strict)).Contains("hasCompletedProfile") + " SHA256 " + (Sha "$t\aset\auth.js").Substring(0, 12)) }
  if ($hasAnd -and -not $authSame) { L "PERINGATAN: auth.js Web dan Android berbeda sebelum perbaikan (keduanya tetap diberi pemulihan yang sama)." "Yellow" }

  # ---------- Sumber auth.js?v= di HTML: tampilkan lalu normalisasi ke v=$AUTH_VER ----------
  $before = @{}
  foreach ($t in $targets) { foreach ($f in (Html-List $t)) {
    foreach ($m in [regex]::Matches([IO.File]::ReadAllText($f.FullName, $strict), 'auth\.js(\?v=\d+)?')) { $k = $m.Value; if ($before.ContainsKey($k)) { $before[$k]++ } else { $before[$k] = 1 } }
  } }
  L ("Referensi auth.js sebelum: " + (($before.GetEnumerator() | Sort-Object Name | ForEach-Object { "$($_.Name) x$($_.Value)" }) -join " | ")) "Cyan"
  $nHtml = 0
  foreach ($t in $targets) { foreach ($f in (Html-List $t)) {
    if (Edit-Text $f.FullName { param($h) [regex]::Replace($h, '(auth\.js\?v=)\d+', ('${1}' + $AUTH_VER)) }) { $nHtml++ }
  } }
  L "HTML diperbarui ke auth.js?v=${AUTH_VER}: $nHtml file (hanya root dan halaman\ milik Web/Android; folder backup dan salinan tidak disentuh)." "Green"
  $bad = @()
  foreach ($t in $targets) { foreach ($f in (Html-List $t)) { if ([IO.File]::ReadAllText($f.FullName, $strict) -match ('auth\.js\?v=(?!' + $AUTH_VER + '\b)\d+')) { $bad += $f.FullName } } }
  if ($bad.Count -gt 0) { throw "Masih ada auth.js?v= selain ${AUTH_VER} di: $($bad -join ', ')" }

  # ---------- Pemuat dinamis auth.js di file JS lain + tag ganda ----------
  $dyn = 0
  foreach ($t in $targets) {
    foreach ($f in (Get-ChildItem -LiteralPath "$t\aset" -Filter *.js -File)) {
      if ($f.Name -eq "auth.js") { continue }
      $js = [IO.File]::ReadAllText($f.FullName, $strict)
      if ($js -match 'auth\.js') {
        L ("  PEMUAT DINAMIS/REFERENSI auth.js di " + (Rel $f.FullName)) "Yellow"
        Audit "referensi auth.js" $f.FullName 'auth\.js' 5
        if (Edit-Text $f.FullName { param($h) [regex]::Replace($h, '(auth\.js\?v=)\d+', ('${1}' + $AUTH_VER)) }) { $dyn++; Check-Js $f.FullName }
      }
    }
  }
  L "File JS dengan referensi auth.js yang dinormalkan: $dyn" "Cyan"
  $tagRx = New-Object Text.RegularExpressions.Regex('<script\b[^>]*\bsrc\s*=\s*["''][^"'']*auth\.js[^"'']*["''][^>]*>\s*</script>\s*', 'IgnoreCase')
  foreach ($t in $targets) { foreach ($f in (Html-List $t)) {
    $h = [IO.File]::ReadAllText($f.FullName, $strict); $ms = $tagRx.Matches($h)
    if ($ms.Count -gt 1) {
      L ("  TAG GANDA auth.js (" + $ms.Count + "x) di " + (Rel $f.FullName) + " -> sisakan yang pertama") "Yellow"
      [void](Edit-Text $f.FullName { param($x) $script:c = 0; $tagRx.Replace($x, { param($m) $script:c++; if ($script:c -eq 1) { $m.Value } else { "" } }) })
    }
  } }
  # PEMERIKSAAN WAJIB: halaman 33 (Web & Android) harus punya TEPAT 1 tag auth.js ber-versi v=AUTH_VER; app.html tepat 1 juga bila memuat auth.js
  foreach ($t in $targets) {
    $pg = "$t\halaman\33-fukoria-assistant.html"
    $h = [IO.File]::ReadAllText($pg, $strict); $ms = $tagRx.Matches($h)
    if ($ms.Count -ne 1) { throw "WAJIB GAGAL: $(Rel $pg) memiliki $($ms.Count) tag auth.js (harus tepat 1). Pemuatan mungkin dinamis; lihat bagian audit di laporan." }
    if ($ms[0].Value -notmatch ('auth\.js\?v=' + $AUTH_VER + '["'']')) { throw "WAJIB GAGAL: tag auth.js di $(Rel $pg) bukan v=$AUTH_VER : $($ms[0].Value.Trim())" }
    L ("OK $(Rel $pg): tepat 1 tag, " + [regex]::Match($ms[0].Value, 'src\s*=\s*["''][^"'']+').Value) "Green"
    $ap = "$t\app.html"
    if (Test-Path -LiteralPath $ap) {
      $ha = [IO.File]::ReadAllText($ap, $strict); $ma = $tagRx.Matches($ha)
      if ($ma.Count -gt 1) { throw "WAJIB GAGAL: app.html memiliki $($ma.Count) tag auth.js." }
      if ($ma.Count -eq 1 -and $ma[0].Value -notmatch ('auth\.js\?v=' + $AUTH_VER + '["'']')) { throw "WAJIB GAGAL: app.html memuat auth.js bukan v=$AUTH_VER." }
      L ("OK app.html: " + $ma.Count + " tag auth.js") "Green"
    }
  }
  # Telusur: bagaimana iframe app.html memilih halaman (baca-saja, masuk laporan)
  Audit "app.html: penentu halaman iframe" "$web\app.html" 'isi\.src|awal|location\.hash|hashchange|localStorage|sessionStorage|\.html' 25
  Audit "app.html: skrip dimuat" "$web\app.html" '<script' 15

  # ---------- Pemulihan onboarding di AWAL auth.js ----------
  foreach ($t in $targets) {
    $ap = "$t\aset\auth.js"
    [void](Edit-Text $ap { param($txt)
      if ($txt.Contains("FUKORIA-ONB-RECOVERY")) { return $txt }
      $m = [regex]::Match($txt, '^\s*(?:/\*.*?\*/\s*|//[^\r\n]*\r?\n\s*)*(?:["'']use strict["''];?\s*)?', 'Singleline')
      $pos = if ($m.Success) { $m.Length } else { 0 }
      return $txt.Substring(0, $pos) + $RECOVERY.TrimEnd() + "`r`n" + $txt.Substring($pos) })
    Check-Js $ap
    $authText = [IO.File]::ReadAllText($ap, $strict)
    $validV1 = $authText.Contains("FUKORIA-ONB-RECOVERY v1 begin") -and $authText.Contains("FUKORIA-ONB-RECOVERY v1 end")
    $validV2 = $authText.Contains("FUKORIA-ONB-RECOVERY v2 begin") -and $authText.Contains("FUKORIA-ONB-RECOVERY v2 end")
    if (-not ($validV1 -or $validV2)) { throw "Pemulihan onboarding v1/v2 tidak ditemukan secara lengkap di $ap" }
  }
  if ($authSame -and ((Sha "$web\aset\auth.js") -ne (Sha "$and\aset\auth.js"))) { throw "auth.js Web dan Android seharusnya identik tetapi berbeda setelah perbaikan." }
  L "Pemulihan onboarding terpasang di awal auth.js (Web dan Android), sintaks lulus." "Green"

  # ---------- sw.js (selalu revalidasi) + server tanpa cache ----------
  foreach ($t in $targets) { Write-Bytes "$t\sw.js" $bSW; Check-Js "$t\sw.js" }
  Write-Bytes "$web\serve-nocache.py" ($enc.GetBytes($NOCACHE_PY))
  L "sw.js diperbarui; serve-nocache.py dibuat di $web." "Green"

  # ---------- MODUL -Guest ----------
  if ($Guest) {
    $n = 0
    foreach ($t in $targets) {
      Write-Bytes "$t\aset\guest-profile.js" $bGU; Check-Js "$t\aset\guest-profile.js"
      foreach ($f in Get-ChildItem -LiteralPath "$t\halaman" -Filter *.html -File) {
        $x = [IO.File]::ReadAllText($f.FullName, $strict)
        if ($x.Contains('aria-label="Profil ') -and -not $x.Contains("guest-profile.js") -and $x.Contains("</body>")) {
          [void](Edit-Text $f.FullName { param($h) $h.Replace("</body>", '<script defer src="../aset/guest-profile.js?v=1"></script></body>') }); $n++
        }
      }
    }
    L "Modul Guest: guest-profile.js dipasang di $n halaman (hanya yang memuat avatar Profil)." "Green"
  }

  # ---------- MODUL -Rules: hanya bila path Firestore terbukti dari kode Assistant ----------
  if ($Rules) {
    $cloudJs = "$web\aset\assistant-cloud.js"; $rp = "$Repo\firestore.rules"
    if (-not (Test-Path -LiteralPath $cloudJs)) { L "Rules dilewati: assistant-cloud.js tidak ditemukan, struktur koleksi tidak bisa dibuktikan." "Yellow" }
    elseif (-not (Test-Path -LiteralPath $rp)) { L "Rules dilewati: firestore.rules tidak ada di $Repo." "Yellow" }
    else {
      $cj = [IO.File]::ReadAllText($cloudJs, $strict)
      $okPath = ($cj -match "assistantChats") -and ($cj -match "collection\(\s*[""']users[""']\s*\)") -and ($cj -match "doc\(")
      L ("Bukti path di assistant-cloud.js (users/{uid}/assistantChats): " + $okPath) "Cyan"
      Audit "Kutipan path Firestore Assistant" $cloudJs 'collection\(|assistantChats|userDeleted|serverTimestamp' 12
      $r = [IO.File]::ReadAllText($rp, $strict)
      if (-not $okPath) { L "Rules dilewati: path koleksi di assistant-cloud.js tidak sesuai users/{uid}/assistantChats." "Yellow" }
      elseif ($r.Contains("assistantChats")) { L "Aturan assistantChats sudah ada; dilewati." "Yellow" }
      elseif ($r -notmatch 'match /users/\{userId\} \{') { L "Rules dilewati: pola 'match /users/{userId}' tidak ditemukan." "Yellow" }
      else {
        $blok = @'
      match /assistantChats/{chatId} {
        allow read, create, update: if request.auth != null && request.auth.uid == userId && request.auth.token.email_verified == true;
        allow delete: if false;
      }
'@
        [void](Edit-Text $rp { param($h)
          $rx = New-Object Text.RegularExpressions.Regex('(match /users/\{userId\} \{\r?\n)')
          return $rx.Replace($h, ('$1' + $blok + "`r`n"), 1) })
        $after = [IO.File]::ReadAllText($rp, $strict)
        $open = ([regex]::Matches($after, '\{')).Count; $close = ([regex]::Matches($after, '\}')).Count
        if ($open -ne $close) { throw "firestore.rules tidak seimbang setelah edit ({=$open, }=$close)." }
        L "firestore.rules LOKAL diperbarui dan kurung seimbang. BELUM di-deploy." "Green"
      }
    }
  }

  # ---------- AUDIT baca-saja ----------
  Audit "Shell app.html: iframe dan navigasi" "$web\app.html" 'isi\b|serviceWorker|location\.hash|auth\.js|fkEngine' 20
  Audit "Registrasi service worker" "$web\aset\fukoria.js" 'serviceWorker' 5
  Audit "Pemuatan skrip halaman 33" "$web\halaman\33-fukoria-assistant.html" 'auth\.js|assistant' 10
  L "(Audit Rules di atas hanya muncul bila -Rules dipakai.)" "DarkGray"

  # ---------- Verifikasi file Web = Android ----------
  if ($hasAnd) {
    $same = @("sw.js", "aset\auth.js"); if ($Guest) { $same += "aset\guest-profile.js" }
    foreach ($f in $same) {
      if ($f -eq "aset\auth.js" -and -not $authSame) { continue }
      $h1 = Sha "$web\$f"; $h2 = Sha "$and\$f"
      if ($h1 -ne $h2) { throw "SHA256 Web dan Android berbeda untuk $f" }
      L ("Identik Web=Android: $f  SHA256 " + $h1) "Green"
    }
    $vm = 0
    foreach ($t in @("$web", "$and")) { foreach ($f in (Html-List $t)) { if ([IO.File]::ReadAllText($f.FullName, $strict) -notmatch 'auth\.js') { continue }; $vm += ([regex]::Matches([IO.File]::ReadAllText($f.FullName, $strict), ('auth\.js\?v=' + $AUTH_VER + '\b'))).Count } }
    L "Total referensi auth.js?v=${AUTH_VER} (Web+Android): $vm" "Green"
  }
  Set-Content -LiteralPath (Join-Path $bk "UJI-BROWSER.js") -Value $BROWSER_TEST.Replace("@@V@@", $AUTH_VER) -Encoding UTF8

  # ---------- Bukti dari server (jika berjalan) ----------
  if ($StartServer) {
    $busy = Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue
    if ($busy) { L "Port 8001 sedang dipakai server lama: tutup jendelanya, lalu jalankan: py -3 serve-nocache.py" "Yellow" }
    else { Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Repo'; py -3 serve-nocache.py"; Start-Sleep 2 }
  }
  try {
    $r1 = Invoke-WebRequest -UseBasicParsing -Uri "$Server/halaman/33-fukoria-assistant.html" -TimeoutSec 4
    $all = [regex]::Matches($r1.Content, 'auth\.js\?v=\d+') | ForEach-Object { $_.Value }
    $m = ($all -join ",")
    $cc = $r1.Headers["Cache-Control"]
    L ("SERVER halaman 33 -> auth.js: [" + $m + "] | Cache-Control: " + $(if ($cc) { $cc } else { "(tidak ada)" })) "Cyan"
    $ra = Invoke-WebRequest -UseBasicParsing -Uri "$Server/app.html" -TimeoutSec 4
    $allA = @([regex]::Matches($ra.Content, 'auth\.js\?v=\d+') | ForEach-Object { $_.Value })
    L ("SERVER app.html -> auth.js: [" + ($allA -join ",") + "]") "Cyan"
    
   $wc = New-Object System.Net.WebClient
   try {
     $servedBytes = $wc.DownloadData("$Server/aset/auth.js?v=$AUTH_VER")
   } finally {
     $wc.Dispose()
   }
   $served = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($servedBytes)).Replace("-", "")
    $sOk = (@($all).Count -eq 1) -and ($all[0] -eq "auth.js?v=$AUTH_VER") -and ($allA.Count -le 1) -and (($allA | Where-Object { $_ -ne "auth.js?v=$AUTH_VER" }).Count -eq 0) -and ($served -eq (Sha "$web\aset\auth.js")) -and [Text.Encoding]::UTF8.GetString($servedBytes).Contains("FUKORIA-ONB-RECOVERY")
    $verdict += ("BUKTI SERVER (halaman 33 dan app.html: tepat 1 tag v=$AUTH_VER, auth.js dari server = disk, memuat pemulihan): " + $(if ($sOk) { "LULUS" } else { "GAGAL" }))
  } catch {
    $serverError = $_.Exception.Message
    $verdict += "BUKTI SERVER: TIDAK DAPAT DIBUKTIKAN. Alamat: $Server. Detail: $serverError. Periksa server, URL, dan file yang diminta."
    L "Pemeriksaan server gagal: $serverError" "Yellow"
  }
  $ok = $true
}
catch {
  L ("GAGAL: " + $_.Exception.Message) "Red"
  if ($changed.Count -gt 0) { Rollback }
}
finally {
  $rep = Join-Path $bk "LAPORAN.txt"
  try {
    New-Item -ItemType Directory -Path $bk -Force | Out-Null

    $hdr = "Status: " + $(if ($ok) {
      "SELESAI (fungsi aplikasi BELUM terbukti sebelum UJI-BROWSER.js lulus)"
    } else {
      "GAGAL"
    })

    if ($null -eq $script:rollbackFailed) {
      $rollbackStatus = if ($ok) { "Tidak diperlukan." } else { "Belum ada hasil verifikasi." }
    } elseif ($script:rollbackFailed) {
      $rollbackStatus = "GAGAL: rollback tidak sepenuhnya berhasil."
    } else {
      $rollbackStatus = "LULUS: semua file berhasil dipulihkan dan SHA256 cocok."
    }

    $reportLines = @(
      $hdr,
      "Status rollback: $rollbackStatus",
      "File yang tercatat untuk perubahan:"
    )
    $reportLines += @($changed | ForEach-Object { "  " + $_.Path })
    $reportLines += "Bukti:"
    $reportLines += $verdict
    $reportLines += "Log:"
    $reportLines += $log

    Set-Content -LiteralPath $rep -Value $reportLines -Encoding UTF8 -ErrorAction Stop
    Write-Host "Laporan berhasil dibuat: $rep" -ForegroundColor Cyan
  } catch {
    Write-Host "GAGAL MEMBUAT LAPORAN: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Periksa folder laporan: $bk" -ForegroundColor Yellow
  }
}
if ($ok) {
  Write-Host ""; foreach ($v in $verdict) { Write-Host $v -ForegroundColor $(if ($v -match "LULUS") { "Green" } else { "Yellow" }) }
  Write-Host "`nUNTUK MEMBUKTIKAN DI BROWSER (satu-satunya bukti sah):" -ForegroundColor Cyan
  Write-Host " 1) Jalankan server tanpa cache:  py -3 serve-nocache.py   (di folder proyek; tutup server lama dulu)" -ForegroundColor Cyan
  Write-Host " 2) Buka $Server/app.html (pakai 127.0.0.1, jangan localhost) > F12 > Application > Clear site data (centang cache + service worker; JANGAN hapus Local storage) > muat ulang 2x." -ForegroundColor Cyan
  Write-Host " 3) Tempel isi file ini di Console:  $bk\UJI-BROWSER.js   -> harus tercetak 'LULUS'." -ForegroundColor Cyan
  return
} else { return }
