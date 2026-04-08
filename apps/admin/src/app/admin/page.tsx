'use client';

import { useEffect, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface DashboardStats {
  total_users: number;
  total_projects: number;
  total_clips: number;
  total_storage_bytes: number;
  active_subscriptions: number;
  recent_signups_30d: number;
  plan_breakdown: Array<{ plan: string; count: number }>;
}

async function fetchStats(token: string): Promise<DashboardStats> {
  const res = await fetch(`${API_BASE}/api/v1/admin/stats`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Failed to fetch stats');
  const body = await res.json();
  return body.data;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState('');
  const [authed, setAuthed] = useState(false);

  const handleAuth = async () => {
    try {
      setLoading(true);
      const data = await fetchStats(token);
      setStats(data);
      setAuthed(true);
      setLoading(false);
    } catch {
      alert('Invalid token or insufficient permissions');
      setLoading(false);
    }
  };

  if (!authed) {
    return (
      <div>
        <h1 className="page-title">Admin Dashboard</h1>
        <div style={{ maxWidth: 400 }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>Enter your admin JWT token to access the dashboard.</p>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Admin JWT token"
            style={{
              width: '100%', padding: '12px 14px', borderRadius: 10,
              border: '1px solid var(--border)', background: 'var(--bg-secondary)',
              color: 'white', fontSize: 14, marginBottom: 12, outline: 'none',
            }}
          />
          <button className="btn btn-primary" onClick={handleAuth} disabled={loading}>
            {loading ? 'Authenticating...' : 'Access Dashboard'}
          </button>
        </div>
      </div>
    );
  }

  if (!stats) return <div className="loading">Loading dashboard...</div>;

  const planColors: Record<string, string> = {
    free: '#b2bec3', creator: '#6c5ce7', pro: '#0984e3', team: '#00b894',
  };

  return (
    <div>
      <h1 className="page-title">Dashboard</h1>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Users</div>
          <div className="stat-value accent">{stats.total_users.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Projects</div>
          <div className="stat-value info">{stats.total_projects.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Clips</div>
          <div className="stat-value">{stats.total_clips.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Storage Used</div>
          <div className="stat-value warning">{formatBytes(stats.total_storage_bytes)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Subscriptions</div>
          <div className="stat-value success">{stats.active_subscriptions.toLocaleString()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Signups (30d)</div>
          <div className="stat-value accent">{stats.recent_signups_30d.toLocaleString()}</div>
        </div>
      </div>

      <div className="chart-container">
        <div className="chart-title">Plan Distribution</div>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          {stats.plan_breakdown.map((p) => (
            <div key={p.plan} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 12, height: 12, borderRadius: 4,
                backgroundColor: planColors[p.plan] || '#666',
              }} />
              <span style={{ fontSize: 14, fontWeight: 600 }}>{p.plan}</span>
              <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>{p.count}</span>
            </div>
          ))}
        </div>

        {/* Bar chart */}
        <div style={{ display: 'flex', gap: 12, marginTop: 20, alignItems: 'flex-end', height: 120 }}>
          {stats.plan_breakdown.map((p) => {
            const maxCount = Math.max(...stats.plan_breakdown.map((x) => x.count), 1);
            const height = (p.count / maxCount) * 100;
            return (
              <div key={p.plan} style={{ flex: 1, textAlign: 'center' }}>
                <div style={{
                  height: `${height}%`, minHeight: 4,
                  backgroundColor: planColors[p.plan] || '#666',
                  borderRadius: '6px 6px 0 0',
                  transition: 'height 0.3s ease',
                }} />
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>{p.plan}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
