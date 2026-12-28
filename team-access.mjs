import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  hashPassword,
  verifyPassword,
  createSessionToken,
} from "./auth-billing-runner.mjs";

const error = (message, status = 400) =>
  Object.assign(new Error(message), { status });
const digest = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");
const token = (prefix) => `${prefix}_${crypto.randomBytes(32).toString("hex")}`;
export const ROLE_PERMISSIONS = Object.freeze({
  owner: ["read", "execute", "edit", "settings", "team", "keys", "export"],
  admin: ["read", "execute", "edit", "settings", "team", "keys", "export"],
  developer: ["read", "execute", "edit"],
  viewer: ["read"],
});
const publicUser = (user, member) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  plan: "free-team",
  creditsUsd: 0,
  role: member.role,
  workspaceId: "workspace",
  permissions: ROLE_PERMISSIONS[member.role],
});
function accountInput(body) {
  if (!body || typeof body !== "object")
    throw error("Account details are required.");
  const email = String(body.email || "")
    .trim()
    .toLowerCase();
  const password = String(body.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    throw error("Enter a valid email address.");
  if (password.length < 12 || password.length > 256)
    throw error("Use a password between 12 and 256 characters.");
  return {
    email,
    password,
    name: String(body.name || email.split("@")[0])
      .trim()
      .slice(0, 100),
  };
}
export function requiredPermission(pathname, method, rpc) {
  if (pathname.startsWith("/api/team")) return "team";
  if (pathname.startsWith("/api/tokens")) return "keys";
  if (pathname === "/api/enterprise/backup") return "export";
  if (
    pathname.startsWith("/api/settings") ||
    pathname.startsWith("/api/webhooks") ||
    pathname.startsWith("/api/billing") ||
    pathname.startsWith("/api/enterprise/proxies")
  )
    return "settings";
  if (pathname === "/api/mcp") {
    if (
      rpc?.method === "tools/call" &&
      !["list-public-providers", "list-datasets"].includes(rpc.params?.name)
    )
      return "execute";
    return "read";
  }
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return "read";
  if (
    pathname === "/api/runs" ||
    pathname === "/api/integrations/import" ||
    /\/(run|baseline)$/.test(pathname)
  )
    return "execute";
  return "edit";
}

export function createTeamAccess({
  db,
  persist,
  mode = "local",
  setupPath,
  setupToken = process.env.CRAWLIX_SETUP_TOKEN,
  now = () => Date.now(),
  sessionHours = 8,
}) {
  if (!["local", "team"].includes(mode))
    throw error("CRAWLIX_AUTH_MODE must be local or team.");
  db.users ||= [];
  db.access ||= {
    version: 1,
    members: [],
    sessions: {},
    invitations: [],
    keys: [],
    audit: [],
  };
  const state = db.access;
  const enabled = mode === "team";
  let bootstrapSecret = setupToken || "";
  const setupRequired = () =>
    !state.members.some(
      (member) => member.status === "active" && member.role === "owner",
    );
  if (enabled && setupRequired() && !bootstrapSecret) {
    fs.mkdirSync(path.dirname(setupPath), { recursive: true, mode: 0o700 });
    if (fs.existsSync(setupPath))
      bootstrapSecret = fs.readFileSync(setupPath, "utf8").trim();
    else {
      bootstrapSecret = token("setup");
      fs.writeFileSync(setupPath, bootstrapSecret, { mode: 0o600, flag: "wx" });
    }
  }
  const attempts = new Map();
  function throttle(req) {
    const key = req.socket.remoteAddress || "local";
    const current = attempts.get(key);
    const window =
      !current || current.until <= now()
        ? { count: 0, until: now() + 15 * 60_000 }
        : current;
    window.count++;
    attempts.set(key, window);
    if (window.count > 20)
      throw error("Too many sign-in attempts. Try again in 15 minutes.", 429);
  }
  function audit(actor, action, target) {
    state.audit.unshift({
      id: crypto.randomUUID(),
      at: new Date(now()).toISOString(),
      actorId: actor?.user?.id || null,
      action,
      target,
    });
    state.audit = state.audit.slice(0, 500);
  }
  function session(user, member) {
    const value = createSessionToken();
    const expiresAt =
      now() + Math.min(24, Math.max(1, sessionHours)) * 3600_000;
    for (const [key, item] of Object.entries(state.sessions))
      if (item.expiresAt <= now()) delete state.sessions[key];
    state.sessions[digest(value)] = {
      userId: user.id,
      expiresAt,
      createdAt: now(),
    };
    return {
      token: value,
      user: publicUser(user, member),
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }
  function authenticate(req) {
    const auth = String(req.headers.authorization || "");
    if (!auth.startsWith("Bearer "))
      throw error("Sign in to access this workspace.", 401);
    const hashed = digest(auth.slice(7).trim());
    const sessionRecord = state.sessions[hashed];
    const key = state.keys.find(
      (key) => key.digest === hashed && !key.revokedAt && key.expiresAt > now(),
    );
    const uid =
      sessionRecord?.expiresAt > now() ? sessionRecord.userId : key?.createdBy;
    const user = db.users.find((user) => user.id === uid);
    const member = state.members.find(
      (member) => member.userId === uid && member.status === "active",
    );
    if (!user || !member || !ROLE_PERMISSIONS[member.role])
      throw error(
        "Your session expired or workspace access was revoked. Sign in again.",
        401,
      );
    const permissions = ROLE_PERMISSIONS[member.role].filter(
      (permission) => !key || ROLE_PERMISSIONS[key.role].includes(permission),
    );
    return {
      user,
      member,
      permissions,
      keyId: key?.id || null,
      sessionDigest: sessionRecord ? hashed : null,
    };
  }
  function describe(principal) {
    return {
      ...publicUser(principal.user, principal.member),
      role: principal.keyId
        ? principal.permissions.includes("execute")
          ? "developer"
          : "viewer"
        : principal.member.role,
      permissions: principal.permissions,
    };
  }
  function requirePermission(principal, permission) {
    if (!principal.permissions.includes(permission))
      throw error(
        `Your ${principal.keyId ? "API key scope" : principal.member.role + " role"} cannot perform this action.`,
        403,
      );
  }
  async function authorize(req, pathname, method, readBody) {
    if (
      !enabled ||
      !pathname.startsWith("/api/") ||
      ["/api/health", "/api/auth/status"].includes(pathname) ||
      (method === "GET" &&
        ["/api/providers", "/api/integrations"].includes(pathname))
    )
      return null;
    const principal = authenticate(req);
    requirePermission(
      principal,
      requiredPermission(
        pathname,
        method,
        pathname === "/api/mcp" ? await readBody(req) : undefined,
      ),
    );
    return principal;
  }
  function revokeUser(userId) {
    for (const [key, item] of Object.entries(state.sessions))
      if (item.userId === userId) delete state.sessions[key];
    for (const key of state.keys)
      if (key.createdBy === userId) key.revokedAt = now();
  }
  function canManage(principal, role) {
    requirePermission(principal, "team");
    if (principal.keyId)
      throw error("Sign in with an account to manage members.", 403);
    if (
      role === "owner" ||
      (principal.member.role !== "owner" && role === "admin")
    )
      throw error(
        "Only the owner can manage administrators. The workspace owner cannot be removed or demoted.",
        403,
      );
  }
  async function handle(req, res, pathname, method, readBody, send) {
    if (pathname === "/api/auth/status" && method === "GET") {
      send(res, 200, {
        mode,
        teamEnabled: enabled,
        setupRequired: enabled && setupRequired(),
        openRegistration: !enabled,
      });
      return true;
    }
    if (!enabled) return false;
    if (
      ["/api/auth/setup", "/api/auth/register", "/api/auth/login"].includes(
        pathname,
      ) &&
      method === "POST"
    ) {
      throttle(req);
      const body = await readBody(req);
      if (pathname === "/api/auth/login") {
        const email = String(body?.email || "")
          .trim()
          .toLowerCase();
        const user = db.users.find((user) => user.email === email);
        const member =
          user &&
          state.members.find(
            (member) => member.userId === user.id && member.status === "active",
          );
        if (
          !user ||
          !member ||
          !verifyPassword(String(body.password || ""), user.passwordHash)
        )
          throw error("Invalid email, password or workspace access.", 401);
        const result = session(user, member);
        audit({ user }, "session.created", member.id);
        persist();
        send(res, 200, result);
        return true;
      }
      const values = accountInput(body);
      let invitation;
      if (pathname === "/api/auth/setup") {
        if (!setupRequired())
          throw error("Workspace setup is already complete.", 409);
        if (
          !bootstrapSecret ||
          digest(body.setupToken || "") !== digest(bootstrapSecret)
        )
          throw error("The server setup code is invalid.", 403);
      } else {
        invitation = state.invitations.find(
          (invitation) =>
            invitation.digest === digest(body.inviteToken || "") &&
            invitation.email === values.email &&
            !invitation.revokedAt &&
            !invitation.acceptedAt &&
            invitation.expiresAt > now(),
        );
        if (!invitation)
          throw error(
            "A valid, unexpired invitation matching your email is required.",
            403,
          );
      }
      let user = db.users.find((user) => user.email === values.email);
      if (user && !verifyPassword(values.password, user.passwordHash))
        throw error(
          "This account already exists. Use its current password to accept access.",
          401,
        );
      if (!user) {
        user = {
          id: `usr_${crypto.randomBytes(8).toString("hex")}`,
          name: values.name,
          email: values.email,
          passwordHash: hashPassword(values.password),
          plan: "free-team",
          creditsUsd: 0,
        };
        db.users.push(user);
      }
      let member = state.members.find((member) => member.userId === user.id);
      if (member?.status === "active")
        throw error("This account already has workspace access.", 409);
      if (!member) {
        member = {
          id: crypto.randomUUID(),
          userId: user.id,
          email: user.email,
          name: user.name,
        };
        state.members.push(member);
      }
      Object.assign(member, {
        role: invitation?.role || "owner",
        status: "active",
        joinedAt: new Date(now()).toISOString(),
      });
      if (invitation) invitation.acceptedAt = now();
      else {
        bootstrapSecret = "";
        if (setupPath && fs.existsSync(setupPath)) fs.unlinkSync(setupPath);
      }
      const result = session(user, member);
      audit(
        { user },
        invitation ? "member.joined" : "workspace.initialized",
        member.id,
      );
      persist();
      send(res, 201, result);
      return true;
    }
    if (pathname === "/api/auth/me" && method === "GET") {
      const principal = authenticate(req);
      send(res, 200, {
        user: describe(principal),
        permissions: principal.permissions,
        mode,
      });
      return true;
    }
    if (pathname === "/api/auth/logout" && method === "POST") {
      const raw = String(req.headers.authorization || "").replace(
        /^Bearer /,
        "",
      );
      delete state.sessions[digest(raw)];
      persist();
      send(res, 200, { ok: true });
      return true;
    }
    if (pathname.startsWith("/api/team")) {
      const principal = authenticate(req);
      requirePermission(principal, "team");
      if (principal.keyId)
        throw error("Use an account session to manage the team.", 403);
      if (pathname === "/api/team" && method === "GET") {
        send(res, 200, {
          members: state.members.map((member) => ({ ...member })),
          invitations: state.invitations.map(
            ({ digest, ...invitation }) => invitation,
          ),
          audit: state.audit,
          roles: ["admin", "developer", "viewer"],
          workspace: { id: "workspace", name: "Crawlix team workspace" },
        });
        return true;
      }
      if (pathname === "/api/team/invitations" && method === "POST") {
        const body = await readBody(req);
        const email = String(body.email || "")
          .trim()
          .toLowerCase();
        const role = body.role || "viewer";
        if (
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          !["admin", "developer", "viewer"].includes(role)
        )
          throw error("Enter a valid email and supported team role.");
        canManage(principal, role);
        if (
          state.members.some(
            (member) => member.email === email && member.status === "active",
          ) ||
          state.invitations.some(
            (invitation) =>
              invitation.email === email &&
              !invitation.revokedAt &&
              !invitation.acceptedAt &&
              invitation.expiresAt > now(),
          )
        )
          throw error(
            "This email already has access or an outstanding invitation.",
            409,
          );
        const value = token("invite");
        const invitation = {
          id: crypto.randomUUID(),
          email,
          role,
          digest: digest(value),
          createdBy: principal.user.id,
          createdAt: now(),
          expiresAt: now() + 7 * 86400_000,
        };
        state.invitations.push(invitation);
        audit(principal, "invitation.created", invitation.id);
        persist();
        const { digest: ignored, ...metadata } = invitation;
        send(res, 201, {
          ...metadata,
          inviteToken: value,
          delivery: "Copy and share privately; no email was sent.",
        });
        return true;
      }
      const inviteMatch = pathname.match(/^\/api\/team\/invitations\/([^/]+)$/);
      if (inviteMatch && method === "DELETE") {
        const invitation = state.invitations.find(
          (invitation) => invitation.id === inviteMatch[1],
        );
        if (!invitation) throw error("Invitation not found.", 404);
        canManage(principal, invitation.role);
        invitation.revokedAt = now();
        audit(principal, "invitation.revoked", invitation.id);
        persist();
        send(res, 200, { ok: true });
        return true;
      }
      const memberMatch = pathname.match(/^\/api\/team\/members\/([^/]+)$/);
      if (memberMatch && ["PATCH", "DELETE"].includes(method)) {
        const member = state.members.find(
          (member) => member.id === memberMatch[1],
        );
        if (!member) throw error("Member not found.", 404);
        canManage(principal, member.role);
        if (member.userId === principal.user.id)
          throw error(
            "You cannot change your own role or remove your own access.",
            403,
          );
        if (method === "DELETE") {
          member.status = "revoked";
          revokeUser(member.userId);
          audit(principal, "member.revoked", member.id);
        } else {
          const body = await readBody(req);
          if (!["admin", "developer", "viewer"].includes(body.role))
            throw error("Choose admin, developer or viewer.");
          canManage(principal, body.role);
          member.role = body.role;
          audit(principal, "member.role_changed", member.id);
        }
        persist();
        send(res, 200, { ...member });
        return true;
      }
    }
    if (pathname.startsWith("/api/tokens")) {
      const principal = authenticate(req);
      requirePermission(principal, "keys");
      if (principal.keyId)
        throw error("Use an account session to manage API keys.", 403);
      if (pathname === "/api/tokens" && method === "GET") {
        send(
          res,
          200,
          state.keys.map(({ digest, ...key }) => key),
        );
        return true;
      }
      if (pathname === "/api/tokens" && method === "POST") {
        const body = await readBody(req);
        const role = body.role || "viewer";
        if (!["viewer", "developer"].includes(role))
          throw error(
            "API keys may have viewer or developer permissions only.",
          );
        const days = Number(body.days ?? 30);
        if (!Number.isInteger(days) || days < 1 || days > 90)
          throw error("Choose an expiry from 1 to 90 days.");
        const value = token("crawlix");
        const key = {
          id: crypto.randomUUID(),
          label: String(body.label || "API client").slice(0, 80),
          role,
          digest: digest(value),
          createdBy: principal.user.id,
          createdAt: now(),
          expiresAt: now() + days * 86400_000,
        };
        state.keys.push(key);
        audit(principal, "key.created", key.id);
        persist();
        const { digest: ignored, ...metadata } = key;
        send(res, 201, { ...metadata, value });
        return true;
      }
      if (method === "DELETE") {
        const key = state.keys.find(
          (key) => key.id === pathname.split("/").pop(),
        );
        if (!key) throw error("API key not found.", 404);
        key.revokedAt = now();
        audit(principal, "key.revoked", key.id);
        persist();
        send(res, 200, { ok: true });
        return true;
      }
    }
    return false;
  }
  return {
    enabled,
    mode,
    handle,
    authorize,
    authenticate,
    publicUser,
    describe,
    setupRequired,
    requirePermission,
  };
}
