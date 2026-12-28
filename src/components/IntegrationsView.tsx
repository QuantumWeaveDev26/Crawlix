import { useAccess } from '../access';
import { apiFetch as fetch } from '../api';
import { useState } from 'react';
import type { ConsoleRun } from '../data/catalog';
import type { DatasetRecord } from './ActorDrawer';

export function IntegrationsView({ onRunLogged, onOpenDataset }: {
  onRunLogged?: (run: ConsoleRun, dataset?: DatasetRecord) => void;
  onOpenDataset: (id: string) => void;
}) {
  const [provider, setProvider] = useState('github');
  const access=useAccess();
  const [repository, setRepository] = useState('QuantumWeaveDev26/Crawlix');
  const [resource, setResource] = useState('commits');
  const [sheetUrl, setSheetUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ dataset: DatasetRecord & { provenance: { source: string; sourceUrl: string; fetchedAt: string }; truncated?: boolean } } | null>(null);
  return <section>
    <h1 style={{ fontSize: 24 }}>Free public integrations</h1>
    <p style={{ margin: '10px 0 20px', color: 'var(--text-secondary)' }}>Read public GitHub data or an already-public Google Sheet into Storage. No credentials, paid API, publishing or account changes.</p>
    <form className="card" style={{ padding: 20, display: 'grid', gap: 14 }} onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setError(''); setResult(null);
      try {
        const response = await fetch('/api/integrations/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider, input: provider === 'github' ? { repository, resource, maxItems: 20 } : { url: sheetUrl, maxRows: 1000 } }) });
        const data = await response.json();
        if (!response.ok) { if (data.run) onRunLogged?.(data.run); throw new Error(data.error || 'Import failed'); }
        onRunLogged?.(data.run, data.dataset); setResult(data);
      } catch (err) { setError(err instanceof Error ? err.message : 'Import failed'); }
      finally { setBusy(false); }
    }}>
      <label>Integration<select className="input" style={{ width: '100%', marginTop: 6 }} disabled={busy || !access.permissions.includes('execute')} value={provider} onChange={(e) => { setProvider(e.target.value); setResult(null); setError(''); }}><option value="github">GitHub public repositories</option><option value="google-sheets">Google Sheets public CSV</option></select></label>
      {provider === 'github' ? <>
        <label>Repository<input className="input" style={{ width: '100%', marginTop: 6 }} value={repository} onChange={(e) => setRepository(e.target.value)} required disabled={busy || !access.permissions.includes('execute')} placeholder="owner/repository" /></label>
        <label>Resource<select className="input" style={{ width: '100%', marginTop: 6 }} value={resource} onChange={(e) => setResource(e.target.value)} disabled={busy || !access.permissions.includes('execute')}>{['repository', 'commits', 'issues', 'releases'].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Reads the first API page, up to 20 records. Issues exclude pull requests. Empty repositories or releases stay empty; GitHub public rate limits apply.</p>
      </> : <>
        <label>Public Google Sheets URL<input className="input" style={{ width: '100%', marginTop: 6 }} value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)} required disabled={busy || !access.permissions.includes('execute')} placeholder="https://docs.google.com/spreadsheets/d/.../edit#gid=0" /></label>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Use an existing public or published sheet; no sharing settings are changed. The first row supplies unique column names. Imports preserve cell text, up to 1,000 rows and 2 MB. Private sheets are unavailable without account setup.</p>
      </>}
      <button className="btn btn-white" disabled={busy || !access.permissions.includes('execute')} type="submit">{busy ? 'Importing real data…' : 'Import public data'}</button>
      {error && <p role="alert" style={{ color: '#f87171', overflowWrap: 'anywhere' }}>{error}</p>}
    </form>
    {result && <div className="card" role="status" style={{ padding: 20, marginTop: 18 }}>
      <h2 style={{ fontSize: 18 }}>Saved {result.dataset.items.length} real records</h2>
      <p className="mono" style={{ fontSize: 12, margin: '10px 0', overflowWrap: 'anywhere' }}>{result.dataset.id}<br />{result.dataset.provenance.source}<br />{result.dataset.provenance.sourceUrl}<br />{result.dataset.provenance.fetchedAt}</p>
      {result.dataset.truncated && <p>Import limited to the first 1,000 rows.</p>}
      <button className="btn btn-outline" onClick={() => onOpenDataset(result.dataset.id)}>Open in Storage</button>
      <p style={{ marginTop: 10, fontSize: 13 }}>CSV and JSON downloads are available in Storage.</p>
    </div>}
    <p style={{ marginTop: 20, color: 'var(--text-secondary)', fontSize: 13 }}>Local MCP clients can also call import-public-data. Account-based Slack, Zapier, n8n and private Google integrations need a destination or credentials and are not connected by this screen.</p>
  </section>;
}
