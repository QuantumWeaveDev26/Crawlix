import { apiFetch as fetch } from '../api';
import React, { useState, useEffect } from 'react';
import { BookOpen, Terminal, Zap, ShieldCheck, Copy, Check, Activity } from 'lucide-react';
import type { RouteKey } from '../data/catalog';

export const DocsLegalView: React.FC<{ mode: 'docs' | 'legal'; onNavigate: (r: RouteKey, section?: string) => void }> = ({ mode, onNavigate }) => {
  const [copied, setCopied] = useState(false);
  type HubTab = 'docs' | 'blog' | 'changelog' | 'status';
  const readHubTab = (): HubTab => { const value = new URLSearchParams(window.location.hash.split('?')[1] || '').get('tab') as HubTab; return ['docs', 'blog', 'changelog', 'status'].includes(value) ? value : 'docs'; };
  const [hubTab, setHubTab] = useState<HubTab>(readHubTab);
  useEffect(() => { const sync = () => setHubTab(readHubTab()); window.addEventListener('hashchange', sync); return () => window.removeEventListener('hashchange', sync); }, []);

  const [health, setHealth] = useState<boolean | null>(null);
  useEffect(() => {
    if (hubTab !== 'status') return;
    let active = true;
    fetch('/api/health').then((r) => { if (active) setHealth(r.ok); }).catch(() => { if (active) setHealth(false); });
    return () => { active = false; };
  }, [hubTab]);

  if (mode === 'legal') {
    return (
      <div style={{ padding: '56px 0 88px' }}>
        <div className="container" style={{ maxWidth: 780 }}>
          <h1 style={{ fontSize: 36, fontWeight: 700, marginBottom: 10 }}>Legal & Compliance</h1>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 32 }}>Last updated: December 2026</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="card" style={{ padding: 24 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Terms of Use</h2>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                You are responsible for ensuring your data extraction workflows comply with applicable laws, robots.txt policies, and target website terms. Automated abuse, unauthorized access, and unlawful collection of personal data are prohibited.
              </p>
            </div>
            <div className="card" style={{ padding: 24 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Privacy Policy</h2>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                Passwords use salted hashing. This local build uses shared workspace storage; account sign-in does not create separate workspaces. Public-source requests are sent to their providers, and TikTok may use the disclosed free relay.
              </p>
            </div>
            <div className="card" style={{ padding: 24 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Cookie Policy</h2>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                Crawlix uses only essential local storage to keep your workspace session active. No third-party advertising trackers are loaded.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '56px 0 88px' }}>
      <div className="container" style={{ maxWidth: 880 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
          {([
            ['docs', 'Documentation'],
            ['blog', 'Guides'],
            ['changelog', 'Changelog'],
            ['status', 'System Status']
          ] as const).map(([key, label]) => (
            <button key={key} className={`btn btn-sm ${hubTab === key ? 'btn-white' : 'btn-outline'}`} onClick={() => onNavigate('docs', key)}>
              {label}
            </button>
          ))}
        </div>

        {hubTab === 'docs' && (
          <>
            <h1 style={{ fontSize: 38, fontWeight: 700, marginBottom: 10 }}>Crawlix Documentation</h1>
            <p style={{ fontSize: 16, color: 'var(--text-secondary)', marginBottom: 28 }}>
              Quickstart guide for running Actors, webhooks, live engines, and connecting AI agents over MCP.
            </p>
            <div className="grid-3" style={{ marginBottom: 24 }}>
              <div className="card" style={{ padding: 20 }}>
                <BookOpen size={18} color="#ff7a3d" style={{ marginBottom: 10 }} />
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Live Crawlers</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Full Markdown, plain text, metadata, headings, and resolved links.</div>
              </div>
              <div className="card" style={{ padding: 20 }}>
                <Zap size={18} color="#6366f1" style={{ marginBottom: 10 }} />
                <div style={{ fontWeight: 600, marginBottom: 4 }}>MCP & Webhooks</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>JSON-RPC 2.0 at <span className="mono">/api/mcp</span> and outbound <span className="mono">/api/webhooks</span>.</div>
              </div>
              <div className="card" style={{ padding: 20 }}>
                <ShieldCheck size={18} color="#22c55e" style={{ marginBottom: 10 }} />
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Storage implementation</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Reference <span className="mono">schema.sql</span> is included. The running app uses local JSON storage; Postgres is not connected.</div>
              </div>
            </div>
            <div className="card" style={{ padding: 24, marginBottom: 24 }}><h2>Run your first crawl</h2><ol style={{ paddingLeft: 20, lineHeight: 2 }}><li>Open Sources and choose Website Content Crawler.</li><li>Enter a public website address and choose the page limit.</li><li>Select Run Now, then view the results in Storage.</li><li>Download a spreadsheet or save a task to monitor changes.</li></ol></div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn btn-white" onClick={() => onNavigate('console')}>Open Console 2.0</button>
              <button className="btn btn-outline" onClick={() => onNavigate('store')}>Browse Store</button><button className="btn btn-outline" onClick={() => onNavigate('console', 'enterprise')}>Open Automation Lab</button>
            </div>
          </>
        )}

        {hubTab === 'blog' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h1 style={{ fontSize: 34, fontWeight: 700, marginBottom: 8 }}>Workflow guides</h1>
            {[
              ['Collect public data', 'Choose a source, enter its URL or search settings, then run it. Open the saved results in Storage.'],
              ['Monitor changes', 'Save a task with identity fields and a minimum record count. Its first successful run creates the baseline for later comparisons.'],
              ['Schedule and export', 'Create a schedule, choose its frequency and enable it. Keep the local server running. Download saved or filtered records from Storage.']
            ].map(([title, body]) => (
              <div key={title} className="card" style={{ padding: 22 }}>
                <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 6 }}>{title}</h2>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{body}</p>
              </div>
            ))}
          </div>
        )}

        {hubTab === 'changelog' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h1 style={{ fontSize: 34, fontWeight: 700, marginBottom: 8 }}>Changelog</h1>
            {[
              ['Monitoring release', 'Saved tasks, deduplication, comparisons and persistent in-app change, quality and failure alerts.'],
              ['Public integrations', 'Public GitHub and Google Sheets imports, automatic scheduling, real SDK verification and filtered CSV/JSON downloads.'],
              ['Local foundation', 'HTTP API, persistent datasets, key-value store, request queue and local account sessions.']
            ].map(([ver, notes]) => (
              <div key={ver} className="card" style={{ padding: 20 }}>
                <span className="badge badge-blue" style={{ marginBottom: 8 }}>{ver}</span>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{notes}</p>
              </div>
            ))}
          </div>
        )}

        {hubTab === 'status' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h1 style={{ fontSize: 34, fontWeight: 700, marginBottom: 8 }}>System Status</h1>
            {[
              ['Live HTTP Crawl Engine', 'External target dependent'],
              ['OpenStreetMap Places Engine', 'External service not checked'],
              ['Web Search & RAG Engine', 'External service not checked'],
              ['MCP JSON-RPC 2.0 Server', health === null ? 'Checking API...' : health ? 'API reachable' : 'API unavailable'],
              ['Auth & Storage API', health === null ? 'Checking API...' : health ? 'API reachable' : 'API unavailable']
            ].map(([name, state]) => (
              <div key={name} className="card" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
                  <Activity size={15} color="#22c55e" /> {name}
                </span>
                <span className={`badge ${state === 'API reachable' ? 'badge-green' : 'badge-neutral'}`}>{state}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
