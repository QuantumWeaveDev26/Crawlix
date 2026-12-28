import { hasSubmission } from './browser-workflow.mjs';
import lockfile from 'proper-lockfile';
import { createTeamAccess } from './team-access.mjs';
import http from 'node:http';
import { cleanWorkspaceSeeds } from './workspace-cleanup.mjs';
import { deduplicateRows, compareRows, validateTask } from './monitoring.mjs';
import { createFreeIntegrations, FREE_INTEGRATIONS } from './free-integrations.mjs';
import { htmlMetadata } from './public-metadata.mjs';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createScheduler, validateSchedule, nextOccurrence } from './scheduler.mjs';
import { createPublicProviders, PUBLIC_PROVIDERS, providerError, publishedContacts } from './public-providers.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  hashPassword,
  verifyPassword,
  createSessionToken,
  getRunnerCapabilities,
  resolveProxyConfig
} from './auth-billing-runner.mjs';
import {
  ensureEnterpriseState,
  createCloudJob,
  processCloudJob,
  createBrowserJob,
  updateBrowserJob,
  createCustomActor,
  getCloudOpsSnapshot,
  appendOpsLog,
  recoverLocalJobs, workspaceExport
} from './local-jobs.mjs';
import { runBrowser, browserCapabilities } from './browser-runner.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (fs.existsSync(path.join(__dirname, '.env'))) process.loadEnvFile(path.join(__dirname, '.env'));
const DATA_DIR = path.join(__dirname, 'data');
const DIST_DIR = path.join(__dirname, 'dist');
const DB_PATH = process.env.CRAWLIX_DB_PATH || path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || process.env.API_PORT || 5174);
const HOST = process.env.HOST || '127.0.0.1';
const ACCESS_MODE = process.env.CRAWLIX_AUTH_MODE || (process.env.NODE_ENV === 'production' ? 'team' : 'local');
if(ACCESS_MODE === 'local' && !['127.0.0.1','localhost','::1'].includes(HOST)) throw new Error('Local mode only binds to loopback. Enable CRAWLIX_AUTH_MODE=team before exposing the server.');
let releaseDatabaseLock;
if(ACCESS_MODE === 'team') { fs.mkdirSync(path.dirname(DB_PATH),{recursive:true,mode:0o700}); releaseDatabaseLock=await lockfile.lock(DB_PATH,{realpath:false,stale:10000,update:2000,retries:{retries:15,factor:1,minTimeout:1000,maxTimeout:1000}}); }
process.on('exit',()=>{if(releaseDatabaseLock){try{lockfile.unlockSync(DB_PATH,{realpath:false});}catch{}}});

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

const DEFAULT_DB = {
  settings: { dailyCapUsd: 25, user: { name: 'Local workspace', email: '', plan: 'free-local', creditsUsd: 0 } },
  tokens: [], runs: [], datasets: {}, kvStore: {}, schedules: [], queue: []
};

function loadDb() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true, mode: 0o700 });
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
    return structuredClone(DEFAULT_DB);
  }
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot load database ${DB_PATH}. Restore a valid backup before starting: ${error.message}`);
  }
}

function saveDb(db) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true, mode: 0o700 });
  const temporary = `${DB_PATH}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const descriptor=fs.openSync(temporary,'w',0o600);
  try { fs.writeFileSync(descriptor,JSON.stringify(db,null,2)); fs.fsyncSync(descriptor); } finally {fs.closeSync(descriptor);}
  fs.renameSync(temporary, DB_PATH);
}

function readBody(req) {
  if(req.crawlixBody) return req.crawlixBody;
  req.crawlixBody = new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 5_000_000) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        const parsed=JSON.parse(data);if(!parsed || typeof parsed!=='object' || Array.isArray(parsed)){reject(Object.assign(new Error('Request body must be an object.'),{status:400}));return;}resolve(parsed);
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
  return req.crawlixBody;
}

function trustedOrigin(req){if(!req.headers.origin)return true;try{if(new URL(req.headers.origin).host===req.headers.host)return true;}catch{}return (process.env.CRAWLIX_ALLOWED_ORIGINS || '').split(',').map((origin)=>origin.trim()).includes(req.headers.origin);}
function corsHeaders(req){if(ACCESS_MODE==='local')return {'Access-Control-Allow-Origin':'*'};const origin=req?.headers?.origin;return origin && (process.env.CRAWLIX_ALLOWED_ORIGINS || '').split(',').map((value)=>value.trim()).includes(origin)?{'Access-Control-Allow-Origin':origin,Vary:'Origin'}:{};}
function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    ...corsHeaders(res.req),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(payload));
}

function htmlToMarkdown(html, baseUrl) {
  const metadata = htmlMetadata(html, baseUrl);
  const title = metadata.title;
  const description = metadata.description;
  const langMatch = html.match(/<html[^>]*lang=["']([^"']+)["']/i);

  const headings = [];
  const hRe = /<(h[1-3])[^>]*>([\s\S]*?)<\/\1>/gi;
  let hm;
  while ((hm = hRe.exec(html)) && headings.length < 25) {
    const cleanH = hm[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (cleanH) headings.push(cleanH);
  }

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<(h[1-3])[^>]*>([\s\S]*?)<\/\1>/gi, '\n## $2\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
    .replace(/<\/?(p|div|section|article|br|tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const links = [];
  const linkRe = /<a\b[^>]*\bhref=["']([^"'#]+)["']/gi;
  let m;
  while ((m = linkRe.exec(html)) && links.length < 50) {
    try {
      const resolved = new URL(m[1], baseUrl).href;
      if ((resolved.startsWith('http://') || resolved.startsWith('https://')) && !links.includes(resolved)) {
        links.push(resolved);
      }
    } catch {
      // ignore invalid href
    }
  }

  return {
    title: title || '(untitled page)',
    description,
    languageCode: langMatch ? langMatch[1].trim() : null,
    canonicalUrl: metadata.canonicalUrl,
    openGraph: metadata.openGraph,
    headings,
    markdown: cleaned.slice(0, 12000),
    text: cleaned.replace(/^##\s+/gm, '').replace(/^-\s+/gm, '').slice(0, 12000),
    wordCount: cleaned ? cleaned.split(/\s+/).length : 0,
    linksFound: links.length,
    links: links.slice(0, 25)
  };
}

function normalizeWebsiteUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  const candidate = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
  try { return new URL(candidate).href; } catch { return ''; }
}

function isAllowedPublicUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.localhost') || host.startsWith('[') || /^(0|127)\./.test(host) || host.endsWith('.local')) return false;
    if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

async function loadPublicHtml(target) {
  let url = target;
  for (let redirects = 0; redirects < 6; redirects++) {
    if (!isAllowedPublicUrl(url) || /\.(mp3|m4a|wav|ogg|flac|mp4|webm)(?:[?#]|$)/i.test(url)) throw providerError('Use a public HTML page URL.', 400);
    const hostname = new URL(url).hostname;
    const addresses = isIP(hostname) ? [{ address: hostname }] : await lookup(hostname, { all: true });
    if (addresses.some(({ address }) => /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|::ffff:|f[cd]|fe80:)/i.test(address))) throw providerError('Private network addresses are not public website sources.', 400);
    const response = await fetch(url, { headers: { 'User-Agent': 'Crawlix-PublicData/3.0', Accept: 'text/html,application/xhtml+xml,text/plain;q=0.8' }, signal: AbortSignal.timeout(15000), redirect: 'manual' });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location'); await response.body?.cancel();
      if (!location) throw providerError('Redirect did not provide a location.', 502);
      url = new URL(location, url).href; continue;
    }
    if (!response.ok) { await response.body?.cancel(); throw providerError(`Website returned HTTP ${response.status}`, 502); }
    const type = response.headers.get('content-type') || '';
    if (type && !/text\/|application\/(xhtml\+xml|json|xml)/i.test(type)) { await response.body?.cancel(); throw providerError('This URL is not a text/HTML source.', 415); }
    let bytes = 0; const chunks = [];
    for await (const chunk of response.body || []) { bytes += chunk.length; if (bytes > 5_000_000) throw providerError('Page exceeds the 5 MB extraction limit.', 413); chunks.push(chunk); }
    return { html: Buffer.concat(chunks).toString('utf8'), url };
  }
  throw providerError('Too many redirects.', 502);
}

async function extractLiveUrl(url) {
  const start = Date.now();
  const { html, url: finalUrl } = await loadPublicHtml(url);
  const res = { status: 200 };
  const parsed = htmlToMarkdown(html, finalUrl);
  const durationMs = Date.now() - start;
  return {
    url,
    loadedUrl: finalUrl,
    ...publishedContacts(html),
    status: res.status,
    durationMs,
    title: parsed.title,
    description: parsed.description,
    wordCount: parsed.wordCount,
    linksFound: parsed.linksFound,
    crawl: {
      loadedUrl: finalUrl,
      loadedTime: new Date().toISOString(),
      httpStatusCode: res.status,
      depth: 0
    },
    metadata: {
      canonicalUrl: parsed.canonicalUrl,
      title: parsed.title,
      description: parsed.description,
      languageCode: parsed.languageCode,
      openGraph: parsed.openGraph
    },
    headings: parsed.headings,
    links: parsed.links,
    markdown: parsed.markdown,
    text: parsed.text
  };
}

function extractUrlsFromInput(input) {
  const urls = [];
  if (!input || typeof input !== 'object') return urls;
  if (Array.isArray(input.startUrls)) {
    for (const item of input.startUrls) {
      if (typeof item === 'string') urls.push(item);
      else if (item && typeof item.url === 'string') urls.push(item.url);
    }
  }
  if (Array.isArray(input.directUrls)) {
    for (const u of input.directUrls) if (typeof u === 'string') urls.push(u);
  }
  if (typeof input.url === 'string') urls.push(input.url);
  return urls.filter(Boolean).map(normalizeWebsiteUrl).slice(0, 5);
}

// Free zero-key live data engines (OpenStreetMap Nominatim + Overpass API)
async function searchPlacesLive(query, location, limit = 25) {
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 25));
  const loc = String(location || 'Austin, TX').trim();
  const term = String(query || 'cafe').trim().toLowerCase();

  // Try Overpass API for dense real business POIs around the city first
  try {
    const geoRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(loc)}`, {
      headers: { 'User-Agent': 'Crawlix/2.0 (https://crawlix.dev)' },
      signal: AbortSignal.timeout(6000)
    });
    const geo = await geoRes.json();
    if (Array.isArray(geo) && geo[0]?.lat && geo[0]?.lon) {
      const lat = Number(geo[0].lat);
      const lon = Number(geo[0].lon);
      const amenity = term.includes('hotel') ? 'hotel' : term.includes('restaurant') ? 'restaurant' : 'cafe';
      const ovQuery = `[out:json][timeout:8];node["amenity"="${amenity}"](around:8000,${lat},${lon});out ${safeLimit};`;
      const ovRes = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Crawlix/2.0' },
        body: `data=${encodeURIComponent(ovQuery)}`,
        signal: AbortSignal.timeout(9000)
      });
      const ov = await ovRes.json();
      const elems = (ov?.elements || []).filter((e) => e.tags?.name).slice(0, safeLimit);
      if (elems.length > 0) {
        return elems.map((e, idx) => ({
          rank: idx + 1,
          title: e.tags.name,
          address: [e.tags['addr:housenumber'], e.tags['addr:street'], e.tags['addr:city'] || loc].filter(Boolean).join(', '),
          type: e.tags.amenity || amenity,
          lat: Number(e.lat),
          lon: Number(e.lon),
          website: e.tags.website || '',
          source: 'osm-overpass-live'
        }));
      }
    }
  } catch { /* fallback to Nominatim below */ }

  const q = [query, location].filter(Boolean).join(' ').trim() || 'coffee Austin';
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=${safeLimit}&addressdetails=1&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Crawlix/2.0 (https://crawlix.dev)' },
    signal: AbortSignal.timeout(10000)
  });
  const rows = await res.json();
  return (Array.isArray(rows) ? rows : []).map((p, idx) => ({
    rank: idx + 1,
    title: p.name || String(p.display_name || '').split(',')[0],
    address: p.display_name,
    type: p.type || p.class || 'place',
    lat: Number(p.lat),
    lon: Number(p.lon),
    source: 'openstreetmap-live'
  }));
}

async function searchWebLive(query, maxResults = 8) {
  const q = String(query || '').trim();
  if (!q) return [];
  const items = [];
  // Primary: Hacker News Algolia live search JSON API (free, no key, returns real URLs & titles)
  try {
    const hnRes = await fetch(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&hitsPerPage=${maxResults}`, {
      signal: AbortSignal.timeout(8000)
    });
    const hn = await hnRes.json();
    for (const hit of (hn.hits || [])) {
      const href = hit.url || (hit.objectID ? `https://news.ycombinator.com/item?id=${hit.objectID}` : '');
      if (hit.title && href && items.length < maxResults) {
        items.push({ rank: items.length + 1, title: hit.title, url: href, points: hit.points || 0, source: 'hn-algolia-live' });
      }
    }
  } catch { /* fallback below */ }
  // Fallback/supplement: Wikipedia OpenSearch JSON API (free, no key)
  if (items.length < 3) {
    try {
      const wkRes = await fetch(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=${maxResults}&format=json`, {
        headers: { 'User-Agent': 'Crawlix/2.0 (https://crawlix.dev)' },
        signal: AbortSignal.timeout(8000)
      });
      const wk = await wkRes.json();
      const titles = wk[1] || [];
      const urls = wk[3] || [];
      for (let i = 0; i < titles.length && items.length < maxResults; i++) {
        items.push({ rank: items.length + 1, title: titles[i], url: urls[i], source: 'wikipedia-live' });
      }
    } catch { /* ignore */ }
  }
  return items;
}

const db = cleanWorkspaceSeeds(loadDb());
if(ACCESS_MODE==='local' && db.access?.members?.some((member)=>member.role==='owner' && member.status==='active')) throw new Error('This team-protected database requires CRAWLIX_AUTH_MODE=team. Local mode cannot bypass team permissions.');
const teamAccess=createTeamAccess({db,persist:()=>saveDb(db),mode:ACCESS_MODE,setupPath:DB_PATH+'.setup-token'});
recoverLocalJobs(db);
for(const actor of db.customActors) if(actor.running){actor.running=false;actor.lastStatus='INTERRUPTED';actor.lastError='Server restarted during recipe execution.';}
db.tasks ||= []; db.alerts ||= []; db.comparisons ||= [];
for (const task of db.tasks) if (task.running) { task.running = false; task.lastStatus = 'INTERRUPTED'; task.lastError = 'Server restarted during this task.'; }
function alertTask(task, kind, message, extra = {}) {
  const existing = db.alerts.find((a) => a.taskId === task.id && a.kind === kind && a.message === message && !a.acknowledged && kind !== 'change');
  if (existing) { existing.occurrences++; existing.lastSeenAt = new Date().toISOString(); return; }
  db.alerts.unshift({ id: `alert_${crypto.randomBytes(6).toString('hex')}`, taskId: task.id, taskName: task.name, kind, message, acknowledged: false, occurrences: 1, createdAt: new Date().toISOString(), ...extra });
  db.alerts = db.alerts.slice(0, 500);
}
function monitorDataset(run, dataset, context) {
  const task = db.tasks.find((t) => t.id === context.taskId);
  if (!task) return;
  const rawCount = dataset.items.length;
  const unique = deduplicateRows(dataset.items, task.keyFields);
  if (task.deduplicate) dataset.items = unique.items;
  run.items = dataset.items.length;
  dataset.taskId = task.id; run.taskId = task.id;
  if (task.deduplicate && unique.duplicateCount) run.logs.push(`[INFO] Removed ${unique.duplicateCount} duplicate identities; saved ${run.items} records.`);
  dataset.deduplication = { rawCount, duplicateCount: unique.duplicateCount, removedCount: task.deduplicate ? unique.duplicateCount : 0, keyFields: task.keyFields, keep: 'first' };
  if (!task.monitoring) return;
  if (dataset.items.length < task.minimumItems) {
    dataset.monitoring = { state: 'below-minimum', minimumItems: task.minimumItems, baselinePreserved: true };
    alertTask(task, 'quality', `Only ${dataset.items.length} records; minimum is ${task.minimumItems}. Baseline preserved.`, { runId: run.id, datasetId: dataset.id });
    return;
  }
  const before = db.datasets[task.baselineDatasetId];
  const delta = before ? compareRows(before.items, dataset.items, task) : { addedCount: 0, updatedCount: 0, removedCount: 0, changed: false, added: [], updated: [], removed: [], detailLimit: 100 };
  const comparison = { id: `cmp_${crypto.randomBytes(6).toString('hex')}`, taskId: task.id, taskName: task.name, runId: run.id, beforeDatasetId: before?.id || null, afterDatasetId: dataset.id, state: before ? (delta.changed ? 'changed' : 'unchanged') : task.baselineDatasetId ? 'baseline-reset' : 'baseline', createdAt: new Date().toISOString(), ...delta };
  dataset.monitoring = { comparisonId: comparison.id, state: comparison.state, addedCount: delta.addedCount, updatedCount: delta.updatedCount, removedCount: delta.removedCount };
  db.comparisons.unshift(comparison); db.comparisons = db.comparisons.slice(0, 100);
  if (!before && task.baselineDatasetId) alertTask(task, 'quality', 'Previous baseline dataset unavailable; a new baseline was established without reporting changes.', { runId: run.id, datasetId: dataset.id });
  task.baselineDatasetId = dataset.id;
  if (delta.changed) alertTask(task, 'change', `${delta.addedCount} added, ${delta.updatedCount} updated, ${delta.removedCount} removed`, { runId: run.id, datasetId: dataset.id, comparisonId: comparison.id });
}
async function runSavedTask(task, context = {}) {
  if (task.running) throw providerError('This task is already running.', 409);
  task.running = true; task.lastStatus = 'RUNNING'; task.lastError = null; saveDb(db);
  try {
    const provider = integrationProviderForActor(task.actorId);
    const jobContext = { ...context, taskId: task.id, name: task.name };
    const result = provider ? await importPublicData(provider, structuredClone(task.input), jobContext)
      : await executeRun({ actorId: task.actorId, actorName: task.name, input: structuredClone(task.input), useLiveCrawl: true }, jobContext);
    task.lastStatus = 'SUCCEEDED'; task.lastRunId = result.run.id; task.lastDatasetId = result.dataset.id;
    return result;
  } catch (error) {
    task.lastStatus = 'FAILED'; task.lastError = error.message; task.lastRunId = error.run?.id || null; task.lastDatasetId = null;
    alertTask(task, 'failure', error.message, { runId: task.lastRunId }); throw error;
  } finally { task.running = false; task.lastRunAt = new Date().toISOString(); saveDb(db); }
}
const pendingSpend = new Map();
const freeIntegrations = createFreeIntegrations();
async function importPublicData(provider, input, context = {}) {
  const started = Date.now();
  const run = { id: `run_${crypto.randomBytes(4).toString('hex')}`, actorId: `integration-${provider}`, actorName: context.name || `${provider} public import`, actorSlug: `integrations/${provider}`, status: 'RUNNING', mode: 'live-public', trigger: context.scheduleId ? 'schedule' : context.taskId ? 'task' : 'integration', scheduleId: context.scheduleId || null, startedAt: new Date().toISOString(), createdAt: new Date().toISOString(), items: 0, cost: '$0.00', duration: '0s', logs: [`[INFO] Reading ${provider} public data`] };
  db.runs.unshift(run); db.runs = db.runs.slice(0, 50); saveDb(db);
  try {
    const result = await freeIntegrations.execute(provider, input);
    const dataset = { id: `ds_${crypto.randomBytes(4).toString('hex')}`, name: result.name, actorSlug: run.actorSlug, provider, updatedAt: new Date().toISOString(), items: result.items, provenance: result.provenance, ...(result.columns ? { columns: result.columns, truncated: result.truncated } : {}) };
    Object.assign(run, { status: 'SUCCEEDED', datasetId: dataset.id, provider: result.provenance.source, items: result.items.length, completedAt: dataset.updatedAt, duration: `${((Date.now() - started) / 1000).toFixed(2)}s` });
    run.logs.push(`[SUCCESS] Saved ${run.items} public records from ${result.provenance.sourceUrl}`);
    monitorDataset(run, dataset, context);
    db.datasets[dataset.id] = dataset; saveDb(db); await dispatchWebhooks(run, dataset.id);
    return { run, dataset };
  } catch (error) {
    Object.assign(run, { status: 'FAILED', completedAt: new Date().toISOString(), error: error.message, duration: `${((Date.now() - started) / 1000).toFixed(2)}s` });
    run.logs.push(`[ERROR] ${error.message}`); saveDb(db); error.run = run; throw error;
  }
}
const publicProviders = createPublicProviders({ crawlPage: extractLiveUrl, loadHtml: loadPublicHtml, allowedUrl: isAllowedPublicUrl, searchPlaces: searchPlacesLive, legacySearch: searchWebLive });

async function dispatchWebhooks(run, datasetId) {
  const hooks = (db.webhooks || []).filter((hook) => hook.enabled && hook.eventType === 'RUN_SUCCEEDED' && isAllowedPublicUrl(hook.targetUrl));
  await Promise.all(hooks.map(async (hook) => {
    try {
      const response = await fetch(hook.targetUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Crawlix-Webhook/3.0' }, body: JSON.stringify({ event: 'RUN_SUCCEEDED', run, datasetId, itemCount: run.items }), signal: AbortSignal.timeout(5000) });
      hook.lastStatus = response.status;
    } catch { hook.lastStatus = 0; }
    hook.lastDeliveredAt = new Date().toISOString();
  }));
  if (hooks.length) saveDb(db);
}

async function executeRun(body, context = {}) {
  if (typeof body.actorId === 'string' && body.actorId.startsWith('recipe:')) return runRecipe(body.actorId.slice(7), body.input, context);
  if (body.useLiveCrawl === false || body.fallbackOutput !== undefined) throw providerError('Sample execution is not supported. Use a live public source.', 400);
  const input = body.input ?? {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw providerError('Actor input must be a JSON object.', 400);
  const volume = Number(body.volume ?? 1);
  // Free public sources do not charge provider fees. Retain the local estimate
  // for compatibility with the existing budget simulator.
  const estCost = Number(body.estCost ?? 0);
  if (!Number.isFinite(estCost) || estCost < 0 || !Number.isFinite(volume) || volume <= 0) throw providerError('Volume must be positive and estimated cost must be non-negative.', 400);
  const usageDate = new Date().toISOString().slice(0, 10);
  const spent = db.usage?.date === usageDate ? Number(db.usage.estimatedUsd || 0) : 0;
  if (spent + (pendingSpend.get(usageDate) || 0) + estCost > db.settings.dailyCapUsd) throw providerError('Daily estimated run budget exceeded.', 429);
  const actorId = body.actorId || 'website-content-crawler';
  const definition = PUBLIC_PROVIDERS.find((row) => row.id === actorId);
  if (!definition) throw providerError('Unknown Actor.', 404);
  const started = Date.now();
  const run = { id: `run_${crypto.randomBytes(4).toString('hex')}`, actorId,
    actorName: body.actorName || actorId, actorSlug: body.actorSlug || `crawlix/${actorId}`,
    status: 'RUNNING', mode: 'live-public',
    trigger: context.scheduleId ? 'schedule' : context.taskId ? 'task' : 'manual', scheduleId: context.scheduleId || null,
    createdAt: new Date().toISOString(), startedAt: new Date().toISOString(), duration: '0s',
    items: 0, cost: `$${estCost.toFixed(2)}`, cu: 0.01, ram: 'Local', logs: [`[INFO] Starting ${actorId}`] };
  db.runs.unshift(run);
  db.runs = db.runs.slice(0, 50);
  pendingSpend.set(usageDate, (pendingSpend.get(usageDate) || 0) + estCost);
  saveDb(db);
  try {
    if(actorId==='browser-crawler' && context.scheduleId && hasSubmission(input) && input.allowScheduledSubmissions!==true)throw providerError('This submission flow needs explicit scheduled-submission permission.',400);
    const result = await (actorId === 'browser-crawler' ? runBrowser(input, (message) => run.logs.push(`[INFO] ${message}`),{onProgress:(event)=>{run.browserTrace=event.trace;run.browserSummary={submissionAttempts:event.submissionAttempts,submissions:event.submissions};const flow=db.browserJobs.find((flow)=>flow.id===context.browserJobId);if(flow){flow.runId=run.id;flow.lastTrace=event.trace;flow.lastSummary=run.browserSummary;}saveDb(db);}}) : publicProviders.execute(actorId, input, (message) => run.logs.push(`[INFO] ${message}`)));
    if(result.browserTrace){run.browserTrace=result.browserTrace;run.browserSummary=result.browserSummary;}
    const datasetId = `ds_${crypto.randomBytes(4).toString('hex')}`;
    const completedAt = new Date().toISOString();
    Object.assign(run, { status: 'SUCCEEDED', datasetId, provider: result.provider, mode: result.mode, items: result.items.length, completedAt, duration: `${((Date.now() - started) / 1000).toFixed(2)}s` });
    run.logs.push(...result.warnings.map((warning) => `[WARN] ${warning}`), `[SUCCESS] Saved ${result.items.length} real public-source records`);
    const dataset = { id: datasetId, name: `${run.actorName} (${run.id})`, actorSlug: run.actorSlug, provider: result.provider, updatedAt: completedAt, items: result.items };
    monitorDataset(run, dataset, context);
    db.datasets[datasetId] = dataset;
    db.usage = { date: usageDate, estimatedUsd: (db.usage?.date === usageDate ? Number(db.usage.estimatedUsd || 0) : 0) + estCost };
    saveDb(db);
    await dispatchWebhooks(run, datasetId);
    return { run, dataset };
  } catch (error) {
    Object.assign(run, { status: 'FAILED', completedAt: new Date().toISOString(), duration: `${((Date.now() - started) / 1000).toFixed(2)}s`, error: error.message });
    run.logs.push(`[ERROR] ${error.message}`);
    if(error.browserTrace){run.browserTrace=error.browserTrace;run.browserSummary=error.browserSummary;}
    saveDb(db);
    error.run = run;
    throw error;
  } finally { pendingSpend.set(usageDate, Math.max(0, (pendingSpend.get(usageDate) || 0) - estCost)); }
}

function browserInputForTarget(actorId,input,seen=new Set()) {
  if(seen.has(actorId))return null;seen.add(actorId);
  if(actorId==='browser-crawler')return input;
  if(actorId?.startsWith('task:')){const task=db.tasks.find((task)=>actorId===`task:${task.id}`);return task?browserInputForTarget(task.actorId,task.input,seen):null;}
  if(actorId?.startsWith('recipe:')){const recipe=db.customActors.find((recipe)=>actorId===`recipe:${recipe.id}`);return recipe?browserInputForTarget(recipe.actorId,input&&Object.keys(input).length?input:recipe.input,seen):null;}
  return null;
}
function validateSubmissionSchedule(schedule){const input=browserInputForTarget(schedule.actorId,schedule.input);if(schedule.enabled && hasSubmission(input) && input.allowScheduledSubmissions!==true)throw providerError('Enable scheduled-submission permission in the browser flow input before enabling this schedule.',400);}
// Legacy schedules had no saved input and never executed automatically. Pause
// those once so turning on the engine cannot launch unspecified old demo jobs.
for (const schedule of db.schedules) {
  if (!schedule.input) {
    Object.assign(schedule, { enabled: false, input: { url: 'https://example.com' }, timezone: 'UTC', nextRunAt: null, lastError: 'Legacy schedule paused: review and save its input before enabling.' });
  }
  if(schedule.enabled && hasSubmission(browserInputForTarget(schedule.actorId,schedule.input))){schedule.enabled=false;schedule.nextRunAt=null;schedule.lastError='Submission schedule paused after restart. Review the last outcome and explicitly re-enable it.';}
  if (schedule.running) { schedule.running = false; schedule.lastStatus = 'INTERRUPTED'; schedule.lastError = 'Server restarted during a run. Check the last run before retrying.'; }
}
for (const run of db.runs) if (run.status === 'RUNNING') { run.status = 'FAILED'; run.error = 'Server restarted before completion'; run.logs.push('[ERROR] Server restarted before completion'); }
saveDb(db);
const integrationProviderForActor = (actorId) => FREE_INTEGRATIONS.find((row) => `integration-${row.id}` === actorId)?.id;
const isScheduleTarget = (actorId) => db.customActors.some((actor) => actor.runtime === 'source-recipe' && actorId === `recipe:${actor.id}`) || PUBLIC_PROVIDERS.some((row) => row.id === actorId) || Boolean(integrationProviderForActor(actorId)) || db.tasks.some((task) => actorId === `task:${task.id}`);
const scheduler = createScheduler({ getSchedules: () => db.schedules,
  persist: () => saveDb(db),
  execute: (schedule) => {
    if (schedule.actorId.startsWith('task:')) {
      const task = db.tasks.find((t) => schedule.actorId === `task:${t.id}`);
      if (!task) throw providerError('Saved task not found.', 404);
      return runSavedTask(task, { scheduleId: schedule.id });
    }
    const provider = integrationProviderForActor(schedule.actorId);
    return provider ? importPublicData(provider, schedule.input, { scheduleId: schedule.id, name: schedule.name })
      : executeRun({ actorId: schedule.actorId, actorName: schedule.name, actorSlug: schedule.actor, input: schedule.input, useLiveCrawl: true, estCost: 0 }, { scheduleId: schedule.id });
  } });

async function runRecipe(id, override, context={}) {
  const actor=db.customActors.find((row)=>row.id===id && row.runtime==='source-recipe');
  if(!actor)throw providerError('Recipe not found.',404);
  if(actor.running)throw providerError('This recipe is already running.',409);
  const input=override && Object.keys(override).length ? structuredClone(override) : structuredClone(actor.input);
  actor.running=true;actor.lastDatasetId=null;actor.lastStatus='RUNNING';saveDb(db);
  try {const provider=integrationProviderForActor(actor.actorId);const result=provider ? await importPublicData(provider,input,{...context,name:actor.name}) : await executeRun({actorId:actor.actorId,actorName:actor.name,input,useLiveCrawl:true},context);actor.runsCount++;actor.lastDatasetId=result.dataset.id;actor.lastStatus='SUCCEEDED';actor.lastError=null;appendOpsLog(db,'info','recipe',`${actor.name}: ${result.dataset.items.length} real records saved.`);return result;}
  catch(error){actor.lastStatus='FAILED';actor.lastError=error.message;throw error;}
  finally{actor.running=false;saveDb(db);}
}
const executeBatchUrl=(url)=>executeRun({actorId:'website-content-crawler',input:{url,maxCrawlPages:1},useLiveCrawl:true});
let batchTimer;
function tickBatches(){for(const job of db.cloudJobs.filter((row)=>row.status==='queued').slice(0,2))void processCloudJob(db,job.id,executeBatchUrl,saveDb).catch((error)=>{if(error.status!==429&&error.status!==409){job.status='paused';job.error=error.message;saveDb(db);}});}

const server = http.createServer(async (req, res) => {
  const method = req.method || 'GET';
  const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = parsedUrl.pathname;

  if (method === 'OPTIONS') {
    if(teamAccess.enabled && !trustedOrigin(req))return sendJson(res,403,{error:'This browser origin is not allowed.'});
    res.writeHead(204, {
      ...corsHeaders(req),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  try {

    if (pathname === '/api/health' && method === 'GET' && teamAccess.enabled) return sendJson(res,200,{ok:true,mode:'team',setupRequired:teamAccess.setupRequired()});
    if(teamAccess.enabled && !trustedOrigin(req))throw providerError('This browser origin is not allowed.',403);
    if(await teamAccess.handle(req,res,pathname,method,readBody,sendJson))return;
    const principal=await teamAccess.authorize(req,pathname,method,readBody);

    if (pathname === '/api/health' && method === 'GET') {
      const capabilities = await getRunnerCapabilities();
      return sendJson(res, 200, { ok: true, mode: 'live-local', scheduler: scheduler.status(), uptimeSec: Math.round(process.uptime()), capabilities });
    }

    if (pathname === '/api/runner/status' && method === 'GET') {
      return sendJson(res, 200, {
        capabilities: await getRunnerCapabilities(),
        proxy: resolveProxyConfig()
      });
    }

    // Auth endpoints (salted scrypt passwords + persisted sessions)
    if (!Array.isArray(db.users)) db.users = [];
    if (!db.sessions || typeof db.sessions !== 'object') db.sessions = {};

    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const name = String(body.name || email.split('@')[0] || 'User').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 400, { error: 'Valid email is required' });
      if (password.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters' });
      if (db.users.some((u) => u.email === email)) return sendJson(res, 409, { error: 'Account already exists for this email' });

      const user = { id: `usr_${crypto.randomBytes(4).toString('hex')}`, name, email, passwordHash: hashPassword(password), plan: 'free-local', creditsUsd: 0 };
      db.users.push(user);
      const token = createSessionToken();
      db.sessions[token] = user.id;
      saveDb(db);
      return sendJson(res, 201, { token, user: { id: user.id, name: user.name, email: user.email, plan: user.plan, creditsUsd: user.creditsUsd } });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = db.users.find((u) => u.email === email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid email or password' });
      }
      const token = createSessionToken();
      db.sessions[token] = user.id;
      saveDb(db);
      return sendJson(res, 200, { token, user: { id: user.id, name: user.name, email: user.email, plan: user.plan, creditsUsd: user.creditsUsd } });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const auth = String(req.headers.authorization || '');
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      const uid = db.sessions[token];
      const user = db.users.find((u) => u.id === uid);
      if (!user) return sendJson(res, 401, { error: 'Not authenticated' });
      return sendJson(res, 200, { user: { id: user.id, name: user.name, email: user.email, plan: user.plan, creditsUsd: user.creditsUsd } });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const auth = String(req.headers.authorization || '');
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (token && db.sessions[token]) {
        delete db.sessions[token];
        saveDb(db);
      }
      return sendJson(res, 200, { ok: true });
    }

    // Keep the old route explicit instead of simulating a purchase or credit balance.
    if (pathname === '/api/billing/checkout' && method === 'POST') {
      const body = await readBody(req);
      if (!['free', 'starter', 'scale', 'business'].includes(String(body.planId || '').toLowerCase())) return sendJson(res, 400, { error: 'Unknown plan' });
      return sendJson(res, 501, { error: 'Paid plans and checkout are unavailable. Use the free local workspace; no credit or plan change was made.' });
    }

    if (pathname === '/api/billing/stripe-webhook' && method === 'POST') {
      return sendJson(res, 501, { error: 'Stripe event processing is not implemented. No payment or subscription state was changed.' });
    }

    if (pathname === '/api/bootstrap' && method === 'GET') {
      return sendJson(res, 200, {
        settings: db.settings,
        tokens: teamAccess.enabled ? [] : db.tokens,
        access: {mode:ACCESS_MODE,...(principal ? {user:teamAccess.describe(principal),permissions:principal.permissions} : {})},
        runs: db.runs,
        datasets: Object.values(db.datasets),
        kvStore: db.kvStore,
        schedules: db.schedules
      });
    }

    // Settings (x402 cap / user session)
    if (pathname === '/api/settings' && method === 'PATCH') {
      const body = await readBody(req);
      if (typeof body.dailyCapUsd === 'number') db.settings.dailyCapUsd = Math.max(1, Math.min(1000, body.dailyCapUsd));
      if (!teamAccess.enabled && body.user && typeof body.user === 'object') db.settings.user = { ...db.settings.user, ...body.user };
      saveDb(db);
      return sendJson(res, 200, db.settings);
    }

    // API keys are enforced and managed by team-access.mjs. Local mode has no key enforcement.
    if (pathname.startsWith('/api/tokens')) return sendJson(res,501,{error:'API keys require team mode. No unenforced placeholder token was created.'});

    // Runs: live providers only; sample execution is rejected.
    if (pathname === '/api/runs' && method === 'GET') return sendJson(res, 200, db.runs);
    if (pathname === '/api/runs' && method === 'POST') {
      return sendJson(res, 201, await executeRun(await readBody(req)));
    }
    if (pathname.startsWith('/api/runs/') && method === 'DELETE') {
      const id = pathname.split('/').pop();
      db.runs = db.runs.filter((r) => r.id !== id);
      saveDb(db);
      return sendJson(res, 200, { deleted: id });
    }

    // Datasets
    if (pathname === '/api/datasets' && method === 'GET') {
      return sendJson(res, 200, Object.values(db.datasets));
    }
    if (pathname.startsWith('/api/datasets/') && method === 'GET') {
      const id = pathname.split('/').pop();
      const ds = db.datasets[id];
      if (!ds) return sendJson(res, 404, { error: 'Dataset not found' });
      return sendJson(res, 200, ds);
    }
    if (pathname.startsWith('/api/datasets/') && method === 'DELETE') {
      const id = pathname.split('/').pop();
      delete db.datasets[id];
      saveDb(db);
      return sendJson(res, 200, { deleted: id });
    }

    // Key-Value Store
    if (pathname === '/api/kv-store' && method === 'GET') return sendJson(res, 200, db.kvStore);
    if (pathname === '/api/kv-store' && method === 'POST') {
      const body = await readBody(req);
      if (!String(body.key || '').trim()) return sendJson(res, 400, { error: 'key is required' });
      db.kvStore[String(body.key).trim()] = String(body.value ?? '');
      saveDb(db);
      return sendJson(res, 200, db.kvStore);
    }
    if (pathname.startsWith('/api/kv-store/') && method === 'DELETE') {
      const key = decodeURIComponent(pathname.slice('/api/kv-store/'.length));
      delete db.kvStore[key];
      saveDb(db);
      return sendJson(res, 200, db.kvStore);
    }

    // Request Queue (persistent URL queue)
    if (!Array.isArray(db.queue)) db.queue = [];
    if (pathname === '/api/queue' && method === 'GET') return sendJson(res, 200, db.queue);
    if (pathname === '/api/queue' && method === 'POST') {
      const body = await readBody(req);
      const rawUrl = normalizeWebsiteUrl(body.url);
      if (!isAllowedPublicUrl(rawUrl)) return sendJson(res, 400, { error: 'Enter a valid public website URL.' });
      const item = { id: `q_${crypto.randomBytes(3).toString('hex')}`, url: rawUrl, status: 'PENDING', depth: Number(body.depth || 0) };
      db.queue.unshift(item);
      saveDb(db);
      return sendJson(res, 201, db.queue);
    }
    if (pathname.startsWith('/api/queue/') && pathname.endsWith('/run') && method === 'POST') {
      const entry = db.queue.find((row) => row.id === pathname.split('/')[3]);
      if (!entry) throw providerError('Queue item not found', 404);
      if (entry.status === 'RUNNING') throw providerError('Queue item already running', 409);
      entry.status = 'RUNNING'; saveDb(db);
      try {
        const result = await executeRun({ actorId: 'website-content-crawler', actorName: 'Queued website crawl', input: { url: entry.url, maxCrawlPages: 1 }, useLiveCrawl: true });
        entry.status = 'HANDLED'; entry.lastError = null; entry.datasetId = result.dataset.id; saveDb(db);
        return sendJson(res, 200, { queue: db.queue, ...result });
      } catch (error) { entry.status = 'FAILED'; entry.lastError = error.message; saveDb(db); throw error; }
    }
    if (pathname.startsWith('/api/queue/') && method === 'DELETE') {
      const id = pathname.split('/').pop();
      db.queue = db.queue.filter((x) => x.id !== id);
      saveDb(db);
      return sendJson(res, 200, db.queue);
    }

    // Real Outbound Webhooks (fires JSON POST on run completion)
    if (!Array.isArray(db.webhooks)) db.webhooks = [];
    if (pathname === '/api/webhooks' && method === 'GET') return sendJson(res, 200, db.webhooks);
    if (pathname === '/api/webhooks' && method === 'POST') {
      const body = await readBody(req);
      const targetUrl = String(body.targetUrl || '').trim();
      if (!isAllowedPublicUrl(targetUrl)) return sendJson(res, 400, { error: 'Valid public https:// webhook URL required' });
      if (body.eventType && body.eventType !== 'RUN_SUCCEEDED') return sendJson(res, 400, { error: 'Only RUN_SUCCEEDED webhook events are supported.' });
      const hook = {
        id: `wh_${crypto.randomBytes(3).toString('hex')}`,
        eventType: body.eventType || 'RUN_SUCCEEDED',
        targetUrl,
        enabled: true,
        lastStatus: null
      };
      db.webhooks.unshift(hook);
      saveDb(db);
      return sendJson(res, 201, db.webhooks);
    }
    if (pathname.startsWith('/api/webhooks/') && method === 'DELETE') {
      const id = pathname.split('/').pop();
      db.webhooks = db.webhooks.filter((w) => w.id !== id);
      saveDb(db);
      return sendJson(res, 200, db.webhooks);
    }

    // Automatic local scheduling (server must remain running).
    if (pathname === '/api/tasks' && method === 'GET') return sendJson(res, 200, db.tasks);
    if (pathname === '/api/tasks' && method === 'POST') {
      const values = validateTask(await readBody(req));
      if (!isScheduleTarget(values.actorId) || values.actorId.startsWith('task:')) throw providerError('Choose a public Actor or integration.', 400);
      const task = { ...values, id: `task_${crypto.randomBytes(6).toString('hex')}`, createdAt: new Date().toISOString(), running: false, lastStatus: 'Not run yet' };
      db.tasks.unshift(task); saveDb(db); return sendJson(res, 201, task);
    }
    if (/^\/api\/tasks\/[^/]+\/baseline$/.test(pathname) && method === 'POST') {
      const task = db.tasks.find((t) => t.id === pathname.split('/')[3]);
      if (!task) throw providerError('Saved task not found.', 404);
      if (task.running) throw providerError('Wait for the task before changing its baseline.', 409);
      const body = await readBody(req); const dataset = db.datasets[body.datasetId];
      if (!dataset) throw providerError('Baseline dataset not found.', 404);
      if (dataset.items.length < task.minimumItems) throw providerError('Baseline does not meet the task minimum record count.', 400);
      deduplicateRows(dataset.items, task.keyFields);
      task.baselineDatasetId = dataset.id; saveDb(db); return sendJson(res, 200, task);
    }
    if (/^\/api\/tasks\/[^/]+\/run$/.test(pathname) && method === 'POST') {
      const task = db.tasks.find((t) => t.id === pathname.split('/')[3]);
      if (!task) throw providerError('Saved task not found.', 404);
      return sendJson(res, 200, await runSavedTask(task));
    }
    if (/^\/api\/tasks\/[^/]+$/.test(pathname) && method === 'PATCH') {
      const task = db.tasks.find((t) => t.id === pathname.split('/')[3]);
      if (!task) throw providerError('Saved task not found.', 404);
      if (task.running) throw providerError('Wait for this task to finish before editing.', 409);
      const body = await readBody(req);
      const values = validateTask({ ...task, ...body });
      if (!isScheduleTarget(values.actorId) || values.actorId.startsWith('task:')) throw providerError('Choose a public Actor or integration.', 400);
      const reset = ['actorId', 'input', 'keyFields', 'watchFields'].some((key) => JSON.stringify(task[key]) !== JSON.stringify(values[key]));
      Object.assign(task, values); if (reset) task.baselineDatasetId = null;
      saveDb(db); return sendJson(res, 200, task);
    }
    if (/^\/api\/tasks\/[^/]+$/.test(pathname) && method === 'DELETE') {
      const id = pathname.split('/')[3]; const task = db.tasks.find((t) => t.id === id);
      if (!task) throw providerError('Saved task not found.', 404);
      if (task.running || db.schedules.some((s) => s.actorId === `task:${id}`)) throw providerError('Remove linked schedules and wait for the task before deleting.', 409);
      db.tasks = db.tasks.filter((t) => t.id !== id); saveDb(db); return sendJson(res, 200, { deleted: id });
    }
    if (pathname === '/api/alerts' && method === 'GET') return sendJson(res, 200, db.alerts);
    if (/^\/api\/alerts\/[^/]+$/.test(pathname) && method === 'PATCH') {
      const alert = db.alerts.find((a) => a.id === pathname.split('/')[3]);
      if (!alert) throw providerError('Alert not found.', 404);
      const body = await readBody(req); if (typeof body.acknowledged !== 'boolean') throw providerError('acknowledged must be true or false.', 400);
      alert.acknowledged = body.acknowledged; saveDb(db); return sendJson(res, 200, alert);
    }
    if (pathname === '/api/comparisons' && method === 'GET') return sendJson(res, 200, db.comparisons);
    if (/^\/api\/datasets\/[^/]+\/deduplicate$/.test(pathname) && method === 'POST') {
      const source = db.datasets[pathname.split('/')[3]]; if (!source) throw providerError('Dataset not found.', 404);
      const body = await readBody(req); const keyFields = body.keyFields || [];
      if (!Array.isArray(keyFields) || keyFields.some((key) => typeof key !== 'string' || !key)) throw providerError('keyFields must contain field names.', 400);
      const result = deduplicateRows(source.items, keyFields);
      const dataset = { ...structuredClone(source), id: `ds_${crypto.randomBytes(6).toString('hex')}`, name: `${source.name} (deduplicated)`, items: result.items, updatedAt: new Date().toISOString(), derivedFrom: source.id, deduplication: { removedCount: result.duplicateCount, keyFields } };
      delete dataset.monitoring; db.datasets[dataset.id] = dataset; saveDb(db);
      return sendJson(res, 201, { dataset, removedCount: result.duplicateCount });
    }

    if (pathname === '/api/integrations' && method === 'GET') return sendJson(res, 200, { integrations: FREE_INTEGRATIONS });
    if (pathname === '/api/integrations/import' && method === 'POST') { const body = await readBody(req); return sendJson(res, 201, await importPublicData(body.provider, body.input)); }

    if (pathname === '/api/providers' && method === 'GET') return sendJson(res, 200, { mode: 'free-public-sources', providers: PUBLIC_PROVIDERS });
    if (pathname === '/api/scheduler/status' && method === 'GET') return sendJson(res, 200, scheduler.status());
    if (pathname === '/api/schedules' && method === 'GET') return sendJson(res, 200, db.schedules);
    if (pathname === '/api/schedules' && method === 'POST') {
      const body = await readBody(req);
      const schedule = validateSchedule({ id: `sch_${crypto.randomBytes(4).toString('hex')}`, name: String(body.name || 'Website monitor').slice(0, 120),
        cron: body.cron || '0 9 * * *', timezone: body.timezone || 'UTC', actorId: body.actorId || 'website-content-crawler',
        actor: body.actor || 'crawlix/website-content-crawler', input: body.input ?? { url: 'https://example.com' }, enabled: body.enabled === true, lastRun: null, running: false });
      if (!isScheduleTarget(schedule.actorId)) throw providerError('Unknown schedule Actor or import.', 400);
      validateSubmissionSchedule(schedule);
      db.schedules.unshift(schedule); saveDb(db);
      return sendJson(res, 201, schedule);
    }
    if (/^\/api\/schedules\/[^/]+\/run$/.test(pathname) && method === 'POST') {
      const schedule = db.schedules.find((row) => row.id === pathname.split('/')[3]);
      if (!schedule) throw providerError('Schedule not found', 404);
      return sendJson(res, 200, await scheduler.run(schedule));
    }
    if (pathname.startsWith('/api/schedules/') && method === 'PATCH') {
      const schedule = db.schedules.find((row) => row.id === pathname.split('/').pop());
      if (!schedule) throw providerError('Schedule not found', 404);
      const body = await readBody(req);
      if (schedule.running && Object.keys(body).some((key) => key !== 'enabled')) throw providerError('Pause and wait for this run to finish before editing.', 409);
      const fields = Object.fromEntries(['name', 'cron', 'timezone', 'actorId', 'actor', 'input', 'enabled'].filter((key) => Object.hasOwn(body, key)).map((key) => [key, body[key]]));
      if (fields.enabled !== undefined && typeof fields.enabled !== 'boolean') throw providerError('enabled must be true or false', 400);
      const next = validateSchedule({ ...schedule, ...fields });
      if (!isScheduleTarget(next.actorId)) throw providerError('Unknown schedule Actor or import.', 400);
      if (!schedule.running) next.lastError = null;
      validateSubmissionSchedule(next);
      Object.assign(schedule, next); saveDb(db);
      return sendJson(res, 200, schedule);
    }
    if (pathname.startsWith('/api/schedules/') && method === 'DELETE') {
      const schedule = db.schedules.find((row) => row.id === pathname.split('/').pop());
      if (schedule?.running) throw providerError('Pause and wait for the active run before deleting.', 409);
      db.schedules = db.schedules.filter((row) => row.id !== pathname.split('/').pop()); saveDb(db);
      return sendJson(res, 200, { deleted: pathname.split('/').pop() });
    }

    if (pathname === '/api/mcp' && ['GET', 'DELETE'].includes(method)) { res.writeHead(405, { Allow: 'POST, OPTIONS' }); return res.end(); }
    // Real MCP JSON-RPC 2.0 endpoint
    if (pathname === '/api/mcp' && method === 'POST') {
      const body = await readBody(req);
      if (body.jsonrpc !== '2.0' || typeof body.method !== 'string') return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? null, error: { code: -32600, message: 'Invalid Request' } });
      if (body.method === 'initialize') return sendJson(res, 200, {
        jsonrpc: '2.0', id: body.id ?? null,
        result: { protocolVersion: '2025-03-26', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'crawlix-local', version: '2.1.0' } }
      });
      if (body.id === undefined && body.method.startsWith('notifications/')) { res.writeHead(202); return res.end(); }
      if (body.method === 'ping') return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? null, result: {} });
      if (body.method === 'tools/list') {
        return sendJson(res, 200, {
          jsonrpc: '2.0',
          id: body.id ?? 1,
          result: {
            tools: [
              {
                name: 'website-content-crawler',
                description: 'Fetch a live URL and return clean Markdown, title, word count, and links.',
                inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] }
              },
              {
                name: 'run-public-actor',
                description: 'Run an Actor against free public sources and persist real records. No sample fallback.',
                inputSchema: { type: 'object', properties: { actorId: { type: 'string' }, input: { type: 'object' } }, required: ['actorId', 'input'] }
              },
              {
                name: 'list-public-providers',
                description: 'List free live sources and the actual capability of each Actor.',
                inputSchema: { type: 'object', properties: {} }
              },
              { name: 'import-public-data', description: 'Import real public GitHub repository data or an already-public Google Sheet into a saved dataset.', inputSchema: { type: 'object', properties: { provider: { type: 'string', enum: ['github', 'google-sheets'] }, input: { type: 'object' } }, required: ['provider', 'input'] } },
              {
                name: 'list-datasets',
                description: 'List all saved Datasets in Crawlix local storage.',
                inputSchema: { type: 'object', properties: {} }
              }
            ]
          }
        });
      }
      if (body.method === 'tools/call') {
        const toolName = body.params?.name;
        if (toolName === 'import-public-data') {
          try { const args = body.params?.arguments || {}; const result = await importPublicData(args.provider, args.input); return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? null, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } }); }
          catch (error) { return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? null, result: { isError: true, content: [{ type: 'text', text: error.message }] } }); }
        }
        if (toolName === 'list-public-providers') return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? null, result: { content: [{ type: 'text', text: JSON.stringify(PUBLIC_PROVIDERS) }] } });
        if (toolName === 'run-public-actor') {
          try {
            const args = body.params?.arguments || {};
            const result = await executeRun({ actorId: args.actorId, input: args.input, useLiveCrawl: true });
            return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? null, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } });
          } catch (error) { return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? null, result: { isError: true, content: [{ type: 'text', text: error.message }] } }); }
        }
        if (toolName === 'website-content-crawler') {
          const target = normalizeWebsiteUrl(body.params?.arguments?.url);
          if (!target || !isAllowedPublicUrl(target)) {
            return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? 1, error: { code: -32602, message: 'Provide a valid public http/https URL' } });
          }
          let result;
          try { result = await extractLiveUrl(target); } catch (err) { return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? null, result: { isError: true, content: [{ type: 'text', text: err.message }] } }); }
          return sendJson(res, 200, {
            jsonrpc: '2.0',
            id: body.id ?? 1,
            result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] }
          });
        }
        if (toolName === 'list-datasets') {
          return sendJson(res, 200, {
            jsonrpc: '2.0',
            id: body.id ?? 1,
            result: { content: [{ type: 'text', text: JSON.stringify(Object.values(db.datasets).map((d) => ({ id: d.id, name: d.name, items: d.items.length })), null, 2) }] }
          });
        }
      }
      return sendJson(res, 200, { jsonrpc: '2.0', id: body.id ?? 1, error: { code: -32601, message: 'Method not found' } });
    }

    // Free local execution, recipes and operations; no cloud/account simulation.
    if (pathname.startsWith('/api/enterprise/')) {
      ensureEnterpriseState(db);
      const id = pathname.split('/')[4];
      if (pathname === '/api/enterprise/overview' && method === 'GET') return sendJson(res, 200, { cloudJobs: db.cloudJobs, browserJobs: db.browserJobs, customActors: db.customActors.filter((actor) => actor.runtime === 'source-recipe'), ops: getCloudOpsSnapshot(db), browser: browserCapabilities(), capabilities: { cloudHosting: false, proxyRouting: false, arbitraryCodeExecution: false, teamPermissions: teamAccess.enabled, localRecipeLibrary: true } });
      if (pathname === '/api/enterprise/jobs' && method === 'POST') { const body = await readBody(req); if(!Array.isArray(body?.urls)) throw providerError('Supply an array of public website URLs.',400); for (const url of body.urls) if (!isAllowedPublicUrl(url)) throw providerError('Use public website URLs.',400); const job = createCloudJob(db, body); saveDb(db); if (body.runNow) await processCloudJob(db,job.id,executeBatchUrl,saveDb); return sendJson(res,201,job); }
      if (/^\/api\/enterprise\/jobs\/[^/]+\/run$/.test(pathname) && method === 'POST') return sendJson(res,200,await processCloudJob(db,id,executeBatchUrl,saveDb));
      if (/^\/api\/enterprise\/jobs\/[^/]+$/.test(pathname) && method === 'PATCH') { const job = db.cloudJobs.find((row)=>row.id===id); if(!job) throw providerError('Batch not found.',404); const body=await readBody(req); if(body.action==='pause') { if(job.status==='running') job.pauseRequested=true; else if(job.status==='queued') job.status='paused'; } else if(body.action==='resume') {if(job.status==='running') throw providerError('Wait for the batch to pause.',409); if(!['paused','failed','partial'].includes(job.status)) throw providerError('This batch cannot be resumed.',409); for(const entry of job.entries) if(entry.status==='failed') {entry.status='pending';entry.attempts=0;} job.status='queued'; job.pauseRequested=false;} else throw providerError('Use pause or resume.',400); saveDb(db); return sendJson(res,200,job); }
      if (/^\/api\/enterprise\/jobs\/[^/]+$/.test(pathname) && method === 'DELETE') { const job=db.cloudJobs.find((row)=>row.id===id); if(!job) throw providerError('Batch not found.',404); if(job.status==='running') throw providerError('Pause the batch before deleting.',409); db.cloudJobs=db.cloudJobs.filter((row)=>row.id!==id); saveDb(db); return sendJson(res,200,{deleted:id}); }
      if(pathname==='/api/enterprise/browser-jobs' && method==='POST') {const body=await readBody(req); if(!isAllowedPublicUrl(body.url)) throw providerError('Use a public website URL.',400); const job=createBrowserJob(db,body); saveDb(db); return sendJson(res,201,job);}
      if(/^\/api\/enterprise\/browser-jobs\/[^/]+$/.test(pathname) && method==='PATCH'){const job=updateBrowserJob(db,id,await readBody(req));saveDb(db);return sendJson(res,200,job);}
      if(/^\/api\/enterprise\/browser-jobs\/[^/]+\/duplicate$/.test(pathname) && method==='POST'){const source=db.browserJobs.find((row)=>row.id===id);if(!source)throw providerError('Browser flow not found.',404);const job=createBrowserJob(db,{...source,name:source.name+' copy'});saveDb(db);return sendJson(res,201,job);}
      if(/^\/api\/enterprise\/browser-jobs\/[^/]+\/run$/.test(pathname) && method==='POST') {const job=db.browserJobs.find((row)=>row.id===id); if(!job) throw providerError('Browser flow not found.',404); if(job.status==='running') throw providerError('This flow is already running.',409); job.status='running';job.datasetId=null;job.error=null;job.lastTrace=[];job.lastSummary=null;saveDb(db);try {const result=await executeRun({actorId:'browser-crawler',actorName:job.name,input:job,useLiveCrawl:true},{browserJobId:job.id});job.lastTrace=result.run.browserTrace||[];job.lastSummary=result.run.browserSummary||null;job.status='completed';job.datasetId=result.dataset.id;job.runId=result.run.id;job.lastRunAt=new Date().toISOString();appendOpsLog(db,'info','browser',`${job.name}: ${result.dataset.items.length} real records saved.`);saveDb(db);return sendJson(res,200,{job,...result});}catch(error){job.status='failed';job.error=error.message;job.lastTrace=error.browserTrace||error.run?.browserTrace||job.lastTrace;job.lastSummary=error.browserSummary||error.run?.browserSummary||job.lastSummary;saveDb(db);throw error;}}
      if(/^\/api\/enterprise\/browser-jobs\/[^/]+$/.test(pathname) && method==='DELETE') {const job=db.browserJobs.find((row)=>row.id===id);if(!job) throw providerError('Browser flow not found.',404);if(job.status==='running') throw providerError('Wait for the flow to finish.',409);db.browserJobs=db.browserJobs.filter((row)=>row.id!==id);saveDb(db);return sendJson(res,200,{deleted:id});}
      if(pathname==='/api/enterprise/custom-actors' && method==='POST') {const body=await readBody(req);if(!PUBLIC_PROVIDERS.some((row)=>row.id===body.actorId) && !integrationProviderForActor(body.actorId)) throw providerError('Choose a supported public source.',400);const actor=createCustomActor(db,body);saveDb(db);return sendJson(res,201,actor);}
      if(/^\/api\/enterprise\/custom-actors\/[^/]+\/run$/.test(pathname) && method==='POST') return sendJson(res,200,await runRecipe(id));
      if(/^\/api\/enterprise\/custom-actors\/[^/]+$/.test(pathname) && method==='PATCH') {const actor=db.customActors.find((row)=>row.id===id && row.runtime==='source-recipe');if(!actor) throw providerError('Recipe not found.',404);const body=await readBody(req);if(typeof body.published!=='boolean') throw providerError('Choose whether to list this recipe.',400);actor.published=body.published;saveDb(db);return sendJson(res,200,actor);}
      if(/^\/api\/enterprise\/custom-actors\/[^/]+$/.test(pathname) && method==='DELETE') {if(db.schedules.some((row)=>row.actorId===`recipe:${id}`)||db.tasks.some((row)=>row.actorId===`recipe:${id}`))throw providerError('Remove linked schedules/tasks before deleting this recipe.',409);const actor=db.customActors.find((row)=>row.id===id);if(!actor)throw providerError('Recipe not found.',404);if(actor.running)throw providerError('Wait for the recipe to finish.',409);db.customActors=db.customActors.filter((row)=>row.id!==id);saveDb(db);return sendJson(res,200,{deleted:id});}
      if(pathname==='/api/enterprise/backup' && method==='GET') return sendJson(res,200,workspaceExport(db));
      if(pathname.startsWith('/api/enterprise/proxies')) throw providerError('Proxy routing needs a supplied proxy network. Free direct collection works without proxies.',501);
      if(pathname.startsWith('/api/enterprise/team')) throw providerError('Team invitations and enforced roles are not implemented. This is a shared local workspace.',501);
    }

    // Serve built frontend static files (dist/) for single-server production deploy
    if (!pathname.startsWith('/api/') && method === 'GET' && fs.existsSync(DIST_DIR)) {
      const safeRel = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(DIST_DIR, safeRel === '/' ? 'index.html' : safeRel);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        if (path.extname(pathname)) return sendJson(res, 404, { error: 'Asset not found' });
        filePath = path.join(DIST_DIR, 'index.html');
      }
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        return fs.createReadStream(filePath).pipe(res);
      }
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    if (err.retryAfterSeconds) res.setHeader('Retry-After', String(err.retryAfterSeconds));
    return sendJson(res, err.status || (/Invalid JSON|Body too large/.test(err?.message) ? 400 : 500), { error: err?.message || 'Server error', ...(err.run ? { run: err.run } : {}), ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds, resetAt: err.resetAt } : {}) });
  }
});

server.listen(PORT, HOST, () => {
  if (process.env.SCHEDULER_ENABLED !== '0') scheduler.start();
  if(process.env.BATCH_WORKER_ENABLED !== '0'){tickBatches();batchTimer=setInterval(tickBatches,1000);batchTimer.unref();}
  console.log(`[Crawlix API] Listening on http://${HOST}:${PORT}`);
});

for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { scheduler.stop(); clearInterval(batchTimer); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
