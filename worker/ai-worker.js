const FIREBASE_PROJECT_ID = "fukoria";
const TEXT_MODEL_ID = "@cf/aisingapore/gemma-sea-lion-v4-27b-it";
const VISION_MODEL_ID = "@cf/meta/llama-3.2-11b-vision-instruct";
const MAX_REQUEST_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const RATE_LIMIT = 12;
const RATE_WINDOW_SECONDS = 60;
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
  const responseHeaders = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  new Headers(headers).forEach((value, name) => responseHeaders.set(name, value));
  return new Response(JSON.stringify(data), {
    status,
    headers: responseHeaders
  });
}

function corsHeaders(origin) {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function b64urlToBytes(input) {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)), c => c.charCodeAt(0));
}

function decodePart(input) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(input)));
}

async function getFirebaseKeys() {
  const now = Date.now();
  if (jwksCache && now < jwksExpiresAt) return jwksCache;
  const response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com", {
    headers: { "Accept": "application/json" },
    cf: { cacheTtl: 3600, cacheEverything: true }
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
  try {
    header = decodePart(parts[0]);
    claims = decodePart(parts[1]);
  } catch (_) {
    throw new Response("Format token Firebase tidak valid.", { status: 401 });
  }

  if (header.alg !== "RS256" || !header.kid) throw new Response("Algoritma token tidak didukung.", { status: 401 });
  const jwk = (await getFirebaseKeys()).find(key => key.kid === header.kid);
  if (!jwk) throw new Response("Kunci token Firebase tidak dikenal.", { status: 401 });
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    b64urlToBytes(parts[2]),
    encoder.encode(parts[0] + "." + parts[1])
  );
  const now = Math.floor(Date.now() / 1000);
  if (!valid || claims.aud !== FIREBASE_PROJECT_ID || claims.iss !== "https://securetoken.google.com/" + FIREBASE_PROJECT_ID ||
      typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128 ||
      !Number.isFinite(claims.exp) || claims.exp <= now || !Number.isFinite(claims.iat) || claims.iat > now + 60 ||
      (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now + 60)) || claims.email_verified !== true) {
    throw new Response("Token tidak valid atau email akun belum diverifikasi.", { status: 401 });
  }
  return claims.sub;
}

async function readBodyLimited(request) {
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > MAX_REQUEST_BYTES) throw new Response("Payload AI melebihi batas 4 MB.", { status: 413 });
  if (!request.body) throw new Response("Body permintaan kosong.", { status: 400 });

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > MAX_REQUEST_BYTES) {
      await reader.cancel();
      throw new Response("Payload AI melebihi batas 4 MB.", { status: 413 });
    }
    chunks.push(part.value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function validatePayload(input) {
  if (!input || !Array.isArray(input.messages) || input.messages.length < 1 || input.messages.length > 10) {
    throw new Response("Permintaan harus memuat 1 sampai 10 pesan.", { status: 400 });
  }

  let totalText = 0;
  const messages = input.messages.map(message => {
    if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
      throw new Response("Format pesan tidak valid.", { status: 400 });
    }
    const content = message.content.trim();
    if (!content || content.length > 8000) throw new Response("Teks pesan kosong atau melebihi 8.000 karakter.", { status: 400 });
    totalText += content.length;
    return { role: message.role, content };
  });
  if (totalText > 24000 || messages[messages.length - 1].role !== "user") {
    throw new Response("Riwayat pesan terlalu panjang atau pesan terakhir bukan dari pengguna.", { status: 400 });
  }

  let image = null;
  if (input.image !== undefined && input.image !== null && input.image !== "") {
    if (typeof input.image !== "string") throw new Response("Gambar harus berupa JPEG base64.", { status: 415 });
    const match = input.image.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match || match[1].length % 4 !== 0) throw new Response("Format gambar tidak valid. Kirim JPEG base64.", { status: 415 });
    const encoded = match[1];
    const decodedBytes = Math.floor(encoded.length * 3 / 4) - (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
    if (decodedBytes <= 0 || decodedBytes > MAX_IMAGE_BYTES) throw new Response("Ukuran gambar maksimal 2 MB.", { status: 413 });
    image = input.image;
  }

  let knowledge = [];
  if (input.knowledge !== undefined && input.knowledge !== null) {
    if (!Array.isArray(input.knowledge) || input.knowledge.length > 30) {
      throw new Response("Basis pengetahuan tidak valid.", { status: 400 });
    }

    let knowledgeSize = 0;
    knowledge = input.knowledge.map(item => {
      if (!item || typeof item !== "object") return null;

      const title = typeof item.title === "string" ? item.title.trim().slice(0, 120) : "";
      const answer = typeof item.answer === "string" ? item.answer.trim().slice(0, 1200) : "";
      const tags = Array.isArray(item.tags)
        ? item.tags.slice(0, 15)
            .filter(tag => typeof tag === "string")
            .map(tag => tag.trim().slice(0, 60))
        : [];

      knowledgeSize += title.length + answer.length + tags.join("").length;
      if (!title || !answer) return null;
      return { title, tags, answer };
    }).filter(Boolean);

    if (knowledgeSize > 16000) {
      throw new Response("Basis pengetahuan terlalu besar.", { status: 413 });
    }
  }

  return { messages, image, knowledge };
}

export class AIAssistantRateLimiter {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS assistant_rate_limit (id INTEGER PRIMARY KEY CHECK(id=1), bucket INTEGER NOT NULL, count INTEGER NOT NULL)");
  }

  async fetch(request) {
    if (request.method !== "POST") return json({ error: "Metode tidak diizinkan." }, 405);
    const { uid, now, limit, windowSeconds } = await request.json().catch(() => ({}));
    if (!uid || !Number.isSafeInteger(now) || limit !== RATE_LIMIT || windowSeconds !== RATE_WINDOW_SECONDS) {
      return json({ error: "Permintaan pembatasan laju tidak valid." }, 400);
    }

    const bucket = Math.floor(now / windowSeconds);
    const previous = this.sql.exec("SELECT bucket,count FROM assistant_rate_limit WHERE id=1").toArray()[0];
    const count = previous && previous.bucket === bucket ? previous.count + 1 : 1;
    this.sql.exec("INSERT INTO assistant_rate_limit (id,bucket,count) VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET bucket=excluded.bucket,count=excluded.count", bucket, count);

    if (count > limit) {
      return json({ error: "Batas permintaan AI tercapai. Tunggu sebentar lalu coba lagi." }, 429, {
        "Retry-After": String(windowSeconds - (now % windowSeconds))
      });
    }
    return json({ ok: true });
  }
}

async function applyRateLimit(env, uid) {
  if (!env.AI_RATE_LIMITER) throw new Response("Pengaman laju AI belum dikonfigurasi.", { status: 503 });
  const id = env.AI_RATE_LIMITER.idFromName(uid);
  const stub = env.AI_RATE_LIMITER.get(id);
  const response = await stub.fetch("https://rate-limit.internal/consume", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uid, now: Math.floor(Date.now() / 1000), limit: RATE_LIMIT, windowSeconds: RATE_WINDOW_SECONDS })
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Response(result.error || "Pengaman laju AI tidak tersedia.", {
      status: response.status,
      headers: response.headers.get("Retry-After") ? { "Retry-After": response.headers.get("Retry-After") } : {}
    });
  }
}

function responseText(result, depth = 0) {
  if (depth > 6 || result == null) return "";

  if (typeof result === "string") return result.trim();

  if (Array.isArray(result)) {
    return result
      .map(item => responseText(item, depth + 1))
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  if (typeof result !== "object") return "";

  const directKeys = [
    "response",
    "output_text",
    "generated_text",
    "text",
    "description"
  ];

  for (const key of directKeys) {
    if (typeof result[key] === "string" && result[key].trim()) {
      return result[key].trim();
    }
  }

  if (result.message) {
    const messageText = responseText(result.message.content, depth + 1);
    if (messageText) return messageText;
  }

  if (Array.isArray(result.choices)) {
    for (const choice of result.choices) {
      const choiceText = responseText(
        choice && choice.message
          ? choice.message.content
          : choice && choice.text,
        depth + 1
      );
      if (choiceText) return choiceText;
    }
  }

  for (const key of ["result", "output", "data", "content"]) {
    if (result[key] !== undefined) {
      const nestedText = responseText(result[key], depth + 1);
      if (nestedText) return nestedText;
    }
  }

  return "";
}
function describeAiError(error) {
  let text = String(error && error.message || error || "").replace(/\s+/g, " ");
  if (error && error.code !== undefined && !text.includes(String(error.code))) text = "kode " + error.code + ": " + text;
  text = text.replace(/[A-Za-z0-9+\/=_-]{40,}/g, "[disamarkan]");
  return text.slice(0, 300) || "tanpa detail";
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);
    if (request.method === "OPTIONS") {
      return cors["Access-Control-Allow-Origin"]
        ? new Response(null, { status: 204, headers: cors })
        : new Response("Origin tidak diizinkan.", { status: 403 });
    }
    if (origin && !cors["Access-Control-Allow-Origin"]) return json({ error: "Origin tidak diizinkan." }, 403);

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "fukoria-public-ai", aiConfigured: !!env.AI, rateLimiterConfigured: !!env.AI_RATE_LIMITER }, 200, cors);
    }
    if (request.method !== "POST" || url.pathname !== "/v1/chat") return json({ error: "Endpoint tidak ditemukan." }, 404, cors);
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) {
      return json({ error: "Content-Type harus application/json." }, 415, cors);
    }

    try {
      const uid = await verifyFirebaseToken(request);
      await applyRateLimit(env, uid);
      const raw = await readBodyLimited(request);
      let input;
      try { input = JSON.parse(raw); }
      catch (_) { throw new Response("JSON permintaan tidak valid.", { status: 400 }); }
      const payload = validatePayload(input);
      if (!env.AI || typeof env.AI.run !== "function") {
        throw new Response("Binding Workers AI belum dikonfigurasi.", { status: 503 });
      }

      const messages = [
        {
          role: "system",
          content: "Kamu adalah Fukoria Assistant. Jawab ringkas dan relevan dalam bahasa Indonesia. Jangan mengaku melihat akun, aktivitas, atau data pengguna kecuali dikirim dalam percakapan ini. Jangan mengarang fitur atau data Fukoria. Jika informasi tidak tersedia atau bagian gambar tidak terbaca, katakan dengan jelas. Untuk grafik, bedakan nilai yang terbaca dari perkiraan dan jangan menebak angka." +
            (payload.knowledge.length
              ? "\n\nPENGETAHUAN RESMI FUKORIA:\n" +
                payload.knowledge.map(item =>
                  "- " + item.title +
                  (item.tags.length ? " (kata kunci: " + item.tags.join(", ") + ")" : "") +
                  ": " + item.answer
                ).join("\n") +
                "\nGunakan pengetahuan ini sebagai referensi untuk pertanyaan tentang fitur Fukoria. Jangan mengarang informasi yang tidak tercantum."
              : "")
        },
        ...payload.messages
      ];

      let result;
      try {
        const aiInput = { messages, max_tokens: 512, temperature: 0.3 };

        if (payload.image) {
          aiInput.image = payload.image;
          result = await env.AI.run(VISION_MODEL_ID, aiInput);
        } else {
          result = await env.AI.run(TEXT_MODEL_ID, aiInput);
        }
      } catch (error) {
        const detail = describeAiError(error);
        console.error("Workers AI error:", detail);
        const needsAgreement = /5016/.test(detail) && /(prior to using|must (?:accept|agree|submit)|submit the prompt|agree to)/i.test(detail) && !/thank you for agreeing/i.test(detail);
        if (needsAgreement) {
          throw new Response("Model Vision belum disetujui lisensinya untuk akun Cloudflare ini; kirim persetujuan 'agree' satu kali.", { status: 503 });
        }
        throw new Response((payload.image ? "Workers AI Vision gagal memproses gambar" : "Workers AI gagal memproses pesan") + " (Cloudflare: " + detail + ").", { status: 502 });
      }

      const answer = responseText(result);
      if (!answer) throw new Response("Workers AI tidak mengembalikan jawaban teks.", { status: 502 });
      return json({ answer }, 200, cors);
    } catch (error) {
      if (error instanceof Response) {
        const headers = new Headers(cors);
        const retryAfter = error.headers.get("Retry-After");
        if (retryAfter) headers.set("Retry-After", retryAfter);
        return json({ error: await error.text() }, error.status, headers);
      }
      console.error("Fukoria AI request failed; details redacted.");
      return json({ error: "Layanan AI sementara tidak tersedia. Coba lagi nanti." }, 503, cors);
    }
  }
};
