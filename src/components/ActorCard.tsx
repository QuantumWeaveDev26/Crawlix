import React from 'react';
import {
  Star, Users, Zap, ShieldCheck, Video, MapPin, Camera, Globe,
  ShoppingBag, MessageSquare, Search, Briefcase, PlayCircle, TrendingUp, Code2
} from 'lucide-react';
import type { Actor } from '../data/catalog';

interface ActorCardProps {
  actor: Actor;
  onSelect: (actor: Actor) => void;
}

function getActorIcon(id: string) {
  switch (id) {
    case 'tiktok-scraper': return <Video size={18} />;
    case 'google-maps-scraper': return <MapPin size={18} />;
    case 'instagram-scraper': return <Camera size={18} />;
    case 'website-content-crawler': return <Globe size={18} />;
    case 'ecommerce-scraping-tool': return <ShoppingBag size={18} />;
    case 'facebook-posts-scraper': return <MessageSquare size={18} />;
    case 'rag-web-browser': return <Search size={18} />;
    case 'google-search-scraper': return <Search size={18} />;
    case 'linkedin-lead-enricher': return <Briefcase size={18} />;
    case 'youtube-scraper': return <PlayCircle size={18} />;
    case 'sec-filings-agent': return <TrendingUp size={18} />;
    default: return <Code2 size={18} />;
  }
}

export const ActorCard: React.FC<ActorCardProps> = ({ actor, onSelect }) => {
  return (
    <div
      className="card card-interactive"
      onClick={() => onSelect(actor)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(actor);
        }
      }}
      style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16, height: '100%' }}
    >
      <div>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${actor.accent}1f`,
                border: `1px solid ${actor.accent}44`,
                color: actor.accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              {getActorIcon(actor.id)}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {actor.name}
              </div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {actor.slug}
              </div>
            </div>
          </div>
          {actor.mcpReady && (
            <span className="badge badge-blue" style={{ flexShrink: 0 }}>
              <Zap size={10} /> MCP
            </span>
          )}
        </div>

        <p
          style={{
            fontSize: 13.5,
            color: 'var(--text-secondary)',
            lineHeight: 1.55,
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden'
          }}
        >
          {actor.description}
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <span className={`badge ${actor.pricingModel === 'Free public source' ? 'badge-green' : 'badge-orange'}`}>
            {actor.priceLabel}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, color: '#4ade80' }} className="tabular">
            <ShieldCheck size={12} />
            Live public source
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--text-muted)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 18,
                height: 18,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.09)',
                color: '#fff',
                fontSize: 9,
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {actor.devInitials}
            </span>
            {actor.developer}
          </span>

        </div>
      </div>
    </div>
  );
};
