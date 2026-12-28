import crypto from "node:crypto";
import { validateBrowserInput } from "./browser-runner.mjs";
const fail = (message, status = 400) =>
  Object.assign(new Error(message), { status });
export const ROLES = ["owner", "admin", "developer", "viewer"];
export const LIMITS = Object.freeze({
  maxConcurrency: 4,
  maxPagesPerJob: 100,
  maxRetries: 2,
  maxQueuedJobs: 100,
});
const id = (prefix) => `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
function integer(value, fallback, max) {
  const number = Number(value ?? fallback);
  if (!Number.isInteger(number) || number < 0 || number > max)
    throw fail(`Enter a whole number from 0 to ${max}.`);
  return number;
}
function publicUrl(value) {
  let url;
  try {
    url = new URL(String(value));
  } catch {
    throw fail("Enter valid public HTTP/HTTPS URLs.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    /^(localhost|127\.|10\.|192\.168\.|0\.|\[)/.test(url.hostname)
  )
    throw fail("Enter public HTTP/HTTPS URLs without credentials.");
  url.hash = "";
  return url.href;
}
export function ensureEnterpriseState(db) {
  for (const key of [
    "cloudJobs",
    "browserJobs",
    "proxyProfiles",
    "customActors",
    "teamMembers",
    "opsLogs",
  ])
    if (!Array.isArray(db[key])) db[key] = [];
  db.cloudLimits = { ...LIMITS };
  return db;
}
export function recoverLocalJobs(db) {
  ensureEnterpriseState(db);
  for (const job of db.cloudJobs) {
    if (!Array.isArray(job.entries)) {
      job.status = "legacy";
      job.error =
        "Saved legacy configuration. Create a new batch to run with durable results.";
      continue;
    }
    if (job.status === "running") job.status = "queued";
    for (const entry of job.entries)
      if (entry.status === "running") entry.status = "pending";
  }
  for (const job of db.browserJobs)
    if (job.status === "running") {
      job.status = "interrupted";
      job.error =
        "Server restarted during browser extraction. Run again to retry.";
    }
}
export function appendOpsLog(db, level, area, message) {
  ensureEnterpriseState(db);
  db.opsLogs.unshift({
    id: id("log"),
    timestamp: new Date().toISOString(),
    level,
    area,
    message: String(message).slice(0, 1000),
  });
  db.opsLogs = db.opsLogs.slice(0, 200);
}
export function createCloudJob(db, payload = {}) {
  ensureEnterpriseState(db);
  if (
    !Array.isArray(payload.urls) ||
    !payload.urls.length ||
    payload.urls.length > LIMITS.maxPagesPerJob
  )
    throw fail("Supply between 1 and 100 public URLs.");
  if (
    db.cloudJobs.filter((job) =>
      ["queued", "running", "paused"].includes(job.status),
    ).length >= LIMITS.maxQueuedJobs
  )
    throw fail("The local batch queue is full.", 429);
  if (payload.proxyProfileId)
    throw fail(
      "Proxy routing is not enabled. This batch uses direct public requests.",
      501,
    );
  const urls = [...new Set(payload.urls.map(publicUrl))];
  const now = new Date().toISOString();
  const job = {
    id: id("job"),
    name: String(payload.name || "Public website batch").slice(0, 120),
    urls,
    concurrency: Math.max(1, integer(payload.concurrency, 2, 4)),
    maxRetries: integer(payload.maxRetries, 1, 2),
    status: "queued",
    entries: urls.map((url) => ({ url, status: "pending", attempts: 0 })),
    completedCount: 0,
    failedCount: 0,
    attempts: 0,
    results: [],
    createdAt: now,
    updatedAt: now,
  };
  db.cloudJobs.unshift(job);
  appendOpsLog(
    db,
    "info",
    "batch",
    `Queued ${job.name}: ${urls.length} unique URLs.`,
  );
  return job;
}
let running = new Set(),
  workers = 0;
export function localWorkerStatus() {
  return {
    activeBatches: running.size,
    activeRequests: workers,
    maxRequests: 4,
  };
}
export async function processCloudJob(db, jobId, executeUrl, saveDb) {
  const job = db.cloudJobs.find((job) => job.id === jobId);
  if (!job) throw fail("Batch not found.", 404);
  if (running.has(jobId) || job.status === "running")
    throw fail("This batch is already running.", 409);
  if (running.size >= 2) throw fail("The local batch worker is busy.", 429);
  if (!job.entries)
    throw fail("Create a new batch from this legacy configuration.");
  if (!["queued", "paused", "partial", "failed"].includes(job.status))
    throw fail(
      "This batch has finished. Create a new batch to collect a new snapshot.",
      409,
    );
  if (["partial", "failed"].includes(job.status))
    for (const entry of job.entries)
      if (entry.status === "failed") {
        entry.status = "pending";
        entry.attempts = 0;
      }
  running.add(jobId);
  job.status = "running";
  job.attempts++;
  job.error = null;
  job.pauseRequested = false;
  saveDb(db);
  try {
    let cursor = 0;
    const worker = async () => {
      while (cursor < job.entries.length && !job.pauseRequested) {
        const entry = job.entries[cursor++];
        if (entry.status === "succeeded") continue;
        entry.status = "pending";
        while (workers >= 4 && !job.pauseRequested)
          await new Promise((resolve) => setTimeout(resolve, 100));
        if (job.pauseRequested) break;
        workers++;
        entry.status = "running";
        saveDb(db);
        try {
          for (let attempt = 0; attempt <= job.maxRetries; attempt++) {
            entry.attempts++;
            saveDb(db);
            try {
              const result = await executeUrl(entry.url);
              entry.status = "succeeded";
              entry.datasetId = result.dataset.id;
              entry.runId = result.run.id;
              entry.error = null;
              break;
            } catch (error) {
              entry.error = error.message;
              entry.status = "failed";
              if (
                attempt === job.maxRetries ||
                [400, 401, 403, 404, 415, 422].includes(error.status)
              )
                break;
              await new Promise((resolve) =>
                setTimeout(resolve, 250 * (attempt + 1)),
              );
            }
          }
        } finally {
          workers--;
          job.completedCount = job.entries.filter(
            (entry) => entry.status === "succeeded",
          ).length;
          job.failedCount = job.entries.filter(
            (entry) => entry.status === "failed",
          ).length;
          job.updatedAt = new Date().toISOString();
          saveDb(db);
        }
      }
    };
    await Promise.all(
      Array.from(
        { length: Math.min(job.concurrency, job.entries.length) },
        worker,
      ),
    );
    job.status = job.pauseRequested
      ? "paused"
      : job.failedCount === job.entries.length
        ? "failed"
        : job.failedCount
          ? "partial"
          : "completed";
    const items = job.entries
      .filter((entry) => entry.status === "succeeded")
      .flatMap((entry) => db.datasets[entry.datasetId]?.items || []);
    if (items.length) {
      const dataset = {
        id: job.datasetId || id("ds"),
        name: job.name,
        actorSlug: "crawlix/batch",
        provider: "Public HTTP batch",
        updatedAt: new Date().toISOString(),
        items,
        provenance: { source: "public-http-batch", jobId: job.id },
      };
      db.datasets[dataset.id] = dataset;
      job.datasetId = dataset.id;
    }
    job.results = job.entries.map((entry) => ({ ...entry }));
    appendOpsLog(
      db,
      job.failedCount ? "warn" : "info",
      "batch",
      `${job.name}: ${job.completedCount} succeeded, ${job.failedCount} failed; ${job.status}.`,
    );
    return job;
  } finally {
    running.delete(jobId);
    if (job.status === "running") {
      job.status = "paused";
      job.error = "Batch interrupted. Resume to continue.";
    }
    saveDb(db);
  }
}
export function createBrowserJob(db, payload = {}) {
  ensureEnterpriseState(db);
  const input = validateBrowserInput(payload);
  const job = {
    ...input,
    id: id("br"),
    name: String(payload.name || "Browser extraction").slice(0, 120),
    engine: "Chromium / Playwright",
    status: "saved",
    createdAt: new Date().toISOString(),
  };
  db.browserJobs.unshift(job);
  return job;
}
export function updateBrowserJob(db, jobId, payload = {}) {
  const job=db.browserJobs.find((job)=>job.id===jobId);
  if(!job)throw fail('Browser flow not found.',404);
  if(job.status==='running')throw fail('Wait for the running flow before editing.',409);
  const input=validateBrowserInput({...job,...payload});
  Object.assign(job,input,{name:String(payload.name||job.name).slice(0,120),updatedAt:new Date().toISOString(),revision:(job.revision||1)+1,status:'saved',datasetId:null,runId:null,lastTrace:[],lastSummary:null,error:null});
  return job;
}
export function createCustomActor(db, payload = {}) {
  ensureEnterpriseState(db);
  if (payload.code)
    throw fail(
      "Arbitrary code execution requires an isolated runtime and is unavailable. Save a recipe using a supported source instead.",
      501,
    );
  if (
    !String(payload.name || "").trim() ||
    !payload.actorId ||
    !payload.input ||
    typeof payload.input !== "object" ||
    Array.isArray(payload.input)
  )
    throw fail("A recipe requires a name, source and source settings.");
  const actor = {
    id: id("act"),
    name: payload.name.trim().slice(0, 80),
    slug: `local/${id("recipe")}`,
    actorId: payload.actorId,
    input: structuredClone(payload.input),
    description: String(payload.description || "").slice(0, 300),
    runtime: "source-recipe",
    published: false,
    runsCount: 0,
    createdAt: new Date().toISOString(),
  };
  db.customActors.unshift(actor);
  return actor;
}
export function createProxyProfile() {
  throw fail(
    "No proxy network is configured. Free direct public collection is available; saving a profile does not create a proxy service.",
    501,
  );
}
export function addTeamMember() {
  throw fail(
    "Team invitations and role enforcement are unavailable in this shared local workspace. No invitation was sent.",
    501,
  );
}
export function getCloudOpsSnapshot(db) {
  return {
    limits: LIMITS,
    usage: {
      runsCount: db.runs.length,
      datasetsCount: Object.keys(db.datasets).length,
      cloudJobsCount: db.cloudJobs.length,
      browserJobsCount: db.browserJobs.length,
      customActorsCount: db.customActors.filter(
        (actor) => actor.runtime === "source-recipe",
      ).length,
    },
    worker: localWorkerStatus(),
    logs: db.opsLogs,
  };
}
export function workspaceExport(db) {
  const state = Object.fromEntries(
    [
      "runs",
      "datasets",
      "kvStore",
      "queue",
      "tasks",
      "alerts",
      "comparisons",
      "cloudJobs",
      "browserJobs",
      "customActors",
      "opsLogs",
    ].map((key) => [
      key,
      structuredClone(
        db[key] || (["datasets", "kvStore"].includes(key) ? {} : []),
      ),
    ]),
  );
  state.schedules = (db.schedules || []).map((schedule) => ({
    ...schedule,
    enabled: false,
    running: false,
    nextRunAt: null,
  }));
  return {
    version: "3.0-public-data-export",
    exportedAt: new Date().toISOString(),
    includesCredentials: false,
    state,
  };
}
