import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetCsvUrl, sheetRows, createFreeIntegrations } from '../free-integrations.mjs';

test('sheet URLs preserve gid and discard unrelated parameters', () => {
  assert.equal(sheetCsvUrl('https://docs.google.com/spreadsheets/d/abc/edit?foo=bar#gid=42'), 'https://docs.google.com/spreadsheets/d/abc/export?format=csv&gid=42');
  assert.equal(sheetCsvUrl('https://docs.google.com/spreadsheets/d/e/published/pubhtml?gid=1'), 'https://docs.google.com/spreadsheets/d/e/published/pub?output=csv&gid=1');
  for (const value of ['https://evil.example/spreadsheets/d/abc', 'https://docs.google.com/document/d/abc', 'https://docs.google.com/spreadsheets/d/abc/edit?gid=bad', 'https://user:secret@docs.google.com/spreadsheets/d/abc']) assert.throws(() => sheetCsvUrl(value));
});
test('CSV imports retain quoted commas, newlines, Unicode and leading zeroes', () => {
  const result = sheetRows('\ufeffName,Code,Notes\r\n"Zoë, A",001,"line one\nline two ""quoted"""\r\n');
  assert.deepEqual(result.items, [{ Name: 'Zoë, A', Code: '001', Notes: 'line one\nline two "quoted"' }]);
  assert.equal(result.truncated, false);
  assert.equal(sheetRows('a\n1\n2', 1).truncated, true);
});
test('CSV parser rejects login HTML, duplicate headers and malformed rows', () => {
  for (const text of ['<!DOCTYPE html><html>Login</html>', 'a,a\n1,2', 'a,b\n1']) assert.throws(() => sheetRows(text));
  assert.deepEqual(sheetRows('').items, []);
  assert.equal(Object.hasOwn(sheetRows('__proto__,a\nvalue,1').items[0], '__proto__'), true);
});
test('public sheet import rejects off-service redirects and private responses', async () => {
  for (const response of [new Response('', { status: 302, headers: { Location: 'https://accounts.google.com/login' } }), new Response('', { status: 403 })]) {
    const adapter = createFreeIntegrations({ fetchImpl: async () => response });
    await assert.rejects(adapter.execute('google-sheets', { url: 'https://docs.google.com/spreadsheets/d/abc/edit' }));
  }
});
test('GitHub validates public identity and excludes pull requests from issues', async () => {
  const adapter = createFreeIntegrations({ fetchImpl: async (url) => Response.json(url.includes('/issues?') ? [{ number: 1, title: 'Issue', html_url: 'https://github.com/a/b/issues/1' }, { number: 2, pull_request: {} }] : { full_name: 'a/b', private: false }) });
  const result = await adapter.execute('github', { repository: 'a/b', resource: 'issues' });
  assert.equal(result.items.length, 1); assert.equal(result.items[0].title, 'Issue'); assert.equal(result.provenance.source, 'github-public-api');
  const privateAdapter = createFreeIntegrations({ fetchImpl: async () => Response.json({ full_name: 'a/b', private: true }) });
  await assert.rejects(privateAdapter.execute('github', { repository: 'a/b' }));
});
test('invalid integration inputs fail before making network requests', async () => {
  let calls = 0; const adapter = createFreeIntegrations({ fetchImpl: async () => { calls++; throw new Error(); } });
  await assert.rejects(adapter.execute('github', { repository: '../../etc' }));
  await assert.rejects(adapter.execute('github', { repository: 'a/b', resource: 'delete' }));
  await assert.rejects(adapter.execute('google-sheets', []));
  await assert.rejects(adapter.execute('unknown', {}));
  assert.equal(calls, 0);
});

test('GitHub quota exhaustion reports reset time and optional credentials stay provider-scoped', async () => {
  const adapter = createFreeIntegrations({ githubToken: 'test-only-fixture', fetchImpl: async (_url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test-only-fixture');
    return new Response('', { status: 403, headers: { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(Math.ceil(Date.now() / 1000) + 60) } });
  } });
  await assert.rejects(adapter.execute('github', { repository: 'a/b' }), (error) => error.status === 429 && error.retryAfterSeconds > 0 && Boolean(error.resetAt));
  const sheets = createFreeIntegrations({ githubToken: 'test-only-fixture', fetchImpl: async (_url, options) => {
    assert.equal(options.headers.Authorization, undefined);
    return new Response('name\nactual');
  } });
  assert.equal((await sheets.execute('google-sheets', { url: 'https://docs.google.com/spreadsheets/d/public/edit' })).items.length, 1);
});
