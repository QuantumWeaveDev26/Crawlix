import test from 'node:test';
import assert from 'node:assert/strict';
import { createScheduler, nextOccurrence, validateSchedule } from '../scheduler.mjs';
import { createPublicProviders, productRecords, inputUrls, publishedContacts, matchesSearchQuery } from '../public-providers.mjs';

test('cron honors IANA timezone and rejects invalid schedules', () => {
  assert.equal(nextOccurrence('0 9 * * *', 'Asia/Kolkata', new Date('2026-12-24T00:00:00Z')), '2026-12-24T03:30:00.000Z');
  assert.throws(() => nextOccurrence('broken', 'UTC'));
  assert.throws(() => nextOccurrence('* * * * *', 'Mars/Unknown'));
  assert.throws(() => validateSchedule({ cron: '* * * * *', actorId: 'website-content-crawler', input: [] }));
});

test('claims due slot once, prevents overlap, coalesces missed occurrences', async () => {
  let time = new Date('2026-12-24T10:05:00Z');
  let resolveRun;
  let calls = 0;
  const schedule = { id: 's', cron: '* * * * *', timezone: 'UTC', input: {}, actorId: 'website-content-crawler', enabled: true, nextRunAt: '2026-12-24T10:00:00Z' };
  const scheduler = createScheduler({ getSchedules: () => [schedule], now: () => time, persist() {}, execute: () => { calls++; return new Promise((resolve) => { resolveRun = resolve; }); } });
  scheduler.tick(); scheduler.tick();
  assert.equal(calls, 1);
  assert.equal(schedule.running, true);
  assert.equal(schedule.nextRunAt, '2026-12-24T10:06:00.000Z');
  await assert.rejects(scheduler.run(schedule), /already running/);
  resolveRun({ run: { id: 'run_real' }, dataset: { id: 'ds_real' } });
  await new Promise(setImmediate);
  assert.equal(schedule.lastStatus, 'SUCCEEDED');
  assert.equal(schedule.lastDatasetId, 'ds_real');
  schedule.enabled = false; time = new Date('2026-12-24T10:10:00Z'); scheduler.tick();
  assert.equal(calls, 1);
});

test('failure keeps history and schedules next attempt instead of retry storm', async () => {
  const schedule = { id: 's', cron: '* * * * *', timezone: 'UTC', enabled: true, input: {} };
  const scheduler = createScheduler({ getSchedules: () => [schedule], persist() {}, now: () => new Date('2026-12-24T10:00:00Z'), execute: async () => { throw Object.assign(new Error('Upstream blocked'), { run: { id: 'failed' } }); } });
  await assert.rejects(scheduler.run(schedule), /Upstream blocked/);
  assert.equal(schedule.running, false);
  assert.equal(schedule.lastStatus, 'FAILED');
  assert.equal(schedule.lastRunId, 'failed');
  assert.equal(schedule.nextRunAt, '2026-12-24T10:01:00.000Z');
});

const allowedUrl = (url) => /^https:\/\//.test(url);
function fixtureProviders(fetchImpl) {
  return createPublicProviders({ fetchImpl, allowedUrl, crawlPage: async (url) => ({ url, loadedUrl: url, title: 'Actual fixture page', text: 'Contact sales@example.org', markdown: 'Page text', description: 'Company description', wordCount: 3, links: [], metadata: { openGraph: {} } }), loadHtml: async () => ({ html: '<script type="application/ld+json">{"@type":"Product","name":"Observed product","offers":{"price":"12.50"}}</script>' }), searchPlaces: async () => [{ title: 'Public place', source: 'osm-overpass-live' }], legacySearch: async () => [{ title: 'Real fallback', url: 'https://example.org', source: 'hn-algolia-live' }] });
}

test('YouTube and TikTok adapters retain metadata but discard embedded players', async () => {
  const providers = fixtureProviders(async () => Response.json({ title: 'Public video', author_name: 'Creator', author_url: 'https://www.tiktok.com/@public', embed_product_id: '123', html: '<iframe>never returned</iframe>' }));
  for (const [actorId, url] of [['youtube-scraper', 'https://www.youtube.com/watch?v=abcdefghijk'], ['tiktok-scraper', 'https://www.tiktok.com/@public/video/123']]) {
    const result = await providers.execute(actorId, { url });
    assert.equal(result.items[0].title, 'Public video');
    assert.equal(result.items[0].html, undefined);
    assert.equal(result.mode, 'live-public');
  }
});

test('channel RSS adapter maps actual feed entries', async () => {
  const providers = fixtureProviders(async () => new Response('<feed><entry><yt:videoId>abc</yt:videoId><title>Live title</title><published>2026-12-24</published><author><name>Channel</name></author></entry></feed>'));
  const result = await providers.execute('youtube-scraper', { channelId: 'UC_x5XG1OV2P6uZZ5FSM9Ttw' });
  assert.equal(result.items[0].videoId, 'abc');
  assert.equal(result.items[0].source, 'youtube-channel-rss');
});

test('search provenance and RAG page contents stay distinct', async () => {
  const providers = fixtureProviders(async () => new Response('<rss><channel><item><title>Test found page</title><link>https://example.org</link><description>Observed snippet</description></item></channel></rss>'));
  const result = await providers.execute('rag-web-browser', { query: 'test' });
  assert.equal(result.items[0].searchSource, 'bing-rss');
  assert.equal(result.items[0].markdown, 'Page text');
});

test('products are parsed from nested JSON-LD; no invented product for ordinary pages', () => {
  const html = '<script type="application/ld+json">{"@graph":[{"@type":"Product","name":"P","offers":{"price":"9.99"}}]}</script>';
  assert.equal(productRecords(html, 'https://shop.example/p')[0].offers.price, '9.99');
  assert.deepEqual(productRecords('<h1>No product data</h1>', 'https://example.org'), []);
  assert.deepEqual(inputUrls({ listingUrls: ['shop.example/p'], videoUrls: ['https://example.org'] }), ['https://shop.example/p', 'https://example.org']);
});

test('blocked upstreams fail and never return provided sample rows', async () => {
  const providers = fixtureProviders(async () => new Response('Blocked', { status: 403 }));
  await assert.rejects(providers.execute('youtube-scraper', { url: 'https://youtu.be/abcdefghijk', fallbackOutput: [{ title: 'Fake' }] }), /HTTP 403/);
  await assert.rejects(providers.execute('youtube-scraper', { searchKeywords: 'unsupported' }), /Keyword\/hashtag search/);
});

test('contact and SEC adapters return observed fields only', async () => {
  const providers = fixtureProviders(async () => Response.json({ name: 'Issuer', filings: { recent: { accessionNumber: ['0001-01-001'], form: ['10-K'], filingDate: ['2026-01-01'], primaryDocument: ['filing.htm'] } } }));
  const contacts = await providers.execute('linkedin-lead-enricher', { domains: ['example.org'] });
  assert.deepEqual(contacts.items[0].publishedEmails, ['sales@example.org']);
  assert.equal(contacts.items[0].employees, undefined);
  const filings = await providers.execute('sec-filings-agent', { ciks: ['123'], forms: ['10-K'] });
  assert.equal(filings.items[0].source, 'sec-edgar');
  assert.equal(filings.items[0].form, '10-K');
});


test('query filtering rejects unrelated RSS results and enforces site filters', () => {
  assert.equal(matchesSearchQuery({ title: 'Parts per million', url: 'https://unrelated.example' }, 'BrandMint AI'), false);
  assert.equal(matchesSearchQuery({ title: 'BrandMint AI', url: 'https://brandmintai.io' }, 'BrandMint AI'), true);
  assert.equal(matchesSearchQuery({ title: 'BrandMint AI', url: 'https://unrelated.example' }, 'site:brandmintai.io'), false);
});

test('published contact links survive absent visible addresses', () => {
  const data = publishedContacts('<a href="mailto:Sales%40example.org?subject=Hello">Email us</a><a href="tel:+1-555-0100">Call</a>');
  assert.deepEqual(data.publishedEmails, ['sales@example.org']);
  assert.deepEqual(data.publishedPhones, ['+1-555-0100']);
});

test('a failed schedule retry cannot retain the prior successful dataset', async () => {
  const schedule = { id: 's', cron: '* * * * *', timezone: 'UTC', enabled: false, input: {}, lastDatasetId: 'stale-success' };
  const scheduler = createScheduler({ getSchedules: () => [schedule], persist() {}, execute: async () => { throw new Error('Failed retry'); } });
  await assert.rejects(scheduler.run(schedule), /Failed retry/);
  assert.equal(schedule.lastDatasetId, null);
  assert.equal(schedule.lastStatus, 'FAILED');
});

test('transient source 503 is retried once, while access-denied responses are not', async () => {
  let calls = 0;
  const providers = fixtureProviders(async () => ++calls === 1 ? new Response('Busy', { status: 503 }) : Response.json({ title: 'Recovered metadata', author_name: 'Creator' }));
  const result = await providers.execute('youtube-scraper', { url: 'https://youtu.be/abcdefghijk' });
  assert.equal(calls, 2);
  assert.equal(result.items[0].title, 'Recovered metadata');
  let deniedCalls = 0;
  const denied = fixtureProviders(async () => { deniedCalls++; return new Response('Denied', { status: 403 }); });
  await assert.rejects(denied.execute('youtube-scraper', { url: 'https://youtu.be/abcdefghijk' }), /HTTP 403/);
  assert.equal(deniedCalls, 1);
});
