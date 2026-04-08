import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const API_BASE = process.env.API_URL || 'http://localhost:4000';

let accessToken = '';
let refreshToken = '';
let userId = '';

const testUser = {
  email: `test-${Date.now()}@ashare-test.io`,
  password: 'Test1234!@#$',
  name: 'Integration Test User',
};

describe('Auth API', () => {
  describe('POST /api/v1/auth/register', () => {
    it('should register a new user', async () => {
      const res = await fetch(`${API_BASE}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testUser),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.user.email).toBe(testUser.email);
      expect(body.data.user.name).toBe(testUser.name);
      expect(body.data.user.plan).toBe('free');
      expect(body.data.access_token).toBeDefined();
      expect(body.data.refresh_token).toBeDefined();

      accessToken = body.data.access_token;
      refreshToken = body.data.refresh_token;
      userId = body.data.user.id;
    });

    it('should reject duplicate email', async () => {
      const res = await fetch(`${API_BASE}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testUser),
      });

      expect(res.status).toBe(409);
      const body = await res.json();
      expect(body.success).toBe(false);
    });

    it('should reject weak password', async () => {
      const res = await fetch(`${API_BASE}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'weak@test.io', password: '123', name: 'Weak' }),
      });

      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('should login with valid credentials', async () => {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testUser.email, password: testUser.password }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.access_token).toBeDefined();
      expect(body.data.refresh_token).toBeDefined();

      accessToken = body.data.access_token;
      refreshToken = body.data.refresh_token;
    });

    it('should reject invalid password', async () => {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testUser.email, password: 'wrong' }),
      });

      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('should rotate tokens', async () => {
      const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.access_token).toBeDefined();
      expect(body.data.refresh_token).toBeDefined();
      // Old refresh token should be different from new one
      expect(body.data.refresh_token).not.toBe(refreshToken);

      accessToken = body.data.access_token;
      refreshToken = body.data.refresh_token;
    });
  });
});

describe('Projects API', () => {
  let projectId = '';

  describe('POST /api/v1/projects', () => {
    it('should create a project', async () => {
      const res = await fetch(`${API_BASE}/api/v1/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ name: 'Test Project', description: 'Integration test project' }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.name).toBe('Test Project');
      projectId = body.data.id;
    });

    it('should require authentication', async () => {
      const res = await fetch(`${API_BASE}/api/v1/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Unauthorized Project' }),
      });

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/v1/projects', () => {
    it('should list user projects', async () => {
      const res = await fetch(`${API_BASE}/api/v1/projects`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(Array.isArray(body.data.items)).toBe(true);
      expect(body.data.items.length).toBeGreaterThan(0);
    });
  });

  describe('GET /api/v1/projects/:id', () => {
    it('should get project by id', async () => {
      const res = await fetch(`${API_BASE}/api/v1/projects/${projectId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.id).toBe(projectId);
      expect(body.data.name).toBe('Test Project');
    });
  });

  describe('POST /api/v1/projects/:id/sessions', () => {
    it('should create a recording session', async () => {
      const res = await fetch(`${API_BASE}/api/v1/projects/${projectId}/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ title: 'Test Session' }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.title).toBe('Test Session');
      expect(body.data.project_id).toBe(projectId);
    });
  });

  describe('POST /api/v1/projects/:id/comments', () => {
    it('should create a comment', async () => {
      const res = await fetch(`${API_BASE}/api/v1/projects/${projectId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ body: 'Great take! Keep this one.' }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.data.body).toBe('Great take! Keep this one.');
    });
  });
});

describe('Health Check', () => {
  it('should return healthy status', async () => {
    const res = await fetch(`${API_BASE}/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
  });
});
