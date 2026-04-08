'use client';

import { useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface User {
  id: string;
  email: string;
  name: string;
  plan: string;
  plan_status: string;
  storage_used_bytes: number;
  storage_quota_bytes: number;
  role: string;
  created_at: string;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState('');
  const [authed, setAuthed] = useState(false);

  const fetchUsers = async (pageNum: number) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/users?page=${pageNum}&page_size=25`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed');
      const body = await res.json();
      setUsers(body.data.items);
      setTotal(body.data.total);
      setPage(pageNum);
      setAuthed(true);
    } catch {
      alert('Failed to fetch users');
    } finally {
      setLoading(false);
    }
  };

  if (!authed) {
    return (
      <div>
        <h1 className="page-title">Users</h1>
        <div style={{ maxWidth: 400 }}>
          <input
            type="password" value={token} onChange={(e) => setToken(e.target.value)}
            placeholder="Admin JWT token"
            style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'white', fontSize: 14, marginBottom: 12, outline: 'none' }}
          />
          <button className="btn btn-primary" onClick={() => fetchUsers(1)}>Load Users</button>
        </div>
      </div>
    );
  }

  const planBadgeClass = (plan: string) => `badge badge-${plan}`;

  return (
    <div>
      <h1 className="page-title">Users <span style={{ fontSize: 16, color: 'var(--text-muted)', fontWeight: 400 }}>({total.toLocaleString()})</span></h1>

      {loading ? (
        <div className="loading">Loading users...</div>
      ) : (
        <>
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Plan</th>
                <th>Role</th>
                <th>Storage</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td style={{ fontWeight: 600 }}>{user.name}</td>
                  <td style={{ color: 'var(--text-secondary)' }}>{user.email}</td>
                  <td><span className={planBadgeClass(user.plan)}>{user.plan}</span></td>
                  <td><span className={`badge ${user.role === 'admin' ? 'badge-pro' : 'badge-free'}`}>{user.role}</span></td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
                    {formatBytes(user.storage_used_bytes)} / {formatBytes(user.storage_quota_bytes)}
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{new Date(user.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 24 }}>
            <button className="btn btn-primary" disabled={page <= 1} onClick={() => fetchUsers(page - 1)} style={{ opacity: page <= 1 ? 0.5 : 1 }}>← Prev</button>
            <span style={{ display: 'flex', alignItems: 'center', color: 'var(--text-muted)', fontSize: 14 }}>Page {page} of {Math.ceil(total / 25)}</span>
            <button className="btn btn-primary" disabled={page * 25 >= total} onClick={() => fetchUsers(page + 1)} style={{ opacity: page * 25 >= total ? 0.5 : 1 }}>Next →</button>
          </div>
        </>
      )}
    </div>
  );
}
