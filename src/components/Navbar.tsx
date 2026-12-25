import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { CrawlixLogo } from './Icons';
import type { RouteKey } from '../data/catalog';
interface Props { route: RouteKey; onNavigate: (r: RouteKey, section?: string) => void; onOpenAi: () => void; onOpenAuth: (mode?: 'login' | 'register') => void; userEmail?: string | null; onLogout?: () => void; }
const links: { label: string; route: RouteKey; tab?: string }[] = [{ label: 'Sources', route: 'store' }, { label: 'Monitoring', route: 'console', tab: 'monitoring' }, { label: 'Integrations', route: 'console', tab: 'integrations' }, { label: 'Schedules', route: 'console', tab: 'schedules' }, { label: 'Documentation', route: 'docs' }, { label: 'Free usage', route: 'pricing' }];
export const Navbar: React.FC<Props> = ({ route, onNavigate, onOpenAi, onOpenAuth, userEmail, onLogout }) => {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [route]);
  const go = (r: RouteKey, tab?: string) => { setOpen(false); onNavigate(r, tab); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  return <header style={{ position: 'sticky', top: 0, zIndex: 50, background: 'rgba(5,5,7,.95)', borderBottom: '1px solid var(--border)', backdropFilter: 'blur(12px)' }}>
    <div className="container-wide" style={{ minHeight: 64, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
      <button className="btn btn-ghost" aria-label="Crawlix home" onClick={() => go('home')}><CrawlixLogo size={24} badge="2.0" /></button>
      <nav className="desktop-nav" style={{ display: 'flex', gap: 2 }}>{links.map((link) => <button className="btn btn-ghost btn-sm" key={link.label} onClick={() => go(link.route, link.tab)}>{link.label}</button>)}</nav>
      <div className="desktop-nav" style={{ display: 'flex', gap: 8 }}><button className="btn btn-outline btn-sm" onClick={onOpenAi}>Find a source</button><button className="btn btn-ghost btn-sm" onClick={() => userEmail ? onLogout?.() : onOpenAuth('login')}>{userEmail ? 'Log out' : 'Log in'}</button><button className="btn btn-white btn-sm" onClick={() => go('console')}>Console</button></div>
      <button className="mobile-menu-btn btn btn-ghost" style={{ display: 'none' }} aria-label="Toggle menu" onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
    </div>
    {open && <nav style={{ display: 'grid', gap: 8, padding: 16, borderTop: '1px solid var(--border)' }}>{links.map((link) => <button className="btn btn-ghost" key={link.label} onClick={() => go(link.route, link.tab)}>{link.label}</button>)}<button className="btn btn-outline" onClick={() => { setOpen(false); onOpenAi(); }}>Find a source</button><button className="btn btn-ghost" onClick={() => { setOpen(false); userEmail ? onLogout?.() : onOpenAuth('login'); }}>{userEmail ? 'Log out' : 'Log in'}</button><button className="btn btn-white" onClick={() => go('console')}>Console</button></nav>}
  </header>;
};
