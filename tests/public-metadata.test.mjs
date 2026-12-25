import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlMetadata, assignedJson, youtubeChannelMetadata, tiktokRelayPayload } from '../public-metadata.mjs';
import { createPublicProviders } from '../public-providers.mjs';

const channelId = 'UC_x5XG1OV2P6uZZ5FSM9Ttw';
function channelHtml(id = channelId) {
  const data = { metadata: { channelMetadataRenderer: { externalId: id, title: 'Verified channel' } }, contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { selected: true, content: { richGridRenderer: { contents: [
    { richItemRenderer: { content: { lockupViewModel: { contentId: 'abcdefghijk', contentType: 'LOCKUP_CONTENT_TYPE_VIDEO', metadata: { lockupMetadataViewModel: { title: { content: 'First observed title' } } } } } } },
    { richItemRenderer: { content: { videoRenderer: { videoId: '12345678901', title: { runs: [{ text: 'Second observed title' }] }, publishedTimeText: { simpleText: '2 days ago' } } } } }
  ] } } } }] } } };
  return `<script>var ytInitialData = ${JSON.stringify(data)};</script>`;
}
function providers({ fetchImpl, html = '' }) {
  return createPublicProviders({ fetchImpl, loadHtml: async (url) => ({ html, url }), allowedUrl: (url) => /^https:\/\//.test(url), crawlPage: async () => { throw new Error('Unexpected page crawl'); }, searchPlaces: async () => [], legacySearch: async () => [] });
}

test('public HTML metadata supports arbitrary attribute order and decodes entities', () => {
  const data = htmlMetadata('<title>Fallback</title><meta content="Instagram (&#064;instagram)" property="og:title"><meta content="A &quot;quote&quot; &amp; caption > words" property="og:description"><link href="https://www.instagram.com/instagram/" rel="canonical">', 'https://www.instagram.com/instagram/');
  assert.equal(data.title, 'Instagram (@instagram)');
  assert.equal(data.description, 'A "quote" & caption > words');
  assert.equal(data.canonicalUrl, 'https://www.instagram.com/instagram/');
});

test('page JSON extraction handles quoted braces without executing scripts', () => {
  assert.equal(assignedJson('var ytInitialData = { invalidJavascriptProperty: 1 };', 'ytInitialData'), null);
  const payload = { text: '} { " quoted', n: 1 };
  assert.deepEqual(assignedJson(`var ytInitialData = ${JSON.stringify(payload)};`, 'ytInitialData'), payload);
});

test('channel fallback supports both public listing formats, order and identity', () => {
  const rows = youtubeChannelMetadata(channelHtml(), channelId, 2);
  assert.deepEqual(rows.map((row) => row.videoId), ['abcdefghijk', '12345678901']);
  assert.equal(rows[0].source, 'youtube-channel-page');
  assert.equal(rows[1].publishedText, '2 days ago');
  assert.equal(rows[0].publishedAt, undefined);
  assert.throws(() => youtubeChannelMetadata(channelHtml('UC_wrong'), channelId, 2), /identity/);
});

test('RSS 503 falls back to verified public channel metadata', async () => {
  const result = await providers({ fetchImpl: async () => new Response('Unavailable', { status: 503 }), html: channelHtml() }).execute('youtube-scraper', { channelId, maxResults: 1 });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].videoId, 'abcdefghijk');
  assert.match(result.warnings[0], /RSS unavailable/);
});

test('an explicit RSS access denial does not trigger a channel fallback', async () => {
  await assert.rejects(providers({ fetchImpl: async () => new Response('Denied', { status: 403 }), html: channelHtml() }).execute('youtube-scraper', { channelId }), /HTTP 403/);
});

test('Instagram returns observed public metadata and rejects login/canonical mismatch', async () => {
  const html = '<meta content="Creator (&#064;creator)" property="og:title"><meta content="Published creator description" property="og:description"><meta content="https://www.instagram.com/creator/" property="og:url">';
  const result = await providers({ html }).execute('instagram-scraper', { url: 'https://www.instagram.com/creator/' });
  assert.equal(result.items[0].description, 'Published creator description');
  assert.equal(result.items[0].source, 'instagram-public-metadata');
  assert.equal(result.items[0].followers, undefined);
  await assert.rejects(providers({ html }).execute('instagram-scraper', { url: 'https://www.instagram.com/different/' }), /does not expose/);
  await assert.rejects(providers({ html: '<title>Log in</title>' }).execute('instagram-scraper', { url: 'https://www.instagram.com/creator/' }), /without login/);
});

test('TikTok network fallback accepts only successful original oEmbed JSON and labels relay', async () => {
  const endpoint = 'https://www.tiktok.com/oembed?url=' + encodeURIComponent('https://www.tiktok.com/@creator');
  let calls = 0;
  const client = providers({ fetchImpl: async (url, options) => {
    calls++;
    if (!url.startsWith('https://r.jina.ai/')) throw new Error('Network unavailable');
    assert.equal(url, `https://r.jina.ai/${endpoint}`);
    assert.equal(options.headers['X-Engine'], 'direct');
    return Response.json({ code: 200, data: { url: endpoint, finalUrl: endpoint, httpStatus: 200, content: JSON.stringify({ title: 'Observed creator', author_name: 'Creator', author_url: 'https://www.tiktok.com/@creator', provider_name: 'TikTok' }) } });
  } });
  const result = await client.execute('tiktok-scraper', { url: 'https://www.tiktok.com/@creator' });
  assert.equal(calls, 2);
  assert.equal(result.items[0].source, 'tiktok-oembed-via-jina-reader');
  assert.equal(result.items[0].viaRelay, true);
  assert.equal(result.items[0].html, undefined);
  assert.equal(result.items[0].relayMayCache, true);
});

test('relay does not override denied access and can be disabled', async () => {
  let calls = 0;
  const denied = providers({ fetchImpl: async () => { calls++; return new Response('Denied', { status: 403 }); } });
  await assert.rejects(denied.execute('tiktok-scraper', { url: 'https://www.tiktok.com/@creator' }), /HTTP 403/);
  assert.equal(calls, 1);
  calls = 0;
  const unavailable = providers({ fetchImpl: async () => { calls++; throw new Error('Offline'); } });
  await assert.rejects(unavailable.execute('tiktok-scraper', { url: 'https://www.tiktok.com/@creator', allowPublicRelay: false }), /Offline/);
  assert.equal(calls, 1);
});

test('relay rejects errors, different resources and non-JSON documents', () => {
  const endpoint = 'https://www.tiktok.com/oembed?url=https%3A%2F%2Fwww.tiktok.com%2F%40creator';
  assert.throws(() => tiktokRelayPayload({ code: 200, data: { httpStatus: 403, content: '{}' } }, endpoint));
  assert.throws(() => tiktokRelayPayload({ code: 200, data: { httpStatus: 200, url: 'https://example.org', content: '{}' } }, endpoint), /different resource/);
  assert.throws(() => tiktokRelayPayload({ code: 200, data: { httpStatus: 200, url: endpoint, content: 'Documentation example, not JSON' } }, endpoint), /not return JSON/);
});

test('Reader literal controls in unused embed HTML preserve the original metadata fields', () => {
  const endpoint = 'https://www.tiktok.com/oembed?url=https%3A%2F%2Fwww.tiktok.com%2F%40creator';
  const record = tiktokRelayPayload({ code: 200, data: { httpStatus: 200, url: endpoint, content: '{"title":"Observed creator","html":"\n  @creator  \n","author_url":"https://www.tiktok.com/@creator"}' } }, endpoint);
  assert.equal(record.title, 'Observed creator');
  assert.equal(record.author_url, 'https://www.tiktok.com/@creator');
});
