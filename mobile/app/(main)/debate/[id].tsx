// ============================================================
// BY ONE AYO — Live Debate Screen
// Main chat UI with streaming, action buttons, and status bars
// Route: /(main)/debate/[id]
// Connected to backend via REST + WebSocket (socket.io)
// ============================================================

import { useCallback, useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, router, useNavigation } from 'expo-router';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { io, Socket } from 'socket.io-client';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import { apiClient } from '../../../src/utils/api';
import { useDebateStore } from '../../../src/store/debateStore';
import { useUserStore } from '../../../src/store/userStore';
import { useAuthStore } from '../../../src/store/authStore';
import { useUIStore } from '../../../src/store/uiStore';
import { generateId } from '../../../src/utils/helpers';
import type {
  AgentState,
  DebateMessage,
  DebateResult,
  MessageStrength,
  MessageType,
  UserAction,
} from '../../../src/types';

import ChatMessage from '../../../src/components/ChatMessage';
import TypingIndicator from '../../../src/components/TypingIndicator';
import ActionButtons from '../../../src/components/ActionButtons';
import DebateHeader from '../../../src/components/DebateHeader';
import TensionBar from '../../../src/components/TensionBar';
import AlignmentIndicator from '../../../src/components/AlignmentIndicator';
import HeartRateDisplay from '../../../src/components/HeartRateDisplay';

// --- Backend response types ---

interface DebateStateResponse {
  id: string;
  idea?: string;
  topic?: string;
  status: string;
  agents: Array<{
    id: string;
    name: string;
    tension: number;
    alignment: number;
    trust_to_user: number;
    mode: string;
    aggressiveness: number;
    patience: number;
    influence_power: number;
    style: string;
    hasUsedAutoAttack: boolean;
    hasUsedLastStand: boolean;
  }>;
  turns: Array<{
    id: string;
    role: string;
    agentName?: string;
    message: string;
    type: string;
    strength: string;
    clash: boolean;
    timestamp: string;
  }>;
  turnCount: number;
  phase: string;
}

interface TurnPayload {
  agent: string;
  message: string;
  type: MessageType;
  strength: MessageStrength;
  clash: boolean;
  streaming?: boolean;
}

interface TensionPayload {
  agent: string;
  tension: number;
  state: 'calm' | 'engaged' | 'heated';
}

interface AlignmentPayload {
  agent: string;
  alignment: number;
  mode: 'ally' | 'neutral' | 'opponent';
}

interface DebateEndPayload {
  logic: number;
  defense: number;
  consistency: number;
  xp: number;
  insight: {
    strongestArgument: string;
    weakestArgument: string;
    emotionalSpike: number;
  };
  highlights: string[];
}

const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || process.env.EXPO_PUBLIC_WS_URL || 'http://localhost:3000';
const SOCKET_NS = '/ws';

export default function LiveDebateScreen() {
  const { id, userId } = useLocalSearchParams<{ id: string; userId?: string }>();
  const {
    currentDebate,
    agents,
    turns,
    sessionState,
    isStreaming,
    addTurn,
    updateAgentState,
    updateSessionState,
    setStreaming,
    endDebate,
    startDebate,
  } = useDebateStore();
  const { userState } = useUserStore();
  const { showOverlay, hideOverlay } = useUIStore();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();

  // Hide bottom tab bar on debate screen
  useLayoutEffect(() => {
    navigation.setOptions({ tabBarStyle: { display: 'none' } });
  }, [navigation]);

  const [inputText, setInputText] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const flatListRef = useRef<FlatList>(null);
  const inputRef = useRef<TextInput>(null);
  const socketRef = useRef<Socket | null>(null);

  const isUserTurn = sessionState.phase === 'user_turn';
  const isEnded = sessionState.phase === 'end';

  // --- Fetch debate state on mount ---
  useEffect(() => {
    let cancelled = false;

    async function fetchDebate() {
      try {
        const { data } = await apiClient.get<DebateStateResponse>(`/debate/${id}`);
        if (cancelled) return;

        // Populate the store with fetched data
        const agentStates: AgentState[] = data.agents.map((a) => ({
          id: a.id,
          name: a.name,
          tension: a.tension,
          alignment: a.alignment,
          trust_to_user: a.trust_to_user,
          mode: a.mode as AgentState['mode'],
          aggressiveness: a.aggressiveness,
          patience: a.patience,
          influence_power: a.influence_power,
          style: a.style,
          hasUsedAutoAttack: a.hasUsedAutoAttack,
          hasUsedLastStand: a.hasUsedLastStand,
          cooldowns: { autoAttackUntil: 0 },
        }));

        const fetchedTurns: DebateMessage[] = data.turns.map((t) => ({
          id: t.id,
          role: t.role as DebateMessage['role'],
          agentName: t.agentName,
          message: (t as any).content || t.message,
          type: t.type as DebateMessage['type'],
          strength: t.strength as DebateMessage['strength'],
          clash: t.clash,
          timestamp: new Date(t.timestamp).getTime(),
        }));

        // Populate store using startDebate + manual turns injection
        startDebate(data.topic || data.idea || '', agentStates.map((a) => ({
          name: a.name,
          aggressiveness: a.aggressiveness,
          patience: a.patience,
          influence_power: a.influence_power,
          style: a.style as 'strategic' | 'aggressive' | 'calm' | 'analytical' | 'emotional',
        })));

        // Replay existing turns
        for (const turn of fetchedTurns) {
          addTurn(turn);
        }

        const serverPhase = data.phase as string;
        const mappedPhase = serverPhase === 'idle' ? 'user_turn'
          : ['user_turn', 'agent_turn', 'end'].includes(serverPhase)
            ? serverPhase
            : 'user_turn';

        updateSessionState({
          turn: data.turnCount || fetchedTurns.length,
          phase: mappedPhase,
        });

        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load debate');
        setLoading(false);
      }
    }

    fetchDebate();

    return () => {
      cancelled = true;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- WebSocket connection ---
  useEffect(() => {
    if (!id) return;

    const token = useAuthStore.getState().token;
    const socket = io(`${SOCKET_URL}${SOCKET_NS}`, {
      transports: ['websocket'],
      auth: token ? { token } : undefined,
      query: { debateId: id, ...(userId ? { userId } : {}) },
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[WS] Connected to /ws namespace, socket.id:', socket.id);
      // Join debate room — match server @SubscribeMessage('debate:join')
      socket.emit('debate:join', { debateId: id });
    });

    socket.on('connect_error', (err) => {
      console.error('[WS] Connection error:', err.message);
    });

    // --- State (initial state after join) ---
    socket.on('debate:state', (payload: DebateStateResponse) => {
      console.log('[WS] debate:state received');
      // Could sync state if needed — already loaded via REST
    });

    // --- Error ---
    socket.on('debate:error', (payload: { message: string }) => {
      console.error('[WS] debate:error:', payload.message);
      setError(payload.message);
    });

    // --- Agent speaking (telegraph) ---
    socket.on('debate:agent:speaking', (payload: { name: string; emotion: string }) => {
      console.log('[WS] debate:agent:speaking:', payload.name);
      setStreaming(true);
      setStreamingText('');
      updateSessionState({ phase: 'agent_turn', activeAgent: payload.name });
    });

    // --- Agent message chunk (streaming) ---
    socket.on('debate:agent:message', (payload: { agentName: string; chunk: string; index: number }) => {
      setStreaming(true);
      setStreamingText((prev) => prev + payload.chunk);
      updateSessionState({ phase: 'agent_turn', activeAgent: payload.agentName });
    });

    // --- Agent done speaking ---
    socket.on('debate:agent:done', (payload: { agentName: string; message: string }) => {
      console.log('[WS] debate:agent:done:', payload.agentName);
      setStreaming(false);
      setStreamingText('');

      addTurn({
        id: generateId(),
        role: 'agent',
        agentName: payload.agentName,
        message: payload.message,
        type: 'normal',
        strength: 'medium',
        clash: false,
        timestamp: Date.now(),
      });

      updateSessionState({
        phase: 'user_turn',
        activeAgent: null,
        turn: useDebateStore.getState().sessionState.turn + 1,
      });
    });

    // --- Tension update ---
    socket.on('debate:tension', (payload: { agentName: string; tension: number; mode: string }) => {
      const agent = useDebateStore.getState().agents.find((a) => a.name === payload.agentName);
      if (agent) {
        updateAgentState(agent.id, { tension: payload.tension });
      }
    });

    // --- Alignment update ---
    socket.on('debate:alignment', (payload: { agentName: string; alignment: number; mode: string }) => {
      const agent = useDebateStore.getState().agents.find((a) => a.name === payload.agentName);
      if (agent) {
        updateAgentState(agent.id, {
          alignment: payload.alignment,
          mode: payload.mode as AgentState['mode'],
        });
      }
    });

    // --- Clash event ---
    socket.on('debate:clash', (payload: { agentName: string; tension: number }) => {
      console.log('[WS] debate:clash from', payload.agentName);
      showOverlay('clash');
      setTimeout(() => hideOverlay(), 800);
    });

    // --- Auto attack telegraph ---
    socket.on('debate:auto_attack:telegraph', (payload: { agent: string; message: string }) => {
      console.log('[WS] debate:auto_attack:telegraph from', payload.agent);
      showOverlay('auto_attack');
    });

    // --- Auto attack impact ---
    socket.on('debate:auto_attack:impact', (payload: { agent: string; message: string; effects: string[] }) => {
      console.log('[WS] debate:auto_attack:impact from', payload.agent);
      showOverlay('auto_attack');
      setTimeout(() => hideOverlay(), 5000);

      addTurn({
        id: generateId(),
        role: 'agent',
        agentName: payload.agent,
        message: payload.message,
        type: 'attack',
        strength: 'critical',
        clash: true,
        timestamp: Date.now(),
      });
    });

    // --- Coalition ---
    socket.on('debate:coalition', (payload: { agents: string[]; message: string }) => {
      console.log('[WS] debate:coalition from', payload.agents);
      showOverlay('coalition');
      setTimeout(() => hideOverlay(), 5000);

      addTurn({
        id: generateId(),
        role: 'agent',
        agentName: payload.agents.join(' + '),
        message: payload.message,
        type: 'attack',
        strength: 'critical',
        clash: true,
        timestamp: Date.now(),
      });
    });

    // --- Debate end ---
    socket.on('debate:end', (payload: DebateEndPayload) => {
      console.log('[WS] debate:end received');
      const result: DebateResult = {
        logic: payload.logic,
        defense: payload.defense,
        consistency: payload.consistency,
        xp: payload.xp,
        insight: payload.insight,
        highlights: payload.highlights,
      };

      endDebate(result);
      updateSessionState({ phase: 'end' });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Auto-scroll to bottom ---
  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [turns, streamingText, scrollToBottom]);

  // --- Send user message ---
  const handleSend = useCallback(() => {
    const text = inputText.trim();
    if (!text || !isUserTurn) return;

    setInputText('');

    addTurn({
      id: generateId(),
      role: 'user',
      message: text,
      type: 'normal',
      strength: 'low',
      clash: false,
      timestamp: Date.now(),
    });

    inputRef.current?.blur();

    // Emit to WebSocket — match server @SubscribeMessage('debate:message')
    socketRef.current?.emit('debate:message', {
      debateId: id,
      text,
    });

    updateSessionState({ phase: 'agent_turn' });
  }, [inputText, isUserTurn, id, addTurn, updateSessionState]);

  // --- Handle action button ---
  const handleAction = useCallback((action: UserAction) => {
    if (!isUserTurn) return;

    if (action === 'walk_out') {
      addTurn({
        id: generateId(),
        role: 'user',
        message: 'walked out',
        type: 'walk_out',
        strength: 'low',
        clash: false,
        timestamp: Date.now(),
      });

      socketRef.current?.emit('debate:action', {
        debateId: id,
        action: { type: 'walk_out' },
      });

      endDebate({
        logic: 45,
        defense: 30,
        consistency: 55,
        xp: 10,
        insight: {
          strongestArgument: 'N/A',
          weakestArgument: 'You gave up too early',
          emotionalSpike: 0,
        },
        highlights: ['You walked out of the debate'],
      });

      router.replace(`/(main)/result/${id}`);
      return;
    }

    addTurn({
      id: generateId(),
      role: 'user',
      message: `[${action}]`,
      type: action,
      strength: 'medium',
      clash: false,
      timestamp: Date.now(),
    });

    socketRef.current?.emit('debate:action', {
      debateId: id,
      action: { type: action },
    });

    updateSessionState({ phase: 'agent_turn' });
  }, [isUserTurn, id, addTurn, endDebate, updateSessionState, router]);

  // --- Build chat data (messages + optional streaming) ---
  const chatData = useMemo(() => {
    const items: Array<{ type: 'message'; data: DebateMessage } | { type: 'typing' }> = [];

    for (const msg of turns) {
      items.push({ type: 'message', data: msg });
    }

    // Append streaming message if active
    if (isStreaming && streamingText) {
      const agent = agents.find((a) => a.name === sessionState.activeAgent);
      items.push({
        type: 'message',
        data: {
          id: '__streaming__',
          role: 'agent',
          agentName: agent?.name ?? sessionState.activeAgent ?? 'Agent',
          message: streamingText,
          type: 'normal',
          strength: 'low',
          clash: false,
          timestamp: Date.now(),
        },
      });
    }

    // Show typing indicator
    if (isStreaming && !streamingText && sessionState.activeAgent) {
      items.push({
        type: 'typing',
      });
    }

    return items;
  }, [turns, isStreaming, streamingText, agents, sessionState.activeAgent]);

  // --- Render chat item ---
  const renderChatItem = useCallback(
    (item: { type: 'message'; data: DebateMessage } | { type: 'typing' }) => {
      if (item.type === 'typing') {
        return <TypingIndicator agentName={sessionState.activeAgent ?? 'Agent'} />;
      }
      return (
        <ChatMessage
          message={item.data}
          isStreaming={item.data.id === '__streaming__'}
        />
      );
    },
    [sessionState.activeAgent],
  );

  // --- Loading state ---
  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingState}>
          <ActivityIndicator color={Colors.accent.primary} size="large" />
          <Text style={styles.loadingText}>Loading debate...</Text>
        </View>
      </View>
    );
  }

  // --- Error state ---
  if (error) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>&#x26A0;&#xFE0F;</Text>
          <Text style={styles.emptyTitle}>Failed to Load</Text>
          <Text style={styles.emptyDescription}>{error}</Text>
          <Pressable
            style={styles.backButton}
            onPress={() => router.replace('/(main)/debate')}
          >
            <Text style={styles.backButtonText}>Back to Home</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // --- Empty state / not found ---
  if (!currentDebate) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>&#x1F50D;</Text>
          <Text style={styles.emptyTitle}>No Active Debate</Text>
          <Text style={styles.emptyDescription}>
            Start a new debate from the home screen.
          </Text>
          <Pressable
            style={styles.backButton}
            onPress={() => router.replace('/(main)/debate')}
          >
            <Text style={styles.backButtonText}>Back to Home</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? -insets.top : 0}
    >
      {/* Header */}
      <DebateHeader
        topic={currentDebate.idea}
        turn={sessionState.turn}
        phase={sessionState.phase}
        agents={agents}
      />

      {/* Status bars */}
      <View style={styles.statusBars}>
        {agents.map((agent) => (
          <TensionBar
            key={agent.id}
            agentName={agent.name}
            value={agent.tension}
          />
        ))}
      </View>

      {/* Alignment indicators */}
      <View style={styles.alignmentRow}>
        {agents.map((agent) => (
          <AlignmentIndicator
            key={agent.id}
            agentName={agent.name}
            alignment={agent.alignment}
            mode={agent.mode}
          />
        ))}
      </View>

      {/* Chat messages */}
      <FlatList
        ref={flatListRef}
        data={chatData}
        keyExtractor={(item, index) =>
          item.type === 'message' ? item.data.id : `typing-${index}`
        }
        renderItem={({ item }) => renderChatItem(item)}
        contentContainerStyle={styles.chatList}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />

      {/* HR display */}
      <View style={styles.hrRow}>
        <HeartRateDisplay hr={userState.hr} hrState={userState.hrState} />
      </View>

      {/* Action buttons */}
      <ActionButtons enabled={isUserTurn && !isEnded} onAction={handleAction} />

      {/* Input bar */}
      <View style={styles.inputRow}>
        <TextInput
          ref={inputRef}
          style={styles.input}
          value={inputText}
          onChangeText={setInputText}
          placeholder={isEnded ? 'Debate ended' : 'Your argument...'}
          placeholderTextColor={Colors.text.muted}
          editable={isUserTurn && !isEnded}
          multiline
          maxLength={500}
          returnKeyType="send"
          onSubmitEditing={handleSend}
          accessibilityLabel="Debate message input"
        />
        <Pressable
          style={[
            styles.sendButton,
            {
              backgroundColor: inputText.trim() ? Colors.accent.primary : Colors.surface.elevated,
              opacity: isUserTurn && !isEnded ? 1 : 0.4,
            },
          ]}
          onPress={handleSend}
          disabled={!isUserTurn || isEnded || !inputText.trim()}
          accessibilityRole="button"
          accessibilityLabel="Send message"
        >
          <Text style={styles.sendButtonText}>&#x2191;</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  loadingText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  emptyDescription: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  backButton: {
    backgroundColor: Colors.accent.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: 12,
  },
  backButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  statusBars: {
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  alignmentRow: {
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  chatList: {
    paddingVertical: Spacing.sm,
    flexGrow: 1,
  },
  hrRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    gap: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background.secondary,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.surface.default,
    borderRadius: 20,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonText: {
    fontSize: Typography.fontSize.xl,
    color: Colors.text.primary,
    fontWeight: Typography.fontWeight.bold as '700',
  },
});
