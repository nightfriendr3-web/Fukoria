(() => {
  "use strict";

  const API = "https://fukoria-admin-api.nightfriendr.workers.dev";
  const $ = id => document.getElementById(id);

  let auth;
  let currentPage = 1;
  let selectedUid = "";

  function showError(id, message) {
    const el = $(id);
    if (!el) return;
    el.textContent = message || "";
    el.hidden = !message;
  }

  function state(message, isError = false) {
    const el = $("users-state");
    if (!el) return;
    el.textContent = message || "";
    el.hidden = !message;
    el.dataset.error = isError ? "true" : "false";
  }

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = String(text);
    return el;
  }

  async function api(path) {
    const user = auth.currentUser;

    if (!user) throw new Error("Sesi login Firebase tidak tersedia.");

    const token = await user.getIdToken(true);

    const response = await fetch(API + path, {
      method: "GET",
      headers: {
        Authorization: "Bearer " + token
      },
      cache: "no-store"
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Permintaan API gagal.");
    }

    return data;
  }

  function showLogin(message = "") {
    $("login-view").hidden = false;
    $("app-shell").hidden = true;
    showError("login-error", message);
  }

  function showApp() {
    $("login-view").hidden = true;
    $("app-shell").hidden = false;
  }

  async function verifySession() {
    await api("/api/admin/session");
    showApp();
    currentPage = 1;
    await loadUsers();
  }

  async function loadUsers() {
    state("Memuat pengguna...");
    $("users-table-wrap").hidden = true;

    const search = $("search-input").value.trim();
    const sort = $("sort-select").value;

    const params = new URLSearchParams({
      search,
      sort,
      page: String(currentPage),
      pageSize: "20"
    });

    const data = await api("/api/admin/users?" + params.toString());

    const authStatus = String(data.authLookupStatus || "unavailable");
    let authStatusMessage = "";

    if (authStatus === "incomplete") {
      authStatusMessage =
        "Pemeriksaan Firebase Auth belum lengkap. Sebagian informasi akun mungkin tidak tersedia.";
    } else if (authStatus === "fallback_firestore_only") {
      authStatusMessage =
        "Firebase Auth tidak dapat diperiksa. Daftar saat ini hanya menggunakan data Firestore.";
    } else if (authStatus === "unavailable") {
      authStatusMessage =
        "Status pemeriksaan Firebase Auth tidak tersedia.";
    } else if (authStatus.startsWith("denied_")) {
      authStatusMessage =
        "Akses pemeriksaan Firebase Auth ditolak. Sebagian informasi akun mungkin tidak tersedia.";
    } else if (authStatus !== "ok") {
      authStatusMessage =
        "Pemeriksaan Firebase Auth mengalami kendala. Status: " + authStatus;
    }

    const body = $("users-tbody");
    body.replaceChildren();

    $("users-count").textContent =
      `${data.filteredTotal} pengguna ditemukan`;

    if (!data.users.length) {
      state(authStatusMessage || "Belum ada pengguna yang cocok dengan pencarian.", Boolean(authStatusMessage));
      return;
    }

    for (const user of data.users) {
      const tr = document.createElement("tr");

      const name = node("td", "", user.displayName || "Tanpa nama");
      const uid = node("td", "", user.uid);
      const created = node(
        "td",
        "",
        user.createdAt
          ? new Date(user.createdAt).toLocaleString("id-ID")
          : "Tidak tersedia"
      );

      const action = node("td", "col-action");
      const button = node("button", "btn-secondary", "Lihat Detail");

      button.type = "button";
      button.addEventListener("click", () => loadDetail(user.uid));

      action.append(button);
      tr.append(name, uid, created, action);
      body.append(tr);
    }

    $("users-table-wrap").hidden = false;
    state(authStatusMessage, Boolean(authStatusMessage));

    renderPagination(data);
  }

  function renderPagination(data) {
    const container = $("users-pagination");
    container.replaceChildren();

    container.hidden = data.totalPages <= 1;

    const previous = node("button", "btn-secondary", "Sebelumnya");
    previous.type = "button";
    previous.disabled = data.page <= 1;

    previous.addEventListener("click", async () => {
      currentPage--;
      await loadUsers().catch(error => state(error.message, true));
    });

    const label = node(
      "span",
      "",
      `Halaman ${data.page} dari ${data.totalPages}`
    );

    const next = node("button", "btn-secondary", "Berikutnya");
    next.type = "button";
    next.disabled = data.page >= data.totalPages;

    next.addEventListener("click", async () => {
      currentPage++;
      await loadUsers().catch(error => state(error.message, true));
    });

    container.append(previous, label, next);


  }

  function renderChats(archive) {
    const sections = archive?.sections || {};
    const other = sections.I_otherData || {};
    const chats = Array.isArray(other.assistantChats)
      ? other.assistantChats
      : [];

    const container = $("detail-body");

    if (!chats.length) {
      container.append(
        node("p", "empty-note", "Tidak ada arsip percakapan yang ditemukan.")
      );
      return;
    }

    chats.sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    );

    for (const chat of chats) {
      const card = node(
        "article",
        "chat-card" + (chat.userDeleted ? " archived" : "")
      );

      const head = node("div", "chat-head");
      head.append(node("strong", "", chat.title || "Percakapan"));

      if (chat.userDeleted === true) {
        head.append(node("span", "tag", "DIARSIPKAN PENGGUNA"));
      }

      card.append(head);

      card.append(node(
        "p",
        "muted",
        `ID: ${chat.id || "-"} · ${(chat.messages || []).length} pesan`
      ));

      for (const message of chat.messages || []) {
        const item = node(
          "div",
          "chat-msg" + (message.role === "user" ? " user" : "")
        );

        item.append(
          node(
            "div",
            "chat-role",
            message.role === "user" ? "PENGGUNA" : "ASSISTANT"
          ),
          node("div", "", message.text || "")
        );

        card.append(item);
      }

      container.append(card);
    }
  }

  function label(k) {
    const map = { fullName: "Nama", displayName: "Nama", nickname: "Nama panggilan", age: "Umur", identity: "Identitas", activityStatus: "Status aktivitas", education: "Pendidikan", work: "Pekerjaan", goals: "Tujuan", challenges: "Hambatan", learning: "Belajar", personality: "Kepribadian", restPreference: "Preferensi istirahat", routine: "Rutinitas", productiveTime: "Jam aktif", freeTime: "Waktu luang", accountStatus: "Status akun", completed: "Selesai", completedAt: "Selesai pada", createdAt: "Dibuat", updatedAt: "Diperbarui", startedAt: "Mulai", endedAt: "Berakhir", at: "Waktu", text: "Isi", items: "Daftar tugas", totalCount: "Jumlah tugas", completedCount: "Tugas selesai", pendingCount: "Tugas belum selesai", reminders: "Pengingat", scheduledTasks: "Tugas terjadwal", focusSessions: "Sesi fokus", checkins: "Check-in", breaks: "Jeda", settings: "Pengaturan", soundscapes: "Lagu", dailyScreenLimitHours: "Batas layar harian (jam)" };
    return map[k] || String(k).replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase());
  }

  function isEmpty(v) {
    return v === undefined || v === null || v === "" || (typeof v === "object" && !Object.keys(v).length);
  }

  function valueNode(key, v) {
    if (isEmpty(v)) return node("span", "muted", "Belum tersedia");
    if (typeof v === "boolean") return node("span", "", v ? "Ya" : "Tidak");
    if (Array.isArray(v)) {
      if (v.every(x => x === null || typeof x !== "object")) return node("span", "", v.join(", "));
      const box = node("details");
      box.append(node("summary", "", v.length + " entri"));
      v.forEach((item, i) => box.append(node("h4", "", "Entri " + (i + 1)), valueNode(key, item)));
      return box;
    }
    if (typeof v === "object") return infoTable(v);
    const isTime = /(At|AtIso|^at)$/.test(key);
    if (isTime && (v > 1e11 || /^\d{4}-\d\d-\d\dT/.test(v))) return node("span", "", new Date(v).toLocaleString("id-ID"));
    return node("span", "", v);
  }

  function infoTable(obj) {
    const table = node("table", "info-table");
    const head = table.createTHead().insertRow();
    head.append(node("th", "", "Informasi"), node("th", "", "Data"));
    const body = table.createTBody();
    for (const [k, v] of Object.entries(obj)) {
      const row = body.insertRow();
      row.append(node("th", "", label(k)));
      row.insertCell().append(valueNode(k, v));
    }
    return table;
  }

  function renderArchive(data) {
    const s = data.sections || {};
    const other = s.I_otherData || {};
    const box = $("detail-body");
    const keys = other.allAppDataKeys || [];
    box.append(node("p", "muted", keys.length
      ? "Dokumen data aplikasi yang ditemukan: " + keys.join(", ")
      : "Tidak ada dokumen appData untuk pengguna ini. Data aplikasinya belum tersimpan di Firestore."));
    const add = (title, value) => box.append(node("h3", "", title), isEmpty(value) ? node("p", "muted", "Belum tersedia") : infoTable(value));
    const user = data.user || {};
    add("Akun", { displayName: user.displayName, email: user.email, emailVerified: user.emailVerified, createdAt: user.createdAt, lastLoginAt: user.lastLoginAt, providers: user.providers });
    add("Profil dan identitas", s.A_profile);
    add("Onboarding dan preferensi pengguna", s.B_onboarding);
    add("Jadwal dan pengingat", s.C_schedules);
    add("Tugas dan aktivitas", s.D_tasksAndActivities);
    add("Riwayat fokus dan sesi", s.E_focusAndSessions);
    add("Check-in, jeda, dan wellness", s.F_breaksAndWellness);
    add("Riwayat Insight", s.G_insight);
    add("Pengaturan dan soundscape", s.H_preferencesAndSettings);
    box.append(node("h3", "", "Riwayat percakapan AI"));
    renderChats(data);
    add("Data aplikasi lainnya", { dataTakDikenal: other.unknownAppData, koleksiTambahan: other.extraSubcollections, fieldAkunTambahan: other.unknownRootFields });
  }


  async function loadDetail(uid) {
    selectedUid = uid;

    $("users-view").hidden = true;
    $("detail-view").hidden = false;
    $("detail-body").hidden = false;
    $("detail-body").replaceChildren();

    $("detail-state").textContent = "Memuat detail dan arsip...";
    $("detail-state").hidden = false;

    try {
      const data = await api(
        "/api/admin/users/" + encodeURIComponent(uid)
      );

      $("detail-state").hidden = true;

      const user = data.user || {};
      const truncatedCollections =
        data.archiveMeta?.truncatedSubcollections;

      if (
        Array.isArray(truncatedCollections) &&
        truncatedCollections.length > 0
      ) {
        $("detail-body").append(
          node(
            "p",
            "muted",
            "Peringatan: arsip pada beberapa subkoleksi dibatasi maksimal 1.000 dokumen. Subkoleksi: " +
              truncatedCollections.join(", ")
          )
        );
      }

      $("detail-body").append(
        node("h2", "", user.displayName || user.email || uid),
        node("p", "muted", `UID: ${uid}`)
      );

      renderArchive(data);

    } catch (error) {
      $("detail-state").textContent = error.message;
      $("detail-state").hidden = false;
    }
  }

  function backToUsers() {
    selectedUid = "";
    $("detail-view").hidden = true;
    $("users-view").hidden = false;
  }

  async function login(event) {
    event.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;

    if (!email || !password) {
      showError("login-error", "Email dan kata sandi harus diisi.");
      return;
    }

    const button = $("login-submit");
    button.disabled = true;
    button.textContent = "Memverifikasi...";

    try {
      const credential = await auth.signInWithEmailAndPassword(
        email,
        password
      );

      await credential.user.reload();

      if (!credential.user.emailVerified) {
        await auth.signOut();
        throw new Error(
          "Email belum diverifikasi. Verifikasi email terlebih dahulu."
        );
      }

      await credential.user.getIdToken(true);
      // onAuthStateChanged menangani verifikasi sesi dan pemuatan daftar.

    } catch (error) {
      showLogin(error.message || "Login gagal.");
    } finally {
      button.disabled = false;
      button.textContent = "Masuk ke Panel Admin";
    }
  }

  async function logout() {
    try {
      await auth.signOut();
    } finally {
      showLogin();
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!window.FUKORIA_FIREBASE || !window.firebase) {
      showLogin("Konfigurasi Firebase tidak ditemukan.");
      return;
    }

    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(window.FUKORIA_FIREBASE);
      }

      auth = firebase.auth();

    } catch (error) {
      showLogin("Firebase gagal diinisialisasi: " + error.message);
      return;
    }

    $("login-form").addEventListener("submit", login);

    $("logout-btn").addEventListener("click", logout);
    $("mobile-logout-btn").addEventListener("click", logout);

    $("refresh-users").addEventListener("click", () => {
      loadUsers().catch(error => state(error.message, true));
    });

    $("search-input").addEventListener("input", () => {
      currentPage = 1;
      loadUsers().catch(error => state(error.message, true));
    });

    $("sort-select").addEventListener("change", () => {
      currentPage = 1;
      loadUsers().catch(error => state(error.message, true));
    });

    $("clear-search").addEventListener("click", () => {
      $("search-input").value = "";
      currentPage = 1;
      loadUsers().catch(error => state(error.message, true));
    });

    $("back-to-users").addEventListener("click", backToUsers);

    $("refresh-detail").addEventListener("click", () => {
      if (selectedUid) loadDetail(selectedUid);
    });

    auth.onAuthStateChanged(async user => {
      if (!user) {
        showLogin();
        return;
      }

      try {
        await verifySession();
      } catch (error) {
        await auth.signOut();
        showLogin(error.message);
      }
    });
  });
})();