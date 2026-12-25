import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const port = process.env.FREE_INTEGRATIONS_PORT || '5190';
const directory = mkdtempSync(path.join(tmpdir(), 'crawlix-free-integrations-'));
const dbPath = path.join(directory, 'db.json');
const child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: port, CRAWLIX_DB_PATH: dbPath, SCHEDULER_ENABLED: '0' }, windowsHide: true, stdio: 'pipe' });
const base = `http://127.0.0.1:${port}/api/`;
const report = { at: new Date().toISOString(), paidApis: false, credentialsUsed: Boolean(process.env.CRAWLIX_GITHUB_TOKEN), sampleFallback: false, cases: [] };
const client = new Client({ name: 'crawlix-real-client-verification', version: '1.0.0' });
let clientError;
client.onerror = (error) => { clientError = error.message; };
async function api(route, method = 'GET', body) {
  const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
try {
  await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('error', reject); child.once('exit', (code) => reject(new Error(`Server exited ${code}`))); });
  assert.equal((await api('integrations')).data.integrations.length, 2);
  for (const [provider, input] of [
    ['github', { repository: 'QuantumWeaveDev26/Crawlix', resource: 'repository' }],
    ['github', { repository: 'QuantumWeaveDev26/Crawlix', resource: 'commits', maxItems: 3 }],
    ['github', { repository: 'QuantumWeaveDev26/Crawlix', resource: 'issues', maxItems: 3 }],
    ['github', { repository: 'QuantumWeaveDev26/Crawlix', resource: 'releases', maxItems: 3 }],
    ['google-sheets', { url: 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0' }]
  ]) {
    const result = await api('integrations/import', 'POST', { provider, input });
    assert.equal(result.status, 201, result.data.error); assert.equal(result.data.run.mode, 'live-public');
    const dataset = result.data.dataset;
    if (!['issues', 'releases'].includes(input.resource)) assert.ok(dataset.items.length > 0);
    if (provider === 'google-sheets') { assert.ok(dataset.items.some((r) => r['Student Name'] === 'Alexandra')); assert.ok(dataset.columns.includes('Major')); }
    if (input.resource === 'commits') assert.ok(dataset.items.some((r) => r.author === 'pavana-bn24'));
    assert.deepEqual((await api(`datasets/${dataset.id}`)).data, dataset);
    assert.deepEqual(JSON.parse(readFileSync(dbPath)).datasets[dataset.id], dataset);
    const row = { provider, resource: input.resource || 'public-csv', items: dataset.items.length, datasetId: dataset.id, source: dataset.provenance.source, sourceUrl: dataset.provenance.sourceUrl, persistedDatasetVerified: true };
    report.cases.push(row); console.log(JSON.stringify(row));
  }
  await client.connect(new StreamableHTTPClientTransport(new URL(base + 'mcp')));
  const tools = await client.listTools(); assert.ok(tools.tools.some((t) => t.name === 'import-public-data'));
  const imported = await client.callTool({ name: 'import-public-data', arguments: { provider: 'github', input: { repository: 'QuantumWeaveDev26/Crawlix', resource: 'repository' } } });
  assert.ok(!imported.isError); const data = JSON.parse(imported.content[0].text);
  assert.equal(data.dataset.items[0].repository, 'QuantumWeaveDev26/Crawlix');
  const listed = await client.callTool({ name: 'list-datasets', arguments: {} });
  assert.ok(JSON.parse(listed.content[0].text).some((d) => d.id === data.dataset.id));
  const invalid = await client.callTool({ name: 'import-public-data', arguments: { provider: 'google-sheets', input: { url: 'https://example.com/not-a-sheet' } } });
  assert.equal(invalid.isError, true);
  report.mcp = { sdk: '@modelcontextprotocol/sdk', transport: 'StreamableHTTPClientTransport', connected: true, discoveredTools: tools.tools.map((t) => t.name), realImport: data.dataset.id, savedDatasetListed: true, invalidInputReported: true };
  await client.close(); assert.equal(clientError, undefined, clientError);
  report.passed = true; console.log('PASS real MCP SDK connection, discovery, public import, saved dataset lookup and invalid-input response');
} catch (error) { report.passed = false; report.failure = error.message; throw error; }
finally {
  await client.close().catch(() => {});
  if (child.exitCode === null) { const exited = new Promise((resolve) => child.once('exit', resolve)); child.kill(); await exited; }
  mkdirSync('outputs', { recursive: true }); writeFileSync('outputs/free-integrations-verification.json', JSON.stringify(report, null, 2));
}
