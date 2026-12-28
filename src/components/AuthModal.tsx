import { apiFetch as fetch } from '../api';
import React, { useState, useEffect } from 'react';
import { X, Lock, Mail, User, ShieldCheck } from 'lucide-react';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  plan: string;
  creditsUsd: number;
  role?: string;
  permissions?: string[];
}

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  teamEnabled?: boolean;
  setupRequired?: boolean;
  onClose: () => void;
  onAuthSuccess: (user: AuthUser, token: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, initialMode = 'login', teamEnabled=false, setupRequired=false, onClose, onAuthSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [accessCode,setAccessCode]=useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');setPassword('');setAccessCode('');
    }
  }, [open, initialMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : setupRequired ? '/api/auth/setup' : '/api/auth/register';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, ...(teamEnabled?setupRequired?{setupToken:accessCode}:{inviteToken:accessCode}:{}) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');
      onAuthSuccess(data.user, data.token);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 130,
        background: 'rgba(0,0,0,0.76)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
    >
      <div
        className="modal-enter card"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'login' ? 'Log in to Crawlix' : 'Create Crawlix account'}
        onClick={(e) => e.stopPropagation()}
        style={{ width: 'min(420px, 100%)', padding: 28, background: '#0c0c0f' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h2 style={{ fontSize: 20, fontWeight: 600 }}>{mode === 'login' ? 'Log in to Crawlix' : 'Create your account'}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close login modal"><X size={16} /></button>
        </div>

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {mode === 'register' && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Full name
              <div style={{ position: 'relative' }}>
                <User size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Morgan" className="input" style={{ width: '100%', paddingLeft: 34 }} />
              </div>
            </label>
          )}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Email
            <div style={{ position: 'relative' }}>
              <Mail size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="input" style={{ width: '100%', paddingLeft: 34 }} />
            </div>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Password
            <div style={{ position: 'relative' }}>
              <Lock size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
              <input autoComplete={mode==='register'?'new-password':'current-password'} required minLength={mode==='register' && teamEnabled?12:6} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode==='register' && teamEnabled?'Minimum 12 characters':'Your password'} className="input" style={{ width: '100%', paddingLeft: 34 }} />
            </div>
          </label>

          {mode==='register' && teamEnabled && <label style={{display:'grid',gap:6}}>{setupRequired?'Server setup code':'Invitation code'}<input className="input" type="password" value={accessCode} onChange={(event)=>setAccessCode(event.target.value)} required autoComplete="off"/></label>}
          {error && <div style={{ color: '#f87171', fontSize: 12.5 }}>{error}</div>}

          <button type="submit" className="btn btn-white" disabled={loading} style={{ marginTop: 4 }}>
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign in' : setupRequired?'Create owner account':teamEnabled?'Join workspace':'Create free account'}
          </button>
        </form>

        <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
            <ShieldCheck size={13} color="#4ade80" /> Salted password hashes and expiring team sessions
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
          >
            {mode === 'login' ? "Don't have an account? Sign up" : 'Already have an account? Log in'}
          </button>
        </div>
      </div>
    </div>
  );
};
