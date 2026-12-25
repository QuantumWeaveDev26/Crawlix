import React from 'react';
import { CrawlixLogo } from './Icons';
import type { RouteKey } from '../data/mockData';

export const Footer: React.FC<{ onNavigate: (r: RouteKey, section?: string) => void }> = ({ onNavigate }) => {
  const columns = [
    { title: 'Product', links: [['Crawlix Store', 'store'], ['Integrations', 'console'], ['Proxy', 'console'], ['MCP', 'console'], ['Crawlee', 'docs']] },
    { title: 'Developers', links: [['Documentation', 'docs'], ['Actor templates', 'store'], ['API reference', 'docs'], ['Get paid on Crawlix', 'pricing']] },
    { title: 'Consulting', links: [['Professional services', 'pricing'], ['Crawlix Partners', 'docs']] },
    { title: 'Resources', links: [['Help & support', 'docs'], ['Submit your ideas', 'store'], ['Agent interface', 'console'], ['Onboard your AI agent', 'console']] },
    { title: 'Spotlight', links: [['APIs', 'console'], ['What is web scraping?', 'docs'], ['Best scraping tools', 'store'], ['Python scraping libs', 'docs']] },
    { title: 'Company', links: [['About Crawlix', 'docs'], ['Contact us', 'pricing'], ['Blog', 'docs'], ['Jobs · Hiring!', 'docs']] }
  ] as const;

  return (
    <footer style={{ borderTop: '1px solid var(--border)', background: '#050507', padding: '64px 0 32px' }}>
      <div className="container">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 1.2fr) repeat(3, 1fr)', gap: 36, marginBottom: 48 }} className="footer-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <CrawlixLogo size={26} badge="2.0" />
            <p style={{ fontSize: 13, color: 'var(--text-muted)', maxWidth: 260, lineHeight: 1.6 }}>
              The largest marketplace of trusted tools for AI agents, automation, and web data at enterprise scale.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-neutral">SOC 2 Type II</span>
              <span className="badge badge-neutral">GDPR</span>
              <span className="badge badge-neutral">CCPA</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              G2 4.8 · Capterra 4.8 · GetApp 5.0
            </div>
          </div>

          <div style={{ display: 'contents' }}>
            {columns.map((col) => (
              <div key={col.title}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#fff', marginBottom: 12 }}>{col.title}</div>
                <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {col.links.map(([label, target]) => (
                    <li key={label}>
                      <button
                        onClick={() => {
                          onNavigate(target as RouteKey, ({ Blog: 'blog', MCP: 'mcp', Proxy: 'proxies', Integrations: 'integrations', 'Agent interface': 'mcp', 'Onboard your AI agent': 'mcp', APIs: 'mcp' } as Record<string, string>)[label]);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-secondary)',
                          fontSize: 13,
                          cursor: 'pointer',
                          padding: 0,
                          textAlign: 'left'
                        }}
                      >
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16, fontSize: 12.5, color: 'var(--text-muted)' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span className="pulse-dot" style={{ width: 8, height: 8, borderRadius: 999, background: '#22c55e', display: 'inline-block' }} />
            Local workspace status · check API in Documentation
          </div>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            {(['Terms of use', 'Privacy policy', 'Cookie policy'] as const).map((label) => (
              <button
                key={label}
                onClick={() => {
                  onNavigate('legal');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12.5, cursor: 'pointer', padding: 0 }}
              >
                {label}
              </button>
            ))}
            <span>© 2026 Crawlix</span>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 900px) {
          .footer-grid { grid-template-columns: repeat(2, 1fr) !important; }
        }
        @media (max-width: 560px) {
          .footer-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </footer>
  );
};
