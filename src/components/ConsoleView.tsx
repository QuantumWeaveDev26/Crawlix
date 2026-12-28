import { TeamView } from './TeamView';
import { useAccess } from '../access';
import { apiFetch as fetch } from '../api';
import { datasetCsv } from '../data/dataset-export';
import { readableValue } from './SourceFields';
import React, { useState, useEffect } from 'react';
import {
  Activity, GitBranch, Database, Zap, Shield, Clock, Play, Download,
  Copy, Check, ArrowRight, CheckCircle2, Coins, RefreshCw, Plus, Trash2
} from 'lucide-react';
import { SchedulesView } from './SchedulesView';
import { MonitoringView } from './MonitoringView';
import { IntegrationsView } from './IntegrationsView';
import { ProvidersView } from './ProvidersView';
import { EnterpriseView } from './EnterpriseView';
import { ACTORS } from '../data/catalog';
import type { ConsoleRun, Actor } from '../data/catalog';
import type { DatasetRecord } from './ActorDrawer';

export interface TokenRecord {
  id: string;
  label: string;
  value: string;
  createdAt: string;
}

export interface ScheduleRecord {
  id: string;
  name: string;
  cron: string;
  actorId?: string;
  actor: string;
  enabled: boolean;
  lastRun?: string | null;
  timezone?: string;
  input?: Record<string, unknown>;
  nextRunAt?: string | null;
  running?: boolean;
  lastStatus?: string;
  lastError?: string | null;
  lastRunId?: string | null;
  lastDatasetId?: string | null;
}

interface ConsoleViewProps {
  runs: ConsoleRun[];
  datasets: DatasetRecord[];
  kvStore: Record<string, string>;
  tokens: TokenRecord[];
  schedules: ScheduleRecord[];
  dailyCap: number;
  apiOnline: boolean;
  onRunActor: (actor: Actor) => void;
  onDeleteRun: (id: string) => void;
  onKvChange: (next: Record<string, string>) => void;
  onTokensChange: (next: TokenRecord[]) => void;
  onSchedulesChange: (next: ScheduleRecord[]) => void;
  onDailyCapChange: (cap: number) => void;
  onTriggerRun: (actor: Actor) => Promise<void>;
  onRunLogged?: (run: ConsoleRun, dataset?: DatasetRecord) => void;
  onDatasetSaved: (dataset: DatasetRecord) => void;
}

type ConsoleTab = 'runs' | 'pipeline' | 'storage' | 'mcp' | 'proxies' | 'schedules' | 'providers' | 'integrations' | 'monitoring' | 'enterprise' | 'team';

function formatDatasetValue(value: unknown): string {
  if (value == null) return '';
  return readableValue(value);
}

export const ConsoleView: React.FC<ConsoleViewProps> = ({
  runs, datasets, kvStore, tokens, schedules, dailyCap, apiOnline,
  onRunActor, onDeleteRun, onKvChange, onTokensChange, onSchedulesChange, onDailyCapChange, onTriggerRun, onRunLogged, onDatasetSaved
}) => {
  const access=useAccess();
  const [actionMessage, setActionMessage] = useState('');
  const performAction = async (action: () => Promise<void>) => {
    setActionMessage('');
    try { await action(); } catch (err) { setActionMessage(err instanceof Error ? err.message : 'Request failed'); }
  };
  const apiRequest: typeof fetch = async (...args) => {
    const response = await fetch(...args);
    if (!response.ok) {
      const data = await response.clone().json().catch(() => ({}));
      throw new Error(data.error || `Request failed (HTTP ${response.status})`);
    }
    return response;
  };
  const readTab = (): ConsoleTab => {
    const value = new URLSearchParams(window.location.hash.split('?')[1] || '').get('tab') as ConsoleTab;
    return ['runs', 'pipeline', 'storage', 'mcp', 'proxies', 'schedules', 'providers', 'integrations', 'monitoring', 'enterprise', 'team'].includes(value) ? value : 'runs';
  };
  const [tab, setTabState] = useState<ConsoleTab>(readTab);
  const setTab = (value: ConsoleTab) => {
    setActionMessage('');
    setTabState(value);
    window.history.replaceState(null, '', `#/console?tab=${value}`);
  };
  useEffect(() => { const sync = () => setTabState(readTab()); window.addEventListener('hashchange', sync); return () => window.removeEventListener('hashchange', sync); }, []);
  const [storageQuery, setStorageQuery] = useState('');
  const [dedupeFields, setDedupeFields] = useState('');
  const [selectedRunId, setSelectedRunId] = useState('');
  const [storageSub, setStorageSub] = useState<'datasets' | 'kv' | 'queue'>('datasets');
  const [queueUrls, setQueueUrls] = useState<{ id: string; url: string; status: string; depth: number }[]>([]);
  const [newQueueUrl, setNewQueueUrl] = useState('');
  const [queueError, setQueueError] = useState('');
  const [queueBusy, setQueueBusy] = useState<string | null>(null);
  const [webhooks, setWebhooks] = useState<{ id: string; eventType: string; targetUrl: string; enabled: boolean; lastStatus: number | null }[]>([]);
  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [webhookError, setWebhookError] = useState('');
  const [runnerCaps, setRunnerCaps] = useState<Record<string, boolean> | null>(null);
  const [proxyProvider, setProxyProvider] = useState('Direct HTTP (Local)');

  useEffect(() => {
    fetch('/api/queue')
      .then((r) => (r.ok ? r.json() : []))
      .then((items) => { if (Array.isArray(items)) setQueueUrls(items); })
      .catch(() => {});
    if(access.permissions.includes('settings')) fetch('/api/webhooks')
      .then((r) => (r.ok ? r.json() : []))
      .then((hooks) => { if (Array.isArray(hooks)) setWebhooks(hooks); })
      .catch(() => {});
    fetch('/api/runner/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.capabilities) setRunnerCaps(d.capabilities);
        if (d?.proxy?.provider) setProxyProvider(d.proxy.provider);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (tab !== 'schedules' || !access.permissions.includes('settings')) return;
    let active = true;
    const refresh = () => fetch('/api/webhooks').then((response) => {
      if (!response.ok) throw new Error('Webhook status unavailable');
      return response.json();
    }).then((hooks) => { if (active && Array.isArray(hooks)) setWebhooks(hooks); }).catch(() => {});
    void refresh();
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => { active = false; window.clearInterval(timer); };
  }, [tab]);
  const [selectedDsId, setSelectedDsId] = useState(new URLSearchParams(window.location.hash.split('?')[1] || '').get('dataset') || datasets[0]?.id || '');
  useEffect(() => { if (tab === 'storage' && selectedDsId) window.history.replaceState(null, '', `#/console?tab=storage&dataset=${encodeURIComponent(selectedDsId)}`); }, [tab, selectedDsId]);
  const [newKvKey, setNewKvKey] = useState('');
  const [newKvVal, setNewKvVal] = useState('');
  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [pipelineStep, setPipelineStep] = useState<number>(0);
  const [showTechLogs, setShowTechLogs] = useState(false);
  const [workflowUrl, setWorkflowUrl] = useState('https://example.com');
  const [workflowError, setWorkflowError] = useState('');
  const [workflowOutput, setWorkflowOutput] = useState<DatasetRecord | null>(null);
  const [mcpTestOutput, setMcpTestOutput] = useState('');

  useEffect(() => {
    if (datasets.length > 0 && !selectedDsId) {
      setSelectedDsId(datasets[0].id);
    }
  }, [datasets, selectedDsId]);

  const activeRun = runs.find((run) => run.id === selectedRunId) || runs[0];
  const activeDataset = datasets.find((d) => d.id === selectedDsId) || datasets[0];

  const filteredDataset = activeDataset ? { ...activeDataset, items: activeDataset.items.filter((row) => JSON.stringify(row).toLowerCase().includes(storageQuery.toLowerCase())) } : undefined;
  useEffect(() => { setStorageQuery(''); setDedupeFields(''); }, [selectedDsId]);

  const runPipeline = async () => {
    setWorkflowError('');
    const rawUrl = workflowUrl.trim();
    const targetUrl = /^[a-z][a-z\d+.-]*:/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    if (!rawUrl || !/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(targetUrl)) {
      setWorkflowError('Enter a valid public URL starting with https:// or http://');
      return;
    }
    setWorkflowUrl(targetUrl);
    setPipelineRunning(true);
    setPipelineStep(1);
    setWorkflowOutput(null);
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: 'website-content-crawler',
          actorName: 'Website Content Crawler',
          actorSlug: 'crawlix/website-content-crawler',
          input: { startUrls: [{ url: targetUrl }] },
          volume: 1,
          estCost: 0,
          useLiveCrawl: true
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setPipelineStep(2);
      setWorkflowOutput(data.dataset);
      if (data.dataset?.id) setSelectedDsId(data.dataset.id);
      if (data.run) onRunLogged?.(data.run, data.dataset);
      await new Promise((r) => setTimeout(r, 200));
      setPipelineStep(3);
    } catch (err) {
      setWorkflowError(err instanceof Error ? err.message : 'Workflow failed');
      setPipelineStep(0);
    } finally {
      setPipelineRunning(false);
    }
  };

  const downloadDataset = (ds: DatasetRecord, format: 'csv' | 'json') => {
    if (!ds.items.length) return;
    const content = format === 'json'
      ? JSON.stringify(ds.items, null, 2)
      : datasetCsv(ds.items);
    const blob = new Blob([content], { type: format === 'json' ? 'application/json' : 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ds.id}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    if (filteredDataset) downloadDataset(filteredDataset, 'csv');
  };

  const saveKv = async () =>  performAction(async () => {
    if (!newKvKey.trim()) return;
    const res = await apiRequest('/api/kv-store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: newKvKey.trim(), value: newKvVal })
    });
    if (res.ok) {
      onKvChange(await res.json());
      setNewKvKey('');
      setNewKvVal('');
    }
  });

  const deleteKv = async (key: string) =>  performAction(async () => {
    const res = await apiRequest(`/api/kv-store/${encodeURIComponent(key)}`, { method: 'DELETE' });
    if (res.ok) onKvChange(await res.json());
  });

  const testMcpEndpoint = () => performAction(async () => {
    const response = await apiRequest('/api/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
    const data = await response.json(); if (data.error) throw new Error(data.error.message || 'MCP request failed');
    setMcpTestOutput(`Connected successfully. ${data.result?.tools?.length || 0} tools available: ${(data.result?.tools || []).map((tool: { name: string }) => tool.name.replaceAll('-', ' ')).join(', ')}.`);
  });
  const addSchedule = async () =>  performAction(async () => {
    const res = await apiRequest('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'New Web Monitor', cron: '0 9 * * *', actorId: 'website-content-crawler', actor: 'Crawlix/website-content-crawler' })
    });
    if (res.ok) onSchedulesChange([await res.json(), ...schedules]);
  });

  const toggleSchedule = async (s: ScheduleRecord) =>  performAction(async () => {
    const res = await apiRequest(`/api/schedules/${s.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !s.enabled })
    });
    if (res.ok) {
      const updated = await res.json();
      onSchedulesChange(schedules.map((x) => (x.id === s.id ? updated : x)));
    }
  });

  const deleteSchedule = async (id: string) =>  performAction(async () => {
    const res = await apiRequest(`/api/schedules/${id}`, { method: 'DELETE' });
    if (res.ok) onSchedulesChange(schedules.filter((x) => x.id !== id));
  });

  const navItems: { key: ConsoleTab; label: string; icon: React.ReactNode; badge?: string }[] = [
    { key: 'runs', label: 'Actors & Runs', icon: <Activity size={16} /> },
    { key: 'pipeline', label: 'Pipeline Builder', icon: <GitBranch size={16} />, badge: '2.0' },
    { key: 'storage', label: 'Storage Explorer', icon: <Database size={16} /> },
    { key: 'mcp', label: 'AI & MCP Hub', icon: <Zap size={16} /> },
    { key: 'monitoring', label: 'Tasks & Alerts', icon: <Activity size={16} /> },
    { key: 'integrations', label: 'Free Integrations', icon: <GitBranch size={16} /> },
    { key: 'providers', label: 'Live Public Sources', icon: <Zap size={16} /> },
    { key: 'enterprise', label: 'Automation Lab', icon: <Shield size={16} />, badge: 'New' },
    { key: 'proxies', label: 'Proxy & Unblocker', icon: <Shield size={16} /> },
    { key: 'team', label: 'Team & access', icon: <Shield size={16} /> },
    { key: 'schedules', label: 'Schedules & Hooks', icon: <Clock size={16} /> }
  ];

  return (
    <div style={{ display: 'flex', minHeight: 'calc(100vh - 64px)', borderTop: '1px solid var(--border)' }} className="console-shell">
      <aside style={{ width: 240, borderRight: '1px solid var(--border)', background: '#070709', padding: 16, flexShrink: 0 }} className="console-sidebar">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 10px 10px' }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>Crawlix</span>
          <span className={`badge ${apiOnline ? 'badge-green' : 'badge-red'}`} style={{ fontSize: 9.5, padding: '1px 6px' }}>
            {apiOnline ? 'LIVE API' : 'OFFLINE'}
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {navItems.map((n) => (
            <button
              key={n.key}
              onClick={() => setTab(n.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '9px 10px',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                fontSize: 13.5,
                fontWeight: tab === n.key ? 500 : 400,
                background: tab === n.key ? 'rgba(255,255,255,0.08)' : 'transparent',
                color: tab === n.key ? '#fff' : 'var(--text-secondary)'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                {n.icon} {n.label}
              </span>
              {n.badge && <span className="badge badge-orange" style={{ fontSize: 9.5, padding: '1px 5px' }}>{n.badge}</span>}
            </button>
          ))}
        </div>

        <div className="card" style={{ marginTop: 24, padding: 12, background: '#0c0c10' }}>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>Workspace Storage</div>
          <div className="tabular" style={{ fontSize: 15, fontWeight: 600, color: '#fff' }}>{runs.length} runs · {datasets.length} datasets</div>
          <div style={{ fontSize: 11.5, color: '#4ade80' }}>Synced & saved</div>
        </div>
      </aside>

      <main style={{ flex: 1, padding: '28px 32px', overflowX: 'hidden' }}>
        {access.team && <p style={{fontSize:13,color:'var(--text-secondary)',marginBottom:18}}>Team role: <strong>{access.role}</strong>{access.role==='viewer'?' — read-only access to saved data and downloads.':''}</p>}
        {actionMessage && <div role="status" className="card" style={{ padding: 12, marginBottom: 16 }}>{actionMessage}</div>}
        {tab === 'runs' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
              <div>
                <h1 style={{ fontSize: 24, fontWeight: 600 }}>Actors & Runs</h1>
                <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>Real persisted run history and live crawl logs.</p>
              </div>
              <button className="btn btn-white btn-sm" onClick={() => onRunActor(ACTORS[3])}>
                <Play size={13} fill="currentColor" /> Crawl live URL
              </button>
            </div>

            {runs.length === 0 ? (
              <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>No runs yet. Click "Crawl live URL" to start your first real Actor run.</div>
            ) : (
              <div className="runs-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, 0.95fr)', gap: 18, alignItems: 'start' }}>
                <div className="card" style={{ overflow: 'hidden', minWidth: 0 }}>
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 600 }}>
                    Recent Runs ({runs.length})
                  </div>
                  <div style={{ maxHeight: '62vh', overflowY: 'auto' }}>
                    {runs.map((r) => (
                      <div
                        key={r.id}
                        onClick={() => setSelectedRunId(r.id)}
                        style={{
                          padding: '13px 16px',
                          borderBottom: '1px solid var(--border)',
                          background: activeRun?.id === r.id ? 'rgba(99,102,241,0.12)' : 'transparent',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 14, fontWeight: 500, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {r.actorName}
                          </div>
                          <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {r.id} · {r.startedAt}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                          <div style={{ textAlign: 'right' }}>
                            <span className={`badge ${r.status === 'SUCCEEDED' ? 'badge-green' : 'badge-blue'}`}>
                              {r.status === 'SUCCEEDED' ? 'Completed' : r.status}
                            </span>
                            <div className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, whiteSpace: 'nowrap' }}>
                              {r.items} {r.items === 1 ? 'result' : 'results'} · {r.cost}
                            </div>
                          </div>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={(e) => { e.stopPropagation(); onDeleteRun(r.id); }}
                            aria-label="Delete run"
                            style={{ padding: 6 }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {activeRun && (
                  <div className="card" style={{ padding: 22, background: '#0b0b11', position: 'sticky', top: 80, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 17, fontWeight: 600, color: '#fff' }}>{activeRun.actorName}</div>
                        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                          {activeRun.status === 'SUCCEEDED' ? 'Finished successfully' : activeRun.status} in <strong style={{ color: '#fff' }}>{activeRun.duration}</strong>
                        </div>
                      </div>
                      <span className={`badge ${activeRun.status === 'SUCCEEDED' ? 'badge-green' : 'badge-blue'}`}>
                        {activeRun.status === 'SUCCEEDED' ? 'Completed' : activeRun.status}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginBottom: 18 }}>
                      <div style={{ padding: 12, borderRadius: 10, background: '#060609', border: '1px solid var(--border)' }}>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Results</div>
                        <div className="tabular" style={{ fontSize: 18, fontWeight: 600, color: '#fff', marginTop: 2 }}>{activeRun.items}</div>
                      </div>
                      <div style={{ padding: 12, borderRadius: 10, background: '#060609', border: '1px solid var(--border)' }}>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Cost</div>
                        <div className="tabular" style={{ fontSize: 18, fontWeight: 600, color: '#fff', marginTop: 2 }}>{activeRun.cost}</div>
                      </div>
                      <div style={{ padding: 12, borderRadius: 10, background: '#060609', border: '1px solid var(--border)' }}>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Speed</div>
                        <div className="tabular" style={{ fontSize: 18, fontWeight: 600, color: '#fff', marginTop: 2 }}>{activeRun.duration}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                      {(activeRun as ConsoleRun & { datasetId?: string }).datasetId && (
                        <button
                          className="btn btn-white btn-sm"
                          onClick={() => {
                            const dsId = (activeRun as ConsoleRun & { datasetId?: string }).datasetId;
                            if (dsId) setSelectedDsId(dsId);
                            setStorageSub('datasets');
                            setTab('storage');
                          }}
                        >
                          Open Saved Results <ArrowRight size={13} />
                        </button>
                      )}
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => setShowTechLogs((prev) => !prev)}
                      >
                        {showTechLogs ? 'Hide technical logs' : 'Show technical logs'}
                      </button>
                    </div>

                    {showTechLogs && (
                      <div className="mono" style={{ marginTop: 14, fontSize: 12, lineHeight: 1.7, color: '#d4d4d8', background: '#040406', padding: 14, borderRadius: 8, border: '1px solid var(--border)', overflowX: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {activeRun.logs.map((line, i) => (
                          <div key={i} style={{ color: line.includes('[SUCCESS]') ? '#4ade80' : line.includes('[WARN]') ? '#facc15' : '#d4d4d8' }}>{line}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'pipeline' && (
          <div>
            <div style={{ marginBottom: 20 }}>
              <h1 style={{ fontSize: 24, fontWeight: 600, marginBottom: 4 }}>End-to-End Live Workflow</h1>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Enter any website URL below to watch real data flow from extraction → saved storage → instant CSV/JSON download.
              </p>
            </div>

            {/* Real input bar */}
            <div className="card" style={{ padding: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 20 }}>
              <input
                value={workflowUrl}
                onChange={(e) => { setWorkflowUrl(e.target.value); setWorkflowError(''); }}
                placeholder="https://example.com"
                className="input mono"
                style={{ flex: '1 1 260px', fontSize: 13.5 }}
              />
              <button className="btn btn-white" onClick={runPipeline} disabled={pipelineRunning}>
                <Play size={14} fill="currentColor" />
                {pipelineRunning ? 'Running workflow...' : 'Run End-to-End Workflow'}
              </button>
              {workflowError && <div style={{ width: '100%', color: '#f87171', fontSize: 12.5 }}>{workflowError}</div>}
            </div>

            {/* 3 Connected Live Steps */}
            <div className="grid-3" style={{ gap: 16, marginBottom: 20 }}>
              <div className="card" style={{ padding: 20, borderColor: pipelineStep >= 1 ? '#4ade80' : 'var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span className="badge badge-blue">Step 1 · Extract</span>
                  {pipelineStep >= 1 && <CheckCircle2 size={16} color="#4ade80" />}
                </div>
                <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>Fetch Website Content</div>
                {workflowOutput?.items?.[0] ? (
                  <div style={{ fontSize: 13, color: '#e4e4e7', lineHeight: 1.6 }}>
                    <div>Status: <strong style={{ color: '#4ade80' }}>{String(workflowOutput.items[0].status ?? 200)} OK</strong></div>
                    <div>Title: <strong>{String(workflowOutput.items[0].title ?? '')}</strong></div>
                    <div className="tabular" style={{ color: 'var(--text-secondary)' }}>
                      {String(workflowOutput.items[0].wordCount ?? 0)} words · {String(workflowOutput.items[0].durationMs ?? 0)}ms
                    </div>
                  </div>
                ) : (
                  <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Fetches the live URL and parses clean title, text, and links.</p>
                )}
              </div>

              <div className="card" style={{ padding: 20, borderColor: pipelineStep >= 2 ? '#4ade80' : 'var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span className="badge badge-orange">Step 2 · Store</span>
                  {pipelineStep >= 2 && <CheckCircle2 size={16} color="#4ade80" />}
                </div>
                <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>Save to Dataset</div>
                {workflowOutput ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="mono" style={{ fontSize: 12, color: '#60a5fa' }}>{workflowOutput.id} ({workflowOutput.items.length} row)</div>
                    <button
                      className="btn btn-outline btn-sm"
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() => {
                        setSelectedDsId(workflowOutput.id);
                        setStorageSub('datasets');
                        setTab('storage');
                      }}
                    >
                      Open in Storage <ArrowRight size={13} />
                    </button>
                  </div>
                ) : (
                  <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Persists extracted records automatically to your workspace storage.</p>
                )}
              </div>

              <div className="card" style={{ padding: 20, borderColor: pipelineStep >= 3 ? '#4ade80' : 'var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span className="badge badge-green">Step 3 · Deliver</span>
                  {pipelineStep >= 3 && <CheckCircle2 size={16} color="#4ade80" />}
                </div>
                <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>Export or Connect</div>
                {workflowOutput ? (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-white btn-sm" onClick={() => downloadDataset(workflowOutput, 'csv')}>
                      <Download size={13} /> CSV
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={() => downloadDataset(workflowOutput, 'json')}>
                      <Download size={13} /> JSON
                    </button>
                  </div>
                ) : (
                  <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Download clean CSV/JSON or connect to Claude/Cursor via MCP.</p>
                )}
              </div>
            </div>

            {/* Live extracted output preview table */}
            {workflowOutput && workflowOutput.items.length > 0 && (
              <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Extracted Output Preview</div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                      {Object.keys(workflowOutput.items[0]).map((col) => (
                        <th key={col} style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="tabular">
                    {workflowOutput.items.map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                        {Object.keys(workflowOutput.items[0]).map((col) => (
                          <td key={col} style={{ padding: '10px', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {formatDatasetValue(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'storage' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
              <div>
                <h1 style={{ fontSize: 24, fontWeight: 600 }}>Storage Explorer</h1>
                <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>Browse saved Datasets, Key-Value Store entries, and your crawl queue.</p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className={`btn btn-sm ${storageSub === 'datasets' ? 'btn-white' : 'btn-outline'}`} onClick={() => setStorageSub('datasets')}>Datasets ({datasets.length})</button>
                <button className={`btn btn-sm ${storageSub === 'kv' ? 'btn-white' : 'btn-outline'}`} onClick={() => setStorageSub('kv')}>Key-Value Store ({Object.keys(kvStore).length})</button>
                <button className={`btn btn-sm ${storageSub === 'queue' ? 'btn-white' : 'btn-outline'}`} onClick={() => setStorageSub('queue')}>Request Queue ({queueUrls.length})</button>
              </div>
            </div>

            {storageSub === 'datasets' && (
              <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
                  <select aria-label="Saved dataset" value={selectedDsId} onChange={(e) => setSelectedDsId(e.target.value)} className="input" style={{ minWidth: 260 }}>
                    {datasets.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.items.length} items)</option>)}
                  </select>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-outline btn-sm" disabled={!filteredDataset?.items.length} onClick={exportCsv}><Download size={14} /> Export CSV</button>
                    <button className="btn btn-outline btn-sm" disabled={!filteredDataset?.items.length} onClick={() => filteredDataset && downloadDataset(filteredDataset, 'json')}><Download size={14} /> Export JSON</button>
                  </div>
                </div>
                {activeDataset && activeDataset.items.length > 0 && (() => {
                  const rows = activeDataset.items;
                  const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
                  const totalCells = rows.length * Math.max(1, keys.length);
                  const filledCells = rows.reduce((sum, r) => sum + keys.filter((k) => r[k] !== null && r[k] !== undefined && String(r[k]).trim() !== '').length, 0);
                  const completeness = Math.round((filledCells / totalCells) * 100);
                  const uniqueCount = new Set(rows.map((r) => JSON.stringify(r))).size;
                  const dupes = rows.length - uniqueCount;
                  const badgeClass = completeness >= 85 && dupes === 0 ? 'badge-green' : completeness >= 60 ? 'badge-yellow' : 'badge-red';
                  return (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12, padding: '10px 12px', borderRadius: 10, background: '#07070b', border: '1px solid var(--border)' }}>
                      <span className={`badge ${badgeClass}`}>Data Quality: {completeness}%</span>
                      <span className="badge badge-neutral tabular">{rows.length} rows</span>
                      <span className="badge badge-neutral tabular">{keys.length} fields</span>
                      <span className={`badge ${dupes > 0 ? 'badge-yellow' : 'badge-green'} tabular`}>{dupes} duplicates</span>
                    </div>
                  );
                })()}
                {activeDataset && !activeDataset.provider && !activeDataset.provenance && !activeDataset.items.some((row) => row.source) && <p style={{ fontSize: 12, marginBottom: 10 }}>Legacy dataset: source provenance is unavailable. Existing data is retained; run the source again to verify current results.</p>}
                {activeDataset?.deduplication && <p style={{ fontSize: 12, marginBottom: 10 }}>Deduplication: {activeDataset.deduplication.rawCount ?? activeDataset.items.length + activeDataset.deduplication.removedCount} input records; {activeDataset.deduplication.removedCount} duplicates removed; {activeDataset.items.length} saved.</p>}
                {activeDataset?.monitoring && <p style={{ fontSize: 12, marginBottom: 10 }}>Monitoring: {activeDataset.monitoring.state}.</p>}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                  <label style={{ flex: '1 1 220px' }}>Filter dataset rows<input className="input" style={{ width: '100%' }} value={storageQuery} onChange={(e) => setStorageQuery(e.target.value)} placeholder="Search saved values" /></label>
                  <label style={{ flex: '1 1 220px' }}>Deduplication identity fields<input className="input" style={{ width: '100%' }} value={dedupeFields} onChange={(e) => setDedupeFields(e.target.value)} placeholder="Blank for automatic identity" /></label>
                  <button className="btn btn-outline btn-sm" disabled={!activeDataset?.items.length} onClick={() => void performAction(async () => {
                    const response = await apiRequest(`/api/datasets/${activeDataset!.id}/deduplicate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keyFields: dedupeFields.split(',').map((v) => v.trim()).filter(Boolean) }) });
                    const data = await response.json(); onDatasetSaved(data.dataset); setSelectedDsId(data.dataset.id); setStorageQuery(''); setActionMessage(`Created a deduplicated copy; removed ${data.removedCount} duplicate records. Original retained.`);
                  })}>Create deduplicated copy</button>
                </div>
                <p style={{ fontSize: 12, marginBottom: 12 }}>{filteredDataset?.items.length || 0} of {activeDataset?.items.length || 0} rows shown. CSV/JSON export uses the filtered rows. Deduplication processes the full dataset and keeps the first record per identity.</p>
                {filteredDataset && filteredDataset.items.length > 0 && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                        {Array.from(new Set(filteredDataset.items.flatMap((row) => Object.keys(row)))).map((col) => (
                          <th key={col} style={{ padding: '8px 10px' }}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="tabular">
                      {filteredDataset.items.map((r, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                          {Array.from(new Set(filteredDataset.items.flatMap((row) => Object.keys(row)))).map((col) => (
                            <td key={col} style={{ padding: '10px', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{formatDatasetValue(r[col])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {storageSub === 'kv' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="card" style={{ padding: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <input placeholder="KEY_NAME" value={newKvKey} onChange={(e) => setNewKvKey(e.target.value)} className="input mono" style={{ flex: '1 1 160px' }} />
                  <input placeholder="Value (string or JSON)" value={newKvVal} onChange={(e) => setNewKvVal(e.target.value)} className="input mono" style={{ flex: '2 1 260px' }} />
                  <button className="btn btn-white btn-sm" onClick={saveKv}><Plus size={14} /> Save Key</button>
                </div>
                {Object.entries(kvStore).map(([k, v]) => (
                  <div key={k} className="card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="mono" style={{ fontSize: 13, fontWeight: 600, color: '#60a5fa', marginBottom: 4 }}>{k}</div>
                      <p style={{ fontSize: 12, overflowWrap: 'anywhere' }}>{v}</p>
                    </div>
                    <button className="btn btn-ghost btn-sm" onClick={() => deleteKv(k)} aria-label={`Delete ${k}`}><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            )}

            {storageSub === 'queue' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="card" style={{ padding: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <input
                    placeholder="https://target-site.com/page"
                    value={newQueueUrl}
                    onChange={(e) => { setNewQueueUrl(e.target.value); setQueueError(''); }}
                    className="input mono"
                    style={{ flex: 1 }}
                  />
                  <button
                    className="btn btn-white btn-sm"
                    onClick={async () => {
                      if (!newQueueUrl.trim()) return;
                      setQueueError('');
                      try {
                        const res = await fetch('/api/queue', {
                          method: 'POST', headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ url: newQueueUrl.trim(), depth: 0 })
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || 'Could not enqueue URL');
                        setQueueUrls(data);
                        setNewQueueUrl('');
                      } catch (err) { setQueueError(err instanceof Error ? err.message : 'Queue request failed'); }
                    }}
                  >
                    <Plus size={14} /> Enqueue URL
                  </button>
                </div>
                {queueError && <div role="alert" style={{ color: '#f87171', marginBottom: 12 }}>{queueError}</div>}
                <div className="card" style={{ overflow: 'hidden' }}>
                  {queueUrls.map((q) => (
                    <div key={q.id} style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                      <span className="mono" style={{ fontSize: 12.5, color: '#e4e4e7', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.url}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span className="badge badge-neutral">depth {q.depth}</span>
                        <span className={`badge ${q.status === 'HANDLED' ? 'badge-green' : 'badge-blue'}`}>{q.status}</span>
                        <button
                          className="btn btn-outline btn-sm"
                          style={{ padding: '4px 10px', fontSize: 12 }}
                          disabled={queueBusy !== null}
                          onClick={async () => {
                            setQueueBusy(q.id);
                            setQueueError('');
                            try {
                              const res = await fetch(`/api/queue/${q.id}/run`, { method: 'POST' });
                              const data = await res.json();
                              if (!res.ok) throw new Error(data.error || 'Crawl failed');
                              if (Array.isArray(data.queue)) setQueueUrls(data.queue);
                              if (data.run) onRunLogged?.(data.run, data.dataset);
                              if (data.dataset) setSelectedDsId(data.dataset.id);
                            } catch (err) { setQueueError(err instanceof Error ? err.message : 'Crawl failed'); }
                            finally { setQueueBusy(null); }
                          }}
                        >
                          <Play size={11} fill="currentColor" /> {queueBusy === q.id ? 'Crawling...' : 'Crawl'}
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => performAction(async () => {
                            const res = await apiRequest(`/api/queue/${q.id}`, { method: 'DELETE' });
                            if (res.ok) setQueueUrls(await res.json());
                          })}
                          aria-label="Delete queued URL"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'mcp' && (
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 600, marginBottom: 6 }}>AI & MCP Hub</h1>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 24 }}>Connect local MCP clients and set an estimated run budget. Team mode enforces scoped API keys and account roles.</p>
            <div className="runs-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, marginBottom: 16 }}>
              <div className="card" style={{ padding: 20, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, marginBottom: 14 }}>
                  <Coins size={16} color="#facc15" /> Local Estimated Run Budget
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 13.5, marginBottom: 10 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Daily estimated cost cap</span>
                  <span className="tabular" style={{ fontWeight: 600, color: '#fff', whiteSpace: 'nowrap' }}>${dailyCap} / day</span>
                </div>
                <input type="range" min={1} max={250} value={dailyCap} onChange={(e) => onDailyCapChange(Number(e.target.value))} style={{ width: '100%', accentColor: '#eab308' }} />
                <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10 }}>Estimates are checked against this daily local budget. This does not authorize payments.</p>
              </div>

              <div className="card" style={{ padding: 20, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                  <span style={{ fontWeight: 600 }}>Live MCP Server</span>
                  <button className="btn btn-blue btn-sm" onClick={testMcpEndpoint}>Test tools/list</button>
                </div>
                <div className="mono" style={{ fontSize: 12, color: '#a5b4fc', marginBottom: 10, overflowWrap: 'anywhere' }}>POST /api/mcp</div>
                {mcpTestOutput && (
                  <p style={{ fontSize: 11.5, background: '#050508', padding: 12, borderRadius: 8, maxHeight: 200, overflowY: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: '#4ade80', border: '1px solid var(--border)' }}>{mcpTestOutput}</p>
                )}
              </div>
            </div>

            <div className="card" style={{ padding: 20 }}><h2 style={{ fontSize: 16 }}>Local MCP access</h2><p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 10 }}>Team mode requires an active session or scoped API key for MCP. Manage keys in Team & access. Remote OAuth and separate customer workspaces are not implemented.</p></div>
          </div>
        )}

        {tab === 'team' && <TeamView />}
        {tab === 'enterprise' && <EnterpriseView onOpenDataset={(id) => { void fetch(`/api/datasets/${id}`).then(async (response) => { if (!response.ok) throw new Error('Dataset unavailable'); const dataset = await response.json(); onDatasetSaved(dataset); setSelectedDsId(id); setTab('storage'); }).catch((error) => window.alert(error.message)); }} />}
        {tab === 'proxies' && (
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 600, marginBottom: 6 }}>Proxy & Unblocker Telemetry</h1>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 24 }}>Local runner configuration. Proxy credentials do not enable proxy routing in this HTTP-only build.</p>
            <div className="grid-3" style={{ marginBottom: 18 }}>
              {[
                ['Active Proxy Mode', proxyProvider, runnerCaps?.proxyConfigured ? 'Configured' : 'Local direct', 'DATACENTER / RESIDENTIAL'],
                ['Live HTTP Crawler', 'Node fetch + Markdown', runnerCaps?.httpCrawler ? 'Active' : 'Offline', 'No Docker required'],
                ['Docker Runner', 'DOCKER_ENABLED=1', runnerCaps?.dockerAvailable ? 'Available' : 'Disabled', 'Execution not implemented']
              ].map(([name, cap, rate, meta]) => (
                <div key={name} className="card" style={{ padding: 20 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <span style={{ fontWeight: 600 }}>{name}</span>
                    <RefreshCw size={14} color="#4ade80" />
                  </div>
                  <div className="tabular" style={{ fontSize: 20, fontWeight: 600, marginBottom: 4 }}>{rate}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{cap} · {meta}</div>
                </div>
              ))}
            </div>
            <div className="card" style={{ padding: 20 }}>
              <div style={{ fontWeight: 600, marginBottom: 12 }}>System & Proxy Status</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {Object.entries(runnerCaps || {}).map(([k, v]) => (
                  <span key={k} className={`badge ${v ? 'badge-green' : 'badge-neutral'}`}>
                    {k}: {v ? 'Configured' : 'Not configured'}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'monitoring' && <MonitoringView datasets={datasets} onRunLogged={onRunLogged} onOpenDataset={(id) => { if (!datasets.some((d) => d.id === id)) { setActionMessage('Dataset unavailable; it may have been deleted.'); return; } setSelectedDsId(id); setStorageSub('datasets'); setTab('storage'); }} onSchedules={() => setTab('schedules')} />}
        {tab === 'integrations' && <IntegrationsView onRunLogged={onRunLogged} onOpenDataset={(id) => { setSelectedDsId(id); setStorageSub('datasets'); setTab('storage'); }} />}
        {tab === 'providers' && <ProvidersView onRun={onRunActor} />}
        {tab === 'schedules' && (
          <div>
            <SchedulesView schedules={schedules} onChange={onSchedulesChange} onRunLogged={onRunLogged} onOpenDataset={(datasetId) => {
              if (!datasets.some((dataset) => dataset.id === datasetId)) {
                setActionMessage('This saved dataset is unavailable. It may have been deleted.');
                return;
              }
              setActionMessage(''); setSelectedDsId(datasetId); setStorageSub('datasets'); setTab('storage');
            }} />
            {/* Interactive Outbound Webhooks Manager */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 24 }}>
              <h2 style={{ fontSize: 19, fontWeight: 600, marginBottom: 4 }}>Outbound Webhooks</h2>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 14 }}>
                Automatically send a live JSON POST notification whenever a run completes.
              </p>
              <div className="card" style={{ padding: 16, display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
                <input
                  placeholder="https://hooks.slack.com/... or https://httpbin.org/post"
                  value={newWebhookUrl}
                  onChange={(e) => setNewWebhookUrl(e.target.value)}
                  className="input mono"
                  style={{ flex: '1 1 260px', fontSize: 13 }}
                />
                <button
                  className="btn btn-white btn-sm"
                  onClick={() => performAction(async () => {
                    setWebhookError('');
                    const res = await apiRequest('/api/webhooks', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ targetUrl: newWebhookUrl.trim(), eventType: 'RUN_SUCCEEDED' })
                    });
                    const data = await res.json();
                    if (!res.ok) { setWebhookError(data.error || 'Invalid webhook URL'); return; }
                    setWebhooks(data);
                    setNewWebhookUrl('');
                  })}
                >
                  <Plus size={14} /> Add webhook
                </button>
                {webhookError && <div style={{ width: '100%', color: '#f87171', fontSize: 12.5 }}>{webhookError}</div>}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {webhooks.length === 0 ? (
                  <div className="card" style={{ padding: 16, fontSize: 13, color: 'var(--text-muted)' }}>No webhooks configured yet.</div>
                ) : webhooks.map((w) => (
                  <div key={w.id} className="card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="mono" style={{ fontSize: 12.5, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.targetUrl}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{w.eventType}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {w.lastStatus !== null && (
                        <span className={`badge ${w.lastStatus >= 200 && w.lastStatus < 300 ? 'badge-green' : 'badge-red'}`}>
                          {w.lastStatus === 0 ? 'Delivery failed' : `HTTP ${w.lastStatus}`}
                        </span>
                      )}
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => performAction(async () => {
                          const res = await apiRequest(`/api/webhooks/${w.id}`, { method: 'DELETE' });
                          if (res.ok) setWebhooks(await res.json());
                        })}
                        aria-label="Delete webhook"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      <style>{`
        @media (max-width: 1140px) {
          .runs-grid { grid-template-columns: 1fr !important; }
        }
        @media (max-width: 820px) {
          .console-shell { flex-direction: column; }
          .console-sidebar { width: 100% !important; border-right: none !important; border-bottom: 1px solid var(--border); }
        }
      `}</style>
    </div>
  );
};
