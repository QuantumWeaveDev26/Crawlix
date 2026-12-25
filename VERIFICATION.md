# Crawlix verification report

Verified on December 25, 2026. Scope: the local application and production build. This report does not claim a remote deployment or third-party account connections were verified.

## Results

| Check | Result |
| --- | --- |
| TypeScript and production build | Passed |
| Scheduler/provider unit tests | 23 passed |
| Isolated API regression checks | 56 passed |
| Production pages, bundles and integration checks | 17 passed |
| Real public-provider cases with persisted dataset equality | 13 passed |
| Automatic scheduling, restart persistence, catch-up and failure recovery | Passed |

The build, unit, API and integration checks were rerun after the final fixes. Live-provider and browser evidence comes from the completed audit in the same session.

## Browser coverage

- Home, Store, Pricing, Documentation and Legal pages; all seven console sections.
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

Remote OAuth, native cloud-service connectors, paid checkout/settlement, proxy routing and container actor execution remain unavailable or unverified. The local workspace is shared; sign-in does not provide production multi-user isolation. Docker image execution and remote deployment were not tested.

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
```

Live checks need internet access and depend on public source availability. API tests use isolated temporary databases. Local detailed reports are written under outputs/ and intentionally excluded from Git, along with credentials, databases and logs.
