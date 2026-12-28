import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
const directory = fs.mkdtempSync(path.join(tmpdir(), "crawlix-forms-")),
  database = path.join(directory, "db.json");
const port = process.env.FORMS_TEST_PORT || "5220",
  base = `http://127.0.0.1:${port}/api/`;
let child, token;
const report = {
  at: new Date().toISOString(),
  realPublicServices: true,
  paidApis: false,
  sampleFallback: false,
  checks: [],
  datasets: [],
};
const pass = (name) => {
  report.checks.push(name);
  console.log("PASS " + name);
};
async function start() {
  child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: port,
      HOST: "127.0.0.1",
      CRAWLIX_AUTH_MODE: "team",
      CRAWLIX_SETUP_TOKEN: "",
      CRAWLIX_DB_PATH: database,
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
async function api(route, method = "GET", body, auth = token) {
  const response = await fetch(base + route, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(auth ? { Authorization: "Bearer " + auth } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: await response.json() };
}
async function ok(route, method = "GET", body, status = 200, auth = token) {
  const result = await api(route, method, body, auth);
  assert.equal(result.status, status, JSON.stringify(result.data));
  return result.data;
}
async function until(check, timeout = 90000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error("Timed out");
}
const input = {
  url: "https://httpbin.org/forms/post",
  waitForSelector: "form",
  responseJsonPath: "form",
  allowFormSubmission: true,
  allowedSubmissionUrls: ["https://httpbin.org/post"],
  maxSubmissions: 1,
  steps: [
    {
      action: "fill",
      target: "input[name=custname]",
      value: "Crawlix live verification",
    },
    { action: "press", target: "input[name=custname]", value: "Tab" },
    {
      action: "fill",
      target: "input[name=custemail]",
      value: "echo@example.test",
    },
    { action: "check", target: "input[value=medium]" },
    { action: "check", target: "input[value=cheese]" },
    { action: "uncheck", target: "input[value=cheese]" },
    { action: "check", target: "input[value=onion]" },
    { action: "scroll" },
    {
      action: "fill",
      target: "textarea",
      value: "Echo only — no order, no email.",
    },
    { action: "submit", target: "form" },
    { action: "waitUrl", value: "https://httpbin.org/post" },
    { action: "assertText", target: "body", value: "custname" },
  ],
};
try {
  await start();
  const setup = await ok(
    "auth/setup",
    "POST",
    {
      email: "owner@forms-verification.test",
      name: "Forms verification",
      password: "Crawlix-Forms-Test-Only-2026!",
      setupToken: fs.readFileSync(database + ".setup-token", "utf8"),
    },
    201,
  );
  token = setup.token;
  const flow = await ok(
    "enterprise/browser-jobs",
    "POST",
    { ...input, name: "Real form verification" },
    201,
  );
  const pending = ok(`enterprise/browser-jobs/${flow.id}/run`, "POST", {});
  const progress = await until(async () => {
    const value = (await ok("enterprise/overview")).browserJobs.find(
      (row) => row.id === flow.id,
    );
    return value.lastTrace?.length ? value : false;
  });
  assert.ok(progress.runId);
  pass("Running action progress is persisted before completion");
  const result = await pending;
  assert.equal(result.dataset.items.length, 1);
  const row = result.dataset.items[0];
  assert.equal(row.custname, "Crawlix live verification");
  assert.equal(row.custemail, "echo@example.test");
  assert.equal(row.size, "medium");
  assert.equal(row.topping, "onion");
  assert.equal(row.comments, "Echo only — no order, no email.");
  assert.equal(result.run.browserTrace.length, 12);
  assert.equal(result.run.browserSummary.submissionAttempts, 1);
  assert.ok(
    result.run.browserTrace.every((step) => step.status === "succeeded"),
  );
  assert.ok(
    !JSON.stringify(result.run.browserTrace).includes("echo@example.test"),
  );
  assert.deepEqual(await ok("datasets/" + result.dataset.id), result.dataset);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(database)).datasets[result.dataset.id],
    result.dataset,
  );
  report.datasets.push(result.dataset);
  pass(
    "Real Chromium fill, key, radio, check, uncheck, scroll, POST, URL wait and text assertion round trip with exact persisted echo data",
  );
  const copied = await ok(
    `enterprise/browser-jobs/${flow.id}/duplicate`,
    "POST",
    {},
    201,
  );
  assert.notEqual(copied.id, flow.id);
  assert.equal(copied.datasetId, undefined);
  assert.deepEqual(copied.steps, result.job.steps);
  pass(
    "Duplicate preserves actions without executing or copying stale results",
  );
  const edited = await ok(`enterprise/browser-jobs/${copied.id}`, "PATCH", {
    name: "Edited real flow",
    steps: [
      { action: "fill", target: "input[name=custname]", value: "Edited" },
    ],
  });
  assert.equal(edited.status, "saved");
  assert.equal(edited.steps[0].value, "Edited");
  pass("Saved workflow edit validates and clears stale run state");
  const dropdown = await ok(
    "runs",
    "POST",
    {
      actorId: "browser-crawler",
      input: {
        url: "https://testpages.eviltester.com/pages/forms/html-form/",
        waitForSelector: "#HTMLFormElements",
        allowFormSubmission: true,
        allowedSubmissionUrls: [
          "https://testpages.eviltester.com/pages/forms/html-form/submit",
        ],
        steps: [
          {
            action: "fill",
            target: "input[name=username]",
            value: "Crawlix dropdown verification",
          },
          {
            action: "select",
            target: "select[name=dropdown]",
            value: "Drop Down Item 5",
            selectBy: "label",
          },
          {
            action: "select",
            target: 'select[name="multipleselect[]"]',
            value: "ms2",
          },
          { action: "uncheck", target: "input[value=cb3]" },
          { action: "check", target: "input[value=cb1]" },
          { action: "submit", target: "input[type=submit]" },
          {
            action: "assertText",
            target: "body",
            value: "Crawlix dropdown verification",
          },
          { action: "assertText", target: "body", value: "dd5" },
          { action: "assertText", target: "body", value: "ms2" },
        ],
      },
    },
    201,
  );
  assert.equal(dropdown.run.browserSummary.submissionAttempts, 1);
  assert.ok(dropdown.dataset.items[0].text.includes("cb1"));
  report.datasets.push(dropdown.dataset);
  pass(
    "Real public form dropdowns by label/value and submit-button action return actual submitted data",
  );
  assert.equal(
    (
      await api("enterprise/browser-jobs", "POST", {
        ...input,
        allowFormSubmission: false,
      })
    ).status,
    400,
  );
  const denied = await api("runs", "POST", {
    actorId: "browser-crawler",
    input: {
      ...input,
      allowedSubmissionUrls: ["https://httpbin.org/anything"],
    },
  });
  assert.equal(denied.status, 403);
  assert.equal(denied.data.run.browserSummary.submissionAttempts, 0);
  assert.equal(denied.data.run.status, "FAILED");
  pass(
    "Missing permission and mismatched destinations fail without sending a submission",
  );
  const failed = await api("runs", "POST", {
    actorId: "browser-crawler",
    input: {
      ...input,
      steps: [
        ...input.steps,
        {
          action: "assertText",
          target: "body",
          value: "THIS MUST NOT EXIST 8675309",
        },
      ],
    },
  });
  assert.equal(failed.status, 422);
  assert.equal(failed.data.run.browserSummary.submissionAttempts, 1);
  assert.equal(failed.data.run.browserTrace.at(-1).status, "failed");
  assert.ok(failed.data.error.includes("review the outcome"));
  assert.equal(failed.data.dataset, undefined);
  pass(
    "Post-submit assertion failure preserves action trace, warns about sent request and does not retry or invent success",
  );
  const click = await api("runs", "POST", {
    actorId: "browser-crawler",
    input: {
      ...input,
      responseJsonPath: "",
      allowFormSubmission: false,
      allowedSubmissionUrls: [],
      steps: [{ action: "click", target: "button" }],
    },
  });
  assert.equal(click.data.run?.browserSummary?.submissionAttempts, 0);
  assert.equal(click.status, 502);
  pass("Click cannot silently send an unapproved POST");
  const recipe = await ok(
    "enterprise/custom-actors",
    "POST",
    { name: "Form recipe permission check", actorId: "browser-crawler", input },
    201,
  );
  const task = await ok(
    "tasks",
    "POST",
    {
      name: "Form task permission check",
      actorId: "recipe:" + recipe.id,
      input,
      minimumItems: 1,
    },
    201,
  );
  for (const actorId of ["recipe:" + recipe.id, "task:" + task.id])
    assert.equal(
      (
        await api("schedules", "POST", {
          name: "Blocked linked form schedule",
          actorId,
          input: {},
          cron: "0 * * * *",
          timezone: "UTC",
          enabled: true,
        })
      ).status,
      400,
    );
  pass("Recipe and saved-task schedules cannot bypass submission opt-in");
  const schedule = await ok(
    "schedules",
    "POST",
    {
      name: "Paused form automation",
      actorId: "browser-crawler",
      input,
      cron: "0 * * * *",
      timezone: "UTC",
      enabled: false,
    },
    201,
  );
  assert.equal(
    (await api("schedules/" + schedule.id, "PATCH", { enabled: true })).status,
    400,
  );
  pass("Submission schedules require a separate explicit opt-in");
  const manualSchedule = await api(
    "schedules/" + schedule.id + "/run",
    "POST",
    {},
  );
  assert.equal(manualSchedule.status, 400);
  assert.equal(manualSchedule.data.run.browserSummary, undefined);
  pass("Run-now on a submission schedule also enforces the separate opt-in");
  await ok("schedules/" + schedule.id, "PATCH", {
    input: { ...input, allowScheduledSubmissions: true },
    cron: "*/15 * * * * *",
    enabled: true,
  });
  const scheduled = await until(async () => {
    const value = (await ok("schedules")).find((row) => row.id === schedule.id);
    if (value.lastStatus === "FAILED" && value.lastError) throw new Error(value.lastError);
    return value.lastStatus === "SUCCEEDED" ? value : false;
  });
  await ok("schedules/" + schedule.id, "PATCH", { enabled: false });
  const scheduledData = await ok("datasets/" + scheduled.lastDatasetId);
  assert.equal(scheduledData.items[0].custname, "Crawlix live verification");
  report.datasets.push(scheduledData);
  pass(
    "Automatic opted-in form schedule executes a real POST and stores the exact echoed values",
  );
  await ok("schedules/" + schedule.id, "PATCH", {
    cron: "0 0 1 1 *",
    enabled: true,
  });
  await stop();
  await start();
  const restarted = (await ok("schedules")).find(
    (row) => row.id === schedule.id,
  );
  assert.equal(restarted.enabled, false);
  assert.ok(restarted.lastError.includes("restart"));
  pass("Restart pauses submission schedules to prevent uncertain write replay");
  const invite = await ok(
    "team/invitations",
    "POST",
    { email: "viewer@forms-verification.test", role: "viewer" },
    201,
  );
  const viewer = await ok(
    "auth/register",
    "POST",
    {
      email: "viewer@forms-verification.test",
      password: "Crawlix-Forms-Test-Only-2026!",
      inviteToken: invite.inviteToken,
    },
    201,
  );
  for (const [route, method, body] of [
    [`enterprise/browser-jobs/${flow.id}`, "PATCH", { name: "No" }],
    [`enterprise/browser-jobs/${flow.id}/duplicate`, "POST", {}],
    [`enterprise/browser-jobs/${flow.id}/run`, "POST", {}],
  ])
    assert.equal((await api(route, method, body, viewer.token)).status, 403);
  pass("Viewer cannot edit, duplicate or execute browser form workflows");
  console.log("Completed " + report.checks.length + " real form checks.");
} finally {
  await stop();
  fs.mkdirSync("outputs", { recursive: true });
  fs.writeFileSync(
    "outputs/browser-forms-verification.json",
    JSON.stringify(report, null, 2),
  );
}
