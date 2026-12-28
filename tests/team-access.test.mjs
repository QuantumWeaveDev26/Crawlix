import { test } from "node:test";
import assert from "node:assert/strict";
import { createTeamAccess, requiredPermission } from "../team-access.mjs";
const password = "Only-A-Test-Password-2026!";
function fixture() {
  let time = 1000000,
    ip = 0;
  const db = { users: [] };
  const access = createTeamAccess({
    db,
    persist: () => {},
    mode: "team",
    setupToken: "fixture-setup-token",
    now: () => time,
  });
  const req = (value) => ({
    headers: value ? { authorization: "Bearer " + value } : {},
    socket: { remoteAddress: "fixture-" + ip++ },
  });
  async function call(route, method, body, value) {
    const response = {};
    await access.handle(
      req(value),
      response,
      route,
      method,
      async () => body,
      (response, status, data) => Object.assign(response, { status, data }),
    );
    return response;
  }
  return { db, access, req, call, advance: (ms) => (time += ms) };
}
async function owner(f) {
  return (
    await f.call("/api/auth/setup", "POST", {
      email: "owner@example.test",
      name: "Owner",
      password,
      setupToken: "fixture-setup-token",
    })
  ).data;
}
async function member(
  f,
  ownerToken,
  role = "viewer",
  email = role + "@example.test",
) {
  const invite = (
    await f.call("/api/team/invitations", "POST", { email, role }, ownerToken)
  ).data;
  const joined = (
    await f.call("/api/auth/register", "POST", {
      email,
      password,
      inviteToken: invite.inviteToken,
      role: "owner",
    })
  ).data;
  return joined;
}
test("owner setup needs the one-time server code and cannot be replayed", async () => {
  const f = fixture();
  await assert.rejects(
    f.call("/api/auth/setup", "POST", {
      email: "a@example.test",
      password,
      setupToken: "wrong",
    }),
    { status: 403 },
  );
  const first = await owner(f);
  assert.equal(first.user.role, "owner");
  await assert.rejects(
    f.call("/api/auth/setup", "POST", {
      email: "a@example.test",
      password,
      setupToken: "fixture-setup-token",
    }),
    { status: 409 },
  );
  assert.ok(!JSON.stringify(f.db).includes(first.token));
});
test("invitations are email-bound, expire, are single-use and ignore requested escalation", async () => {
  const f = fixture();
  const initial = await owner(f);
  const invite = (
    await f.call(
      "/api/team/invitations",
      "POST",
      { email: "read@example.test", role: "viewer" },
      initial.token,
    )
  ).data;
  await assert.rejects(
    f.call("/api/auth/register", "POST", {
      email: "wrong@example.test",
      password,
      inviteToken: invite.inviteToken,
    }),
    { status: 403 },
  );
  const joined = (
    await f.call("/api/auth/register", "POST", {
      email: "read@example.test",
      password,
      inviteToken: invite.inviteToken,
      role: "owner",
    })
  ).data;
  assert.equal(joined.user.role, "viewer");
  await assert.rejects(
    f.call("/api/auth/register", "POST", {
      email: "read@example.test",
      password,
      inviteToken: invite.inviteToken,
    }),
    { status: 403 },
  );
  assert.ok(!JSON.stringify(f.db).includes(invite.inviteToken));
});
test("anonymous and removed accounts cannot authorize workspace API calls", async () => {
  const f = fixture();
  const first = await owner(f);
  const viewer = await member(f, first.token);
  await assert.rejects(
    f.access.authorize(f.req(), "/api/datasets", "GET", () => {}),
    { status: 401 },
  );
  const entry = f.db.access.members.find(
    (entry) => entry.userId === viewer.user.id,
  );
  await f.call("/api/team/members/" + entry.id, "DELETE", {}, first.token);
  await assert.rejects(
    f.access.authorize(f.req(viewer.token), "/api/datasets", "GET", () => {}),
    { status: 401 },
  );
});
test("viewer roles read data but cannot execute MCP tools or mutate through API routes", async () => {
  const f = fixture();
  const first = await owner(f);
  const viewer = await member(f, first.token);
  for (const [route, method] of [
    ["/api/runs", "POST"],
    ["/api/schedules", "POST"],
    ["/api/settings", "PATCH"],
    ["/api/datasets/one", "DELETE"],
    ["/api/enterprise/jobs", "POST"],
  ])
    await assert.rejects(
      f.access.authorize(f.req(viewer.token), route, method, () => {}),
      { status: 403 },
    );
  await f.access.authorize(
    f.req(viewer.token),
    "/api/datasets/one",
    "GET",
    () => {},
  );
  await f.access.authorize(
    f.req(viewer.token),
    "/api/mcp",
    "POST",
    async () => ({ method: "tools/call", params: { name: "list-datasets" } }),
  );
  await assert.rejects(
    f.access.authorize(f.req(viewer.token), "/api/mcp", "POST", async () => ({
      method: "tools/call",
      params: { name: "run-public-actor" },
    })),
    { status: 403 },
  );
});
test("developers run jobs but cannot manage team, secrets or account settings", async () => {
  const f = fixture();
  const first = await owner(f);
  const developer = await member(f, first.token, "developer");
  await f.access.authorize(
    f.req(developer.token),
    "/api/runs",
    "POST",
    () => {},
  );
  for (const route of [
    "/api/team",
    "/api/tokens",
    "/api/webhooks",
    "/api/enterprise/backup",
  ])
    await assert.rejects(
      f.access.authorize(f.req(developer.token), route, "GET", () => {}),
      { status: 403 },
    );
});
test("administrators cannot alter the owner or promote administrators", async () => {
  const f = fixture();
  const first = await owner(f);
  const admin = await member(f, first.token, "admin");
  const ownerMember = f.db.access.members.find(
    (entry) => entry.role === "owner",
  );
  await assert.rejects(
    f.call("/api/team/members/" + ownerMember.id, "DELETE", {}, admin.token),
    { status: 403 },
  );
  await assert.rejects(
    f.call(
      "/api/team/invitations",
      "POST",
      { email: "another@example.test", role: "admin" },
      admin.token,
    ),
    { status: 403 },
  );
  await assert.rejects(
    f.call(
      "/api/team/members/" + ownerMember.id,
      "PATCH",
      { role: "viewer" },
      first.token,
    ),
    { status: 403 },
  );
});
test("role changes apply to existing sessions immediately", async () => {
  const f = fixture();
  const first = await owner(f);
  const developer = await member(f, first.token, "developer");
  const entry = f.db.access.members.find(
    (entry) => entry.userId === developer.user.id,
  );
  await f.call(
    "/api/team/members/" + entry.id,
    "PATCH",
    { role: "viewer" },
    first.token,
  );
  await assert.rejects(
    f.access.authorize(f.req(developer.token), "/api/runs", "POST", () => {}),
    { status: 403 },
  );
  await f.access.authorize(
    f.req(developer.token),
    "/api/runs",
    "GET",
    () => {},
  );
});
test("API keys are hashed, expire, downscope their creator and revoke immediately", async () => {
  const f = fixture();
  const first = await owner(f);
  const issued = (
    await f.call(
      "/api/tokens",
      "POST",
      { label: "Reader", role: "viewer", days: 1 },
      first.token,
    )
  ).data;
  assert.ok(!JSON.stringify(f.db).includes(issued.value));
  await f.access.authorize(
    f.req(issued.value),
    "/api/datasets",
    "GET",
    () => {},
  );
  await assert.rejects(
    f.access.authorize(f.req(issued.value), "/api/runs", "POST", () => {}),
    { status: 403 },
  );
  const me = (await f.call("/api/auth/me", "GET", {}, issued.value)).data;
  assert.equal(me.user.role, "viewer");
  assert.deepEqual(me.user.permissions, ["read"]);
  const listed = (await f.call("/api/tokens", "GET", {}, first.token)).data;
  assert.equal(listed[0].value, undefined);
  assert.equal(listed[0].digest, undefined);
  await f.call("/api/tokens/" + issued.id, "DELETE", {}, first.token);
  await assert.rejects(
    f.access.authorize(f.req(issued.value), "/api/datasets", "GET", () => {}),
    { status: 401 },
  );
  const second = (
    await f.call(
      "/api/tokens",
      "POST",
      { role: "developer", days: 1 },
      first.token,
    )
  ).data;
  f.advance(86400_001);
  await assert.rejects(
    f.access.authorize(f.req(second.value), "/api/runs", "GET", () => {}),
    { status: 401 },
  );
});
test("sessions expire, logout revokes, and authentication data does not contain raw passwords", async () => {
  const f = fixture();
  const first = await owner(f);
  await f.call("/api/auth/logout", "POST", {}, first.token);
  await assert.rejects(
    f.access.authorize(f.req(first.token), "/api/runs", "GET", () => {}),
    { status: 401 },
  );
  const login = (
    await f.call("/api/auth/login", "POST", {
      email: first.user.email,
      password,
    })
  ).data;
  f.advance(8 * 3600000 + 1);
  await assert.rejects(
    f.access.authorize(f.req(login.token), "/api/runs", "GET", () => {}),
    { status: 401 },
  );
  assert.ok(!JSON.stringify(f.db).includes(password));
});
test("invitation revocation and expiry prevent account creation", async () => {
  const f = fixture();
  const first = await owner(f);
  const invite = (
    await f.call(
      "/api/team/invitations",
      "POST",
      { email: "one@example.test", role: "viewer" },
      first.token,
    )
  ).data;
  await f.call("/api/team/invitations/" + invite.id, "DELETE", {}, first.token);
  await assert.rejects(
    f.call("/api/auth/register", "POST", {
      email: invite.email,
      password,
      inviteToken: invite.inviteToken,
    }),
    { status: 403 },
  );
  const second = (
    await f.call(
      "/api/team/invitations",
      "POST",
      { email: "two@example.test", role: "viewer" },
      first.token,
    )
  ).data;
  f.advance(7 * 86400000 + 1);
  await assert.rejects(
    f.call("/api/auth/register", "POST", {
      email: second.email,
      password,
      inviteToken: second.inviteToken,
    }),
    { status: 403 },
  );
});
test("unknown mutation routes require edit permission instead of falling through anonymously", () => {
  assert.equal(requiredPermission("/api/future-feature", "POST"), "edit");
  assert.equal(requiredPermission("/api/enterprise/backup", "GET"), "export");
  assert.equal(requiredPermission("/api/webhooks", "GET"), "settings");
});
