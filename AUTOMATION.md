# Free local execution

Use Console -> Automation Lab. This is one local Node process, not a distributed cloud service. Keep the server running for queued jobs and schedules. All collection uses real public endpoints.

## Browser setup and use

Run `npm ci`, `npm run browser:install`, `npm run build`, then `npm start`. On Linux, install Chromium's Playwright system dependencies or use the supplied Dockerfile. Docker deployment has not been executed in this verification.

Choose Browser workflows, enter a public page URL, a wait selector and a record selector. Add named fields with their element selector; leave Attribute blank to extract text. Supported attributes include href, src, content, title, alt, datetime and value. Field selectors are relative to each record. Leave Record Selector and Fields empty to save the rendered page text/headings/links instead.

The defaults point to Quotes to Scrape, a public JavaScript scraping practice site. Its .quote records contain .text and .author elements. This is real live training-site data, not a sample response stored in Crawlix. Actions support fill, select by value or visible label, check, uncheck, supported keys, click, explicit submit, element waits, exact URL waits, text assertions and scrolling. Form submission is described below. Persistent login profiles, media, browser file downloads, WebSockets and private-network targets remain unavailable.

Limits: two browser jobs at once; up to 100 records, 20 fields, 30 actions, ten automatic scrolls, 150 routed requests and a configurable timeout of up to 120 seconds (default 60) per workflow after browser launch. Individual text fields are bounded. Invalid selectors and upstream denials are visible failures; unmatched record selectors give an empty dataset. Content is processed in a fresh browser context, not an arbitrary-program security sandbox.

Browser Page Extractor is also available in Sources, Live Public Sources, saved tasks, schedules and the existing run-public-actor MCP tool.


## Forms, submission controls and action results

Load live form test prepares an editable HTTPbin request/response echo workflow. It uses fictional values, creates no order and sends no email. Loading it does not execute it. Save the flow, then Run workflow. Edit, duplicate and reorder individual actions; saved workflows also support editing and duplication without running. Open in Storage and CSV/JSON downloads use the actual persisted result.

Enable Allow form submission and enter up to five exact HTTP/HTTPS action destinations, including the path. Only an explicit Submit action may send one POST to its approved destination. Click, Enter and page scripts cannot send background POSTs. A run permits one to three submissions; POST bodies are capped at 64 KB. POST replay redirects (307/308), other write methods and off-destination writes are blocked. GET form submissions are also supported with an approved action destination. This is intended for sites/forms you are authorized to automate; CAPTCHA solving and persistent authenticated profiles are not included.

Target either the form or its submit button. For forms whose backend depends on a named submit button, target the button. Normal required-field validation applies. To extract a JSON echo/API response, set JSON response path to a property such as form or data.items; otherwise normal DOM extraction runs after the actions. Reserved provenance field collisions are kept under data.

Action results show running/succeeded/failed status, duration and submission HTTP status. Progress and failures persist on the run and saved flow. Traces omit entered values; workflow inputs and collected results are visible to authorized workspace readers. Do not store secrets in a shared workflow. A request may have reached a server even if a later assertion or response fails: review its outcome before manually running again. No automatic submission retry or exactly-once external delivery is promised.

Create paused schedule does not execute the flow. Submission schedules additionally require Allow this submission workflow to run through schedules. Every server restart pauses enabled submission schedules for review to prevent uncertain catch-up replay. Read-only schedules retain their usual behavior. The same checks apply to browser flows invoked through recipes, tasks and MCP.

New routes: PATCH /api/enterprise/browser-jobs/:id edits a saved flow (409 while running); POST /api/enterprise/browser-jobs/:id/duplicate saves a new copy without execution. Editing clears stale flow results but preserves the old dataset in Storage.

Run npm run test:forms:live for real HTTPbin and TestPages checks, including an actual automatic POST schedule, stored results, failure traces, restart pausing and viewer denials. No paid service or sample response is used.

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

Sources accept browser-crawler; saved recipes use recipe:ID as the task/schedule target. Legacy proxy provisioning routes remain unavailable. Team permissions are enforced separately; see TEAM-AND-HOSTING.md. Public-source failures and private-network rejections never create sample results.

## Hosting limits

The Render free Docker template is suitable for a disposable preview only. Its sleep/ephemeral-storage behavior cannot provide durable scheduled execution using the local JSON database. Hosting deployment, persistent cloud storage, separate customer workspaces, arbitrary program containers and supplied proxy networks are not completed by these changes. No external infrastructure or paid account has been activated.
