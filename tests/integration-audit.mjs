import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const directory = mkdtempSync(path.join(tmpdir(), 'crawlix-integrations-'));
const port = process.env.INTEGRATION_TEST_PORT || '5189';
const received = [];
let deliveryStatus = 204;
const receiver = http.createServer(async (req, res) => {
  let body = ''; for await (const chunk of req) body += chunk;
  received.push(JSON.parse(body));
  if (deliveryStatus === 0) req.socket.destroy();
  else { res.writeHead(deliveryStatus); res.end(); }
});
await new Promise((resolve) => receiver.listen(0, '127.0.0.1', resolve));
// Only redirect this test's webhook transport to a controlled local HTTP
// receiver. The application's public URL restrictions remain unchanged.
const preload = path.join(directory, 'transport.mjs');
writeFileSync(preload, `const original = globalThis.fetch;
globalThis.fetch = (url, options) => original(String(url) === 'https://webhooks.example.com/audit' ? 'http://127.0.0.1:${receiver.address().port}/audit' : url, options);`);
const child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, 'server.mjs'], {
  env: { ...process.env, PORT: port, CRAWLIX_DB_PATH: path.join(directory, 'nested', 'db.json'), SCHEDULER_ENABLED: '0' }, windowsHide: true, stdio: 'pipe'
});
const report = { at: new Date().toISOString(), webhookTransport: 'controlled local HTTP receiver; no third-party notification sent', checks: [] };
async function api(route, method = 'GET', body) {
  const response = await fetch(`http://127.0.0.1:${port}${route}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
function pass(name) { report.checks.push(name); console.log(`PASS ${name}`); }
try {
  await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('error', reject); child.once('exit', (code) => reject(new Error(`Server exited ${code}`))); });
  pass('fresh database starts in a previously missing parent directory');
  for (const route of ['/', '/store', '/pricing', '/console', '/docs', '/legal']) {
    const response = await fetch(`http://127.0.0.1:${port}${route}`);
    assert.equal(response.status, 200); assert.match(response.headers.get('content-type'), /text\/html/);
    const html = await response.text(); assert.match(html, /id="root"/);
    for (const asset of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
      const fetched = await fetch(`http://127.0.0.1:${port}${asset[1]}`);
      assert.equal(fetched.status, 200); assert.doesNotMatch(fetched.headers.get('content-type'), /text\/html/);
    }
    pass(`production HTML and referenced bundles: ${route}`);
  }
  assert.equal((await api('/assets/missing-bundle.js')).status, 404); pass('missing bundle returns 404 instead of HTML');
  assert.equal((await api('/api/does-not-exist')).status, 404); pass('unknown API returns 404');
  assert.equal((await api('/api/billing/stripe-webhook', 'POST', {})).status, 501); pass('unimplemented Stripe processing returns an explicit error');
  assert.equal((await api('/api/webhooks', 'POST', { targetUrl: 'https://webhooks.example.com/audit', eventType: 'UNSUPPORTED' })).status, 400); pass('unsupported webhook events are rejected');
  const added = await api('/api/webhooks', 'POST', { targetUrl: 'https://webhooks.example.com/audit' });
  assert.equal(added.status, 201); const hookId = added.data[0].id;
  for (const status of [204, 503, 0]) {
    deliveryStatus = status;
    const result = await api('/api/runs', 'POST', { actorId: 'website-content-crawler', input: { url: 'https://example.com', maxCrawlPages: 1 }, useLiveCrawl: true });
    assert.equal(result.status, 201, result.data.error); assert.equal(result.data.run.status, 'SUCCEEDED');
    const hook = (await api('/api/webhooks')).data.find((row) => row.id === hookId);
    assert.equal(hook.lastStatus, status); assert.ok(hook.lastDeliveredAt);
    const payload = received.at(-1); assert.equal(payload.event, 'RUN_SUCCEEDED');
    assert.equal(payload.run.id, result.data.run.id); assert.equal(payload.datasetId, result.data.dataset.id);
    assert.equal(payload.itemCount, result.data.dataset.items.length);
    pass(`actual local webhook POST, saved status ${status}, correct dataset and run remains successful`);
  }
  const count = received.length;
  const failed = await api('/api/runs', 'POST', { actorId: 'website-content-crawler', input: { url: 'https://crawlix-audit-missing.invalid' }, useLiveCrawl: true });
  assert.equal(failed.status, 502); assert.equal(received.length, count); pass('failed crawl does not send a success webhook');
  const rpc = await api('/api/mcp', 'POST', { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'list-public-providers', arguments: {} } });
  assert.equal(JSON.parse(rpc.data.result.content[0].text).length, 12); pass('MCP provider discovery returns all 12 real adapter definitions');
  await api(`/api/webhooks/${hookId}`, 'DELETE'); assert.equal((await api('/api/webhooks')).data.length, 0); pass('webhook removal persists');
  report.passed = true;
} catch (error) { report.passed = false; report.failure = error.message; throw error; }
finally {
  if (child.exitCode === null) { const exited = new Promise((resolve) => child.once('exit', resolve)); child.kill(); await exited; }
  await new Promise((resolve) => receiver.close(resolve));
  mkdirSync('outputs', { recursive: true }); writeFileSync('outputs/integration-audit.json', JSON.stringify(report, null, 2));
}
