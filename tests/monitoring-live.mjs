import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const port = process.env.MONITORING_TEST_PORT || '5192';
const directory = mkdtempSync(path.join(tmpdir(), 'crawlix-monitoring-'));
const report = { at: new Date().toISOString(), paidApis: false, credentialsUsed: Boolean(process.env.CRAWLIX_GITHUB_TOKEN), sampleFallback: false, checks: [], note: 'Change detection uses intentionally different windows of actual GitHub data. It does not claim a spontaneous upstream edit occurred during the test.' };
let child;
async function start() {
  child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: port, CRAWLIX_DB_PATH: path.join(directory, 'db.json'), SCHEDULER_ENABLED: '1' }, windowsHide: true, stdio: 'pipe' });
  await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('error', reject); child.once('exit', (code) => reject(new Error(`Server exited ${code}`))); });
}
async function stop() { if (child?.exitCode === null) { const exited = new Promise((resolve) => child.once('exit', resolve)); child.kill(); await exited; } }
async function api(route, method = 'GET', body) {
  const response = await fetch(`http://127.0.0.1:${port}/api/${route}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
function pass(name) { report.checks.push(name); console.log(`PASS ${name}`); }
async function successful(route, body, status = 200) { const result = await api(route, 'POST', body); assert.equal(result.status, status, result.data.error); return result.data; }
try {
  await start();
  const baseline = await successful('integrations/import', { provider: 'github', input: { repository: 'QuantumWeaveDev26/Crawlix', resource: 'commits', maxItems: 1 } }, 201);
  const task = await successful('tasks', { name: 'Real GitHub monitor', actorId: 'integration-github', input: { repository: 'QuantumWeaveDev26/Crawlix', resource: 'commits', maxItems: 3 }, keyFields: ['sha'], watchFields: ['message'], minimumItems: 1 }, 201);
  await successful(`tasks/${task.id}/baseline`, { datasetId: baseline.dataset.id });
  const schedule = await successful('schedules', { name: 'Automatic monitored task', actorId: `task:${task.id}`, input: {}, cron: '*/5 * * * * *', timezone: 'UTC', enabled: true }, 201);
  const deadline = Date.now() + 45000; let done;
  while (Date.now() < deadline) {
    done = (await api('schedules')).data.find((s) => s.id === schedule.id);
    if (done.lastStatus === 'FAILED') throw new Error(done.lastError);
    if (done.lastStatus === 'SUCCEEDED') break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.equal(done.lastStatus, 'SUCCEEDED'); await api(`schedules/${schedule.id}`, 'PATCH', { enabled: false });
  const changed = (await api(`datasets/${done.lastDatasetId}`)).data;
  assert.equal(changed.items.length, 3); assert.equal(changed.monitoring.state, 'changed'); assert.equal(changed.monitoring.addedCount, 2);
  const scheduledRun = (await api('runs')).data.find((r) => r.id === done.lastRunId);
  assert.equal(scheduledRun.trigger, 'schedule'); assert.equal(scheduledRun.taskId, task.id); assert.equal(scheduledRun.scheduleId, schedule.id);
  let alerts = (await api('alerts')).data; assert.equal(alerts.filter((a) => a.kind === 'change').length, 1);
  pass('scheduled saved task compares actual GitHub snapshots and creates a real in-app change alert');
  const unchanged = await successful(`tasks/${task.id}/run`, {});
  assert.equal(unchanged.dataset.monitoring.state, 'unchanged');
  assert.equal((await api('alerts')).data.filter((a) => a.kind === 'change').length, 1);
  pass('same real data with fresh timestamps produces no duplicate change alert');
  const racing = await Promise.all([api(`tasks/${task.id}/run`, 'POST', {}), api(`tasks/${task.id}/run`, 'POST', {})]);
  assert.deepEqual(racing.map((r) => r.status).sort(), [200, 409]); pass('overlapping manual task executions are prevented');
  const sheetInput = { url: 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0', maxRows: 1000 };
  const fullSheet = await successful('integrations/import', { provider: 'google-sheets', input: sheetInput }, 201);
  assert.equal(fullSheet.dataset.items.length, 30);
  const expected = [...new Map(fullSheet.dataset.items.map((row) => [row['Class Level'], row])).keys()];
  const grouped = await successful('tasks', { name: 'Real sheet unique class levels', actorId: 'integration-google-sheets', input: sheetInput, keyFields: ['Class Level'], minimumItems: 1 }, 201);
  const unique = await successful(`tasks/${grouped.id}/run`, {});
  assert.equal(unique.dataset.items.length, expected.length); assert.equal(unique.dataset.deduplication.removedCount, 30 - expected.length);
  assert.equal(unique.run.items, expected.length); assert.equal(unique.dataset.monitoring.state, 'baseline');
  pass('30 real public sheet records deduplicate by selected class-level identity and establish a baseline');
  const copy = await successful(`datasets/${fullSheet.dataset.id}/deduplicate`, { keyFields: ['Class Level'] }, 201);
  assert.equal(copy.dataset.items.length, expected.length); assert.equal((await api(`datasets/${fullSheet.dataset.id}`)).data.items.length, 30);
  assert.notEqual(copy.dataset.id, fullSheet.dataset.id); pass('deduplicated dataset copy preserves the original 30-row dataset');
  const originalBaseline = (await api('tasks')).data.find((t) => t.id === grouped.id).baselineDatasetId;
  await api(`tasks/${grouped.id}`, 'PATCH', { minimumItems: 1000 });
  const low = await successful(`tasks/${grouped.id}/run`, {});
  assert.equal(low.dataset.monitoring.state, 'below-minimum');
  assert.equal((await api('tasks')).data.find((t) => t.id === grouped.id).baselineDatasetId, originalBaseline);
  assert.ok((await api('alerts')).data.some((a) => a.taskId === grouped.id && a.kind === 'quality')); pass('quality alert preserves the last valid baseline instead of reporting false removals');
  const failing = await successful('tasks', { name: 'Invalid source failure alert', actorId: 'website-content-crawler', input: { url: 'https://crawlix-monitoring-missing.invalid' }, keyFields: ['url'] }, 201);
  assert.equal((await api(`tasks/${failing.id}/run`, 'POST', {})).status, 502);
  assert.equal((await api(`tasks/${failing.id}/run`, 'POST', {})).status, 502);
  alerts = (await api('alerts')).data; const failure = alerts.find((a) => a.taskId === failing.id && a.kind === 'failure');
  assert.equal(failure.occurrences, 2); assert.equal(alerts.filter((a) => a.taskId === failing.id).length, 1); pass('actual DNS failures raise one coalesced alert with two occurrences');
  await api(`alerts/${failure.id}`, 'PATCH', { acknowledged: true });
  const changes = (await api('comparisons')).data; assert.ok(changes.some((c) => c.taskId === task.id && c.addedCount === 2));
  await stop(); await start();
  assert.equal((await api('alerts')).data.find((a) => a.id === failure.id).acknowledged, true);
  assert.equal((await api('tasks')).data.find((t) => t.id === grouped.id).baselineDatasetId, originalBaseline);
  assert.equal((await api('schedules')).data.find((s) => s.id === schedule.id).enabled, false);
  pass('task configuration, baseline, comparison history, acknowledged alerts and paused schedule survive restart');
  const recursive = await api('tasks', 'POST', { name: 'Nested task', actorId: `task:${task.id}`, input: {} });
  assert.equal(recursive.status, 400);
  assert.equal((await api(`alerts/${failure.id}`, 'PATCH', { acknowledged: 'yes' })).status, 400);
  pass('nested task recursion and invalid alert acknowledgement are rejected');
  assert.equal((await api(`tasks/${task.id}`, 'DELETE')).status, 409);
  pass('linked schedule prevents deletion of its saved task');
  await api(`tasks/${grouped.id}`, 'PATCH', { minimumItems: 1 });
  await api(`datasets/${originalBaseline}`, 'DELETE');
  const reset = await successful(`tasks/${grouped.id}/run`, {});
  assert.equal(reset.dataset.monitoring.state, 'baseline-reset');
  assert.equal(reset.dataset.monitoring.addedCount, 0);
  assert.ok((await api('alerts')).data.some((a) => a.taskId === grouped.id && a.message.includes('Previous baseline dataset unavailable')));
  pass('deleted baseline resets explicitly with a quality notice and no invented changes');
  await api(`tasks/${grouped.id}`, 'PATCH', { watchFields: ['Major'] });
  assert.equal((await api('tasks')).data.find((t) => t.id === grouped.id).baselineDatasetId, null);
  pass('editing comparison configuration resets the baseline deliberately');
  report.realData = { githubTaskId: task.id, scheduledDatasetId: changed.id, actualAddedRecords: changed.monitoring.addedCount, googleSheetRows: 30, uniqueClassLevels: expected.length, duplicateRowsRemoved: 30 - expected.length };
  report.passed = true;
} catch (error) { report.passed = false; report.failure = error.message; throw error; }
finally { await stop(); mkdirSync('outputs', { recursive: true }); writeFileSync('outputs/monitoring-verification.json', JSON.stringify(report, null, 2)); }
