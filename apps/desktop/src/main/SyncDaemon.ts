import { watch, FSWatcher } from 'chokidar';
import { createWriteStream, existsSync, mkdirSync } from 'fs';
import { readFile, writeFile, stat } from 'fs/promises';
import path from 'path';
import https from 'https';
import http from 'http';
import { createHash } from 'crypto';
import type { ProjectManifest, ManifestEntry } from '@ashare/types';

const API_BASE = process.env.API_URL || 'http://localhost:4000';
const SYNC_INTERVAL_MS = 30_000; // 30 seconds
const MANIFEST_FILE = '.ashare-manifest.json';

export class SyncDaemon {
  private projectId: string;
  private localPath: string;
  private apiToken: string;
  private watcher: FSWatcher | null = null;
  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private _isRunning = false;
  private _lastSyncTime: string | null = null;
  private _syncedFileCount = 0;
  private localManifest: Map<string, string> = new Map(); // filename -> sha256

  constructor(projectId: string, localPath: string, apiToken: string) {
    this.projectId = projectId;
    this.localPath = localPath;
    this.apiToken = apiToken;
  }

  get isRunning(): boolean {
    return this._isRunning;
  }

  get lastSyncTime(): string | null {
    return this._lastSyncTime;
  }

  get syncedFileCount(): number {
    return this._syncedFileCount;
  }

  async start(): Promise<void> {
    if (this._isRunning) return;

    // Ensure local directory exists
    if (!existsSync(this.localPath)) {
      mkdirSync(this.localPath, { recursive: true });
    }

    // Load local manifest
    await this.loadLocalManifest();

    // Initial sync
    await this.sync();

    // Watch for local file changes
    this.watcher = watch(this.localPath, {
      ignored: [/(^|[/\\])\../, '**/*.tmp', '**/*.partial'],
      persistent: true,
      ignoreInitial: true,
    });

    this.watcher.on('add', (filePath) => this.handleLocalAdd(filePath));
    this.watcher.on('change', (filePath) => this.handleLocalChange(filePath));

    // Periodic sync
    this.syncTimer = setInterval(() => this.sync(), SYNC_INTERVAL_MS);

    this._isRunning = true;
    console.info(`Sync daemon started for project ${this.projectId} watching ${this.localPath}`);
  }

  async stop(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }

    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }

    this._isRunning = false;
    console.info('Sync daemon stopped');
  }

  async forceSync(): Promise<void> {
    await this.sync();
  }

  private async sync(): Promise<void> {
    try {
      // Fetch remote manifest
      const remoteManifest = await this.fetchRemoteManifest();

      let downloadCount = 0;

      for (const entry of remoteManifest.clips) {
        const localFile = path.join(this.localPath, this.buildLocalFileName(entry));
        const localHash = this.localManifest.get(entry.filename);

        // Skip if local file matches remote hash
        if (localHash === entry.sha256_hash) {
          continue;
        }

        // Download from API
        const downloadUrl = await this.getDownloadUrl(entry.clip_id);
        await this.downloadFile(downloadUrl, localFile);

        // Verify downloaded file hash
        const fileHash = await this.computeFileHash(localFile);
        if (fileHash !== entry.sha256_hash) {
          console.error(`Hash mismatch for ${entry.filename}: expected ${entry.sha256_hash}, got ${fileHash}`);
          continue;
        }

        this.localManifest.set(entry.filename, entry.sha256_hash);
        downloadCount++;
      }

      this._syncedFileCount = this.localManifest.size;
      this._lastSyncTime = new Date().toISOString();

      // Persist local manifest
      await this.saveLocalManifest();

      if (downloadCount > 0) {
        console.info(`Synced ${downloadCount} new file(s) for project ${this.projectId}`);
      }
    } catch (error) {
      console.error('Sync failed:', error);
    }
  }

  private buildLocalFileName(entry: ManifestEntry): string {
    const sessionSlug = (entry.session_title || 'session').replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    return `${sessionSlug}/${entry.filename}`;
  }

  private async fetchRemoteManifest(): Promise<ProjectManifest> {
    const url = `${API_BASE}/api/v1/projects/${this.projectId}/manifest`;
    const response = await this.httpGet(url);
    const body = JSON.parse(response);
    return body.data as ProjectManifest;
  }

  private async getDownloadUrl(clipId: string): Promise<string> {
    const url = `${API_BASE}/api/v1/projects/${this.projectId}/clips/${clipId}/download`;
    const response = await this.httpGet(url);
    const body = JSON.parse(response);
    return body.data.download_url;
  }

  private httpGet(url: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      client.get(url, {
        headers: { Authorization: `Bearer ${this.apiToken}` },
      }, (res) => {
        let data = '';
        res.on('data', (chunk: Buffer) => { data += chunk.toString(); });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${data}`));
          } else {
            resolve(data);
          }
        });
        res.on('error', reject);
      }).on('error', reject);
    });
  }

  private downloadFile(url: string, destPath: string): Promise<void> {
    const dir = path.dirname(destPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      client.get(url, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          const redirectUrl = res.headers.location;
          if (redirectUrl) {
            this.downloadFile(redirectUrl, destPath).then(resolve).catch(reject);
            return;
          }
        }

        const fileStream = createWriteStream(destPath);
        res.pipe(fileStream);
        fileStream.on('finish', () => { fileStream.close(); resolve(); });
        fileStream.on('error', reject);
      }).on('error', reject);
    });
  }

  private async computeFileHash(filePath: string): Promise<string> {
    const content = await readFile(filePath);
    return createHash('sha256').update(content).digest('hex');
  }

  private async loadLocalManifest(): Promise<void> {
    const manifestPath = path.join(this.localPath, MANIFEST_FILE);
    try {
      if (existsSync(manifestPath)) {
        const raw = await readFile(manifestPath, 'utf-8');
        const data = JSON.parse(raw) as Array<{ filename: string; hash: string }>;
        for (const entry of data) {
          this.localManifest.set(entry.filename, entry.hash);
        }
      }
    } catch {
      this.localManifest.clear();
    }
  }

  private async saveLocalManifest(): Promise<void> {
    const manifestPath = path.join(this.localPath, MANIFEST_FILE);
    const data = Array.from(this.localManifest.entries()).map(([filename, hash]) => ({ filename, hash }));
    await writeFile(manifestPath, JSON.stringify(data, null, 2), 'utf-8');
  }

  private handleLocalAdd(filePath: string): void {
    console.info(`Local file added: ${filePath}`);
    // Future: upload new local files to the project
  }

  private handleLocalChange(filePath: string): void {
    console.info(`Local file changed: ${filePath}`);
    // Future: detect conflicts and upload changes
  }
}
