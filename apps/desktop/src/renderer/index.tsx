import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { AshareAPI } from '../preload/index';

declare global {
  interface Window {
    ashare: AshareAPI;
  }
}

interface SyncStatus {
  isRunning: boolean;
  lastSync: string | null;
  syncedFiles: number;
}

function App() {
  const [projectId, setProjectId] = useState('');
  const [localPath, setLocalPath] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [status, setStatus] = useState<SyncStatus>({ isRunning: false, lastSync: null, syncedFiles: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const s = await window.ashare.sync.status();
        setStatus(s);
      } catch {
        // Ignore polling errors
      }
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  const handleStart = async () => {
    if (!projectId || !localPath || !apiToken) {
      setError('All fields are required');
      return;
    }
    setError('');
    try {
      await window.ashare.sync.start({ projectId, localPath, apiToken });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start sync');
    }
  };

  const handleStop = async () => {
    try {
      await window.ashare.sync.stop();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to stop sync');
    }
  };

  const handleForceSync = async () => {
    try {
      await window.ashare.sync.forceSync();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to force sync');
    }
  };

  return (
    <div style={styles.app}>
      {/* Custom title bar */}
      <div style={styles.titleBar}>
        <div style={styles.titleBarDrag}>
          <span style={styles.titleBarText}>Ashare Sync</span>
        </div>
        <div style={styles.titleBarButtons}>
          <button style={styles.titleBtn} onClick={() => window.ashare.window.minimize()}>−</button>
          <button style={styles.titleBtn} onClick={() => window.ashare.window.maximize()}>□</button>
          <button style={{ ...styles.titleBtn, ...styles.titleBtnClose }} onClick={() => window.ashare.window.close()}>×</button>
        </div>
      </div>

      <div style={styles.content}>
        {/* Status indicator */}
        <div style={styles.statusCard}>
          <div style={styles.statusRow}>
            <div style={{ ...styles.statusDot, backgroundColor: status.isRunning ? '#00b894' : '#636e72' }} />
            <span style={styles.statusLabel}>{status.isRunning ? 'Syncing' : 'Stopped'}</span>
          </div>
          <div style={styles.statusMeta}>
            <span>{status.syncedFiles} files synced</span>
            {status.lastSync && <span>Last: {new Date(status.lastSync).toLocaleTimeString()}</span>}
          </div>
        </div>

        {/* Config form */}
        {!status.isRunning && (
          <div style={styles.form}>
            <label style={styles.label}>Project ID</label>
            <input style={styles.input} value={projectId} onChange={(e) => setProjectId(e.target.value)} placeholder="Enter project UUID" />

            <label style={styles.label}>Local Folder Path</label>
            <input style={styles.input} value={localPath} onChange={(e) => setLocalPath(e.target.value)} placeholder="/Users/you/Videos/ProjectName" />

            <label style={styles.label}>API Token</label>
            <input style={styles.input} type="password" value={apiToken} onChange={(e) => setApiToken(e.target.value)} placeholder="Paste your JWT access token" />
          </div>
        )}

        {error && <div style={styles.error}>{error}</div>}

        {/* Actions */}
        <div style={styles.actions}>
          {status.isRunning ? (
            <>
              <button style={styles.secondaryBtn} onClick={handleForceSync}>Force Sync</button>
              <button style={styles.dangerBtn} onClick={handleStop}>Stop Sync</button>
            </>
          ) : (
            <button style={styles.primaryBtn} onClick={handleStart}>Start Sync</button>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  app: { height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#0a0a1a', color: '#fff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
  titleBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 38, backgroundColor: '#111', borderBottom: '1px solid #2a2a4e', paddingLeft: 80 },
  titleBarDrag: { flex: 1, WebkitAppRegion: 'drag' as any, height: '100%', display: 'flex', alignItems: 'center' },
  titleBarText: { fontSize: 13, fontWeight: 600, color: '#888' },
  titleBarButtons: { display: 'flex', WebkitAppRegion: 'no-drag' as any },
  titleBtn: { width: 46, height: 38, border: 'none', background: 'transparent', color: '#888', fontSize: 16, cursor: 'pointer' },
  titleBtnClose: { color: '#888' },
  content: { flex: 1, padding: 24, overflowY: 'auto' },
  statusCard: { backgroundColor: '#1a1a2e', borderRadius: 14, padding: 20, border: '1px solid #2a2a4e', marginBottom: 24 },
  statusRow: { display: 'flex', alignItems: 'center', gap: 10 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusLabel: { fontSize: 18, fontWeight: 700 },
  statusMeta: { display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: 13, color: '#888' },
  form: { display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 },
  label: { fontSize: 13, fontWeight: 600, color: '#aaa', marginBottom: -4 },
  input: { backgroundColor: '#1a1a2e', border: '1px solid #2a2a4e', borderRadius: 10, padding: '12px 14px', fontSize: 14, color: '#fff', outline: 'none' },
  error: { backgroundColor: '#e74c3c20', border: '1px solid #e74c3c40', borderRadius: 10, padding: '10px 14px', fontSize: 13, color: '#e74c3c', marginBottom: 16 },
  actions: { display: 'flex', gap: 12 },
  primaryBtn: { flex: 1, backgroundColor: '#6c5ce7', border: 'none', borderRadius: 12, padding: '14px 0', fontSize: 15, fontWeight: 700, color: '#fff', cursor: 'pointer' },
  secondaryBtn: { flex: 1, backgroundColor: '#2a2a4e', border: 'none', borderRadius: 12, padding: '14px 0', fontSize: 15, fontWeight: 700, color: '#fff', cursor: 'pointer' },
  dangerBtn: { flex: 1, backgroundColor: '#e74c3c', border: 'none', borderRadius: 12, padding: '14px 0', fontSize: 15, fontWeight: 700, color: '#fff', cursor: 'pointer' },
};

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(<App />);
}
