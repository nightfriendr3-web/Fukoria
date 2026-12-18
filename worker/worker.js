// Fukoria Storage API â€” Cloudflare Workers + Tigris.
// Semua upload/download diproksikan melalui Worker agar ukuran dan kuota global dapat ditegakkan.
import { buildPushPayload } from "@block65/webcrypto-web-push";
const FIREBASE_PROJECT_ID = "fukoria";
const MAX_FILE_BYTES = 80 * 1024 * 1024;
const MAX_STORAGE_BYTES = Math.floor(4.5 * 1024 * 1024 * 1024); // batas aman agregat bucket Tigris
const MAX_ACCOUNT_STORAGE_BYTES = 4 * 1024 * 1024 * 1024; // batas keras per akun Fukoria
const MAX_CLASS_A_MONTH = 8500; // buffer dari 10.000 request gratis
const MAX_CLASS_B_MONTH = 85000; // buffer dari 100.000 request gratis
const URL_TTL_SECONDS = 300;
const ALLOWED_ORIGINS = new Set([
  "https://nightfriendr3-web.github.io",
  "capacitor://localhost",
  "http://localhost",
  "https://localhost",
  "http://localhost:8080",
  "http://localhost:8100",
  "http://localhost:8001",
  "http://127.0.0.1:8001"
]);
const encoder = new TextEncoder();
let jwksCache = null;
let jwksExpiresAt = 0;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}
function corsHeaders(origin) {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, X-File-Name, X-File-Size",
    "Access-Control-Expose-Headers": "Content-Length, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function b64urlToBytes(input) {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)), c => c.charCodeAt(0));
}
function decodePart(input) { return JSON.parse(new TextDecoder().decode(b64urlToBytes(input))); }
async function getFirebaseKeys() {
  const now = Date.now();
  if (jwksCache && now < jwksExpiresAt) return jwksCache;
  const response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com", {
    headers: { "Accept": "application/json" }, cf: { cacheTtl: 3600, cacheEverything: true }
  });
  if (!response.ok) throw new Error("Tidak dapat memverifikasi kunci Firebase.");
  const body = await response.json();
  jwksCache = body.keys || [];
  const match = (response.headers.get("Cache-Control") || "").match(/max-age=(\d+)/i);
  jwksExpiresAt = now + Math.min(match ? Number(match[1]) * 1000 : 3600000, 3600000);
  return jwksCache;
}
async function verifyFirebaseToken(request) {
  const match = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Response("Token Firebase diperlukan.", { status: 401 });
  const parts = match[1].split(".");
  if (parts.length !== 3) throw new Response("Token Firebase tidak valid.", { status: 401 });
  let header, claims;
  try { header = decodePart(parts[0]); claims = decodePart(parts[1]); }
  catch (_) { throw new Response("Format token Firebase tidak valid.", { status: 401 }); }
  if (header.alg !== "RS256" || !header.kid) throw new Response("Algoritma token tidak didukung.", { status: 401 });
  const jwk = (await getFirebaseKeys()).find(k => k.kid === header.kid);
  if (!jwk) throw new Response("Kunci token Firebase tidak dikenal.", { status: 401 });
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), encoder.encode(parts[0] + "." + parts[1]));
  const now = Math.floor(Date.now() / 1000);
  if (!valid || claims.aud !== FIREBASE_PROJECT_ID || claims.iss !== "https://securetoken.google.com/" + FIREBASE_PROJECT_ID ||
      typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128 ||
      !Number.isFinite(claims.exp) || claims.exp <= now || !Number.isFinite(claims.iat) || claims.iat > now + 60 ||
      (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now + 60)) || claims.email_verified !== true) {
    throw new Response("Token tidak valid atau email akun belum diverifikasi.", { status: 401 });
  }
  return claims.sub;
}
function hex(bytes) { return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join(""); }
async function sha256(value) { return hex(await crypto.subtle.digest("SHA-256", typeof value === "string" ? encoder.encode(value) : value)); }
async function hmac(key, value) {
  const imported = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", imported, encoder.encode(value)));
}
function awsEncode(value) { return encodeURIComponent(value).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase()); }
async function presign(env, method, objectKey, contentType, expiresSeconds) {
  const endpoint = new URL(env.TIGRIS_ENDPOINT || "https://t3.storage.dev");
  const bucket = env.TIGRIS_BUCKET;
  if (!bucket || !env.TIGRIS_ACCESS_KEY_ID || !env.TIGRIS_SECRET_ACCESS_KEY) throw new Error("Konfigurasi Tigris belum lengkap.");
  const host = bucket + "." + endpoint.host;
  const uri = "/" + objectKey.split("/").map(awsEncode).join("/");
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8), region = env.TIGRIS_REGION || "auto";
  const scope = dateStamp + "/" + region + "/s3/aws4_request";
  const signedHeaders = contentType ? "content-type;host" : "host";
  const params = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": env.TIGRIS_ACCESS_KEY_ID + "/" + scope,
    "X-Amz-Date": amzDate, "X-Amz-Expires": String(expiresSeconds), "X-Amz-SignedHeaders": signedHeaders
  };
  const canonicalQuery = Object.keys(params).sort().map(k => awsEncode(k) + "=" + awsEncode(params[k])).join("&");
  const canonicalHeaders = contentType ? "content-type:" + contentType.trim() + "\nhost:" + host + "\n" : "host:" + host + "\n";
  const canonicalRequest = [method, uri, canonicalQuery, canonicalHeaders, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256(canonicalRequest)].join("\n");
  const kDate = await hmac(encoder.encode("AWS4" + env.TIGRIS_SECRET_ACCESS_KEY), dateStamp);
  const kRegion = await hmac(kDate, region), kService = await hmac(kRegion, "s3"), kSigning = await hmac(kService, "aws4_request");
  return "https://" + host + uri + "?" + canonicalQuery + "&X-Amz-Signature=" + hex(await hmac(kSigning, stringToSign));
}
function validContentType(type) { return /^audio\/[a-z0-9.+-]+$/i.test(type || "") || type === "video/mp4"; }
function validId(id) { return /^[0-9a-f-]{36}$/i.test(id || ""); }
function objectKey(uid, id) { return "users/" + uid + "/soundscape/" + id; }
function attachmentObjectKey(uid, id) {
  return "users/" + uid + "/assistant-attachments/" + id;
}
function base64url(text) { return btoa(text).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); }
async function makeDownloadToken(env, uid, id, kind) {
  const payload = base64url(JSON.stringify({ uid, id, kind: kind || "soundscape", exp: Math.floor(Date.now() / 1000) + 3600 }));
  const signature = hex(await hmac(encoder.encode(env.TIGRIS_SECRET_ACCESS_KEY), payload));
  return payload + "." + signature;
}
async function verifyDownloadToken(env, token, expectedId, expectedKind) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2 || !env.TIGRIS_SECRET_ACCESS_KEY) throw new Response("Token unduhan tidak valid.", { status: 401 });
  const expected = hex(await hmac(encoder.encode(env.TIGRIS_SECRET_ACCESS_KEY), parts[0]));
  if (parts[1].length !== expected.length) throw new Response("Token unduhan tidak valid.", { status: 401 });
  let diff = 0; for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ parts[1].charCodeAt(i);
  if (diff !== 0) throw new Response("Token unduhan tidak valid.", { status: 401 });
  let claims; try { claims = decodePart(parts[0]); } catch (_) { throw new Response("Token unduhan tidak valid.", { status: 401 }); }
  const now = Math.floor(Date.now() / 1000);
  if (!claims || typeof claims.uid !== "string" || !claims.uid || claims.uid.length > 128 || claims.id !== expectedId || !validId(claims.id) || claims.kind !== (expectedKind || "soundscape") || !Number.isFinite(claims.exp) || claims.exp <= now) {
    throw new Response("Token unduhan kedaluwarsa atau tidak cocok.", { status: 401 });
  }
  return claims.uid;
}
async function streamObject(request, env, uid, id, cors) {
  await quotaCall(env, "read", {});
  const signed = await presign(env, "GET", objectKey(uid, id), null, URL_TTL_SECONDS);
  const requestHeaders = new Headers();
  const range = request.headers.get("Range"); if (range) requestHeaders.set("Range", range);
  const result = await fetch(signed, { headers: requestHeaders });
  if (!result.ok && result.status !== 206) return json({ error: result.status === 404 ? "File tidak ditemukan." : "Tigris gagal mengirim file." }, result.status === 404 ? 404 : 502, cors);
  const headers = new Headers(cors);
  headers.set("Content-Type", result.headers.get("Content-Type") || "application/octet-stream");
  headers.set("Cache-Control", "private, no-store");
  headers.set("Accept-Ranges", result.headers.get("Accept-Ranges") || "bytes");
  ["Content-Length", "Content-Range"].forEach(function (name) { const value = result.headers.get(name); if (value) headers.set(name, value); });
  return new Response(result.body, { status: result.status, headers });
}
async function streamAssistantAttachment(request, env, uid, id, cors) {
  await quotaCall(env, "read", {});
  const key = attachmentObjectKey(uid, id);
  const signed = await presign(env, "GET", key, null, URL_TTL_SECONDS);
  const result = await fetch(signed);

  if (!result.ok) {
    return json(
      { error: result.status === 404 ? "Lampiran tidak ditemukan." : "Tigris gagal mengirim lampiran." },
      result.status === 404 ? 404 : 502,
      cors
    );
  }

  const headers = new Headers(cors);
  headers.set("Content-Type", "image/jpeg");
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Content-Type-Options", "nosniff");

  const length = result.headers.get("Content-Length");
  if (length) headers.set("Content-Length", length);

  return new Response(result.body, { status: 200, headers });
}
function quotaStub(env) {
  if (!env.FUKORIA_QUOTA) throw new Error("Pengaman kuota belum dikonfigurasi. Upload dinonaktifkan.");
  return env.FUKORIA_QUOTA.get(env.FUKORIA_QUOTA.idFromName("global-tigris-quota"));
}
async function quotaCall(env, action, data) {
  const response = await quotaStub(env).fetch("https://quota.internal/" + action, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data || {})
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Response(result.error || "Kuota penyimpanan tidak tersedia.", { status: response.status });
  return result;
}

export class FukoriaQuota {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS quota (id INTEGER PRIMARY KEY CHECK(id=1), used_bytes INTEGER NOT NULL, reserved_bytes INTEGER NOT NULL, class_a INTEGER NOT NULL, class_b INTEGER NOT NULL, month TEXT NOT NULL)");
    const baseline = Math.max(0, Math.floor(Number(env && env.TIGRIS_BASELINE_BYTES) || 0));
    this.sql.exec("INSERT OR IGNORE INTO quota (id, used_bytes, reserved_bytes, class_a, class_b, month) VALUES (1,?,0,0,0,'')", baseline);
    this.sql.exec("CREATE TABLE IF NOT EXISTS reservations (id TEXT PRIMARY KEY, object_key TEXT NOT NULL, size INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS objects (object_key TEXT PRIMARY KEY, size INTEGER NOT NULL)");
    // Penghitungan per akun dilakukan di Worker/DO; tidak mempercayai metadata browser.
    this.sql.exec("CREATE TABLE IF NOT EXISTS account_usage (uid TEXT PRIMARY KEY, used_bytes INTEGER NOT NULL DEFAULT 0, reserved_bytes INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS account_reservations (id TEXT PRIMARY KEY, uid TEXT NOT NULL, size INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS account_objects (object_key TEXT PRIMARY KEY, uid TEXT NOT NULL, size INTEGER NOT NULL)");
  }
  async fetch(request) {
    if (request.method !== "POST") return json({ error: "Metode tidak diizinkan." }, 405);
    const action = new URL(request.url).pathname.slice(1);
    const input = await request.json().catch(() => ({}));
    const month = new Date().toISOString().slice(0, 7);
    let state = this.sql.exec("SELECT * FROM quota WHERE id=1").toArray()[0];
    if (state.month !== month) {
      this.sql.exec("UPDATE quota SET class_a=0, class_b=0, month=? WHERE id=1", month);
      state = this.sql.exec("SELECT * FROM quota WHERE id=1").toArray()[0];
    }
    if (action === "reserve") {
      const size = Number(input.size), id = String(input.id || ""), key = String(input.key || ""), uid = String(input.uid || "");
      if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_FILE_BYTES || !id || !key || !uid) return json({ error: "Reservasi upload tidak valid." }, 400);
      if (state.used_bytes + state.reserved_bytes + size > MAX_STORAGE_BYTES) return json({ error: "Kuota penyimpanan global Tigris mencapai batas aman. Upload dihentikan." }, 429);
      if (state.class_a >= MAX_CLASS_A_MONTH) return json({ error: "Batas aman upload bulanan tercapai. Coba lagi bulan depan." }, 429);
      this.sql.exec("INSERT OR IGNORE INTO account_usage (uid, used_bytes, reserved_bytes) VALUES (?,0,0)", uid);
      const account = this.sql.exec("SELECT used_bytes,reserved_bytes FROM account_usage WHERE uid=?", uid).toArray()[0];
      if (account.used_bytes + account.reserved_bytes + size > MAX_ACCOUNT_STORAGE_BYTES) return json({ error: "Batas penyimpanan akun Fukoria sebesar 4 GB telah tercapai." }, 429);
      this.sql.exec("UPDATE quota SET reserved_bytes=reserved_bytes+?, class_a=class_a+1 WHERE id=1", size);
      this.sql.exec("UPDATE account_usage SET reserved_bytes=reserved_bytes+? WHERE uid=?", size, uid);
      this.sql.exec("INSERT INTO reservations (id, object_key, size) VALUES (?,?,?)", id, key, size);
      this.sql.exec("INSERT INTO account_reservations (id,uid,size) VALUES (?,?,?)", id, uid, size);
      return json({ ok: true });
    }
    if (action === "commit") {
      const id = String(input.id || "");
      const row = this.sql.exec("SELECT * FROM reservations WHERE id=?", id).toArray()[0];
      const accountRow = this.sql.exec("SELECT uid,size FROM account_reservations WHERE id=?", id).toArray()[0];
      if (!row || !accountRow) return json({ error: "Reservasi upload tidak ditemukan." }, 409);
      this.sql.exec("UPDATE quota SET reserved_bytes=MAX(0,reserved_bytes-?), used_bytes=used_bytes+? WHERE id=1", row.size, row.size);
      this.sql.exec("UPDATE account_usage SET reserved_bytes=MAX(0,reserved_bytes-?), used_bytes=used_bytes+? WHERE uid=?", accountRow.size, accountRow.size, accountRow.uid);
      this.sql.exec("INSERT OR REPLACE INTO objects (object_key,size) VALUES (?,?)", row.object_key, row.size);
      this.sql.exec("INSERT OR REPLACE INTO account_objects (object_key,uid,size) VALUES (?,?,?)", row.object_key, accountRow.uid, row.size);
      this.sql.exec("DELETE FROM reservations WHERE id=?", id);
      this.sql.exec("DELETE FROM account_reservations WHERE id=?", id);
      return json({ ok: true, usedBytes: state.used_bytes + row.size });
    }
    if (action === "rollback") {
      const id = String(input.id || "");
      const row = this.sql.exec("SELECT * FROM reservations WHERE id=?", id).toArray()[0];
      const accountRow = this.sql.exec("SELECT uid,size FROM account_reservations WHERE id=?", id).toArray()[0];
      if (row) {
        // Jangan mengurangi Class A: percobaan PUT yang gagal tetap dihitung konservatif.
        this.sql.exec("UPDATE quota SET reserved_bytes=MAX(0,reserved_bytes-?) WHERE id=1", row.size);
        this.sql.exec("DELETE FROM reservations WHERE id=?", id);
      }
      if (accountRow) {
        this.sql.exec("UPDATE account_usage SET reserved_bytes=MAX(0,reserved_bytes-?) WHERE uid=?", accountRow.size, accountRow.uid);
        this.sql.exec("DELETE FROM account_reservations WHERE id=?", id);
      }
      return json({ ok: true });
    }
    if (action === "read") {
      if (state.class_b >= MAX_CLASS_B_MONTH) return json({ error: "Batas aman pemutaran/unduhan bulanan tercapai. Coba lagi bulan depan." }, 429);
      this.sql.exec("UPDATE quota SET class_b=class_b+1 WHERE id=1");
      return json({ ok: true });
    }
    if (action === "delete") {
      const key = String(input.key || "");
      const row = this.sql.exec("SELECT size FROM objects WHERE object_key=?", key).toArray()[0];
      const accountRow = this.sql.exec("SELECT uid,size FROM account_objects WHERE object_key=?", key).toArray()[0];
      if (row) {
        this.sql.exec("DELETE FROM objects WHERE object_key=?", key);
        this.sql.exec("UPDATE quota SET used_bytes=MAX(0,used_bytes-?) WHERE id=1", row.size);
      }
      if (accountRow) {
        this.sql.exec("DELETE FROM account_objects WHERE object_key=?", key);
        this.sql.exec("UPDATE account_usage SET used_bytes=MAX(0,used_bytes-?) WHERE uid=?", accountRow.size, accountRow.uid);
      }
      return json({ ok: true, releasedBytes: row ? row.size : 0 });
    }
    if (action === "status") {
      const uid = String(input.uid || "");
      const account = uid ? this.sql.exec("SELECT used_bytes,reserved_bytes FROM account_usage WHERE uid=?", uid).toArray()[0] : null;
      return json({ usedBytes: state.used_bytes, reservedBytes: state.reserved_bytes, classA: state.class_a, classB: state.class_b, month: state.month,
        accountUsedBytes: account ? account.used_bytes : 0, accountReservedBytes: account ? account.reserved_bytes : 0 });
    }
    return json({ error: "Aksi kuota tidak dikenal." }, 404);
  }
}


// ============================================================
// FUKORIA WEB PUSH STORE
// ============================================================

async function sendFukoriaPush(env, row, message) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
    throw new Error("VAPID belum dikonfigurasi.");
  }

  const subscription = {
    endpoint: row.endpoint,
    expirationTime: null,
    keys: { p256dh: row.p256dh, auth: row.auth }
  };

  const payload = await buildPushPayload({
    data: JSON.stringify(message),
    options: { ttl: 3600 }
  }, subscription, {
    subject: env.VAPID_SUBJECT,
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY
  });

  return fetch(row.endpoint, payload);
}

function localPushClock(timeZone, date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);

  const values = {};
  for (const part of parts) values[part.type] = part.value;

  return {
    date: values.year + "-" + values.month + "-" + values.day,
    minute: Number(values.hour) * 60 + Number(values.minute)
  };
}

function pushTimeMinutes(value, fallback) {
  const text = String(value || fallback);
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text)) return null;
  const parts = text.split(":");
  return Number(parts[0]) * 60 + Number(parts[1]);
}

function isPushQuiet(minute, start, end) {
  if (start === end) return false;
  if (start > end) return minute >= start || minute < end;
  return minute >= start && minute < end;
}

export class FukoriaPushStore {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;

    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        endpoint TEXT PRIMARY KEY,
        uid TEXT NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        prefs TEXT NOT NULL,
        timezone TEXT NOT NULL,
        last_sent_date TEXT
      )
    `);

    this.sql.exec(
      "CREATE INDEX IF NOT EXISTS idx_push_uid ON push_subscriptions(uid)"
    );
  }

  async fetch(request) {
    const action = new URL(request.url).pathname.replace(/^\/+/, "");

    if (request.method !== "POST") {
      return json({ error: "Metode tidak diizinkan." }, 405);
    }

    const input = await request.json().catch(() => ({}));

    if (action === "upsert") {
      const s = input.subscription || {};
      const endpoint = String(s.endpoint || "");
      const p256dh = String(s.keys && s.keys.p256dh || "");
      const auth = String(s.keys && s.keys.auth || "");
      const uid = String(input.uid || "");
      const timezone = String(input.timezone || "Asia/Jakarta");

      if (!uid || uid.length > 128 ||
          !endpoint.startsWith("https://") ||
          endpoint.length > 2048 ||
          !p256dh || !auth) {
        return json({ error: "Data subscription tidak valid." }, 400);
      }

      try {
        new Intl.DateTimeFormat("en", { timeZone: timezone });
      } catch (_) {
        return json({ error: "Zona waktu tidak valid." }, 400);
      }

      this.sql.exec(
        `INSERT INTO push_subscriptions
          (endpoint,uid,p256dh,auth,prefs,timezone,last_sent_date)
         VALUES (?,?,?,?,?,?,NULL)
         ON CONFLICT(endpoint) DO UPDATE SET
          uid=excluded.uid,
          p256dh=excluded.p256dh,
          auth=excluded.auth,
          prefs=excluded.prefs,
          timezone=excluded.timezone`,
        endpoint, uid, p256dh, auth,
        JSON.stringify(input.prefs || {}),
        timezone
      );

      return json({ ok: true });
    }

    if (action === "remove") {
      const endpoint = String(input.endpoint || "");
      const uid = String(input.uid || "");

      if (!endpoint.startsWith("https://") || !uid) {
        return json({ error: "Data penghapusan tidak valid." }, 400);
      }

      this.sql.exec(
        "DELETE FROM push_subscriptions WHERE endpoint=? AND uid=?",
        endpoint, uid
      );

      return json({ ok: true });
    }

    if (action === "test") {
      const uid = String(input.uid || "");
      const rows = this.sql.exec(
        "SELECT * FROM push_subscriptions WHERE uid=?", uid
      ).toArray();

      let sent = 0;
      let failed = 0;

      for (const row of rows) {
        try {
          const response = await sendFukoriaPush(this.env, row, {
            title: "Fukoria",
            body: "Notifikasi uji berhasil dikirim.",
            url: "app.html"
          });

          if (response.status === 404 || response.status === 410) {
            this.sql.exec(
              "DELETE FROM push_subscriptions WHERE endpoint=?",
              row.endpoint
            );
          } else if (response.ok) {
            sent++;
          } else {
            failed++;
          }
        } catch (error) {
          console.error("Fukoria push test:", error);
          failed++;
        }
      }

      return json({ ok: sent > 0, sent, failed, total: rows.length });
    }

    if (action === "cron") {
      const rows = this.sql.exec(
        "SELECT * FROM push_subscriptions"
      ).toArray();

      let sent = 0;

      for (const row of rows) {
        try {
          const prefs = JSON.parse(row.prefs || "{}");

          if (!prefs.enabled || !prefs.webPush || !prefs.dailyCheckin) {
            continue;
          }

          const now = localPushClock(row.timezone, new Date());
          if (row.last_sent_date === now.date) continue;

          const due = pushTimeMinutes(prefs.checkinTime, "08:30");
          const quietStart = pushTimeMinutes(prefs.quietStart, "22:00");
          const quietEnd = pushTimeMinutes(prefs.quietEnd, "06:00");

          if (due === null || quietStart === null || quietEnd === null) {
            continue;
          }

          const overnightQuiet = quietStart > quietEnd;
          const dueReached =
            now.minute >= due ||
            (overnightQuiet && due >= quietStart && now.minute >= quietEnd);

          if (!dueReached) continue;
          if (isPushQuiet(now.minute, quietStart, quietEnd)) continue;

          const response = await sendFukoriaPush(this.env, row, {
            title: "Waktunya check-in",
            body: "Luangkan waktu sejenak untuk memeriksa kondisi dan aktivitasmu.",
            url: "app.html"
          });

          if (response.status === 404 || response.status === 410) {
            this.sql.exec(
              "DELETE FROM push_subscriptions WHERE endpoint=?",
              row.endpoint
            );
          } else if (response.ok) {
            this.sql.exec(
              "UPDATE push_subscriptions SET last_sent_date=? WHERE endpoint=?",
              now.date, row.endpoint
            );
            sent++;
          }
        } catch (error) {
          console.error("Fukoria push cron:", error);
        }
      }

      return json({ ok: true, sent });
    }

    return json({ error: "Aksi Push tidak dikenal." }, 404);
  }
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "", cors = corsHeaders(origin);
    if (request.method === "OPTIONS") return cors["Access-Control-Allow-Origin"] ? new Response(null, { status: 204, headers: cors }) : new Response("Origin tidak diizinkan.", { status: 403 });
    if (origin && !cors["Access-Control-Allow-Origin"]) return json({ error: "Origin tidak diizinkan." }, 403);
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "fukoria-storage-api", storageConfigured: !!(env.TIGRIS_BUCKET && env.TIGRIS_ACCESS_KEY_ID && env.TIGRIS_SECRET_ACCESS_KEY), quotaGuardConfigured: !!env.FUKORIA_QUOTA, baselineConfigured: env.TIGRIS_BASELINE_BYTES !== undefined && /^\d+$/.test(String(env.TIGRIS_BASELINE_BYTES)) }, 200, cors);
    }
    try {
      const attachmentContentMatch = url.pathname.match(/^\/v1\/assistant-attachments\/([0-9a-f-]{36})\/content$/i);
      if (request.method === "GET" && attachmentContentMatch) {
        if (env.TIGRIS_BASELINE_BYTES === undefined || !/^\d+$/.test(String(env.TIGRIS_BASELINE_BYTES))) {
          return json({ error: "Penyimpanan dinonaktifkan sampai baseline Tigris diverifikasi." }, 503, cors);
        }
        const attachmentId = attachmentContentMatch[1];
        const attachmentUid = await verifyDownloadToken(
          env,
          url.searchParams.get("token"),
          attachmentId,
          "assistant-attachment"
        );
        return await streamAssistantAttachment(request, env, attachmentUid, attachmentId, cors);
      }
      const contentMatch = url.pathname.match(/^\/v1\/soundscapes\/([0-9a-f-]{36})\/content$/i);
      if (request.method === "GET" && contentMatch) {
        if (env.TIGRIS_BASELINE_BYTES === undefined || !/^\d+$/.test(String(env.TIGRIS_BASELINE_BYTES))) return json({ error: "Akses Soundscape dinonaktifkan sampai baseline bucket Tigris dikonfigurasi." }, 503, cors);
        const id = contentMatch[1];
        const tokenUid = await verifyDownloadToken(env, url.searchParams.get("token"), id);
        return await streamObject(request, env, tokenUid, id, cors);
      }
      const uid = await verifyFirebaseToken(request);
      // FUKORIA WEB PUSH API
      if (url.pathname === "/v1/push/config" && request.method === "GET") {
        return json({
          configured: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT),
          publicKey: env.VAPID_PUBLIC_KEY || ""
        }, 200, cors);
      }

      if (url.pathname.indexOf("/v1/push/") === 0) {
        if (!env.FUKORIA_PUSH_STORE) {
          return json({ error: "Push Store belum dikonfigurasi." }, 503, cors);
        }

        const action = url.pathname.slice("/v1/push/".length);
        if (!["subscriptions", "test"].includes(action)) {
          return json({ error: "Endpoint Push tidak ditemukan." }, 404, cors);
        }

        if (action === "subscriptions" &&
            request.method !== "POST" && request.method !== "DELETE") {
          return json({ error: "Metode tidak diizinkan." }, 405, cors);
        }

        if (action === "test" && request.method !== "POST") {
          return json({ error: "Metode tidak diizinkan." }, 405, cors);
        }

        const input = await request.json().catch(() => ({}));
        const stub = env.FUKORIA_PUSH_STORE.get(
          env.FUKORIA_PUSH_STORE.idFromName("global")
        );

        let internalPath = "";
        let body = { uid };

        if (action === "subscriptions" && request.method === "POST") {
          internalPath = "upsert";
          body.subscription = input.subscription;
          body.prefs = input.prefs;
          body.timezone = input.timezone;
        } else if (action === "subscriptions" && request.method === "DELETE") {
          internalPath = "remove";
          body.endpoint = input.endpoint;
        } else {
          internalPath = "test";
        }

        const result = await stub.fetch("https://push.internal/" + internalPath, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });

        return json(await result.json(), result.status, cors);
      }

      if (env.TIGRIS_BASELINE_BYTES === undefined || !/^\d+$/.test(String(env.TIGRIS_BASELINE_BYTES))) {
        return json({ error: "API Soundscape dinonaktifkan sampai baseline bucket Tigris diverifikasi dan dikonfigurasi." }, 503, cors);
      }
      if (request.method === "GET" && url.pathname === "/v1/quota") {
        const status = await quotaCall(env, "status", { uid });
        return json({ ...status, safeStorageLimitBytes: MAX_STORAGE_BYTES, safeAccountStorageLimitBytes: MAX_ACCOUNT_STORAGE_BYTES, safeClassALimit: MAX_CLASS_A_MONTH, safeClassBLimit: MAX_CLASS_B_MONTH }, 200, cors);
      }
      if (request.method === "POST" && url.pathname === "/v1/assistant-attachments/upload") {
        const contentType = String(request.headers.get("Content-Type") || "").toLowerCase().trim();
        const expectedSize = Number(request.headers.get("X-File-Size"));

        if (contentType !== "image/jpeg") {
          return json({ error: "Lampiran hanya menerima JPEG." }, 415, cors);
        }
        if (!Number.isSafeInteger(expectedSize) || expectedSize <= 0 ||
            expectedSize > 2 * 1024 * 1024 || !request.body) {
          return json({ error: "Ukuran lampiran maksimal 2 MB." }, 413, cors);
        }

        const id = crypto.randomUUID();
        const key = attachmentObjectKey(uid, id);
        const reservationId = crypto.randomUUID();

        await quotaCall(env, "reserve", { id: reservationId, key, size: expectedSize, uid });

        let actualSize = 0;
        let uploadAttempted = false;

        try {
          const signed = await presign(env, "PUT", key, contentType, URL_TTL_SECONDS);
          const countedBody = request.body.pipeThrough(new TransformStream({
            transform(chunk, controller) {
              actualSize += chunk.byteLength;
              if (actualSize > expectedSize || actualSize > 2 * 1024 * 1024) {
                throw new Error("Ukuran aktual lampiran melebihi batas.");
              }
              controller.enqueue(chunk);
            },
            flush() {
              if (actualSize !== expectedSize) {
                throw new Error("Ukuran lampiran tidak cocok dengan metadata upload.");
              }
            }
          }));

          uploadAttempted = true;
          const uploaded = await fetch(signed, {
            method: "PUT",
            headers: {
              "Content-Type": "image/jpeg",
              "Content-Length": String(expectedSize)
            },
            body: countedBody
          });

          if (!uploaded.ok) {
            const errorBody = await uploaded.text().catch(() => "");
            const getXmlValue = (tag) => {
              const match = errorBody.match(new RegExp("<" + tag + ">([\\s\\S]*?)</" + tag + ">","i"));
              return match ? match[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").slice(0, 300) : "";
            };
            const errorCode = getXmlValue("Code") || "UnknownError";
            const errorMessage = getXmlValue("Message") || "Tidak ada pesan dari Tigris.";
            const requestId = uploaded.headers.get("x-amz-request-id") || uploaded.headers.get("x-request-id") || "unknown";

            console.error("TIGRIS_ATTACHMENT_UPLOAD_ERROR", JSON.stringify({
              status: uploaded.status,
              code: errorCode,
              message: errorMessage,
              requestId: requestId
            }));

            throw new Error("Tigris menolak upload (" + uploaded.status + "): " + errorCode + " - " + errorMessage);
          }

          await quotaCall(env, "commit", { id: reservationId });

          return json({
            id,
            contentType: "image/jpeg",
            size: actualSize
          }, 200, cors);

        } catch (error) {
          let cleanupConfirmed = false;

          if (uploadAttempted) {
            try {
              const cleanupUrl = await presign(env, "DELETE", key, null, URL_TTL_SECONDS);
              const cleanup = await fetch(cleanupUrl, { method: "DELETE" });
              cleanupConfirmed = cleanup.ok || cleanup.status === 404;
            } catch (_) {}
          }

          if (cleanupConfirmed) {
            await quotaCall(env, "delete", { key }).catch(() => {});
          }

          if (!uploadAttempted || cleanupConfirmed) {
            await quotaCall(env, "rollback", { id: reservationId }).catch(() => {});
          } else {
            console.error("Pembersihan lampiran belum terkonfirmasi; reservasi kuota dipertahankan.");
          }

          throw error;
        }
      }
      if (request.method === "POST" && url.pathname === "/v1/soundscapes/upload") {
        const name = decodeURIComponent(request.headers.get("X-File-Name") || "").trim();
        const contentType = String(request.headers.get("Content-Type") || "").toLowerCase();
        const expectedSize = Number(request.headers.get("X-File-Size"));
        if (name.length < 2 || name.length > 40) return json({ error: "Nama lagu harus 2â€“40 karakter." }, 400, cors);
        if (!validContentType(contentType)) return json({ error: "Format file tidak didukung." }, 415, cors);
        if (!Number.isSafeInteger(expectedSize) || expectedSize <= 0 || expectedSize > MAX_FILE_BYTES || !request.body) return json({ error: "Ukuran file maksimal 80 MB." }, 413, cors);
        const id = crypto.randomUUID(), key = objectKey(uid, id), reservationId = crypto.randomUUID();
        await quotaCall(env, "reserve", { id: reservationId, key, size: expectedSize, uid });
        let actualSize = 0, uploadAttempted = false;
        try {
          const signed = await presign(env, "PUT", key, contentType, URL_TTL_SECONDS);
          const countedBody = request.body.pipeThrough(new TransformStream({
            transform(chunk, controller) {
              actualSize += chunk.byteLength;
              if (actualSize > expectedSize || actualSize > MAX_FILE_BYTES) throw new Error("Ukuran aktual file melebihi batas.");
              controller.enqueue(chunk);
            },
            flush() { if (actualSize !== expectedSize) throw new Error("Ukuran file tidak cocok dengan metadata upload."); }
          }));
          uploadAttempted = true;
          const uploaded = await fetch(signed, { method: "PUT", headers: { "Content-Type": contentType, "Content-Length": String(expectedSize) }, body: countedBody });
          if (!uploaded.ok) throw new Error("Tigris menolak upload (" + uploaded.status + ").");
          await quotaCall(env, "commit", { id: reservationId });
          return json({ id, storagePath: key, contentType, size: actualSize, name }, 200, cors);
        } catch (error) {
          let cleanupConfirmed = false;
          if (uploadAttempted) {
            try {
              const cleanupUrl = await presign(env, "DELETE", key, null, URL_TTL_SECONDS);
              const cleanup = await fetch(cleanupUrl, { method: "DELETE" });
              cleanupConfirmed = cleanup.ok || cleanup.status === 404;
            } catch (_) {}
          }
          if (cleanupConfirmed) await quotaCall(env, "delete", { key }).catch(() => {});
          if (!uploadAttempted || cleanupConfirmed) {
            await quotaCall(env, "rollback", { id: reservationId }).catch(() => {});
          } else {
            console.error("Upload gagal dan pembersihan Tigris belum terkonfirmasi; reservasi kuota dipertahankan untuk mencegah pemakaian tidak terhitung.");
          }
          throw error;
        }
      }
      const attachmentDownloadMatch = url.pathname.match(/^\/v1\/assistant-attachments\/([0-9a-f-]{36})\/download-url$/i);
      if (request.method === "GET" && attachmentDownloadMatch) {
        const attachmentId = attachmentDownloadMatch[1];
        const token = await makeDownloadToken(env, uid, attachmentId, "assistant-attachment");
        const downloadUrl = url.origin + "/v1/assistant-attachments/" +
          encodeURIComponent(attachmentId) + "/content?token=" + encodeURIComponent(token);
        return json({ url: downloadUrl, expiresIn: 3600 }, 200, cors);
      }
      const match = url.pathname.match(/^\/v1\/soundscapes\/([0-9a-f-]{36})(?:\/(download-url))?$/i);
      if (!match) return json({ error: "Endpoint tidak ditemukan." }, 404, cors);
      const id = match[1], key = objectKey(uid, id);
      if (request.method === "GET" && match[2] === "download-url") {
        const token = await makeDownloadToken(env, uid, id);
        const downloadUrl = url.origin + "/v1/soundscapes/" + encodeURIComponent(id) + "/content?token=" + encodeURIComponent(token);
        return json({ url: downloadUrl, expiresIn: 3600 }, 200, cors);
      }
      if (request.method === "DELETE" && !match[2]) {
        const signed = await presign(env, "DELETE", key, null, URL_TTL_SECONDS);
        const result = await fetch(signed, { method: "DELETE" });
        if (!result.ok && result.status !== 404) return json({ error: "Tigris menolak penghapusan file.", status: result.status }, 502, cors);
        await quotaCall(env, "delete", { key });
        return json({ ok: true }, 200, cors);
      }
      return json({ error: "Metode tidak diizinkan." }, 405, cors);
    } catch (error) {
      if (error instanceof Response) return new Response(await error.text(), { status: error.status, headers: { ...cors, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
      console.error("Fukoria Storage API:", error);
      return json({ error: error && error.message ? error.message : "Kesalahan internal." }, 500, cors);
    }
  },
  async scheduled(controller, env, ctx) {
    if (!env.FUKORIA_PUSH_STORE) return;

    const stub = env.FUKORIA_PUSH_STORE.get(
      env.FUKORIA_PUSH_STORE.idFromName("global")
    );

    ctx.waitUntil(stub.fetch("https://push.internal/cron", {
      method: "POST"
    }));
  }
};