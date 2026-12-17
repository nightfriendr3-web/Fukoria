import {
  getGoogleAccessToken,
  listMergedUsers,
  getUserArchiveDetail,
  isValidUid
} from "./firestore.js";

const IDENTITY_LOOKUP =
  "https://identitytoolkit.googleapis.com/v1/accounts:lookup";

function allowedOrigins(env) {
  return String(env?.ADMIN_ORIGIN || "")
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);
}

function corsOrigin(request, env) {
  const origin = request.headers.get("origin");

  if (!origin) return null;

  return allowedOrigins(env).includes(origin)
    ? origin
    : false;
}

function response(payload, status, origin = null, extra = {}) {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "x-robots-tag": "noindex, nofollow",
    "referrer-policy": "no-referrer",
    "vary": "Origin"
  });

  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-methods", "GET,OPTIONS");
    headers.set("access-control-allow-headers", "authorization,content-type");
  }

  for (const [key, value] of Object.entries(extra)) {
    headers.set(key, value);
  }

  return new Response(JSON.stringify(payload), {
    status,
    headers
  });
}

function getBearerToken(request) {
  const header = request.headers.get("authorization") || "";

  if (!header.startsWith("Bearer ")) return "";

  return header.slice(7).trim();
}

function getAdminUids(env) {
  const raw = String(env?.ADMIN_UIDS || "").trim();

  if (!raw) {
    throw new Error("ADMIN_UIDS_UNCONFIGURED");
  }

  let values;

  try {
    const parsed = JSON.parse(raw);
    values = Array.isArray(parsed) ? parsed : [raw];
  } catch (_) {
    values = raw.split(/[,;\s]+/);
  }

  return new Set(
    values.map(x => String(x).trim()).filter(Boolean)
  );
}

async function verifyFirebaseAdmin(request, env, fetchImpl) {
  const idToken = getBearerToken(request);

  if (!idToken) {
    throw new Error("AUTH_REQUIRED");
  }

  if (!env?.FIREBASE_WEB_API_KEY) {
    throw new Error("FIREBASE_API_KEY_UNCONFIGURED");
  }

  const adminUids = getAdminUids(env);

  const url =
    IDENTITY_LOOKUP +
    "?key=" +
    encodeURIComponent(env.FIREBASE_WEB_API_KEY);

  const result = await fetchImpl(url, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify({ idToken })
  });

  const data = await result.json().catch(() => ({}));

  if (!result.ok) {
    throw new Error("FIREBASE_TOKEN_INVALID");
  }

  const user = data.users?.[0];

  if (!user || !user.localId) {
    throw new Error("FIREBASE_TOKEN_INVALID");
  }

  if (user.disabled === true) {
    throw new Error("ADMIN_DISABLED");
  }

  if (user.emailVerified !== true) {
    throw new Error("EMAIL_NOT_VERIFIED");
  }

  if (!adminUids.has(user.localId)) {
    throw new Error("ADMIN_FORBIDDEN");
  }

  return {
    uid: user.localId,
    email: user.email || "",
    emailVerified: true
  };
}

function errorResponse(error, origin) {
  const message = error?.message || "";

  if (
    message === "AUTH_REQUIRED" ||
    message === "FIREBASE_TOKEN_INVALID"
  ) {
    return response(
      { error: "Sesi Firebase tidak valid. Silakan masuk kembali." },
      401,
      origin
    );
  }

  if (
    message === "EMAIL_NOT_VERIFIED" ||
    message === "ADMIN_FORBIDDEN" ||
    message === "ADMIN_DISABLED"
  ) {
    return response(
      { error: "Akun tidak memiliki izin administrator." },
      403,
      origin
    );
  }

  if (
    message === "ADMIN_UIDS_UNCONFIGURED" ||
    message === "FIREBASE_API_KEY_UNCONFIGURED"
  ) {
    return response(
      { error: "Konfigurasi keamanan admin belum lengkap." },
      500,
      origin
    );
  }

  if (
    message === "SERVICE_ACCOUNT_UNCONFIGURED" ||
    message === "GOOGLE_AUTH_FAILED" ||
    message === "SERVER_CONFIG_ERROR"
  ) {
    return response(
      { error: "Koneksi database backend belum tersedia." },
      500,
      origin
    );
  }

  return response(
    { error: "Gagal memproses permintaan admin." },
    500,
    origin
  );
}

export function createAdminHandler(fetchImpl = fetch) {
  return {
    async fetch(request, env) {
      const origin = corsOrigin(request, env);

      if (origin === false) {
        return response(
          { error: "Origin tidak diizinkan." },
          403
        );
      }

      if (request.method === "OPTIONS") {
        const headers = new Headers({
          "access-control-allow-methods": "GET,OPTIONS",
          "access-control-allow-headers": "authorization,content-type",
          "access-control-max-age": "600",
          "vary": "Origin"
        });

        if (origin) {
          headers.set("access-control-allow-origin", origin);
        }

        return new Response(null, {
          status: 204,
          headers
        });
      }

      if (request.method !== "GET") {
        return response(
          { error: "Dashboard admin bersifat read-only." },
          405,
          origin
        );
      }

      const url = new URL(request.url);

      try {
        const admin = await verifyFirebaseAdmin(
          request,
          env,
          fetchImpl
        );

        if (url.pathname === "/api/admin/session") {
          return response({
            ok: true,
            authenticated: true,
            uid: admin.uid,
            email: admin.email,
            emailVerified: true
          }, 200, origin);
        }

        if (url.pathname === "/api/admin/users") {
          const result = await listMergedUsers(
            env,
            {
              search: url.searchParams.get("search") || "",
              sort: url.searchParams.get("sort") || "newest",
              page: url.searchParams.get("page") || "1",
              pageSize: url.searchParams.get("pageSize") || "20"
            },
            fetchImpl
          );

          return response({
            ok: true,
            ...result
          }, 200, origin);
        }

        const prefix = "/api/admin/users/";

        if (url.pathname.startsWith(prefix)) {
          const rawUid = url.pathname.slice(prefix.length);

          if (!rawUid || rawUid.includes("/")) {
            return response(
              { error: "Path pengguna tidak valid." },
              400,
              origin
            );
          }

          let uid;

          try {
            uid = decodeURIComponent(rawUid);
          } catch (_) {
            return response(
              { error: "UID tidak valid." },
              400,
              origin
            );
          }

          if (!isValidUid(uid)) {
            return response(
              { error: "UID pengguna tidak valid." },
              400,
              origin
            );
          }

          const archive = await getUserArchiveDetail(
            env,
            uid,
            fetchImpl
          );

          if (!archive) {
            return response(
              { error: "Pengguna tidak ditemukan." },
              404,
              origin
            );
          }

          return response({
            ok: true,
            ...archive
          }, 200, origin);
        }

        return response(
          { error: "Endpoint tidak ditemukan." },
          404,
          origin
        );

      } catch (error) {
        return errorResponse(error, origin);
      }
    }
  };
}

export default createAdminHandler();