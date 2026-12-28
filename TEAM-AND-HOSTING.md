# Team permissions and hosting preparation

No remote deployment was performed. Hosting was deferred by the user. These features work locally and can be used on a persistent server later. They use free open-source dependencies; no paid API, hosting account, email provider or external invitation was activated.

## Scope and roles

This release protects one shared workspace. Every invited active member can read that workspace's saved collection data. Separate customer workspaces, SSO, password-reset email and ownership transfer are not implemented.

| Role | Read/download data | Run/edit jobs, tasks, schedules and stored data | Workspace settings/webhooks and data export | Members and API keys |
| --- | --- | --- | --- | --- |
| Viewer | Yes | No | No | No |
| Developer | Yes | Yes | No | No |
| Admin | Yes | Yes | Yes | Developer/viewer members and scoped keys |
| Owner | Yes | Yes | Yes | Admin/developer/viewer members and scoped keys |

The owner cannot be removed/demoted through the application. Administrators cannot grant administrator/owner roles or modify administrators/owners. Members cannot change their own role. All role decisions are checked on the server; hiding a button is not the authorization mechanism. Settings, webhook destinations, credentials and full data exports have separate permission checks. Existing local-mode accounts, sessions and legacy team records do not grant team access automatically.

## Start locally in team mode

Build with `npm ci`, `npm run browser:install`, and `npm run build`. In PowerShell set `$env:CRAWLIX_AUTH_MODE='team'`, then run `npm start`. Use a fresh CRAWLIX_DB_PATH if testing separately from an existing workspace. The default API address is http://127.0.0.1:5174.

The server generates a private one-time setup code at `<database path>.setup-token` (normally data/db.json.setup-token). Open Console, select Set up owner account, and enter the setup code, name, email and a password of at least 12 characters. The server does not print the code in logs or expose it over HTTP. A successful claim removes the code file and prevents further setup calls. A host may provision CRAWLIX_SETUP_TOKEN instead of using the generated file; it cannot claim an already initialized workspace.

Keep owner credentials securely. There is no web-based password-reset or ownership-transfer mechanism. Existing users with matching credentials may accept invitations, but the team enrollment flow requires passwords of at least 12 characters; older accounts with shorter passwords require host-assisted migration before enrollment.

## Invitations and account access

Owner/admin: Console -> Team & access -> enter email and role -> Create invitation. Copy the code while visible and share it privately with the intended person. No message is sent automatically. Invitations expire after seven days, work once and require the same email. Revoke invitation invalidates an unused code.

Recipient: choose Sign up in the sign-in dialog, enter the invited email, a password and Invitation code. An existing account must use its current password; enrollment never silently overwrites it. Viewers can browse results and download CSV/JSON; developers can run and manage shared jobs. Role changes affect existing sessions on their next request. Revocation blocks further requests, but does not erase data a member previously downloaded or cancel already-authorized shared background jobs.

An owner/admin can lower/change a member role or revoke access. API keys created by a revoked member are invalidated. A member can sign out to invalidate their current session. Sessions last eight hours and sign-in requests are rate-limited per direct connection address. A reverse-proxy-specific distributed rate limiter is not implemented.

## API and MCP keys

Create a key from Team & access with viewer or developer scope and a 1-90 day expiry. The raw value is returned once. Copy it into your client's Authorization: Bearer header. Lists and bootstrap responses never return the value or digest. API keys cannot manage members, create new keys, change settings or export private workspace administration data. A key's effective permissions are also restricted by its creator's current membership. Revoke key blocks its next request.

The same key works with the Streamable HTTP MCP endpoint at /api/mcp. Viewer keys may discover tools/providers and list saved datasets; execution tools require developer scope. HTTP, browser UI and MCP use the same central permission checks. Remote OAuth is not implemented.

Team-mode cross-origin browser requests are rejected unless their host matches the API host or their exact origin is listed in CRAWLIX_ALLOWED_ORIGINS. For a separate Vite frontend, explicitly configure its development origin. Do not expose local mode: the server refuses a non-loopback bind with local mode. Public pages, health, authentication status and source capability descriptions are readable without workspace access; actual data and execution APIs require authorization.

## Persistent deployment later

Free local code does not supply a running cloud machine. Use a persistent Linux machine or an appropriate free-tier VM you control. A sleeping ephemeral free web service does not meet always-on scheduling/storage requirements.

The prepared deploy/compose.yaml binds only 127.0.0.1:8080, uses a persistent named volume, initializes/reaps child processes, and applies restart: unless-stopped. Start it later with `docker compose -f deploy/compose.yaml up -d --build`. Put a properly configured HTTPS reverse proxy in front before remote use. Preserve the volume; recreating an application container must not replace the data volume. Do not run docker compose down -v unless you explicitly intend to destroy the volume.

The health check reports liveness. Docker marks an unhealthy container but does not restart it merely because of that health result; the restart policy handles process exits. The machine must remain powered on and its container service must start at boot. No redundant machine, multi-node worker coordination or availability SLA is provided.

For Linux without Docker, deploy/crawlix.service is a systemd template. It expects Node at /usr/bin/node, source at /opt/crawlix, a pre-created crawlix service user, state at /var/lib/crawlix, and Chromium installed with PLAYWRIGHT_BROWSERS_PATH=/opt/crawlix/.browsers. Install dependencies and the browser before enabling the service. It restarts failed processes and allows only its state directory to be written. Adapt and review paths, environment and your HTTPS proxy before enabling it.

Neither the Docker image/Compose service nor systemd deployment was executed in this Windows verification environment. They are prepared deployment files, not evidence of live hosting. Deployment remains deferred.

## State persistence and recovery

Team mode obtains a proper-lockfile lease before opening its database. Another team process using the same file is refused while the lease is active. A killed process can leave a lease that needs up to ten seconds to become stale; startup retries briefly. This is a single-server JSON design, not a distributed database. The server refuses to open an initialized team database in local mode; do not start a local-mode process against it or share one database across separate machines.

Writes flush a temporary file before atomic replacement. Completed batch items, datasets, roles and active session records persist across process restarts. Take backups separately from the server volume to protect against machine/disk loss.

Private host backup: `node scripts/workspace-snapshot.mjs backup DATABASE BACKUP_DIRECTORY`. This is a full private snapshot and contains account password hashes, membership/authentication material and any secrets a user stored in workspace data. Snapshot files are created with owner-only permissions where the OS supports them. They are excluded from Git and Docker context. Keep them private; the ordinary frontend workspace data export deliberately excludes authentication data and is not this recovery format.

Restore to a fresh, stopped database path: `node scripts/workspace-snapshot.mjs restore PRIVATE_SNAPSHOT NEW_DATABASE_PATH`. The tool refuses to overwrite existing files or an active database lock. Restore preserves roles and collected data, revokes restored sessions/API keys/pending invitation codes, and pauses schedules/queued batches. Sign in again and review jobs before enabling them. It does not modify the original database. Use only trusted snapshots.

## Verification

`npm run test:team:live` exercises the HTTP server, real public website/Sheets data, four roles, actual MCP SDK, background schedules, role changes, revocation, private recovery snapshots and a real process restart. Unit tests cover expiry, single-use invitations, scope restrictions and owner boundaries. The browser audit uses a separate verification database and test-only accounts; no test accounts are seeded into normal installations.

Detailed local reports are ignored under outputs/team-verification.json and outputs/team-browser-verification.json. These tests verify functional authorization and persistence; they are not a claim of an independent security audit or multi-tenant certification.

References: [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [Docker volume persistence](https://docs.docker.com/compose/gettingstarted/), [Docker restart policies](https://docs.docker.com/engine/containers/start-containers-automatically/), [Render free-service limits](https://render.com/docs/free).
