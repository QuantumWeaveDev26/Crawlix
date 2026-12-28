import { useAccess } from '../access';
import { apiFetch as fetch } from '../api';
import { SourceFields, readableValue } from './SourceFields';
import { useEffect, useState } from 'react';
import { ACTORS } from '../data/catalog';
import type { ConsoleRun } from '../data/catalog';
import type { DatasetRecord } from './ActorDrawer';

const TARGETS = [...ACTORS,
  { id: 'integration-github', name: 'GitHub public import', defaultInput: { repository: 'QuantumWeaveDev26/Crawlix', resource: 'commits', maxItems: 20 } },
  { id: 'integration-google-sheets', name: 'Google Sheets public import', defaultInput: { url: 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0', maxRows: 1000 } }
];
type Task = { id: string; name: string; actorId: string; input: Record<string, unknown>; keyFields: string[]; watchFields: string[]; monitoring: boolean; deduplicate: boolean; minimumItems: number; running: boolean; lastStatus: string; lastError?: string; lastDatasetId?: string; baselineDatasetId?: string };
type Alert = { id: string; taskName: string; kind: string; message: string; acknowledged: boolean; occurrences: number; createdAt: string; datasetId?: string };
type Comparison = { id: string; taskId: string; taskName: string; state: string; createdAt: string; addedCount: number; updatedCount: number; removedCount: number; beforeDatasetId?: string; afterDatasetId: string; added: unknown[]; updated: unknown[]; removed: unknown[] };
const fields = (value: string) => value.split(',').map((s) => s.trim()).filter(Boolean);

export function MonitoringView({ onRunLogged, onOpenDataset, onSchedules, datasets }: {
  datasets: DatasetRecord[];
  onRunLogged?: (run: ConsoleRun, dataset?: DatasetRecord) => void;
  onOpenDataset: (id: string) => void;
  onSchedules: () => void;
}) {
  const access=useAccess();const readOnly=!access.permissions.includes('edit');
  const [recipes,setRecipes]=useState<{id:string;name:string;input:Record<string,unknown>}[]>([]);
  useEffect(()=>{let active=true;fetch('/api/enterprise/overview').then((response)=>response.json()).then((data)=>{if(active)setRecipes(data.customActors || []);}).catch(()=>{});return()=>{active=false;};},[]);
  const targets=[...TARGETS,...recipes.map((recipe)=>({id:`recipe:${recipe.id}`,name:`Recipe: ${recipe.name}`,defaultInput:recipe.input}))];
  const [tasks, setTasks] = useState<Task[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [comparisons, setComparisons] = useState<Comparison[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('Website change monitor');
  const [actorId, setActorId] = useState('website-content-crawler');
  const [input, setInput] = useState('{"url":"https://example.com","maxCrawlPages":1}');
  const [keyFields, setKeyFields] = useState('');
  const [watchFields, setWatchFields] = useState('');
  const [minimumItems, setMinimumItems] = useState(1);
  const [monitoring, setMonitoring] = useState(true);
  const [deduplicate, setDeduplicate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [baselineId, setBaselineId] = useState('');
  const [selectedTask, setSelectedTask] = useState('');
  const [showAcknowledged, setShowAcknowledged] = useState(false);
  async function request(route: string, method = 'GET', body?: unknown) {
    const response = await fetch(`/api/${route}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Request failed'); return data;
  }
  async function refresh() {
    const [t, a, c] = await Promise.all([request('tasks'), request('alerts'), request('comparisons')]);
    setTasks(t); setAlerts(a); setComparisons(c);
  }
  useEffect(() => {
    let active = true;
    const poll = async () => { try { const [t, a, c] = await Promise.all([request('tasks'), request('alerts'), request('comparisons')]); if (active) { setTasks(t); setAlerts(a); setComparisons(c); } } catch (e) { if (active) setError(e instanceof Error ? e.message : 'Monitoring unavailable'); } };
    void poll(); const timer = window.setInterval(() => void poll(), 3000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  async function action(work: () => Promise<void>) { setBusy(true); setError(''); setMessage(''); try { await work(); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Request failed'); } finally { setBusy(false); } }
  return <section>
    <h1 style={{ fontSize: 24 }}>Saved tasks, monitoring & alerts</h1>
    <p style={{ margin: '10px 0 20px', color: 'var(--text-secondary)', fontSize: 13 }}>Save reusable public-data jobs. The first valid run establishes a baseline; later runs compare records by identity. Alerts stay in this workspace, with no paid service or external messages.</p>
    {error && <div role="alert" className="card" style={{ padding: 14, marginBottom: 12, color: '#f87171' }}>{error}</div>}
    {message && <div role="status" className="card" style={{ padding: 14, marginBottom: 12 }}>{message}</div>}
    <form className="card" style={{ padding: 20, display: 'grid', gap: 12 }} onSubmit={(e) => { e.preventDefault(); void action(async () => {
      let parsed; try { parsed = JSON.parse(input); } catch { throw new Error('Task input must be valid JSON.'); }
      await request(editId ? `tasks/${editId}` : 'tasks', editId ? 'PATCH' : 'POST', { name, actorId, input: parsed, keyFields: fields(keyFields), watchFields: fields(watchFields), minimumItems, monitoring, deduplicate });
      setEditId(null); setMessage('Task saved. Run it to establish a baseline, or create a schedule. Editing source, input or comparison fields resets the baseline.');
    }); }}>
      <h2 style={{ fontSize: 18 }}>{editId ? 'Edit saved task' : 'Create saved task'}</h2>
      <label>Task name<input className="input" style={{ width: '100%' }} value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <label>Task source<select className="input" style={{ width: '100%' }} value={actorId} onChange={(e) => { setActorId(e.target.value); const target = targets.find((t) => t.id === e.target.value); if (target) setInput(JSON.stringify(target.defaultInput, null, 2)); }}>{targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <SourceFields value={JSON.parse(input)} onChange={(value) => setInput(JSON.stringify(value))} />
      <label>Identity fields<input className="input" style={{ width: '100%' }} value={keyFields} onChange={(e) => setKeyFields(e.target.value)} placeholder="url, or Student Name; leave blank for automatic identity" /></label>
      <label>Watch fields<input className="input" style={{ width: '100%' }} value={watchFields} onChange={(e) => setWatchFields(e.target.value)} placeholder="title, metadata.description; blank watches all stable fields" /></label>
      <label>Minimum records<input type="number" className="input" min={0} max={100000} value={minimumItems} onChange={(e) => setMinimumItems(Number(e.target.value))} /></label>
      <label style={{ display: 'flex', gap: 8 }}><input type="checkbox" checked={monitoring} onChange={(e) => setMonitoring(e.target.checked)} />Monitor changes and quality</label>
      <label style={{ display: 'flex', gap: 8 }}><input type="checkbox" checked={deduplicate} onChange={(e) => setDeduplicate(e.target.checked)} />Remove duplicate identities (keep first record)</label>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Automatic identity uses id, videoId, SHA, URL or repository, then stable full-row content. Choose explicit identity fields to track updates reliably. Collection timestamps and timing fields are ignored. Below-minimum results raise a quality alert and preserve the baseline; set minimum to 0 to treat an empty result as removals. Compare history retains 100 entries, alerts 500, with 100 detail records per change type.</p>
      <div style={{ display: 'flex', gap: 8 }}><button className="btn btn-white" disabled={busy || readOnly} type="submit">Save task</button>{editId && <button className="btn btn-outline" type="button" onClick={() => setEditId(null)}>Cancel task edit</button>}</div>
    </form>
    <h2 style={{ fontSize: 19, margin: '24px 0 12px' }}>Saved tasks ({tasks.length})</h2>
    {!tasks.length && <p>No saved tasks yet.</p>}
    {tasks.map((task) => <article className="card" key={task.id} style={{ padding: 18, marginBottom: 12 }}>
      <h3 style={{ fontSize: 16 }}>{task.name}</h3><p style={{ fontSize: 12, margin: '8px 0', color: 'var(--text-secondary)' }}>{task.actorId} · {task.lastStatus} · monitoring {task.monitoring ? 'on' : 'off'}</p>
      {task.lastError && <p style={{ color: '#f87171', overflowWrap: 'anywhere' }}>{task.lastError}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button className="btn btn-white btn-sm" disabled={busy || readOnly || task.running} onClick={() => void action(async () => { const result = await request(`tasks/${task.id}/run`, 'POST', {}); onRunLogged?.(result.run, result.dataset); setMessage(`Saved ${result.dataset.items.length} real records. ${result.dataset.monitoring?.state || 'Monitoring disabled'}.`); })}>Run task</button>
        <button className="btn btn-outline btn-sm" disabled={busy || readOnly || task.running} onClick={() => { setEditId(task.id); setName(task.name); setActorId(task.actorId); setInput(JSON.stringify(task.input, null, 2)); setKeyFields(task.keyFields.join(', ')); setWatchFields(task.watchFields.join(', ')); setMinimumItems(task.minimumItems); setMonitoring(task.monitoring); setDeduplicate(task.deduplicate); }}>Edit task</button>
        <button className="btn btn-outline btn-sm" disabled={busy || readOnly} onClick={() => void action(async () => { await request('schedules', 'POST', { name: `${task.name} hourly`, actorId: `task:${task.id}`, actor: `tasks/${task.id}`, input: {}, cron: '0 * * * *', timezone: 'UTC', enabled: false }); onSchedules(); })}>Create paused hourly schedule</button>
        {task.lastDatasetId && <button className="btn btn-outline btn-sm" onClick={() => onOpenDataset(task.lastDatasetId!)}>Open in Storage</button>}
        <button className="btn btn-outline btn-sm" onClick={() => setSelectedTask(task.id)}>Compare runs</button>
      </div>
      <details style={{ marginTop: 12 }}><summary>Use an existing dataset as baseline</summary><p style={{ fontSize: 12, margin: '8px 0' }}>Choose a snapshot of the same source and matching identity fields. This intentionally replaces the comparison baseline without changing stored data.</p><label>Baseline dataset<select className="input" style={{ width: '100%' }} value={baselineId} onChange={(e) => setBaselineId(e.target.value)}><option value="">Choose a saved dataset</option>{datasets.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.items.length} rows)</option>)}</select></label><button className="btn btn-outline btn-sm" disabled={busy || readOnly || task.running || !baselineId} onClick={() => void action(async () => { await request(`tasks/${task.id}/baseline`, 'POST', { datasetId: baselineId }); setMessage('Comparison baseline updated. The next task run will compare against this saved snapshot.'); })}>Use selected baseline</button></details>
    </article>)}
    <h2 style={{ fontSize: 19, margin: '24px 0 12px' }}>Run comparisons</h2>
    <label>Comparison task<select className="input" value={selectedTask} onChange={(e) => setSelectedTask(e.target.value)}><option value="">All tasks</option>{tasks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    {comparisons.filter((c) => !selectedTask || c.taskId === selectedTask).map((c) => <details className="card" key={c.id} style={{ padding: 14, marginTop: 10 }}><summary>{c.taskName} · {c.state} · +{c.addedCount} / ~{c.updatedCount} / -{c.removedCount} · {new Date(c.createdAt).toLocaleString()}</summary><p className="mono" style={{ fontSize: 11, marginTop: 8 }}>Before: {c.beforeDatasetId || 'First baseline'} · After: {c.afterDatasetId}</p><div style={{ lineHeight: 1.8, overflowWrap: 'anywhere' }}>{[['Added', c.added], ['Updated', c.updated], ['Removed', c.removed]].map(([label, rows]) => <p key={String(label)}><strong>{String(label)}:</strong> {readableValue(rows)}</p>)}</div><button className="btn btn-outline btn-sm" onClick={() => onOpenDataset(c.afterDatasetId)}>Open compared dataset</button></details>)}
    <h2 style={{ fontSize: 19, margin: '24px 0 12px' }}>Alerts ({alerts.filter((a) => !a.acknowledged).length} unread)</h2>
    <label style={{ display: 'flex', gap: 8 }}><input type="checkbox" checked={showAcknowledged} onChange={(e) => setShowAcknowledged(e.target.checked)} />Show acknowledged alerts</label>
    {alerts.filter((a) => showAcknowledged || !a.acknowledged).map((a) => <article className="card" key={a.id} style={{ padding: 14, marginTop: 10 }}><h3 style={{ fontSize: 15 }}>{a.taskName} · {a.kind}</h3><p style={{ fontSize: 13, margin: '8px 0', overflowWrap: 'anywhere' }}>{a.message}</p><p style={{ fontSize: 12 }}>{new Date(a.createdAt).toLocaleString()} · {a.occurrences} occurrence(s)</p><button className="btn btn-outline btn-sm" disabled={busy || readOnly} onClick={() => void action(async () => { await request(`alerts/${a.id}`, 'PATCH', { acknowledged: !a.acknowledged }); })}>{a.acknowledged ? 'Mark unread' : 'Acknowledge'}</button></article>)}
  </section>;
}
