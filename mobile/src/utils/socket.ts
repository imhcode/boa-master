// ============================================================
// BY ONE AYO — Socket.IO Client Singleton
// WebSocket connection for real-time debate events
// ============================================================

import { io, Socket } from 'socket.io-client';

const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || 'http://localhost:3000';

// ─── Event Types ───────────────────────────────────────────
export interface ServerEvents {
  'debate:turn': (data: {
    debateId: string;
    agentName: string;
    message: string;
    type: string;
    strength: string;
  }) => void;

  'debate:tension': (data: {
    debateId: string;
    agentName: string;
    tension: number;
  }) => void;

  'debate:alignment': (data: {
    debateId: string;
    agentName: string;
    alignment: number;
  }) => void;

  'debate:clash': (data: {
    debateId: string;
    agent1: string;
    agent2: string;
    reason: string;
  }) => void;

  'debate:auto-attack': (data: {
    debateId: string;
    agentName: string;
    message: string;
    isBoss: boolean;
  }) => void;

  'debate:last-stand': (data: {
    debateId: string;
    allies: string[];
    opponents: string[];
  }) => void;

  'debate:coalition': (data: {
    debateId: string;
    members: string[];
  }) => void;

  'debate:end': (data: {
    debateId: string;
    result: {
      outcome: string;
      scores: Record<string, unknown>;
      xp: number;
    };
  }) => void;

  'debate:error': (data: { message: string; code?: string }) => void;
}

export interface ClientEvents {
  'debate:join': (data: { debateId: string }) => void;
  'debate:message': (data: { debateId: string; message: string; action?: string }) => void;
  'debate:leave': (data: { debateId: string }) => void;
}

// ─── Singleton ─────────────────────────────────────────────
class SocketManager {
  private socket: Socket<ServerEvents, ClientEvents> | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 1000;

  /** Connect to the WebSocket server */
  async connect(): Promise<void> {
    if (this.socket?.connected) return;

    const token = await this.getToken();

    this.socket = io(SOCKET_URL, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: token ? { token } : undefined,
      reconnection: true,
      reconnectionAttempts: this.maxReconnectAttempts,
      reconnectionDelay: this.reconnectDelay,
      reconnectionDelayMax: 30000,
      timeout: 10000,
    });

    this.socket.on('connect', () => {
      console.log('[Socket] Connected:', this.socket?.id);
      this.reconnectAttempts = 0;
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
    });

    this.socket.on('connect_error', (error) => {
      console.warn('[Socket] Connect error:', error.message);
      this.reconnectAttempts++;
    });

    return new Promise((resolve, reject) => {
      this.socket!.on('connect', () => resolve());
      this.socket!.on('connect_error', () => {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
          reject(new Error('Max reconnect attempts reached'));
        }
      });
    });
  }

  /** Disconnect from the WebSocket server */
  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }

  /** Get the raw socket instance */
  getSocket(): Socket<ServerEvents, ClientEvents> | null {
    return this.socket;
  }

  /** Whether the socket is currently connected */
  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }

  /** Join a debate room */
  joinDebate(debateId: string): void {
    this.socket?.emit('debate:join', { debateId });
  }

  /** Leave a debate room */
  leaveDebate(debateId: string): void {
    this.socket?.emit('debate:leave', { debateId });
  }

  /** Send a user message */
  sendMessage(debateId: string, message: string, action?: string): void {
    this.socket?.emit('debate:message', { debateId, message, action });
  }

  // ─── Event Subscriptions ────────────────────────────────

  onTurn(callback: ServerEvents['debate:turn']): void {
    this.socket?.on('debate:turn', callback);
  }

  onTension(callback: ServerEvents['debate:tension']): void {
    this.socket?.on('debate:tension', callback);
  }

  onAlignment(callback: ServerEvents['debate:alignment']): void {
    this.socket?.on('debate:alignment', callback);
  }

  onClash(callback: ServerEvents['debate:clash']): void {
    this.socket?.on('debate:clash', callback);
  }

  onAutoAttack(callback: ServerEvents['debate:auto-attack']): void {
    this.socket?.on('debate:auto-attack', callback);
  }

  onLastStand(callback: ServerEvents['debate:last-stand']): void {
    this.socket?.on('debate:last-stand', callback);
  }

  onCoalition(callback: ServerEvents['debate:coalition']): void {
    this.socket?.on('debate:coalition', callback);
  }

  onEnd(callback: ServerEvents['debate:end']): void {
    this.socket?.on('debate:end', callback);
  }

  onError(callback: ServerEvents['debate:error']): void {
    this.socket?.on('debate:error', callback);
  }

  // ─── Cleanup ────────────────────────────────────────────

  off(event: keyof ServerEvents, callback?: (...args: unknown[]) => void): void {
    if (callback) {
      this.socket?.off(event, callback as never);
    } else {
      this.socket?.removeAllListeners(event);
    }
  }

  /** Get auth token from storage */
  private async getToken(): Promise<string | undefined> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const SecureStore = require('expo-secure-store');
      return await SecureStore.getItemAsync('auth_token');
    } catch {
      return undefined;
    }
  }
}

// Singleton export
export const socketManager = new SocketManager();
export default socketManager;
