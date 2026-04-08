'use client';

import { useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface FeatureFlag {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  rollout_percentage: number;
}

export default function FeatureFlagsPage() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState('');
  const [authed, setAuthed] = useState(false);

  const fetchFlags = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/feature-flags`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed');
      const body = await res.json();
      setFlags(body.data);
      setAuthed(true);
    } catch {
      alert('Failed to fetch feature flags');
    } finally {
      setLoading(false);
    }
  };

  const toggleFlag = async (flag: FeatureFlag) => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/feature-flags/${flag.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enabled: !flag.enabled }),
      });
      if (!res.ok) throw new Error('Failed');
      const body = await res.json();
      setFlags((prev) => prev.map((f) => (f.id === flag.id ? body.data : f)));
    } catch {
      alert('Failed to update flag');
    }
  };

  const updateRollout = async (flagId: string, percentage: number) => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/feature-flags/${flagId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ rollout_percentage: percentage }),
      });
      if (!res.ok) throw new Error('Failed');
      const body = await res.json();
      setFlags((prev) => prev.map((f) => (f.id === flagId ? body.data : f)));
    } catch {
      alert('Failed to update rollout');
    }
  };

  if (!authed) {
    return (
      <div>
        <h1 className="page-title">Feature Flags</h1>
        <div style={{ maxWidth: 400 }}>
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Admin JWT token"
            style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'white', fontSize: 14, marginBottom: 12, outline: 'none' }} />
          <button className="btn btn-primary" onClick={fetchFlags}>Load Flags</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Feature Flags</h1>

      {loading ? (
        <div className="loading">Loading feature flags...</div>
      ) : flags.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: 60 }}>No feature flags configured</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {flags.map((flag) => (
            <div key={flag.id} style={{
              background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              borderRadius: 14, padding: 20,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{flag.name}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{flag.description}</div>
                </div>
                <div className="toggle-container">
                  <div className={`toggle ${flag.enabled ? 'active' : ''}`} onClick={() => toggleFlag(flag)} />
                </div>
              </div>

              {/* Rollout slider */}
              <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 60 }}>Rollout:</span>
                <input
                  type="range" min={0} max={100}
                  value={flag.rollout_percentage}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setFlags((prev) => prev.map((f) => (f.id === flag.id ? { ...f, rollout_percentage: val } : f)));
                  }}
                  onMouseUp={(e) => updateRollout(flag.id, parseInt((e.target as HTMLInputElement).value))}
                  style={{ flex: 1, accentColor: 'var(--accent)' }}
                />
                <span style={{
                  fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                  color: flag.rollout_percentage === 100 ? 'var(--success)' : 'var(--text-secondary)',
                  minWidth: 40, textAlign: 'right',
                }}>
                  {flag.rollout_percentage}%
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
