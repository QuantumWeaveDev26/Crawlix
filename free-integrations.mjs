import { parse } from 'csv-parse/sync';

const fail = (message, status = 422) => Object.assign(new Error(message), { status });
export const FREE_INTEGRATIONS = [
  { id: 'github', name: 'GitHub public repositories', scope: 'Read public repository metadata, commits, issues or releases. No token, writes or private repository access.' },
  { id: 'google-sheets', name: 'Google Sheets public CSV', scope: 'Import an already-public or published sheet into a saved dataset. Does not publish, change sharing or write to Google.' }
];
const maxItems = (n) => Math.min(100, Math.max(1, Number.isFinite(Number(n)) ? Math.floor(Number(n)) : 20));

export function sheetCsvUrl(raw) {
  let url; try { url = new URL(raw); } catch { throw fail('Enter a public Google Sheets URL.'); }
  if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com' || url.username || url.password) throw fail('Use an https://docs.google.com/spreadsheets/ URL.');
  const published = url.pathname.match(/^\/spreadsheets\/d\/e\/([\w-]+)\/pub(?:html)?\/?$/);
  const regular = url.pathname.match(/^\/spreadsheets\/d\/([\w-]+)(?:\/.*)?$/);
  if (!published && !regular) throw fail('Use a public spreadsheet link or a published CSV link.');
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const gid = url.searchParams.get('gid') || hash.get('gid') || '0';
  if (!/^\d+$/.test(gid)) throw fail('Sheet gid must be numeric.');
  return published
    ? `https://docs.google.com/spreadsheets/d/e/${published[1]}/pub?output=csv&gid=${gid}`
    : `https://docs.google.com/spreadsheets/d/${regular[1]}/export?format=csv&gid=${gid}`;
}

export function sheetRows(text, maxRows = 1000) {
  if (/^\s*(?:<!doctype html|<html)/i.test(text)) throw fail('Google returned an HTML/login page. The sheet must already be publicly readable.');
  let rows; try { rows = parse(text, { bom: true, skip_empty_lines: true, max_record_size: 200000 }); }
  catch { throw fail('The source is not a valid rectangular CSV sheet.'); }
  if (!rows.length) return { items: [], columns: [], truncated: false };
  const columns = rows.shift().map((value, i) => value.trim() || `Column ${i + 1}`);
  if (columns.length > 200 || new Set(columns).size !== columns.length) throw fail('Use at most 200 uniquely named sheet columns.');
  return { columns, items: rows.slice(0, maxRows).map((row) => Object.fromEntries(columns.map((name, i) => [name, row[i]]))), truncated: rows.length > maxRows };
}

async function readBounded(response) {
  let size = 0; const chunks = [];
  if (Number(response.headers.get('content-length')) > 2000000) { await response.body?.cancel(); throw fail('Source exceeds the 2 MB import limit.'); }
  for await (const chunk of response.body || []) { size += chunk.length; if (size > 2000000) throw fail('Source exceeds the 2 MB import limit.'); chunks.push(chunk); }
  return Buffer.concat(chunks).toString('utf8');
}

export function createFreeIntegrations({ fetchImpl = fetch, githubToken = process.env.CRAWLIX_GITHUB_TOKEN || '' } = {}) {
  async function request(url, provider) {
    for (let hop = 0; hop < 6; hop++) {
      const host = new URL(url).hostname;
      if (provider === 'github' ? host !== 'api.github.com' : !(host === 'docs.google.com' || host.endsWith('.googleusercontent.com'))) throw fail('The source redirected outside its public data service.');
      let response;
      try { response = await fetchImpl(url, { headers: { Accept: provider === 'github' ? 'application/vnd.github+json' : 'text/csv', 'User-Agent': 'Crawlix-FreeIntegrations/1.0', ...(provider === 'github' && githubToken ? { Authorization: `Bearer ${githubToken}` } : {}) }, redirect: 'manual', signal: AbortSignal.timeout(20000) }); }
      catch { throw fail('Public source connection failed. Try again later.', 502); }
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location'); await response.body?.cancel();
        if (!location) throw fail('Public source returned an invalid redirect.', 502);
        const next = new URL(location, url);
        if (next.protocol !== 'https:' || next.username || next.password) throw fail('Public source returned an unsupported redirect.');
        url = next.href; continue;
      }
      if (!response.ok) {
        const reset = Number(response.headers.get('x-ratelimit-reset'));
        const retryHeader = Number(response.headers.get('retry-after'));
        const limited = response.status === 429 || (provider === 'github' && response.status === 403 && (response.headers.get('x-ratelimit-remaining') === '0' || retryHeader > 0));
        await response.body?.cancel();
        if (limited) {
          const retryAfterSeconds = Math.max(1, Number.isFinite(reset) && reset > 0 ? Math.ceil(reset - Date.now() / 1000) : retryHeader || 60);
          const resetAt = new Date(Date.now() + retryAfterSeconds * 1000).toISOString();
          throw Object.assign(fail(`${provider === 'github' ? 'GitHub public API' : 'Public source'} rate limit reached. Retry after ${resetAt}. No sample results were returned.`, 429), { retryAfterSeconds, resetAt });
        }
        throw fail(`Public source returned HTTP ${response.status}. It may be private or missing.`, 502);
      }
      return { text: await readBounded(response), retrievalUrl: url };
    }
    throw fail('Public source redirected too many times.', 502);
  }
  return {
    async execute(provider, input = {}) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail('Integration input must be a JSON object.', 400);
      const fetchedAt = new Date().toISOString();
      if (provider === 'github') {
        const repository = String(input.repository || '').replace(/^https:\/\/github.com\//, '').replace(/\.git\/?$/, '').replace(/\/$/, '');
        if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) throw fail('Use owner/repository or its GitHub URL.');
        const resource = input.resource || 'repository';
        if (!['repository', 'commits', 'issues', 'releases'].includes(resource)) throw fail('Choose repository, commits, issues or releases.');
        const base = `https://api.github.com/repos/${repository}`;
        const metaResponse = await request(base, provider);
        let meta; try { meta = JSON.parse(metaResponse.text); } catch { throw fail('GitHub returned invalid JSON.', 502); }
        if (meta.private !== false || meta.full_name?.toLowerCase() !== repository.toLowerCase()) throw fail('GitHub did not return the requested public repository.');
        const sourceUrl = resource === 'repository' ? base : `${base}/${resource}?per_page=${maxItems(input.maxItems)}`;
        let data = meta; let retrievalUrl = metaResponse.retrievalUrl;
        if (resource !== 'repository') { const result = await request(sourceUrl, provider); retrievalUrl = result.retrievalUrl; try { data = JSON.parse(result.text); } catch { throw fail('GitHub returned invalid JSON.', 502); } if (!Array.isArray(data)) throw fail('GitHub did not return a resource list.', 502); }
        let items;
        if (resource === 'repository') items = [{ repository: meta.full_name, url: meta.html_url, description: meta.description, stars: meta.stargazers_count, forks: meta.forks_count, openIssues: meta.open_issues_count, defaultBranch: meta.default_branch, updatedAt: meta.updated_at }];
        if (resource === 'commits') items = data.slice(0, maxItems(input.maxItems)).map((r) => ({ sha: r.sha, url: r.html_url, message: r.commit?.message, author: r.author?.login || r.commit?.author?.name, committedAt: r.commit?.committer?.date }));
        if (resource === 'issues') items = data.filter((r) => !r.pull_request).slice(0, maxItems(input.maxItems)).map((r) => ({ number: r.number, title: r.title, state: r.state, url: r.html_url, author: r.user?.login, createdAt: r.created_at, labels: r.labels?.map((l) => l.name) }));
        if (resource === 'releases') items = data.slice(0, maxItems(input.maxItems)).map((r) => ({ tag: r.tag_name, name: r.name, url: r.html_url, publishedAt: r.published_at, prerelease: r.prerelease }));
        return { name: `GitHub ${repository} ${resource}`, items, provenance: { source: 'github-public-api', sourceUrl, retrievalUrl, fetchedAt, scope: 'public-read-only', firstPageOnly: resource !== 'repository' } };
      }
      if (provider === 'google-sheets') {
        const sourceUrl = sheetCsvUrl(input.url);
        const { text, retrievalUrl } = await request(sourceUrl, provider);
        const maxRows = Math.min(1000, Math.max(1, Number(input.maxRows) || 1000));
        return { name: 'Google Sheets public import', ...sheetRows(text, maxRows), provenance: { source: 'google-sheets-public-csv', sourceUrl, retrievalUrl, fetchedAt, scope: 'public-read-only' } };
      }
      throw fail('Unknown free integration.', 404);
    }
  };
}
