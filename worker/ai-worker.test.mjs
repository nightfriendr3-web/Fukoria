import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { webcrypto } from "node:crypto";
import worker, { AIAssistantRateLimiter } from "./ai-worker.js";
import storageWorker from "./worker.js";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

test("Wrangler config uses a single SQLite DO lifecycle and a valid AI entrypoint", async () => {
  const configUrl = new URL("./ai-wrangler.jsonc", import.meta.url);
  const config = JSON.parse(await readFile(configUrl, "utf8"));
  const entrypoint = new URL(config.main, configUrl);
  const workerSource = await readFile(entrypoint, "utf8");
  const binding = config.durable_objects.bindings.find(item => item.name === "AI_RATE_LIMITER");

  assert.equal(config.name, "fukoria-public-ai");
  assert.equal(config.compatibility_date, "2026-12-15");
  assert.equal((await stat(entrypoint)).isFile(), true);
  assert.equal(config.ai.binding, "AI");
  assert.deepEqual(binding, { name: "AI_RATE_LIMITER", class_name: "AIAssistantRateLimiter" });
  assert.deepEqual(config.exports.AIAssistantRateLimiter, {
    type: "durable-object",
    storage: "sqlite"
  });
  assert.equal("migrations" in config, false);
  assert.match(workerSource, /export class AIAssistantRateLimiter/);
});

test("Web Insight produces JPEG and Assistant reuses stored chart context", async () => {
  const insight = await readFile(new URL("../aset/insight.js", import.meta.url), "utf8");
  const assistant = await readFile(new URL("../aset/assistant.js", import.meta.url), "utf8");
  assert.match(insight, /toDataURL\('image\/jpeg'/);
  assert.match(insight, /var prompt = ["']Analisis grafik ini dan berikan kesimpulan singkat serta maksimal dua saran praktis\.["']/);
  assert.doesNotMatch(insight, /Ringkasan angka yang tercatat:|KONTEKS GRAFIK FUKORIA/);
  assert.match(insight, /source: 'insight-chart',[^}]*image: img \|\| ''/);
  assert.match(assistant, /var API = 'https:\/\/fukoria-public-ai\.nightfriendr\.workers\.dev\/v1\/chat';/);
  assert.match(assistant, /if \(isInsight && !img\)/);
  assert.match(assistant, /Authorization: 'Bearer ' \+ tok/);
  assert.match(assistant, /body:\s*JSON\.stringify\(\{\s*messages:\s*msgs,\s*image:\s*imageForModel\s*\|\|\s*null,\s*knowledge:\s*\(/);
  assert.match(assistant, /window\.FukoriaAssistantKnowledge\.slice\(0, 30\)/);
  assert.match(assistant, /answer:\s*String\(item\.answer\s*\|\|\s*''\)\.slice\(0, 1200\)/);
  assert.match(assistant, /FK_REUSE_PREVIOUS_VISION_ATTACHMENT_V1/);
  assert.match(assistant, /for \(var vi = hist\.length - 1; vi >= 0; vi--\)/);
  assert.match(assistant, /await attachmentUrlToDataUrl\(previousImage\.img\)/);
  assert.match(assistant, /imageForModel = previousImage\.localImg/);
  assert.match(assistant, /fromInsight === true/);
  assert.match(assistant, /if \(!response\.ok \|\| !result\.answer\)/);
  assert.match(assistant, /data\.getAssistantAttachmentUrl\(m\.imageId\)/);
  assert.match(assistant, /attachmentUrlToDataUrl\(previousImage\.img\)/);
  assert.match(assistant, /Browser tidak dapat menjangkau endpoint AI \(jaringan, DNS, atau CORS\)/);
});

test("Tanya AI renders the active zoom chart to JPEG and hands it to Assistant", async () => {
  const insight = await readFile(new URL("../aset/insight.js", import.meta.url), "utf8");
  const start = insight.indexOf("  function askAI() {");
  const end = insight.indexOf("  function showTip(", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);

  const zoomChart = { title: "Grafik aktif", pts: [{ l: "Hari ini", v: 12, t: "12" }] };
  const imageData = "data:image/jpeg;base64," + Buffer.from("jpeg-test-bytes").toString("base64");
  let chartSvgCalled = false;
  let canvasImageDrawn = false;
  let handedOff = false;
  let storedHandoff;
  let toastMessage = "";
  let renderedSvg = "";
  class FakeImage {
    set src(value) {
      const prefix = "data:image/svg+xml;charset=utf-8,";
      assert.ok(value.startsWith(prefix));
      renderedSvg = decodeURIComponent(value.slice(prefix.length));
      this.onload();
    }
  }
  const fakeDocument = {
    createElement(name) {
      assert.equal(name, "canvas");
      return {
        width: 0,
        height: 0,
        getContext(type) {
          assert.equal(type, "2d");
          return { drawImage() { canvasImageDrawn = true; } };
        },
        toDataURL(type, quality) {
          assert.equal(type, "image/jpeg");
          assert.equal(quality, 0.88);
          return imageData;
        }
      };
    }
  };
  const askAI = new Function(
    "zoomCh", "sessionStorage", "Date", "chartSVG", "Image",
    "document", "encodeURIComponent", "toast", "toAssistant",
    insight.slice(start, end) + "\nreturn askAI;"
  )(
    zoomChart,
    { setItem(key, value) { assert.equal(key, "fk_ai_attach"); storedHandoff = JSON.parse(value); } },
    Date,
    (chart, id) => {
      assert.equal(chart, zoomChart);
      assert.equal(id, "x");
      chartSvgCalled = true;
      return '<svg width="100%"><text>Grafik aktif</text></svg>';
    },
    FakeImage,
    fakeDocument,
    encodeURIComponent,
    message => { toastMessage = message; },
    () => { handedOff = true; }
  );

  askAI();

  assert.equal(chartSvgCalled, true);
  assert.match(renderedSvg, /width="1280" height="600"/);
  assert.equal(canvasImageDrawn, true);
  assert.deepEqual(storedHandoff, {
    source: "insight-chart",
    title: "Grafik aktif",
    userText: "Jelaskan Grafik aktif tersebut.",
    prompt: "Analisis grafik ini dan berikan kesimpulan singkat serta maksimal dua saran praktis.",
    image: imageData,
    imageError: "",
    at: storedHandoff.at
  });
  assert.equal(typeof storedHandoff.at, "number");
  assert.equal(handedOff, true);
  assert.equal(toastMessage, "");

  let missingChartToast = "";
  let missingChartHandoff = false;
  const askWithoutChart = new Function(
    "zoomCh", "sessionStorage", "Date", "chartSVG", "Image",
    "document", "encodeURIComponent", "toast", "toAssistant",
    insight.slice(start, end) + "\nreturn askAI;"
  )(
    null,
    { setItem() { throw new Error("Tidak boleh menyimpan handoff tanpa grafik."); } },
    Date,
    () => { throw new Error("chartSVG tidak boleh dipanggil tanpa grafik aktif."); },
    FakeImage,
    fakeDocument,
    encodeURIComponent,
    message => { missingChartToast = message; },
    () => { missingChartHandoff = true; }
  );
  askWithoutChart();
  assert.equal(missingChartToast, "Grafik tidak tersedia untuk dianalisis. Tutup grafik lalu coba lagi.");
  assert.equal(missingChartHandoff, false);
});

const b64url = value => Buffer.from(value).toString("base64url");
const keyPair = await crypto.subtle.generateKey({
  name: "RSASSA-PKCS1-v1_5",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256"
}, true, ["sign", "verify"]);
const publicJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
publicJwk.kid = "fukoria-test-key";
publicJwk.alg = "RS256";
publicJwk.use = "sig";

const now = Math.floor(Date.now() / 1000);
const jwtHeader = b64url(JSON.stringify({ alg: "RS256", kid: publicJwk.kid, typ: "JWT" }));
const jwtClaims = b64url(JSON.stringify({
  aud: "fukoria",
  iss: "https://securetoken.google.com/fukoria",
  sub: "test-user-uid",
  email_verified: true,
  iat: now,
  exp: now + 3600
}));
const signingInput = jwtHeader + "." + jwtClaims;
const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keyPair.privateKey, new TextEncoder().encode(signingInput));
const token = signingInput + "." + b64url(signature);

globalThis.fetch = async url => {
  assert.match(String(url), /securetoken@system\.gserviceaccount\.com/);
  return Response.json({ keys: [publicJwk] }, { headers: { "Cache-Control": "max-age=3600" } });
};

function makeLimiterStub() {
  const storage = { row: null };
  const limiter = new AIAssistantRateLimiter({
    storage: {
      sql: { exec(query, ...params) {
        if (query.startsWith("SELECT bucket,count")) return { toArray: () => storage.row ? [{ ...storage.row }] : [] };
        storage.row = { bucket: params[0], count: params[1] };
        return { toArray: () => [] };
      } }
    }
  });
  return { fetch: (input, init) => limiter.fetch(input instanceof Request ? input : new Request(input, init)) };
}

function envFor(aiRun) {
  const stub = makeLimiterStub();
  return {
    AI: { run: aiRun },
    AI_RATE_LIMITER: {
      idFromName: uid => uid,
      get: () => stub
    }
  };
}

function makeRequest(body, authToken = token, headers = {}) {
  return new Request("https://fukoria-public-ai.nightfriendr.workers.dev/v1/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: "Bearer " + authToken } : {}),
      ...headers
    },
    body: typeof body === "string" ? body : JSON.stringify(body)
  });
}

test("text chat passes validated history to the configured Workers AI model", async () => {
  let received;
  const response = await worker.fetch(makeRequest({ messages: [{ role: "user", content: "Halo" }] }), envFor(async (model, input) => {
    received = { model, input };
    return { choices: [{ message: { role: "assistant", content: "Halo juga." } }] };
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { answer: "Halo juga." });
  assert.equal(received.model, "@cf/aisingapore/gemma-sea-lion-v4-27b-it");
  assert.equal(received.input.messages.at(-1).content, "Halo");
  assert.equal(received.input.image, undefined);
});

test("text response parser accepts common and nested Workers AI response formats", async () => {
  const formats = [
    [{ response: "Jawaban format response." }, "Jawaban format response."],
    [{ result: { response: "Jawaban response bersarang." } }, "Jawaban response bersarang."],
    [{ choices: [{ message: { content: "Jawaban choices." } }] }, "Jawaban choices."],
    [{ result: { choices: [{ message: { content: "Jawaban result choices." } }] } }, "Jawaban result choices."],
    [{ choices: [{ message: { content: [{ type: "text", text: "Jawaban berupa array teks." }] } }] }, "Jawaban berupa array teks."]
  ];

  for (const [modelResult, expected] of formats) {
    const response = await worker.fetch(
      makeRequest({ messages: [{ role: "user", content: "Halo" }] }),
      envFor(async () => modelResult)
    );

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { answer: expected });
  }
});
test("JPEG data URI is passed to Workers AI for direct vision analysis", async () => {
  const image = "data:image/jpeg;base64," + Buffer.from("jpeg-test-bytes").toString("base64");
  let received;
  const response = await worker.fetch(makeRequest({
    messages: [{ role: "user", content: "Analisis grafik ini." }],
    image
  }), envFor(async (_model, input) => {
    received = { model: _model, image: input.image };
    return { response: "Grafik menunjukkan tren naik." };
  }));
  assert.equal(response.status, 200);
  assert.equal(received.model, "@cf/meta/llama-3.2-11b-vision-instruct");
  assert.equal(received.image, image);
});

test("CORS preflight allows the Fukoria Web origin and rejects other origins", async () => {
  const env = envFor(async () => ({ response: "unused" }));
  for (const origin of [
    "https://nightfriendr3-web.github.io",
    "http://localhost:8001",
    "http://127.0.0.1:8001"
  ]) {
    const preflightHeaders = {
      Origin: origin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization,content-type"
    };
    const allowed = await worker.fetch(new Request("https://fukoria-public-ai.nightfriendr.workers.dev/v1/chat", {
      method: "OPTIONS",
      headers: preflightHeaders
    }), env);
    assert.equal(allowed.status, 204, origin);
    assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), origin);
    assert.match(allowed.headers.get("Access-Control-Allow-Methods"), /POST/);
    assert.match(allowed.headers.get("Access-Control-Allow-Headers"), /Authorization/i);
    assert.match(allowed.headers.get("Access-Control-Allow-Headers"), /Content-Type/i);
    assert.equal(allowed.headers.get("Access-Control-Allow-Credentials"), null);

    const unauthorized = await worker.fetch(new Request("https://fukoria-public-ai.nightfriendr.workers.dev/v1/chat", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "safe connectivity probe" }], image: null })
    }), env);
    assert.equal(unauthorized.status, 401, origin);
    assert.equal(unauthorized.headers.get("Access-Control-Allow-Origin"), origin);

    const storagePreflight = await storageWorker.fetch(new Request("https://fukoria-storage-api.nightfriendr.workers.dev/assistant/attachment", {
      method: "OPTIONS",
      headers: { ...preflightHeaders, "Access-Control-Request-Headers": "authorization,content-type,x-file-name,x-file-size" }
    }), {});
    assert.equal(storagePreflight.status, 204, origin);
    assert.equal(storagePreflight.headers.get("Access-Control-Allow-Origin"), origin);
    assert.match(storagePreflight.headers.get("Access-Control-Allow-Methods"), /POST/);
    assert.match(storagePreflight.headers.get("Access-Control-Allow-Headers"), /Authorization/i);
    assert.match(storagePreflight.headers.get("Access-Control-Allow-Headers"), /X-File-Name/i);
    assert.equal(storagePreflight.headers.get("Access-Control-Allow-Credentials"), null);
  }

  const denied = await worker.fetch(new Request("https://fukoria-public-ai.nightfriendr.workers.dev/v1/chat", {
    method: "OPTIONS",
    headers: { Origin: "https://untrusted.invalid", "Access-Control-Request-Method": "POST" }
  }), env);
  assert.equal(denied.status, 403);
});

test("missing and unverified Firebase tokens are rejected before inference", async () => {
  let called = false;
  const env = envFor(async () => { called = true; return { response: "unexpected" }; });
  const missing = await worker.fetch(makeRequest({ messages: [{ role: "user", content: "Halo" }] }, null), env);
  assert.equal(missing.status, 401);

  const claims = b64url(JSON.stringify({ ...JSON.parse(Buffer.from(jwtClaims, "base64url").toString()), email_verified: false }));
  const alteredInput = jwtHeader + "." + claims;
  const alteredSignature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keyPair.privateKey, new TextEncoder().encode(alteredInput));
  const unverifiedToken = alteredInput + "." + b64url(alteredSignature);
  const unverified = await worker.fetch(makeRequest({ messages: [{ role: "user", content: "Halo" }] }, unverifiedToken), env);
  assert.equal(unverified.status, 401);
  assert.equal(called, false);
});

test("invalid image types are rejected and upstream vision errors are reported honestly", async () => {
  const env = envFor(async () => { throw new Error("model failure"); });
  const invalid = await worker.fetch(makeRequest({
    messages: [{ role: "user", content: "Lihat" }], image: "https://example.invalid/image.jpg"
  }), env);
  assert.equal(invalid.status, 415);

  const failedVision = await worker.fetch(makeRequest({
    messages: [{ role: "user", content: "Lihat" }],
    image: "data:image/jpeg;base64," + Buffer.from("jpeg").toString("base64")
  }, token, { Origin: "http://localhost:8001" }), env);
  assert.equal(failedVision.status, 502);
  assert.equal(failedVision.headers.get("Access-Control-Allow-Origin"), "http://localhost:8001");
  assert.match((await failedVision.json()).error, /Vision gagal memproses gambar/);
});

test("rate limiter rejects the thirteenth request within a minute", async () => {
  const limiter = new AIAssistantRateLimiter({
    storage: {
      row: null,
      sql: {
        exec(query, ...params) {
          if (query.startsWith("SELECT bucket,count")) return { toArray: () => this.row ? [{ ...this.row }] : [] };
          this.row = { bucket: params[0], count: params[1] };
          return { toArray: () => [] };
        }
      }
    }
  });
  let response;
  for (let i = 0; i < 13; i++) {
    response = await limiter.fetch(new Request("https://rate-limit.internal/consume", {
      method: "POST",
      body: JSON.stringify({ uid: "test-user", now, limit: 12, windowSeconds: 60 })
    }));
  }
  assert.equal(response.status, 429);
  assert.ok(response.headers.get("Retry-After"));
  assert.equal(limiter.sql.exec("SELECT bucket,count FROM assistant_rate_limit WHERE id=1").toArray().length, 1);
});


