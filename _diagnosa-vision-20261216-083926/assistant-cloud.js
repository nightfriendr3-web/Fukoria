/* Fukoria Assistant: Firestore-backed chats scoped to the signed-in UID. */
(function () {
  "use strict";

  var db, uid, activeId = null, activeCustomTitle = false, bootPromise = null;

  function init() {
    if (bootPromise) return bootPromise;

    bootPromise = Promise.resolve()
      .then(function () {
        if (window.FukoriaAuth && window.FukoriaAuth.ready) {
          return window.FukoriaAuth.ready;
        }
      })
      .then(function () {
        if (!window.FukoriaData || !window.FukoriaData.ready) {
          throw new Error("Sinkronisasi Firebase belum siap.");
        }
        return window.FukoriaData.ready;
      })
      .then(function () {
        var auth = window.firebase && firebase.auth && firebase.auth();
        var user = auth && auth.currentUser;

        if (!user || !user.emailVerified) {
          throw new Error("Login dengan email terverifikasi diperlukan untuk menyimpan riwayat chat ke akun.");
        }

        if (!firebase.firestore) {
          throw new Error("Firebase Firestore belum dimuat.");
        }

        if (window.FukoriaData.uid && window.FukoriaData.uid !== user.uid) {
          throw new Error("UID Firebase tidak cocok dengan sesi penyimpanan.");
        }

        uid = user.uid;
        db = firebase.firestore();
        return true;
      })
      .catch(function (error) {
        bootPromise = null;
        throw error;
      });

    return bootPromise;
  }

  function ref() {
    if (!db || !uid) throw new Error("Penyimpanan cloud belum siap.");
    return db.collection("users").doc(uid).collection("assistantChats");
  }

  function id() {
    return "c_" + Date.now().toString(36) + "_" +
      Math.random().toString(36).slice(2, 10);
  }

  function clean(messages) {
    var rows = (Array.isArray(messages) ? messages : [])
      .slice(-80)
      .map(function (m) {
        var row = {
          role: m && m.role === "user" ? "user" : "assistant",
          text: String(m && m.text || "").slice(0, 8000)
        };
        var imageId = String(m && m.imageId || "");
        if (row.role === "user" && /^[0-9a-f-]{36}$/i.test(imageId)) {
          row.imageId = imageId;
        }
        return row;
      });

    while (
      rows.length &&
      new TextEncoder().encode(JSON.stringify(rows)).length > 700000
    ) {
      rows.shift();
    }

    return rows;
  }

  function title(messages) {
    var m = (messages || []).find(function (x) {
      return x.role === "user" && x.text;
    });

    return String(m ? m.text : "Percakapan baru")
      .trim()
      .slice(0, 90) || "Percakapan baru";
  }

  async function list() {
    await init();

    // Filter di server, urutkan di klien agar tidak memerlukan composite index.
    var snap = await ref()
      .where("userDeleted", "==", false)
      .get();

    var rows = [];
    snap.forEach(function (d) {
      rows.push(Object.assign({ id: d.id }, d.data()));
    });

    rows.sort(function (a, b) {
      var av = a.updatedAt && a.updatedAt.toMillis ? a.updatedAt.toMillis() : 0;
      var bv = b.updatedAt && b.updatedAt.toMillis ? b.updatedAt.toMillis() : 0;
      return bv - av;
    });
    return rows.slice(0, 50);
  }

  async function create() {
    await init();

    var newId = id();
    var now = firebase.firestore.FieldValue.serverTimestamp();

    await ref().doc(newId).set({
      title: "Percakapan baru",
      customTitle: false,
      messages: [],
      createdAt: now,
      updatedAt: now,
      userDeleted: false
    });

    // ID aktif hanya diganti setelah dokumen berhasil dibuat.
    activeId = newId;
    activeCustomTitle = false;

    return {
      id: newId,
      title: "Percakapan baru",
      messages: []
    };
  }

  async function open(chatId) {
    await init();

    var targetId = String(chatId || "");
    if (!targetId) throw new Error("ID percakapan tidak valid.");

    var d = await ref().doc(targetId).get();

    if (!d.exists || d.data().userDeleted === true) {
      throw new Error("Percakapan tidak ditemukan atau sudah diarsipkan.");
    }

    // Ganti ID aktif setelah data berhasil dibaca dan divalidasi.
    activeId = d.id;
    activeCustomTitle = d.data().customTitle === true;

    return Object.assign({ id: d.id }, d.data());
  }

  async function save(messages, chatId) {
    await init();

    var targetId = String(chatId || "");
    if (!targetId) {
      throw new Error("ID percakapan tujuan penyimpanan tidak tersedia.");
    }

    var safe = clean(messages);
    var payload = {
      messages: safe,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    // Baca status judul dari dokumen tujuan, bukan dari chat yang sedang aktif.
    await db.runTransaction(async function (transaction) {
      var docRef = ref().doc(targetId);
      var snapshot = await transaction.get(docRef);

      if (!snapshot.exists) {
        throw new Error("Percakapan tujuan sudah tidak tersedia.");
      }

      var existing = snapshot.data();

      if (existing.userDeleted === true) {
        throw new Error("Percakapan sudah diarsipkan. Penyimpanan dibatalkan.");
      }

      if (existing.customTitle !== true) {
        payload.title = title(safe);
        payload.customTitle = false;
      }

      transaction.update(docRef, payload);
    });

    return targetId;
  }
  async function remove(chatId) {
    await init();

    var targetId = String(chatId || activeId || "");
    if (!targetId) return false;

    await ref().doc(targetId).update({
      userDeleted: true,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    if (activeId === targetId) {
      activeId = null;
      activeCustomTitle = false;
    }

    return true;
  }
  async function rename(chatId, newTitle) {
    await init();

    var targetId = String(chatId || "");
    var t = String(newTitle || "").trim().slice(0, 90);

    if (!targetId) throw new Error("ID percakapan tidak valid.");
    if (!t) throw new Error("Judul tidak boleh kosong.");

    var docRef = ref().doc(targetId);

    await db.runTransaction(async function (transaction) {
      var snapshot = await transaction.get(docRef);

      if (!snapshot.exists || snapshot.data().userDeleted === true) {
        throw new Error("Percakapan tidak ditemukan atau sudah diarsipkan.");
      }

      transaction.update(docRef, {
        title: t,
        customTitle: true,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    });

    if (activeId === targetId) {
      activeCustomTitle = true;
    }
  }

  window.FukoriaChatStore = {
    ready: init,
    list: list,
    create: create,
    open: open,
    save: save,
    softDelete: remove,
    rename: rename,
    get activeId() {
      return activeId;
    }
  };
})();