import React, { useState, useEffect } from 'react';
import { X, Sparkles, ArrowRight, CheckCircle2, Loader2, Terminal } from 'lucide-react';
import { ACTORS } from '../data/mockData';
import type { Actor, RouteKey } from '../data/mockData';

interface AiCommandModalProps {
  open: boolean;
  onClose: () => void;
  onSelectActor: (actor: Actor) => void;
  onNavigate: (r: RouteKey, section?: string) => void;
}

const SUGGESTIONS = [
  'Find 200 coffee roasters in Austin with emails & ratings',
  'Scrape top TikTok videos about AI agents this week',
  'Crawl docs.Crawlix.com into clean Markdown for RAG',
  'Monitor Amazon wireless headphone prices & reviews'
];

export const AiCommandModal: React.FC<AiCommandModalProps> = ({ open, onClose, onSelectActor, onNavigate }) => {
  const [prompt, setPrompt] = useState('');
  const [stage, setStage] = useState<'idle' | 'planning' | 'ready'>('idle');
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
    let pick = ACTORS[1];
    if (q.includes('tiktok')) pick = ACTORS[0];
    else if (q.includes('instagram')) pick = ACTORS[2];
    else if (q.includes('crawl') || q.includes('markdown') || q.includes('rag') || q.includes('docs')) pick = ACTORS[3];
    else if (q.includes('amazon') || q.includes('price') || q.includes('product')) pick = ACTORS[4];
    else if (q.includes('facebook')) pick = ACTORS[5];
    else if (q.includes('youtube')) pick = ACTORS[9];
    else if (q.includes('sec') || q.includes('stock') || q.includes('filing')) pick = ACTORS[10];
    else if (q.includes('coffee') || q.includes('roaster') || q.includes('maps') || q.includes('restaurant') || q.includes('places')) pick = ACTORS[1];
    else if (q.includes('email') || q.includes('lead') || q.includes('enrich')) pick = ACTORS[8];

    setPrompt(text);
    setStage('planning');
    setTimeout(() => {
      setMatchedActor(pick);
      setStage('ready');
    }, 650);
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
        aria-label="Ask Crawlix AI"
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
            placeholder="Ask Crawlix AI to find an Actor, build input, and estimate cost..."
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

        <div style={{ padding: 20 }}>
          {stage === 'idle' && (
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, fontWeight: 500 }}>
                Try a prompt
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

          {stage === 'planning' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '24px 8px', color: 'var(--text-secondary)', fontSize: 14 }}>
              <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} color="#ff6b2b" />
              Matching your request against the local Actor catalog...
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          )}

          {stage === 'ready' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#4ade80' }}>
                <CheckCircle2 size={16} /> Suggested Actor & example input (review before running)
              </div>
              <div className="card" style={{ padding: 16, background: '#111115' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15, color: '#fff' }}>{matchedActor.name}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{matchedActor.slug}</div>
                  </div>
                  <span className="badge badge-orange">{matchedActor.priceLabel}</span>
                </div>
                <pre className="mono" style={{ fontSize: 12, background: '#050507', padding: 12, borderRadius: 8, color: '#d4d4d8', overflowX: 'auto' }}>
                  {JSON.stringify(matchedActor.sampleInput, null, 2)}
                </pre>
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    onClose();
                    onNavigate('console', 'pipeline');
                  }}
                >
                  <Terminal size={13} /> Open in Pipeline Builder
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
