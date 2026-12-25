import React, { useState, useMemo } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { ACTORS, STORE_CATEGORIES } from '../data/mockData';
import type { Actor } from '../data/mockData';
import { ActorCard } from './ActorCard';

interface StoreViewProps {
  initialQuery: string;
  onSelectActor: (actor: Actor) => void;
}

export const StoreView: React.FC<StoreViewProps> = ({ initialQuery, onSelectActor }) => {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState('All');
  const [pricingFilter, setPricingFilter] = useState('All');
  const [industryFilter, setIndustryFilter] = useState('All');
  const [outputFilter, setOutputFilter] = useState('All');
  const [developerFilter, setDeveloperFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [mcpOnly, setMcpOnly] = useState(false);

  const industries = ['All', ...Array.from(new Set(ACTORS.map((a) => a.industry)))];
  const outputs = ['All', ...Array.from(new Set(ACTORS.map((a) => a.output)))];
  const developers = ['All', ...Array.from(new Set(ACTORS.map((a) => a.developer)))];
  const types = ['All', 'AI tools', 'MCP server', 'Automation', 'Agent', 'Open source'];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ACTORS.filter((a) => {
      if (category !== 'All' && a.category !== category) return false;
      if (pricingFilter !== 'All' && a.pricingModel !== pricingFilter) return false;
      if (industryFilter !== 'All' && a.industry !== industryFilter) return false;
      if (outputFilter !== 'All' && a.output !== outputFilter) return false;
      if (developerFilter !== 'All' && a.developer !== developerFilter) return false;
      if (typeFilter !== 'All' && !a.actorType.includes(typeFilter)) return false;
      if (mcpOnly && !a.mcpReady) return false;
      if (q) {
        return (
          a.name.toLowerCase().includes(q) ||
          a.slug.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          a.domain.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [query, category, pricingFilter, industryFilter, outputFilter, developerFilter, typeFilter, mcpOnly]);

  const resetAll = () => {
    setQuery('');
    setCategory('All');
    setPricingFilter('All');
    setIndustryFilter('All');
    setOutputFilter('All');
    setDeveloperFilter('All');
    setTypeFilter('All');
    setMcpOnly(false);
  };

  const hasFilters = query || category !== 'All' || pricingFilter !== 'All' || industryFilter !== 'All' || outputFilter !== 'All' || developerFilter !== 'All' || typeFilter !== 'All' || mcpOnly;

  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container">
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 20, marginBottom: 28 }}>
          <div>
            <h1 style={{ fontSize: 'clamp(34px, 4.5vw, 52px)', fontWeight: 600, letterSpacing: '-0.03em', marginBottom: 8 }}>
              Crawlix Store
            </h1>
            <p style={{ fontSize: 15.5, color: 'var(--text-secondary)', maxWidth: 620 }}>
              {ACTORS.length} local catalog Actors with sample schemas. Results use free public endpoints with explicit source and capability limits.
            </p>
          </div>
        </div>

        {/* Search */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 18 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={17} color="var(--text-muted)" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Actors by name, domain (e.g. tiktok.com), or use case..."
              className="input"
              style={{ width: '100%', paddingLeft: 42, height: 44, borderRadius: 10 }}
            />
          </div>
          {hasFilters && (
            <button className="btn btn-outline btn-sm" onClick={resetAll} style={{ height: 44 }}>
              <X size={14} /> Clear
            </button>
          )}
        </div>

        {/* Category Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
          {STORE_CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`btn btn-sm ${category === c ? 'btn-white' : 'btn-outline'}`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Facet Filters */}
        <div className="card" style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 500 }}>
            <SlidersHorizontal size={14} /> Filters
          </span>
          <select value={pricingFilter} onChange={(e) => setPricingFilter(e.target.value)} className="input" style={{ padding: '6px 10px', fontSize: 13 }}>
            <option value="All">All pricing</option>
            <option value="Pay per event">Pay per event</option>
            <option value="Pay per usage">Pay per usage</option>
            <option value="Event + usage">Event + usage</option>
            <option value="Open source">Open source</option>
          </select>
          <select value={industryFilter} onChange={(e) => setIndustryFilter(e.target.value)} className="input" style={{ padding: '6px 10px', fontSize: 13 }}>
            {industries.map((i) => <option key={i} value={i}>{i === 'All' ? 'All industries' : i}</option>)}
          </select>
          <select value={outputFilter} onChange={(e) => setOutputFilter(e.target.value)} className="input" style={{ padding: '6px 10px', fontSize: 13 }}>
            {outputs.map((o) => <option key={o} value={o}>{o === 'All' ? 'All outputs' : o}</option>)}
          </select>
          <select value={developerFilter} onChange={(e) => setDeveloperFilter(e.target.value)} className="input" style={{ padding: '6px 10px', fontSize: 13 }}>
            {developers.map((d) => <option key={d} value={d}>{d === 'All' ? 'All developers' : d}</option>)}
          </select>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="input" style={{ padding: '6px 10px', fontSize: 13 }}>
            {types.map((t) => <option key={t} value={t}>{t === 'All' ? 'All Actor types' : t}</option>)}
          </select>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer', marginLeft: 'auto' }}>
            <input type="checkbox" checked={mcpOnly} onChange={(e) => setMcpOnly(e.target.checked)} style={{ accentColor: '#3b82f6' }} />
            MCP Ready only
          </label>
        </div>

        {/* Results */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }} className="tabular">
            Showing <strong style={{ color: '#fff' }}>{filtered.length}</strong> of {ACTORS.length} featured catalog Actors
          </div>
          <span className="badge badge-blue">Open an Actor to configure a live run</span>
        </div>

        {filtered.length === 0 ? (
          <div className="card" style={{ padding: 48, textAlign: 'center' }}>
            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>No Actors match your filters</div>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)', marginBottom: 16 }}>Try clearing your search term or switching category.</p>
            <button className="btn btn-white btn-sm" onClick={resetAll}>Reset filters</button>
          </div>
        ) : (
          <div className="grid-3">
            {filtered.map((a) => (
              <ActorCard key={a.id} actor={a} onSelect={onSelectActor} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
