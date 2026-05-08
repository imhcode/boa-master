// ============================================================
// BY ONE AYO — useBrainstormSocket Hook
// Socket.IO client for real-time brainstorm communication
// ============================================================

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

import type {
  BrainstormAgent,
  BrainstormPhase,
  BrainstormTurn,
  BrainstormOutput,
  BrainstormRevision,
  BrainstormSession,
  BrainstormAgentRole,
} from '../types';

// --- Config ---
const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL ?? 'http://localhost:3000';

// --- Socket State ---
export interface BrainstormSocketState {
  isConnected: boolean;
  phase: BrainstormPhase;
  agents: BrainstormAgent[];
  turns: BrainstormTurn[];
  currentTurn: number;
  maxTurns: number;
  isTyping: boolean;
  typingAgent: string | null;
  typingAgentRole: BrainstormAgentRole | null;
  output: BrainstormOutput | null;
  revisions: BrainstormRevision[];
  idea: string;
  focus?: string;
}

type EventHandler<T = void> = T extends void ? () => void : (data: T) => void;

export interface BrainstormSocketEvents {
  onPhaseChange: EventHandler<{ oldPhase: BrainstormPhase; newPhase: BrainstormPhase }>;
  onSynthesis: EventHandler<{ output: BrainstormOutput }>;
  onRevision: EventHandler<{ revision: BrainstormRevision }>;
  onEnded: EventHandler<{ output: BrainstormOutput | null; revisions: BrainstormRevision[] }>;
  onError: EventHandler<{ message: string }>;
}

type UseBrainstormSocketOptions = {
  brainstormId: string;
  events?: Partial<BrainstormSocketEvents>;
};

export default function useBrainstormSocket({ brainstormId, events }: UseBrainstormSocketOptions) {
  const socketRef = useRef<Socket | null>(null);
  const [state, setState] = useState<BrainstormSocketState>({
    isConnected: false,
    phase: 'opening',
    agents: [],
    turns: [],
    currentTurn: 0,
    maxTurns: 10,
    isTyping: false,
    typingAgent: null,
    typingAgentRole: null,
    output: null,
    revisions: [],
    idea: '',
    focus: undefined,
  });

  // --- Connect ---
  useEffect(() => {
    const socket = io(`${SOCKET_URL}/ws`, {
      transports: ['websocket'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });

    socketRef.current = socket;

    // --- Connection events ---
    socket.on('connect', () => {
      setState((s) => ({ ...s, isConnected: true }));
      socket.emit('brainstorm:join', { brainstormId });
    });

    socket.on('disconnect', () => {
      setState((s) => ({ ...s, isConnected: false }));
    });

    // --- Full state sync (on join) ---
    socket.on('brainstorm:state', (data: BrainstormSession) => {
      setState({
        isConnected: true,
        phase: data.phase,
        agents: data.agents,
        turns: data.turns,
        currentTurn: data.currentTurn,
        maxTurns: data.maxTurns,
        isTyping: false,
        typingAgent: null,
        typingAgentRole: null,
        output: data.output,
        revisions: data.revisions,
        idea: data.idea,
        focus: data.focus,
      });
    });

    // --- Agent speaking ---
    socket.on('brainstorm:agent:speaking', (data: {
      brainstormId: string;
      agentName: string;
      agentRole: BrainstormAgentRole;
    }) => {
      setState((s) => {
        // Push a streaming placeholder turn so chunks can append to it
        const streamingTurn: BrainstormTurn = {
          id: `streaming-${data.agentName}-${Date.now()}`,
          role: 'agent',
          agentName: data.agentName,
          agentRole: data.agentRole,
          message: '', // empty placeholder — chunks will append here
          phase: s.phase,
          timestamp: Date.now(),
          isStreaming: true,
        };
        return {
          ...s,
          isTyping: true,
          typingAgent: data.agentName,
          typingAgentRole: data.agentRole,
          turns: [...s.turns, streamingTurn],
        };
      });
    });

    // --- Agent message (streaming chunk) ---
    socket.on('brainstorm:agent:chunk', (data: {
      brainstormId: string;
      agentName: string;
      chunk: string;
    }) => {
      setState((s) => {
        const lastTurn = s.turns[s.turns.length - 1];

        // Append to last streaming turn if same agent
        if (
          lastTurn &&
          lastTurn.role === 'agent' &&
          lastTurn.agentName === data.agentName &&
          lastTurn.message === '' // still streaming placeholder
        ) {
          const updated = [...s.turns];
          updated[updated.length - 1] = {
            ...lastTurn,
            message: lastTurn.message + data.chunk,
          };
          return { ...s, turns: updated };
        }

        return s;
      });
    });

    // --- Agent done ---
    socket.on('brainstorm:agent:done', (data: {
      brainstormId: string;
      agentName: string;
      agentRole: BrainstormAgentRole;
      message: string;
    }) => {
      setState((s) => {
        const newTurn: BrainstormTurn = {
          id: `agent-${Date.now()}`,
          role: 'agent',
          agentName: data.agentName,
          agentRole: data.agentRole,
          message: data.message,
          phase: s.phase,
          timestamp: Date.now(),
        };

        // Replace last streaming turn or append
        const turns = [...s.turns];
        const lastTurn = turns[turns.length - 1];
        if (
          lastTurn &&
          lastTurn.role === 'agent' &&
          lastTurn.agentName === data.agentName
        ) {
          turns[turns.length - 1] = newTurn;
        } else {
          turns.push(newTurn);
        }

        return {
          ...s,
          turns,
          currentTurn: s.currentTurn + 1,
          isTyping: false,
          typingAgent: null,
          typingAgentRole: null,
        };
      });
    });

    // --- Phase change ---
    socket.on('brainstorm:phase', (data: {
      brainstormId: string;
      oldPhase: BrainstormPhase;
      newPhase: BrainstormPhase;
    }) => {
      setState((s) => ({ ...s, phase: data.newPhase }));
      events?.onPhaseChange?.(data);
    });

    // --- Synthesis ---
    socket.on('brainstorm:synthesis', (data: {
      brainstormId: string;
      output: BrainstormOutput;
    }) => {
      setState((s) => ({
        ...s,
        phase: 'synthesizing',
        output: data.output,
      }));
      events?.onSynthesis?.(data);
    });

    // --- Revision ---
    socket.on('brainstorm:revision', (data: {
      brainstormId: string;
      revision: BrainstormRevision;
    }) => {
      setState((s) => ({
        ...s,
        revisions: [...s.revisions, data.revision],
      }));
      events?.onRevision?.(data);
    });

    // --- Ended ---
    socket.on('brainstorm:ended', (data: {
      brainstormId: string;
      output: BrainstormOutput | null;
      revisions: BrainstormRevision[];
    }) => {
      setState((s) => ({
        ...s,
        phase: 'ended',
        output: data.output ?? s.output,
        revisions: data.revisions ?? s.revisions,
        isTyping: false,
        typingAgent: null,
        typingAgentRole: null,
      }));
      events?.onEnded?.(data);
    });

    // --- Error ---
    socket.on('brainstorm:error', (data: { message: string }) => {
      events?.onError?.(data);
    });

    // --- Cleanup ---
    return () => {
      socket.emit('brainstorm:leave', { brainstormId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [brainstormId]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Send reply ---
  const sendReply = useCallback((text: string) => {
    socketRef.current?.emit('brainstorm:reply', {
      brainstormId,
      text,
    });
  }, [brainstormId]);

  // --- Continue discussion ---
  const sendContinue = useCallback(() => {
    socketRef.current?.emit('brainstorm:continue', { brainstormId });
  }, [brainstormId]);

  // --- Request revision ---
  const sendRevise = useCallback((section: string, instruction: string) => {
    socketRef.current?.emit('brainstorm:revise', {
      brainstormId,
      section,
      instruction,
    });
  }, [brainstormId]);

  // --- End session ---
  const sendEnd = useCallback(() => {
    socketRef.current?.emit('brainstorm:end', { brainstormId });
  }, [brainstormId]);

  return {
    state,
    sendReply,
    sendContinue,
    sendRevise,
    sendEnd,
    isConnected: state.isConnected,
  };
}
