# Browser forms and stronger Automation Lab - December 28, 2026

Implemented free Playwright/Chromium form actions: fill, dropdown selection by value/label, check/uncheck, supported keys, explicit submit, exact URL wait and text assertion, alongside click/wait/scroll. The visual editor supports 30 ordered actions, action duplication/removal/reordering, saved-flow editing/duplication and persisted action progress/results. No raw source/JSON editor was added to the frontend.

- Production TypeScript/Vite build and 62 unit tests passed.
- Existing regression checks passed again: 57 API smoke checks, 17 controlled integration checks, 17 real browser/batch/recipe checks and 20 team-mode checks.
- Fourteen real public form checks passed against HTTPbin and TestPages: actual entered values returned from POST endpoints, dropdowns by label/value, radio/check/uncheck, keyboard navigation, scrolling, URL waits, assertions, persisted results, edit/duplicate, submission-denial paths, post-submit failures, automatic scheduling, restart pausing and viewer write denials. Recipe/task schedules and Run now cannot bypass submission opt-in.
- Actual app UI verified template loading, action duplicate/remove/reorder, add/key controls, saving, eight-action real submission, HTTP 200 action trace, Open in Storage, saved edit/repeat-save/cancel, flow duplication, paused-schedule creation and readable permission feedback. Both browser-downloaded CSV/JSON files matched the persisted form record field for field. The final narrow viewport had no page overflow and zero pre/code panels. No browser console errors were observed in these checks.

Submission is deliberately explicit: approved exact destinations, only POST within a Submit step, one request per step, one to three submissions per run, 64 KB POST payload maximum, no automatic retry and no POST redirect replay. Ordinary click/Enter cannot send an unapproved POST. Failures after a sent request preserve the outcome warning and trace; they never create sample success. Submission schedules require an extra opt-in and pause on server restart for review. Read-only schedules retain catch-up behavior.

Real tests used fictional values on purpose-built public echo/test services. They created no order, contacted no person and used no paid API. Test accounts/state remain isolated and excluded from Git. Hosting remains deferred; persistent login profiles, file upload automation, CAPTCHA solving, arbitrary browser scripts and distributed execution are not implemented by this release. Public services can still deny/rate-limit requests and such failures remain visible.

Reproduce: npm run build, npm run test:unit, npm run test:smoke, npm run test:integrations, npm run test:automation:live, npm run test:team:live, npm run test:forms:live. Local evidence: outputs/browser-forms-verification.json and outputs/browser-forms-ui-verification.json. Usage and limits: [AUTOMATION.md](AUTOMATION.md). Public test services: [HTTPbin](https://httpbin.org/) and [TestPages form](https://testpages.eviltester.com/pages/forms/html-form/). Browser action semantics: [Playwright input documentation](https://playwright.dev/docs/input).

---

# Team permissions and persistence verification - December 28, 2026

Remote hosting is deferred at the user's request. No server account, cloud service, paid provider or external invitation was activated. Implemented and verified locally: one shared team workspace with enforced owner/admin/developer/viewer roles, one-time owner setup, invitation-only enrollment, expiring/revocable sessions and scoped API keys, access audit, single-writer database lease, atomic flushed state writes, and private snapshot/restore.

- Production build and 58 unit tests passed.
- Existing 57 API regression checks and 17 controlled integration checks passed in loopback local mode.
- Twenty real team-mode end-to-end checks passed: anonymous denial, owner setup, email-bound invitations, role boundaries, real website and 30-row public Sheets imports, actual scoped-key MCP SDK, automatic execution, origin restrictions, locking, immediate role/revocation changes, authenticated restart persistence, logout and private snapshot restore.
- Browser verified sign-in/logout as separate viewer/developer/owner test accounts; viewer-only access and disabled batch execution; real developer batch completion and exact Open in Storage; owner-only member/key controls. Four viewer/developer CSV/JSON downloads matched persisted records field for field. The checked team page fit a narrow viewport without source-code panels. No browser console errors observed during these completed checks.
- Regression follow-up: all 13 existing live public-provider cases, 17 automation cases, public GitHub/Sheets imports with the actual MCP SDK, scheduled-import recovery and 12 live monitoring checks passed again after the access changes. No paid APIs or sample fallback were used.
- Test-only accounts and verification data are isolated from the normal workspace and excluded from Git. No real user account was promoted or granted access automatically.

Deployment preparation: deploy/compose.yaml (persistent volume, loopback listener and process restart policy) and deploy/crawlix.service (systemd supervision). Docker/systemd execution and public HTTPS hosting were not performed on this Windows machine. Single shared workspace authorization is implemented; separate customer workspaces, SSO, owner transfer and password-reset email are not. Other proxy/container/marketplace infrastructure remains as documented in the earlier release.

Reproduce with npm run test:unit, npm run test:smoke, npm run test:integrations and npm run test:team:live. Local evidence: outputs/team-verification.json and outputs/team-browser-verification.json. Setup, exact permissions and hosting/recovery instructions: [TEAM-AND-HOSTING.md](TEAM-AND-HOSTING.md).

---

# Latest execution verification - December 28, 2026

Local production build verified on Windows / Node 22.14. No remote deployment was performed. The earlier sections below are historical records, not a claim that cloud/account/container features are implemented.

| Current check | Result |
| --- | --- |
| Production TypeScript/Vite build | Passed |
| Unit tests | 47 passed |
| API regression checks | 57 passed |
| Controlled HTTP/integration checks | 17 passed |
| Existing real public-provider cases | All 13 passed |
| New real browser/batch/recipe execution checks | 17 passed |
| Public GitHub / Sheets imports and real MCP SDK | Passed |
| Scheduled public imports / restart and recovery | Passed |
| Live monitoring checks | 12 passed |

New functionality: durable background batches with global four-request concurrency, deduplication of URL inputs, retry/pause/resume/restart progress; actual Chromium/Playwright extraction and selector navigation; executable source recipes integrated with saved tasks and schedules; local recipe listing; real worker/activity counts; account-credential-excluding data export.

The browser workflow extracted ten actual JavaScript-rendered records from Quotes to Scrape. Navigation to page two changed the observed data. Public Google Sheets recipes imported 30 rows and ran through manual execution, monitoring and automatic schedules. A two-URL public batch completed automatically after a process restart. A real DNS failure remained a visible failure alongside retained successful results. Private browser targets were rejected; no matches stayed empty. Tests used free public reads without paid APIs or sample fallback.

Browser checks on the latest preview verified queueing and automatic completion; browser-flow save/run/navigation to Storage; recipe creation/run/local listing/paused-schedule creation; automatic recipe execution and pause; operational export; field remove-all/add recovery. Eight downloaded CSV/JSON files (batch 2 rows, browser 10, recipe 30, scheduled recipe 30) matched the stored values field for field. The comparison caught and fixed nested-value CSV flattening; exports now retain objects/arrays independently of readable UI formatting. The workspace export excludes account hashes/sessions/tokens and contains paused schedule copies. Verification schedules were paused afterward. No browser console errors were observed in the completed workflows. Mobile checks at 390 by 844 confirmed no horizontal page overflow after fixing the navigation breakpoint and stacking the console layout; the viewport was restored.

The old Cloud Platform configuration-only screens have been replaced by Automation Lab. Unsupported proxy provisioning, team permissions and arbitrary uploaded programs return explicit unavailable errors. Existing legacy configuration remains stored; it is not represented as functioning infrastructure. Recipe listing is local only. Account isolation, actual proxy networks, commercial marketplace, arbitrary user containers, automatic restore and always-on cloud hosting remain pending. The Docker/Render files were updated for free browser-capable preview setup, but were not built/deployed in this audit.

Detailed local evidence (excluded from Git): outputs/automation-verification.json, outputs/automation-browser-verification.json and the existing provider/import/monitoring reports. Reproduce with npm run test:automation:live. Usage and exact limits: [AUTOMATION.md](AUTOMATION.md).

---

# Crawlix verification report

Latest local verification: December 25, 2026. No remote deployment was performed.

## Latest cleanup and frontend verification

- Removed fabricated marketplace usage, ratings, reviews, testimonials, credits, paid-plan simulation and sample result tables. Runtime sample execution is rejected.
- Fresh databases start empty. Only exact known untouched seed configuration is cleaned. Explicit legacy sandbox results are archived; real and unclassified history is preserved.
- Removed visible developer snippets, JSON editors and raw response panels. Sources, saved tasks and schedules now use labeled forms; results remain tables with CSV/JSON downloads. The former placeholder blog now contains actual workflow guides.
- Fixed homepage Open Storage selection and exact dataset persistence after reload. Fixed stale source responses appearing after switching drawers.
- GitHub anonymous quota exhaustion now returns 429 with reset information and Retry-After. Optional credentials apply only to public GitHub requests; private repositories remain rejected.

| Current check | Result |
| --- | --- |
| TypeScript / production build | Passed |
| Unit tests | 38 passed |
| API regression | 56 passed |
| Controlled integration checks | 17 passed |
| Live public provider cases | 13 passed |
| Live public GitHub / Sheets imports and actual MCP SDK | Passed |
| Live monitoring cases | 12 passed |
| GitHub / Sheets automatic scheduling, failure recovery, restart | Passed |

The latest GitHub live suites used the user's approved existing signed-in credential in temporary child-process environment variables. No token was written to project configuration or reports. Tests performed public reads only. Anonymous GitHub requests can still hit the upstream quota. No paid API was used.

Browser verification on the latest independent preview at localhost:5195 checked all nine console routes, public pages, all twelve source drawers, catalog empty search, free usage, real homepage crawl, exact storage navigation and reload persistence. A public Sheets task returned four representatives from 30 rows using Class Level identity. A below-minimum quality alert preserved the baseline; acknowledgement worked and the normal threshold was restored. A Sheets schedule fired automatically without Run now, succeeded, then was paused. Eight browser-downloaded full/filtered/scheduled CSV and JSON files were compared with stored data. After the final frontend cleanup, task edit/save/run, schedule edit/save, a live source form and results, and MCP discovery were checked again; the checked screens contained no pre/code/textarea panels. MCP discovery showed five tools as readable text.

Earlier browser evidence below is historical: raw API/JSON/MCP code tabs and copy-setup controls described there have since been removed at the user's request. Current forms retain the workflows and JSON remains an export format. Detailed local evidence is excluded from Git under outputs/.

## Limitations

This is a shared local workspace. The server must remain running for schedules. Remote OAuth, private account integrations, paid payments, proxy routing and container actor execution are not implemented. Public sources can rate-limit, restrict access or change. Third-party branded AI client apps and remote deployment were not verified. Webhook transport was verified against a controlled local receiver; no external notification was sent.

## Earlier verification record

### Previous audit

Verified on December 25, 2026. Scope: the local application and production build. This report does not claim a remote deployment or third-party account connections were verified.

## Results

| Check | Result |
| --- | --- |
| TypeScript and production build | Passed |
| Scheduler/provider/integration/monitoring unit tests | 38 passed |
| Isolated API regression checks | 56 passed |
| Production pages, bundles and integration checks | 17 passed |
| Real public-provider cases with persisted dataset equality | 13 passed |
| Automatic scheduling, restart persistence, catch-up and failure recovery | Passed |

The build, unit, API and integration checks were rerun after the final fixes. Live-provider and browser evidence comes from the completed audit in the same session.

## Browser coverage

- Home, Store, Pricing, Documentation and Legal pages; all eight console sections.
- Blog, Changelog and System Status retain the selected tab on reload.
- Eight store categories, five filter selectors, empty search and reset.
- All 12 actor drawers generate live REST requests with the correct actor ID. Advanced JSON edits are reflected in the request; invalid JSON displays a correction message.
- Seven MCP setup snippets copy the local endpoint. The console's tools/list request returns the actual supported tools.
- Mobile navigation, signup dialog and Storage checked at 390 by 844; viewport restored afterward.
- A fresh live extraction completed, Open in Storage selected its exact dataset, and downloaded CSV/JSON contents matched every persisted field.
- TikTok, Instagram and YouTube schedules ran automatically. Their storage navigation and six CSV/JSON downloads passed; the verification schedules were paused afterward.
- No browser console errors were observed on the final workflow check.

## Fixes included

- Documentation tabs preserve their URL and reload state.
- Actor REST examples target the selected actor and preserve edited JSON input.
- Webhook statuses refresh automatically and distinguish connection failures.
- Unsupported webhook event types are rejected.
- Missing bundles return HTTP 404 instead of an HTML page.
- New databases start correctly when their parent folder does not exist.
- Unimplemented Stripe processing returns an explicit error instead of acknowledging an event.
- MCP setup instructions identify the available local transport and tools without claiming OAuth or native connectors are installed.
- Node requirements are documented, the Docker image uses Node 24, and hosting configuration has an explicit bind address. Local startup defaults to loopback.

## Integration scope

Public HTTP crawling, OpenStreetMap places, source-labeled web search, RAG retrieval, public product extraction, published company contacts, SEC filing metadata, and public social metadata returned actual records. YouTube video and channel cases were tested separately. TikTok's free relay and YouTube's channel-page fallback retain provenance; external sources can change or become unavailable.

Webhook success, HTTP failure and connection failure were checked through actual HTTP POSTs to a controlled local receiver using test-only transport redirection. Payloads matched the completed run and saved dataset. No Slack, Zapier or other third-party notification was sent.

Public GitHub and Google Sheets integrations are now implemented and verified as described below. Remote OAuth, account-based destinations/private data, paid checkout/settlement, proxy routing and container actor execution remain unavailable or unverified. The local workspace is shared; sign-in does not provide production multi-user isolation. Docker image execution and remote deployment were not tested.

## Reproduce

Use Node 22.14 or newer; Node 24 is recommended.

```sh
npm ci
npm run build
npm run test:unit
npm run test:smoke
npm run test:integrations
npm run test:live
npm run test:social:live
npm run test:free:live
```

Live checks need internet access and depend on public source availability. API tests use isolated temporary databases. Local detailed reports are written under outputs/ and intentionally excluded from Git, along with credentials, databases and logs.

## Free integration follow-up

- GitHub public repository metadata, commits, issues and releases: real API requests passed; API responses matched persisted datasets. Commits were confirmed attributed to pavana-bn24. Empty issues/releases remained empty.
- Public Google Sheets CSV: imported 30 actual rows from the publicly accessible Google sample spreadsheet. No account credentials, paid API or sharing changes were used.
- Actual MCP SDK client: connection, tool discovery, real GitHub import, saved-dataset lookup and invalid-input response passed over Streamable HTTP. The endpoint now correctly returns 405 for unsupported GET/DELETE requests.
- Browser: GitHub commit import returned 2 records; Sheets import returned 30. Open in Storage selected each correct dataset. All four downloaded CSV/JSON files matched every persisted field. No browser console errors observed during the completed imports.
- Six new unit tests cover sheet URL/gid handling, quoted CSV and Unicode, malformed/duplicate columns, private/redirect rejection, public repository identity, PR filtering and invalid integration inputs. Total: 29 passing unit tests.
- Production build, 56 API checks and 17 controlled integration checks pass. The previous smoke-test expectation was updated from four to five MCP tools after adding import-public-data.
- Detailed evidence: ignored local outputs/free-integrations-verification.json. Provider references and usage examples are in README.md.

This follow-up verifies free public reads and a real SDK client. It does not claim account-based writes, remote OAuth, installed Slack/Zapier/n8n connections, private Drive access, payments or container execution.

## Scheduled public imports follow-up

- Added GitHub public import and Google Sheets public import to Schedules & Hooks and schedule API validation/routing. Existing Actor schedules remain supported.
- Scheduled imports use the real integration executor, with `trigger: schedule`, schedule ID, saved input/timezone, source provenance and persisted dataset IDs. They share the existing overlap protection and restart/catch-up engine.
- Live automated checks: both imports ran automatically; invalid inputs failed without stale dataset links; corrected inputs recovered automatically. Paused states and saved datasets survived a real server-process restart. Unknown import targets were rejected.
- Browser checks: created two enabled schedules with 30-second cron expressions and waited for automatic execution; Run now was not used for the browser success checks. GitHub returned 3 real commits and Google Sheets returned 30 public rows. Both test schedules were paused after their first successful run.
- Open in Storage selected each exact scheduled dataset. All four downloaded CSV/JSON files matched every persisted field, including multiline commit messages. No browser console errors observed on the completed storage/export check.
- Production build, 29 unit tests, 56 API checks, 17 controlled integration checks and the new scheduled-import live test passed.
- Reproduce with `npm run test:scheduled:imports`. Detailed local evidence: outputs/scheduled-imports-verification.json. Public sources remain subject to availability and rate limits; no credentials, paid API or sample fallback were used.

## Monitoring and saved-task release

- Added reusable saved tasks, identity/watch fields, automatic task scheduling, baseline selection, record deduplication, run comparisons, in-app change/quality/failure alerts and persistent acknowledgement.
- Added dataset row filtering, filtered CSV/JSON exports and original-preserving deduplicated copies. Task outputs expose raw/removed/saved counts.
- 34 unit tests, 56 API regression checks, 17 controlled integration checks and the production build pass. The real scheduled-import regression also passed after this change.
- Twelve live monitoring checks passed, including: scheduled GitHub comparison; unchanged results without timestamp noise; overlap protection; real Sheets deduplication; preserved original dataset; low-count baseline protection; coalesced actual DNS failure alerts; restart persistence.
- GitHub change verification intentionally compared one-record and three-record windows of actual repository data. It detected two added observed records; it does not claim the repository spontaneously changed during testing.
- The public Google sample sheet returned 30 rows. Class Level was deliberately selected as identity, producing four first-record representatives and removing 26 repeated identities. These are not claims that the 26 students were identical.
- Browser verified task creation/editing, baseline selection, automatic task execution, comparison details, alert acknowledgement/reload persistence, quality thresholds, dataset copying and Open in Storage. All six full/filtered/deduplicated CSV/JSON downloads matched stored real data or the selected filter. The test schedule is paused and normal quality thresholds restored.
- No browser console errors observed on the completed checks. Final browser recovery showed 30 input / 26 removed / 4 saved and monitoring unchanged. Alerts were local only; no external notifications, paid APIs or account permission changes were used.
- Updated build was tested on a separate local preview at port 5193. No remote deployment was performed.
- Reproduce: `npm run test:monitoring:live`; detailed ignored local report: outputs/monitoring-verification.json. Usage, semantics and limits: [MONITORING.md](MONITORING.md).
