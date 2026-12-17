// Pembacaan arsip pengguna (READ-ONLY). Struktur mengikuti aset/firestore-sync.js & assistant-cloud.js:
// users/{uid}, users/{uid}/appData/{fk_*} = {value, updatedAt}, focusSessions, soundscapes, assistantChats.
const FS = "https://firestore.googleapis.com/v1/projects/";
export const KNOWN = ["appData", "focusSessions", "soundscapes", "assistantChats"];

const root = env => FS + encodeURIComponent(env.FIREBASE_PROJECT_ID) + "/databases/(default)/documents";
const docPath = parts => parts.map(encodeURIComponent).join("/");

export function decodeValue(v) {
  if ("mapValue" in v) return decodeFields(v.mapValue.fields);
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decodeValue);
  if ("integerValue" in v) return Number(v.integerValue);
  if ("nullValue" in v) return null;
  return Object.values(v)[0] ?? null;
}
export function decodeFields(fields) {
  return Object.fromEntries(Object.entries(fields || {}).map(([k, v]) => [k, decodeValue(v)]));
}
async function call(url, token, body) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: body && JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error("HTTP " + res.status + (data.error?.status ? " " + data.error.status : ""));
    error.status = res.status;
    throw error;
  }
  return data;
}
export async function listCollection(env, token, parts) {
  const all = [];
  let pageToken = "";
  do {
    const url = new URL(root(env) + "/" + docPath(parts));
    url.searchParams.set("pageSize", "300");
    url.searchParams.set("showMissing", "true");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const data = await call(url, token);
    for (const d of data.documents || []) all.push({ id: d.name.split("/").pop(), fields: decodeFields(d.fields), updateTime: d.updateTime || null });
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return all;
}
async function listCollectionIds(env, token, uid) {
  const ids = [];
  let pageToken = "";
  do {
    const data = await call(root(env) + "/" + docPath(["users", uid]) + ":listCollectionIds", token, { pageSize: 100, ...(pageToken && { pageToken }) });
    ids.push(...(data.collectionIds || []));
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return ids;
}
// Gagal dibaca tidak boleh terlihat sama dengan kosong.
async function section(task) {
  try { return { status: "ok", data: await task() }; }
  catch (e) { return { status: "error", error: e.message, data: null }; }
}
export async function getUserArchiveDetail(env, token, uid) {
  const profile = section(async () => {
    try { return decodeFields((await call(root(env) + "/" + docPath(["users", uid]), token)).fields); }
    catch (e) { if (e.status === 404) return null; throw e; }
  });
  const auth = section(async () => {
    const url = "https://identitytoolkit.googleapis.com/v1/projects/" + encodeURIComponent(env.FIREBASE_PROJECT_ID) + "/accounts:lookup";
    const u = (await call(url, token, { localId: [uid] })).users?.[0];
    if (!u) return null;
    // Hanya field aman; passwordHash/salt tidak pernah diteruskan.
    return { email: u.email, displayName: u.displayName, emailVerified: u.emailVerified === true, disabled: u.disabled === true,
      createdAt: u.createdAt ? Number(u.createdAt) : null, lastLoginAt: u.lastLoginAt ? Number(u.lastLoginAt) : null,
      providers: (u.providerUserInfo || []).map(p => p.providerId) };
  });
  const found = await section(() => listCollectionIds(env, token, uid));
  const names = [...new Set([...KNOWN, ...(found.data || [])])];
  const lists = await Promise.all(names.map(n => section(() => listCollection(env, token, ["users", uid, n]))));
  return { uid, profile: await profile, auth: await auth, discovery: found, collections: Object.fromEntries(names.map((n, i) => [n, lists[i]])) };
}
