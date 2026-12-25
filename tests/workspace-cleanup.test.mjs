import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanWorkspaceSeeds } from '../workspace-cleanup.mjs';
test('known seed tokens, queues, schedules and fake credits are removed', () => {
  const db = { settings: { user: { email: 'founder@Crawlix2.local', creditsUsd: 184.2 } }, tokens: [{ id: 'tok_default', value: 'Crawlix_api_2x9KpLm4QvR8nT_live' }], queue: [{ id: 'q_2', url: 'https://crawlee.dev/docs' }], schedules: [{ id: 'sch_1', name: 'Austin Coffee Leads (Weekly)' }], kvStore: { WEBHOOK_TARGET: 'https://hooks.slack.com/services/T000/B000/DEMO' }, runs: [] };
  cleanWorkspaceSeeds(db); assert.equal(db.tokens.length, 0); assert.equal(db.queue.length, 0); assert.equal(db.schedules.length, 0); assert.equal(db.settings.user.creditsUsd, 0); assert.equal(db.kvStore.WEBHOOK_TARGET, undefined);
});
test('user-created records and processed seed entries are preserved', () => {
  const db = { settings: { user: { email: 'user@example.test', name: 'User' } }, tokens: [{ id: 'real_token', value: 'user-configured' }], queue: [{ id: 'q_2', url: 'https://crawlee.dev/docs', datasetId: 'real' }], schedules: [{ id: 'sch_1', name: 'Austin Coffee Leads (Weekly)', input: { query: 'user-edited' } }], runs: [{ id: 'live', mode: 'live-public', datasetId: 'real' }], datasets: { real: { items: [{ source: 'public-http' }] } } };
  const before = structuredClone(db); cleanWorkspaceSeeds(db); assert.deepEqual(db.tokens, before.tokens); assert.deepEqual(db.queue, before.queue); assert.deepEqual(db.schedules, before.schedules); assert.deepEqual(db.runs, before.runs); assert.deepEqual(db.datasets, before.datasets); assert.equal(db.settings.user.name, 'User');
});
test('explicit sample results are archived once while real and unclassified data stay active', () => {
  const db = { runs: [{ id: 'sample', mode: 'sandbox', datasetId: 'd1' }, { id: 'live', mode: 'live-public', datasetId: 'd2' }], datasets: { d1: { items: [{ sample: true }] }, d2: { items: [{ source: 'public-http' }] }, unknown: { items: [{ historical: true }] } } };
  cleanWorkspaceSeeds(db); assert.equal(db.runs.length, 1); assert.equal(db.datasets.d1, undefined); assert.ok(db.datasets.d2); assert.ok(db.datasets.unknown); assert.ok(db.archivedDemoData.datasets.d1); cleanWorkspaceSeeds(db); assert.equal(db.archivedDemoData.runs.length, 1);
});
