import { XMLParser } from 'fast-xml-parser';
import { htmlMetadata, youtubeChannelMetadata, canonicalTikTokUrl, tiktokMetadata, tiktokRelayPayload } from './public-metadata.mjs';

const xml = new XMLParser({ ignoreAttributes: false });
const list = (value) => value == null ? [] : Array.isArray(value) ? value : [value];
const limit = (value, fallback = 10, max = 20) => Math.max(1, Math.min(max, Number(value) || fallback));
export const providerError = (message, status = 422) => Object.assign(new Error(message), { status });

export function publishedContacts(html) {
  const emails = new Set();
  const phones = new Set();
  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(mailto|tel):([^"']*)\1/gi)) {
    let value;
    try { value = decodeURIComponent(match[3]).split('?')[0]; } catch { continue; }
    for (const part of value.split(/[,;]/).map((item) => item.trim()).filter(Boolean)) {
      if (match[2].toLowerCase() === 'mailto' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part)) emails.add(part.toLowerCase());
      if (match[2].toLowerCase() === 'tel' && /^\+?[\d\s().-]{5,}$/.test(part)) phones.add(part);
    }
  }
  return { publishedEmails: [...emails], publishedPhones: [...phones] };
}

export function matchesSearchQuery(row, query) {
  const site = query.match(/(?:^|\s)site:([^\s]+)/i)?.[1]?.toLowerCase().replace(/^www\./, '');
  if (site) {
    try { const host = new URL(row.url).hostname.replace(/^www\./, ''); if (host !== site && !host.endsWith(`.${site}`)) return false; }
    catch { return false; }
  }
  const terms = query.replace(/(?:^|\s)site:[^\s]+/gi, '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
  if (!terms.length) return Boolean(site) || query.trim().length > 0;
  const text = `${row.title || ''} ${row.snippet || ''} ${row.url || ''}`.toLowerCase();
  return terms.some((term) => text.includes(term));
}

export const PUBLIC_PROVIDERS = [
  { id: 'browser-crawler', source: 'Chromium / Playwright', capability: 'Render public JavaScript pages, fill forms, choose options, submit to explicitly approved destinations, assert results and extract real fields. Fresh browser sessions; no private networks or media downloads.' },
  { id: 'website-content-crawler', source: 'Public websites', capability: 'Same-site HTTP crawl with text, Markdown and metadata; up to 20 pages/run.' },
  { id: 'crawlee-open-starter', source: 'Public websites', capability: 'Same-site HTTP crawl. No browser execution or access-control bypass.' },
  { id: 'google-maps-scraper', source: 'OpenStreetMap', capability: 'Real public places, addresses, coordinates and available contact tags. Not Google Maps reviews.' },
  { id: 'google-search-scraper', source: 'Bing RSS / Hacker News / Wikipedia', capability: 'Public search results with the actual source attached. Not Google SERP ads or rankings.' },
  { id: 'rag-web-browser', source: 'Public search + websites', capability: 'Search results plus fetched page text/Markdown and per-page errors.' },
  { id: 'youtube-scraper', source: 'YouTube oEmbed / RSS / public channel pages', capability: 'Video metadata and channel listings. Public channel-page metadata is used if RSS is unavailable. No media, transcripts or keyword search.' },
  { id: 'tiktok-scraper', source: 'TikTok oEmbed (direct or free Reader relay)', capability: 'Public profile/video metadata. When the direct connection fails, the free Jina Reader retrieves only official TikTok oEmbed JSON. Relay use is labeled and may be cached; set allowPublicRelay:false to disable it. No media downloads.' },
  { id: 'ecommerce-scraping-tool', source: 'Public product pages', capability: 'Product JSON-LD, Open Graph prices and accessible HTML product details.' },
  { id: 'linkedin-lead-enricher', source: 'Company websites', capability: 'Public company description and published contact links/emails. No inferred emails, employee counts or LinkedIn scraping.' },
  { id: 'sec-filings-agent', source: 'SEC EDGAR', capability: 'Real filing metadata by CIK/ticker. SEC may require a contact User-Agent or restrict access.' },
  { id: 'instagram-scraper', source: 'Instagram public page metadata', capability: 'Actual public profile/post title, description and Open Graph metadata, with entity decoding and canonical-URL validation. Private/login-only pages return errors.' },
  { id: 'facebook-posts-scraper', source: 'Public Facebook HTML', capability: 'Only metadata exposed without login. Private/login-gated content returns an error.' }
];

export function inputUrls(input) {
  const values = [input.url, ...list(input.startUrls), ...list(input.directUrls), ...list(input.listingUrls), ...list(input.videoUrls), ...list(input.postURLs)];
  return [...new Set(values.map((item) => typeof item === 'object' && item ? item.url : item).filter((value) => typeof value === 'string' && value.trim()).map((value) => /^[a-z][a-z\d+.-]*:/i.test(value.trim()) ? value.trim() : `https://${value.trim()}`))].slice(0, 10);
}

export function productRecords(html, url) {
  const products = [];
  function walk(value) {
    for (const item of list(value)) {
      if (!item || typeof item !== 'object') continue;
      if (list(item['@type']).includes('Product')) products.push({ ...item, url: item.url || url, source: 'product-jsonld', fetchedFrom: url });
      if (item['@graph']) walk(item['@graph']);
      if (item.itemListElement) walk(item.itemListElement.map((entry) => entry.item || entry));
      if (item.mainEntity) walk(item.mainEntity);
    }
  }
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(match[1])); } catch { /* An invalid unrelated JSON-LD block is not product data. */ }
  }
  if (products.length) return products;
  const meta = {};
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = match[0].match(/(?:property|name)=["']([^"']+)["']/i)?.[1];
    const value = match[0].match(/content=["']([^"']*)["']/i)?.[1];
    if (key && value) meta[key] = value;
  }
  if (meta['product:price:amount'] || meta['og:price:amount']) return [{ url, title: meta['og:title'] || '', price: meta['product:price:amount'] || meta['og:price:amount'], currency: meta['product:price:currency'] || meta['og:price:currency'] || null, source: 'product-open-graph' }];
  // Common public product-page markup, including the Books to Scrape test shop.
  // Require both a product container and an observed price; never invent one.
  if (/class=["'][^"']*product_main/i.test(html)) {
    const title = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, '').trim();
    const priceText = html.match(/class=["'][^"']*price_color[^"']*["'][^>]*>([\s\S]*?)<\//i)?.[1]?.replace(/<[^>]+>/g, '').trim();
    if (title && priceText) return [{ url, title, priceText, availability: html.match(/class=["'][^"']*availability[^"']*["'][^>]*>([\s\S]*?)<\/(?:p|div)>/i)?.[1]?.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() || null, source: 'product-public-html' }];
  }
  return [];
}

export function createPublicProviders({ fetchImpl = fetch, crawlPage, loadHtml, allowedUrl, searchPlaces, legacySearch }) {
  async function response(url, options = {}) {
    const { timeoutMs = 15000, ...fetchOptions } = options;
    for (let attempt = 0; attempt < 2; attempt++) {
      let result;
      try { result = await fetchImpl(url, { ...fetchOptions, signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': 'Crawlix-PublicData/3.0', ...options.headers } }); }
      catch (error) { throw Object.assign(providerError(`Could not reach ${new URL(url).hostname}: ${error.cause?.code || error.message}. The source may be unavailable from this network.`, 502), { networkFailure: true }); }
      if (result.ok) return result;
      const status = result.status;
      const retryAfter = result.headers.get('retry-after');
      const retryDelay = retryAfter == null ? 250 : Number(retryAfter) * 1000;
      await result.body?.cancel();
      // A single bounded retry for a transient public GET, never for login gates.
      if (attempt === 0 && [429, 502, 503, 504].includes(status) && Number.isFinite(retryDelay) && retryDelay >= 0 && retryDelay <= 2000) {
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
        continue;
      }
      throw Object.assign(providerError(`Public source returned HTTP ${status} (${new URL(url).hostname}).${status === 429 || status === 503 ? ' Try again later; the public source is temporarily unavailable.' : ''}`, status === 429 ? 429 : 502), { upstreamStatus: status });
    }
  }
  async function search(query, max) {
    const q = String(query || '').trim();
    if (!q) throw providerError('Enter a search query.');
    try {
      const feed = xml.parse(await (await response(`https://www.bing.com/search?format=rss&q=${encodeURIComponent(q)}`)).text());
      const results = list(feed.rss?.channel?.item).filter((row) => allowedUrl(row.link)).map((row) => ({ title: row.title, url: row.link, snippet: row.description || '', source: 'bing-rss' })).filter((row) => matchesSearchQuery(row, q)).slice(0, max).map((row, i) => ({ ...row, rank: i + 1, query: q }));
      if (results.length) return results;
    } catch { /* Explicit source on every fallback record preserves provenance. */ }
    return (await legacySearch(q, max)).filter((row) => matchesSearchQuery(row, q)).slice(0, max).map((row, i) => ({ ...row, rank: i + 1, query: q }));
  }
  async function execute(actorId, input, log = () => {}) {
    const urls = inputUrls(input);
    if (urls.some((url) => !allowedUrl(url))) throw providerError('Use valid public http/https URLs.', 400);
    const max = limit(input.maxResults || input.maxItems || input.resultsLimit, 10);
    const warnings = [];
    const items = [];
    async function eachUrl(action) {
      if (!urls.length) throw providerError('Supply public URLs in startUrls, directUrls, videoUrls, listingUrls or url. Keyword/hashtag search is not available for this free provider.');
      for (const url of urls) { try { items.push(...list(await action(url))); } catch (error) { warnings.push(`${url}: ${error.message}`); } }
      if (!items.length && warnings.length) throw providerError(warnings.join(' '), 502);
    }
    if (['website-content-crawler', 'crawlee-open-starter', 'custom'].includes(actorId)) {
      if (!urls.length) throw providerError('Supply at least one public start URL.', 400);
      const queue = [...urls];
      const visited = new Set();
      const origins = new Set(urls.map((url) => new URL(url).origin));
      const cap = limit(input.maxCrawlPages || input.maxRequestsPerCrawl, 1);
      while (queue.length && visited.size < cap) {
        const url = queue.shift();
        if (visited.has(url)) continue;
        visited.add(url);
        try {
          const page = await crawlPage(url);
          items.push({ ...page, source: 'public-http', fetchedAt: new Date().toISOString() });
          log(`Fetched ${page.loadedUrl || url} (${page.wordCount} words)`);
          for (const href of page.links || []) {
            try { const next = new URL(href); next.hash = ''; if (origins.has(next.origin) && allowedUrl(next.href) && !/\.(pdf|png|jpe?g|gif|svg|webp|css|js|mp[34]|wav|zip)(\?|$)/i.test(next.href) && queue.length < 100 && !visited.has(next.href)) queue.push(next.href); } catch { /* Ignore malformed anchors. */ }
          }
        } catch (error) { warnings.push(`${url}: ${error.message}`); }
      }
      if (!items.length) throw providerError(warnings.join(' ') || 'No pages could be fetched.', 502);
    } else if (actorId === 'google-maps-scraper') {
      const query = list(input.searchStringsArray)[0] || input.query;
      if (!query || !input.locationQuery) throw providerError('Enter a place search and locationQuery.');
      items.push(...await searchPlaces(query, input.locationQuery, limit(input.maxCrawledPlacesPerSearch || input.maxResults, 10, 50)));
    } else if (['google-search-scraper', 'rag-web-browser'].includes(actorId)) {
      const results = urls.length ? urls.map((url) => ({ url, source: 'supplied-url' })) : await search(input.queries || input.query, max);
      if (!results.length) warnings.push('No public source returned results matching this query. No unrelated or sample results were substituted.');
      for (const row of results) {
        if (actorId !== 'rag-web-browser') { items.push(row); continue; }
        try { const page = await crawlPage(row.url); items.push({ ...row, ...page, searchSource: row.source, source: 'public-rag' }); }
        catch (error) { warnings.push(error.message); items.push({ ...row, contentError: error.message }); }
      }
    } else if (actorId === 'youtube-scraper') {
      if (input.channelId) {
        if (!/^UC[\w-]{22}$/.test(input.channelId)) throw providerError('Use a valid YouTube channelId starting with UC.');
        const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(input.channelId)}`;
        try {
          const feed = xml.parse(await (await response(feedUrl)).text());
          if (!feed.feed || typeof feed.feed !== 'object') throw providerError('The channel feed did not return valid Atom XML.', 502);
          const observedId = feed.feed['yt:channelId'];
          if (observedId && observedId !== input.channelId) throw providerError('The channel feed returned a different channel.', 502);
          for (const entry of list(feed.feed.entry).slice(0, max)) {
            if (!entry['yt:videoId'] || !entry.title) continue;
            items.push({ videoId: entry['yt:videoId'], channelId: input.channelId, title: entry.title, publishedAt: entry.published, author: entry.author?.name, url: `https://www.youtube.com/watch?v=${entry['yt:videoId']}`, source: 'youtube-channel-rss', sourceUrl: feedUrl, fetchedAt: new Date().toISOString() });
          }
        } catch (error) {
          if ([401, 403, 404, 410, 429].includes(error.upstreamStatus)) throw error;
          const channelUrl = `https://www.youtube.com/channel/${input.channelId}/videos`;
          const { html } = await loadHtml(channelUrl);
          items.push(...youtubeChannelMetadata(html, input.channelId, max));
          warnings.push(`RSS unavailable (${error.message}); used verified public channel-page metadata.`);
        }
      } else await eachUrl(async (url) => {
        if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(new URL(url).hostname)) throw providerError('Supply a youtube.com or youtu.be video URL.');
        const data = await (await response(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`)).json();
        return { url, title: data.title, author: data.author_name, authorUrl: data.author_url, thumbnailUrl: data.thumbnail_url, source: 'youtube-oembed' };
      });
    } else if (actorId === 'tiktok-scraper') {
      await eachUrl(async (url) => {
        const target = canonicalTikTokUrl(url);
        const endpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(target)}`;
        let data;
        try { data = await (await response(endpoint, { timeoutMs: 5000 })).json(); }
        catch (error) {
          if (input.allowPublicRelay === false || process.env.TIKTOK_PUBLIC_RELAY === '0' || (!error.networkFailure && !(error.upstreamStatus >= 500))) throw error;
          const retrievalUrl = `https://r.jina.ai/${endpoint}`;
          const envelope = await (await response(retrievalUrl, { timeoutMs: 20000, headers: { Accept: 'application/json', 'X-Engine': 'direct' } })).json();
          const publicData = tiktokRelayPayload(envelope, endpoint);
          const record = tiktokMetadata(publicData, target, retrievalUrl, true);
          warnings.push('Direct TikTok connection failed; retrieved official public oEmbed JSON through the free Reader relay. Relay caching may apply.');
          return record;
        }
        return tiktokMetadata(data, target, endpoint);
      });
    } else if (actorId === 'ecommerce-scraping-tool') {
      await eachUrl(async (url) => {
        const { html } = await loadHtml(url);
        const products = productRecords(html, url);
        if (!products.length) throw providerError('No public Product JSON-LD or price metadata found. Use a product detail page.');
        return products.slice(0, max);
      });
    } else if (actorId === 'linkedin-lead-enricher') {
      const domains = list(input.domains).map((domain) => /^https?:\/\//.test(domain) ? domain : `https://${domain}`);
      if (!urls.length) urls.push(...domains.slice(0, 5));
      await eachUrl(async (url) => {
        if (!allowedUrl(url)) throw providerError('Use public company domains.');
        const page = await crawlPage(url);
        const contactUrl = (page.links || []).find((href) => /\/(contact|contact-us)\/?(?:\?|$)/i.test(href) && new URL(href).origin === new URL(url).origin);
        let contactPage = {};
        if (contactUrl) { try { contactPage = await crawlPage(contactUrl); } catch { warnings.push('Contact page could not be fetched.'); } }
        const text = `${page.text || ''} ${contactPage.text || ''}`;
        return { domain: new URL(url).hostname, url, title: page.title, description: page.description, publishedEmails: [...new Set([...(page.publishedEmails || []), ...(contactPage.publishedEmails || []), ...(text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) || [])])].slice(0, 25), publishedPhones: [...new Set([...(page.publishedPhones || []), ...(contactPage.publishedPhones || [])])].slice(0, 25), contactUrl: contactUrl || null, source: 'company-public-website' };
      });
    } else if (actorId === 'sec-filings-agent') {
      const headers = { 'User-Agent': process.env.SEC_USER_AGENT || 'Crawlix local public filing research', Accept: 'application/json' };
      let ciks = list(input.ciks || input.cik);
      if (!ciks.length && list(input.tickers).length) {
        const data = await (await response('https://www.sec.gov/files/company_tickers.json', { headers })).json();
        const wanted = list(input.tickers).map((ticker) => String(ticker).toUpperCase());
        ciks = Object.values(data).filter((row) => wanted.includes(row.ticker)).map((row) => row.cik_str);
      }
      if (!ciks.length) throw providerError('Supply SEC ciks (preferred) or tickers. Set SEC_USER_AGENT with your contact address if SEC rejects requests.');
      for (const cikValue of ciks.slice(0, 3)) {
        const cik = String(cikValue).replace(/^CIK/i, '');
        if (!/^\d{1,10}$/.test(cik)) throw providerError('CIK must contain 1–10 digits.');
        const data = await (await response(`https://data.sec.gov/submissions/CIK${cik.padStart(10, '0')}.json`, { headers })).json();
        const recent = data.filings?.recent || {};
        const forms = list(input.forms || input.formTypes);
        for (let i = 0; i < (recent.accessionNumber || []).length && items.length < max; i++) {
          if (forms.length && !forms.includes(recent.form[i])) continue;
          const accession = recent.accessionNumber[i];
          items.push({ company: data.name, cik, form: recent.form[i], filingDate: recent.filingDate[i], accessionNumber: accession, url: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accession.replaceAll('-', '')}/${recent.primaryDocument[i]}`, source: 'sec-edgar' });
        }
      }
    } else if (actorId === 'instagram-scraper') {
      await eachUrl(async (url) => {
        const requested = new URL(url);
        if (!['instagram.com', 'www.instagram.com'].includes(requested.hostname.toLowerCase()) || /^\/(accounts|challenge|checkpoint)(\/|$)/.test(requested.pathname)) throw providerError('Supply a public instagram.com profile or post URL.', 400);
        requested.search = ''; requested.hash = '';
        const { html, url: finalUrl } = await loadHtml(requested.href);
        const meta = htmlMetadata(html, finalUrl || requested.href);
        const observed = new URL(meta.canonicalUrl);
        if (!['instagram.com', 'www.instagram.com'].includes(observed.hostname.toLowerCase()) || observed.pathname.replace(/\/$/, '').toLowerCase() !== requested.pathname.replace(/\/$/, '').toLowerCase() || /\/(accounts|challenge|checkpoint)\//.test(finalUrl || '') || !meta.description || /^(?:log\s?in|sign\s?up|instagram)$/i.test(meta.title.trim())) throw providerError('This page does not expose public profile/post metadata without login.', 424);
        return { url: requested.href, title: meta.title, description: meta.description, canonicalUrl: meta.canonicalUrl, openGraph: meta.openGraph, scope: 'public-page-metadata-only', source: 'instagram-public-metadata', sourceUrl: finalUrl || requested.href, fetchedAt: new Date().toISOString() };
      });
    } else if (actorId === 'facebook-posts-scraper') {
      await eachUrl(async (url) => {
        const page = await crawlPage(url);
        if (/log\s?in|sign\s?up|checkpoint|not available/i.test(page.title) || !page.description) throw providerError('This source does not expose content without login. No private content or fabricated posts were returned.', 424);
        return { url, title: page.title, description: page.description, openGraph: page.metadata.openGraph, scope: 'public-page-metadata-only', source: 'public-social-html' };
      });
    } else throw providerError('Unknown public-source Actor.', 404);
    return { items, warnings, provider: PUBLIC_PROVIDERS.find((row) => row.id === actorId)?.source || 'Public websites', mode: 'live-public' };
  }
  return { execute };
}
