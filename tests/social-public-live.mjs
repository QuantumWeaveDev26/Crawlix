import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const port = process.env.SOCIAL_TEST_PORT || '5188';
const directory = mkdtempSync(path.join(tmpdir(), 'crawlix-social-'));
const child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: port, CRAWLIX_DB_PATH: path.join(directory, 'db.json'), SCHEDULER_ENABLED: '0' }, windowsHide: true, stdio: 'pipe' });
const report = { at: new Date().toISOString(), paidApis: false, sampleFallback: false, cases: [] };
const base = `http://127.0.0.1:${port}/api/`;
try {
  await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('error', reject); child.once('exit', (code) => reject(new Error(`Server exited ${code}`))); });
  for (const [actorId, input] of [
    ['instagram-scraper', { url: 'https://www.instagram.com/instagram/' }],
    ['youtube-scraper', { channelId: 'UC_x5XG1OV2P6uZZ5FSM9Ttw', maxResults: 3 }],
    ['tiktok-scraper', { url: 'https://www.tiktok.com/@scout2015' }]
  ]) {
    const response = await fetch(base + 'runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actorId, input, useLiveCrawl: true }) });
    const data = await response.json();
    const result = { actorId, input, status: response.status, count: data.dataset?.items?.length || 0, runId: data.run?.id, datasetId: data.dataset?.id, records: data.dataset?.items, error: data.error };
    report.cases.push(result);
    console.log(JSON.stringify({ actorId, status: response.status, count: result.count, source: result.records?.[0]?.source, title: result.records?.[0]?.title, error: data.error }));
    assert.equal(response.status, 201, data.error);
    assert.equal(data.run.mode, 'live-public');
    assert.ok(data.dataset.items.length > 0);
    assert.ok(data.dataset.items.every((row) => row.source && !row.html));
    if (actorId === 'youtube-scraper') assert.ok(data.dataset.items.every((row) => row.channelId === input.channelId && /^[\w-]{11}$/.test(row.videoId)));
    if (actorId === 'instagram-scraper') { assert.match(data.dataset.items[0].canonicalUrl, /instagram\.com\/instagram\/?$/); assert.ok(data.dataset.items[0].description.length > 20); }
    if (actorId === 'tiktok-scraper') assert.match(data.dataset.items[0].authorUrl, /tiktok\.com\/@scout2015$/);
    const stored = await (await fetch(base + `datasets/${data.dataset.id}`)).json();
    assert.deepEqual(stored.items, data.dataset.items);
    result.persistedDatasetVerified = true;
  }
  report.passed = true;
} catch (error) {
  report.passed = false; report.failure = error.message; throw error;
} finally {
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill(); await exited;
  mkdirSync('outputs', { recursive: true });
  writeFileSync('outputs/social-public-verification.json', JSON.stringify(report, null, 2));
}
