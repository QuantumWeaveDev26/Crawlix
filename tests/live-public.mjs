import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { matchesSearchQuery } from '../public-providers.mjs';

const port = process.env.LIVE_TEST_PORT || '5187';
const directory = mkdtempSync(path.join(tmpdir(), 'crawlix-live-'));
let child;
async function start() {
  child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: port, CRAWLIX_DB_PATH: path.join(directory, 'db.json'), SCHEDULER_ENABLED: '1' }, windowsHide: true, stdio: 'pipe' });
  await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('error', reject); child.once('exit', (code) => reject(new Error(`Server exited ${code}`))); });
}
async function stop() { if (!child || child.exitCode !== null) return; const exited = new Promise((resolve) => child.once('exit', resolve)); child.kill(); await exited; }
async function api(route, method = 'GET', body) {
  const response = await fetch(`http://127.0.0.1:${port}/api/${route}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
async function until(check, milliseconds = 25000) {
  const deadline = Date.now() + milliseconds;
  while (Date.now() < deadline) { const result = await check(); if (result) return result; await new Promise((resolve) => setTimeout(resolve, 200)); }
  throw new Error('Timed out waiting for scheduler');
}
const report = { at: new Date().toISOString(), directory, live: [], scheduler: {} };
try {
  await start();
  const invalid = await api('schedules', 'POST', { cron: 'invalid', input: {} });
  assert.equal(invalid.status, 400);
  const created = await api('schedules', 'POST', { name: 'Automatic BrandMint verification', actorId: 'website-content-crawler', cron: '*/2 * * * * *', timezone: 'UTC', input: { url: 'https://brandmintai.io', maxCrawlPages: 1 }, enabled: true });
  assert.equal(created.status, 201);
  const scheduleId = created.data.id;
  const completed = await until(async () => { const result = await api('schedules'); return result.data.find((row) => row.id === scheduleId && row.lastStatus === 'SUCCEEDED'); });
  await api(`schedules/${scheduleId}`, 'PATCH', { enabled: false });
  await until(async () => !(await api('schedules')).data.find((row) => row.id === scheduleId).running);
  const dataset = (await api(`datasets/${completed.lastDatasetId}`)).data;
  assert.match(dataset.items[0].title, /BrandMint/i);
  assert.equal(dataset.items[0].source, 'public-http');
  report.scheduler = { automaticRun: completed.lastRunId, datasetId: dataset.id, actualTitle: dataset.items[0].title, nextRunAdvanced: Boolean(completed.nextRunAt), pause: true };
  console.log('PASS actual automatic BrandMint run, persisted dataset and pause');
  await stop(); await start();
  const restored = (await api('schedules')).data.find((row) => row.id === scheduleId);
  assert.equal(restored.enabled, false);
  assert.equal(restored.lastDatasetId, completed.lastDatasetId);
  report.scheduler.restartPersistence = true;
  console.log('PASS schedule, paused state and results survive process restart');
  // Re-enable, stop past a due time, then verify an actual missed-run catch-up.
  await api(`schedules/${scheduleId}`, 'PATCH', { enabled: true });
  await stop();
  await new Promise((resolve) => setTimeout(resolve, 2500));
  await start();
  const caughtUp = await until(async () => { const result = await api('schedules'); return result.data.find((row) => row.id === scheduleId && row.lastStatus === 'SUCCEEDED' && row.lastRunId !== completed.lastRunId); });
  await api(`schedules/${scheduleId}`, 'PATCH', { enabled: false });
  await until(async () => !(await api('schedules')).data.find((row) => row.id === scheduleId).running);
  report.scheduler.enabledRestartCatchUp = caughtUp.lastRunId;
  // A subsequent failure must not point at the previous successful dataset.
  await api(`schedules/${scheduleId}`, 'PATCH', { input: { url: 'https://crawlix-e2e-missing.invalid' } });
  const failed = await api(`schedules/${scheduleId}/run`, 'POST', {});
  assert.equal(failed.status, 502);
  const failedState = (await api('schedules')).data.find((row) => row.id === scheduleId);
  assert.equal(failedState.lastStatus, 'FAILED');
  assert.equal(failedState.lastDatasetId, null);
  await api(`schedules/${scheduleId}`, 'PATCH', { input: { url: 'https://brandmintai.io' } });
  const recovered = await api(`schedules/${scheduleId}/run`, 'POST', {});
  assert.equal(recovered.status, 200);
  assert.match(recovered.data.dataset.items[0].title, /BrandMint/i);
  report.scheduler.failureRecovery = true;
  console.log('PASS enabled restart catch-up, failed-run history and recovery without stale dataset');
  const cases = [
    ['website-content-crawler', { url: 'https://brandmintai.io', maxCrawlPages: 2 }],
    ['google-maps-scraper', { searchStringsArray: ['coffee'], locationQuery: 'Austin, TX', maxResults: 3 }],
    ['google-search-scraper', { queries: 'BrandMint AI', maxResults: 3 }],
    ['youtube-scraper', { url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' }],
    ['tiktok-scraper', { url: 'https://www.tiktok.com/@scout2015' }],
    ['ecommerce-scraping-tool', { url: 'https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html' }],
    ['linkedin-lead-enricher', { domains: ['brandmintai.io'] }],
    ['sec-filings-agent', { ciks: ['0000320193'], forms: ['10-K'], maxResults: 2 }],
    ['crawlee-open-starter', { url: 'https://brandmintai.io', maxRequestsPerCrawl: 1 }],
    ['rag-web-browser', { url: 'https://brandmintai.io' }],
    ['youtube-scraper', { channelId: 'UC_x5XG1OV2P6uZZ5FSM9Ttw', maxResults: 2 }],
    ['facebook-posts-scraper', { url: 'https://www.facebook.com/Meta' }],
    ['instagram-scraper', { url: 'https://www.instagram.com/instagram/' }]
  ];
  // Limit concurrent requests and issue no paid API calls.
  for (let offset = 0; offset < cases.length; offset += 2) await Promise.all(cases.slice(offset, offset + 2).map(async ([actorId, input]) => {
    const result = await api('runs', 'POST', { actorId, input, useLiveCrawl: true, estCost: 0 });
    const row = { actorId, input, status: result.status, items: result.data.dataset?.items?.length ?? 0, provider: result.data.run?.provider, source: result.data.dataset?.items?.[0]?.source, title: result.data.dataset?.items?.[0]?.title, error: result.data.error };
    if (result.status === 201) {
      assert.equal(result.data.run.mode, 'live-public');
      const persisted = await api(`datasets/${result.data.dataset.id}`);
      assert.deepEqual(persisted.data.items, result.data.dataset.items);
      row.persistedDatasetVerified = true;
      if (actorId === 'google-search-scraper') for (const item of result.data.dataset.items) assert.ok(matchesSearchQuery(item, input.queries));
      if (actorId === 'linkedin-lead-enricher') {
        assert.ok(result.data.dataset.items[0].publishedEmails.includes('connect@brandmintai.io'));
        row.publishedContactVerified = true;
      }
    } else {
      assert.equal(result.data.dataset, undefined);
      assert.equal(result.data.run.status, 'FAILED');
      row.failureRecorded = true;
    }
    report.live.push(row); console.log(JSON.stringify(row));
  }));
  assert.ok(report.live.some((row) => row.actorId === 'website-content-crawler' && row.status === 201));
} finally {
  await stop(); mkdirSync('outputs', { recursive: true });
  writeFileSync('outputs/live-public-verification.json', JSON.stringify(report, null, 2));
}
