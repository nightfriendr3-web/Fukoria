const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const FIREBASE_LOOKUP = "https://identitytoolkit.googleapis.com/v1/accounts:lookup";
let cachedAccessToken = "";
let cachedTokenExpiry = 0;

function json(data, status = 200, origin = "null") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET,OPTIONS",
      "access-control-allow-headers": "authorization,content-type",
      "vary": "Origin"
    }
  });
}
function base64url(input) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  bytes.forEach(b => binary += String.fromCharCode(b));
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function pemBytes(pem) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = atob(body);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function serviceToken(env) {
  if (cachedAccessToken && Date.now() < cachedTokenExpiry - 60000) return cachedAccessToken;
  if (!env.SERVICE_ACCOUNT_EMAIL || !env.SERVICE_ACCOUNT_PRIVATE_KEY) throw new Error("Kredensial backend belum dipasang sebagai secret.");
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(JSON.stringify({
    iss: env.SERVICE_ACCOUNT_EMAIL,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: TOKEN_ENDPOINT,
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey("pkcs8", pemBytes(env.SERVICE_ACCOUNT_PRIVATE_KEY), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = unsigned + "." + base64url(new Uint8Array(signature));
  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Backend gagal memperoleh token akses Google.");
  cachedAccessToken = data.access_token;
  cachedTokenExpiry = Date.now() + Number(data.expires_in || 3600) * 1000;
  return cachedAccessToken;
}
async function requireAdmin(request, env) {
  const auth = request.headers.get("authorization") || "";
  const idToken = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!idToken) throw new Error("AUTH_REQUIRED");
  if (!env.FIREBASE_WEB_API_KEY) throw new Error("FIREBASE_WEB_API_KEY belum dikonfigurasi.");
  const verify = await fetch(FIREBASE_LOOKUP + "?key=" + encodeURIComponent(env.FIREBASE_WEB_API_KEY), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken })
  });
  const result = await verify.json();
  const user = result.users && result.users[0];
  if (!verify.ok || !user || user.emailVerified !== true) throw new Error("AUTH_INVALID");
  const allow = String(env.ADMIN_UIDS || "").split(",").map(x => x.trim()).filter(Boolean);
  if (!allow.includes(user.localId)) throw new Error("ADMIN_FORBIDDEN");
  return user;
}
function decodeValue(v) {
  if (!v || typeof v !== "object") return v;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decodeValue);
  if ("mapValue" in v) return decodeFields(v.mapValue.fields || {});
  return null;
}
function decodeFields(fields) {
  const out = {};
  for (const [key, value] of Object.entries(fields || {})) out[key] = decodeValue(value);
  return out;
}
async function listCollection(env, token, path) {
  const all = [];
  let pageToken = "";
  do {
    const url = new URL("https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(env.FIREBASE_PROJECT_ID) + "/databases/(default)/documents/" + path);
    url.searchParams.set("pageSize", "100");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await fetch(url, { headers: { authorization: "Bearer " + token } });
    const data = await response.json();
    if (!response.ok) throw new Error("Firestore menolak permintaan backend (" + response.status + ").");
    (data.documents || []).forEach(doc => all.push({ id: doc.name.split("/").pop(), fields: decodeFields(doc.fields || {}) }));
    pageToken = data.nextPageToken || "";
  } while (pageToken && all.length < 1000);
  return all;
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin") || "";
    const allowedOrigin = env.ADMIN_ORIGIN || "";
    const corsOrigin = origin === allowedOrigin ? origin : "null";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": corsOrigin,
      "access-control-allow-methods": "GET,OPTIONS",
      "access-control-allow-headers": "authorization,content-type",
      "vary": "Origin"
    }});
    if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, corsOrigin);
    if (origin && origin !== allowedOrigin) return json({ error: "Origin tidak diizinkan." }, 403, corsOrigin);
    try {
      await requireAdmin(request, env);
      const url = new URL(request.url);
      const token = await serviceToken(env);
      if (url.pathname === "/api/users") {
        const users = await listCollection(env, token, "users");
        return json({ ok: true, users: users.map(x => ({
          uid: x.id,
          fullName: x.fields.fullName || x.fields.displayName || x.fields.name || x.fields.email || "Pengguna tanpa nama",
          email: x.fields.email || "",
          emailVerified: x.fields.emailVerified === true,
          updatedAt: x.fields.updatedAt || null
        })) }, 200, corsOrigin);
      }
      const prefix = "/api/users/";
      const suffix = "/chats";
      if (url.pathname.startsWith(prefix) && url.pathname.endsWith(suffix)) {
        const uid = decodeURIComponent(url.pathname.slice(prefix.length, -suffix.length));
        if (!uid || uid.includes("/")) return json({ error: "UID tidak valid." }, 400, corsOrigin);
        const chats = await listCollection(env, token, "users/" + uid + "/assistantChats");
        return json({ ok: true, uid, chats: chats.map(x => ({
          id: x.id,
          title: x.fields.title || "Percakapan",
          userDeleted: x.fields.userDeleted === true,
          createdAt: x.fields.createdAt || null,
          updatedAt: x.fields.updatedAt || null,
          messages: Array.isArray(x.fields.messages) ? x.fields.messages : []
        })) }, 200, corsOrigin);
      }
      return json({ error: "Not found." }, 404, corsOrigin);
    } catch (error) {
      const message = error.message || "Internal error.";
      const status = message === "AUTH_REQUIRED" ? 401 : message === "AUTH_INVALID" ? 401 : message === "ADMIN_FORBIDDEN" ? 403 : 500;
      return json({ error: status === 500 ? "Backend admin mengalami kesalahan. Periksa konfigurasi secret dan log Worker." : message }, status, corsOrigin);
    }
  }
};