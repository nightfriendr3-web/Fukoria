import test from "node:test";
import assert from "node:assert/strict";
import handler from "../src/index.js";

test("Worker export default memiliki fetch handler", async () => {
  assert.ok(handler, "Default export tidak boleh kosong");
  assert.equal(typeof handler.fetch, "function");

  const request = new Request(
    "http://localhost/api/admin/session"
  );

  const response = await handler.fetch(request, {
    ADMIN_ORIGIN: "http://localhost"
  });

  assert.equal(response.status, 401);

  const body = await response.json();
  assert.ok(body.error);

  console.log("Respons langsung:", response.status, body);
});