import React, { useState, useRef } from 'react';
import { ChevronDown, Check, Sparkles, Coins } from 'lucide-react';
import { PRICING_PLANS, PRICING_FAQS } from '../data/mockData';
import type { RouteKey } from '../data/mockData';

export const PricingView: React.FC<{ onNavigate: (r: RouteKey, section?: string) => void }> = ({ onNavigate }) => {
  const [annual, setAnnual] = useState(true);
  const [resultsVolume, setResultsVolume] = useState(25000);
  const [proxyGb, setProxyGb] = useState(4);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [howTab, setHowTab] = useState<'ppe' | 'ppu' | 'hybrid'>('ppe');
  const [planMessage, setPlanMessage] = useState('');

  const planRequest = useRef(0);
  const selectPlan = async (planId: string) => {
    const requestId = ++planRequest.current;
    if (planId === 'enterprise') {
      setPlanMessage('Sales contact is not configured for this local app. No inquiry has been sent.');
      return;
    }
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update plan');
      if (requestId !== planRequest.current) return;
      setPlanMessage(data.message || data.note || 'No plan change was made.');
    } catch (err) {
      if (requestId !== planRequest.current) return;
      setPlanMessage(err instanceof Error ? err.message : 'Could not reach the billing service');
    }
  };

  const eventCost = (resultsVolume / 1000) * 1.8;
  const proxyCost = proxyGb * 7.5;
  const estTotal = eventCost + proxyCost;
  const recommendedTier = estTotal <= 19 ? 'Starter ($19/mo)' : estTotal <= 199 ? 'Scale ($199/mo)' : 'Business ($999/mo)';

  return (
    <div style={{ padding: '48px 0 88px' }}>
      <div className="container">
        {/* Announcement */}
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <span
            className="badge badge-blue"
            style={{ padding: '6px 14px', fontSize: 12.5, whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.4, maxWidth: '100%' }}
          >
            <Coins size={13} style={{ flexShrink: 0 }} /> New · Agents can now pay for Actor runs with x402, MPP, or a card
          </span>
        </div>

        <div style={{ textAlign: 'center', maxWidth: 720, margin: '0 auto 32px' }}>
          <h1 style={{ fontSize: 'clamp(34px, 4.8vw, 56px)', fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.08, marginBottom: 14 }}>
            Value from the web, priced for any volume
          </h1>
          <p style={{ fontSize: 16, color: 'var(--text-secondary)' }}>
            Local plan preview. Selecting a plan changes demo workspace settings; live checkout is not available.
          </p>
        </div>

        {/* Billing Toggle */}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, marginBottom: planMessage ? 16 : 36 }}>
          <button className={`btn btn-sm ${!annual ? 'btn-white' : 'btn-outline'}`} onClick={() => setAnnual(false)}>
            Bill monthly
          </button>
          <button className={`btn btn-sm ${annual ? 'btn-white' : 'btn-outline'}`} onClick={() => setAnnual(true)}>
            Bill annually <span className="badge badge-yellow">-10%</span>
          </button>
        </div>

        {planMessage && (
          <div className="card" style={{ padding: '12px 18px', marginBottom: 24, borderColor: 'rgba(34,197,94,0.35)', background: 'rgba(34,197,94,0.08)', color: '#4ade80', fontSize: 13.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <span>{planMessage}</span>
            <button className="btn btn-outline btn-sm" onClick={() => onNavigate('console')}>Open Console</button>
          </div>
        )}

        {/* 4 Balanced Plan Tiers + Full-Width Executive Enterprise Banner (zero orphan cards) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14, marginBottom: 14 }} className="plans-grid">
          {PRICING_PLANS.filter((p) => p.id !== 'enterprise').map((p) => {
            const price = annual ? p.annual : p.monthly;
            return (
              <div
                key={p.id}
                className="card"
                style={{
                  padding: 24,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderColor: p.recommended ? 'rgba(99,102,241,0.55)' : 'rgba(255,255,255,0.08)',
                  background: p.recommended
                    ? 'linear-gradient(180deg, rgba(99,102,241,0.14) 0%, rgba(14,14,22,0.96) 100%)'
                    : undefined
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <span style={{ fontWeight: 600, fontSize: 16.5, color: '#fff' }}>{p.name}</span>
                    {p.recommended && <span className="badge badge-blue">Recommended</span>}
                  </div>
                  <div className="tabular" style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1, marginBottom: 6 }}>
                    ${price}
                    <span style={{ fontSize: 13.5, fontWeight: 400, color: 'var(--text-muted)' }}> /mo</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 18, minHeight: 34 }}>{p.includedUsage}</div>

                  <button
                    className={`btn btn-sm ${p.recommended ? 'btn-blue' : 'btn-outline'}`}
                    style={{ width: '100%', marginBottom: 20, height: 38 }}
                    onClick={() => selectPlan(p.id)}
                  >
                    {p.cta}
                  </button>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 13, color: 'var(--text-secondary)' }}>
                    <FeatureRow label={`Compute: ${p.cuPrice}`} />
                    <FeatureRow label={`Max RAM: ${p.maxRam}`} />
                    <FeatureRow label={`Concurrent: ${p.maxConcurrent}`} />
                    <FeatureRow label={`DC Proxy: ${p.datacenterProxies}`} />
                    <FeatureRow label={`Res Proxy: ${p.residentialProxies}`} />
                    <FeatureRow label={p.support} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Full-Width Enterprise Card */}
        <div
          className="card"
          style={{
            padding: '26px 28px',
            marginBottom: 48,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 20,
            background: 'linear-gradient(90deg, rgba(255,122,61,0.07) 0%, rgba(14,14,20,0.95) 45%, rgba(99,102,241,0.08) 100%)'
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <span style={{ fontSize: 20, fontWeight: 700, color: '#fff' }}>Enterprise</span>
              <span className="badge badge-neutral">Custom SLA & SSO</span>
            </div>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', maxWidth: 620 }}>
              Dedicated scraping infrastructure, custom volume discounts, private proxy pools, SAML SSO, and a solutions engineer.
            </p>
          </div>
          <button className="btn btn-white" onClick={() => selectPlan('enterprise')}>
            Contact sales
          </button>
        </div>

        {/* Crawlix Interactive Cost Simulator */}
        <div className="card" style={{ padding: 28, marginBottom: 48 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
            <div>
              <span className="badge badge-orange" style={{ marginBottom: 8 }}><Sparkles size={11} /> Crawlix Cost Simulator</span>
              <h2 style={{ fontSize: 22, fontWeight: 600 }}>Estimate your monthly spend in real time</h2>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Estimated monthly total</div>
              <div className="tabular" style={{ fontSize: 32, fontWeight: 700, color: '#fff' }}>${estTotal.toFixed(2)}</div>
              <div style={{ fontSize: 12.5, color: '#60a5fa' }}>Recommended: {recommendedTier}</div>
            </div>
          </div>

          <div className="grid-2" style={{ gap: 28 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, marginBottom: 8 }}>
                <span>Monthly scraped results</span>
                <span className="tabular" style={{ fontWeight: 600 }}>{resultsVolume.toLocaleString()}</span>
              </div>
              <input type="range" min={1000} max={250000} step={1000} value={resultsVolume} onChange={(e) => setResultsVolume(Number(e.target.value))} style={{ width: '100%', accentColor: '#ff6b2b' }} />
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>At avg $1.80 / 1K results = ${eventCost.toFixed(2)}</div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, marginBottom: 8 }}>
                <span>Residential proxy bandwidth</span>
                <span className="tabular" style={{ fontWeight: 600 }}>{proxyGb} GB</span>
              </div>
              <input type="range" min={0} max={50} step={1} value={proxyGb} onChange={(e) => setProxyGb(Number(e.target.value))} style={{ width: '100%', accentColor: '#3b82f6' }} />
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>At avg $7.50 / GB = ${proxyCost.toFixed(2)}</div>
            </div>
          </div>
        </div>

        {/* How pricing works (3-tab live parity) */}
        <div className="card" style={{ padding: 28, marginBottom: 48 }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, marginBottom: 14 }}>How pricing works</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
            {([
              ['ppe', 'Pay per event'],
              ['ppu', 'Pay per usage'],
              ['hybrid', 'Pay per event + usage']
            ] as const).map(([key, label]) => (
              <button key={key} className={`btn btn-sm ${howTab === key ? 'btn-white' : 'btn-outline'}`} onClick={() => setHowTab(key)}>
                {label}
              </button>
            ))}
          </div>
          {howTab === 'ppe' && (
            <div style={{ fontSize: 14.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              <strong style={{ color: '#fff' }}>Predictable outcome pricing.</strong> Pay only for successful events extracted — e.g. Instagram Scraper at <span className="mono" style={{ color: '#ff8c5a' }}>$2.30 / 1K results</span> or Google Maps Scraper at <span className="mono" style={{ color: '#ff8c5a' }}>$1.80 / 1K places</span>. No surprise compute bills.
            </div>
          )}
          {howTab === 'ppu' && (
            <div style={{ fontSize: 14.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              <strong style={{ color: '#fff' }}>Pure infrastructure metering.</strong> Pay directly for Compute Units (RAM × runtime), starting at <span className="mono" style={{ color: '#60a5fa' }}>$0.20 / CU</span> on Free/Starter down to <span className="mono" style={{ color: '#60a5fa' }}>$0.13 / CU</span> on Business. Ideal for custom crawlers like Website Content Crawler.
            </div>
          )}
          {howTab === 'hybrid' && (
            <div style={{ fontSize: 14.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              <strong style={{ color: '#fff' }}>Balanced event + platform usage.</strong> Best for specialized enterprise Actors (e.g. Google Trends Scraper at <span className="mono" style={{ color: '#4ade80' }}>$1.00 / 1K results</span> + underlying platform compute and proxies).
            </div>
          )}
        </div>

        {/* Add-ons & Programs */}
        <div className="grid-2" style={{ marginBottom: 48 }}>
          <div className="card" style={{ padding: 24 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 14 }}>Be flexible with add-ons</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5 }}>
              {[
                ['Concurrent runs', '$5 / run'],
                ['Actor RAM', '$1 / GB'],
                ['Datacenter proxy', 'from $0.60 / IP'],
                ['Personal training', '$150 / hour']
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{k}</span>
                  <span className="tabular" style={{ fontWeight: 600, color: '#fff' }}>{v}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 10 }}>Creator Plan & Programs</h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 14 }}>
              New builders publishing public Actors or AI agent tools receive <strong style={{ color: '#fff' }}>$500 free platform usage</strong> valid for 6 months.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-blue">Startups</span>
              <span className="badge badge-green">Universities</span>
              <span className="badge badge-orange">Nonprofits</span>
            </div>
          </div>
        </div>

        {/* Storage & Data Transfer Matrix */}
        <div className="card" style={{ padding: 24, marginBottom: 48, overflowX: 'auto' }}>
          <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>Storage & Data Transfer Rates</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: '10px 12px' }}>Resource</th>
                <th style={{ padding: '10px 12px' }}>Free / Starter</th>
                <th style={{ padding: '10px 12px' }}>Scale</th>
                <th style={{ padding: '10px 12px' }}>Business</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {[
                ['Dataset timed storage (1,000 GB-hrs)', '$1.00', '$0.90', '$0.80'],
                ['Dataset reads / writes (per 1k)', '$0.0004 / $0.005', '$0.00036 / $0.0045', '$0.00032 / $0.004'],
                ['Key-value store timed storage', '$1.00', '$0.90', '$0.80'],
                ['Request queue timed storage', '$4.00', '$3.60', '$3.20'],
                ['External / Internal data transfer (per GB)', '$0.20 / $0.05', '$0.19 / $0.045', '$0.18 / $0.04']
              ].map((row) => (
                <tr key={row[0]} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '10px 12px', color: '#e4e4e7' }}>{row[0]}</td>
                  <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{row[1]}</td>
                  <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{row[2]}</td>
                  <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{row[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* FAQ */}
        <div style={{ maxWidth: 760, margin: '0 auto' }}>
          <h2 style={{ fontSize: 24, fontWeight: 600, marginBottom: 20, textAlign: 'center' }}>Frequently asked questions</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {PRICING_FAQS.map((f, idx) => (
              <div key={f.q} className="card" style={{ overflow: 'hidden' }}>
                <button
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  style={{
                    width: '100%',
                    padding: '16px 20px',
                    background: 'none',
                    border: 'none',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 14.5,
                    fontWeight: 500,
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  {f.q}
                  <ChevronDown size={16} style={{ transform: openFaq === idx ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease', flexShrink: 0 }} />
                </button>
                {openFaq === idx && (
                  <div style={{ padding: '0 20px 16px', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                    {f.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 1100px) {
          .plans-grid { grid-template-columns: repeat(2, 1fr) !important; }
        }
        @media (max-width: 600px) {
          .plans-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
};

const FeatureRow: React.FC<{ label: string }> = ({ label }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
    <Check size={13} color="#4ade80" style={{ flexShrink: 0 }} />
    <span>{label}</span>
  </div>
);
