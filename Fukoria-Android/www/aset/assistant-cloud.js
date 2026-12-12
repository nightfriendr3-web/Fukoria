/* Fukoria Assistant: Firestore-backed chats scoped to the signed-in UID. */
(function () {
  "use strict";
  var db, uid, activeId = null, bootPromise = null;
  function init() {
    if (bootPromise) return bootPromise;
    bootPromise = Promise.resolve(window.FukoriaData && window.FukoriaData.ready).then(function () {
      var auth = window.firebase && firebase.auth && firebase.auth();
      var user = auth && auth.currentUser;
      if (!user || !user.emailVerified) throw new Error("Login dengan email terverifikasi diperlukan untuk menyimpan riwayat chat ke akun.");
      uid = user.uid; db = firebase.firestore();
      return true;
    });
    return bootPromise;
  }
  function ref() { return db.collection("users").doc(uid).collection("assistantChats"); }
  function id() { return "c_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10); }
  function clean(messages) {
    return (Array.isArray(messages) ? messages : []).slice(-80).map(function (m) {
      return { role: m && m.role === "user" ? "user" : "assistant", text: String(m && m.text || "").slice(0, 8000) };
    });
  }
  function title(messages) {
    var m = (messages || []).find(function (x) { return x.role === "user" && x.text; });
    return String(m ? m.text : "Percakapan baru").trim().slice(0, 90) || "Percakapan baru";
  }
  async function list() {
    await init();
    var snap = await ref().where("userDeleted", "==", false).orderBy("updatedAt", "desc").limit(50).get();
    var rows = []; snap.forEach(function (d) { rows.push(Object.assign({ id: d.id }, d.data())); });
    return rows;
  }
  async function create() {
    await init(); activeId = id();
    var now = firebase.firestore.FieldValue.serverTimestamp();
    await ref().doc(activeId).set({ title: "Percakapan baru", messages: [], createdAt: now, updatedAt: now, userDeleted: false });
    return { id: activeId, title: "Percakapan baru", messages: [] };
  }
  async function open(chatId) {
    await init();
    var d = await ref().doc(String(chatId)).get();
    if (!d.exists || d.data().userDeleted === true) throw new Error("Percakapan tidak ditemukan atau sudah diarsipkan.");
    activeId = d.id;
    return Object.assign({ id: d.id }, d.data());
  }
  async function save(messages) {
    await init(); if (!activeId) await create();
    var safe = clean(messages);
    await ref().doc(activeId).set({ title: title(safe), messages: safe, updatedAt: firebase.firestore.FieldValue.serverTimestamp(), userDeleted: false }, { merge: true });
    return activeId;
  }
  async function remove() {
    await init();
    if (activeId) await ref().doc(activeId).update({ userDeleted: true, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    activeId = null; return create();
  }
  async function rename(chatId, newTitle) {
    await init(); var t = String(newTitle || "").trim().slice(0, 90);
    if (!t) throw new Error("Judul tidak boleh kosong.");
    await ref().doc(chatId).update({ title: t, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
  }
  window.FukoriaChatStore = { ready: init, list: list, create: create, open: open, save: save, softDelete: remove, rename: rename, get activeId() { return activeId; } };
})();