import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Menu, X, Sparkles, Terminal, ArrowRight, ShieldCheck, BookOpen, Cpu, Layers, Globe, Code2, Zap } from 'lucide-react';
import { CrawlixLogo } from './Icons';
import type { RouteKey } from '../data/mockData';

interface NavbarProps {
  route: RouteKey;
  onNavigate: (r: RouteKey, section?: string) => void;
  onOpenAi: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  userEmail?: string | null;
  onLogout?: () => void;
}

type MenuKey = 'solutions' | 'product' | 'developers' | 'resources' | null;

export const Navbar: React.FC<NavbarProps> = ({ route, onNavigate, onOpenAi, onOpenAuth, userEmail, onLogout }) => {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    setOpenMenu(null);
    setMobileOpen(false);
  }, [route]);

  const go = (r: RouteKey, section?: string) => {
    onNavigate(r, section);
    setOpenMenu(null);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header
      ref={navRef}
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        background: 'rgba(0, 0, 0, 0.84)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--border)'
      }}
    >
      <div className="container-wide" style={{ height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <button
            onClick={() => go('home')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
            aria-label="Crawlix home"
          >
            <CrawlixLogo size={24} badge="2.0" />
          </button>

          <nav className="desktop-nav" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {(['solutions', 'product', 'developers', 'resources'] as const).map((key) => (
              <button
                key={key}
                className="btn btn-ghost btn-sm"
                onClick={() => setOpenMenu(openMenu === key ? null : key)}
                style={{
                  textTransform: 'capitalize',
                  color: openMenu === key ? '#fff' : 'var(--text-secondary)'
                }}
              >
                {key}
                <ChevronDown size={14} style={{ transform: openMenu === key ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
              </button>
            ))}
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => go('pricing')}
              style={{ color: route === 'pricing' ? '#fff' : 'var(--text-secondary)' }}
            >
              Pricing
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => go('store')}
              style={{ color: route === 'store' ? '#fff' : 'var(--text-secondary)' }}
            >
              Store
            </button>
          </nav>
        </div>

        <div className="desktop-nav" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn btn-outline btn-sm" onClick={() => { setOpenMenu(null); onOpenAi(); }} title="Open AI Command Studio (Ctrl/Cmd + K)">
            <Sparkles size={14} color="#ff6b2b" />
            Ask AI
            <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 4, padding: '1px 4px' }}>
              ⌘K
            </span>
          </button>
          {userEmail ? (
            <button className="btn btn-ghost btn-sm" onClick={() => { setOpenMenu(null); onLogout?.(); }} title={`Signed in as ${userEmail}`}>
              {userEmail.split('@')[0]} · Out
            </button>
          ) : (
            <button className="btn btn-ghost btn-sm" onClick={() => { setOpenMenu(null); onOpenAuth('login'); }}>
              Log in
            </button>
          )}
          <button
            className={`btn btn-sm ${route === 'console' ? 'btn-blue' : 'btn-ghost'}`}
            onClick={() => go('console')}
          >
            <Terminal size={14} />
            Console
          </button>
          <button className="btn btn-white btn-sm" onClick={() => { setOpenMenu(null); userEmail ? go('console') : onOpenAuth('register'); }}>
            Start for free
          </button>
        </div>

        <button
          className="mobile-menu-btn btn btn-ghost btn-sm"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle menu"
          style={{ display: 'none' }}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Desktop Dropdown Panel */}
      {openMenu && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 64,
            background: '#0a0a0c',
            borderBottom: '1px solid var(--border-strong)',
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.7)'
          }}
        >
          <div className="container" style={{ padding: '24px 24px 28px' }}>
            {openMenu === 'solutions' && (
              <div className="grid-3" style={{ gap: 24 }}>
                <div className="card" style={{ padding: 20, background: 'rgba(59,130,246,0.06)', borderColor: 'rgba(59,130,246,0.22)' }}>
                  <span className="badge badge-blue" style={{ marginBottom: 10 }}>Featured</span>
                  <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>MCP server configuration</div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
                    Pick the Actors and tools you want, then connect them directly to Claude, ChatGPT, or Cursor.
                  </p>
                  <button className="btn btn-blue btn-sm" onClick={() => go('console')}>
                    Start building <ArrowRight size={13} />
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Crawlix for</div>
                  {['Enterprise', 'Startups', 'Universities', 'Nonprofits'].map((item) => (
                    <button key={item} className="btn-ghost" onClick={() => go('pricing')} style={{ textAlign: 'left', padding: '6px 8px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 14 }}>
                      {item}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Use cases</div>
                  {['Data for generative AI', 'Data for AI agents', 'Lead generation', 'Market research'].map((item) => (
                    <button key={item} className="btn-ghost" onClick={() => go('store')} style={{ textAlign: 'left', padding: '6px 8px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 14 }}>
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {openMenu === 'product' && (
              <div className="grid-3" style={{ gap: 24 }}>
                <div className="card" style={{ padding: 20, background: 'rgba(255,107,43,0.06)', borderColor: 'rgba(255,107,43,0.22)' }}>
                  <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>Start here!</div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
                    Ready-to-run tools for your AI agents and apps. Just pick one and go.
                  </p>
                  <button className="btn btn-white btn-sm" onClick={() => go('store')}>
                    Browse 159,810 Actors <ArrowRight size={13} />
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Crawlix platform</div>
                  <DropdownItem icon={<Layers size={15} />} title="Crawlix Store" desc="Actors for any job on the web" onClick={() => go('store')} />
                  <DropdownItem icon={<Cpu size={15} />} title="Actors & Pipelines" desc="Local crawl workflow" onClick={() => go('console', 'pipeline')} />
                  <DropdownItem icon={<Zap size={15} />} title="Claude & ChatGPT (MCP)" desc="Give your AI access to Actors" onClick={() => go('console', 'mcp')} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Anti-blocking & OSS</div>
                  <DropdownItem icon={<ShieldCheck size={15} />} title="Anti-blocking & Proxy" desc="Local runner configuration" onClick={() => go('console', 'proxies')} />
                  <DropdownItem icon={<Globe size={15} />} title="Crawlee" desc="Open-source scraping library (26.8K★)" onClick={() => go('docs')} />
                </div>
              </div>
            )}

            {openMenu === 'developers' && (
              <div className="grid-3" style={{ gap: 24 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Get started</div>
                  <DropdownItem icon={<BookOpen size={15} />} title="Documentation" desc="Full reference for Crawlix" onClick={() => go('docs')} />
                  <DropdownItem icon={<Code2 size={15} />} title="Actor templates" desc="Python, JavaScript, and TypeScript" onClick={() => go('store')} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Build & Learn</div>
                  {['API reference', 'CLI', 'SDK', 'MCP', 'Crawlee'].map((item) => (
                    <button key={item} className="btn-ghost" onClick={() => go(item === 'MCP' ? 'console' : 'docs', item === 'MCP' ? 'mcp' : undefined)} style={{ textAlign: 'left', padding: '6px 8px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 14 }}>
                      {item}
                    </button>
                  ))}
                </div>
                <div className="card" style={{ padding: 20, background: 'rgba(34,197,94,0.06)', borderColor: 'rgba(34,197,94,0.2)' }}>
                  <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>Earn from your code</div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
                    $1.9M paid out last month. New creators get $500 free platform credits.
                  </p>
                  <button className="btn btn-outline btn-sm" onClick={() => go('pricing')}>
                    Start earning now <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}

            {openMenu === 'resources' && (
              <div className="grid-3" style={{ gap: 24 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Resources</div>
                  {['Help and support', 'Actor ideas', 'Changelog', 'Customer stories'].map((item) => (
                    <button key={item} className="btn-ghost" onClick={() => go('docs', item === 'Changelog' ? 'changelog' : undefined)} style={{ textAlign: 'left', padding: '6px 8px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 14 }}>
                      {item}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Company</div>
                  {['About Crawlix', 'Contact us', 'Blog', 'Live events', 'Jobs'].map((item) => (
                    <button key={item} className="btn-ghost" onClick={() => go(item === 'Contact us' ? 'pricing' : 'docs', item === 'Blog' ? 'blog' : undefined)} style={{ textAlign: 'left', padding: '6px 8px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 14 }}>
                      {item}
                    </button>
                  ))}
                </div>
                <div className="card" style={{ padding: 20 }}>
                  <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6 }}>Join our Discord</div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
                    Talk to 15,000+ builders shipping scrapers and autonomous agents.
                  </p>
                  <button className="btn btn-outline btn-sm" onClick={() => go('docs')}>
                    Join community
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div style={{ background: '#0a0a0c', borderBottom: '1px solid var(--border)', padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => go('home')}>Home</button>
          <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => go('store')}>Crawlix Store</button>
          <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => go('pricing')}>Pricing</button>
          <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={() => go('console')}>Console 2.0</button>
          <button className="btn btn-outline" onClick={() => { setMobileOpen(false); onOpenAi(); }}>
            <Sparkles size={14} color="#ff6b2b" /> Ask Crawlix AI
          </button>
          <button className="btn btn-white" onClick={() => { setMobileOpen(false); userEmail ? go('console') : onOpenAuth('register'); }}>Start for free</button>
        </div>
      )}

      <style>{`
        @media (max-width: 1140px) {
          .desktop-nav { display: none !important; }
          .mobile-menu-btn { display: inline-flex !important; }
        }
      `}</style>
    </header>
  );
};

const DropdownItem: React.FC<{ icon: React.ReactNode; title: string; desc: string; onClick: () => void }> = ({ icon, title, desc, onClick }) => (
  <button
    onClick={onClick}
    style={{
      display: 'flex',
      alignItems: 'flex-start',
      gap: 10,
      padding: '8px 10px',
      borderRadius: 8,
      background: 'transparent',
      border: 'none',
      textAlign: 'left',
      cursor: 'pointer',
      transition: 'background 0.14s ease'
    }}
    onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
  >
    <span style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{icon}</span>
    <span>
      <span style={{ display: 'block', fontSize: 14, fontWeight: 500, color: '#fff' }}>{title}</span>
      <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)' }}>{desc}</span>
    </span>
  </button>
);
