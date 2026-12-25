import React, { useState, useEffect } from 'react';
import { X, Play, Copy, Check, Download, ShieldCheck, Zap, Terminal, Table, Code2, Coins, SlidersHorizontal } from 'lucide-react';
import type { Actor, ConsoleRun } from '../data/mockData';

export interface DatasetRecord {
  id: string;
  name: string;
  actorSlug: string;
  updatedAt: string;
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
  const [tab, setTab] = useState<'input' | 'output' | 'mcp'>('input');
  const [inputMode, setInputMode] = useState<'form' | 'json'>('form');
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [fieldDrafts, setFieldDrafts] = useState<Record<string, string>>({});
  const [inputJson, setInputJson] = useState('');
  const [volume, setVolume] = useState(1000);
  const [providerNote, setProviderNote] = useState('Fetching live provider capabilities…');
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [hasResult, setHasResult] = useState(false);
  const [outputRows, setOutputRows] = useState<Record<string, unknown>[]>([]);
  const [outputMode, setOutputMode] = useState<'table' | 'json'>('table');
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (actor) {
      setProviderNote('Fetching live provider capabilities…');
      fetch('/api/providers').then((response) => response.json()).then((data) => {
        const provider = data.providers?.find((row: { id: string }) => row.id === actor.id);
        if (provider) setProviderNote(`${provider.source}: ${provider.capability}`);
      }).catch(() => setProviderNote('Provider API unavailable.'));
      setFormValues(structuredClone(actor.sampleInput));
      setFieldDrafts({});
      setInputJson(JSON.stringify(actor.sampleInput, null, 2));
      setOutputRows([]);
      setLogs([]);
      setHasResult(false);
      setRunning(false);
      setErrorMsg('');
      setTab('input');
      setInputMode('form');
      setVolume(1000);

    }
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

  const updateFormField = (key: string, value: unknown) => {
    setFormValues((prev) => {
      const next = { ...prev, [key]: value };
      setInputJson(JSON.stringify(next, null, 2));
      return next;
    });
  };

  const handleRun = async () => {
    setErrorMsg('');
    let parsedInput: Record<string, unknown> = formValues;
    if (inputMode === 'json') {
      try {
        parsedInput = JSON.parse(inputJson || '{}');
        if (!parsedInput || typeof parsedInput !== 'object' || Array.isArray(parsedInput)) {
          setErrorMsg('Actor input must be a JSON object.');
          return;
        }
        setFormValues(parsedInput);
      } catch {
        setErrorMsg('Please fix the JSON syntax before running.');
        return;
      }
    }

    setTab('input');
    setRunning(true);
    setHasResult(false);
    setLogs([`[INFO] Starting ${actor.name}...`]);

    try {
      const res = await fetch('/api/runs', {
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
      if (!res.ok) { if (data.run) onRunLogged?.(data.run); throw new Error(data.error || `API returned HTTP ${res.status}`); }
      setLogs(data.run.logs || []);
      setOutputRows(data.dataset?.items || []);
      setHasResult(true);
      onRunLogged?.(data.run, data.dataset);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      setLogs((prev) => [...prev, `[ERROR] Could not run (${msg}).`]);
      setErrorMsg(`Run failed: ${msg}`);
    } finally {
      setRunning(false);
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

  let apiInput: Record<string, unknown> | null = formValues;
  if (inputMode === 'json') {
    try {
      const parsed = JSON.parse(inputJson);
      apiInput = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch { apiInput = null; }
  }
  const apiBody = apiInput ? JSON.stringify({ actorId: actor.id, actorSlug: actor.slug, input: apiInput, useLiveCrawl: true }).replace(/'/g, "'\"'\"'") : null;
  const columns = outputRows.length > 0 ? Object.keys(outputRows[0]) : [];
  const mcpSnippet = `{
  "mcpServers": {
    "Crawlix-2": {
      "url": "${window.location.origin}/api/mcp"
    }
  }
}`;

  const renderFriendlyField = (key: string, value: unknown) => {
    const label = formatFieldLabel(key);

    if (typeof value === 'boolean') {
      return (
        <label
          key={key}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 14px',
            borderRadius: 10,
            background: '#0d0d13',
            border: '1px solid var(--border)',
            cursor: 'pointer'
          }}
        >
          <span style={{ fontSize: 13.5, fontWeight: 500, color: '#f4f4f5' }}>{label}</span>
          <input
            type="checkbox"
            checked={value}
            onChange={(e) => updateFormField(key, e.target.checked)}
            style={{ width: 18, height: 18, accentColor: '#ff7a3d', cursor: 'pointer' }}
          />
        </label>
      );
    }

    if (typeof value === 'number') {
      return (
        <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: '#e4e4e7' }}>{label}</label>
          <input
            type="number"
            value={value}
            onChange={(e) => updateFormField(key, Number(e.target.value))}
            className="input"
            style={{ width: '100%' }}
          />
        </div>
      );
    }

    if (Array.isArray(value)) {
      const displayText = value
        .map((item) => (typeof item === 'object' && item !== null && 'url' in item ? String((item as { url: unknown }).url) : String(item)))
        .join(', ');
      return (
        <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: '#e4e4e7' }}>
            {label} <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 400 }}>(comma-separated)</span>
          </label>
          <input
            type="text"
            value={fieldDrafts[key] ?? displayText}
            onChange={(e) => {
              setFieldDrafts((prev) => ({ ...prev, [key]: e.target.value }));
              const parts = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
              const isUrlObjectList = value.length > 0 && typeof value[0] === 'object' && value[0] !== null && 'url' in value[0];
              updateFormField(key, isUrlObjectList ? parts.map((u) => ({ url: u })) : parts);
            }}
            className="input"
            style={{ width: '100%' }}
          />
        </div>
      );
    }

    return (
      <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label style={{ fontSize: 13, fontWeight: 500, color: '#e4e4e7' }}>{label}</label>
        <input
          type="text"
          value={String(value ?? '')}
          onChange={(e) => updateFormField(key, e.target.value)}
          className="input"
          style={{ width: '100%' }}
        />
      </div>
    );
  };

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
            ['mcp', 'API & MCP']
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

              {/* Cost Slider Card (never clips horizontally) */}
              <div className="card" style={{ padding: 16, width: '100%', minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: '#fff' }}>Estimated Cost</span>
                  <span className="tabular" style={{ fontSize: 18, fontWeight: 700, color: '#ff7a3d', whiteSpace: 'nowrap' }}>
                    {estCost === 0 ? 'Free' : `$${estCost.toFixed(2)}`}
                  </span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={25000}
                  step={100}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  style={{ width: '100%', display: 'block', accentColor: '#ff7a3d' }}
                />
                <div
                  className="tabular"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6, flexWrap: 'wrap' }}
                >
                  <span>100</span>
                  <span style={{ color: '#e4e4e7', fontWeight: 500 }}>Target: {volume.toLocaleString()} items</span>
                  <span>25,000</span>
                </div>
              </div>

              {/* Simple Form vs Developer JSON Toggle */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <SlidersHorizontal size={14} color="#a5b4fc" /> Settings
                  </span>
                  <div style={{ display: 'flex', gap: 4, background: '#0e0e14', padding: 3, borderRadius: 8, border: '1px solid var(--border)' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${inputMode === 'form' ? 'btn-white' : 'btn-ghost'}`}
                      style={{ padding: '4px 10px', fontSize: 12, borderRadius: 6 }}
                      onClick={() => {
                        try { const parsed = JSON.parse(inputJson || '{}');
                          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Actor input must be a JSON object.');
                          setFormValues(parsed); setFieldDrafts({}); setInputMode('form'); setErrorMsg('');
                        } catch { setErrorMsg('Enter a valid JSON object before switching to Simple Form.'); }
                      }}
                    >
                      Simple Form
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${inputMode === 'json' ? 'btn-white' : 'btn-ghost'}`}
                      style={{ padding: '4px 10px', fontSize: 12, borderRadius: 6 }}
                      onClick={() => setInputMode('json')}
                    >
                      Advanced JSON
                    </button>
                  </div>
                </div>

                {inputMode === 'form' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {Object.entries(formValues).map(([k, v]) => renderFriendlyField(k, v))}
                  </div>
                ) : (
                  <textarea
                    value={inputJson}
                    onChange={(e) => setInputJson(e.target.value)}
                    rows={9}
                    className="input mono"
                    style={{ width: '100%', minHeight: 200, fontSize: 12.5, lineHeight: 1.55, resize: 'vertical' }}
                  />
                )}
                {errorMsg && <div style={{ color: '#f87171', fontSize: 12.5 }}>{errorMsg}</div>}
              </div>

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
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className={`btn btn-sm ${outputMode === 'table' ? 'btn-white' : 'btn-outline'}`} onClick={() => setOutputMode('table')}>
                    <Table size={13} /> Table
                  </button>
                  <button className={`btn btn-sm ${outputMode === 'json' ? 'btn-white' : 'btn-outline'}`} onClick={() => setOutputMode('json')}>
                    <Code2 size={13} /> JSON
                  </button>
                </div>
                <button className="btn btn-outline btn-sm" onClick={handleDownloadJson}>
                  <Download size={13} /> Download JSON
                </button>
              </div>

              {outputMode === 'table' ? (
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
                              {typeof row[c] === 'object' && row[c] !== null ? JSON.stringify(row[c]) : String(row[c] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <pre className="card mono" style={{ padding: 16, fontSize: 12, lineHeight: 1.55, overflowX: 'auto', background: '#050508', color: '#e4e4e7' }}>
                  {JSON.stringify(outputRows, null, 2)}
                </pre>
              )}
            </>
          )}

          {tab === 'mcp' && (
            <>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>Connect to AI Clients (MCP)</span>
                  <button className="btn btn-outline btn-sm" onClick={() => handleCopy(mcpSnippet)}>
                    {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="card mono" style={{ padding: 16, fontSize: 12.5, lineHeight: 1.55, overflowX: 'auto', background: '#050508', color: '#a5b4fc' }}>
                  {mcpSnippet}
                </pre>
              </div>
              <div>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 8 }}>REST API Trigger</span>
                <pre className="card mono" style={{ padding: 16, fontSize: 12, lineHeight: 1.55, overflowX: 'auto', background: '#050508', color: '#d4d4d8' }}>
{apiBody ? `curl -X POST "${window.location.origin}/api/runs" \\
  -H "Content-Type: application/json" \\
  -d '${apiBody}'` : 'Enter a valid JSON object in Configure & Run to generate the API request.'}
                </pre>
              </div>
            </>
          )}
        </div>

        <p style={{ padding: '8px 20px', fontSize: 12, color: 'var(--text-muted)' }}>{providerNote}</p>
        {/* Sticky Footer */}
        <div style={{ padding: '14px 20px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: '#050508' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Results save automatically to Storage
          </div>
          <button className="btn btn-white" onClick={handleRun} disabled={running}>
            <Play size={14} fill="currentColor" />
            {running ? 'Running...' : 'Run Now'}
          </button>
        </div>
      </div>
    </div>
  );
};
