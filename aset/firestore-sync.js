// Fukoria Cloud Sync â€” Firebase Auth + Firestore + Tigris melalui Worker.
// Data lokal dipertahankan; antrean offline dan pergantian akun dipisahkan per UID.
(function () {
  "use strict";
  var SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  var STORAGE_API = "https://fukoria-storage-api.nightfriendr.workers.dev";
  var MAX_ACCOUNT_SOUND_BYTES = 4 * 1024 * 1024 * 1024;
  var LOCAL_KEYS = ["fk_day", "fk_dur", "fk_run", "fk_goals", "fk_limit", "fk_vol", "fk_active", "fk_tasks", "fk_wellness", "fk_history", "fk_settings", "fk_profile", "fk_brain_analysis", "fk_reminders", "fk_onboarding_draft"];
  var db = null, uid = null, remoteReady = false, activating = null, authGeneration = 0;
  var listeners = [], writeTimers = {}, flushingData = false, flushingSessions = false;
  var queuePrefix = "fk_sync_queue_", sessionPrefix = "fk_focus_queue_";

  function sdkReady() { return !!(window.firebase && firebase.firestore); }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (sdkReady()) return resolve();
      var existing = [].some.call(document.scripts, function (s) { return s.src === src; });
      if (existing) {
        var check = setInterval(function () { if (sdkReady()) { clearInterval(check); resolve(); } }, 50);
        setTimeout(function () { clearInterval(check); reject(new Error("Firebase SDK timeout: " + src)); }, 15000);
        return;
      }
      var s = document.createElement("script"); s.src = src; s.async = false;
      s.onload = function () { sdkReady() ? resolve() : reject(new Error("SDK Firestore tidak tersedia")); };
      s.onerror = function () { reject(new Error("Gagal memuat " + src)); };
      document.head.appendChild(s);
    });
  }
  function rawGet(key) { try { var v = localStorage.getItem(key); return v === null ? undefined : JSON.parse(v); } catch (_) { return undefined; } }
  function rawSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } }
  function rawRemove(key) { try { localStorage.removeItem(key); } catch (_) {} }
  function userRef(targetUid) { return db.collection("users").doc(targetUid || uid); }
  function soundscapeRef() { return userRef().collection("soundscapes"); }
  function isOwnerReady() { return !!(uid && db && remoteReady); }
  function stopListeners() { listeners.forEach(function (off) { try { off(); } catch (_) {} }); listeners = []; }
  function localDataKeys(userId) { return LOCAL_KEYS.concat(["fk_prof_" + userId]); }
  function queueKey(userId) { return queuePrefix + userId; }
  function sessionKey(userId) { return sessionPrefix + userId; }
  function profileQueueKey(userId) { return "fk_profile_queue_" + userId; }
  function readObject(key) { var v = rawGet(key); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }

  function migrateLocal(uidNow, remoteDocs) {
    var ownerKey = "fk_data_owner_uid", previous = null, guestMarker = false;
    try { previous = localStorage.getItem(ownerKey); guestMarker = localStorage.getItem("fk_guest_data") === "1"; } catch (_) {}
    var keys = localDataKeys(uidNow), carry = {};
    var mayCarry = guestMarker || !previous || previous === uidNow;
    if (mayCarry) keys.forEach(function (key) { var value = rawGet(key); if (value !== undefined) carry[key] = value; });
    var jobs = [];
    Object.keys(carry).forEach(function (key) {
      if (!Object.prototype.hasOwnProperty.call(remoteDocs, key)) {
        jobs.push(userRef(uidNow).collection("appData").doc(key).set({ value: carry[key], updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }));
      }
    });
    return Promise.all(jobs).then(function () {
      if (!mayCarry && previous && previous !== uidNow) LOCAL_KEYS.forEach(rawRemove);
      Object.keys(remoteDocs).forEach(function (key) { rawSet(key, remoteDocs[key]); });
      try {
        localStorage.setItem(ownerKey, uidNow);
        if (guestMarker) {
          var guestSession = localStorage.getItem("fk_guest_data_session") || "";
          localStorage.setItem("fk_guest_audio_migration_session", guestSession);
          if (guestSession) {
            var guestQueueKey = sessionKey("guest:" + guestSession);
            var guestSessions = rawGet(guestQueueKey), accountSessions = rawGet(sessionKey(uidNow));
            if (Array.isArray(guestSessions) && guestSessions.length) {
              if (!Array.isArray(accountSessions)) accountSessions = [];
              var known = {}; accountSessions.forEach(function (item) { known[item.id] = true; });
              guestSessions.forEach(function (item) { if (!known[item.id]) accountSessions.push(item); });
              rawSet(sessionKey(uidNow), accountSessions.slice(-500));
              rawRemove(guestQueueKey);
            }
          }
          localStorage.removeItem("fk_guest_data");
          localStorage.removeItem("fk_guest_data_session");
          localStorage.removeItem("fk_guest_session");
        }
      } catch (_) {}
    });
  }

  function enqueueData(storageKey, value) {
    if (!uid) return;
    var queue = readObject(queueKey(uid)); queue[storageKey] = { value: value, at: Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 9) };
    rawSet(queueKey(uid), queue);
    if (remoteReady) scheduleFlush(storageKey);
  }
  function scheduleFlush(key) {
    if (writeTimers[key]) clearTimeout(writeTimers[key]);
    writeTimers[key] = setTimeout(function () { delete writeTimers[key]; flushDataQueue(); }, 200);
  }
  function flushDataQueue() {
    if (!isOwnerReady() || flushingData || !navigator.onLine) return Promise.resolve(false);
    var targetUid = uid, queue = readObject(queueKey(targetUid)), keys = Object.keys(queue);
    if (!keys.length) return Promise.resolve(true);
    flushingData = true;
    return keys.reduce(function (chain, key) {
      return chain.then(function () {
        if (uid !== targetUid || !remoteReady) return;
        var item = queue[key];
        return userRef(targetUid).collection("appData").doc(key).set({ value: item.value, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true })
          .then(function () {
            var latest = readObject(queueKey(targetUid));
            if (latest[key] && latest[key].at === item.at) { delete latest[key]; rawSet(queueKey(targetUid), latest); }
          });
      });
    }, Promise.resolve()).then(function () { flushingData = false; return true; }, function (err) {
      flushingData = false; console.warn("Antrean sinkronisasi Fukoria ditahan sampai koneksi pulih:", err); return false;
    });
  }

  function sessionPayload(session) {
    return {
      startedAt: firebase.firestore.Timestamp.fromMillis(Number(session.startedAt) || Date.now()),
      endedAt: firebase.firestore.Timestamp.fromMillis(Number(session.endedAt) || Date.now()),
      plannedSeconds: Math.max(0, Number(session.plannedSeconds) || 0),
      focusedSeconds: Math.max(0, Number(session.focusedSeconds) || 0),
      completed: !!session.completed,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
  }
  function flushSessionQueue() {
    if (!isOwnerReady() || flushingSessions || !navigator.onLine) return Promise.resolve(false);
    var targetUid = uid, queue = rawGet(sessionKey(targetUid));
    if (!Array.isArray(queue) || !queue.length) return Promise.resolve(true);
    flushingSessions = true;
    return queue.reduce(function (chain, item) {
      return chain.then(function () {
        if (uid !== targetUid || !remoteReady) return;
        return userRef(targetUid).collection("focusSessions").doc(item.id).set(sessionPayload(item), { merge: true }).then(function () {
          var latest = rawGet(sessionKey(targetUid));
          if (Array.isArray(latest)) rawSet(sessionKey(targetUid), latest.filter(function (x) { return x.id !== item.id; }));
        });
      });
    }, Promise.resolve()).then(function () { flushingSessions = false; return true; }, function (err) {
      flushingSessions = false; console.warn("Antrean riwayat fokus menunggu koneksi:", err); return false;
    });
  }
  function flushProfileQueue() {
    if (!isOwnerReady() || !navigator.onLine) return Promise.resolve(false);
    var targetUid = uid, queued = rawGet(profileQueueKey(targetUid));
    if (!queued || !queued.patch) return Promise.resolve(true);
    return userRef(targetUid).set(Object.assign({}, queued.patch, { updatedAt: firebase.firestore.FieldValue.serverTimestamp() }), { merge: true }).then(function () {
      var latest = rawGet(profileQueueKey(targetUid));
      if (latest && latest.at === queued.at) rawRemove(profileQueueKey(targetUid));
      return true;
    }).catch(function (err) { console.warn("Antrean profil menunggu koneksi:", err); return false; });
  }
  function flushAll() { return Promise.all([flushDataQueue(), flushSessionQueue(), flushProfileQueue()]); }

  function attachListeners(targetUid) {
    var appRef = userRef(targetUid).collection("appData");
    listeners.push(appRef.onSnapshot(function (snap) {
      snap.docChanges().forEach(function (change) {
        var key = change.doc.id, data = change.doc.data();
        if (change.type === "removed") { rawRemove(key); return; }
        if (!data || !Object.prototype.hasOwnProperty.call(data, "value")) return;
        var before = rawGet(key), next = data.value;
        if (JSON.stringify(before) !== JSON.stringify(next)) {
          rawSet(key, next);
          window.dispatchEvent(new CustomEvent("fukoria:cloudchange", { detail: { key: key } }));
        }
      });
    }, function (err) { console.warn("Fukoria Cloud Sync listener:", err); }));
    listeners.push(userRef(targetUid).collection("soundscapes").onSnapshot(function () {
      window.dispatchEvent(new CustomEvent("fukoria:soundscapeschange"));
    }, function (err) { console.warn("Fukoria Soundscape listener:", err); }));
  }

  function activateUser(user) {
    if (!user || !user.uid || user.emailVerified !== true) return Promise.resolve(false);
    if (uid === user.uid && remoteReady) return Promise.resolve(true);
    if (activating && uid === user.uid) return activating;
    stopListeners(); remoteReady = false; uid = user.uid;
    var generation = ++authGeneration;
    activating = loadScript(SDK + "firebase-firestore-compat.js").then(function () {
      if (!window.firebase || !window.FUKORIA_FIREBASE) throw new Error("Konfigurasi Firebase tidak tersedia");
      if (!firebase.apps.length) firebase.initializeApp(window.FUKORIA_FIREBASE);
      db = firebase.firestore();
      var ref = userRef(user.uid), profile = { email: user.email || "", emailVerified: true, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
      if (user.displayName) profile.displayName = user.displayName;
      return ref.set(profile, { merge: true }).then(function () { return ref.collection("appData").get(); }).then(function (snap) {
        var remote = {};
        snap.forEach(function (doc) { var d = doc.data(); if (d && Object.prototype.hasOwnProperty.call(d, "value")) remote[doc.id] = d.value; });
        return migrateLocal(user.uid, remote);
      }).then(function () {
        if (uid !== user.uid || generation !== authGeneration) return false;
        remoteReady = true; attachListeners(user.uid); flushAll(); return true;
      });
    }).catch(function (err) {
      if (uid === user.uid && generation === authGeneration) remoteReady = false;
      console.warn("Fukoria Cloud Sync belum tersambung; antrean lokal tetap disimpan:", err);
      return false;
    }).then(function (result) { if (generation === authGeneration) activating = null; return result; });
    return activating;
  }

  function handleAuthChange(user) {
    if (user && user.emailVerified === true) { activateUser(user); return; }
    if (uid) {
      var oldUid = uid;
      authGeneration++;
      stopListeners(); remoteReady = false; uid = null; activating = null;
      // Jangan biarkan cache akun sebelumnya terlihat pada layar login/tamu.
      LOCAL_KEYS.forEach(rawRemove); rawRemove("fk_prof_" + oldUid);
    }
  }
  function boot() {
    var authReady = window.FukoriaAuth && window.FukoriaAuth.ready ? window.FukoriaAuth.ready : Promise.resolve(null);
    return authReady.then(function () {
      if (!window.firebase || !firebase.auth) return false;
      firebase.auth().onAuthStateChanged(handleAuthChange);
      var current = firebase.auth().currentUser;
      if (current && current.emailVerified) return activateUser(current);
      return false;
    }).catch(function (err) { console.warn("Fukoria Cloud Sync tidak aktif:", err); return false; });
  }

  function save(key, value) {
    var storageKey = "fk_" + key;
    rawSet(storageKey, value);
    if (uid) enqueueData(storageKey, value);
  }
  function load(key, fallback) { var v = rawGet("fk_" + key); return v === undefined ? fallback : v; }
  function refreshData(keys) {
    if (!isOwnerReady() || !navigator.onLine) return Promise.resolve(false);

    var targetUid = uid;
    var generation = authGeneration;
    var allowed = ["fk_history", "fk_wellness", "fk_day", "fk_limit"];
    var requested = Array.isArray(keys) ? keys : [];

    var selected = requested.map(function (key) {
      key = String(key || "");
      return key.indexOf("fk_") === 0 ? key : "fk_" + key;
    }).filter(function (key, index, list) {
      return allowed.indexOf(key) !== -1 && list.indexOf(key) === index;
    });

    if (!selected.length) return Promise.resolve(false);

    var collection = userRef(targetUid).collection("appData");

    return Promise.all(selected.map(function (key) {
      return collection.doc(key).get({ source: "server" }).then(function (snap) {
        if (uid !== targetUid || generation !== authGeneration) {
          throw new Error("Akun berubah saat pembaruan Insight berlangsung.");
        }

        if (!snap.exists) return { key: key, exists: false };

        var data = snap.data();
        if (!data || !Object.prototype.hasOwnProperty.call(data, "value")) {
          return { key: key, exists: false };
        }

        return { key: key, exists: true, value: data.value };
      });
    })).then(function (results) {
      if (uid !== targetUid || generation !== authGeneration) return false;

      results.forEach(function (item) {
        if (!item.exists) return;

        var before = rawGet(item.key);
        if (JSON.stringify(before) !== JSON.stringify(item.value)) {
          rawSet(item.key, item.value);
          window.dispatchEvent(new CustomEvent("fukoria:cloudchange", {
            detail: { key: item.key }
          }));
        }
      });

      return true;
    });
  }
  function recordFocusSession(session) {
    var targetUid = uid || (window.firebase && firebase.auth && firebase.auth().currentUser && firebase.auth().currentUser.uid);
    if (!targetUid) {
      try {
        if (localStorage.getItem("fk_guest") === "1") {
          var guestSession = localStorage.getItem("fk_guest_session");
          if (guestSession) targetUid = "guest:" + guestSession;
        }
      } catch (_) {}
    }
    if (!targetUid || !session) return Promise.resolve(false);
    var queue = rawGet(sessionKey(targetUid)); if (!Array.isArray(queue)) queue = [];
    var id = "fs_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
    queue.push({ id: id, startedAt: Number(session.startedAt) || Date.now(), endedAt: Number(session.endedAt) || Date.now(), plannedSeconds: Number(session.plannedSeconds) || 0, focusedSeconds: Number(session.focusedSeconds) || 0, completed: !!session.completed });
    if (queue.length > 500) queue = queue.slice(-500);
    rawSet(sessionKey(targetUid), queue);
    if (remoteReady && targetUid === uid) flushSessionQueue();
    return Promise.resolve(true);
  }
  function listFocusSessions(limit) {
    if (!isOwnerReady()) return Promise.resolve([]);
    return userRef().collection("focusSessions").orderBy("endedAt", "desc").limit(Math.min(200, Math.max(1, Number(limit) || 100))).get().then(function (snap) {
      var rows = []; snap.forEach(function (doc) { rows.push(Object.assign({ id: doc.id }, doc.data())); }); return rows;
    });
  }
  function updateProfile(data) {
    if (!uid) return Promise.resolve(false);
    var patch = {};
    if (data && typeof data.displayName === "string") patch.displayName = data.displayName.slice(0, 60);
    if (data && typeof data.photoURL === "string") patch.photoURL = data.photoURL.slice(0, 2048);
    if (!Object.keys(patch).length) return Promise.resolve(false);
    rawSet(profileQueueKey(uid), { patch: patch, at: Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 9) });
    return flushProfileQueue();
  }

  function apiRequest(path, options) {
    var current = firebase.auth().currentUser;
    if (!current) return Promise.reject(new Error("Login dengan akun terverifikasi diperlukan."));
    return current.getIdToken().then(function (token) {
      var headers = Object.assign({}, options && options.headers || {}, { "Authorization": "Bearer " + token });
      return fetch(STORAGE_API + path, Object.assign({}, options || {}, { headers: headers }));
    }).then(function (response) {
      return response.text().then(function (body) {
        var data = {}; try { data = body ? JSON.parse(body) : {}; } catch (_) { data = { error: body }; }
        if (!response.ok) throw new Error(data.error || ("Storage API gagal (" + response.status + ")."));
        return data;
      });
    });
  }
  function apiBinaryRequest(path) {
    var current = firebase.auth().currentUser;
    if (!current) return Promise.reject(new Error("Login dengan akun terverifikasi diperlukan."));
    return current.getIdToken().then(function (token) {
      return fetch(STORAGE_API + path, { method: "GET", headers: { "Authorization": "Bearer " + token } });
    }).then(function (response) {
      if (!response.ok) return response.text().then(function (body) { throw new Error(body || ("Unduhan gagal (" + response.status + ").")); });
      return response.blob();
    });
  }
  function listSoundscapes() {
    if (!isOwnerReady()) return Promise.resolve([]);
    return soundscapeRef().get().then(function (snap) {
      var rows = []; snap.forEach(function (doc) { rows.push(Object.assign({ id: doc.id }, doc.data())); }); return rows;
    });
  }
  function uploadSoundscape(name, blob, contentType) {
    if (!isOwnerReady()) return Promise.reject(new Error("Login dengan akun terverifikasi diperlukan untuk sinkronisasi lagu."));
    if (!blob || !blob.size || blob.size > 80 * 1024 * 1024) return Promise.reject(new Error("Ukuran file tidak valid (maksimal 80 MB)."));
    contentType = String(contentType || "").toLowerCase();
    if (!/^audio\/[a-z0-9.+-]+$|^video\/mp4$/.test(contentType)) return Promise.reject(new Error("Tipe audio tidak didukung."));
    return listSoundscapes().then(function (existing) {
      var used = existing.reduce(function (total, row) { return total + Math.max(0, Number(row.size) || 0); }, 0);
      if (used + blob.size > MAX_ACCOUNT_SOUND_BYTES) throw new Error("Batas penyimpanan Fukoria 4 GB per akun tercapai.");
      return apiRequest("/v1/soundscapes/upload", {
        method: "POST",
        headers: { "Content-Type": contentType, "X-File-Name": encodeURIComponent(String(name).trim().slice(0, 40)), "X-File-Size": String(blob.size) },
        body: blob
      }).then(function (ticket) {
        if (!ticket.id || !ticket.storagePath || ticket.size !== blob.size) throw new Error("Worker tidak mengembalikan metadata upload yang valid.");
        var remoteDoc = soundscapeRef().doc(ticket.id);
        var data = { name: String(name).trim().slice(0, 40), contentType: contentType, size: blob.size, storagePath: ticket.storagePath,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(), updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
        return remoteDoc.set(data).then(function () { return Object.assign({ id: ticket.id }, data); }).catch(function (err) {
          return apiRequest("/v1/soundscapes/" + encodeURIComponent(ticket.id), { method: "DELETE" }).catch(function () {}).then(function () { throw err; });
        });
      });
    });
  }
  function getSoundscapeUrl(path) {
    if (!isOwnerReady()) return Promise.reject(new Error("Akun belum tersambung ke cloud."));
    var prefix = "users/" + uid + "/soundscape/";
    if (typeof path !== "string" || path.indexOf(prefix) !== 0) return Promise.reject(new Error("Lokasi file tidak valid."));
    var id = path.slice(prefix.length);
    if (!/^[0-9a-f-]{36}$/i.test(id)) return Promise.reject(new Error("ID file tidak valid."));
    // URL Worker bertoken singkat; Worker mem-proxy stream agar file besar tidak ditampung utuh di RAM WebView.
    return apiRequest("/v1/soundscapes/" + encodeURIComponent(id) + "/download-url", { method: "GET" }).then(function (data) {
      if (!data.url) throw new Error("Worker tidak mengembalikan URL pemutaran.");
      return data.url;
    });
  }
  function deleteSoundscape(id, path) {
    if (!isOwnerReady()) return Promise.reject(new Error("Akun belum tersambung ke cloud."));
    var prefix = "users/" + uid + "/soundscape/";
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id) || typeof path !== "string" || path !== prefix + id) return Promise.reject(new Error("Data lagu tidak valid."));
    return apiRequest("/v1/soundscapes/" + encodeURIComponent(id), { method: "DELETE" }).then(function () { return soundscapeRef().doc(id).delete(); });
  }

  function uploadAssistantAttachment(blob) {
    if (!isOwnerReady()) {
      return Promise.reject(new Error("Login dengan akun terverifikasi diperlukan untuk menyimpan grafik."));
    }
    if (!blob || blob.type !== "image/jpeg" || !Number.isSafeInteger(blob.size) ||
        blob.size <= 0 || blob.size > 2 * 1024 * 1024) {
      return Promise.reject(new Error("Lampiran harus JPEG dengan ukuran maksimal 2 MB."));
    }

    return apiRequest("/v1/assistant-attachments/upload", {
      method: "POST",
      headers: {
        "Content-Type": "image/jpeg",
        "X-File-Size": String(blob.size)
      },
      body: blob
    }).then(function (ticket) {
      if (!ticket || !/^[0-9a-f-]{36}$/i.test(String(ticket.id || "")) ||
          ticket.contentType !== "image/jpeg" || ticket.size !== blob.size) {
        throw new Error("Metadata lampiran dari Worker tidak valid.");
      }
      return {
        id: String(ticket.id),
        contentType: "image/jpeg",
        size: blob.size
      };
    });
  }

  function getAssistantAttachmentUrl(id) {
    if (!isOwnerReady()) {
      return Promise.reject(new Error("Akun belum tersambung ke cloud."));
    }
    id = String(id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return Promise.reject(new Error("ID lampiran tidak valid."));
    }
    return apiRequest(
      "/v1/assistant-attachments/" + encodeURIComponent(id) + "/download-url",
      { method: "GET" }
    ).then(function (data) {
      if (!data || typeof data.url !== "string" || !/^https:\/\//i.test(data.url)) {
        throw new Error("Worker tidak mengembalikan URL lampiran yang valid.");
      }
      return data.url;
    });
  }
  function reconnect() {
    var current = window.firebase && firebase.auth && firebase.auth().currentUser;
    if (current && current.emailVerified && !remoteReady) activateUser(current);
    else flushAll();
  }
  window.addEventListener("online", reconnect);
  window.addEventListener("focus", reconnect);
  window.FukoriaData = {
    ready: boot(), load: load, save: save, refresh: refreshData, recordFocusSession: recordFocusSession,
    listFocusSessions: listFocusSessions, updateProfile: updateProfile,
    listSoundscapes: listSoundscapes, uploadSoundscape: uploadSoundscape,
    getSoundscapeUrl: getSoundscapeUrl, deleteSoundscape: deleteSoundscape,
    uploadAssistantAttachment: uploadAssistantAttachment,
    getAssistantAttachmentUrl: getAssistantAttachmentUrl,
    flush: flushAll,
    get uid() { return uid; }, get synced() { return !!(uid && db && remoteReady); }
  };
})();
