# Free local execution

Use Console -> Automation Lab. This is one local Node process, not a distributed cloud service. Keep the server running for queued jobs and schedules. All collection uses real public endpoints.

## Browser setup and use

Run `npm ci`, `npm run browser:install`, `npm run build`, then `npm start`. On Linux, install Chromium's Playwright system dependencies or use the supplied Dockerfile. Docker deployment has not been executed in this verification.

Choose Browser extraction, enter a public page URL, a wait selector and a record selector. Add named fields with their element selector; leave Attribute blank to extract text. Supported attributes include href, src, content, title, alt, datetime and value. Field selectors are relative to each record. Leave Record Selector and Fields empty to save the rendered page text/headings/links instead.

The defaults point to Quotes to Scrape, a public JavaScript scraping practice site. Its .quote records contain .text and .author elements. This is real live training-site data, not a sample response stored in Crawlix. Optional navigation supports wait, click and scroll. Only GET/HEAD network requests are permitted; submissions, login sessions, media, downloads, WebSockets and private-network targets are unavailable. This is not a general authenticated browser bot.

Limits: two browser jobs at once; up to 100 records, 20 fields, ten navigation steps, ten scrolls, 150 routed requests and 60 seconds per extraction after browser launch. Individual text fields are bounded. Invalid selectors and upstream denials are visible failures; unmatched record selectors give an empty dataset. Content is processed in a fresh browser context, not an arbitrary-program security sandbox.

Browser Page Extractor is also available in Sources, Live Public Sources, saved tasks, schedules and the existing run-public-actor MCP tool.

## Durable batches

Enter one public URL per line, set parallel requests and retries, and Queue batch. The background worker starts automatically; it does not depend on an open browser tab. Pause stops new work while in-flight requests finish. Resume retains completed pages and retries unfinished/failed entries. Website progress shows the URL, status, attempts and actual failure. Repeated normalized URLs are collected once. A completed job is an immutable snapshot; create another batch for a fresh collection.

Up to two batches can run, sharing at most four HTTP requests. Each batch has up to 100 URLs and two retries per URL. Workers persist after each item. On restart, in-flight items return to pending and completed entries remain. Partial results are retained in combined datasets with Open in Storage and CSV/JSON downloads. No distributed-worker or exactly-once external side-effect guarantee is claimed. This worker performs read-only requests.

Set BATCH_WORKER_ENABLED=0 to disable automatic batch consumption. It does not disable manual run requests. Scheduling is separately controlled by SCHEDULER_ENABLED.

## Actor recipes and local library

Choose Actor recipes, name the recipe, select a public source or import and configure its fields. Save it, then open Local library. Run recipe uses the same actual adapter as a normal run. List locally/Unlist recipe controls the saved listing flag inside this shared workspace; it never publishes an internet Actor or changes account access. No commercial marketplace or arbitrary uploaded code execution is implemented.

Create paused schedule creates an hourly schedule. Review/edit its input, timezone and frequency before enabling it. Saved tasks can select a recipe for comparisons, deduplication and alerts. Linked schedules/tasks prevent recipe deletion. Simultaneous runs of the same recipe are rejected. After restart, interrupted recipe/browser runs require an explicit retry; browser navigation is not blindly replayed.

## Operations and export

Operations displays measured counts and job activity. Download workspace export includes public collection data, tasks, comparison history and recipes. It excludes users, password hashes, sessions, API tokens, proxy profiles and webhook destinations. Schedules in the exported copy are disabled. This is a data export, not a full account backup or a restore feature. Values that the user deliberately puts in collected data or KV storage are included, so inspect an export before sharing it.

## API routes

- GET /api/enterprise/overview: jobs, recipes, runtime capabilities and operations.
- POST /api/enterprise/jobs: name, urls, concurrency and maxRetries. Queues automatically.
- PATCH /api/enterprise/jobs/:id: action pause or resume.
- POST /api/enterprise/jobs/:id/run: manual execution, with overlap protection.
- POST /api/enterprise/browser-jobs: save a browser configuration.
- POST /api/enterprise/browser-jobs/:id/run: execute and persist a real result.
- POST /api/enterprise/custom-actors: name, actorId, input and optional description.
- POST /api/enterprise/custom-actors/:id/run: execute a saved recipe.
- PATCH /api/enterprise/custom-actors/:id: published boolean, local listing only.
- GET /api/enterprise/backup: workspace data export with account credentials omitted.

Sources accept browser-crawler; saved recipes use recipe:ID as the task/schedule target. Legacy proxy and team-management routes return HTTP 501 instead of pretending that account permissions or proxy routing exist. Public-source failures and private-network rejections never create sample results.

## Hosting limits

The Render free Docker template is suitable for a disposable preview only. Its sleep/ephemeral-storage behavior cannot provide durable scheduled execution using the local JSON database. Hosting deployment, persistent cloud storage, enforced user separation, arbitrary program containers and supplied proxy networks are not completed by these changes. No external infrastructure or paid account has been activated.
