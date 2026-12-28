import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBrowserInput } from "../browser-runner.mjs";
import { permitWrite, jsonRecords } from "../browser-workflow.mjs";
import {
  ensureEnterpriseState,
  createBrowserJob,
  updateBrowserJob,
} from "../local-jobs.mjs";
const base = {
  url: "https://httpbin.org/forms/post",
  allowFormSubmission: true,
  allowedSubmissionUrls: ["https://httpbin.org/post"],
  steps: [{ action: "submit", target: "form" }],
};
test("submission requires explicit exact destinations and bounded actions", () => {
  for (const patch of [
    { allowFormSubmission: false },
    { allowedSubmissionUrls: [] },
    { allowedSubmissionUrls: ["https://*.example.com"] },
    { allowedSubmissionUrls: ["https://u:p@example.com"] },
    { maxSubmissions: 4 },
    { steps: Array(31).fill({ action: "scroll" }) },
    { steps: [{ action: "evaluate", value: "alert(1)" }] },
    { allowScheduledSubmissions: "true" },
    { steps: [{ action: "press", target: "input", value: "F12" }] },
  ])
    assert.throws(() => validateBrowserInput({ ...base, ...patch }));
  assert.equal(validateBrowserInput(base).steps[0].action, "submit");
});
test("writes are limited to one POST during explicit submit only", () => {
  const config = validateBrowserInput(base),
    request = { method: "POST", url: "https://httpbin.org/post", bytes: 10 };
  const controls = {
    attempts: 0,
    current: { method: "POST", destination: request.url, used: false },
  };
  assert.equal(permitWrite(config, request, controls), true);
  for (const patch of [
    { method: "DELETE" },
    { method: "PATCH" },
    { url: "https://httpbin.org/anything" },
    { bytes: 65537 },
  ])
    assert.equal(
      permitWrite(config, { ...request, ...patch }, controls),
      false,
    );
  assert.ok(!permitWrite(config, request, { attempts: 0, current: null }));
  assert.ok(!permitWrite(config, request, { ...controls, attempts: 1 }));
  assert.ok(
    !permitWrite(config, request, {
      ...controls,
      current: { ...controls.current, used: true },
    }),
  );
});
test("JSON response extraction uses own properties and retains real scalar values", () => {
  assert.deepEqual(
    jsonRecords({ data: { items: [{ a: 1 }, { a: 2 }] } }, "data.items", 1),
    [{ a: 1 }],
  );
  assert.deepEqual(jsonRecords({ data: 0 }, "data", 10), [{ value: 0 }]);
  assert.throws(() => jsonRecords({}, "toString", 10));
  assert.throws(() =>
    validateBrowserInput({ ...base, responseJsonPath: "data.__proto__" }),
  );
});
test("editing validates before mutation, preserves old storage and clears stale flow results", () => {
  const db = ensureEnterpriseState({
    runs: [],
    datasets: { old: { items: [{ real: true }] } },
    schedules: [],
  });
  const job = createBrowserJob(db, { ...base, name: "First" });
  job.datasetId = "old";
  job.lastTrace = [{ status: "succeeded" }];
  assert.throws(() => updateBrowserJob(db, job.id, { maxSubmissions: 99 }));
  assert.equal(job.datasetId, "old");
  updateBrowserJob(db, job.id, {
    name: "Edited",
    steps: [{ action: "fill", target: "input", value: "real text" }],
  });
  assert.equal(job.name, "Edited");
  assert.equal(job.datasetId, null);
  assert.deepEqual(job.lastTrace, []);
  assert.equal(db.datasets.old.items[0].real, true);
  job.status = "running";
  assert.throws(() => updateBrowserJob(db, job.id, { name: "Blocked" }), {
    status: 409,
  });
  const copy = createBrowserJob(db, { ...job, name: "Copy" });
  assert.notEqual(copy.id, job.id);
  assert.equal(copy.datasetId, undefined);
  assert.deepEqual(copy.steps, job.steps);
});
