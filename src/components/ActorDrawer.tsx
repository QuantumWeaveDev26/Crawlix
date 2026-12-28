import { useAccess } from '../access';
import { apiFetch as fetch } from '../api';
import { SourceFields, readableValue } from './SourceFields';
import React, { useState, useEffect, useRef } from 'react';
import { X, Play, Copy, Check, Download, ShieldCheck, Zap, Terminal, Table, Code2, Coins, SlidersHorizontal } from 'lucide-react';
import type { Actor, ConsoleRun } from '../data/catalog';

export interface DatasetRecord {
  id: string;
  name: string;
  actorSlug: string;
  updatedAt: string;
  provider?: string;
  provenance?: { source: string; sourceUrl?: string; fetchedAt?: string };
  items: Record<string, unknown>[];
  deduplication?: { rawCount?: number; removedCount: number; duplicateCount?: number; keyFields: string[] };
  monitoring?: { state: string; addedCount?: number; updatedCount?: number; removedCount?: number };
}

interface ActorDrawerProps {
  actor: Actor | null;
  onClose: () => void;
  onRunLogged?: (run: ConsoleRun, dataset?: DatasetRecord) => void;
}

function formatFieldLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

export const ActorDrawer: React.FC<ActorDrawerProps> = ({ actor, onClose, onRunLogged }) => {
  const access=useAccess();
  const activeRequest = useRef<AbortController | null>(null);
  const [tab, setTab] = useState<'input' | 'output' | 'mcp'>('input');
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const volume = 1;
  const [providerNote, setProviderNote] = useState('Fetching live provider capabilities…');
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [hasResult, setHasResult] = useState(false);
  const [outputRows, setOutputRows] = useState<Record<string, unknown>[]>([]);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    if (actor) {
      setProviderNote('Fetching live provider capabilities…');
      fetch('/api/providers').then((response) => response.json()).then((data) => {
        const provider = data.providers?.find((row: { id: string }) => row.id === actor.id);
        if (provider && active) setProviderNote(`${provider.source}: ${provider.capability}`);
      }).catch(() => { if (active) setProviderNote('Provider API unavailable.'); });
      setFormValues(structuredClone(actor.defaultInput));
      setOutputRows([]);
      setLogs([]);
      setHasResult(false);
      setRunning(false);
      setErrorMsg('');
      setTab('input');


    }
    return () => { active = false; activeRequest.current?.abort(); };
  }, [actor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && actor) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actor, onClose]);

  if (!actor) return null;

  const estCost = actor.costPer1k === 0 ? 0 : (actor.costPer1k * volume) / 1000;

  const handleRun = async () => {
    setErrorMsg('');
    const parsedInput = formValues;

    const controller = new AbortController();
    activeRequest.current?.abort(); activeRequest.current = controller;
    setTab('input');
    setRunning(true);
    setHasResult(false);
    setLogs([`[INFO] Starting ${actor.name}...`]);

    try {
      const res = await fetch('/api/runs', {
        signal: controller.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: actor.id,
          actorName: actor.name,
          actorSlug: actor.slug,
          input: parsedInput,
          volume,
          estCost,
          useLiveCrawl: true
        })
      });

      const data = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) { if (data.run) onRunLogged?.(data.run); throw new Error(data.error || `API returned HTTP ${res.status}`); }
      setLogs(data.run.logs || []);
      setOutputRows(data.dataset?.items || []);
      setHasResult(true);
      onRunLogged?.(data.run, data.dataset);
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Request failed';
      setLogs((prev) => [...prev, `[ERROR] Could not run (${msg}).`]);
      setErrorMsg(`Run failed: ${msg}`);
    } finally {
      if (!controller.signal.aborted) setRunning(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(outputRows, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${actor.id}-results.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = outputRows.length > 0 ? Object.keys(outputRows[0]) : [];


  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        justifyContent: 'flex-end'
      }}
      onClick={onClose}
    >
      <div
        className="drawer-enter"
        role="dialog"
        aria-modal="true"
        aria-label={actor.name}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 620,
          height: '100dvh',
          background: '#09090d',
          borderLeft: '1px solid var(--border-strong)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxSizing: 'border-box'
        }}
      >
        {/* Header */}
        <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 10,
                background: `${actor.accent}22`,
                border: `1px solid ${actor.accent}44`,
                color: actor.accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                flexShrink: 0
              }}
            >
              {actor.devInitials}
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, color: '#fff', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {actor.name}
              </h2>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {actor.slug}
              </div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close drawer" style={{ flexShrink: 0 }}>
            <X size={18} />
          </button>
        </div>

        {/* Badges */}
        <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-orange">{actor.priceLabel}</span>
          <span className="badge badge-green"><ShieldCheck size={11} /> Source-labeled results</span>
          {actor.mcpReady && <span className="badge badge-blue"><Zap size={11} /> MCP Ready</span>}

        </div>

        {/* Tabs */}
        <div style={{ padding: '0 20px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 18, overflowX: 'auto' }}>
          {([
            ['input', 'Configure & Run'],
            ['output', `Results (${outputRows.length})`],
            ['mcp', 'Connections']
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              style={{
                padding: '12px 0',
                fontSize: 13.5,
                fontWeight: 500,
                background: 'none',
                border: 'none',
                borderBottom: `2px solid ${tab === key ? '#fff' : 'transparent'}`,
                color: tab === key ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: 20, display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
          {tab === 'input' && (
            <>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{actor.description}</p>

              <p style={{ fontSize: 13 }}>Free public source. Result limits are controlled by the saved input fields below.</p>

              <SourceFields value={formValues} onChange={setFormValues} />
              {errorMsg && <p role="alert" style={{ color: '#f87171' }}>{errorMsg}</p>}
              {logs.length > 0 && (
                <div className="card" style={{ padding: 14, background: '#050508' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                    <Terminal size={13} /> Run Activity
                  </div>
                  <div className="mono" style={{ fontSize: 12, lineHeight: 1.65, color: '#d4d4d8', overflowWrap: 'anywhere' }}>
                    {logs.map((l, i) => (
                      <div key={i} style={{ color: l.includes('[SUCCESS]') ? '#4ade80' : l.includes('[ERROR]') ? '#f87171' : l.includes('[WARN]') ? '#facc15' : '#d4d4d8' }}>
                        {l}
                      </div>
                    ))}
                  </div>
                  {hasResult && (
                    <div style={{ marginTop: 12 }}>
                      <button className="btn btn-blue btn-sm" onClick={() => setTab('output')}>
                        View Results ({outputRows.length} items)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'output' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <span>Saved records</span>
                <button className="btn btn-outline btn-sm" onClick={handleDownloadJson}>
                  <Download size={13} /> Download JSON
                </button>
              </div>

              {(
                <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ background: '#111117', textAlign: 'left' }}>
                        {columns.map((c) => (
                          <th key={c} style={{ padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 500, borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>
                            {formatFieldLabel(c)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {outputRows.map((row, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                          {columns.map((c) => (
                            <td key={c} style={{ padding: '10px 12px', color: '#e4e4e7', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {readableValue(row[c])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {tab === 'mcp' && <div className="card" style={{ padding: 20 }}><h3>Local AI connection</h3><p style={{ margin: '12px 0', color: 'var(--text-secondary)' }}>Use the local endpoint in your compatible AI client. Connection instructions are available in the project documentation.</p><button className="btn btn-outline" onClick={() => handleCopy(`${window.location.origin}/api/mcp`)}>{copied ? 'Copied' : 'Copy connection address'}</button></div>}

        </div>

        <p style={{ padding: '8px 20px', fontSize: 12, color: 'var(--text-muted)' }}>{providerNote}</p>
        {/* Sticky Footer */}
        <div style={{ padding: '14px 20px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: '#050508' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Results save automatically to Storage
          </div>
          <button className="btn btn-white" onClick={handleRun} disabled={running || !access.permissions.includes('execute')}>
            <Play size={14} fill="currentColor" />
            {running ? 'Running...' : 'Run Now'}
          </button>
        </div>
      </div>
    </div>
  );
};
