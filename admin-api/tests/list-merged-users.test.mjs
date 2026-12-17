import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";


import {
  listMergedUsers,
  clearTokenCache
} from "../src/firestore.js";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: {
    type: "pkcs8",
    format: "pem"
  },
  publicKeyEncoding: {
    type: "spki",
    format: "pem"
  }
});

const env = {
  FIREBASE_PROJECT_ID: "fukoria",
  SERVICE_ACCOUNT_EMAIL: "test-service-account@fukoria.iam.gserviceaccount.com",
  SERVICE_ACCOUNT_PRIVATE_KEY: privateKey
};

function stringValue(value) {
  return { stringValue: value };
}

function rootDocument(uid, name, email) {
  return {
    name: `projects/fukoria/databases/(default)/documents/users/${uid}`,
    fields: {
      fullName: stringValue(name),
      email: stringValue(email),
      createdAt: {
        timestampValue: "2026-01-01T00:00:00.000Z"
      }
    }
  };
}

function authUser(uid, name, email) {
  return {
    localId: uid,
    displayName: name,
    email,
    emailVerified: true,
    disabled: false,
    createdAt: "1767225600000",
    lastLoginAt: "1767312000000",
    providerUserInfo: []
  };
}

function createMockFetch({ queryFails = false } = {}) {
  const calls = {
    token: 0,
    firestoreUsers: 0,
    authUsers: 0,
    activeQuery: 0
  };

  const rootDocs = [
    rootDocument("uid-active", "Pengguna Aktif", "aktif@example.com"),
    rootDocument("uid-archived", "Pengguna Arsip", "arsip@example.com")
  ];

  const authUsers = [
    authUser("uid-active", "Pengguna Aktif", "aktif@example.com"),
    authUser("uid-archived", "Pengguna Arsip", "arsip@example.com"),
    authUser("uid-auth-only", "Pengguna Auth", "auth@example.com")
  ];

  const mockFetch = async (input, options = {}) => {
    const url = new URL(String(input));

    if (url.hostname === "oauth2.googleapis.com") {
      calls.token++;
      return new Response(JSON.stringify({
        access_token: "mock-access-token",
        expires_in: 3600,
        token_type: "Bearer"
      }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }

    if (
      url.hostname === "firestore.googleapis.com" &&
      url.pathname.endsWith("/documents/users")
    ) {
      calls.firestoreUsers++;

      return new Response(JSON.stringify({
        documents: rootDocs
      }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }

    if (
      url.hostname === "identitytoolkit.googleapis.com" &&
      url.pathname.endsWith("/accounts:batchGet")
    ) {
      calls.authUsers++;

      return new Response(JSON.stringify({
        users: authUsers
      }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }

    if (
      url.hostname === "firestore.googleapis.com" &&
      url.pathname.endsWith("/documents:runQuery")
    ) {
      calls.activeQuery++;

      if (queryFails) {
        return new Response(JSON.stringify({
          error: { message: "Simulated query failure" }
        }), {
          status: 403,
          headers: { "content-type": "application/json" }
        });
      }

      return new Response(JSON.stringify([
        {
          document: {
            name: "projects/fukoria/databases/(default)/documents/users/uid-active/assistantChats/chat-001"
          }
        }
      ]), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }

    throw new Error(`Unexpected mock request: ${url.href}`);
  };

  return { mockFetch, calls };
}

test("1. Pengguna aktif, terarsip, dan Auth-only semuanya terdaftar", async () => {
  clearTokenCache();

  const { mockFetch, calls } = createMockFetch();

  const result = await listMergedUsers(
    env,
    { page: 1, pageSize: 20 },
    mockFetch
  );

  assert.equal(result.total, 3);
  assert.equal(result.users.length, 3);
  assert.equal(result.authLookupStatus, "ok");
  assert.equal(result.activeChatLookupStatus, "ok");

  const active = result.users.find(u => u.uid === "uid-active");
  const archived = result.users.find(u => u.uid === "uid-archived");
  const authOnly = result.users.find(u => u.uid === "uid-auth-only");

  assert.ok(active);
  assert.ok(archived);
  assert.ok(authOnly);

  assert.equal(active.activeChat, true);
  assert.equal(archived.activeChat, false);
  assert.equal(authOnly.activeChat, false);

  assert.equal(calls.firestoreUsers, 1);
  assert.equal(calls.authUsers, 1);
  assert.equal(calls.activeQuery, 1);
});

test("2. Pengguna yang hanya memiliki chat terarsip tetap muncul", async () => {
  clearTokenCache();

  const { mockFetch } = createMockFetch();

  const result = await listMergedUsers(
    env,
    { page: 1, pageSize: 20 },
    mockFetch
  );

  const archived = result.users.find(
    u => u.uid === "uid-archived"
  );

  assert.ok(archived, "Pengguna arsip harus tetap terdaftar");
  assert.equal(archived.activeChat, false);
  assert.equal(archived.email, "arsip@example.com");
});

test("3. Pengguna Firebase Auth tanpa dokumen Firestore tetap muncul", async () => {
  clearTokenCache();

  const { mockFetch } = createMockFetch();

  const result = await listMergedUsers(
    env,
    { page: 1, pageSize: 20 },
    mockFetch
  );

  const user = result.users.find(
    u => u.uid === "uid-auth-only"
  );

  assert.ok(user, "Pengguna Auth-only harus tetap terdaftar");
  assert.equal(user.email, "auth@example.com");
  assert.equal(user.displayName, "Pengguna Auth");
  assert.equal(user.emailVerified, true);
  assert.equal(user.activeChat, false);
});

test("4. Query chat gagal tetapi daftar pengguna tetap berhasil", async () => {
  clearTokenCache();

  const { mockFetch } = createMockFetch({
    queryFails: true
  });

  const result = await listMergedUsers(
    env,
    { page: 1, pageSize: 20 },
    mockFetch
  );

  assert.equal(result.total, 3);
  assert.equal(result.users.length, 3);
  assert.equal(result.authLookupStatus, "ok");
  assert.equal(result.activeChatLookupStatus, "unavailable");

  for (const user of result.users) {
    assert.equal(user.activeChat, null);
  }
});