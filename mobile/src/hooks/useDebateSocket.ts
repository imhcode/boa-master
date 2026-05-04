// ============================================================
// BY ONE AYO — useDebateSocket Hook
// Socket.IO client for real-time debate communication
// ============================================================

import { useEffect, useRef, useState, useCallback } from 'react';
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
  MessageType,
  MessageStrength,
} from '../types';
import type {
  AgentThinkingEvent,
  AgentMentionEvent,
  ClashAgentsEvent,
  RoomUpdateEvent,
} from '../types';
import { useRoomStore } from '../store/roomStore';

// --- Config ---
const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL ?? 'http://localhost:3000';

// --- Debate State (received from server) ---
export interface DebateSocketState {
  isConnected: boolean;
  agents: Array<{
    id: string;
    name: string;
    tension: number;
    alignment: number;
    mode: string;
  }>;
  phase: string;
  activeAgent: string | null;
  turn: number;
  isTyping: boolean;
  typingAgent: string | null;
  messages: DebateMessage[];
  hr: number;
}

type EventHandler<T = void> = T extends void ? () => void : (data: T) => void;

export interface DebateSocketEvents {
  onTensionUpdate: EventHandler<TensionUpdateEvent>;
  onAlignmentUpdate: EventHandler<AlignmentUpdateEvent>;
  onAutoAttackTelegraph: EventHandler<AutoAttackTelegraphEvent>;
  onAutoAttack: EventHandler<AutoAttackEvent>;
  onCoalition: EventHandler<CoalitionEvent>;
  onLastStand: EventHandler<LastStandPhaseEvent>;
  onEnd: EventHandler<{ result: unknown }>;
  onError: EventHandler<string>;
}

type UseDebateSocketOptions = {
  debateId: string;
  events?: Partial<DebateSocketEvents>;
};

export default function useDebateSocket({ debateId, events }: UseDebateSocketOptions) {
  const socketRef = useRef<Socket | null>(null);
  const [state, setState] = useState<DebateSocketState>({
    isConnected: false,
    agents: [],
    phase: 'idle',
    activeAgent: null,
    turn: 0,
    isTyping: false,
    typingAgent: null,
    messages: [],
    hr: 75,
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
      socket.emit('join', { debateId });
    });

    socket.on('disconnect', () => {
      setState((s) => ({ ...s, isConnected: false }));
    });

    // --- State sync ---
    socket.on('state', (data: {
      agents: DebateSocketState['agents'];
      phase: string;
      activeAgent: string | null;
      turn: number;
      messages: DebateMessage[];
      hr: number;
    }) => {
      setState((s) => ({
        ...s,
        agents: data.agents,
        phase: data.phase,
        activeAgent: data.activeAgent,
        turn: data.turn,
        messages: data.messages,
        hr: data.hr,
        isTyping: false,
        typingAgent: null,
      }));
    });

    // --- Agent speaking ---
    socket.on('agent:speaking', (data: { agent: string }) => {
      setState((s) => ({
        ...s,
        isTyping: true,
        typingAgent: data.agent,
      }));
    });

    // --- Agent message (streaming chunk) ---
    socket.on('agent:message', (data: {
      agent: string;
      chunk: string;
      type: MessageType;
      strength: MessageStrength;
      clash: boolean;
    }) => {
      setState((s) => {
        const lastMsg = s.messages[s.messages.length - 1];
        // Append to last streaming message if same agent (regardless of isTyping state)
        if (lastMsg && lastMsg.role === 'agent' && lastMsg.agentName === data.agent) {
          const updated = [...s.messages];
          updated[updated.length - 1] = {
            ...lastMsg,
            message: lastMsg.message + data.chunk,
          };
          return { ...s, messages: updated };
        }

        return s;
      });
    });

    // --- Agent done ---
    socket.on('agent:done', (data: {
      id: string;
      agent: string;
      message: string;
      type: MessageType;
      strength: MessageStrength;
      clash: boolean;
    }) => {
      setState((s) => {
        const newMessage: DebateMessage = {
          id: data.id,
          role: 'agent',
          agentName: data.agent,
          message: data.message,
          type: data.type,
          strength: data.strength,
          clash: data.clash,
          timestamp: Date.now(),
        };

        // Replace last streaming message or append
        const msgs = [...s.messages];
        const lastMsg = msgs[msgs.length - 1];
        if (lastMsg && lastMsg.role === 'agent' && lastMsg.agentName === data.agent) {
          msgs[msgs.length - 1] = newMessage;
        } else {
          msgs.push(newMessage);
        }

        return {
          ...s,
          messages: msgs,
          isTyping: false,
          typingAgent: null,
        };
      });
      // Remove agent from thinking list
      const { removeThinkingAgent } = useRoomStore.getState();
      removeThinkingAgent(data.agent);
    });

    // --- HR ---
    socket.on('hr', (data: { hr: number }) => {
      setState((s) => ({ ...s, hr: data.hr }));
    });

    // --- Tension ---
    socket.on('tension_update', (data: TensionUpdateEvent) => {
      setState((s) => ({
        ...s,
        agents: s.agents.map((a) =>
          a.name === data.agent ? { ...a, tension: data.tension } : a,
        ),
      }));
      events?.onTensionUpdate?.(data);
    });

    // --- Alignment ---
    socket.on('alignment_update', (data: AlignmentUpdateEvent) => {
      setState((s) => ({
        ...s,
        agents: s.agents.map((a) =>
          a.name === data.agent
            ? { ...a, alignment: data.alignment, mode: data.mode }
            : a,
        ),
      }));
      events?.onAlignmentUpdate?.(data);
    });

    // --- Auto attack ---
    socket.on('auto_attack_telegraph', (data: AutoAttackTelegraphEvent) => {
      events?.onAutoAttackTelegraph?.(data);
    });

    socket.on('auto_attack', (data: AutoAttackEvent) => {
      setState((s) => ({
        ...s,
        phase: 'clash',
      }));
      events?.onAutoAttack?.(data);
    });

    // --- Coalition ---
    socket.on('coalition', (data: CoalitionEvent) => {
      events?.onCoalition?.(data);
    });

    // --- Last stand ---
    socket.on('last_stand', (data: LastStandPhaseEvent) => {
      setState((s) => ({
        ...s,
        phase: data.phase === 'eruption' ? 'last_stand' : s.phase,
      }));
      events?.onLastStand?.(data);
    });

    // --- End ---
    socket.on('end', (data: { result: unknown }) => {
      setState((s) => ({ ...s, phase: 'end' }));
      events?.onEnd?.(data);

      // Refresh user stats from server after debate ends
      try {
        const { useUserStore } = require('../store/userStore');
        useUserStore.getState().fetchStats();
      } catch {
        // Ignore if store not available
      }
    });

    // --- Error ---
    socket.on('error', (data: string) => {
      events?.onError?.(data);
    });

    // --- Room Awareness Events ---
    socket.on('room:agent_thinking', (data: AgentThinkingEvent) => {
      const { setThinkingAgents } = useRoomStore.getState();
      setThinkingAgents(data.agents);
    });

    socket.on('room:agent_mention', (data: AgentMentionEvent) => {
      const { addRoomEvent } = useRoomStore.getState();
      addRoomEvent({
        type: 'agent_mention',
        agents: [data.source, data.target],
        turn: 0,
        description: `${data.source} mentioned ${data.target}`,
      });
    });

    socket.on('room:clash_agents', (data: ClashAgentsEvent) => {
      const { addRoomEvent } = useRoomStore.getState();
      addRoomEvent({
        type: 'clash_between_agents',
        agents: [data.agent1, data.agent2],
        turn: 0,
        description: `${data.agent1} and ${data.agent2} clashed on ${data.topic}`,
      });
    });

    socket.on('room:update', (data: RoomUpdateEvent) => {
      const { setSocialGraph } = useRoomStore.getState();
      setSocialGraph(data.socialGraph);
    });

    // --- Cleanup ---
    return () => {
      socket.emit('leave', { debateId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [debateId]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Send message ---
  const sendMessage = useCallback((text: string) => {
    socketRef.current?.emit('message', { debateId, message: text });
  }, [debateId]);

  // --- Send action ---
  const sendAction = useCallback((action: UserAction) => {
    socketRef.current?.emit('action', { debateId, action });
  }, [debateId]);

  return {
    state,
    sendMessage,
    sendAction,
    isConnected: state.isConnected,
  };
}
