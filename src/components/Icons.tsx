import React from 'react';

export const CrawlixLogo: React.FC<{ size?: number; showText?: boolean; badge?: string }> = ({
  size = 24,
  showText = true,
  badge
}) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="#12121a" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
      <path d="M21.5 11.2A7 7 0 1 0 21.5 20.8" stroke="#FF7A3D" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="21.5" cy="16" r="2.6" fill="#6366F1" />
    </svg>
    {showText && (
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontSize: 19,
          fontWeight: 700,
          letterSpacing: '-0.03em',
          color: '#fff',
          lineHeight: 1
        }}
      >
        crawlix
      </span>
    )}
    {badge && (
      <span className="badge badge-blue" style={{ padding: '1px 6px', fontSize: 10 }}>
        {badge}
      </span>
    )}
  </span>
);
