import { describe, it, expect } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { request } from "node:http";
import { openSessionStore } from "../server/account/session-store.mjs";
import { createAccountService } from "../server/account/service.mjs";
import { createAccountServer } from "../server/account/http.mjs";
import { openWalletLedger } from "../server/economy/wallet.mjs";
const provider = {
  login: async () => ({ id: "ABC", ticket: "synthetic-private-ticket" }),
};
const setup = (store, extra = {}) =>
  createAccountService({
    sessionStore: store,
    provider,
    verifyIdentity: async () => {},
    ...extra,
  });
const initial = () => ({
  csrf: "csrf",
  expires: Date.now() + 600000,
  account: null,
  ticket: null,
  flow: null,
  busy: false,
  cloudBusy: false,
  attempts: [],
});
async function login(service, entry = service.bootstrap()) {
  const f = service.flow(entry.id, entry.data.csrfToken, "sign-in");
  return service.google(entry.id, entry.data.csrfToken, "sign-in", {
    schemaVersion: 1,
    operationId: randomUUID(),
    flowId: f.flowId,
    idToken: "synthetic",
  });
}
const call = (server, path, cookie, csrf, body) =>
  new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: "127.0.0.1",
        port: server.address().port,
        path: "/api/arowgo/v1/account/" + path,
        method: body ? "POST" : "GET",
        headers: {
          host: "localhost:4173",
          ...(cookie ? { cookie } : {}),
          ...(body
            ? { "content-type": "application/json", "x-csrf-token": csrf }
            : {}),
        },
      },
      (res) => {
        let text = "";
        res.on("data", (b) => (text += b));
        res.on("end", () =>
          resolve({
            status: res.statusCode,
            body: JSON.parse(text),
            cookie: res.headers["set-cookie"]?.[0]?.split(";")[0],
            headers: res.headers,
          }),
        );
      },
    );
    req.on("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
describe("durable session integration", () => {
  it("handles first HTTP visit, login, wallet read, file restart and logout without changing wallet", async () => {
    const dir = mkdtempSync(join(tmpdir(), "arowgo-session-recovery-"));
    const wallet = openWalletLedger(":memory:");
    wallet.gift("ABC", randomUUID());
    const before = wallet.overview("ABC");
    let store, server;
    const boot = async () => {
      store = openSessionStore(join(dir, "sessions.sqlite"));
      server = createAccountServer({
        service: setup(store, { economy: wallet }),
      });
      await new Promise((r) => server.listen(0, "127.0.0.1", r));
    };
    const stop = async () => {
      await new Promise((r) => server.close(r));
      server = null;
      store.close();
      store = null;
    };
    try {
      await boot();
      const first = await call(server, "session");
      expect(first.status).toBe(200);
      expect(first.body.account).toBeNull();
      expect(first.headers["set-cookie"][0]).toContain("HttpOnly");
      const flow = await call(
        server,
        "google/flow",
        first.cookie,
        first.body.csrfToken,
        { intent: "sign-in" },
      );
      const signed = await call(
        server,
        "google/sign-in",
        first.cookie,
        first.body.csrfToken,
        {
          schemaVersion: 1,
          operationId: randomUUID(),
          flowId: flow.body.flowId,
          idToken: "synthetic",
        },
      );
      expect(signed.status).toBe(200);
      expect(signed.cookie).not.toBe(first.cookie);
      expect(JSON.stringify(signed.body)).not.toContain("ticket");
      expect(
        (await call(server, "session", signed.cookie)).body.account.id,
      ).toBe("ABC");
      await stop();
      await boot();
      expect(
        (await call(server, "session", signed.cookie)).body.account.id,
      ).toBe("ABC");
      const read = await call(
        server,
        "economy",
        signed.cookie,
        signed.body.csrfToken,
        { action: "wallet", expectedAccountId: "ABC" },
      );
      expect(read.status).toBe(200);
      expect(read.body.wallet.gems).toBe(20);
      expect(
        (
          await call(server, "economy", signed.cookie, "wrong", {
            action: "wallet",
          })
        ).status,
      ).toBe(403);
      const out = await call(
        server,
        "logout",
        signed.cookie,
        signed.body.csrfToken,
        {},
      );
      expect(out.status).toBe(200);
      expect(
        (await call(server, "session", signed.cookie)).body.account,
      ).toBeNull();
      expect(wallet.overview("ABC")).toEqual(before);
    } finally {
      if (server) await stop();
      wallet.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("rolls back failed scalar and nested writes and never resurrects revoked sessions", () => {
    const db = new DatabaseSync(":memory:"),
      store = openSessionStore(db);
    try {
      store.set("one", initial());
      const s = store.get("one");
      db.exec(
        "CREATE TRIGGER fail BEFORE UPDATE ON sessions BEGIN SELECT RAISE(ABORT,'injected'); END;",
      );
      expect(() => {
        s.account = { id: "ABC" };
      }).toThrow();
      expect(s.account).toBeNull();
      expect(() => s.attempts.push(123)).toThrow();
      expect(s.attempts).toEqual([]);
      expect(
        JSON.parse(db.prepare("SELECT data FROM sessions").get().data).account,
      ).toBeNull();
      db.exec("DROP TRIGGER fail");
      store.delete("one");
      expect(() => {
        s.ticket = "late";
      }).toThrow("session-revoked");
      expect(store.size).toBe(0);
    } finally {
      db.close();
    }
  });
  it("atomically rolls back failed login rotation and permits a fresh retry", async () => {
    const db = new DatabaseSync(":memory:"),
      store = openSessionStore(db),
      service = setup(store);
    try {
      const entry = service.bootstrap();
      db.exec(
        "CREATE TRIGGER fail BEFORE DELETE ON sessions BEGIN SELECT RAISE(ABORT,'injected'); END;",
      );
      await expect(login(service, entry)).rejects.toThrow();
      expect(store.size).toBe(1);
      expect(service.bootstrap(entry.id).data.account).toBeNull();
      expect(store.get(entry.id).busy).toBe(false);
      db.exec("DROP TRIGGER fail");
      const signed = await login(service, entry);
      expect(service.bootstrap(signed.id).data.account.id).toBe("ABC");
      expect(store.has(entry.id)).toBe(false);
    } finally {
      db.close();
    }
  });
  it("keeps authenticated identity when logout persistence fails and rejects stale credentials after retry", async () => {
    const db = new DatabaseSync(":memory:"),
      store = openSessionStore(db),
      service = setup(store);
    try {
      const signed = await login(service);
      db.exec(
        "CREATE TRIGGER fail BEFORE DELETE ON sessions BEGIN SELECT RAISE(ABORT,'injected'); END;",
      );
      expect(() => service.logout(signed.id, signed.data.csrfToken)).toThrow();
      expect(store.size).toBe(1);
      expect(service.bootstrap(signed.id).data.account.id).toBe("ABC");
      db.exec("DROP TRIGGER fail");
      service.logout(signed.id, signed.data.csrfToken);
      expect(store.has(signed.id)).toBe(false);
      expect(() =>
        service.flow(signed.id, signed.data.csrfToken, "sign-in"),
      ).toThrow("unauthorized");
    } finally {
      db.close();
    }
  });
  it("keeps session identity stable during concurrent polling of awaited login and cloud operations", async () => {
    const db = new DatabaseSync(":memory:"),
      store = openSessionStore(db);
    let release, entered;
    const waiting = new Promise((r) => (entered = r)),
      gate = new Promise((r) => (release = r));
    const service = setup(store, {
      verifyIdentity: async () => {
        entered();
        await gate;
      },
      cloud: {
        load: async () => {
          service.bootstrap();
          return { revision: 1 };
        },
      },
    });
    try {
      const entry = service.bootstrap(),
        s = store.get(entry.id);
      const pending = login(service, entry);
      await waiting;
      for (let i = 0; i < 3; i++) service.bootstrap(entry.id);
      expect(store.get(entry.id)).toBe(s);
      expect([...store][0][1]).toBe(s);
      release();
      const signed = await pending;
      expect(signed.data.account.id).toBe("ABC");
      expect(
        await service.sync(signed.id, signed.data.csrfToken, {
          accountId: "ABC",
          action: "load",
        }),
      ).toMatchObject({ revision: 1 });
    } finally {
      release?.();
      db.close();
    }
  });
  it("reopens identity without stale request locks or nonce flow and enforces expiry", async () => {
    const db = new DatabaseSync(":memory:");
    let time = 1000;
    let store = openSessionStore(db, { now: () => time });
    try {
      store.set("one", {
        ...initial(),
        expires: 2000,
        account: { id: "ABC" },
        ticket: "test",
        flow: { id: "old" },
        busy: true,
        cloudBusy: true,
      });
      // Simulate old-version persisted locks as well as current transient state.
      db.prepare("UPDATE sessions SET data=? WHERE id=?").run(
        JSON.stringify({
          account: { id: "ABC" },
          ticket: "test",
          flow: { id: "old" },
          busy: true,
          cloudBusy: true,
          attempts: [],
        }),
        "one",
      );
      store.close();
      store = openSessionStore(db, { now: () => time });
      const s = store.get("one");
      expect(s).toMatchObject({
        account: { id: "ABC" },
        busy: false,
        cloudBusy: false,
        flow: null,
      });
      expect(
        setup(store, { now: () => time }).logout("one", "csrf").data.account,
      ).toBeNull();
      time = 4000000;
      expect(store.size).toBe(0);
      expect(store.get(undefined)).toBeUndefined();
      expect(store.get({})).toBeUndefined();
    } finally {
      db.close();
    }
  });
});
