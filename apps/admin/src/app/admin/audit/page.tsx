'use client';

import { useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface AuditLog {
  id: string;
  actor_id: string;
  action: string;
  resource_type: string;
  resource_id: string;
  metadata: Record<string, unknown>;
  ip_address: string;
  created_at: string;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState('');
  const [authed, setAuthed] = useState(false);
  const [filterAction, setFilterAction] = useState('');

  const fetchLogs = async (pageNum: number) => {
    setLoading(true);
    try {
      let url = `${API_BASE}/api/v1/admin/audit-logs?page=${pageNum}&page_size=30`;
      if (filterAction) url += `&action=${filterAction}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed');
      const body = await res.json();
      setLogs(body.data.items);
      setTotal(body.data.total);
      setPage(pageNum);
      setAuthed(true);
    } catch {
      alert('Failed to fetch audit logs');
    } finally {
      setLoading(false);
    }
  };

  if (!authed) {
    return (
      <div>
        <h1 className="page-title">Audit Logs</h1>
        <div style={{ maxWidth: 400 }}>
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Admin JWT token"
            style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'white', fontSize: 14, marginBottom: 12, outline: 'none' }} />
          <button className="btn btn-primary" onClick={() => fetchLogs(1)}>Load Audit Logs</button>
        </div>
      </div>
    );
  }

  const actionColor = (action: string): string => {
    if (action.includes('CREATE') || action.includes('UPLOAD') || action.includes('JOIN')) return 'var(--success)';
    if (action.includes('DELETE') || action.includes('REJECT') || action.includes('REVOKE')) return 'var(--danger)';
    if (action.includes('APPROVE') || action.includes('UPGRADE')) return 'var(--info)';
    return 'var(--text-secondary)';
  };

  return (
    <div>
      <h1 className="page-title">Audit Logs</h1>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
        <input
          value={filterAction} onChange={(e) => setFilterAction(e.target.value)} placeholder="Filter by action..."
          style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'white', fontSize: 13, outline: 'none', width: 220 }}
        />
        <button className="btn btn-primary" onClick={() => fetchLogs(1)} style={{ fontSize: 13 }}>Apply</button>
      </div>

      {loading ? (
        <div className="loading">Loading logs...</div>
      ) : (
        <>
          <table className="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Resource</th>
                <th>Actor</th>
                <th>IP</th>
                <th>Metadata</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td>
                    <span style={{ color: actionColor(log.action), fontWeight: 600, fontSize: 12, fontFamily: 'monospace' }}>
                      {log.action}
                    </span>
                  </td>
                  <td style={{ fontSize: 12 }}>
                    <span style={{ color: 'var(--text-muted)' }}>{log.resource_type}/</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 11 }}>{log.resource_id?.slice(0, 8)}...</span>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--text-muted)' }}>{log.actor_id?.slice(0, 8)}...</td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{log.ip_address}</td>
                  <td style={{ fontSize: 11, color: 'var(--text-muted)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {JSON.stringify(log.metadata)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 24 }}>
            <button className="btn btn-primary" disabled={page <= 1} onClick={() => fetchLogs(page - 1)} style={{ opacity: page <= 1 ? 0.5 : 1 }}>← Prev</button>
            <span style={{ display: 'flex', alignItems: 'center', color: 'var(--text-muted)', fontSize: 14 }}>Page {page}</span>
            <button className="btn btn-primary" disabled={logs.length < 30} onClick={() => fetchLogs(page + 1)} style={{ opacity: logs.length < 30 ? 0.5 : 1 }}>Next →</button>
          </div>
        </>
      )}
    </div>
  );
}
