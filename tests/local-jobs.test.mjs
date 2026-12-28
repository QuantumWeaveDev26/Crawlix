import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assertPublicBrowserUrl,
  validateBrowserInput,
} from "../browser-runner.mjs";
import {
  ensureEnterpriseState,
  recoverLocalJobs,
  createCloudJob,
  processCloudJob,
  createCustomActor,
  workspaceExport,
  localWorkerStatus,
} from "../local-jobs.mjs";
const fresh = () =>
  ensureEnterpriseState({ runs: [], datasets: {}, schedules: [] });
test("browser URLs reject private DNS, mapped addresses, credentials and non-web protocols", async () => {
  for (const url of [
    "file:///etc/passwd",
    "https://user:pass@example.com",
    "http://localhost",
    "http://127.0.0.1",
    "http://[::1]",
    "http://[::ffff:127.0.0.1]",
    "https://example.com:8080",
  ])
    await assert.rejects(assertPublicBrowserUrl(url));
  for (const address of [
    "10.1.2.3",
    "169.254.169.254",
    "100.64.0.1",
    "192.168.1.1",
    "fc00::1",
  ])
    await assert.rejects(
      assertPublicBrowserUrl("https://public.example", async () => [
        { address },
      ]),
    );
  assert.equal(
    await assertPublicBrowserUrl("https://public.example", async () => [
      { address: "35.211.122.109" },
    ]),
    "https://public.example/",
  );
});
test("browser fields/actions enforce bounded inputs without arbitrary scripts", () => {
  assert.throws(() => validateBrowserInput(null), {status:400});
  for (const input of [
    { scrollPages: NaN },
    { maxRecords: 101 },
    { fields: [{ name: "source", selector: "h1" }] },
    { steps: [{ action: "evaluate", target: "alert(1)" }] },
    {
      fields: [
        { name: "a", selector: "h1" },
        { name: "a", selector: "h2" },
      ],
    },
  ])
    assert.throws(() =>
      validateBrowserInput({ url: "https://example.com", ...input }),
    );
  assert.equal(
    validateBrowserInput({ url: "https://example.com", scrollPages: 0 })
      .scrollPages,
    0,
  );
});
test("batches deduplicate normalized URLs and reject NaN concurrency or fake proxy selection", () => {
  const db = fresh();
  const job = createCloudJob(db, {
    urls: ["https://example.com/#a", "https://example.com/#b"],
  });
  assert.equal(job.entries.length, 1);
  for (const body of [
    { concurrency: "NaN" },
    { maxRetries: 100 },
    { proxyProfileId: "pretend" },
  ])
    assert.throws(() =>
      createCloudJob(db, { urls: ["https://example.com"], ...body }),
    );
  assert.deepEqual(db.proxyProfiles, []);
  assert.deepEqual(db.teamMembers, []);
});
test("worker retries transient failures, preserves full data and bounds concurrency", async () => {
  const db = fresh();
  const job = createCloudJob(db, {
    urls: ["https://a.example", "https://b.example"],
    concurrency: 2,
    maxRetries: 1,
  });
  let calls = 0,
    peak = 0;
  const seen = new Map();
  await processCloudJob(
    db,
    job.id,
    async (url) => {
      calls++;
      peak = Math.max(peak, localWorkerStatus().activeRequests);
      const attempt = (seen.get(url) || 0) + 1;
      seen.set(url, attempt);
      if (attempt === 1)
        throw Object.assign(new Error("temporary failure"), { status: 502 });
      const dataset = { id: url, items: [{ url, text: "full observed data" }] };
      db.datasets[url] = dataset;
      return { run: { id: url }, dataset };
    },
    () => {},
  );
  assert.equal(job.status, "completed");
  assert.equal(calls, 4);
  assert.ok(peak <= 2);
  assert.equal(db.datasets[job.datasetId].items[0].text, "full observed data");
  assert.equal(localWorkerStatus().activeRequests, 0);
});
test("validation failures are not retried and completed items survive recovery", async () => {
  const db = fresh();
  const job = createCloudJob(db, {
    urls: ["https://a.example", "https://b.example"],
    maxRetries: 2,
  });
  let calls = 0;
  await processCloudJob(
    db,
    job.id,
    async () => {
      calls++;
      throw Object.assign(new Error("invalid URL"), { status: 400 });
    },
    () => {},
  );
  assert.equal(calls, 2);
  assert.equal(job.status, "failed");
  job.status = "running";
  job.entries[0].status = "succeeded";
  job.entries[0].datasetId = "prior";
  job.entries[1].status = "running";
  db.datasets.prior = {
    id: "prior",
    items: [{ url: "https://a.example/", text: "retained" }],
  };
  recoverLocalJobs(db);
  assert.equal(job.status, "queued");
  assert.equal(job.entries[1].status, "pending");
  calls = 0;
  await processCloudJob(
    db,
    job.id,
    async (url) => {
      calls++;
      const dataset = { id: "next", items: [{ url, text: "new" }] };
      db.datasets.next = dataset;
      return { run: { id: "next" }, dataset };
    },
    () => {},
  );
  assert.equal(calls, 1);
  assert.equal(db.datasets[job.datasetId].items.length, 2);
});
test("duplicate batch execution is rejected while the first request is active", async () => {
  const db = fresh();
  const job = createCloudJob(db, { urls: ["https://example.com"] });
  let finish;
  const blocked = new Promise((resolve) => {
    finish = resolve;
  });
  const first = processCloudJob(
    db,
    job.id,
    async () => {
      await blocked;
      db.datasets.d = { id: "d", items: [{ url: "https://example.com" }] };
      return { run: { id: "r" }, dataset: db.datasets.d };
    },
    () => {},
  );
  await assert.rejects(
    processCloudJob(
      db,
      job.id,
      () => {},
      () => {},
    ),
    { status: 409 },
  );
  job.pauseRequested = true;
  finish();
  await first;
  assert.equal(job.status, "paused");
});
test("recipes store real source configuration and reject arbitrary code", () => {
  const db = fresh();
  assert.throws(
    () => createCustomActor(db, { name: "unsafe", code: "return sample" }),
    { status: 501 },
  );
  const recipe = createCustomActor(db, {
    name: "Example",
    actorId: "website-content-crawler",
    input: { url: "https://example.com" },
  });
  assert.equal(recipe.runtime, "source-recipe");
  assert.equal(recipe.published, false);
});
test("workspace exports exclude account secrets and pause schedules without mutating live state", () => {
  const db = fresh();
  db.users = [{ passwordHash: "secret" }];
  db.sessions = { secret: "user" };
  db.tokens = [{ value: "secret" }];
  db.schedules = [{ enabled: true, running: true, nextRunAt: "now" }];
  const exported = workspaceExport(db);
  assert.equal(exported.includesCredentials, false);
  assert.ok(!JSON.stringify(exported).includes("secret"));
  assert.equal(exported.state.schedules[0].enabled, false);
  assert.equal(db.schedules[0].enabled, true);
});

test("CSV downloads retain nested values, empty arrays, quotes, Unicode and multiline strings", async () => {
  const { readFileSync } = await import("node:fs");
  const { stripTypeScriptTypes } = await import("node:module");
  const { parse } = await import("csv-parse/sync");
  const source = stripTypeScriptTypes(
    readFileSync(
      new URL("../src/data/dataset-export.ts", import.meta.url),
      "utf8",
    ),
  );
  const { datasetCsv } = await import(
    "data:text/javascript;base64," + Buffer.from(source).toString("base64")
  );
  const items = [
    {
      name: 'Unicode: \u00e9, \"quoted\"\nnext line',
      empty: [],
      nested: { links: ["https://example.com"], ok: true },
      value: null,
    },
    { name: "Second", extra: 0 },
  ];
  const csv = parse(datasetCsv(items), { columns: true });
  assert.equal(csv.length, 2);
  assert.equal(csv[0].name, items[0].name);
  assert.deepEqual(JSON.parse(csv[0].nested), items[0].nested);
  assert.equal(csv[0].empty, "[]");
  assert.equal(csv[1].extra, "0");
});
