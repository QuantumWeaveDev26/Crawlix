import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const directory = mkdtempSync(path.join(tmpdir(), "crawlix-automation-"));
const dbPath = path.join(directory, "db.json");
const port = process.env.AUTOMATION_TEST_PORT || "5197";
const base = `http://127.0.0.1:${port}/api/`;
let child;
const report = {
  at: new Date().toISOString(),
  publicNetwork: true,
  paidApis: false,
  credentialsUsed: false,
  sampleFallback: false,
  checks: [],
  data: {},
};
function pass(name) {
  report.checks.push(name);
  console.log("PASS " + name);
}
async function start(worker = "1") {
  child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: port,
      CRAWLIX_DB_PATH: dbPath,
      BATCH_WORKER_ENABLED: worker,
    },
    windowsHide: true,
    stdio: "pipe",
  });
  await new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("error", reject);
    child.once("exit", (code) => reject(new Error("Server exited " + code)));
  });
}
async function stop() {
  if (child && !child.killed) {
    const closed = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await closed;
  }
}
async function api(route, method = "GET", body) {
  const response = await fetch(base + route, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  return { status: response.status, data };
}
async function ok(route, method = "GET", body, status = 200) {
  const result = await api(route, method, body);
  assert.equal(result.status, status, result.data.error);
  return result.data;
}
async function until(check, timeout = 75000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Timed out waiting for automatic execution.");
}
async function equalDataset(dataset) {
  assert.deepEqual(await ok("datasets/" + dataset.id), dataset);
  assert.deepEqual(
    JSON.parse(readFileSync(dbPath)).datasets[dataset.id],
    dataset,
  );
}
const browserInput = {
  url: "https://quotes.toscrape.com/js/",
  waitForSelector: ".quote",
  recordSelector: ".quote",
  fields: [
    { name: "quote", selector: ".text" },
    { name: "author", selector: ".author" },
  ],
  maxRecords: 20,
  scrollPages: 1,
};
try {
  await start("0");
  const overview = await ok("enterprise/overview");
  assert.equal(overview.browser.installed, true);
  assert.equal(overview.capabilities.cloudHosting, false);
  assert.equal(overview.capabilities.teamPermissions, false);
  pass("Actual Chromium installation and honest local capabilities");
  const batch = await ok(
    "enterprise/jobs",
    "POST",
    {
      name: "Automatic real website batch",
      urls: [
        "https://example.com/#one",
        "https://example.com/#two",
        "https://example.org",
      ],
      concurrency: 2,
      maxRetries: 1,
    },
    201,
  );
  assert.equal(batch.entries.length, 2);
  const pausedBatch = await ok(
    "enterprise/jobs",
    "POST",
    { name: "Pause resume verification", urls: ["https://example.com"] },
    201,
  );
  await ok("enterprise/jobs/" + pausedBatch.id, "PATCH", { action: "pause" });
  await stop();
  await start();
  assert.equal(
    (await ok("enterprise/overview")).cloudJobs.find(
      (row) => row.id === pausedBatch.id,
    ).status,
    "paused",
  );
  const completed = await until(async () => {
    const job = (await ok("enterprise/overview")).cloudJobs.find(
      (job) => job.id === batch.id,
    );
    return job.status === "completed" ? job : false;
  });
  assert.equal(completed.completedCount, 2);
  const batchDataset = await ok("datasets/" + completed.datasetId);
  assert.equal(batchDataset.items.length, 2);
  assert.ok(
    batchDataset.items.every(
      (row) => row.title === "Example Domain" && row.text.length,
    ),
  );
  await equalDataset(batchDataset);
  report.data.batchDataset = batchDataset.id;
  pass(
    "Queued batch survives process restart, runs automatically, saves full real records",
  );
  await ok("enterprise/jobs/" + pausedBatch.id, "PATCH", { action: "resume" });
  await until(async () => {
    const job = (await ok("enterprise/overview")).cloudJobs.find(
      (row) => row.id === pausedBatch.id,
    );
    return job.status === "completed" ? job : false;
  });
  pass(
    "Paused batch stays paused after restart and HTTP resume restarts automatic collection",
  );
  const partial = await ok(
    "enterprise/jobs",
    "POST",
    {
      name: "Real failure visibility",
      urls: [
        "https://example.com",
        "https://crawlix-verification-does-not-exist.invalid",
      ],
      maxRetries: 1,
    },
    201,
  );
  const failed = await until(async () => {
    const job = (await ok("enterprise/overview")).cloudJobs.find(
      (job) => job.id === partial.id,
    );
    return job.status === "partial" ? job : false;
  });
  assert.equal(failed.completedCount, 1);
  assert.equal(failed.failedCount, 1);
  assert.ok(failed.entries.find((entry) => entry.status === "failed").error);
  pass(
    "Real DNS failure remains a failure alongside preserved successful batch data",
  );
  const flow = await ok(
    "enterprise/browser-jobs",
    "POST",
    { ...browserInput, name: "Real JavaScript extraction" },
    201,
  );
  const rendered = await ok(
    "enterprise/browser-jobs/" + flow.id + "/run",
    "POST",
    {},
  );
  assert.equal(rendered.dataset.items.length, 10);
  assert.ok(
    rendered.dataset.items.every(
      (row) => row.quote && row.author && row.source === "public-playwright",
    ),
  );
  await equalDataset(rendered.dataset);
  report.data.browserDataset = rendered.dataset.id;
  pass(
    "Saved browser flow renders real JavaScript data and persists ten structured records",
  );
  const next = await ok(
    "runs",
    "POST",
    {
      actorId: "browser-crawler",
      input: {
        ...browserInput,
        steps: [
          { action: "click", target: ".next a" },
          { action: "wait", target: ".quote" },
        ],
      },
    },
    201,
  );
  assert.ok(next.dataset.items[0].loadedUrl.includes("/page/2/"));
  assert.notEqual(next.dataset.items[0].quote, rendered.dataset.items[0].quote);
  await equalDataset(next.dataset);
  pass(
    "Browser click, selector wait, scroll and page-two extraction use actual navigation",
  );
  const rpc = await ok("mcp", "POST", {
    jsonrpc: "2.0",
    id: 44,
    method: "tools/call",
    params: {
      name: "run-public-actor",
      arguments: {
        actorId: "browser-crawler",
        input: { url: "https://example.com" },
      },
    },
  });
  assert.equal(rpc.result.isError, undefined);
  const mcpResult = JSON.parse(rpc.result.content[0].text);
  assert.equal(mcpResult.dataset.items[0].title, "Example Domain");
  pass("Existing MCP run-public-actor tool executes the new Chromium provider");
  const blocked = await api("runs", "POST", {
    actorId: "browser-crawler",
    input: { url: "http://127.0.0.1" },
  });
  assert.equal(blocked.status, 400);
  assert.equal(blocked.data.run.status, "FAILED");
  pass("Private browser targets fail explicitly without an invented dataset");
  const empty = await ok(
    "runs",
    "POST",
    {
      actorId: "browser-crawler",
      input: {
        url: "https://example.com",
        recordSelector: ".no-such-crawlix-record",
      },
    },
    201,
  );
  assert.equal(empty.dataset.items.length, 0);
  pass("No matching browser elements produce a genuinely empty dataset");
  const recipe = await ok(
    "enterprise/custom-actors",
    "POST",
    {
      name: "Public Sheets recipe",
      actorId: "integration-google-sheets",
      input: {
        url: "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0",
        maxRows: 1000,
      },
    },
    201,
  );
  const imported = await ok(
    "enterprise/custom-actors/" + recipe.id + "/run",
    "POST",
    {},
  );
  assert.equal(imported.dataset.items.length, 30);
  await equalDataset(imported.dataset);
  report.data.recipeDataset = imported.dataset.id;
  const listed = await ok("enterprise/custom-actors/" + recipe.id, "PATCH", {
    published: true,
  });
  assert.equal(listed.published, true);
  pass(
    "Reusable recipe executes the real Sheets adapter, persists data and lists locally",
  );
  const task = await ok(
    "tasks",
    "POST",
    {
      name: "Recipe monitoring",
      actorId: "recipe:" + recipe.id,
      input: recipe.input,
      keyFields: ["Student Name"],
      watchFields: ["Major"],
      minimumItems: 1,
    },
    201,
  );
  const baseline = await ok("tasks/" + task.id + "/run", "POST", {});
  assert.equal(baseline.dataset.monitoring.state, "baseline");
  const unchanged = await ok("tasks/" + task.id + "/run", "POST", {});
  assert.equal(unchanged.dataset.monitoring.state, "unchanged");
  pass("Recipe-backed saved tasks establish baselines and compare real data");
  const schedule = await ok(
    "schedules",
    "POST",
    {
      name: "Automatic browser extraction",
      actorId: "browser-crawler",
      cron: "*/10 * * * * *",
      timezone: "UTC",
      input: browserInput,
      enabled: true,
    },
    201,
  );
  const scheduled = await until(async () => {
    const value = (await ok("schedules")).find((row) => row.id === schedule.id);
    if (value.lastStatus === "FAILED") throw new Error(value.lastError);
    return value.lastStatus === "SUCCEEDED" ? value : false;
  });
  await ok("schedules/" + schedule.id, "PATCH", { enabled: false });
  const scheduledDataset = await ok("datasets/" + scheduled.lastDatasetId);
  assert.equal(scheduledDataset.items.length, 10);
  report.data.scheduledBrowserDataset = scheduledDataset.id;
  pass("Browser provider runs automatically through the existing scheduler");
  const recipeSchedule = await ok(
    "schedules",
    "POST",
    {
      name: "Automatic recipe import",
      actorId: "recipe:" + recipe.id,
      input: recipe.input,
      cron: "*/10 * * * * *",
      timezone: "UTC",
      enabled: true,
    },
    201,
  );
  const recipeDone = await until(async () => {
    const value = (await ok("schedules")).find(
      (row) => row.id === recipeSchedule.id,
    );
    if (value.lastStatus === "FAILED") throw new Error(value.lastError);
    return value.lastStatus === "SUCCEEDED" ? value : false;
  });
  await ok("schedules/" + recipeSchedule.id, "PATCH", { enabled: false });
  assert.equal(
    (await ok("datasets/" + recipeDone.lastDatasetId)).items.length,
    30,
  );
  pass("Reusable Actor recipe executes on an automatic schedule");
  assert.equal(
    (await api("enterprise/custom-actors/" + recipe.id, "DELETE")).status,
    409,
  );
  assert.equal((await api("enterprise/proxies", "POST", {})).status, 501);
  assert.equal((await api("enterprise/team", "POST", {})).status, 501);
  assert.equal(
    (
      await api("enterprise/custom-actors", "POST", {
        name: "Unsafe code",
        actorId: "website-content-crawler",
        input: {},
        code: "return []",
      })
    ).status,
    501,
  );
  pass(
    "Unsupported proxies, account roles and arbitrary code are not simulated; linked recipes are protected",
  );
  const exported = await ok("enterprise/backup");
  assert.equal(exported.includesCredentials, false);
  for (const key of [
    "users",
    "sessions",
    "tokens",
    "webhooks",
    "proxyProfiles",
  ])
    assert.equal(exported.state[key], undefined);
  assert.ok(exported.state.schedules.every((row) => !row.enabled));
  assert.ok(exported.state.datasets[rendered.dataset.id]);
  pass(
    "Workspace export contains saved real results and excludes account credentials",
  );
  await stop();
  await start();
  const restored = await ok("enterprise/overview");
  assert.equal(
    restored.cloudJobs.find((job) => job.id === batch.id).status,
    "completed",
  );
  assert.ok(
    restored.customActors.find((row) => row.id === recipe.id).published,
  );
  assert.equal((await ok("datasets/" + rendered.dataset.id)).items.length, 10);
  assert.ok((await ok("schedules")).every((row) => !row.enabled));
  pass(
    "Completed jobs, browser data, listed recipes and paused schedules survive restart",
  );
  await ok("enterprise/browser-jobs/" + flow.id, "DELETE");
  assert.equal(
    (await api("enterprise/browser-jobs/" + flow.id + "/run", "POST", {}))
      .status,
    404,
  );
  await ok("enterprise/jobs/" + partial.id, "DELETE");
  pass(
    "Test-owned browser and batch deletion persists and missing IDs return 404",
  );
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.error = error.message;
  throw error;
} finally {
  await stop();
  mkdirSync("outputs", { recursive: true });
  writeFileSync(
    "outputs/automation-verification.json",
    JSON.stringify(report, null, 2),
  );
}
