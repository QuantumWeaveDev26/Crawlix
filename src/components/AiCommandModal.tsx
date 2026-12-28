import React, { useState, useEffect } from 'react';
import { X, Sparkles, ArrowRight, CheckCircle2, Loader2, Terminal } from 'lucide-react';
import { ACTORS } from '../data/catalog';
import type { Actor, RouteKey } from '../data/catalog';

interface AiCommandModalProps {
  open: boolean;
  onClose: () => void;
  onSelectActor: (actor: Actor) => void;
  onNavigate: (r: RouteKey, section?: string) => void;
}

const SUGGESTIONS = [
  'Find public OpenStreetMap coffee places in Austin',
  'Read public TikTok profile metadata',
  'Crawl a public website into Markdown',
  'Extract public product information from a URL'
];

export const AiCommandModal: React.FC<AiCommandModalProps> = ({ open, onClose, onSelectActor, onNavigate }) => {
  const [finderError, setFinderError] = useState('');
  const [prompt, setPrompt] = useState('');
  const [stage, setStage] = useState<'idle' | 'ready'>('idle');
  const [matchedActor, setMatchedActor] = useState<Actor>(ACTORS[1]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const analyze = (text: string) => {
    const q = text.toLowerCase();
    let pick: Actor | null = null;
    if (q.includes('javascript') || q.includes('browser automation') || q.includes('browser extract')) pick = ACTORS.find((actor) => actor.id === 'browser-crawler')!;
    else if (q.includes('tiktok')) pick = ACTORS[0];
    else if (q.includes('instagram')) pick = ACTORS[2];
    else if (q.includes('website') || /^https?:\/\//.test(q) || q.includes('crawl') || q.includes('markdown') || q.includes('rag') || q.includes('docs')) pick = ACTORS[3];
    else if (q.includes('amazon') || q.includes('price') || q.includes('product')) pick = ACTORS[4];
    else if (q.includes('facebook')) pick = ACTORS[5];
    else if (q.includes('youtube')) pick = ACTORS[9];
    else if (q.includes('sec') || q.includes('stock') || q.includes('filing')) pick = ACTORS[10];
    else if (q.includes('coffee') || q.includes('roaster') || q.includes('maps') || q.includes('restaurant') || q.includes('places')) pick = ACTORS[1];
    else if (q.includes('email') || q.includes('lead') || q.includes('enrich')) pick = ACTORS[8];

    setPrompt(text);
    if (!pick) { setFinderError('No matching source keyword found. Browse public sources or open Integrations for GitHub and Google Sheets.'); setStage('idle'); return; }
    setFinderError('');
    setMatchedActor(pick);
    setStage('ready');
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        background: 'rgba(0,0,0,0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '10vh 16px'
      }}
    >
      <div
        className="modal-enter"
        role="dialog"
        aria-modal="true"
        aria-label="Find a public source"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(640px, 100%)',
          background: '#0c0c0f',
          border: '1px solid var(--border-strong)',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 32px 80px rgba(0,0,0,0.85)'
        }}
      >
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <Sparkles size={18} color="#ff6b2b" />
          <input
            autoFocus
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              if (stage !== 'idle') setStage('idle');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && prompt.trim()) analyze(prompt);
            }}
            placeholder="Find a public source to find an Actor, build input, and estimate cost..."
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              outline: 'none',
              fontSize: 15,
              color: '#fff'
            }}
          />
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close AI studio">
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 20 }}>{finderError && <p role="status" style={{ color: 'var(--text-secondary)', marginBottom: 12 }}>{finderError}</p>}
          {stage === 'idle' && (
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, fontWeight: 500 }}>
                Keyword-based source finder. No AI model or external account is used.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => analyze(s)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-secondary)',
                      fontSize: 13.5,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    {s}
                    <ArrowRight size={14} color="var(--text-muted)" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {stage === 'ready' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#4ade80' }}>
                <CheckCircle2 size={16} /> Suggested source  -  review settings before running
              </div>
              <div className="card" style={{ padding: 16, background: '#111115' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15, color: '#fff' }}>{matchedActor.name}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{matchedActor.slug}</div>
                  </div>
                  <span className="badge badge-orange">{matchedActor.priceLabel}</span>
                </div>
                <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7 }}>{matchedActor.description}</p>
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    onClose();
                    onNavigate('console', 'providers');
                  }}
                >
                  <Terminal size={13} /> Browse public sources
                </button>
                <button
                  className="btn btn-white btn-sm"
                  onClick={() => {
                    onClose();
                    onSelectActor(matchedActor);
                  }}
                >
                  Open & Run Actor <ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
