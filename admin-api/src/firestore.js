import { base64urlEncode } from "./auth.js";

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const FIRESTORE_BASE = "https://firestore.googleapis.com/v1";
const IDENTITY_BASE = "https://identitytoolkit.googleapis.com/v1";

const KNOWN_SUBCOLLECTIONS = ["appData", "focusSessions", "soundscapes", "assistantChats"];
const KNOWN_ROOT_FIELDS = new Set([
  "email", "emailVerified", "displayName", "fullName", "name", "photoURL", "updatedAt", "createdAt"
]);
const KNOWN_APPDATA_KEYS = new Set([
  "fk_day", "fk_dur", "fk_run", "fk_goals", "fk_limit", "fk_vol", "fk_active",
  "fk_tasks", "fk_wellness", "fk_history", "fk_settings", "fk_profile",
  "fk_brain_analysis", "fk_reminders", "fk_onboarding_draft",
  "profile", "tasks", "wellness", "history", "settings", "reminders", "goals", "limit", "day"
]);

const tokenCache = new Map();

async function fetchWithRetry(fetchImpl, url, options = {}, maxAttempts = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetchImpl(url, options);

      if (
        response.status !== 429 &&
        response.status < 500
      ) {
        return response;
      }

      lastError = new Error(`HTTP_${response.status}`);

      if (attempt < maxAttempts) {
        const retryAfter = Number(response.headers.get("retry-after"));
        const delay = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 5000)
          : 250 * Math.pow(2, attempt - 1);

        await new Promise(resolve => setTimeout(resolve, delay));
      }
    } catch (error) {
      lastError = error;

      if (attempt < maxAttempts) {
        await new Promise(resolve =>
          setTimeout(resolve, 250 * Math.pow(2, attempt - 1))
        );
      }
    }
  }

  throw lastError || new Error("NETWORK_REQUEST_FAILED");
}

export function clearTokenCache() {
  tokenCache.clear();
}

function normalizePem(pem) {
  return String(pem || "").replace(/\\n/g, "\n").trim();
}

function pemToDerBytes(pem) {
  const clean = normalizePem(pem)
    .replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function getGoogleAccessToken(env, scope, fetchImpl = fetch) {
  const email = env && env.SERVICE_ACCOUNT_EMAIL;
  const privateKey = env && env.SERVICE_ACCOUNT_PRIVATE_KEY;
  if (!email || !privateKey) {
    throw new Error("SERVICE_ACCOUNT_UNCONFIGURED");
  }

  const cacheKey = `${email}:${scope}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt - 60000) {
    return cached.token;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64urlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64urlEncode(JSON.stringify({
    iss: email,
    scope,
    aud: TOKEN_ENDPOINT,
    iat: now,
    exp: now + 3600
  }));
  const signingInput = `${header}.${claims}`;

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToDerBytes(privateKey),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const assertion = `${signingInput}.${base64urlEncode(new Uint8Array(sig))}`;

  const res = await fetchWithRetry(fetchImpl, TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error("GOOGLE_AUTH_FAILED");
  }
  const expiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
  tokenCache.set(cacheKey, { token: data.access_token, expiresAt });
  return data.access_token;
}

export function decodeFirestoreValue(value) {
  if (!value || typeof value !== "object") return value;
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return Boolean(value.booleanValue);
  if ("nullValue" in value) return null;
  if ("timestampValue" in value) return value.timestampValue;
  if ("bytesValue" in value) return value.bytesValue;
  if ("referenceValue" in value) return value.referenceValue;
  if ("geoPointValue" in value) return value.geoPointValue;
  if ("arrayValue" in value) {
    return (value.arrayValue && Array.isArray(value.arrayValue.values) ? value.arrayValue.values : []).map(decodeFirestoreValue);
  }
  if ("mapValue" in value) {
    return decodeFirestoreFields(value.mapValue && value.mapValue.fields ? value.mapValue.fields : {});
  }
  return null;
}

export function decodeFirestoreFields(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields || {})) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

export function decodeFirestoreDocument(doc) {
  if (!doc || typeof doc !== "object") return null;
  return {
    id: String(doc.name || "").split("/").pop(),
    name: doc.name || "",
    createTime: doc.createTime || null,
    updateTime: doc.updateTime || null,
    fields: decodeFirestoreFields(doc.fields || {})
  };
}

function projectIdOf(env) {
  return encodeURIComponent((env && env.FIREBASE_PROJECT_ID) || "fukoria");
}

function docUrl(env, path) {
  const cleanPath = String(path || "").replace(/^\/+/, "");
  const suffix = cleanPath ? `/${cleanPath}` : "";
  return `${FIRESTORE_BASE}/projects/${projectIdOf(env)}/databases/(default)/documents${suffix}`;
}

export async function firestoreGetDoc(env, token, path, fetchImpl = fetch) {
  const res = await fetchWithRetry(fetchImpl, docUrl(env, path), {
    method: "GET",
    headers: { authorization: `Bearer ${token}` }
  });
  if (res.status === 404) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`FIRESTORE_ERROR_${res.status}`);
  }
  return decodeFirestoreDocument(data);
}

export async function firestoreListCollection(env, token, path, maxDocs = Infinity, fetchImpl = fetch) {
  const docs = [];
  const limit = Number.isFinite(maxDocs)
    ? Math.max(0, Math.floor(maxDocs))
    : Infinity;

  let pageToken = "";
  let truncated = false;
  const seenPageTokens = new Set();

  while (docs.length < limit) {
    const remaining = limit - docs.length;
    const pageSize = Math.min(100, remaining);

    const url = new URL(docUrl(env, path));
    url.searchParams.set("pageSize", String(pageSize));
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const res = await fetchWithRetry(fetchImpl, url.toString(), {
      method: "GET",
      headers: { authorization: `Bearer ${token}` }
    });

    if (res.status === 404) break;

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(`FIRESTORE_ERROR_${res.status}`);
    }

    const items = Array.isArray(data.documents) ? data.documents : [];

    for (const item of items) {
      const decoded = decodeFirestoreDocument(item);
      if (decoded) docs.push(decoded);
    }

    const next = data.nextPageToken || "";

    if (next && (next === pageToken || seenPageTokens.has(next))) {
      throw new Error("FIRESTORE_PAGINATION_LOOP");
    }

    if (docs.length >= limit) {
      truncated = Boolean(next);
      break;
    }

    if (next) seenPageTokens.add(next);
    pageToken = next;

    if (!pageToken) break;
  }

  Object.defineProperty(docs, "truncated", {
    value: truncated,
    enumerable: false
  });

  return docs;
}

export async function firestoreListCollectionIds(env, token, path, fetchImpl = fetch) {
  const ids = [];
  let pageToken = "";
  const seenPageTokens = new Set();

  do {
    const res = await fetchWithRetry(fetchImpl, `${docUrl(env, path)}:listCollectionIds`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json"
      },
      body: JSON.stringify(pageToken ? { pageSize: 100, pageToken } : { pageSize: 100 })
    });
    if (res.status === 404) break;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`FIRESTORE_ERROR_${res.status}`);
    }
    if (Array.isArray(data.collectionIds)) {
      ids.push(...data.collectionIds);
    }
    const next = data.nextPageToken || "";

    if (next && (next === pageToken || seenPageTokens.has(next))) {
      throw new Error("FIRESTORE_COLLECTION_IDS_PAGINATION_LOOP");
    }

    if (next) seenPageTokens.add(next);
    pageToken = next;
  } while (pageToken);
  return ids;
}

function normalizeTimestampToIso(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value > 1e12 ? value : value * 1000;
    return new Date(ms).toISOString();
  }
  const str = String(value).trim();
  if (!str) return null;
  if (/^\d{10,16}$/.test(str)) {
    const num = Number(str);
    const ms = str.length >= 13 ? num : num * 1000;
    return new Date(ms).toISOString();
  }
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

export async function tryListAuthUsers(env, fetchImpl = fetch) {
  const usersByUid = new Map();
  let status = "unavailable";
  try {
    const token = await getGoogleAccessToken(
      env,
      "https://www.googleapis.com/auth/identitytoolkit",
      fetchImpl
    );
    let nextPageToken = "";
    const seenPageTokens = new Set();
    do {
      const url = new URL(`${IDENTITY_BASE}/projects/${projectIdOf(env)}/accounts:batchGet`);
      url.searchParams.set("maxResults", "500");
      if (nextPageToken) url.searchParams.set("nextPageToken", nextPageToken);
      const res = await fetchWithRetry(fetchImpl, url.toString(), {
        method: "GET",
        headers: { authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        status = `denied_${res.status}`;
        return { usersByUid, status };
      }
      const data = await res.json().catch(() => ({}));
      const list = Array.isArray(data.users) ? data.users : [];
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        if (!u || !u.localId) continue;
        usersByUid.set(u.localId, {
          uid: u.localId,
          email: u.email || "",
          displayName: u.displayName || "",
          photoURL: u.photoUrl || "",
          emailVerified: u.emailVerified === true,
          disabled: u.disabled === true,
          createdAt: normalizeTimestampToIso(u.createdAt),
          lastLoginAt: normalizeTimestampToIso(u.lastLoginAt),
          providers: Array.isArray(u.providerUserInfo)
            ? u.providerUserInfo.map((p) => p.providerId).filter(Boolean)
            : []
        });
      }
      nextPageToken = data.nextPageToken || "";
      if (
        nextPageToken &&
        seenPageTokens.has(nextPageToken)
      ) {
        throw new Error("AUTH_PAGINATION_LOOP");
      }

      if (nextPageToken) {
        seenPageTokens.add(nextPageToken);
      }
    } while (nextPageToken);
    status = "ok";
  } catch (_) {
    status = usersByUid.size > 0
      ? "incomplete"
      : "fallback_firestore_only";
  }
  return { usersByUid, status };
}

export async function tryLookupAuthUser(env, uid, fetchImpl = fetch) {
  try {
    const token = await getGoogleAccessToken(
      env,
      "https://www.googleapis.com/auth/identitytoolkit",
      fetchImpl
    );
    const res = await fetchWithRetry(fetchImpl, 
      `${IDENTITY_BASE}/projects/${projectIdOf(env)}/accounts:lookup`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({ localId: [uid] })
      }
    );
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    const u = data.users && data.users[0];
    if (!u) return null;
    return {
      uid: u.localId || uid,
      email: u.email || "",
      displayName: u.displayName || "",
      photoURL: u.photoUrl || "",
      emailVerified: u.emailVerified === true,
      disabled: u.disabled === true,
      createdAt: normalizeTimestampToIso(u.createdAt),
      lastLoginAt: normalizeTimestampToIso(u.lastLoginAt),
      providers: Array.isArray(u.providerUserInfo)
        ? u.providerUserInfo.map((p) => p.providerId).filter(Boolean)
        : []
    };
  } catch (_) {
    return null;
  }
}

export function isValidUid(uid) {
  return typeof uid === "string" && /^[A-Za-z0-9:._-]{1,128}$/.test(uid) && !uid.includes("..");
}

export async function listMergedUsers(env, options = {}, fetchImpl = fetch) {
  const firestoreToken = await getGoogleAccessToken(
    env,
    "https://www.googleapis.com/auth/datastore",
    fetchImpl
  );

  // Sumber pengguna utama: dokumen users Firestore dan Firebase Auth.
  // Percakapan aktif hanya menjadi informasi tambahan, bukan syarat
  // agar seseorang muncul dalam daftar pengguna.
  const [rootDocs, authResult] = await Promise.all([
    firestoreListCollection(
      env,
      firestoreToken,
      "users",
      Infinity,
      fetchImpl
    ),
    tryListAuthUsers(env, fetchImpl)
  ]);

  const rootByUid = new Map(
    rootDocs.map(doc => [doc.id, doc])
  );

  const allUids = new Set([
    ...rootByUid.keys(),
    ...authResult.usersByUid.keys()
  ]);

  // Pencarian percakapan aktif bersifat tambahan.
  // Jika gagal, daftar pengguna tetap dapat ditampilkan.
  const activeUids = new Set();
  let activeChatStatus = "unavailable";

  try {
    const queryUrl = `${docUrl(env, "")}:runQuery`;
    const pageSize = 500;
    let cursorName = "";
    const seenCursors = new Set();

    while (true) {
      const structuredQuery = {
        from: [{
          collectionId: "assistantChats",
          allDescendants: true
        }],
        where: {
          fieldFilter: {
            field: { fieldPath: "userDeleted" },
            op: "EQUAL",
            value: { booleanValue: false }
          }
        },
        orderBy: [{
          field: { fieldPath: "__name__" },
          direction: "ASCENDING"
        }],
        limit: pageSize
      };

      if (cursorName) {
        structuredQuery.startAt = {
          values: [{ referenceValue: cursorName }],
          before: false
        };
      }

      const queryResponse = await fetchWithRetry(
        fetchImpl,
        queryUrl,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${firestoreToken}`,
            "content-type": "application/json"
          },
          body: JSON.stringify({ structuredQuery })
        }
      );

      if (!queryResponse.ok) {
        throw new Error(`FIRESTORE_ERROR_${queryResponse.status}`);
      }

      const queryData = await queryResponse.json().catch(() => null);

      if (!Array.isArray(queryData)) {
        throw new Error("FIRESTORE_INVALID_QUERY_RESPONSE");
      }

      const documents = queryData
        .map(item => item && item.document)
        .filter(doc => doc && typeof doc.name === "string");

      for (const doc of documents) {
        const match = doc.name.match(
          /\/documents\/users\/([^/]+)\/assistantChats\/[^/]+$/
        );

        if (match) {
          try {
            activeUids.add(decodeURIComponent(match[1]));
          } catch (_) {
            activeUids.add(match[1]);
          }
        }
      }

      if (documents.length < pageSize) {
        break;
      }

      const lastName = documents[documents.length - 1].name;

      if (
        !lastName ||
        lastName === cursorName ||
        seenCursors.has(lastName)
      ) {
        throw new Error("ACTIVE_CHAT_PAGINATION_LOOP");
      }

      seenCursors.add(lastName);
      cursorName = lastName;
    }

    activeChatStatus = "ok";
  } catch (_) {
    // Jangan gagalkan daftar pengguna hanya karena query chat gagal.
    activeChatStatus = "unavailable";
  }

  const search = String(options.search || "").trim().toLowerCase();
  const sort = String(options.sort || "newest");

  const users = Array.from(allUids).map(uid => {
    const rootDoc = rootByUid.get(uid);
    const fields = rootDoc?.fields || {};
    const authUser = authResult.usersByUid.get(uid);

    const email =
      fields.email ||
      authUser?.email ||
      "";

    const displayName =
      fields.fullName ||
      fields.displayName ||
      fields.name ||
      authUser?.displayName ||
      email ||
      "Pengguna Tanpa Nama";

    const createdAt =
      normalizeTimestampToIso(fields.createdAt) ||
      normalizeTimestampToIso(rootDoc?.createTime) ||
      authUser?.createdAt ||
      null;

    const updatedAt =
      normalizeTimestampToIso(fields.updatedAt) ||
      normalizeTimestampToIso(rootDoc?.updateTime) ||
      null;

    return {
      uid,
      displayName,
      email,
      emailVerified: authUser?.emailVerified === true,
      createdAt,
      updatedAt,
      lastLoginAt: authUser?.lastLoginAt || null,
      activeChat: activeChatStatus === "ok"
        ? activeUids.has(uid)
        : null
    };
  });

  let filtered = users;

  if (search) {
    filtered = users.filter(user =>
      String(user.displayName).toLowerCase().includes(search) ||
      String(user.email).toLowerCase().includes(search) ||
      String(user.uid).toLowerCase().includes(search)
    );
  }

  filtered.sort((a, b) => {
    if (sort === "name") {
      return String(a.displayName).localeCompare(
        String(b.displayName),
        "id"
      );
    }

    const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
    const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;

    return sort === "oldest"
      ? aTime - bTime
      : bTime - aTime;
  });

  const pageSize = Math.min(
    100,
    Math.max(1, Number(options.pageSize) || 20)
  );

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / pageSize)
  );

  const page = Math.min(
    totalPages,
    Math.max(1, Number(options.page) || 1)
  );

  const offset = (page - 1) * pageSize;

  return {
    users: filtered.slice(offset, offset + pageSize),
    total: users.length,
    filteredTotal: filtered.length,
    page,
    pageSize,
    totalPages,
    authLookupStatus: authResult.status,
    activeChatLookupStatus: activeChatStatus
  };
}
function unwrapAppData(appDataDocs, key, altKey) {
  const doc = appDataDocs.get(key) || (altKey ? appDataDocs.get(altKey) : null);
  if (!doc) return { present: false, value: null, updatedAt: null, createTime: null, updateTime: null };
  const f = doc.fields || {};
  const val = Object.prototype.hasOwnProperty.call(f, "value") ? f.value : f;
  return {
    present: true,
    value: val,
    updatedAt: normalizeTimestampToIso(f.updatedAt) || normalizeTimestampToIso(doc.updateTime),
    createTime: normalizeTimestampToIso(doc.createTime),
    updateTime: normalizeTimestampToIso(doc.updateTime)
  };
}

export async function getUserArchiveDetail(env, uid, fetchImpl = fetch) {
  if (!isValidUid(uid)) {
    throw new Error("INVALID_UID");
  }

  const firestoreToken = await getGoogleAccessToken(
    env,
    "https://www.googleapis.com/auth/datastore",
    fetchImpl
  );

  const userPath = `users/${encodeURIComponent(uid)}`;
  const [rootDoc, authUser, discoveredIds] = await Promise.all([
    firestoreGetDoc(env, firestoreToken, userPath, fetchImpl),
    tryLookupAuthUser(env, uid, fetchImpl),
    firestoreListCollectionIds(env, firestoreToken, userPath, fetchImpl)
  ]);

  const subcollectionNames = Array.from(new Set([...KNOWN_SUBCOLLECTIONS, ...discoveredIds]));
  const subcollectionResults = [];
  const truncatedSubcollections = [];

  for (const col of subcollectionNames) {
    const docs = await firestoreListCollection(
      env,
      firestoreToken,
      `${userPath}/${encodeURIComponent(col)}`,
      1000,
      fetchImpl
    );

    subcollectionResults.push([col, docs]);

    if (docs.truncated) {
      truncatedSubcollections.push(col);
    }
  }

  const hasAnySubDocs = subcollectionResults.some(([, docs]) => docs.length > 0);
  if (!rootDoc && !authUser && !hasAnySubDocs) {
    return null;
  }

  const subcollectionsMap = new Map(subcollectionResults);
  const appDataDocs = new Map();
  for (const doc of subcollectionsMap.get("appData") || []) {
    appDataDocs.set(doc.id, doc);
  }

  const profileEntry = unwrapAppData(appDataDocs, "fk_profile", "profile");
  const profUidEntry = unwrapAppData(appDataDocs, `fk_prof_${uid}`);
  const onboardingDraftEntry = unwrapAppData(appDataDocs, "fk_onboarding_draft");
  const goalsEntry = unwrapAppData(appDataDocs, "fk_goals", "goals");
  const limitEntry = unwrapAppData(appDataDocs, "fk_limit", "limit");
  const remindersEntry = unwrapAppData(appDataDocs, "fk_reminders", "reminders");
  const tasksEntry = unwrapAppData(appDataDocs, "fk_tasks", "tasks");
  const brainEntry = unwrapAppData(appDataDocs, "fk_brain_analysis");
  const wellnessEntry = unwrapAppData(appDataDocs, "fk_wellness", "wellness");
  const historyEntry = unwrapAppData(appDataDocs, "fk_history", "history");
  const dayEntry = unwrapAppData(appDataDocs, "fk_day", "day");
  const durEntry = unwrapAppData(appDataDocs, "fk_dur");
  const runEntry = unwrapAppData(appDataDocs, "fk_run");
  const settingsEntry = unwrapAppData(appDataDocs, "fk_settings", "settings");
  const volEntry = unwrapAppData(appDataDocs, "fk_vol");
  const activeSoundEntry = unwrapAppData(appDataDocs, "fk_active");

  const profileVal = profileEntry.value && typeof profileEntry.value === "object" ? profileEntry.value : {};
  const identityVal = profileVal.identity && typeof profileVal.identity === "object" ? profileVal.identity : {};
  const rootFields = rootDoc && rootDoc.fields ? rootDoc.fields : {};

  const resolvedDisplayName =
    rootFields.fullName ||
    rootFields.displayName ||
    rootFields.name ||
    identityVal.fullName ||
    identityVal.nickname ||
    (authUser && authUser.displayName) ||
    rootFields.email ||
    (authUser && authUser.email) ||
    "Pengguna Tanpa Nama";

  const resolvedEmail = rootFields.email || (authUser && authUser.email) || "";
  const resolvedCreatedAt =
    (authUser && authUser.createdAt) ||
    normalizeTimestampToIso(rootFields.createdAt) ||
    (rootDoc && normalizeTimestampToIso(rootDoc.createTime)) ||
    normalizeTimestampToIso(profileVal.createdAt) ||
    null;

  const resolvedUpdatedAt =
    normalizeTimestampToIso(rootFields.updatedAt) ||
    (rootDoc && normalizeTimestampToIso(rootDoc.updateTime)) ||
    null;

  const allTasks = Array.isArray(tasksEntry.value) ? tasksEntry.value : [];
  const completedTasks = allTasks.filter((t) => t && t.completed === true);
  const pendingTasks = allTasks.filter((t) => t && t.completed !== true);
  const scheduledTasks = allTasks.filter((t) => t && (t.scheduledTime || t.reminderEnabled));

  const focusSessionDocs = (subcollectionsMap.get("focusSessions") || []).map((d) => ({
    id: d.id,
    ...d.fields,
    startedAtIso: normalizeTimestampToIso(d.fields.startedAt),
    endedAtIso: normalizeTimestampToIso(d.fields.endedAt),
    createdAtIso: normalizeTimestampToIso(d.fields.createdAt) || normalizeTimestampToIso(d.createTime)
  }));
  focusSessionDocs.sort((a, b) => (Number(b.endedAt) || 0) - (Number(a.endedAt) || 0));

  const soundscapeDocs = (subcollectionsMap.get("soundscapes") || []).map((d) => ({
    id: d.id,
    ...d.fields,
    createdAtIso: normalizeTimestampToIso(d.fields.createdAt) || normalizeTimestampToIso(d.createTime),
    updatedAtIso: normalizeTimestampToIso(d.fields.updatedAt) || normalizeTimestampToIso(d.updateTime)
  }));

  const chatDocs = (subcollectionsMap.get("assistantChats") || []).map((d) => ({
    id: d.id,
    title: d.fields.title || d.fields.customTitle || "Percakapan",
    customTitle: d.fields.customTitle || null,
    userDeleted: d.fields.userDeleted === true,
    createdAt: normalizeTimestampToIso(d.fields.createdAt) || normalizeTimestampToIso(d.createTime),
    updatedAt: normalizeTimestampToIso(d.fields.updatedAt) || normalizeTimestampToIso(d.updateTime),
    messages: Array.isArray(d.fields.messages) ? d.fields.messages : [],
    rawFields: d.fields
  }));
  chatDocs.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

  const wellnessVal = wellnessEntry.value && typeof wellnessEntry.value === "object" ? wellnessEntry.value : {};
  const checkins = Array.isArray(wellnessVal.checkins) ? wellnessVal.checkins : [];
  const breaks = Array.isArray(wellnessVal.breaks) ? wellnessVal.breaks : [];

  const unknownRootFields = {};
  for (const [k, v] of Object.entries(rootFields)) {
    if (!KNOWN_ROOT_FIELDS.has(k)) {
      unknownRootFields[k] = v;
    }
  }

  const profUidKey = `fk_prof_${uid}`;
  const unknownAppData = {};
  for (const [k, doc] of appDataDocs.entries()) {
    if (!KNOWN_APPDATA_KEYS.has(k) && k !== profUidKey) {
      unknownAppData[k] = {
        value: Object.prototype.hasOwnProperty.call(doc.fields, "value") ? doc.fields.value : doc.fields,
        updatedAt: normalizeTimestampToIso(doc.fields.updatedAt) || normalizeTimestampToIso(doc.updateTime)
      };
    }
  }

  const extraSubcollections = {};
  for (const [colName, docs] of subcollectionsMap.entries()) {
    if (!KNOWN_SUBCOLLECTIONS.includes(colName)) {
      extraSubcollections[colName] = docs.map((d) => ({
        id: d.id,
        createTime: normalizeTimestampToIso(d.createTime),
        updateTime: normalizeTimestampToIso(d.updateTime),
        fields: d.fields
      }));
    }
  }

  return {
    user: {
      uid,
      displayName: resolvedDisplayName,
      email: resolvedEmail,
      photoURL: rootFields.photoURL || (authUser && authUser.photoURL) || "",
      emailVerified: rootFields.emailVerified === true || Boolean(authUser && authUser.emailVerified),
      disabled: Boolean(authUser && authUser.disabled),
      createdAt: resolvedCreatedAt,
      updatedAt: resolvedUpdatedAt,
      lastLoginAt: (authUser && authUser.lastLoginAt) || null,
      providers: (authUser && authUser.providers) || [],
      hasFirestoreRootDoc: Boolean(rootDoc),
      hasAuthRecord: Boolean(authUser),
      discoveredSubcollections: subcollectionNames
    },
    archiveMeta: {
      maxDocumentsPerSubcollection: 1000,
      truncatedSubcollections
    },
    sections: {
      A_profile: {
        displayName: resolvedDisplayName,
        nickname: identityVal.nickname || null,
        bio: identityVal.bio || rootFields.bio || profileVal.bio || null,
        identity: identityVal,
        localProfileSnapshot: profUidEntry.value,
        accountStatus: authUser
          ? (authUser.disabled ? "Dinonaktifkan" : authUser.emailVerified ? "Aktif & Terverifikasi" : "Aktif (Belum Verifikasi Email)")
          : (rootFields.emailVerified ? "Aktif & Terverifikasi" : "Tersimpan di Firestore"),
        rootDocumentFields: rootFields,
        updatedAt: profileEntry.updatedAt || resolvedUpdatedAt
      },
      B_onboarding: {
        completed: Boolean(profileVal.completedAt),
        completedAt: normalizeTimestampToIso(profileVal.completedAt),
        schemaVersion: profileVal.schemaVersion || null,
        activityStatus: profileVal.activityStatus || null,
        education: profileVal.education || null,
        work: profileVal.work || null,
        goals: profileVal.goals || goalsEntry.value || [],
        challenges: profileVal.challenges || [],
        learning: profileVal.learning || null,
        personality: profileVal.personality || null,
        restPreference: profileVal.restPreference || [],
        routine: profileVal.routine || null,
        dailyScreenLimitHours: limitEntry.value !== undefined ? limitEntry.value : null,
        draft: onboardingDraftEntry.present ? onboardingDraftEntry.value : null,
        rawProfile: profileEntry.present ? profileVal : null
      },
      C_schedules: {
        reminders: remindersEntry.present ? remindersEntry.value : null,
        scheduledTasks,
        brainAnalysis: brainEntry.present ? brainEntry.value : null,
        updatedAt: remindersEntry.updatedAt || brainEntry.updatedAt
      },
      D_tasksAndActivities: {
        totalCount: allTasks.length,
        completedCount: completedTasks.length,
        pendingCount: pendingTasks.length,
        items: allTasks,
        updatedAt: tasksEntry.updatedAt
      },
      E_focusAndSessions: {
        focusSessions: focusSessionDocs,
        currentDayStats: dayEntry.present ? dayEntry.value : null,
        dailyHistory: historyEntry.present ? historyEntry.value : null,
        activeRunState: runEntry.present ? runEntry.value : null,
        selectedDurationMinutes: durEntry.present ? durEntry.value : null
      },
      F_breaksAndWellness: {
        checkinCount: checkins.length,
        breakCount: breaks.length,
        checkins: [...checkins].sort((a, b) => (Number(b && b.at) || 0) - (Number(a && a.at) || 0)),
        breaks: [...breaks].sort((a, b) => (Number(b && b.startedAt) || 0) - (Number(a && a.startedAt) || 0)),
        updatedAt: wellnessEntry.updatedAt
      },
      G_insight: {
        history: historyEntry.present ? historyEntry.value : null,
        wellnessSummary: {
          totalCheckins: checkins.length,
          totalBreaks: breaks.length,
          completedBreaks: breaks.filter((b) => b && b.completed === true).length
        },
        dayStats: dayEntry.present ? dayEntry.value : null,
        dailyScreenLimitHours: limitEntry.present ? limitEntry.value : null,
        brainAnalysis: brainEntry.present ? brainEntry.value : null
      },
      H_preferencesAndSettings: {
        settings: settingsEntry.present ? settingsEntry.value : null,
        soundVolumes: volEntry.present ? volEntry.value : null,
        activeAudioSelection: activeSoundEntry.present ? activeSoundEntry.value : null,
        soundscapes: soundscapeDocs,
        updatedAt: settingsEntry.updatedAt || volEntry.updatedAt
      },
      I_otherData: {
        assistantChats: chatDocs,
        unknownAppData,
        extraSubcollections,
        unknownRootFields,
        allAppDataKeys: Array.from(appDataDocs.keys()).sort()
      }
    }
  };
}
