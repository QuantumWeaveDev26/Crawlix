# Crawlix verification report

Verified on December 25, 2026. Scope: the local application and production build. This report does not claim a remote deployment or third-party account connections were verified.

## Results

| Check | Result |
| --- | --- |
| TypeScript and production build | Passed |
| Scheduler/provider/integration/monitoring unit tests | 34 passed |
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
