import { apiFetch as fetch } from '../api';
import { useEffect, useState } from 'react';
import { ACTORS } from '../data/catalog';
import type { Actor } from '../data/catalog';

export function ProvidersView({ onRun }: { onRun: (actor: Actor) => void }) {
  const [providers, setProviders] = useState<{ id: string; source: string; capability: string }[]>([]);
  const [error, setError] = useState('');
  useEffect(() => { fetch('/api/providers').then(async (response) => { if (!response.ok) throw new Error('Provider API unavailable'); setProviders((await response.json()).providers); }).catch((reason) => setError(reason.message)); }, []);
  return <section><h1 style={{ fontSize: 24 }}>Live public sources</h1><p style={{ margin: '10px 0 22px', color: 'var(--text-secondary)', fontSize: 13 }}>Free public endpoints only. Every result records its source. Access restrictions, deleted content and empty searches are reported honestly. No paid accounts, media downloads or sample fallback are used.</p>
    {error && <p role="alert">{error}</p>}
    <div className="grid-2">{providers.map((provider) => <article key={provider.id} className="card" style={{ padding: 20 }}><h2 style={{ fontSize: 16 }}>{ACTORS.find((actor) => actor.id === provider.id)?.name || provider.id}</h2><p style={{ fontSize: 13, color: '#60a5fa', marginTop: 8 }}>{provider.source}</p><p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '10px 0 16px' }}>{provider.capability}</p><button className="btn btn-white btn-sm" onClick={() => { const actor = ACTORS.find((row) => row.id === provider.id); if (actor) onRun(actor); }}>Configure live run</button></article>)}</div>
  </section>;
}
