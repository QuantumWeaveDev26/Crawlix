import React, { useState, useEffect } from 'react';
import {
  Cloud, Globe, Shield, Box, Store, Users, Activity,
  Play, Plus, Trash2, Download, Upload, CheckCircle2, RefreshCw
} from 'lucide-react';

type SubTab = 'cloud' | 'browser' | 'proxies' | 'actors' | 'marketplace' | 'teams' | 'ops';

interface EnterpriseState {
  cloudJobs: Array<{ id: string; name: string; urls: string[]; concurrency: number; maxRetries: number; status: string; completedCount: number; failedCount: number; attempts: number }>;
  browserJobs: Array<{ id: string; name: string; url: string; scrollPages: number; waitForSelector: string; steps: Array<{ action: string; target: string; value?: string }>; engine: string; status: string }>;
  proxyProfiles: Array<{ id: string; name: string; group: string; country: string; rotation: string; endpoint: string; enabled: boolean }>;
  customActors: Array<{ id: string; name: string; slug: string; runtime: string; description: string; category: string; priceLabel: string; memoryMb: number; timeoutSec: number; published: boolean; isolation: string }>;
  teamMembers: Array<{ id: string; name: string; email: string; role: string; status: string; workspaceId: string }>;
  ops: { limits: { maxConcurrency: number; maxMemoryMb: number; maxPagesPerJob: number; maxRetries: number; retentionDays: number }; usage: Record<string, number>; logs: Array<{ id: string; timestamp: string; level: string; area: string; message: string }> };
}

export const EnterpriseView: React.FC = () => {
  const [sub, setSub] = useState<SubTab>('cloud');
  const [data, setData] = useState<EnterpriseState | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Forms
  const [jobName, setJobName] = useState('Multi-URL Crawl Batch');
  const [jobUrls, setJobUrls] = useState('https://example.com\nhttps://news.ycombinator.com');
  const [jobConcurrency, setJobConcurrency] = useState(2);

  const [brName, setBrName] = useState('JS Page Capture');
  const [brUrl, setBrUrl] = useState('https://example.com');
  const [brSelector, setBrSelector] = useState('h1');
  const [brScroll, setBrScroll] = useState(2);

  const [pxName, setPxName] = useState('US Residential Pool');
  const [pxGroup, setPxGroup] = useState('RESIDENTIAL');
  const [pxCountry, setPxCountry] = useState('US');
  const [pxRotation, setPxRotation] = useState('round-robin');

  const [actName, setActName] = useState('');
  const [actRuntime, setActRuntime] = useState('node22');
  const [actDesc, setActDesc] = useState('');
  const [actMemory, setActMemory] = useState(512);
  const [actCode, setActCode] = useState('export async function run(input) {\n  return [{ url: input.url, status: "ok" }];\n}');

  const [memEmail, setMemEmail] = useState('');
  const [memRole, setMemRole] = useState('developer');

  const load = async () => {
    const res = await fetch('/api/enterprise/overview');
    if (res.ok) setData(await res.json());
  };

  useEffect(() => { load(); }, []);

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(''), 3500);
  };

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  const downloadBackup = async () => {
    const res = await fetch('/api/enterprise/backup');
    if (!res.ok) return flash('Backup failed');
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crawlix-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Backup downloaded');
  };

  const tabs: Array<{ key: SubTab; label: string; icon: React.ReactNode }> = [
    { key: 'cloud', label: 'Cloud Jobs', icon: <Cloud size={14} /> },
    { key: 'browser', label: 'Browser', icon: <Globe size={14} /> },
    { key: 'proxies', label: 'Proxies', icon: <Shield size={14} /> },
    { key: 'actors', label: 'Custom Actors', icon: <Box size={14} /> },
    { key: 'marketplace', label: 'Marketplace', icon: <Store size={14} /> },
    { key: 'teams', label: 'Teams & RBAC', icon: <Users size={14} /> },
    { key: 'ops', label: 'Cloud Ops', icon: <Activity size={14} /> }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600 }}>Cloud Platform</h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Background job queues, browser automation, proxy routing, custom Actors, marketplace publishing, team roles, and backups.
          </p>
        </div>
        <button className="btn btn-outline btn-sm" onClick={load}><RefreshCw size={13} /> Refresh</button>
      </div>

      {msg && <div className="card" style={{ padding: '10px 14px', fontSize: 13, color: '#4ade80', borderColor: 'rgba(34,197,94,0.35)' }}>{msg}</div>}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {tabs.map((t) => (
          <button key={t.key} className={`btn btn-sm ${sub === t.key ? 'btn-white' : 'btn-outline'}`} onClick={() => setSub(t.key)}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {!data ? (
        <div className="card" style={{ padding: 24, color: 'var(--text-muted)' }}>Loading cloud platform state…</div>
      ) : (
        <>
          {sub === 'cloud' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 14.5 }}>New Multi-Worker Crawl Job</div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <input value={jobName} onChange={(e) => setJobName(e.target.value)} className="input" placeholder="Job name" style={{ flex: '1 1 220px' }} />
                  <input type="number" min={1} max={10} value={jobConcurrency} onChange={(e) => setJobConcurrency(Number(e.target.value))} className="input" style={{ width: 120 }} title="Worker concurrency" />
                </div>
                <textarea rows={3} value={jobUrls} onChange={(e) => setJobUrls(e.target.value)} className="input mono" placeholder="One URL per line" style={{ fontSize: 12.5 }} />
                <div>
                  <button
                    className="btn btn-white btn-sm"
                    disabled={busy}
                    onClick={() => runAction(async () => {
                      const urls = jobUrls.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
                      const res = await fetch('/api/enterprise/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: jobName, urls, concurrency: jobConcurrency, runNow: true }) });
                      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
                      flash('Cloud batch job completed');
                    })}
                  >
                    <Play size={13} fill="currentColor" /> Queue & Run Batch
                  </button>
                </div>
              </div>

              {data.cloudJobs.length === 0 ? (
                <div className="card" style={{ padding: 20, fontSize: 13, color: 'var(--text-muted)' }}>No cloud batch jobs yet.</div>
              ) : data.cloudJobs.map((j) => (
                <div key={j.id} className="card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14.5 }}>{j.name}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{j.id} · {j.urls.length} URLs · {j.concurrency} workers · {j.completedCount} ok / {j.failedCount} failed</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span className={`badge ${j.status === 'completed' ? 'badge-green' : j.status === 'failed' ? 'badge-red' : 'badge-blue'}`}>{j.status}</span>
                    <button className="btn btn-outline btn-sm" onClick={() => runAction(async () => { await fetch(`/api/enterprise/jobs/${j.id}/run`, { method: 'POST' }); flash('Job retried'); })}>Retry</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => runAction(async () => { await fetch(`/api/enterprise/jobs/${j.id}`, { method: 'DELETE' }); })}><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {sub === 'browser' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 14.5 }}>Browser Automation Flow (Playwright-Ready)</div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <input value={brName} onChange={(e) => setBrName(e.target.value)} className="input" placeholder="Flow name" style={{ flex: '1 1 180px' }} />
                  <input value={brUrl} onChange={(e) => setBrUrl(e.target.value)} className="input mono" placeholder="https://..." style={{ flex: '2 1 240px' }} />
                  <input value={brSelector} onChange={(e) => setBrSelector(e.target.value)} className="input mono" placeholder="Wait selector" style={{ width: 140 }} />
                  <input type="number" min={0} max={20} value={brScroll} onChange={(e) => setBrScroll(Number(e.target.value))} className="input" style={{ width: 90 }} title="Scroll pages" />
                </div>
                <div>
                  <button
                    className="btn btn-white btn-sm"
                    disabled={busy}
                    onClick={() => runAction(async () => {
                      const steps = [
                        { action: 'goto', target: brUrl },
                        { action: 'waitFor', target: brSelector || 'body' },
                        { action: 'scroll', target: 'window', value: `${brScroll} pages` },
                        { action: 'extract', target: 'document' }
                      ];
                      const res = await fetch('/api/enterprise/browser-jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: brName, url: brUrl, waitForSelector: brSelector, scrollPages: brScroll, steps }) });
                      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
                      flash('Browser automation flow saved');
                    })}
                  >
                    <Plus size={13} /> Save Browser Flow
                  </button>
                </div>
              </div>
              {data.browserJobs.map((b) => (
                <div key={b.id} className="card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{b.name}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{b.url} · {b.steps.length} actions · scroll {b.scrollPages}×</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <span className="badge badge-blue">{b.engine}</span>
                    <button className="btn btn-ghost btn-sm" onClick={() => runAction(async () => { await fetch(`/api/enterprise/browser-jobs/${b.id}`, { method: 'DELETE' }); })}><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {sub === 'proxies' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card" style={{ padding: 18, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <input value={pxName} onChange={(e) => setPxName(e.target.value)} className="input" placeholder="Profile name" style={{ flex: '1 1 180px' }} />
                <select value={pxGroup} onChange={(e) => setPxGroup(e.target.value)} className="input">
                  <option value="DATACENTER">DATACENTER</option>
                  <option value="RESIDENTIAL">RESIDENTIAL</option>
                  <option value="GOOGLE_SERP">GOOGLE_SERP</option>
                </select>
                <input value={pxCountry} onChange={(e) => setPxCountry(e.target.value)} className="input" placeholder="Country (US)" style={{ width: 90 }} />
                <select value={pxRotation} onChange={(e) => setPxRotation(e.target.value)} className="input">
                  <option value="round-robin">Round-robin</option>
                  <option value="sticky">Sticky session</option>
                  <option value="per-request">Per request</option>
                </select>
                <button
                  className="btn btn-white btn-sm"
                  onClick={() => runAction(async () => {
                    const res = await fetch('/api/enterprise/proxies', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: pxName, group: pxGroup, country: pxCountry, rotation: pxRotation }) });
                    if (!res.ok) throw new Error((await res.json()).error || 'Failed');
                    flash('Proxy profile added');
                  })}
                >
                  <Plus size={13} /> Add Profile
                </button>
              </div>
              {data.proxyProfiles.map((p) => (
                <div key={p.id} className="card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{p.name}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.group} · {p.country} · {p.rotation} · {p.endpoint}</div>
                  </div>
                  <button className="btn btn-ghost btn-sm" onClick={() => runAction(async () => { await fetch(`/api/enterprise/proxies/${p.id}`, { method: 'DELETE' }); })}><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
          )}

          {sub === 'actors' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 14.5 }}>Upload / Register Custom Actor</div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <input value={actName} onChange={(e) => setActName(e.target.value)} className="input" placeholder="Actor name" style={{ flex: '1 1 200px' }} />
                  <select value={actRuntime} onChange={(e) => setActRuntime(e.target.value)} className="input">
                    <option value="node22">Node.js 22</option>
                    <option value="python312">Python 3.12</option>
                    <option value="playwright">Playwright</option>
                  </select>
                  <input type="number" min={128} max={2048} value={actMemory} onChange={(e) => setActMemory(Number(e.target.value))} className="input" style={{ width: 110 }} title="RAM MB" />
                </div>
                <input value={actDesc} onChange={(e) => setActDesc(e.target.value)} className="input" placeholder="Short description" />
                <textarea rows={4} value={actCode} onChange={(e) => setActCode(e.target.value)} className="input mono" style={{ fontSize: 12 }} />
                <div>
                  <button
                    className="btn btn-white btn-sm"
                    onClick={() => runAction(async () => {
                      const res = await fetch('/api/enterprise/custom-actors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: actName, runtime: actRuntime, description: actDesc, memoryMb: actMemory, code: actCode }) });
                      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
                      setActName('');
                      setActDesc('');
                      flash('Custom Actor created');
                    })}
                  >
                    <Upload size={13} /> Save Custom Actor
                  </button>
                </div>
              </div>
              {data.customActors.map((a) => (
                <div key={a.id} className="card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{a.name} <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>({a.slug})</span></div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{a.runtime} · {a.memoryMb} MB · {a.isolation}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className={`btn btn-sm ${a.published ? 'btn-blue' : 'btn-outline'}`}
                      onClick={() => runAction(async () => {
                        await fetch(`/api/enterprise/custom-actors/${a.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ published: !a.published }) });
                        flash(a.published ? 'Unpublished from Marketplace' : 'Published to Marketplace');
                      })}
                    >
                      {a.published ? 'Published' : 'Publish'}
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => runAction(async () => { await fetch(`/api/enterprise/custom-actors/${a.id}`, { method: 'DELETE' }); })}><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {sub === 'marketplace' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>Community & team-published Actors available across your workspace.</div>
              {data.customActors.filter((a) => a.published).length === 0 ? (
                <div className="card" style={{ padding: 24, fontSize: 13.5, color: 'var(--text-muted)' }}>
                  No custom Actors published yet. Go to <strong>Custom Actors</strong> and click <strong>Publish</strong> on any Actor.
                </div>
              ) : (
                <div className="grid-2">
                  {data.customActors.filter((a) => a.published).map((a) => (
                    <div key={a.id} className="card" style={{ padding: 20 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <span style={{ fontWeight: 600, fontSize: 15 }}>{a.name}</span>
                        <span className="badge badge-green"><CheckCircle2 size={11} /> Live</span>
                      </div>
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>{a.description}</p>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{a.slug} · {a.runtime} · {a.priceLabel}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {sub === 'teams' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card" style={{ padding: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <input value={memEmail} onChange={(e) => setMemEmail(e.target.value)} className="input" placeholder="teammate@company.com" style={{ flex: '1 1 240px' }} />
                <select value={memRole} onChange={(e) => setMemRole(e.target.value)} className="input">
                  <option value="owner">Owner</option>
                  <option value="admin">Admin</option>
                  <option value="developer">Developer</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  className="btn btn-white btn-sm"
                  onClick={() => runAction(async () => {
                    const res = await fetch('/api/enterprise/team', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: memEmail, role: memRole }) });
                    if (!res.ok) throw new Error((await res.json()).error || 'Failed');
                    setMemEmail('');
                    flash('Team member invited');
                  })}
                >
                  <Plus size={13} /> Invite Member
                </button>
              </div>
              {data.teamMembers.map((m) => (
                <div key={m.id} className="card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{m.name}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{m.email} · {m.workspaceId}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span className="badge badge-blue">{m.role}</span>
                    {m.role !== 'owner' && (
                      <button className="btn btn-ghost btn-sm" onClick={() => runAction(async () => { await fetch(`/api/enterprise/team/${m.id}`, { method: 'DELETE' }); })}><Trash2 size={13} /></button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {sub === 'ops' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div className="badge badge-green">Retention: {data.ops.limits.retentionDays} days · Max {data.ops.limits.maxMemoryMb} MB RAM</div>
                <button className="btn btn-white btn-sm" onClick={downloadBackup}><Download size={13} /> Download Full Backup (JSON)</button>
              </div>
              <div className="grid-4">
                {Object.entries(data.ops.usage).map(([k, v]) => (
                  <div key={k} className="card" style={{ padding: 16 }}>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{k.replace('Count', '')}</div>
                    <div className="tabular" style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>{v}</div>
                  </div>
                ))}
              </div>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 10 }}>Central Operations Log</div>
                <div className="mono" style={{ fontSize: 12, lineHeight: 1.7, maxHeight: 260, overflowY: 'auto', color: '#d4d4d8' }}>
                  {data.ops.logs.length === 0 ? 'No events logged yet.' : data.ops.logs.map((l) => (
                    <div key={l.id}>[{l.level.toUpperCase()}] [{l.area}] {l.message}</div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
