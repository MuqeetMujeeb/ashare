export interface TokenStorage {
  getAccessToken: () => Promise<string | null>;
  getRefreshToken: () => Promise<string | null>;
  setTokens: (accessToken: string, refreshToken: string) => Promise<void>;
  clearTokens: () => Promise<void>;
}

export interface AshareApiClientConfig {
  baseUrl: string;
  tokenStorage: TokenStorage;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T;
  error?: { code: string; message: string };
}

export class AshareApiClient {
  private baseUrl: string;
  private tokenStorage: TokenStorage;
  private isRefreshing = false;

  constructor(config: AshareApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.tokenStorage = config.tokenStorage;
  }

  private async request<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    options?: { skipAuth?: boolean },
  ): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (!options?.skipAuth) {
      const token = await this.tokenStorage.getAccessToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    const fetchOptions: RequestInit = {
      method,
      headers,
    };

    if (body && method !== 'GET') {
      fetchOptions.body = JSON.stringify(body);
    }

    let response = await fetch(`${this.baseUrl}${path}`, fetchOptions);

    // Auto-refresh on 401
    if (response.status === 401 && !options?.skipAuth && !this.isRefreshing) {
      const refreshed = await this.tryRefreshToken();
      if (refreshed) {
        const newToken = await this.tokenStorage.getAccessToken();
        headers['Authorization'] = `Bearer ${newToken}`;
        response = await fetch(`${this.baseUrl}${path}`, { ...fetchOptions, headers });
      }
    }

    const data = (await response.json()) as any;

    if (!response.ok) {
      const error = new Error(data?.error?.message || `Request failed with ${response.status}`);
      (error as Error & { code: string }).code = data?.error?.code || 'UNKNOWN_ERROR';
      throw error;
    }

    return data as ApiResponse<T>;
  }

  private async tryRefreshToken(): Promise<boolean> {
    this.isRefreshing = true;
    try {
      const refreshToken = await this.tokenStorage.getRefreshToken();
      if (!refreshToken) return false;

      const response = await fetch(`${this.baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (!response.ok) {
        await this.tokenStorage.clearTokens();
        return false;
      }

      const data = (await response.json()) as any;
      await this.tokenStorage.setTokens(data.data.access_token, data.data.refresh_token);
      return true;
    } catch {
      await this.tokenStorage.clearTokens();
      return false;
    } finally {
      this.isRefreshing = false;
    }
  }

  // ── Auth ──

  auth = {
    login: (email: string, password: string) =>
      this.request('POST', '/api/v1/auth/login', { email, password }, { skipAuth: true }),

    register: (email: string, password: string, name: string) =>
      this.request('POST', '/api/v1/auth/register', { email, password, name }, { skipAuth: true }),

    logout: (refreshToken: string) =>
      this.request('POST', '/api/v1/auth/logout', { refresh_token: refreshToken }),

    refresh: (refreshToken: string) =>
      this.request('POST', '/api/v1/auth/refresh', { refresh_token: refreshToken }, { skipAuth: true }),
  };

  // ── Users ──

  users = {
    getMe: () => this.request('GET', '/api/v1/auth/me'),
  };

  // ── Projects ──

  projects = {
    list: (page = 1, pageSize = 20) =>
      this.request('GET', `/api/v1/projects?page=${page}&page_size=${pageSize}`),

    get: (id: string) =>
      this.request('GET', `/api/v1/projects/${id}`),

    create: (name: string, description?: string) =>
      this.request('POST', '/api/v1/projects', { name, description }),

    listSessions: (projectId: string, page = 1) =>
      this.request('GET', `/api/v1/projects/${projectId}/sessions?page=${page}`),

    createSession: (projectId: string, title: string) =>
      this.request('POST', `/api/v1/projects/${projectId}/sessions`, { title }),

    getManifest: (projectId: string) =>
      this.request('GET', `/api/v1/projects/${projectId}/manifest`),
  };

  // ── Collab ──

  collab = {
    listVersions: (projectId: string, page = 1) =>
      this.request('GET', `/api/v1/projects/${projectId}/versions?page=${page}`),

    createVersion: (projectId: string, body: {
      title: string; storage_key: string; size_bytes: number;
      duration_ms?: number; session_id?: string;
    }) =>
      this.request('POST', `/api/v1/projects/${projectId}/versions`, body),

    approveVersion: (projectId: string, versionId: string) =>
      this.request('POST', `/api/v1/projects/${projectId}/versions/${versionId}/approve`),

    rejectVersion: (projectId: string, versionId: string, reason?: string) =>
      this.request('POST', `/api/v1/projects/${projectId}/versions/${versionId}/reject`, { reason }),

    listComments: (projectId: string, params?: { versionId?: string; clipId?: string; page?: number }) =>
      this.request('GET', `/api/v1/projects/${projectId}/comments?${new URLSearchParams(params as Record<string, string>)}`),

    createComment: (projectId: string, body: {
      body: string; version_id?: string; clip_id?: string;
      timecode_ms?: number; parent_id?: string;
    }) =>
      this.request('POST', `/api/v1/projects/${projectId}/comments`, body),

    deleteComment: (projectId: string, commentId: string) =>
      this.request('DELETE', `/api/v1/projects/${projectId}/comments/${commentId}`),

    createInvite: (projectId: string, email: string, role: 'editor' | 'viewer') =>
      this.request('POST', `/api/v1/projects/${projectId}/invites`, { email, role }),

    acceptInvite: (token: string) =>
      this.request('POST', `/api/v1/projects/invites/${token}/accept`),
  };

  // ── Billing ──

  billing = {
    createCheckout: (plan: string, billingCycle: 'monthly' | 'annual') =>
      this.request('POST', '/api/v1/billing/checkout', { plan, billing_cycle: billingCycle }),

    createPortal: () =>
      this.request('POST', '/api/v1/billing/portal'),

    getSubscription: () =>
      this.request('GET', '/api/v1/billing/subscription'),
  };
}
