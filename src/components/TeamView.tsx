import { useEffect, useState } from "react";
import { apiFetch as fetch } from "../api";
import { useAccess } from "../access";
type Member = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  status: string;
};
type Invitation = {
  id: string;
  email: string;
  role: string;
  expiresAt: number;
  acceptedAt?: number;
  revokedAt?: number;
};
type Key = {
  id: string;
  label: string;
  role: string;
  expiresAt: number;
  revokedAt?: number;
};
export function TeamView() {
  const access = useAccess();
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [keys, setKeys] = useState<Key[]>([]);
  const [audit, setAudit] = useState<
    { id: string; at: string; action: string; target: string }[]
  >([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [label, setLabel] = useState("Local MCP client");
  const [keyRole, setKeyRole] = useState("viewer");
  const [days, setDays] = useState(30);
  const [message, setMessage] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  async function request(path: string, method = "GET", body?: unknown) {
    const response = await fetch("/api/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");
    return data;
  }
  async function load() {
    const data = await request("team");
    setMembers(data.members);
    setInvitations(data.invitations);
    setAudit(data.audit);
    setKeys(await request("tokens"));
  }
  useEffect(() => {
    if (!access.team || !access.permissions.includes("team")) return;
    void load().catch((error) => setMessage(error.message));
  }, [access.team, access.role]);
  async function action(work: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await work();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  if (!access.team)
    return (
      <section>
        <h1>Team & access</h1>
        <p style={{ margin: "14px 0", lineHeight: 1.8 }}>
          This server is in single-user local mode. Team permissions are
          available when the server starts in team mode. The hosting guide
          explains owner setup and persistent deployment. Local mode cannot bind
          to a public interface.
        </p>
        <p>No invitations or account permissions are simulated here.</p>
      </section>
    );
  if (!access.permissions.includes("team"))
    return (
      <section>
        <h1>Workspace access</h1>
        <p style={{ margin: "14px 0" }}>
          Your role: <strong>{access.role}</strong>.
        </p>
        <p>
          {access.role === "viewer"
            ? "You can read saved data and download results. Running jobs and changing settings require a different role."
            : "You can run and manage collection jobs. An owner or administrator manages members, settings and API keys."}
        </p>
      </section>
    );
  return (
    <section>
      <h1>Team & access</h1>
      <p style={{ margin: "12px 0 20px", lineHeight: 1.8 }}>
        Roles are enforced by the server for UI, API and MCP requests. Members
        share this one workspace and its saved data. This is not a separate
        workspace for each customer.
      </p>
      {message && (
        <p
          role="status"
          className="card"
          style={{ padding: 14, marginBottom: 16 }}
        >
          {message}
        </p>
      )}
      {secret && (
        <div className="card" style={{ padding: 16, marginBottom: 18 }}>
          <p>
            Copy this code now. It is shown once and is not stored as readable
            text on the server.
          </p>
          <label>
            One-time code
            <input
              className="input"
              style={{ width: "100%", marginTop: 8 }}
              value={secret}
              readOnly
            />
          </label>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button
              className="btn btn-outline"
              onClick={() =>
                void navigator.clipboard
                  .writeText(secret)
                  .then(() =>
                    setMessage(
                      "Code copied. Share it privately with its intended recipient.",
                    ),
                  )
                  .catch(() =>
                    setMessage("Copy unavailable. Select the code manually."),
                  )
              }
            >
              Copy code
            </button>
            <button className="btn btn-ghost" onClick={() => setSecret("")}>
              Hide code
            </button>
          </div>
        </div>
      )}
      <form
        className="card"
        style={{ padding: 20, display: "grid", gap: 12, marginBottom: 20 }}
        onSubmit={(event) => {
          event.preventDefault();
          void action(async () => {
            const invite = await request("team/invitations", "POST", {
              email,
              role,
            });
            setSecret(invite.inviteToken);
            setMessage(
              "Invitation created for " +
                invite.email +
                ". No email was sent. Share the code privately; it expires in seven days.",
            );
            setEmail("");
          });
        }}
      >
        <h2>Invite a member</h2>
        <label>
          Email
          <input
            className="input"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label>
          Invitation role
          <select
            className="input"
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            <option value="viewer">Viewer — read and download</option>
            <option value="developer">Developer — run and manage jobs</option>
            {access.role === "owner" && (
              <option value="admin">
                Admin — settings and team management
              </option>
            )}
          </select>
        </label>
        <button className="btn btn-white" disabled={busy}>
          Create invitation
        </button>
      </form>
      <h2>Members</h2>
      {members.map((member) => (
        <article
          className="card"
          key={member.id}
          style={{ padding: 16, marginTop: 10 }}
        >
          <strong>{member.name}</strong>
          <p style={{ margin: "8px 0", overflowWrap: "anywhere" }}>
            {member.email} · {member.role} · {member.status}
          </p>
          {member.status === "active" &&
            member.userId !== access.userId &&
            member.role !== "owner" &&
            (access.role === "owner" || member.role !== "admin") && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <label>
                  Role for {member.email}
                  <select
                    className="input"
                    value={member.role}
                    disabled={busy}
                    onChange={(event) =>
                      void action(async () => {
                        await request("team/members/" + member.id, "PATCH", {
                          role: event.target.value,
                        });
                        setMessage(
                          "Role updated. New requests use the updated permissions immediately.",
                        );
                      })
                    }
                  >
                    <option value="viewer">Viewer</option>
                    <option value="developer">Developer</option>
                    {access.role === "owner" && (
                      <option value="admin">Admin</option>
                    )}
                  </select>
                </label>
                <button
                  className="btn btn-outline"
                  disabled={busy}
                  onClick={() =>
                    void action(async () => {
                      await request("team/members/" + member.id, "DELETE");
                      setMessage(
                        "Member access revoked. Sessions and API keys can no longer access this workspace.",
                      );
                    })
                  }
                >
                  Revoke access
                </button>
              </div>
            )}
        </article>
      ))}
      <h2 style={{ marginTop: 24 }}>Invitations</h2>
      {invitations
        .filter((invite) => !invite.revokedAt && !invite.acceptedAt)
        .map((invite) => (
          <article
            className="card"
            key={invite.id}
            style={{ padding: 16, marginTop: 10 }}
          >
            <p style={{ overflowWrap: "anywhere" }}>
              {invite.email} · {invite.role} ·{" "}
              {invite.expiresAt > Date.now() ? "expires" : "expired"}{" "}
              {new Date(invite.expiresAt).toLocaleString()}
            </p>
            <button
              className="btn btn-ghost"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await request("team/invitations/" + invite.id, "DELETE");
                  setMessage("Invitation revoked.");
                })
              }
            >
              Revoke invitation
            </button>
          </article>
        ))}
      <form
        className="card"
        style={{ padding: 20, display: "grid", gap: 12, margin: "24px 0 18px" }}
        onSubmit={(event) => {
          event.preventDefault();
          void action(async () => {
            const key = await request("tokens", "POST", {
              label,
              role: keyRole,
              days,
            });
            setSecret(key.value);
            setMessage(
              "API key created. Copy it now; it will not be shown again.",
            );
          });
        }}
      >
        <h2>API and MCP keys</h2>
        <p>
          Keys have limited roles and expire automatically. They cannot manage
          members or mint other keys.
        </p>
        <label>
          Key label
          <input
            className="input"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            required
          />
        </label>
        <label>
          Key permission
          <select
            className="input"
            value={keyRole}
            onChange={(event) => setKeyRole(event.target.value)}
          >
            <option value="viewer">Read only</option>
            <option value="developer">Run and manage jobs</option>
          </select>
        </label>
        <label>
          Expires in days
          <input
            className="input"
            type="number"
            min="1"
            max="90"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          />
        </label>
        <button className="btn btn-white" disabled={busy}>
          Create API key
        </button>
      </form>
      {keys.map((key) => (
        <article
          className="card"
          key={key.id}
          style={{ padding: 16, marginTop: 10 }}
        >
          <p>
            {key.label} · {key.role} ·{" "}
            {key.revokedAt
              ? "revoked"
              : "expires " + new Date(key.expiresAt).toLocaleDateString()}
          </p>
          {!key.revokedAt && (
            <button
              className="btn btn-ghost"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await request("tokens/" + key.id, "DELETE");
                  setMessage("API key revoked immediately.");
                })
              }
            >
              Revoke key
            </button>
          )}
        </article>
      ))}
      <h2 style={{ marginTop: 24 }}>Access activity</h2>
      {audit.slice(0, 50).map((entry) => (
        <p
          key={entry.id}
          style={{ marginTop: 10, fontSize: 13, overflowWrap: "anywhere" }}
        >
          {new Date(entry.at).toLocaleString()} ·{" "}
          {entry.action.replaceAll(".", " ").replaceAll("_", " ")} ·{" "}
          {members.find((member) => member.id === entry.target)?.email ||
            invitations.find((invitation) => invitation.id === entry.target)
              ?.email ||
            keys.find((key) => key.id === entry.target)?.label ||
            "Workspace access"}
        </p>
      ))}
    </section>
  );
}
