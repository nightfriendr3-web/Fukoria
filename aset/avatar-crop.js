/* Fukoria: foto profil (pilih, geser, zoom, potong bulat). Disimpan di perangkat ini. */
(function () {
  "use strict";
  if (window.__fkAvatar) return; window.__fkAvatar = true;
  var D = 260, OUT = 256, MAXZ = 4;
  var file = (location.pathname.split("/").pop() || "").toLowerCase();
  var isEdit = /^21-/.test(file), isProfile = /^11-/.test(file);

  function uid() { try { return localStorage.getItem("fk_data_owner_uid") || "guest"; } catch (e) { return "guest"; } }
  function key() { return "fk_avatar_v1_" + uid(); }
  function load() { try { var v = localStorage.getItem(key()); return /^data:image\/jpeg;base64,/.test(v || "") ? v : ""; } catch (e) { return ""; } }
  function store(v) { try { if (v) localStorage.setItem(key(), v); else localStorage.removeItem(key()); return true; } catch (e) { return false; } }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function toast(t) {
    var d = document.createElement("div"); d.textContent = t;
    d.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#1C263B;color:#E8E6E3;border:1px solid #29354D;padding:10px 16px;border-radius:12px;font:500 14px Inter,sans-serif;z-index:100001";
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600);
  }

  // ---- tampilkan foto di lingkaran avatar ----
  function targets() {
    var t = $$("[data-profile]");
    if (isEdit || isProfile) $$("div.w-24.h-24.rounded-full").forEach(function (e) { if (t.indexOf(e) < 0) t.push(e); });
    return t;
  }
  function paint() {
    var v = load();
    targets().forEach(function (el) {
      var big = !el.hasAttribute("data-profile");
      if (v) {
        el.style.backgroundImage = "url(" + v + ")"; el.style.backgroundSize = "cover"; el.style.backgroundPosition = "center";
        if (big) el.style.color = "transparent";
        $$("span", el).forEach(function (s) { if (!s.classList.contains("material-symbols-outlined")) s.style.visibility = "hidden"; });
        $$("button", el).forEach(function (b) { b.style.color = "#E8E6E3"; });
        el.setAttribute("data-fk-photo", "1");
      } else if (el.getAttribute("data-fk-photo")) {
        el.style.backgroundImage = ""; el.style.backgroundSize = ""; el.style.backgroundPosition = "";
        if (big) el.style.color = "";
        $$("span", el).forEach(function (s) { if (!s.classList.contains("material-symbols-outlined")) s.style.visibility = ""; });
        $$("button", el).forEach(function (b) { b.style.color = ""; });
        el.removeAttribute("data-fk-photo");
      }
    });
  }

  // ---- pemotong foto ----
  function openCropper(img) {
    var w = img.naturalWidth, h = img.naturalHeight;
    var s0 = D / Math.min(w, h), zoom = 1, ox = 0, oy = 0;
    var ov = document.createElement("div"); ov.id = "fk-crop"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true");
    ov.style.cssText = "position:fixed;inset:0;z-index:100000;background:rgba(5,9,18,.86);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,sans-serif";
    ov.innerHTML =
      '<div style="width:100%;max-width:360px;background:#141C2E;border:1px solid #29354D;border-radius:20px;padding:20px;color:#E8E6E3;display:flex;flex-direction:column;gap:14px;align-items:center">' +
      '<div style="font:700 18px Inter,sans-serif;align-self:flex-start">Atur Foto Profil</div>' +
      '<div data-c="stage" style="position:relative;width:' + D + 'px;height:' + D + 'px;border-radius:50%;overflow:hidden;background:#0D1321;touch-action:none;cursor:grab;box-shadow:0 0 0 3px #6C8EEF"></div>' +
      '<div style="font-size:12px;color:#9CA3AF;text-align:center">Geser foto untuk menyesuaikan. Gunakan slider, tombol +/\u2212, atau scroll untuk zoom.</div>' +
      '<div style="display:flex;align-items:center;gap:10px;width:100%">' +
      '<button type="button" data-c="out" aria-label="Perkecil" style="width:36px;height:36px;border-radius:10px;border:1px solid #29354D;background:#1C263B;color:#E8E6E3;font-size:20px;cursor:pointer">\u2212</button>' +
      '<input data-c="z" type="range" min="1" max="' + MAXZ + '" step="0.01" value="1" aria-label="Zoom" style="flex:1;accent-color:#6C8EEF">' +
      '<button type="button" data-c="in" aria-label="Perbesar" style="width:36px;height:36px;border-radius:10px;border:1px solid #29354D;background:#1C263B;color:#E8E6E3;font-size:20px;cursor:pointer">+</button></div>' +
      '<div style="display:flex;gap:10px;width:100%">' +
      '<button type="button" data-c="cancel" style="flex:1;min-height:44px;border-radius:12px;border:1px solid #29354D;background:transparent;color:#E8E6E3;cursor:pointer;font:500 14px Inter,sans-serif">Batal</button>' +
      '<button type="button" data-c="ok" style="flex:1;min-height:44px;border-radius:12px;border:0;background:linear-gradient(90deg,#6C8EEF,#A78BFA);color:#00174A;cursor:pointer;font:700 14px Inter,sans-serif">Simpan Foto</button></div></div>';
    document.body.appendChild(ov);
    var q = function (k) { return ov.querySelector('[data-c="' + k + '"]'); };
    var stage = q("stage"), z = q("z");
    img.draggable = false; img.alt = "";
    img.style.cssText = "position:absolute;left:50%;top:50%;width:" + w + "px;height:" + h + "px;max-width:none;user-select:none;-webkit-user-drag:none;pointer-events:none;transform-origin:center";
    stage.appendChild(img);
    function clamp() {
      var sc = s0 * zoom, mx = Math.max(0, (w * sc - D) / 2), my = Math.max(0, (h * sc - D) / 2);
      ox = Math.max(-mx, Math.min(mx, ox)); oy = Math.max(-my, Math.min(my, oy));
    }
    function render() { clamp(); img.style.transform = "translate(-50%,-50%) translate(" + ox + "px," + oy + "px) scale(" + (s0 * zoom) + ")"; z.value = zoom; }
    function setZoom(v) { zoom = Math.max(1, Math.min(MAXZ, v)); render(); }
    render();

    var pts = {}, last = null, pinch = 0;
    function dist() { var k = Object.keys(pts); if (k.length < 2) return 0; var a = pts[k[0]], b = pts[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y); }
    stage.addEventListener("pointerdown", function (e) { stage.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY }; last = { x: e.clientX, y: e.clientY }; pinch = dist(); stage.style.cursor = "grabbing"; });
    stage.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return; pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (Object.keys(pts).length >= 2) { var d = dist(); if (pinch && d) setZoom(zoom * d / pinch); pinch = d; return; }
      ox += e.clientX - last.x; oy += e.clientY - last.y; last = { x: e.clientX, y: e.clientY }; render();
    });
    function up(e) { delete pts[e.pointerId]; pinch = 0; var k = Object.keys(pts); last = k.length ? pts[k[0]] : null; stage.style.cursor = "grab"; }
    stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
    stage.addEventListener("wheel", function (e) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
    z.addEventListener("input", function () { setZoom(parseFloat(z.value) || 1); });
    q("in").addEventListener("click", function () { setZoom(zoom + 0.25); });
    q("out").addEventListener("click", function () { setZoom(zoom - 0.25); });
    function close() { document.removeEventListener("keydown", onKey, true); ov.remove(); }
    function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    document.addEventListener("keydown", onKey, true);
    q("cancel").addEventListener("click", close);
    q("ok").addEventListener("click", function () {
      var c = document.createElement("canvas"); c.width = c.height = OUT;
      var x = c.getContext("2d"), k = OUT / D, sc = s0 * zoom;
      x.fillStyle = "#0D1321"; x.fillRect(0, 0, OUT, OUT);
      x.imageSmoothingQuality = "high";
      x.drawImage(img, (D / 2 + ox - w * sc / 2) * k, (D / 2 + oy - h * sc / 2) * k, w * sc * k, h * sc * k);
      var data = c.toDataURL("image/jpeg", 0.86);
      if (!store(data)) { toast("Foto gagal disimpan (penyimpanan browser penuh/diblokir)."); return; }
      close(); paint(); toast("Foto profil disimpan.");
    });
  }

  function pick() {
    var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/png,image/jpeg,image/webp,image/gif"; inp.style.display = "none";
    document.body.appendChild(inp);
    inp.addEventListener("change", function () {
      var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      if (!/^image\//.test(f.type)) { toast("Pilih file gambar (JPG, PNG, atau WebP)."); return; }
      if (f.size > 15 * 1024 * 1024) { toast("Foto terlalu besar (maksimal 15 MB)."); return; }
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); if (!im.naturalWidth) { toast("Foto tidak dapat dibaca."); return; } openCropper(im); };
      im.onerror = function () { URL.revokeObjectURL(url); toast("Foto tidak dapat dibaca."); };
      im.src = url;
    });
    inp.click();
  }

  function init() {
    paint(); [300, 900, 2200, 5000].forEach(function (ms) { setTimeout(paint, ms); });
    if (!isEdit) return;
    // tombol "Hapus foto" kecil di bawah avatar
    var cam = document.querySelector('button[aria-label="Ganti Foto"]');
    if (cam && !document.getElementById("fk-avatar-del")) {
      var host = cam.closest("div.flex.flex-col"), del = document.createElement("button");
      del.id = "fk-avatar-del"; del.type = "button"; del.textContent = "Hapus foto";
      del.style.cssText = "font:500 12px Inter,sans-serif;color:#9CA3AF;background:none;border:0;cursor:pointer;text-decoration:underline;margin-top:2px";
      del.style.display = load() ? "" : "none";
      if (host) host.appendChild(del);
      del.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); store(""); paint(); del.style.display = "none"; toast("Foto dihapus."); });
      new MutationObserver(function () { del.style.display = load() ? "" : "none"; }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-fk-photo"] });
    }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest('button[aria-label="Ganti Foto"]');
      if (!b) return; e.preventDefault(); e.stopPropagation(); pick();
    }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.addEventListener("storage", paint);
})();
