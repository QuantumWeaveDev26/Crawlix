# Saved tasks and monitoring

Crawlix can save reusable public-data jobs, run them on schedules, remove duplicate identities and alert when observed results differ. This implements selected task, storage and monitoring workflows inspired by Apify, using the existing free public providers.

## Use it

1. Open Tasks & Alerts and choose a public Actor, GitHub import or Google Sheets import.
2. Save the source input, identity fields and optional watch fields. Use `sha` for GitHub commits, `url` for crawled pages, or a unique column name for Sheets.
3. Run the task once to establish a baseline. It does not raise a change alert on its first valid run.
4. Run it again or choose Create paused hourly schedule. In Schedules & Hooks, review the cron/timezone and enable it. The server must remain running.
5. Review added, updated and removed records under Run comparisons. Open compared dataset selects the exact saved result in Storage.
6. Acknowledge alerts when reviewed. Acknowledgement, settings, baselines and history persist across restarts.

You can deliberately adopt an existing dataset as a baseline. Choose a snapshot of the same source with matching identity fields. Editing a task's source, input, identity fields or watch fields resets its baseline, so changing configuration is not misreported as an upstream change.

## Identity and duplicate handling

Explicit identity fields can be comma-separated column names or nested paths such as `metadata.canonicalUrl`. A literal column name containing a dot takes precedence over a nested path. Every record must contain each configured identity field. Missing identity fields cause a visible failed run and alert.

With automatic identity, Crawlix tries id, videoId, sha, url, canonicalUrl and repository, then stable full-row content. Pick explicit fields when tracking updates; full-row identity cannot distinguish an update from an addition/removal. Identity is local to the dataset/task, not a global cross-customer match.

Duplicate removal keeps the first record per identity. Choosing a non-unique field intentionally collapses records sharing that value; for example, using Class Level in a student sheet keeps one representative per level, not every distinct student. Original datasets remain available when creating a deduplicated copy in Storage. Task outputs record their raw, duplicate and saved counts.

## Comparisons and alert rules

- Added, updated and removed counts compare unique identities against the previous valid baseline.
- Watch fields limit update detection. Blank watches all stable fields. A configured watch field absent from both snapshots fails explicitly.
- Collection fields fetchedAt, durationMs, loadedTime and retrievalUrl are ignored recursively. Other timestamp/value changes remain observable.
- Reordered rows and duplicate-only changes do not generate content change alerts.
- The default minimum is one saved record, measured after duplicate removal. Below-minimum results create a quality alert and preserve the previous baseline. Set minimum to zero to interpret a genuinely empty result as removals.
- Failed requests do not produce successful datasets or advance the baseline. Repeated identical unacknowledged failures/quality events coalesce with an occurrence count.
- If a baseline dataset was deleted, the next valid run establishes a new baseline and creates a quality notice; it does not invent removals or additions.
- A task cannot overlap itself, including across manual and scheduled execution. The existing scheduler protects overlap and supports restart catch-up.

Comparisons retain 100 entries and up to 100 detail records per change type, while counts cover the full result. Alerts retain 500 entries. These are local in-app alerts. There is no automatic email, Slack delivery or paid notification service in this release.

## Dataset tools

Storage searches all saved row fields and displays a filtered preview. CSV/JSON downloads contain the visible filtered rows. Clear the filter to download the full dataset. Create deduplicated copy processes the full selected dataset, regardless of the search filter, and creates a new ID; it does not overwrite the original.

## API

- GET/POST `/api/tasks`: list/create tasks.
- PATCH/DELETE `/api/tasks/:id`: edit/delete; linked schedules must be removed before deletion.
- POST `/api/tasks/:id/run`: execute the saved public input.
- POST `/api/tasks/:id/baseline` with datasetId: explicitly choose a stored baseline.
- GET `/api/comparisons`: recent comparisons and bounded change details.
- GET `/api/alerts`: local alert history.
- PATCH `/api/alerts/:id` with acknowledged true/false: mark reviewed/unread.
- POST `/api/datasets/:id/deduplicate` with keyFields: create a derived dataset.
- POST `/api/schedules` with actorId `task:YOUR_TASK_ID`: schedule a task. Saved-task schedules use the task's current saved input and monitoring settings; schedule input is not an override.

Example task:

```json
{
  "name": "Repository commit monitor",
  "actorId": "integration-github",
  "input": {"repository": "QuantumWeaveDev26/Crawlix", "resource": "commits", "maxItems": 20},
  "keyFields": ["sha"],
  "watchFields": ["message"],
  "monitoring": true,
  "deduplicate": true,
  "minimumItems": 1
}
```

Public-source limits still apply. In particular, bounded/first-page sources may drop old rows as new rows arrive; a removal means absent from the observed result window, not proof that the original content was deleted. GitHub/Sheets read access remains public-only. Account-based writes, production tenant isolation, paid services and full cloud Actor execution are outside this release.

Feature references: [Apify tasks and runs](https://docs.apify.com/glossary), [Apify monitoring](https://apify.com/apify/monitoring). Crawlix implements these local workflows independently and does not execute Apify marketplace Actors.
