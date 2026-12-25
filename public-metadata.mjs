import { decodeHTML } from 'entities';

export function htmlMetadata(html, baseUrl) {
  const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((match) => [match[1].toLowerCase(), decodeHTML(match[2] ?? match[3])]));
  const meta = {};
  for (const match of html.matchAll(/<meta\b(?:[^"'>]|"[^"]*"|'[^']*')*>/gi)) {
    const attrs = attributes(match[0]);
    const key = attrs.property || attrs.name;
    if (key && attrs.content) meta[key.toLowerCase()] = attrs.content;
  }
  let canonicalUrl;
  for (const match of html.matchAll(/<link\b(?:[^"'>]|"[^"]*"|'[^']*')*>/gi)) {
    const attrs = attributes(match[0]);
    if (attrs.rel?.toLowerCase().split(/\s+/).includes('canonical') && attrs.href) {
      try { canonicalUrl = new URL(attrs.href, baseUrl).href; } catch { /* Invalid canonical links are not identities. */ }
    }
  }
  const title = decodeHTML(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim();
  return { title: meta['og:title'] || title, description: meta.description || meta['og:description'] || '', canonicalUrl: canonicalUrl || meta['og:url'] || baseUrl,
    openGraph: { title: meta['og:title'] || null, description: meta['og:description'] || null, image: meta['og:image'] || null, url: meta['og:url'] || null }, meta };
}

// Parse only JSON assigned by the public page. No script evaluation, browser
// execution, private APIs, player requests or media downloads are involved.
export function assignedJson(html, variable) {
  const escaped = variable.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const assignment = new RegExp(`(?:var\\s+)?${escaped}\\s*=\\s*(\\{)`).exec(html);
  if (!assignment) return null;
  const start = assignment.index + assignment[0].length - 1;
  let depth = 0, inString = false, escapedCharacter = false;
  for (let index = start; index < html.length; index++) {
    const char = html[index];
    if (inString) {
      if (escapedCharacter) escapedCharacter = false;
      else if (char === '\\') escapedCharacter = true;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) {
      try { return JSON.parse(html.slice(start, index + 1)); } catch { return null; }
    }
  }
  return null;
}

const textOf = (value) => value?.content || value?.simpleText || value?.runs?.map((run) => run.text || '').join('') || '';
export function youtubeChannelMetadata(html, channelId, maxResults) {
  const data = assignedJson(html, 'ytInitialData');
  const channel = data?.metadata?.channelMetadataRenderer;
  if (channel?.externalId !== channelId) throw new Error('Public channel page identity could not be verified.');
  const tabs = data?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
  const selected = tabs.find((tab) => tab.tabRenderer?.selected)?.tabRenderer?.content;
  if (!selected) throw new Error('Public channel page did not expose its video listing.');
  const rows = [], seen = new Set(), stack = [selected];
  while (stack.length && rows.length < maxResults) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    const video = node.videoRenderer;
    const lockup = node.lockupViewModel;
    const model = lockup?.metadata?.lockupMetadataViewModel;
    const id = video?.videoId || (lockup?.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' ? lockup.contentId : null);
    if (id && /^[\w-]{11}$/.test(id) && !seen.has(id)) {
      const title = textOf(video?.title || model?.title);
      if (title) {
        seen.add(id);
        const displayed = (model?.metadata?.contentMetadataViewModel?.metadataRows || []).flatMap((row) => (row.metadataParts || []).map((part) => textOf(part.text))).filter(Boolean);
        rows.push({ videoId: id, channelId, channelTitle: channel.title, title, url: `https://www.youtube.com/watch?v=${id}`,
          ...(video?.publishedTimeText ? { publishedText: textOf(video.publishedTimeText) } : {}),
          ...(displayed.length ? { displayedMetadata: displayed } : {}),
          source: 'youtube-channel-page', sourceUrl: `https://www.youtube.com/channel/${channelId}/videos`, fetchedAt: new Date().toISOString() });
      }
      continue;
    }
    const children = Object.values(node).filter((child) => child && typeof child === 'object');
    for (let index = children.length - 1; index >= 0; index--) stack.push(children[index]);
  }
  return rows;
}

export function canonicalTikTokUrl(raw) {
  const url = new URL(raw);
  if (!['www.tiktok.com', 'tiktok.com', 'm.tiktok.com'].includes(url.hostname.toLowerCase()) || !/^\/@[\w.]+(?:\/video\/\d+)?\/?$/.test(url.pathname)) throw new Error('Supply a canonical public TikTok profile or video URL.');
  return `https://www.tiktok.com${url.pathname.replace(/\/$/, '')}`;
}

export function tiktokMetadata(data, requestedUrl, retrievalUrl, viaRelay = false) {
  const target = canonicalTikTokUrl(requestedUrl);
  if (!data || data.error || (data.status_code && data.status_code !== 0) || (data.provider_name && data.provider_name !== 'TikTok')) throw new Error('TikTok did not expose public oEmbed metadata for this URL.');
  const handle = new URL(target).pathname.split('/')[1].toLowerCase();
  let authorUrl;
  try { authorUrl = canonicalTikTokUrl(data.author_url); } catch { throw new Error('TikTok author identity could not be verified.'); }
  if (new URL(authorUrl).pathname.split('/')[1].toLowerCase() !== handle) throw new Error('TikTok metadata belongs to a different author.');
  const videoId = new URL(target).pathname.match(/\/video\/(\d+)/)?.[1];
  if (videoId && data.embed_product_id !== videoId && !(data.html || '').includes(`/video/${videoId}`) && !(data.html || '').includes(`/v1/${videoId}`)) throw new Error('TikTok video identity could not be verified.');
  if (!data.title && !data.author_name) throw new Error('TikTok returned no usable public metadata.');
  return { url: target, ...(data.title ? { title: data.title } : {}), ...(data.author_name ? { author: data.author_name } : {}), authorUrl,
    ...(data.thumbnail_url ? { thumbnailUrl: data.thumbnail_url } : {}),
    source: viaRelay ? 'tiktok-oembed-via-jina-reader' : 'tiktok-oembed', sourceUrl: `https://www.tiktok.com/oembed?url=${encodeURIComponent(target)}`,
    retrievalUrl, viaRelay, ...(viaRelay ? { relayMayCache: true } : {}), fetchedAt: new Date().toISOString() };
}

export function tiktokRelayPayload(envelope, targetEndpoint) {
  const data = envelope?.data;
  if (envelope?.code !== 200 || Number(data?.httpStatus) !== 200 || typeof data?.content !== 'string') throw new Error('The public relay did not retrieve successful TikTok JSON.');
  for (const actual of [data.url, data.finalUrl].filter(Boolean)) {
    const actualUrl = new URL(actual), expected = new URL(targetEndpoint);
    if (actualUrl.origin !== expected.origin || actualUrl.pathname !== '/oembed' || actualUrl.searchParams.get('url') !== expected.searchParams.get('url')) throw new Error('The public relay returned a different resource.');
  }
  if (!data.url || /login|private|restricted|access denied/i.test(String(data.warning || ''))) throw new Error('Public metadata is unavailable for this resource.');
  // Reader can turn escaped line breaks inside the unused embed HTML string
  // into literal controls. Escape those controls again; do not evaluate code,
  // infer fields, or parse prose/docs as a substitute for the upstream object.
  const content = data.content.trim();
  if (!content.startsWith('{') || !content.endsWith('}') || content.length > 500000) throw new Error('The public relay did not return JSON metadata.');
  let normalized = '', inString = false, escaped = false;
  for (const char of content) {
    if (inString && char.charCodeAt(0) < 32) {
      normalized += JSON.stringify(char).slice(1, -1);
      escaped = false;
      continue;
    }
    normalized += char;
    if (inString) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') inString = false; }
    else if (char === '"') inString = true;
  }
  try { return JSON.parse(normalized); } catch { throw new Error('The public relay did not return JSON metadata.'); }
}
