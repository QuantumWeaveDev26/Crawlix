import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import lockfile from "proper-lockfile";
import { snapshot, restore } from "../scripts/workspace-snapshot.mjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
const port = process.env.TEAM_TEST_PORT || "5201";
const directory = fs.mkdtempSync(path.join(tmpdir(), "crawlix-team-"));
const database = path.join(directory, "db.json");
const base = `http://127.0.0.1:${port}/api/`;
const password = "Crawlix-Test-Only-Password-2026!";
const report = {
  at: new Date().toISOString(),
  mode: "team",
  paidApis: false,
  externalInvitationsSent: false,
  checks: [],
  datasets: [],
};
let child, owner, developer, viewer, admin;
function pass(name) {
  report.checks.push(name);
  console.log("PASS " + name);
}
async function start() {
  child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: port,
      HOST: "127.0.0.1",
      CRAWLIX_AUTH_MODE: "team",
      CRAWLIX_SETUP_TOKEN: "",
      CRAWLIX_ALLOWED_ORIGINS: "https://trusted.example",
      CRAWLIX_DB_PATH: database,
    },
    windowsHide: true,
    stdio: "pipe",
  });
  await new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("error", reject);
    child.once("exit", (code) =>
      reject(new Error("Team server exited " + code)),
    );
  });
}
async function stop() {
  if (child && !child.killed) {
    const closed = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await closed;
  }
}
async function api(route, method = "GET", body, token, extra = {}) {
  const response = await fetch(base + route, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...extra,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: await response.json() };
}
async function ok(route, method = "GET", body, token, status = 200) {
  const result = await api(route, method, body, token);
  assert.equal(result.status, status, result.data.error);
  return result.data;
}
async function join(role) {
  const email = role + "@team-verification.test";
  const invitation = await ok(
    "team/invitations",
    "POST",
    { email, role },
    owner.token,
    201,
  );
  const result = await ok(
    "auth/register",
    "POST",
    {
      email,
      password,
      name: role + " verification",
      inviteToken: invitation.inviteToken,
      role: "owner",
    },
    undefined,
    201,
  );
  assert.equal(result.user.role, role);
  return result;
}
async function until(check, timeout = 60000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Timed out waiting for scheduled team execution.");
}
try {
  await start();
  assert.equal((await ok("auth/status")).setupRequired, true);
  assert.equal((await api("bootstrap")).status, 401);
  assert.equal((await api("datasets")).status, 401);
  assert.equal(
    (
      await api("auth/register", "POST", {
        email: "outsider@example.test",
        password,
      })
    ).status,
    403,
  );
  pass("Team workspace denies anonymous reads and open registration");
  const setupCode = fs.readFileSync(database + ".setup-token", "utf8");
  assert.equal(
    (
      await api("auth/setup", "POST", {
        email: "owner@team-verification.test",
        password,
        setupToken: "wrong",
      })
    ).status,
    403,
  );
  owner = await ok(
    "auth/setup",
    "POST",
    {
      email: "owner@team-verification.test",
      name: "Owner verification",
      password,
      setupToken: setupCode,
    },
    undefined,
    201,
  );
  assert.equal(owner.user.role, "owner");
  assert.equal(fs.existsSync(database + ".setup-token"), false);
  assert.equal(
    (
      await api("auth/setup", "POST", {
        email: owner.user.email,
        password,
        setupToken: setupCode,
      })
    ).status,
    409,
  );
  pass(
    "Owner setup requires the private one-time code and removes it after use",
  );
  const localAttempt = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: "5203",
      HOST: "127.0.0.1",
      CRAWLIX_AUTH_MODE: "local",
      CRAWLIX_DB_PATH: database,
    },
    windowsHide: true,
    stdio: "pipe",
  });
  let localError = "";
  localAttempt.stderr.on("data", (chunk) => {
    localError += chunk;
  });
  const localExit = await new Promise((resolve) =>
    localAttempt.once("exit", resolve),
  );
  assert.notEqual(localExit, 0);
  assert.match(localError, /team-protected database/);
  pass("Local mode cannot reopen a team database and bypass authorization");
  developer = await join("developer");
  viewer = await join("viewer");
  admin = await join("admin");
  pass(
    "Real invitation acceptance creates the three limited roles and ignores role injection",
  );
  const run = await ok(
    "runs",
    "POST",
    {
      actorId: "website-content-crawler",
      input: { url: "https://example.com", maxCrawlPages: 1 },
    },
    developer.token,
    201,
  );
  assert.equal(run.dataset.items[0].title, "Example Domain");
  assert.deepEqual(
    await ok("datasets/" + run.dataset.id, "GET", undefined, viewer.token),
    run.dataset,
  );
  report.datasets.push({ id: run.dataset.id, rows: 1, type: "public-website" });
  pass(
    "Developer runs real public extraction; viewer reads the exact persisted dataset",
  );
  const imported = await ok(
    "integrations/import",
    "POST",
    {
      provider: "google-sheets",
      input: {
        url: "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0",
      },
    },
    developer.token,
    201,
  );
  assert.equal(imported.dataset.items.length, 30);
  assert.deepEqual(
    await ok("datasets/" + imported.dataset.id, "GET", undefined, viewer.token),
    imported.dataset,
  );
  report.datasets.push({
    id: imported.dataset.id,
    rows: 30,
    type: "public-google-sheet",
  });
  pass(
    "Authenticated public Sheets import saves 30 real rows readable by the shared team",
  );
  for (const [route, method, body] of [
    [
      "runs",
      "POST",
      {
        actorId: "website-content-crawler",
        input: { url: "https://example.com" },
      },
    ],
    ["schedules", "POST", {}],
    ["settings", "PATCH", { dailyCapUsd: 999 }],
    ["datasets/" + run.dataset.id, "DELETE"],
    ["enterprise/jobs", "POST", { urls: ["https://example.com"] }],
    ["queue", "POST", { url: "https://example.com" }],
  ])
    assert.equal((await api(route, method, body, viewer.token)).status, 403);
  for (const route of ["team", "tokens", "webhooks", "enterprise/backup"])
    assert.equal(
      (await api(route, "GET", undefined, developer.token)).status,
      403,
    );
  pass(
    "REST permissions block viewer writes and developer access to administration or secret destinations",
  );
  const bootstrap = await ok("bootstrap", "GET", undefined, viewer.token);
  assert.deepEqual(bootstrap.tokens, []);
  assert.equal(bootstrap.access.user.role, "viewer");
  assert.ok(!JSON.stringify(bootstrap).includes(owner.token));
  pass(
    "Bootstrap contains only authorized workspace data and no session/API-key values",
  );
  const rpcDenied = await api(
    "mcp",
    "POST",
    {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "run-public-actor",
        arguments: {
          actorId: "website-content-crawler",
          input: { url: "https://example.com" },
        },
      },
    },
    viewer.token,
  );
  assert.equal(rpcDenied.status, 403);
  const readKey = await ok(
    "tokens",
    "POST",
    { label: "Read-only MCP test", role: "viewer", days: 1 },
    owner.token,
    201,
  );
  const client = new Client({
    name: "crawlix-team-verification",
    version: "1.0.0",
  });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + "mcp"), {
      requestInit: { headers: { Authorization: "Bearer " + readKey.value } },
    }),
  );
  assert.equal((await client.listTools()).tools.length, 5);
  const listed = await client.callTool({
    name: "list-datasets",
    arguments: {},
  });
  assert.ok(JSON.stringify(listed).includes(imported.dataset.id));
  await client.close();
  pass(
    "Real MCP SDK uses a scoped read-only key; viewer execution is rejected",
  );
  const keys = await ok("tokens", "GET", undefined, owner.token);
  assert.equal(keys[0].digest, undefined);
  assert.equal(keys[0].value, undefined);
  assert.equal(
    (
      await api(
        "runs",
        "POST",
        { input: { url: "https://example.com" } },
        readKey.value,
      )
    ).status,
    403,
  );
  await ok("tokens/" + readKey.id, "DELETE", undefined, owner.token);
  assert.equal(
    (await api("datasets/" + run.dataset.id, "GET", undefined, readKey.value))
      .status,
    401,
  );
  pass(
    "API-key lists omit secrets and revocation takes effect on the next request",
  );
  const team = await ok("team", "GET", undefined, owner.token);
  const ownerMember = team.members.find((member) => member.role === "owner");
  const developerMember = team.members.find(
    (member) => member.userId === developer.user.id,
  );
  const viewerMember = team.members.find(
    (member) => member.userId === viewer.user.id,
  );
  assert.equal(
    (
      await api(
        "team/members/" + ownerMember.id,
        "DELETE",
        undefined,
        admin.token,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await api(
        "team/members/" + ownerMember.id,
        "PATCH",
        { role: "viewer" },
        owner.token,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await api(
        "team/invitations",
        "POST",
        { email: "privileged@example.test", role: "admin" },
        admin.token,
      )
    ).status,
    403,
  );
  await ok(
    "team/members/" + developerMember.id,
    "PATCH",
    { role: "viewer" },
    owner.token,
  );
  assert.equal(
    (
      await api(
        "runs",
        "POST",
        { input: { url: "https://example.com" } },
        developer.token,
      )
    ).status,
    403,
  );
  await ok(
    "team/members/" + developerMember.id,
    "PATCH",
    { role: "developer" },
    owner.token,
  );
  pass(
    "Role updates affect existing sessions immediately; owner/admin boundaries prevent lockout or escalation",
  );
  const schedule = await ok(
    "schedules",
    "POST",
    {
      name: "Authenticated automatic website check",
      actorId: "website-content-crawler",
      input: { url: "https://example.com" },
      cron: "*/10 * * * * *",
      timezone: "UTC",
      enabled: true,
    },
    developer.token,
    201,
  );
  const finished = await until(async () => {
    const row = (await ok("schedules", "GET", undefined, viewer.token)).find(
      (row) => row.id === schedule.id,
    );
    return row.lastStatus === "SUCCEEDED" ? row : false;
  });
  await ok(
    "schedules/" + schedule.id,
    "PATCH",
    { enabled: false },
    developer.token,
  );
  assert.equal(
    (
      await ok(
        "datasets/" + finished.lastDatasetId,
        "GET",
        undefined,
        viewer.token,
      )
    ).items[0].title,
    "Example Domain",
  );
  pass(
    "Scheduled work runs independently of signed-in browser requests and saves real team-readable results",
  );
  const invalidOrigin = await api("bootstrap", "GET", undefined, owner.token, {
    Origin: "https://untrusted.example",
  });
  assert.equal(invalidOrigin.status, 403);
  pass("Unapproved browser origins are rejected even with a valid session");
  const preflight = await fetch(base + "bootstrap", {
    method: "OPTIONS",
    headers: {
      Origin: "https://trusted.example",
      "Access-Control-Request-Headers": "authorization",
      "Access-Control-Request-Method": "GET",
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(
    preflight.headers.get("access-control-allow-origin"),
    "https://trusted.example",
  );
  const corsRead = await fetch(base + "bootstrap", {
    headers: {
      Origin: "https://trusted.example",
      Authorization: "Bearer " + owner.token,
    },
  });
  assert.equal(corsRead.status, 200);
  assert.equal(
    corsRead.headers.get("access-control-allow-origin"),
    "https://trusted.example",
  );
  pass(
    "Explicitly configured frontend origins receive valid authenticated CORS and preflight headers",
  );

  await assert.rejects(
    lockfile.lock(database, { realpath: false, retries: 0 }),
    { code: "ELOCKED" },
  );
  pass("The active team database has a single-writer lock");
  const backupPath = snapshot(database, path.join(directory, "backups"));
  const restoredPath = restore(
    backupPath,
    path.join(directory, "restored.json"),
  );
  assert.throws(() => restore(backupPath, restoredPath));
  const restored = JSON.parse(fs.readFileSync(restoredPath));
  assert.equal(restored.datasets[imported.dataset.id].items.length, 30);
  assert.equal(restored.access.members.length, 4);
  assert.deepEqual(restored.access.sessions, {});
  assert.ok(restored.access.keys.every((key) => key.revokedAt));
  assert.ok(restored.schedules.every((row) => !row.enabled));
  pass(
    "Private snapshot restore preserves real data and roles while revoking sessions/keys and pausing schedules",
  );
  await ok("team/members/" + viewerMember.id, "DELETE", undefined, owner.token);
  assert.equal(
    (await api("datasets/" + run.dataset.id, "GET", undefined, viewer.token))
      .status,
    401,
  );
  pass("Member removal immediately revokes the member session");
  const disk = fs.readFileSync(database, "utf8");
  for (const value of [
    owner.token,
    developer.token,
    readKey.value,
    password,
    setupCode,
  ])
    assert.ok(!disk.includes(value));
  assert.ok(
    (await ok("team", "GET", undefined, owner.token)).audit.some(
      (entry) => entry.action === "member.role_changed",
    ),
  );
  pass(
    "Sessions, invitations and API keys are stored as digests; access changes are audited",
  );
  await stop();
  await start();
  assert.equal(
    (await ok("auth/me", "GET", undefined, owner.token)).user.role,
    "owner",
  );
  assert.equal(
    (
      await ok(
        "datasets/" + imported.dataset.id,
        "GET",
        undefined,
        developer.token,
      )
    ).items.length,
    30,
  );
  assert.equal(
    (await api("datasets/" + run.dataset.id, "GET", undefined, viewer.token))
      .status,
    401,
  );
  assert.ok(
    (await ok("schedules", "GET", undefined, owner.token)).every(
      (row) => !row.enabled,
    ),
  );
  pass(
    "Roles, revocation, sessions and real datasets survive a complete server-process restart",
  );
  await ok("auth/logout", "POST", {}, developer.token);
  assert.equal(
    (await api("bootstrap", "GET", undefined, developer.token)).status,
    401,
  );
  pass("Logout invalidates the persisted session");
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.error = error.message;
  throw error;
} finally {
  await stop();
  fs.mkdirSync("outputs", { recursive: true });
  fs.writeFileSync(
    "outputs/team-verification.json",
    JSON.stringify(report, null, 2),
  );
}
