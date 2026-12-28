# Crawlix

Web data platform for AI agents with live public-data collection, scheduled monitoring, visual workflows, persistent storage, and a built-in JSON-RPC 2.0 MCP server.

## Run Locally
```bash
npm install
npm run server   # API on http://127.0.0.1:5174
npm run dev      # Frontend on http://localhost:5173
```

## Production Build & Single-Server Start
```bash
npm run build
npm start        # Serves dist/ and /api/* on PORT (default 5174)
```

## Docker Deploy
```bash
docker build -t crawlix .
docker run -p 8080:8080 crawlix
```

## Environment Variables
Use `.env.example` as a configuration reference. Supply environment variables to the Node process; the server also loads a local .env file when present. Public sources work without paid credentials. OAuth, payments, proxy routing and container execution are not implemented by adding credentials. An optional `CRAWLIX_GITHUB_TOKEN` increases the GitHub read quota; the connector still rejects private repositories and performs public reads only. Never commit tokens.

## Automatic scheduling

Open `#/console?tab=schedules`. Create or edit a schedule with its Actor, cron expression, IANA timezone and saved JSON input, then enable it. Five-field cron is minute-based; six-field cron includes seconds. Automatic runs use live public data, never sample fallback. The server must stay running; closing the browser is fine. Windows sleep, shutdown or stopping Node pauses execution. On restart the engine combines unclaimed missed occurrences into one catch-up run. An occurrence claimed before an interrupted run is not blindly replayed.

Per-schedule overlap is prevented, with at most two concurrent scheduled jobs. Next time, last status/error, run and dataset IDs persist in the local database. A three-second UI poll displays background work without reload. Successful schedule cards include Open in Storage for their exact saved dataset. Storage offers CSV and JSON downloads; empty datasets disable export. Legacy schedules without saved input are paused during migration; edit and save before enabling. Existing database content is backed up before the first scheduler-enabled restart.

## Free live providers

Open `#/console?tab=providers` for exact capability descriptions and live-run buttons. The UI runs real sources and no longer preloads sample result tables. Every successful record contains source provenance. Empty results stay empty; failed sources produce failed runs without invented datasets.

| Actor | Actual free source | Scope |
| --- | --- | --- |
| Browser Page Extractor | Free Playwright Chromium | Public JavaScript rendering, selector extraction, read-only navigation |
| Website / HTTP crawler | Supplied public websites | Same-site traversal, text/Markdown/metadata, up to 20 pages and 5 MB per page |
| Public places | OpenStreetMap | Place names, addresses and coordinates; available contact tags |
| Web search | Bing RSS; HN/Wikipedia fallback | Source-labeled public results, not Google SERP/ads |
| RAG browser | Public search or supplied URLs | Retrieved text and Markdown, per-page errors |
| YouTube | oEmbed, channel RSS, public channel-page fallback | Video metadata or recent channel videos; no transcripts/media |
| TikTok | Official public oEmbed, directly or through free Reader relay | Public video/profile metadata; relay provenance and cache flag; no bulk hashtag scraping |
| Products | Product JSON-LD, price metadata, supported HTML | Actual observed product data, no estimates |
| Company contacts | Company site and its public contact page | Published emails/description, no inferred private enrichment |
| Filings | SEC EDGAR submissions API | CIK/ticker filing metadata and actual document links |
| Instagram / Facebook | Public HTML | Only metadata exposed without login; no private/login-gated posts |

No paid provider credentials are needed or used. Live checks now return saved records for Instagram public metadata, TikTok profile metadata and YouTube channel listings, alongside the other public adapters. The product test uses Books to Scrape, a public training shop, rather than a commercial price feed. Public sources can change or deny access; failures never produce invented results.

Instagram parses the public page's canonical URL, description and Open Graph fields, with identity checks. Login-only pages still fail explicitly. YouTube falls back from an unavailable RSS feed to the verified channel's public video listing; relative publication labels remain labels, rather than invented timestamps. Neither adapter downloads media.

TikTok first requests official oEmbed directly. For network errors or server failures, it can request the same public JSON through free Jina Reader's direct HTTP engine. The public URL is sent to that relay; results expose sourceUrl, retrievalUrl, viaRelay and relayMayCache. Explicit access denials do not trigger this fallback. Disable it with TIKTOK_PUBLIC_RELAY=0 or input allowPublicRelay:false. Embed player HTML is discarded.

Provider references: [SEC APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces), [TikTok oEmbed](https://developers.tiktok.com/docs/en/embed-videos), [Jina Reader](https://jina.ai/en-US/reader/), [cron-parser](https://github.com/harrisiirak/cron-parser).

## API and MCP

- `GET /api/providers`: capabilities and source names.
- `GET /api/scheduler/status`: engine activity and last tick.
- `POST /api/schedules`: `{ name, actorId, cron, timezone, input, enabled }`.
- `PATCH /api/schedules/:id`: save input, cron/timezone or enabled state.
- `POST /api/schedules/:id/run`: shared live executor, persisted result and schedule history.
- `POST /api/runs`: `{ actorId, input, useLiveCrawl: true }`.
- MCP exposes `run-public-actor`, `list-public-providers`, `website-content-crawler`, `import-public-data`, and `list-datasets`.

Sample execution (`useLiveCrawl:false` or supplied fallback output) is rejected before creating results. Runtime results always come from live providers.

## Tests and verification

- `npm run build`: TypeScript and production Vite build.
- `npm run test:unit`: 58 scheduler/adapter/monitoring/cleanup/execution/access tests including timezone, overlap, catch-up, failure, parser and provenance checks. Adapter fixture tests are not external-provider verification.
- `npm run test:social:live`: strict real-network Instagram, TikTok and YouTube channel checks, including saved dataset equality. Writes `outputs/social-public-verification.json`; requires all three to succeed.
- `npm run test:integrations`: 17 checks for production pages/bundles, error routes, nested database creation, MCP provider discovery, webhook payload/status/failure handling through a controlled local HTTP receiver, and explicit unsupported-integration errors. No third-party notification is sent.
- `npm run test:smoke`: 57 isolated API regression checks on port 5185.
- `npm run test:live`: actual automatic BrandMint run, restart/pause persistence, and live public-provider requests on port 5187. Writes `outputs/live-public-verification.json`, including failures. These tests use temporary databases retained in the OS temporary directory for inspection.

Node 22.14+ is supported; Node 24 is recommended and used by the Docker image. Set AUDIT_PORT or LIVE_TEST_PORT to change test ports. Do not run two Node processes against the same database; the scheduler is a single-process local worker.

Live payments, remote OAuth, private social data, proxy routing and arbitrary container execution remain outside this free-public-source release. Paid-plan controls have been removed; legacy checkout requests return an explicit unavailable error.

## Restart regression check — 2026-12-25

The app was restarted successfully with all fixes loaded. The production build, 56 API checks and 23 scheduler/provider tests passed. The expanded live suite verifies automatic execution, pause/restart persistence, an enabled schedule catching up after downtime, failure recovery without stale dataset references, and equality of returned versus persisted provider datasets. Published mailto/tel links are retained in contact data; irrelevant public-search matches and wrong-site results are filtered. Temporary 429/502/503/504 read errors get one bounded retry.

Current verification: Instagram public metadata, TikTok official oEmbed through the free Reader relay, and YouTube channel-page fallback all returned real records through both the API and browser. The direct TikTok connection and YouTube RSS remain unavailable on this network; their documented metadata fallbacks succeed. TikTok JSON download was also verified. See outputs/social-public-verification.json for the strict three-provider evidence and outputs/live-public-verification.json for scheduler and wider provider results.

## Scheduled social workflow verification

TikTok, Instagram and YouTube channel schedules were created in the UI and completed automatically with real public metadata. Open in Storage selected each correct dataset; all six downloaded CSV/JSON files matched the stored records, including nested fields and Unicode. Verification schedules are paused. See `outputs/social-scheduled-verification.json` for IDs, occurrence timestamps and download paths.

## Integration boundaries and latest audit

The HTTP API, local MCP tool endpoint, automatic scheduler, public providers and dataset exports are implemented. Client setup snippets use the actual local endpoint and supported tool names. GitHub public data and public Google Sheets imports are available in Free Integrations. Remote OAuth, account-based Slack/Zapier/n8n destinations, private Google data and GitHub writes still require account setup. Local mode has no API-key enforcement; team mode enforces roles and scoped keys for one shared workspace. Separate customer workspaces are not implemented. Stripe processing, proxy execution and container actor execution remain unavailable; configuring a credential does not implement them.

The latest local audit passed the build, 38 unit tests, 56 API checks, 17 integration checks, all 13 live provider cases and browser navigation/export checks. Webhook delivery was tested with a controlled local receiver; an actual MCP SDK client now also passes discovery, import and saved-dataset lookup. Branded third-party client apps were not tested. See ignored local outputs/full-app-verification.json for detailed evidence. The Docker/Render configuration uses an explicit deployment HOST binding; Docker startup and remote deployment were not executed in this audit.

The published [verification report](VERIFICATION.md) records the completed audit, fixes, reproduction commands and integration limits.

## Free public integrations

Open `#/console?tab=integrations` or use `POST /api/integrations/import`:

```json
{"provider":"github","input":{"repository":"QuantumWeaveDev26/Crawlix","resource":"commits","maxItems":20}}
```

GitHub supports public repository metadata, commits, issues (excluding pull requests) and releases. Reads are limited to the first API page, at most 100 records, with no write access. Optional public-read authentication can be supplied through `CRAWLIX_GITHUB_TOKEN`. Public API rate limits apply; an empty list remains empty.

```json
{"provider":"google-sheets","input":{"url":"https://docs.google.com/spreadsheets/d/YOUR_PUBLIC_SHEET_ID/edit#gid=0","maxRows":1000}}
```

Google Sheets supports already-public sheets and published CSV links, including gid selection. This action never changes sharing settings or publishes documents. Imports preserve cell strings, use unique first-row headers and stop at 1,000 rows/2 MB. Private sheets and login pages fail explicitly. Source provenance is stored on the dataset; Open in Storage provides CSV/JSON downloads. No imported values are invented.

MCP clients can call `import-public-data` with the same provider/input object. An actual `@modelcontextprotocol/sdk` Streamable HTTP client was tested end to end against the app: connection, discovery, GitHub import, persisted dataset lookup and invalid-input reporting all passed. The SDK is a test dependency, not a credential or paid service.

Run `npm run test:free:live` for five real-network import cases and the MCP client test. Detailed local evidence is written to `outputs/free-integrations-verification.json`. Browser verification also passed both imports, Open in Storage and four CSV/JSON downloads with field-for-field comparisons.

References: [GitHub public repository API](https://docs.github.com/en/rest/repos/repos), [Google public spreadsheet documentation](https://support.google.com/docs/answer/183965), [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk).

## Schedule GitHub and Google Sheets imports

In Schedules & Hooks choose **GitHub public import** or **Google Sheets public import** in the Actor selector, set the cron expression/timezone and saved input, then enable execution. Inputs are the same as manual imports. The server must remain running. Scheduled imports use the same overlap protection, restart catch-up, persisted history, failure reporting and Open in Storage actions as other jobs.

API examples (choose a suitable cron for your public-source rate limits):

```json
{"name":"Repository monitor","actorId":"integration-github","cron":"0 * * * *","timezone":"UTC","input":{"repository":"QuantumWeaveDev26/Crawlix","resource":"commits","maxItems":20},"enabled":true}
```

```json
{"name":"Public sheet refresh","actorId":"integration-google-sheets","cron":"0 * * * *","timezone":"UTC","input":{"url":"https://docs.google.com/spreadsheets/d/YOUR_PUBLIC_SHEET_ID/edit#gid=0","maxRows":1000},"enabled":true}
```

Send either payload to `POST /api/schedules`. Completed runs record `trigger: schedule` and their schedule ID; datasets retain source provenance. Successful cards open the exact dataset in Storage for CSV/JSON downloads. Failed runs do not point to the previous successful dataset. The verification schedules are paused.

`npm run test:scheduled:imports` creates isolated schedules for both real public sources, waits for automatic execution, checks failure/recovery and restart persistence, and writes `outputs/scheduled-imports-verification.json`. Browser verification separately confirmed both automatic runs, Open in Storage and four downloaded files matching the saved data.

## Saved tasks, change monitoring and alerts

Open `#/console?tab=monitoring` for reusable public-data tasks, monitoring rules, run comparisons and in-app alerts. [MONITORING.md](MONITORING.md) explains the workflow, identity choices, alert behavior and API. This adds selected Apify-style task/storage/monitoring workflows to the local app; it is not a complete clone of the Apify platform.

Tasks support all current public Actors plus GitHub and Google Sheets imports. Save source/input once, choose identity and watch fields, then run manually or create a paused hourly schedule. Enable a suitable cron in Schedules & Hooks. Successful runs can deduplicate records, compare against a saved baseline, and raise change or quality alerts. Failed runs raise coalesced failure alerts. All alerts stay in the local workspace; no email, Slack message or paid service is activated.

Storage now supports row search, filtered CSV/JSON exports, and an original-preserving deduplicated copy. Collection timing fields are ignored during monitoring to prevent timestamp-only alerts. Comparison history retains 100 entries and alerts retain 500. Full local verification details are in `outputs/monitoring-verification.json` (excluded from Git).

Run `npm run test:monitoring:live` for actual public GitHub/Sheets monitoring, automatic execution, duplicate removal, quality/failure alerts and restart persistence checks. The explicit GitHub change test compares intentionally different result windows of real records, rather than claiming a spontaneous upstream edit occurred during the test.


## Clean frontend and workspace data

The frontend uses labeled forms and tables instead of code snippets, raw JSON editors or API examples. API documentation remains in the repository. Downloaded JSON remains available for actual data exports. The source finder uses local keyword matching and does not claim to be an AI model.

Fresh workspaces start empty, with no fabricated users, reviews, usage figures, tokens, queues, credits or schedules. The migration removes only exact known untouched seed entries. Explicit old sandbox results are archived under `archivedDemoData`; real and unclassified history is retained. Legacy datasets without source provenance display a warning.

GitHub quota exhaustion returns HTTP 429 with reset information and Retry-After. The latest public GitHub tests used an approved existing credential temporarily in test-process memory, with no token saved to the project. Other providers were checked without paid credentials. See [VERIFICATION.md](VERIFICATION.md) for current evidence and limitations.


## Free execution features (December 28, 2026)

Open **Console -> Automation Lab**. [AUTOMATION.md](AUTOMATION.md) documents the actual execution paths, limits and API.

- **Batch jobs:** 1-100 unique public website URLs, up to four simultaneous HTTP requests across batch workers, bounded retries, pause/resume, durable per-URL progress and combined datasets. Queued/in-flight read jobs resume after restart; completed records are retained.
- **Browser extraction:** free Playwright Chromium renders JavaScript pages. Wait for elements, scroll, perform selector-based navigation and extract selected text/attributes. Results use normal storage, monitoring, scheduling and exports. Install the runtime with `npm run browser:install` after `npm ci`. Linux machines also need Playwright system dependencies; the Dockerfile includes their installation.
- **Actor recipes:** save an existing source and its settings, run it, list/unlist it in the local library, create saved monitoring tasks and schedule it. Recipes cannot execute arbitrary uploaded programs. Listing does not publish to an internet marketplace.
- **Operations:** real worker counts, per-URL results, job activity and a workspace data export. The export excludes account hashes, sessions, API tokens, proxy profiles and webhook destinations, and disables schedules in the exported copy. User-supplied values inside collected data/KV/settings are not automatically classified or redacted. Frontend export restore is not implemented; the private host snapshot/restore tool is documented below.
- **Lossless exports:** CSV serializes nested arrays/objects independently of the readable on-screen formatting. JSON retains the complete records.

The source catalog now contains 13 adapters. Existing legacy custom-code, proxy and team configuration is retained locally but is not presented as executable infrastructure. Proxy provisioning and arbitrary user-code execution return explicit unavailable errors. Team invitations/roles are implemented in team mode as described below.

Tests: `npm run test:automation:live` runs 17 actual-network execution checks, including Chromium navigation, Sheets recipes, schedules, restart recovery and honest failures. Local browser/download evidence is in ignored `outputs/automation-browser-verification.json`.

The Render Blueprint now chooses a free Docker service and the Dockerfile installs Chromium. These are deployment templates, not a completed deployment or an always-on guarantee. Render's free web services can sleep and lose local filesystem changes; do not rely on them for durable local JSON storage or uninterrupted schedules. See [Render free-service limits](https://render.com/docs/free), [Docker runtime](https://render.com/docs/docker), and [Playwright installation](https://playwright.dev/docs/browsers). No hosting account, paid proxy network or other paid provider was activated. Multi-user isolation and containerized user programs remain separate work.


## Team mode and persistent hosting preparation

Hosting deployment is deferred at the user's request. The app now supports **one shared team workspace** with server-enforced owner/admin/developer/viewer roles. It is not a multi-tenant SaaS with separate customer databases. [TEAM-AND-HOSTING.md](TEAM-AND-HOSTING.md) covers owner setup, invitation acceptance, API/MCP keys, role rules, deployment and private recovery snapshots.

- Set `CRAWLIX_AUTH_MODE=team`. Production defaults to team mode. Local mode is available only on a loopback bind address.
- The first owner must supply the one-time code generated at `<CRAWLIX_DB_PATH>.setup-token`. Existing legacy accounts are not silently promoted. The code file is removed after successful setup.
- Team registration requires a matching email-bound invitation. No email service is required or invoked: share the single-use, seven-day invitation code privately.
- Sessions expire after eight hours. API keys are scoped to viewer/developer and expire within 1-90 days. Session/key digests are stored instead of raw tokens. Permission changes apply on the next request; revoking a member invalidates their sessions and keys.
- Team administration and key management require an account session; API keys cannot grant team access or mint other keys. Viewers may download saved results but cannot execute or mutate jobs, including through MCP.
- Team databases have a single-writer filesystem lease. State is written atomically with a flushed temporary file. The Docker Compose template mounts persistent data and restarts the process; the Linux systemd service provides another free self-hosted option.

Run `npm run test:team:live` for 20 real end-to-end checks: public website/Sheets data, all four roles, MCP SDK key use, scheduling, revocation, process restart, locking and private backup/restore. The unit suite now has 58 tests. No hosting service or external member invitation was activated.

The existing free Render preview is not an always-on or durable hosting solution for this local JSON database. Use the prepared persistent-volume deployment on a machine you control when ready. Docker/systemd templates were reviewed but not executed on this Windows machine, where Docker is unavailable.
