import { DatabaseSync } from "node:sqlite";

/** Single-process durable sessions. Request locks and nonce flows are not resumed after restart. */
export function openSessionStore(dbOrPath, { now = Date.now } = {}) {
  const isOwner = typeof dbOrPath === "string" || dbOrPath instanceof URL;
  const db = isOwner ? new DatabaseSync(dbOrPath) : dbOrPath;
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,csrf TEXT NOT NULL,expires INTEGER NOT NULL,data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires);`);
  const cache = new Map();
  const validId = (id) =>
    typeof id === "string" && id.length > 0 && id.length <= 256;
  const select = db.prepare(
    "SELECT csrf,expires,data FROM sessions WHERE id=?",
  );
  const remove = db.prepare("DELETE FROM sessions WHERE id=?");
  function values(s) {
    const { csrf, expires, busy: _busy, cloudBusy: _cloudBusy, ...rest } = s;
    return [csrf, expires, JSON.stringify(rest)];
  }
  function insert(id, s) {
    db.prepare(
      "INSERT INTO sessions VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET csrf=excluded.csrf,expires=excluded.expires,data=excluded.data",
    ).run(id, ...values(s));
  }
  function wrap(id, raw) {
    const proxies = new WeakMap();
    function proxy(target) {
      if (proxies.has(target)) return proxies.get(target);
      const result = new Proxy(target, {
        get(t, p) {
          const v = t[p];
          return v && typeof v === "object" ? proxy(v) : v;
        },
        set(t, p, v) {
          // These locks protect awaits in this process only; never resurrect them after a crash.
          if (t === raw && (p === "busy" || p === "cloudBusy")) {
            t[p] = v;
            return true;
          }
          const descriptor = Object.getOwnPropertyDescriptor(t, p),
            length = Array.isArray(t) ? t.length : undefined;
          t[p] = v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : v;
          try {
            const result = db
              .prepare("UPDATE sessions SET csrf=?,expires=?,data=? WHERE id=?")
              .run(...values(raw), id);
            if (result.changes !== 1) throw Error("session-revoked");
          } catch (error) {
            if (descriptor) Object.defineProperty(t, p, descriptor);
            else Reflect.deleteProperty(t, p);
            if (length !== undefined) t.length = length;
            throw error;
          }
          return true;
        },
        deleteProperty() {
          throw Error("Use explicit session assignments");
        },
      });
      proxies.set(target, result);
      return result;
    }
    return proxy(raw);
  }
  const store = {
    get(id) {
      if (!validId(id)) return undefined;
      store.prune();
      if (cache.has(id)) return cache.get(id);
      const row = select.get(id);
      if (!row) return undefined;
      let rest;
      try {
        rest = JSON.parse(row.data);
        if (!rest || typeof rest !== "object") throw Error();
      } catch {
        remove.run(id);
        return undefined;
      }
      const raw = {
        csrf: row.csrf,
        expires: row.expires,
        account: rest.account ?? null,
        ticket: rest.ticket ?? null,
        flow: null,
        busy: false,
        cloudBusy: false,
        attempts: Array.isArray(rest.attempts) ? rest.attempts : [],
      };
      const session = wrap(id, raw);
      cache.set(id, session);
      return session;
    },
    set(id, s) {
      if (!validId(id)) throw Error("invalid-session-id");
      const raw = JSON.parse(JSON.stringify(s));
      insert(id, raw);
      cache.set(id, wrap(id, raw));
      return store;
    },
    /** Login/logout rotation commits the complete successor and revocation together. */
    rotate(oldId, id, s) {
      if (!validId(oldId) || !validId(id) || oldId === id)
        throw Error("invalid-session-id");
      const raw = JSON.parse(JSON.stringify(s));
      db.exec("BEGIN IMMEDIATE");
      try {
        if (!select.get(oldId)) throw Error("session-revoked");
        insert(id, raw);
        remove.run(oldId);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      cache.delete(oldId);
      cache.set(id, wrap(id, raw));
      return store;
    },
    delete(id) {
      if (!validId(id)) return false;
      const result = remove.run(id);
      cache.delete(id);
      return result.changes > 0;
    },
    has(id) {
      return store.get(id) !== undefined;
    },
    clear() {
      db.exec("DELETE FROM sessions");
      cache.clear();
    },
    prune() {
      const current = now();
      db.prepare("DELETE FROM sessions WHERE expires<=?").run(current);
      for (const [id, s] of cache) if (s.expires <= current) cache.delete(id);
    },
    get size() {
      store.prune();
      return db.prepare("SELECT COUNT(*) AS count FROM sessions").get().count;
    },
    *[Symbol.iterator]() {
      store.prune();
      for (const { id } of db.prepare("SELECT id FROM sessions").all()) {
        const session = store.get(id);
        if (session) yield [id, session];
      }
    },
    close() {
      cache.clear();
      if (isOwner) db.close();
    },
  };
  return store;
}
