import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import type { IncomingMessage } from 'http';
import jwt from 'jsonwebtoken';
import type { JwtPayload, WsMessage } from '@ashare/types';
import { WsEventType } from '@ashare/types';

interface AuthenticatedClient {
  ws: WebSocket;
  userId: string;
  projectId: string;
  email: string;
}

export class WebSocketGateway {
  private wss: WebSocketServer | null = null;
  private clients: Map<string, Set<AuthenticatedClient>> = new Map(); // projectId -> clients

  initialize(server: Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      this.handleConnection(ws, req);
    });

    console.info('WebSocket gateway initialized');
  }

  private handleConnection(ws: WebSocket, req: IncomingMessage): void {
    const url = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
    const projectId = url.searchParams.get('project_id');
    const token = url.searchParams.get('token');

    if (!projectId || !token) {
      ws.close(4001, 'Missing project_id or token');
      return;
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      ws.close(4500, 'Server configuration error');
      return;
    }

    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, jwtSecret) as JwtPayload;
    } catch {
      ws.close(4003, 'Invalid or expired token');
      return;
    }

    const client: AuthenticatedClient = {
      ws,
      userId: payload.sub,
      projectId,
      email: payload.email,
    };

    // Add to project subscribers
    if (!this.clients.has(projectId)) {
      this.clients.set(projectId, new Set());
    }
    this.clients.get(projectId)!.add(client);

    console.info(`WebSocket client connected: user=${payload.email}, project=${projectId}`);

    // Handle ping/pong
    ws.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString()) as WsMessage;
        if (message.type === WsEventType.PING) {
          ws.send(JSON.stringify({
            type: WsEventType.PONG,
            payload: {},
            timestamp: new Date().toISOString(),
          }));
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      const projectClients = this.clients.get(projectId);
      if (projectClients) {
        projectClients.delete(client);
        if (projectClients.size === 0) {
          this.clients.delete(projectId);
        }
      }
      console.info(`WebSocket client disconnected: user=${payload.email}, project=${projectId}`);
    });

    ws.on('error', (err: Error) => {
      console.error(`WebSocket error for user ${payload.email}:`, err.message);
    });
  }

  broadcastToProject(projectId: string, message: WsMessage): void {
    const projectClients = this.clients.get(projectId);
    if (!projectClients) return;

    const data = JSON.stringify(message);

    for (const client of projectClients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(data);
      }
    }
  }

  sendToUser(userId: string, message: WsMessage): void {
    const data = JSON.stringify(message);

    for (const [_projectId, projectClients] of this.clients) {
      for (const client of projectClients) {
        if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(data);
        }
      }
    }
  }

  getConnectedClients(projectId: string): number {
    return this.clients.get(projectId)?.size || 0;
  }

  getTotalConnections(): number {
    let total = 0;
    for (const clients of this.clients.values()) {
      total += clients.size;
    }
    return total;
  }
}

export const wsGateway = new WebSocketGateway();
