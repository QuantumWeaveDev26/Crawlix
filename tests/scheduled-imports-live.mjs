import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const port = process.env.SCHEDULED_IMPORTS_PORT || '5191';
const directory = mkdtempSync(path.join(tmpdir(), 'crawlix-scheduled-imports-'));
const dbPath = path.join(directory, 'db.json');
const report = { at: new Date().toISOString(), paidApis: false, credentialsUsed: Boolean(process.env.CRAWLIX_GITHUB_TOKEN), sampleFallback: false, cases: [] };
let child;
async function start() {
  child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: port, CRAWLIX_DB_PATH: dbPath, SCHEDULER_ENABLED: '1' }, windowsHide: true, stdio: 'pipe' });
  await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('error', reject); child.once('exit', (code) => reject(new Error(`Server exited ${code}`))); });
}
async function stop() {
  if (child?.exitCode === null) { const exited = new Promise((resolve) => child.once('exit', resolve)); child.kill(); await exited; }
}
async function api(route, method = 'GET', body) {
  const response = await fetch(`http://127.0.0.1:${port}/api/${route}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
async function until(check, timeout = 45000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { const result = await check(); if (result) return result; await new Promise((resolve) => setTimeout(resolve, 200)); }
  throw new Error('Scheduled import did not complete in time');
}
async function completed(id, oldRunId) {
  return until(async () => {
    const schedule = (await api('schedules')).data.find((row) => row.id === id);
    if (schedule.lastStatus === 'FAILED' && schedule.lastRunId !== oldRunId && schedule.lastError) throw new Error(schedule.lastError);
    return schedule.lastStatus === 'SUCCEEDED' && schedule.lastRunId !== oldRunId ? schedule : null;
  });
}
async function verify(schedule, actorId, input) {
  assert.ok(schedule.lastScheduledFor); assert.ok(schedule.lastDatasetId);
  const run = (await api('runs')).data.find((row) => row.id === schedule.lastRunId);
  assert.equal(run.trigger, 'schedule'); assert.equal(run.scheduleId, schedule.id); assert.equal(run.actorId, actorId); assert.equal(run.mode, 'live-public');
  const stored = (await api(`datasets/${schedule.lastDatasetId}`)).data;
  assert.ok(stored.items.length > 0); assert.equal(stored.provenance.scope, 'public-read-only');
  if (actorId === 'integration-github') assert.equal(stored.items[0].repository, input.repository);
  else { assert.ok(stored.items.some((row) => row['Student Name'] === 'Alexandra')); assert.equal(stored.provenance.source, 'google-sheets-public-csv'); }
  return { runId: run.id, datasetId: stored.id, rows: stored.items.length, source: stored.provenance.source, scheduledFor: schedule.lastScheduledFor };
}
try {
  await start();
  const unknown = await api('schedules', 'POST', { actorId: 'integration-unknown', input: {}, enabled: false });
  assert.equal(unknown.status, 400);
  for (const [actorId, input, invalidInput] of [
    ['integration-github', { repository: 'QuantumWeaveDev26/Crawlix', resource: 'repository' }, { repository: 'invalid repository' }],
    ['integration-google-sheets', { url: 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0', maxRows: 1000 }, { url: 'https://example.com/not-a-sheet' }]
  ]) {
    const created = await api('schedules', 'POST', { name: `${actorId} automatic verification`, actorId, input, cron: '*/5 * * * * *', timezone: 'UTC', enabled: true });
    assert.equal(created.status, 201, created.data.error); const id = created.data.id;
    const initial = await completed(id);
    await api(`schedules/${id}`, 'PATCH', { enabled: false });
    const row = { actorId, scheduleId: id, automatic: await verify(initial, actorId, input) };
    report.cases.push(row);
    await api(`schedules/${id}`, 'PATCH', { input: invalidInput });
    const failed = await api(`schedules/${id}/run`, 'POST', {});
    assert.equal(failed.status, 422); assert.equal(failed.data.dataset, undefined);
    const failedState = (await api('schedules')).data.find((s) => s.id === id);
    assert.equal(failedState.lastStatus, 'FAILED'); assert.equal(failedState.lastDatasetId, null);
    row.failureClearsDataset = true;
    const enabled = await api(`schedules/${id}`, 'PATCH', { input, enabled: true });
    assert.equal(enabled.status, 200);
    const recovered = await completed(id, failedState.lastRunId);
    await api(`schedules/${id}`, 'PATCH', { enabled: false });
    row.automaticRecovery = await verify(recovered, actorId, input);
    row.paused = true;
    console.log(`PASS ${actorId}: automatic real import, saved provenance, failure without stale dataset, automatic recovery and pause`);
  }
  await stop(); await start();
  for (const row of report.cases) {
    const restored = (await api('schedules')).data.find((s) => s.id === row.scheduleId);
    assert.equal(restored.enabled, false); assert.equal(restored.lastDatasetId, row.automaticRecovery.datasetId);
    assert.deepEqual((await api(`datasets/${restored.lastDatasetId}`)).data.id, row.automaticRecovery.datasetId);
    row.restartPersistence = true;
  }
  report.passed = true; console.log('PASS both paused import schedules and saved datasets survive process restart');
} catch (error) { report.passed = false; report.failure = error.message; throw error; }
finally { await stop(); mkdirSync('outputs', { recursive: true }); writeFileSync('outputs/scheduled-imports-verification.json', JSON.stringify(report, null, 2)); }
