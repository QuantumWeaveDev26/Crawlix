import React, { useState, useEffect } from 'react';
import {
  ArrowRight, Search, Copy, Check, Play, Sparkles, ShieldCheck, Globe, Code2,
  Database, Activity, Layers, Terminal, Download, Lock, Award
} from 'lucide-react';
import { ACTORS, MCP_CLIENTS, DEV_PLATFORM_TABS } from '../data/mockData';
import type { Actor, RouteKey, ConsoleRun } from '../data/mockData';
import type { DatasetRecord } from './ActorDrawer';
import { ActorCard } from './ActorCard';

interface HomeViewProps {
  onSelectActor: (actor: Actor) => void;
  onNavigate: (r: RouteKey, section?: string) => void;
  onOpenAi: () => void;
  onSearchStore: (query: string) => void;
  onRunLogged: (run: ConsoleRun, dataset?: DatasetRecord) => void;
}

const SAMPLE_PROMPTS = [
  'Extract products from Amazon',
  'Get latest Facebook posts',
  'Scrape Google Maps leads in Austin',
  'Crawl documentation into Markdown for RAG'
];

const ECOSYSTEM = ['Crawlee', 'LlamaIndex', 'LangChain', 'Playwright', 'Puppeteer', 'Cheerio', 'Selenium', 'Scrapy', 'BeautifulSoup'];
const INTEGRATIONS = ['Zapier', 'GitHub', 'Google Sheets', 'Claude', 'Webhooks', 'n8n', 'MCP clients', 'Google Drive', 'Slack'];

export const HomeView: React.FC<HomeViewProps> = ({ onSelectActor, onNavigate, onOpenAi, onSearchStore, onRunLogged }) => {
  const [actorCount] = useState(ACTORS.length);
  const [searchText, setSearchText] = useState('');
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [mcpClientIdx, setMcpClientIdx] = useState(0);
  const [mcpStep, setMcpStep] = useState(1);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [devTabIdx, setDevTabIdx] = useState(0);
  const [lang, setLang] = useState<'js' | 'py'>('js');
  const [quickUrl, setQuickUrl] = useState('https://example.com');
  const [quickRunning, setQuickRunning] = useState(false);
  const [quickResult, setQuickResult] = useState<{ title: string; status: number; wordCount: number; linksFound: number; durationMs: number } | null>(null);
  const [quickError, setQuickError] = useState('');

  const runQuickCrawl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickUrl.trim()) return;
    setQuickRunning(true);
    setQuickError('');
    setQuickResult(null);
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: 'website-content-crawler',
          actorName: 'Website Content Crawler',
          actorSlug: 'Crawlix/website-content-crawler',
          input: { startUrls: [{ url: quickUrl.trim() }] },
          volume: 1,
          estCost: 0,
          useLiveCrawl: true
        })
      });
      const data = await res.json();
      const first = data?.dataset?.items?.[0];
      if (!res.ok || !first) throw new Error(data.error || 'Could not crawl URL');
      onRunLogged(data.run, data.dataset);
      setQuickResult({
        title: String(first.title || 'Untitled'),
        status: Number(first.status || 200),
        wordCount: Number(first.wordCount || 0),
        linksFound: Number(first.linksFound || 0),
        durationMs: Number(first.durationMs || 0)
      });
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Crawl failed');
    } finally {
      setQuickRunning(false);
    }
  };

  useEffect(() => {
    const p = setInterval(() => setPlaceholderIdx((i) => (i + 1) % SAMPLE_PROMPTS.length), 3200);
    return () => clearInterval(p);
  }, []);

  const featured = ACTORS.filter((a) => a.featured);
  const activeClient = MCP_CLIENTS[mcpClientIdx];
  const activeDevTab = DEV_PLATFORM_TABS[devTabIdx];

  const copySnippet = () => {
    navigator.clipboard.writeText(activeClient.snippet.replaceAll('https://mcp.crawlix.dev', `${window.location.origin}/api/mcp`));
    setCopiedMcp(true);
    setTimeout(() => setCopiedMcp(false), 1500);
  };

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchStore(searchText.trim());
    onNavigate('store');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div>
      {/* 1. Signature Asymmetric Hero + Live Crawl Workbench */}
      <section className="dot-matrix" style={{ padding: '64px 0 72px', position: 'relative' }}>
        <div className="container">
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(300px, 0.85fr)', gap: 36, alignItems: 'center', marginBottom: 56 }} className="hero-split">
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left' }}>
              <button
                onClick={onOpenAi}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '5px 14px 5px 5px',
                  borderRadius: 999,
                  background: 'rgba(99,102,241,0.1)',
                  border: '1px solid rgba(99,102,241,0.32)',
                  color: '#e4e4e7',
                  fontSize: 12.5,
                  cursor: 'pointer',
                  marginBottom: 24
                }}
              >
                <span className="badge badge-blue">2.0 Live</span>
                <span>Ask AI to discover, execute & chain Actors</span>
                <ArrowRight size={13} color="#a5b4fc" />
              </button>

              <h1
                style={{
                  fontSize: 'clamp(40px, 5.2vw, 68px)',
                  fontWeight: 700,
                  letterSpacing: '-0.035em',
                  lineHeight: 1.03,
                  marginBottom: 18
                }}
              >
                Web data, engineered for{' '}
                <span style={{ color: 'var(--accent-orange)' }}>autonomous agents.</span>
              </h1>

              <p style={{ fontSize: 16.5, color: 'var(--text-secondary)', maxWidth: 540, lineHeight: 1.62, marginBottom: 28 }}>
                Explore <strong style={{ color: '#fff' }} className="tabular">{actorCount.toLocaleString()}</strong> tools with transparent pricing, real-time MCP wiring, visual DAG pipelines, and persistent storage.
              </p>

              <form
                onSubmit={handleHeroSearch}
                style={{
                  width: '100%',
                  maxWidth: 540,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: '#0b0b12',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 12,
                  padding: '6px 6px 6px 14px',
                  marginBottom: 16
                }}
              >
                <Search size={17} color="var(--text-muted)" />
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={SAMPLE_PROMPTS[placeholderIdx]}
                  style={{ flex: 1, background: 'none', border: 'none', outline: 'none', fontSize: 14.5, color: '#fff', minWidth: 0 }}
                />
                <button type="submit" className="btn btn-white btn-sm" style={{ borderRadius: 8, padding: '8px 16px' }}>
                  Search Store
                </button>
              </form>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn btn-blue btn-sm" onClick={() => onNavigate('console')}>
                  <Terminal size={14} />
                  Open Console 2.0
                </button>
                <button className="btn btn-outline btn-sm" onClick={onOpenAi}>
                  <Sparkles size={14} color="#ff7a3d" />
                  Try AI Studio ⌘K
                </button>
              </div>
            </div>

            {/* Signature Live HTTP Crawl Workbench */}
            <div className="card" style={{ padding: 22, background: 'rgba(11,11,16,0.92)', borderColor: 'rgba(99,102,241,0.28)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <span className="pulse-dot" style={{ width: 8, height: 8, borderRadius: 999, background: '#22c55e', display: 'inline-block' }} />
                  Live Crawl Sandbox
                </span>
                <span className="mono" style={{ fontSize: 11, color: '#a5b4fc' }}>POST /api/runs</span>
              </div>

              <form onSubmit={runQuickCrawl} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <input
                  value={quickUrl}
                  onChange={(e) => setQuickUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="input mono"
                  style={{ flex: 1, fontSize: 12.5, background: '#050508' }}
                />
                <button type="submit" className="btn btn-white btn-sm" disabled={quickRunning} style={{ borderRadius: 8 }}>
                  <Play size={12} fill="currentColor" /> {quickRunning ? 'Crawling...' : 'Run'}
                </button>
              </form>

              <div style={{ background: '#050508', border: '1px solid var(--border)', borderRadius: 10, padding: 14, minHeight: 132, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10 }}>
                {quickError ? (
                  <div style={{ color: '#f87171', fontSize: 13 }}>{quickError}</div>
                ) : quickResult ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 600, fontSize: 14.5, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {quickResult.title}
                      </span>
                      <span className="badge badge-green">{quickResult.status} OK</span>
                    </div>
                    <div className="tabular" style={{ display: 'flex', gap: 16, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      <span>{quickResult.wordCount} words</span>
                      <span>{quickResult.linksFound} links</span>
                      <span>{quickResult.durationMs}ms</span>
                    </div>
                    <button
                      className="btn btn-outline btn-sm"
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() => onNavigate('console')}
                    >
                      View saved result <ArrowRight size={13} />
                    </button>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 13.5, fontWeight: 500, color: '#e4e4e7' }}>Try a live website extraction</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      Paste any public URL and click Run to extract its title, word count, and links.
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 2x3 Featured Actors */}
          <div style={{ width: '100%', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
              <h2 style={{ fontSize: 20, fontWeight: 600 }}>Featured Marketplace Actors</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('store')}>
                Browse all tools <ArrowRight size={14} />
              </button>
            </div>
            <div className="grid-3">
              {featured.map((actor) => (
                <ActorCard key={actor.id} actor={actor} onSelect={onSelectActor} />
              ))}
            </div>
          </div>
        </div>
        <style>{`
          @media (max-width: 960px) {
            .hero-split { grid-template-columns: 1fr !important; }
          }
        `}</style>
      </section>

      {/* 3. Interactive MCP Demo */}
      <section className="section">
        <div className="container">
          <div style={{ textAlign: 'center', maxWidth: 680, margin: '0 auto 36px' }}>
            <h2 className="section-title" style={{ marginBottom: 12 }}>Connect Crawlix to the AI you use</h2>
            <p className="section-subtitle" style={{ margin: '0 auto' }}>
              Local MCP endpoint: <span className="mono" style={{ color: '#fff' }}>{window.location.origin}/api/mcp</span>. Remote OAuth is not configured locally.
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 28 }}>
            {MCP_CLIENTS.map((c, idx) => (
              <button
                key={c.id}
                onClick={() => setMcpClientIdx(idx)}
                className={`btn btn-sm ${mcpClientIdx === idx ? 'btn-white' : 'btn-outline'}`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="card" style={{ padding: 28 }}>
            <div className="grid-2" style={{ gap: 28, alignItems: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {[
                  [1, 'Add Crawlix', 'Use the local HTTP MCP endpoint in a compatible client'],
                  [2, 'Connect', 'Keep the local server running; remote OAuth is unavailable'],
                  [3, 'Turn it on', 'Discover public providers and run supported tools']
                ].map(([num, title, desc]) => (
                  <button
                    key={title}
                    onClick={() => setMcpStep(num as number)}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 12,
                      padding: 14,
                      borderRadius: 10,
                      textAlign: 'left',
                      cursor: 'pointer',
                      background: mcpStep === num ? 'rgba(59,130,246,0.1)' : 'transparent',
                      border: `1px solid ${mcpStep === num ? 'rgba(59,130,246,0.35)' : 'var(--border)'}`
                    }}
                  >
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 999,
                        background: mcpStep === num ? 'var(--accent-blue)' : 'var(--bg-subtle)',
                        color: '#fff',
                        fontSize: 12,
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      {num}
                    </span>
                    <span>
                      <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: '#fff' }}>{title}</span>
                      <span style={{ display: 'block', fontSize: 12.5, color: 'var(--text-secondary)' }}>{desc}</span>
                    </span>
                  </button>
                ))}
              </div>

              <div className="card" style={{ padding: 20, background: '#050507' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>{activeClient.configTitle}</span>
                  <button className="btn btn-outline btn-sm" onClick={copySnippet}>
                    {copiedMcp ? <Check size={13} /> : <Copy size={13} />} {copiedMcp ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="mono" style={{ fontSize: 12.5, lineHeight: 1.6, color: '#93c5fd', overflowX: 'auto', padding: '12px 0' }}>
                  {activeClient.snippet.replaceAll('https://mcp.crawlix.dev', `${window.location.origin}/api/mcp`)}
                </pre>
                <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 8, marginBottom: 16 }}>{activeClient.note}</p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="btn btn-white btn-sm" onClick={() => onNavigate('console', 'mcp')}>Open local MCP setup</button>
                  {activeClient.secondaryCta && (
                    <button className="btn btn-outline btn-sm" onClick={() => onNavigate('docs')}>View local documentation</button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. 3-Column Entry Path */}
      <section className="section">
        <div className="container">
          <h2 className="section-title" style={{ marginBottom: 32, textAlign: 'center' }}>Find an Actor or build your own</h2>
          <div className="grid-3">
            {[
              { icon: <Layers size={20} color="#ff6b2b" />, title: 'Thousands of pre-built Actors', body: 'Browse 159,810+ battle-tested scrapers and AI tools with transparent pricing and live reliability metrics.', cta: 'Visit Crawlix Store', route: 'store' as RouteKey },
              { icon: <Code2 size={20} color="#60a5fa" />, title: 'Build and deploy your own', body: 'Write Actors in Python, JavaScript, or TypeScript with Crawlee and deploy in one command.', cta: 'Start building', route: 'console' as RouteKey },
              { icon: <ShieldCheck size={20} color="#4ade80" />, title: 'Or we can build it for you', body: 'Partner with Crawlix solutions engineers for custom enterprise pipelines, SLAs, and dedicated infrastructure.', cta: 'Learn more', route: 'pricing' as RouteKey }
            ].map((item) => (
              <div key={item.title} className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}>
                <div>
                  <div style={{ marginBottom: 14 }}>{item.icon}</div>
                  <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>{item.title}</h3>
                  <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{item.body}</p>
                </div>
                <button className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => onNavigate(item.route)}>
                  {item.cta} <ArrowRight size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. 6-Tab Developer Platform */}
      <section className="section">
        <div className="container">
          <h2 className="section-title" style={{ marginBottom: 12 }}>Build, deploy, and scale your own Actors</h2>
          <p className="section-subtitle" style={{ marginBottom: 28 }}>
            Everything you need to run reliable browser automation, rotating proxies, monitoring, and structured storage.
          </p>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
            {DEV_PLATFORM_TABS.map((t, i) => (
              <button
                key={t.id}
                onClick={() => setDevTabIdx(i)}
                className={`btn btn-sm ${devTabIdx === i ? 'btn-white' : 'btn-outline'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="card" style={{ padding: 28 }}>
            <div className="grid-2" style={{ gap: 28, alignItems: 'center' }}>
              <div>
                <span className="badge badge-blue" style={{ marginBottom: 12 }}>{activeDevTab.badge}</span>
                <h3 style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', marginBottom: 10 }}>{activeDevTab.heading}</h3>
                <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 20 }}>{activeDevTab.body}</p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="btn btn-white btn-sm" onClick={() => onNavigate('console')}>
                    Try in Console <ArrowRight size={13} />
                  </button>
                  {activeDevTab.id === 'data' && (
                    <button className="btn btn-outline btn-sm" onClick={() => onNavigate('console')}>
                      <Download size={13} /> Export CSV / JSON
                    </button>
                  )}
                </div>
              </div>

              <div className="card" style={{ background: '#050507', overflow: 'hidden' }}>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className={`btn btn-sm ${lang === 'js' ? 'btn-white' : 'btn-ghost'}`} onClick={() => setLang('js')}>JavaScript</button>
                    <button className={`btn btn-sm ${lang === 'py' ? 'btn-white' : 'btn-ghost'}`} onClick={() => setLang('py')}>Python</button>
                  </div>
                  <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>crawlee.dev</span>
                </div>
                <pre className="mono" style={{ padding: 18, fontSize: 12.5, lineHeight: 1.6, color: '#e4e4e7', overflowX: 'auto' }}>
                  {lang === 'js' ? activeDevTab.jsCode : activeDevTab.pyCode}
                </pre>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 28px', justifyContent: 'center', marginTop: 28, color: 'var(--text-muted)', fontSize: 13.5, fontWeight: 500 }}>
            {ECOSYSTEM.map((e) => <span key={e}>{e}</span>)}
          </div>
        </div>
      </section>

      {/* 6. 3-Column Developer Resources (Learn / Code / Connect) */}
      <section className="section">
        <div className="container">
          <div className="grid-3">
            {[
              { tag: 'Learn.', title: 'Web Scraping Academy', body: 'Step-by-step courses covering HTTP crawling, Playwright, anti-blocking, and building AI agent tools.', cta: 'Visit Academy', route: 'store' as RouteKey },
              { tag: 'Code.', title: 'Code templates', body: 'Production-ready Python, JavaScript, and TypeScript Actor templates with input schemas and MCP wiring.', cta: 'Get started', route: 'store' as RouteKey },
              { tag: 'Connect.', title: 'Discord community', body: 'Join 15,000+ builders sharing scraping tips, Actor ideas, benchmarks, and autonomous agent patterns.', cta: 'Join community', route: 'console' as RouteKey }
            ].map((item) => (
              <div key={item.tag} className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
                <div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: '#fff', marginBottom: 4 }}>{item.tag}</div>
                  <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--accent-orange)', marginBottom: 8 }}>{item.title}</h3>
                  <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{item.body}</p>
                </div>
                <button className="btn btn-outline btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => onNavigate(item.route)}>
                  {item.cta} <ArrowRight size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Creator Monetization */}
      <section className="section">
        <div className="container">
          <div className="card" style={{ padding: 36, background: 'linear-gradient(135deg, rgba(255,107,43,0.08), rgba(14,14,17,1) 60%)', borderColor: 'rgba(255,107,43,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 20, marginBottom: 28 }}>
              <div>
                <h2 className="section-title" style={{ marginBottom: 8 }}>Publish Actors. Get paid.</h2>
                <p className="section-subtitle">
                  Reach thousands of new customers. New creators receive <strong style={{ color: '#fff' }}>$500 in free platform credits</strong> for 6 months.
                </p>
              </div>
              <button className="btn btn-white" onClick={() => onNavigate('pricing')}>
                Start earning <ArrowRight size={14} />
              </button>
            </div>
            <div className="grid-3">
              {[
                ['No upfront costs', 'Build and test on our free $500 creator allocation with zero infrastructure bill.'],
                ['Rely on Crawlix infra', 'Automatic scaling, proxies, Standby HTTP mode, and storage built right in.'],
                ['Billing is on us', 'Set Pay-per-event or Pay-per-usage pricing. We handle invoices, taxes, and x402 payments.']
              ].map(([t, d]) => (
                <div key={t} style={{ paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>{t}</div>
                  <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{d}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 7. Enterprise & Security */}
      <section className="section">
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 20, marginBottom: 32 }}>
            <div>
              <h2 className="section-title" style={{ marginBottom: 10 }}>Enterprise-grade solution</h2>
              <p className="section-subtitle">
                Accurate and secure web data from any website, at any scale. 99.95% uptime. SOC 2, GDPR, and CCPA compliant.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span className="badge badge-green"><Lock size={11} /> SOC 2</span>
              <span className="badge badge-blue"><Award size={11} /> GDPR</span>
              <button className="btn btn-white btn-sm" onClick={() => onNavigate('pricing')}>Contact sales</button>
            </div>
          </div>
          <div className="grid-3">
            {[
              ['"Crawlix replaced three fragile internal scraping clusters and cut our data latency by 70%."', 'Pranav Singh', 'Former Engineering Manager, Intercom'],
              ['"Reliable pricing data at continental scale with zero proxy maintenance from our team."', 'Filip Popovic', 'Former COO, Groupon'],
              ['"Strong governance, transparent compliance, and dependable delivery for public-sector research."', 'Marie-Paule Benassi', 'Consumer Affairs Director, EU']
            ].map(([quote, name, role]) => (
              <div key={name} className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
                <p style={{ fontSize: 14, color: '#e4e4e7', lineHeight: 1.6 }}>{quote}</p>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: '#fff' }}>{name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Integrations Marquee */}
      <section className="section" style={{ overflow: 'hidden' }}>
        <div className="container" style={{ textAlign: 'center', marginBottom: 24 }}>
          <h2 className="section-title" style={{ marginBottom: 8 }}>Integrate your stack with Actors</h2>
          <p className="section-subtitle" style={{ margin: '0 auto' }}>Connect through the HTTP API, outbound webhooks and local MCP tools. Third-party services require their own setup; native connectors are not installed.</p>
        </div>
        <div className="marquee-track">
          {[...INTEGRATIONS, ...INTEGRATIONS].map((item, i) => (
            <div key={`${item}-${i}`} className="card" style={{ padding: '12px 24px', fontSize: 14, fontWeight: 500, color: '#e4e4e7', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Globe size={14} color="var(--accent-blue)" /> {item}
            </div>
          ))}
        </div>
      </section>

      {/* 9. Bottom CTA */}
      <section className="section" style={{ textAlign: 'center' }}>
        <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
          <h2 style={{ fontSize: 'clamp(32px, 4vw, 52px)', fontWeight: 600, letterSpacing: '-0.03em' }}>
            It's time to run your first Actor.
          </h2>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="btn btn-white btn-lg" onClick={() => onNavigate('console')}>
              <Activity size={16} /> Get started free
            </button>
            <button className="btn btn-outline btn-lg" onClick={() => onNavigate('store')}>
              <Database size={16} /> Explore Store
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
