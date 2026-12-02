// Diagnostic audit only: synthetic in-memory stores and loopback HTTP.
// Outputs observations of known blockers; this is not a release acceptance suite.
import { DatabaseSync } from "node:sqlite";
import { openSessionStore } from "../server/account/session-store.mjs";
import { createAccountServer } from "../server/account/http.mjs";
import { createRateLimiter } from "../server/account/rate-limiter.mjs";
import { request } from "node:http";
const db = new DatabaseSync(":memory:");
const a = openSessionStore(db);
const session = {
  csrf: "audit",
  expires: Date.now() + 600000,
  account: null,
  ticket: null,
  busy: false,
  cloudBusy: false,
  attempts: [],
};
a.set("audit", session);
db.exec(
  "CREATE TRIGGER reject_update BEFORE UPDATE ON sessions BEGIN SELECT RAISE(ABORT,'audit-write-failure'); END;",
);
let threw = false;
try {
  a.get("audit").account = { id: "SYNTHETIC" };
} catch {
  threw = true;
}
const disk = JSON.parse(db.prepare("SELECT data FROM sessions").get().data);
console.log(
  JSON.stringify({
    probe: "session-write-failure",
    threw,
    memoryAccount: a.get("audit").account?.id ?? null,
    persistedAccount: disk.account,
  }),
);
db.exec("DROP TRIGGER reject_update");
a.get("audit").busy = true;
a.get("audit").cloudBusy = true;
const reopened = openSessionStore(db);
console.log(
  JSON.stringify({
    probe: "restart-during-request",
    busy: reopened.get("audit").busy,
    cloudBusy: reopened.get("audit").cloudBusy,
  }),
);
const server = createAccountServer({
  isProduction: true,
  origin: "https://audit.invalid",
  rateLimiter: createRateLimiter({ maxRequests: 1 }),
  service: { bootstrap: () => ({ data: { synthetic: true }, id: "audit" }) },
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const get = (forwarded) =>
  new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: "127.0.0.1",
        port: server.address().port,
        path: "/api/arowgo/v1/account/session",
        headers: { host: "audit.invalid", "x-forwarded-for": forwarded },
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
      },
    );
    req.on("error", reject);
    req.end();
  });
console.log(
  JSON.stringify({
    probe: "forwarded-ip-rate-limit",
    statuses: [
      await get("192.0.2.1"),
      await get("192.0.2.1"),
      await get("192.0.2.2"),
    ],
  }),
);
await new Promise((r) => server.close(r));
db.close();
import { createAccountService } from "../server/account/service.mjs";
import { randomUUID } from "node:crypto";
const durableDb = new DatabaseSync(":memory:");
const durable = openSessionStore(durableDb);
const service = createAccountService({
  sessionStore: durable,
  verifyIdentity: async () => {},
  provider: { login: async () => ({ id: "ABC", ticket: "synthetic" }) },
});
try {
  const fresh = service.bootstrap();
  console.log(
    JSON.stringify({
      probe: "durable-new-browser",
      error: null,
      account: fresh.data.account,
    }),
  );
} catch (e) {
  console.log(JSON.stringify({ probe: "durable-new-browser", error: e.code }));
}
const initial = service.bootstrap("synthetic-absent-cookie");
const flow = service.flow(initial.id, initial.data.csrfToken, "sign-in");
const signed = await service.google(
  initial.id,
  initial.data.csrfToken,
  "sign-in",
  {
    schemaVersion: 1,
    operationId: randomUUID(),
    idToken: "synthetic",
    flowId: flow.flowId,
  },
);
console.log(
  JSON.stringify({
    probe: "durable-sign-in-followup",
    responseAccount: signed.data.account?.id,
    nextSessionAccount: service.bootstrap(signed.id).data.account,
  }),
);
durableDb.close();
