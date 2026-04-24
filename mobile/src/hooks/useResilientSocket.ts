// ============================================================
// BY ONE AYO — useResilientSocket Hook
// Enhanced WebSocket with exponential backoff reconnection,
// message queueing, heartbeat, stale detection, and offline handling
// ============================================================

import { useEffect, useRef, useState, useCallback } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { io, Socket } from 'socket.io-client';

import type {
  DebateMessage,
  TensionUpdateEvent,
  AlignmentUpdateEvent,
  AutoAttackTelegraphEvent,
  AutoAttackEvent,
  CoalitionEvent,
  LastStandPhaseEvent,
  UserAction,
} from '../types';

// --- Config ---
const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL ?? 'http://localhost:3000';
const HEARTBEAT_INTERVAL_MS = 30_000;
const PONG_TIMEOUT_MS = 10_000;
const MAX_RETRY_ATTEMPTS = 10;
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30_000;

// --- Types ---

export type ConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';

export interface ResilientSocketEvents {
  onTensionUpdate: (data: TensionUpdateEvent) => void;
  onAlignmentUpdate: (data: AlignmentUpdateEvent) => void;
  onAutoAttackTelegraph: (data: AutoAttackTelegraphEvent) => void;
  onAutoAttack: (data: AutoAttackEvent) => void;
  onCoalition: (data: CoalitionEvent) => void;
  onLastStand: (data: LastStandPhaseEvent) => void;
  onEnd: (data: { result: unknown }) => void;
  onError: (data: string) => void;
  onConnectionStatusChange: (data: ConnectionStatus) => void;
}

interface QueuedMessage {
  event: string;
  data: Record<string, unknown>;
}

// --- Network detection (no extra dependency) ---

function useNetworkAvailability(): boolean {
  // On native, assume connected unless AppState tells us otherwise.
  // A more robust solution would use @react-native-community/netinfo,
  // but this avoids the extra dependency. The heartbeat + pong timeout
  // handles stale connections regardless.
  return true;
}

// --- Hook ---

type UseResilientSocketOptions = {
  debateId: string;
  events?: Partial<ResilientSocketEvents>;
};

export default function useResilientSocket({ debateId, events }: UseResilientSocketOptions) {
  const socketRef = useRef<Socket | null>(null);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messageQueueRef = useRef<QueuedMessage[]>([]);
  const mountedRef = useRef(true);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [retryCount, setRetryCount] = useState(0);
  const isNetworkAvailable = useNetworkAvailability();

  // --- Exponential backoff delay ---
  const getBackoffDelay = useCallback((attempt: number): number => {
    const delay = BASE_DELAY_MS * Math.pow(2, attempt);
    return Math.min(delay, MAX_DELAY_MS);
  }, []);

  // --- Clear all timers ---
  const clearAllTimers = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    if (pongTimerRef.current) {
      clearTimeout(pongTimerRef.current);
      pongTimerRef.current = null;
    }
  }, []);

  // --- Send queued messages ---
  const flushMessageQueue = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected) return;

    while (messageQueueRef.current.length > 0) {
      const msg = messageQueueRef.current.shift();
      if (msg) {
        socket.emit(msg.event, msg.data);
      }
    }
  }, []);

  // --- Schedule reconnect ---
  const scheduleReconnect = useCallback(() => {
    if (!mountedRef.current) return;

    const count = retryCountRef.current;
    if (count >= MAX_RETRY_ATTEMPTS) {
      setConnectionStatus('disconnected');
      return;
    }

    const delay = getBackoffDelay(count);
    setConnectionStatus('reconnecting');
    setRetryCount(count + 1);

    retryTimerRef.current = setTimeout(() => {
      if (!mountedRef.current) return;
      // Don't reconnect if app is in background
      if (appStateRef.current !== 'active') return;
      retryCountRef.current = count + 1;
      socketRef.current?.connect();
    }, delay);
  }, [getBackoffDelay]);

  // --- Heartbeat: send ping, expect pong ---
  const startHeartbeat = useCallback(() => {
    stopHeartbeat();

    heartbeatTimerRef.current = setInterval(() => {
      const socket = socketRef.current;
      if (!socket?.connected) return;

      socket.emit('ping');

      // Expect pong within PONG_TIMEOUT_MS
      pongTimerRef.current = setTimeout(() => {
        // No pong received — connection is stale
        socket.disconnect();
      }, PONG_TIMEOUT_MS);
    }, HEARTBEAT_INTERVAL_MS);
  }, []);

  const stopHeartbeat = useCallback(() => {
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    if (pongTimerRef.current) {
      clearTimeout(pongTimerRef.current);
      pongTimerRef.current = null;
    }
  }, []);

  // --- Connect ---
  useEffect(() => {
    mountedRef.current = true;
    retryCountRef.current = 0;

    const socket = io(`${SOCKET_URL}/debate`, {
      transports: ['websocket'],
      autoConnect: true,
      reconnection: false, // We handle reconnection ourselves
      timeout: 10000,
    });

    socketRef.current = socket;

    // --- Connection ---
    socket.on('connect', () => {
      if (!mountedRef.current) return;
      retryCountRef.current = 0;
      setRetryCount(0);
      setConnectionStatus('connected');
      socket.emit('debate:join', { debateId });
      flushMessageQueue();
      startHeartbeat();
      events?.onConnectionStatusChange?.('connected');
    });

    socket.on('disconnect', (reason) => {
      if (!mountedRef.current) return;
      stopHeartbeat();
      setConnectionStatus('disconnected');
      events?.onConnectionStatusChange?.('disconnected');

      // Only auto-reconnect if not manually disconnected
      if (reason !== 'io client disconnect') {
        scheduleReconnect();
      }
    });

    socket.on('connect_error', () => {
      if (!mountedRef.current) return;
      scheduleReconnect();
    });

    // --- Pong from heartbeat ---
    socket.on('pong', () => {
      if (pongTimerRef.current) {
        clearTimeout(pongTimerRef.current);
        pongTimerRef.current = null;
      }
    });

    // --- Tension ---
    socket.on('debate:tension', (data: TensionUpdateEvent) => {
      events?.onTensionUpdate?.(data);
    });

    // --- Alignment ---
    socket.on('debate:alignment', (data: AlignmentUpdateEvent) => {
      events?.onAlignmentUpdate?.(data);
    });

    // --- Auto attack ---
    socket.on('debate:auto_attack:telegraph', (data: AutoAttackTelegraphEvent) => {
      events?.onAutoAttackTelegraph?.(data);
    });

    socket.on('debate:auto_attack:impact', (data: AutoAttackEvent) => {
      events?.onAutoAttack?.(data);
    });

    // --- Coalition ---
    socket.on('debate:coalition', (data: CoalitionEvent) => {
      events?.onCoalition?.(data);
    });

    // --- Last stand ---
    socket.on('debate:last_stand:phase', (data: LastStandPhaseEvent) => {
      events?.onLastStand?.(data);
    });

    // --- End ---
    socket.on('debate:end', (data: { result: unknown }) => {
      events?.onEnd?.(data);
    });

    // --- Error ---
    socket.on('debate:error', (data: { message?: string } | string) => {
      const message = typeof data === 'string' ? data : data?.message ?? 'Unknown error';
      events?.onError?.(message);
    });

    // --- Cleanup ---
    return () => {
      mountedRef.current = false;
      clearAllTimers();
      stopHeartbeat();
      socket.emit('debate:leave', { debateId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [debateId]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- AppState listener: reconnect when app comes to foreground ---
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      appStateRef.current = nextState;

      if (nextState === 'active') {
        // App came to foreground — if disconnected, try to reconnect
        const socket = socketRef.current;
        if (socket && !socket.connected && mountedRef.current) {
          retryCountRef.current = 0;
          setRetryCount(0);
          socket.connect();
        }
      } else {
        // App going to background — stop heartbeat to save battery
        stopHeartbeat();
      }
    });

    return () => {
      subscription.remove();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Manual reconnect ---
  const reconnect = useCallback(() => {
    retryCountRef.current = 0;
    setRetryCount(0);
    socketRef.current?.disconnect();
    socketRef.current?.connect();
  }, []);

  // --- Queue a message if disconnected ---
  const queueOrSend = useCallback((event: string, data: Record<string, unknown>) => {
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit(event, data);
    } else {
      messageQueueRef.current.push({ event, data });
    }
  }, []);

  // --- Send message ---
  const sendMessage = useCallback((text: string) => {
    queueOrSend('debate:message', { debateId, text });
  }, [debateId, queueOrSend]);

  // --- Send action ---
  const sendAction = useCallback((action: UserAction) => {
    queueOrSend('debate:action', { debateId, action });
  }, [debateId, queueOrSend]);

  // --- Send typing ---
  const sendTyping = useCallback(() => {
    queueOrSend('debate:typing', { debateId });
  }, [debateId, queueOrSend]);

  return {
    connectionStatus,
    retryCount,
    maxRetries: MAX_RETRY_ATTEMPTS,
    isNetworkAvailable,
    queuedMessageCount: messageQueueRef.current.length,
    reconnect,
    sendMessage,
    sendAction,
    sendTyping,
    isConnected: connectionStatus === 'connected',
    needsManualReconnect: retryCount >= MAX_RETRY_ATTEMPTS,
  };
}
