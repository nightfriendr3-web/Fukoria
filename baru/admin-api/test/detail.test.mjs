import test from "node:test";
import assert from "node:assert/strict";
import { getUserArchiveDetail } from "../src/firestore.js";

const env = { FIREBASE_PROJECT_ID: "p" };
const s = v => ({ stringValue: v });
const doc = (id, fields) => ({ name: "x/" + id, fields });
function mock(routes) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const u = new URL(url); calls.push({ u, method: init.method });
    const hit = routes(u) ?? {};
    return new Response(JSON.stringify(hit.body ?? hit), { status: hit.code || 200 });
  };
  return calls;
}
test("membaca appData.value bersarang, semua halaman, dan koleksi tak dikenal", async () => {
  const calls = mock(u => {
    if (u.pathname.endsWith(":listCollectionIds")) return { collectionIds: ["appData", "lainBaru"] };
    if (u.pathname.endsWith("/appData")) return u.searchParams.get("pageToken")
      ? { documents: [doc("fk_dur", { value: { integerValue: "25" } })] }
      : { nextPageToken: "n", documents: [doc("fk_profile", { value: { mapValue: { fields: { identity: { mapValue: { fields: { age: { integerValue: "16" } } } } } } } })] };
    if (u.pathname.endsWith("accounts:lookup")) return { users: [{ email: "a@b.c", passwordHash: "RAHASIA" }] };
    if (u.pathname.endsWith("/users/u1")) return { fields: { email: s("a@b.c") } };
  });
  const r = await getUserArchiveDetail(env, "t", "u1");
  assert.equal(r.collections.appData.data.length, 2);
  assert.equal(r.collections.appData.data[0].fields.value.identity.age, 16);
  assert.ok(r.collections.lainBaru);
  assert.ok(!JSON.stringify(r).includes("RAHASIA"));
  assert.ok(calls.every(c => c.method === "GET" || /:listCollectionIds$|:lookup$/.test(c.u.pathname)));
});
test("kegagalan dilaporkan sebagai error, bukan kosong", async () => {
  mock(u => u.pathname.endsWith("/appData") || u.pathname.endsWith("accounts:lookup") ? { code: 403, body: {} } : {});
  const r = await getUserArchiveDetail(env, "t", "u1");
  assert.equal(r.collections.appData.status, "error");
  assert.equal(r.auth.status, "error");
  assert.equal(r.collections.focusSessions.status, "ok");
});
