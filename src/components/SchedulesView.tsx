import { useAccess } from '../access';
import { apiFetch as fetch } from '../api';
import { SourceFields, readableValue } from './SourceFields';
import { useState, useEffect } from 'react';
import { ACTORS } from '../data/catalog';
import type { ConsoleRun } from '../data/catalog';
import type { DatasetRecord } from './ActorDrawer';
import type { ScheduleRecord } from './ConsoleView';

interface Props {
  schedules: ScheduleRecord[];
  onChange: (value: ScheduleRecord[]) => void;
  onOpenDataset: (datasetId: string) => void;
  onRunLogged?: (run: ConsoleRun, dataset?: DatasetRecord) => void;
}
const SCHEDULE_TARGETS = [
  ...ACTORS,
  { id: 'integration-github', name: 'GitHub public import', slug: 'integrations/github', defaultInput: { repository: 'QuantumWeaveDev26/Crawlix', resource: 'commits', maxItems: 20 } },
  { id: 'integration-google-sheets', name: 'Google Sheets public import', slug: 'integrations/google-sheets', defaultInput: { url: 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0', maxRows: 1000 } }
];
const formatDate = (value?: string | null) => value ? new Date(value).toLocaleString() : '—';

export function SchedulesView({ schedules, onChange, onRunLogged, onOpenDataset }: Props) {
  const access=useAccess();const readOnly=!access.permissions.includes('edit');
  const [savedTasks, setSavedTasks] = useState<{ id: string; name: string; input: Record<string, unknown> }[]>([]);
  useEffect(() => { let active = true; fetch('/api/tasks').then((r) => r.json()).then((tasks) => { if (active && Array.isArray(tasks)) setSavedTasks(tasks); }).catch(() => {}); return () => { active = false; }; }, []);
  const [recipes,setRecipes]=useState<{id:string;name:string;input:Record<string,unknown>}[]>([]);
  useEffect(()=>{let active=true;fetch('/api/enterprise/overview').then((response)=>response.json()).then((data)=>{if(active)setRecipes(data.customActors || []);}).catch(()=>{});return()=>{active=false;};},[]);
  const targets = [...SCHEDULE_TARGETS, ...recipes.map((recipe)=>({id:`recipe:${recipe.id}`,name:`Recipe: ${recipe.name}`,slug:`recipes/${recipe.id}`,defaultInput:recipe.input})), ...savedTasks.map((task) => ({ id: `task:${task.id}`, name: `Saved task: ${task.name}`, slug: `tasks/${task.id}`, defaultInput: task.input }))];
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('Website monitor');
  const [actorId, setActorId] = useState('website-content-crawler');
  const [cron, setCron] = useState('*/15 * * * *');
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [input, setInput] = useState('{\n  "url": "https://brandmintai.io",\n  "maxCrawlPages": 1\n}');
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  async function request(url: string, method: string, body?: unknown) {
    const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Schedule request failed');
    return data;
  }
  async function action(id: string, work: () => Promise<void>) {
    setBusy(id); setMessage('');
    try { await work(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Request failed'); }
    finally { setBusy(null); }
  }
  async function refresh() { onChange(await request('/api/schedules', 'GET')); }
  function edit(schedule: ScheduleRecord) {
    setEditId(schedule.id); setName(schedule.name); setActorId(schedule.actorId || 'website-content-crawler');
    setCron(schedule.cron); setTimezone(schedule.timezone || 'UTC'); setInput(JSON.stringify(schedule.input || {}, null, 2)); setEnabled(schedule.enabled);
    setMessage('Editing saved schedule. Save to apply changes.');
  }
  return <section>
    <h1 style={{ fontSize: 24 }}>Automatic schedules</h1>
    <p style={{ color: 'var(--text-secondary)', margin: '8px 0 20px', fontSize: 13 }}>Runs automatically while this local server is running. Read-only schedules combine missed occurrences into one catch-up run after restart. Form-submission schedules pause after restart for review and need explicit submission permission. Choose an Actor, public import or saved task. Saved-task schedules use the task's latest saved input and monitoring settings. Each schedule runs once at a time; pausing lets an in-flight run finish.</p>
    {message && <div role="status" className="card" style={{ padding: 14, marginBottom: 16 }}>{message}</div>}
    <form className="card" style={{ padding: 20, display: 'grid', gap: 12, marginBottom: 24 }} onSubmit={(event) => {
      event.preventDefault(); void action('save', async () => {
        let parsed; try { parsed = JSON.parse(input); } catch { throw new Error('Input must be valid JSON.'); }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Input must be a JSON object.');
        const actor = targets.find((row) => row.id === actorId);
        if (!actor) throw new Error('Choose a supported Actor or public import.');
        await request(editId ? `/api/schedules/${editId}` : '/api/schedules', editId ? 'PATCH' : 'POST', { name, actorId, actor: actor.slug, cron, timezone, input: parsed, enabled });
        setEditId(null); await refresh(); setMessage('Schedule saved. Check its next run time below.');
      });
    }}>
      <h2 style={{ fontSize: 17 }}>{editId ? 'Edit schedule' : 'Create schedule'}</h2>
      <label>Name<input className="input" style={{ width: '100%', marginTop: 4 }} value={name} onChange={(event) => setName(event.target.value)} required /></label>
      <label>Actor<select className="input" style={{ width: '100%', marginTop: 4 }} value={actorId} onChange={(event) => {
        setActorId(event.target.value); const actor = targets.find((row) => row.id === event.target.value); if (actor) setInput(JSON.stringify(actor.defaultInput, null, 2));
      }}>{targets.map((actor) => <option key={actor.id} value={actor.id}>{actor.name}</option>)}</select></label>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <label style={{ flex: '1 1 220px' }}>Cron expression<input aria-label="Cron expression" className="input mono" style={{ width: '100%', marginTop: 4 }} value={cron} onChange={(event) => setCron(event.target.value)} required /></label>
        <label style={{ flex: '1 1 220px' }}>Timezone<input aria-label="Timezone" className="input" style={{ width: '100%', marginTop: 4 }} value={timezone} onChange={(event) => setTimezone(event.target.value)} required /></label>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{[['Every 15 minutes', '*/15 * * * *'], ['Hourly', '0 * * * *'], ['Daily at 9', '0 9 * * *']].map(([label, value]) => <button key={value} type="button" className="btn btn-outline btn-sm" onClick={() => setCron(value)}>{label}</button>)}</div>
      <SourceFields value={JSON.parse(input)} onChange={(value) => setInput(JSON.stringify(value))} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />Enable automatic execution</label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="btn btn-white" disabled={busy !== null || readOnly} type="submit">{busy === 'save' ? 'Saving…' : 'Save schedule'}</button>{editId && <button className="btn btn-outline" type="button" onClick={() => { setEditId(null); setMessage('Edit cancelled.'); }}>Cancel edit</button>}<button className="btn btn-outline" type="button" disabled={busy !== null || readOnly} onClick={() => void action('refresh', refresh)}>Refresh schedules</button></div>
    </form>
    <div style={{ display: 'grid', gap: 12 }}>{schedules.map((schedule) => <article key={schedule.id} className="card" style={{ padding: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' }}>
        <div style={{ minWidth: 0 }}><h2 style={{ fontSize: 16 }}>{schedule.name}</h2><p className="mono" style={{ fontSize: 12, marginTop: 6, overflowWrap: 'anywhere' }}>{schedule.cron} · {schedule.timezone || 'UTC'} · {schedule.actorId}</p></div>
        <span className={`badge ${schedule.running ? 'badge-blue' : schedule.enabled ? 'badge-green' : 'badge-neutral'}`}>{schedule.running ? 'Running' : schedule.enabled ? 'Enabled' : 'Paused'}</span>
      </div>
      <div style={{ fontSize: 13, margin: '12px 0', color: 'var(--text-secondary)' }}>Next: {formatDate(schedule.nextRunAt)}<br />Last: {formatDate(schedule.lastRun)} · {schedule.lastStatus || 'Not run yet'}</div>
      {schedule.lastError && <p style={{ fontSize: 12, color: '#f87171', overflowWrap: 'anywhere' }}>{schedule.lastError}</p>}
      {schedule.lastRunId && <p className="mono" style={{ fontSize: 12, margin: '8px 0' }}>Run: {schedule.lastRunId}</p>}
      <details style={{ margin: '12px 0', fontSize: 12 }}><summary>Saved input</summary><p style={{ lineHeight: 1.8, overflowWrap: 'anywhere' }}>{readableValue(schedule.input || {})}</p></details>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {schedule.lastStatus === 'SUCCEEDED' && schedule.lastDatasetId && <button className="btn btn-outline btn-sm" onClick={() => onOpenDataset(schedule.lastDatasetId!)}>Open in Storage</button>}
        <button className="btn btn-white btn-sm" disabled={busy !== null || readOnly || schedule.running} onClick={() => void action(schedule.id, async () => { const result = await request(`/api/schedules/${schedule.id}/run`, 'POST', {}); onRunLogged?.(result.run, result.dataset); await refresh(); setMessage(`Saved ${result.dataset.items.length} live records from ${result.run.provider}.`); })}>Run now</button>
        <button className="btn btn-outline btn-sm" disabled={busy !== null || readOnly} onClick={() => void action(schedule.id, async () => { await request(`/api/schedules/${schedule.id}`, 'PATCH', { enabled: !schedule.enabled }); await refresh(); })}>{schedule.enabled ? 'Pause' : 'Enable'}</button>
        <button className="btn btn-outline btn-sm" disabled={readOnly || schedule.running} onClick={() => edit(schedule)}>Edit</button>
        <button className="btn btn-ghost btn-sm" disabled={busy !== null || readOnly || schedule.running} onClick={() => void action(schedule.id, async () => { await request(`/api/schedules/${schedule.id}`, 'DELETE'); if (editId === schedule.id) setEditId(null); await refresh(); })}>Delete schedule</button>
      </div>
    </article>)}</div>
  </section>;
}
