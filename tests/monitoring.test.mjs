import test from 'node:test';
import assert from 'node:assert/strict';
import { deduplicateRows, compareRows, validateTask } from '../monitoring.mjs';

test('deduplication keeps first identity, nested fields and input immutable', () => {
  const rows = [{ url: 'a', value: 1 }, { url: 'a', value: 2 }, { url: 'b', value: 3 }];
  assert.deepEqual(deduplicateRows(rows).items, [rows[0], rows[2]]);
  assert.equal(rows.length, 3);
  assert.equal(deduplicateRows([{ item: { id: 0 } }, { item: { id: 0 } }], ['item.id']).duplicateCount, 1);
  assert.equal(deduplicateRows([{ a: 1, b: 2 }, { b: 2, a: 1 }]).duplicateCount, 1);
  assert.throws(() => deduplicateRows([{ name: 'a' }], ['id']));
  assert.throws(() => deduplicateRows([null]));
});
test('comparison identifies additions, removals and updates independently of order', () => {
  const result = compareRows([{ id: 1, price: 10 }, { id: 2, price: 20 }], [{ id: 3, price: 30 }, { id: 1, price: 11 }]);
  assert.equal(result.addedCount, 1); assert.equal(result.updatedCount, 1); assert.equal(result.removedCount, 1);
  assert.equal(result.updated[0].before.price, 10); assert.equal(result.updated[0].after.price, 11);
  assert.equal(compareRows([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 1 }]).changed, false);
});
test('collection timestamps never produce changes while selected fields still do', () => {
  const before = [{ url: 'a', title: 'One', fetchedAt: 'a', crawl: { loadedTime: 'a' }, durationMs: 1 }];
  const after = [{ url: 'a', title: 'One', fetchedAt: 'b', crawl: { loadedTime: 'b' }, durationMs: 999 }];
  assert.equal(compareRows(before, after).changed, false);
  assert.throws(() => compareRows(before, after, { watchFields: ['missingField'] }));
  assert.equal(compareRows(before, [{ ...after[0], title: 'Two' }], { watchFields: ['title'] }).updatedCount, 1);
  assert.equal(compareRows(before, [{ ...after[0], title: 'Two' }], { watchFields: ['url'] }).changed, false);
});
test('empty datasets, duplicates and large differences have explicit counts', () => {
  assert.equal(compareRows([{ id: 1 }], []).removedCount, 1);
  assert.equal(compareRows([], [{ id: 1 }, { id: 1 }]).addedCount, 1);
  const result = compareRows([], Array.from({ length: 150 }, (_, id) => ({ id })));
  assert.equal(result.addedCount, 150); assert.equal(result.added.length, 100);
});
test('task validation rejects ambiguous settings and protects saved configuration', () => {
  const input = { url: 'https://example.com' };
  const task = validateTask({ name: 'Monitor', actorId: 'website-content-crawler', input, keyFields: ['url', 'url'] });
  input.url = 'changed'; assert.equal(task.input.url, 'https://example.com'); assert.deepEqual(task.keyFields, ['url']);
  for (const values of [{ name: ' ' }, { minimumItems: -1 }, { monitoring: 'yes' }, { input: [] }, { keyFields: 'url' }]) assert.throws(() => validateTask({ name: 'x', input: {}, ...values }));
});
