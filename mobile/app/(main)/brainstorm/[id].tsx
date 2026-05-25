// ============================================================
// BY ONE AYO — Live Brainstorm Screen
// Real-time collaborative brainstorming session
// ============================================================

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Colors from '../../../src/theme/colors';

import { useAuthStore } from '../../../src/store/authStore';
import { useBrainstormStore } from '../../../src/store/brainstormStore';
import { useUIStore } from '../../../src/store/uiStore';
import { apiClient } from '../../../src/utils/api';
import MarkdownText from '../../../src/components/MarkdownText';
import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import type {
  BrainstormTurn,
  BrainstormAgent,
  BrainstormSession,
  BrainstormOutput,
  BrainstormPhase,
  BrainstormOutputSection,
  BrainstormRevision,
  BrainstormTechnique,
  BrainstormEnhancedOutput,
  Language,
} from '../../../src/types/index';

import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';

// --- Types ---

interface BrainstormStateResponse {
  id: string;
  idea: string;
  focus?: string;
  language: string;
  status: string;
  phase: string;
  turnCount: number;
  maxTurns: number;
  autoContinueCount: number;
  agents: Array<{
    id: string;
    name: string;
    role: string;
    contributionCount: number;
  }>;
  turns: Array<{
    id: string;
    role: string;
    agentName: string;
    message: string;
    type: string;
    timestamp: string;
  }>;
  output?: BrainstormOutput;
  createdAt: string;
}

interface SynthesisPayload {
  output: BrainstormOutput;
}

interface RevisionPayload {
  section: string;
  content: string;
  feedback: string;
}

// --- Constants ---

const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || process.env.EXPO_PUBLIC_WS_URL || 'http://localhost:3000';
const SOCKET_NS = '/ws';

// --- Helpers ---

function generateId(): string {
  return `bs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getPhaseLabel(phase: BrainstormPhase): string {
  const map: Record<string, string> = {
    idle: 'Menunggu',
    setup: 'Setup — Memilih Teknik',
    opening: 'Opening — Memulai Diskusi',
    exploration: 'Eksplorasi — Menjelajahi Ide',
    pattern_recognition: 'Pola — Mengenali Tema',
    development: 'Pengembangan — Mendalami Ide',
    discussion: 'Diskusi — Mengeksplorasi',
    synthesizing: 'Menyusun Ringkasan...',
    revision: 'Revisi — Menyempurnakan',
    ended: 'Selesai',
    done: 'Selesai',
  };
  return map[phase] ?? phase;
}

const PHASE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  idle: 'time-outline',
  setup: 'settings-outline',
  opening: 'chatbubbles-outline',
  exploration: 'compass-outline',
  pattern_recognition: 'extension-puzzle-outline',
  development: 'construct-outline',
  discussion: 'git-branch-outline',
  synthesizing: 'clipboard-outline',
  revision: 'create-outline',
  ended: 'checkmark-circle-outline',
  done: 'checkmark-circle-outline',
};

// --- Phase Badge Component ---

function PhaseBadge({ phase }: { phase: BrainstormPhase }) {
  const isActive = phase === 'opening' || phase === 'discussion' || phase === 'synthesizing' || phase === 'revision';
  return (
    <View style={[styles.phaseBadge, isActive && styles.phaseBadgeActive]}>
      <Text style={[styles.phaseBadgeText, isActive && styles.phaseBadgeTextActive]}>
        {getPhaseLabel(phase)}
      </Text>
    </View>
  );
}

// --- Typing Indicator ---

// --- Technique Indicator (BMAD) ---

function TechniqueIndicator({ technique, index, total }: { technique: BrainstormTechnique | null; index: number; total: number }) {
  if (!technique) return null;
  return (
    <View style={techniqueStyles.container}>
      <View style={techniqueStyles.badge}>
        <Ionicons name="brain" size={14} color="#fff" style={techniqueStyles.badgeIcon} />
        <Text style={techniqueStyles.badgeName} numberOfLines={1}>{technique.name}</Text>
      </View>
      <Text style={techniqueStyles.progress}>{index + 1}/{total}</Text>
    </View>
  );
}

const techniqueStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E3F',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 4,
    flex: 1,
    marginRight: 8,
  },
  badgeIcon: {
    fontSize: 12,
  },
  badgeName: {
    fontSize: 11,
    color: '#A29BFE',
    fontWeight: '600' as const,
    flex: 1,
  },
  progress: {
    fontSize: 11,
    color: '#8888AA',
  },
});

function TypingIndicator({ agentName }: { agentName: string }) {
  const [dotCount, setDotCount] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setDotCount((c) => (c + 1) % 4);
    }, 400);
    return () => clearInterval(interval);
  }, []);

  return (
    <View style={styles.typingContainer}>
      <View style={styles.agentAvatar}>
        <Text style={styles.agentAvatarText}>
          {agentName ? agentName[0] : '?'}
        </Text>
      </View>
      <View style={styles.typingBubble}>
        {agentName && <Text style={styles.typingName}>{agentName}</Text>}
        {!agentName && (
          <Text style={styles.typingName}>Sedang berpikir</Text>
        )}
        <View style={styles.typingDotsRow}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[
                styles.typingDot,
                i <= dotCount && styles.typingDotActive,
              ]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

// --- Chat Message ---

function ChatMessage({
  turn,
  isStreaming = false,
}: {
  turn: BrainstormTurn;
  isStreaming?: boolean;
}) {
  const isUser = turn.role === 'user';
  const isSynthesis = turn.role === 'synthesis';

  if (isSynthesis) {
    return (
      <View style={styles.systemMessageContainer}>
        <Text style={styles.systemMessageText}>{turn.message}</Text>
      </View>
    );
  }

  return (
      <View style={[styles.messageContainer, isUser && styles.messageContainerUser]}>
      {!isUser && !isSynthesis && (
        <View style={styles.agentAvatar}>
          <Text style={styles.agentAvatarText}>
            {(turn.agentName || 'AI')[0]}
          </Text>
        </View>
      )}
      <View style={styles.messageBubbleWrap}>
        <View
          style={[
            styles.messageBubble,
            isUser ? styles.userBubble : styles.agentBubble,
            isStreaming && styles.streamingBubble,
          ]}
        >
          {!isUser && !isSynthesis && (
            <Text style={styles.agentName}>{turn.agentName}</Text>
          )}
          <MarkdownText isUser={isUser} isStreaming={isStreaming}>
            {turn.message}
          </MarkdownText>
        </View>
      </View>
    </View>
  );
}

// --- Agent Pill ---

function AgentPill({
  name,
  role,
  isActive,
}: {
  name: string;
  role: string;
  isActive: boolean;
}) {
  return (
    <View style={[styles.agentPill, isActive && styles.agentPillActive]}>
      <View style={[styles.agentPillDot, isActive && styles.agentPillDotActive]} />
      <Text style={[styles.agentPillText, isActive && styles.agentPillTextActive]}>
        {name}
      </Text>
      <Text style={styles.agentPillRole}>{role}</Text>
    </View>
  );
}

// --- Main Screen ---

export default function LiveBrainstormScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    currentSession,
    history,
    isStreaming,
    activeAgentName,
    streamingBuffer,
    initSession,
    addAgentTurn,
    addUserTurn,
    addSynthesisTurn,
    setActiveAgent,
    appendStreamingChunk,
    commitStreamingToTurn,
    setStreaming,
    setPhase,
    setOutput,
    updateOutputSection,
    syncState,
    // BMAD
    currentTechnique,
    ideaCount,
    domainDistribution,
    isBmadMode,
    setTechnique,
  } = useBrainstormStore();
  const insets = useSafeAreaInsets();

  const session = currentSession;
  const turns = session?.turns ?? [];
  const agents = session?.agents ?? [];
  const phase = session?.phase ?? 'opening' as BrainstormPhase;
  const synthesis = session?.output ?? null;

  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showSynthesis, setShowSynthesis] = useState(false);
  const [partyMode, setPartyMode] = useState(false);

  const flatListRef = useRef<FlatList>(null);
  const inputRef = useRef<TextInput>(null);
  const socketRef = useRef<Socket | null>(null);

  const isUserTurn = phase === 'opening' || phase === 'discussion';
  const isEnded = phase === 'ended' || phase === 'done';
  const isBmadSession = isBmadMode || !!(currentSession?.approach);
  const totalTechniques = currentSession?.selectedTechniques?.length ?? 0;
  const currentTechIndex = currentSession?.currentTechniqueIndex ?? 0;
  const isSynthesizing = phase === 'synthesizing';

  // --- Fetch brainstorm state on mount ---
  useEffect(() => {
    let cancelled = false;

    async function fetchBrainstorm() {
      try {
        const { data } = await apiClient.get<BrainstormStateResponse>(`/brainstorm/${id}`);
        if (cancelled) return;

        initSession({
          id: data.id,
          idea: data.idea,
          focus: data.focus,
          language: (data.language as Language) || 'en',
          agents: data.agents.map((a: { id: string; name: string; role: string; config?: { aggressiveness: number; patience: number; influence_power: number; style: string }; contributionCount: number }) => ({
            id: a.id,
            name: a.name,
            role: a.role as BrainstormAgent['role'],
            config: a.config ?? { aggressiveness: 50, patience: 50, influence_power: 50, style: 'balanced' },
          })),
          maxTurns: data.maxTurns,
        });

        // Replay existing turns via store
        for (const t of data.turns) {
          if (t.role === 'user') {
            addUserTurn(t.message);
          } else {
            addAgentTurn({
              role: 'agent',
              agentName: t.agentName,
              message: t.message,
              agentRole: undefined,
              phase: (data.phase as BrainstormPhase) || 'discussion',
            });
          }
        }

        setPhase(data.phase as BrainstormPhase);

        if (data.output) {
          setOutput(data.output);
        }

        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load brainstorm');
        setLoading(false);
      }
    }

    fetchBrainstorm();
    return () => { cancelled = true; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- WebSocket connection ---
  useEffect(() => {
    if (!id) return;

    const token = useAuthStore.getState().token;
    const socket = io(`${SOCKET_URL}${SOCKET_NS}`, {
      transports: ['websocket'],
      auth: token ? { token } : undefined,
      query: { brainstormId: id },
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[BS-WS] Connected');
      socket.emit('brainstorm:join', { brainstormId: id });
    });

    socket.on('connect_error', (err) => {
      console.error('[BS-WS] Connection error:', err.message);
    });

    // State
    socket.on('brainstorm:state', (payload: BrainstormStateResponse) => {
      console.log('[BS-WS] state received');
    });

    // Error
    socket.on('brainstorm:error', (payload: { message: string }) => {
      console.error('[BS-WS] error:', payload.message);
      setError(payload.message);
    });

    // Agent speaking
    socket.on('brainstorm:agent:speaking', (payload: { agentName: string; agentRole: string }) => {
      console.log('[BS-WS] agent speaking:', payload.agentName);
      setStreaming(true);
      setActiveAgent(payload.agentName);
    });

    // Agent chunk
    socket.on('brainstorm:agent:chunk', (payload: { agentName: string; chunk: string }) => {
      appendStreamingChunk(payload.chunk);
    });

    // Agent done
    socket.on('brainstorm:agent:done', (payload: { agentName: string; message: string; phase?: string; turnCount?: number }) => {
      console.log('[BS-WS] agent done:', payload.agentName);
      commitStreamingToTurn(payload.agentName, '', payload.message);

      if (payload.phase) {
        setPhase(payload.phase as BrainstormPhase);
      }
    });

    // Phase change
    socket.on('brainstorm:phase-change', (payload: { phase: BrainstormPhase; turnCount?: number }) => {
      console.log('[BS-WS] phase change:', payload.phase);
      setPhase(payload.phase);

      if (payload.phase === 'synthesizing') {
        addSynthesisTurn('Synthesizing all ideas into a refined output...');
      }
    });

    // Synthesis done
    socket.on('brainstorm:synthesis', (payload: SynthesisPayload) => {
      console.log('[BS-WS] synthesis done');
      setStreaming(false);
      setPartyMode(false);
      setOutput(payload.output);
      setShowSynthesis(true);
      setPhase('revision');

      addSynthesisTurn('Synthesis complete! Review the output below. You can request revisions for specific sections.');
    });

    // Revision done
    socket.on('brainstorm:revision', (payload: RevisionPayload) => {
      console.log('[BS-WS] revision done:', payload.section);
      updateOutputSection(payload.section as BrainstormOutputSection, [payload.content]);

      addSynthesisTurn(`Revised "${payload.section}" based on feedback.`);
    });

    // Brainstorm ended
    socket.on('brainstorm:ended', () => {
      console.log('[BS-WS] ended');
      setStreaming(false);
      setPartyMode(false);
      setPhase('ended');
    });

    // Batch done — all agents in this stream cycle finished
    socket.on('brainstorm:batch:done', () => {
      console.log('[BS-WS] batch done');
      setStreaming(false);
      setActiveAgent(null);
    });

    // Party mode status
    socket.on('brainstorm:party:start', () => {
      console.log('[BS-WS] party mode started');
      setPartyMode(true);
    });

    socket.on('brainstorm:party:end', () => {
      console.log('[BS-WS] party mode ended');
      setPartyMode(false);
      setStreaming(false);
    });

    // Technique change (BMAD)
    socket.on('brainstorm:technique-change', (payload: { technique: BrainstormTechnique; techniqueIndex: number; reason: string }) => {
      console.log('[BS-WS] technique change:', payload.technique.name, payload.reason);
      setTechnique(payload.technique, payload.techniqueIndex);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Auto-scroll ---
  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [turns, streamingBuffer, scrollToBottom]);

  // --- Send user reply ---
  const handleSend = useCallback(() => {
    const text = inputText.trim();
    if (!text || isStreaming) return;

    // Disable party mode on user reply
    setPartyMode(false);

    setInputText('');
    addUserTurn(text);
    inputRef.current?.blur();

    // Immediately show thinking state
    setStreaming(true);
    setActiveAgent(null);

    socketRef.current?.emit('brainstorm:reply', {
      brainstormId: id,
      text,
    });
  }, [inputText, isStreaming, id, addUserTurn, setActiveAgent, setStreaming]);

  // --- Request synthesize ---
  const handleSynthesize = useCallback(() => {
    setPartyMode(false);
    socketRef.current?.emit('brainstorm:synthesize', {
      brainstormId: id,
    });
    setPhase('synthesizing');
  }, [id, setPhase]);

  // --- Request continue ---
  const handleContinue = useCallback(() => {
    if (isStreaming) return;

    // Disable party mode on manual continue
    setPartyMode(false);

    // Show thinking state immediately
    setStreaming(true);
    setActiveAgent(null);

    socketRef.current?.emit('brainstorm:continue', {
      brainstormId: id,
    });
  }, [id, isStreaming, setActiveAgent, setStreaming]);

  // --- Request revision ---
  const handleRevise = useCallback(
    (section: string, feedback: string) => {
      socketRef.current?.emit('brainstorm:revise', {
        brainstormId: id,
        section,
        feedback,
      });
    },
    [id],
  );

  // --- End session ---
  const handleEnd = useCallback(() => {
    socketRef.current?.emit('brainstorm:end', { brainstormId: id });
    setPhase('ended');
  }, [id, setPhase]);

  // --- Request next technique (BMAD) ---
  const handleNextTechnique = useCallback(() => {
    if (isStreaming) return;
    socketRef.current?.emit('brainstorm:action', {
      brainstormId: id,
      type: 'next_technique',
    });
  }, [id, isStreaming]);

  // --- Build chat data ---
  const chatData = useMemo(() => {
    const items: Array<
      | { type: 'message'; data: BrainstormTurn }
      | { type: 'typing'; agentName?: string | null }
    > = [];

    for (const t of turns) {
      items.push({ type: 'message', data: t });
    }

    // Append streaming buffer if active
    if (isStreaming && streamingBuffer) {
      items.push({
        type: 'message',
        data: {
          id: '__streaming__',
          role: 'agent',
          agentName: activeAgentName ?? 'Agent',
          message: streamingBuffer,
          phase,
          timestamp: Date.now(),
        },
      });
    }

    // Show typing indicator — even before agent name is known
    if (isStreaming && !streamingBuffer) {
      items.push({
        type: 'typing' as const,
        agentName: activeAgentName,
      });
    }

    return items;
  }, [turns, isStreaming, streamingBuffer, activeAgentName, phase]);

  // --- Render ---
  const renderChatItem = useCallback(
    (item:
      | { type: 'message'; data: BrainstormTurn }
      | { type: 'typing'; agentName?: string | null }
    ) => {
      if (item.type === 'typing') {
        return <TypingIndicator agentName={item.agentName ?? 'Agent'} />;
      }
      return (
        <ChatMessage
          turn={item.data}
          isStreaming={item.data.id === '__streaming__'}
        />
      );
    },
    [activeAgentName],
  );

  // --- Loading ---
  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={Colors.background.primary} />
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.accent.primary} size="large" />
          <Text style={styles.loadingText}>Loading brainstorm...</Text>
        </View>
      </View>
    );
  }

  // --- Error ---
  if (error) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={Colors.background.primary} />
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={48} color={Colors.text.muted} style={styles.errorEmoji} />
          <Text style={styles.errorTitle}>Something Went Wrong</Text>
          <Text style={styles.errorDescription}>{error}</Text>
          <Pressable
            style={styles.errorButton}
            onPress={() => router.replace('/(main)/debate')}
          >
            <Text style={styles.errorButtonText}>Back</Text>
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
      <StatusBar barStyle="light-content" backgroundColor={Colors.background.primary} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} style={styles.backText} />
          </Pressable>
          <View style={styles.headerCenter}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="bulb-outline" size={16} color={Colors.accent.primary} />
              <Text style={styles.headerTitle} numberOfLines={1}>
                {session?.idea || 'Brainstorm'}
            </Text>
            </View>
            <PhaseBadge phase={phase} />
            {isBmadSession && currentTechnique && (
              <TechniqueIndicator
                technique={currentTechnique}
                index={currentTechIndex}
                total={totalTechniques}
              />
            )}
            {isBmadSession && ideaCount > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="bulb-outline" size={12} color={Colors.accent.primary} />
                <Text style={styles.ideaCounter}>{ideaCount} ideas</Text>
              </View>
            )}
          </View>
          <Pressable onPress={handleEnd} hitSlop={12}>
            <Text style={styles.endText}>End</Text>
          </Pressable>
        </View>

        {/* Agent pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.agentPillsRow}
        >
          {agents.map((a: BrainstormAgent) => (
            <AgentPill
              key={a.id}
              name={a.name}
              role={a.role}
              isActive={activeAgentName === a.name}
            />
          ))}
        </ScrollView>
      </View>

      {/* Chat messages */}
      <FlatList
        ref={flatListRef}
        data={chatData}
        keyExtractor={(item, idx) =>
          item.type === 'typing' ? `typing_${idx}` : item.data.id
        }
        renderItem={({ item }) => renderChatItem(item)}
        contentContainerStyle={[styles.chatList, { paddingBottom: insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      />

      {/* Synthesis Panel */}
      {showSynthesis && synthesis && (
        <View style={styles.synthesisPanel}>
          <View style={styles.synthesisHeader}>
            <Ionicons name="clipboard-outline" size={18} color={Colors.text.primary} />
            <Text style={styles.synthesisTitle}>Synthesis Output</Text>
            <Pressable onPress={() => setShowSynthesis(false)}>
              <Ionicons name="close" size={18} color={Colors.text.muted} />
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.synthesisTabs}>
            {(Object.keys(synthesis) as Array<keyof BrainstormOutput>).map((key) => (
              <Pressable key={key} style={styles.synthesisTab}>
                <Text style={styles.synthesisTabText}>{key}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Action buttons */}
      {!isEnded && !isSynthesizing && (
        <View style={[styles.actionRow, { paddingBottom: Math.max(Spacing.sm, insets.bottom) }]}>
          <Pressable
            style={[
              styles.actionButton,
              partyMode && styles.actionButtonPartyActive,
            ]}
            onPress={() => {
              const next = !partyMode;
              setPartyMode(next);
              if (next && !isStreaming) {
                // Start party mode — server handles all agent turns
                setStreaming(true);
                setActiveAgent(null);
                socketRef.current?.emit('brainstorm:party', { brainstormId: id });
              } else if (!next) {
                // Stop party mode — next batch:done will NOT auto-continue
              }
            }}
            disabled={isStreaming && !partyMode}
          >
            <Text
              style={[
                styles.actionButtonText,
                partyMode && styles.actionButtonTextPartyActive,
              ]}
            >
              {partyMode ? 'Stop' : 'Party'}
            </Text>
          </Pressable>
          {!partyMode && (
            <Pressable style={styles.actionButton} onPress={handleContinue}>
              <Text style={styles.actionButtonText}>Lanjut</Text>
            </Pressable>
          )}
          {isBmadSession && !partyMode && (
            <Pressable style={styles.actionButton} onPress={handleNextTechnique}>
              <Ionicons name="refresh-outline" size={14} color={Colors.text.muted} style={styles.actionButtonText} />
              <Text style={styles.actionButtonText}>Teknik Baru</Text>
            </Pressable>
          )}
          <Pressable style={styles.actionButtonPrimary} onPress={handleSynthesize}>
            <Ionicons name="clipboard-outline" size={14} color="#fff" style={styles.actionButtonTextPrimary} />
            <Text style={styles.actionButtonTextPrimary}>Ringkasan</Text>
          </Pressable>
        </View>
      )}

      {/* Input bar */}
      {!isEnded && (
        <View style={[styles.inputBar, { paddingTop: Spacing.sm, paddingBottom: Math.max(Spacing.sm, insets.bottom) }]}>
          <TextInput
            ref={inputRef}
            style={styles.input}
            value={inputText}
            onChangeText={setInputText}
            placeholder={
              isSynthesizing
                ? 'Menyusun ringkasan...'
                : partyMode
                  ? 'Party mode — agents sedang berdiskusi otomatis...'
                  : isStreaming
                    ? activeAgentName
                      ? `${activeAgentName} sedang mengetik...`
                      : 'Agent sedang berpikir...'
                    : 'Reply atau tanya follow-up...'
            }
            placeholderTextColor={Colors.text.muted}
            editable={!isStreaming && !isSynthesizing}
            multiline
            maxLength={1000}
          />
          <Pressable
            style={[
              styles.sendButton,
              (!inputText.trim() || isStreaming || isSynthesizing) && styles.sendButtonDisabled,
            ]}
            onPress={handleSend}
            disabled={!inputText.trim() || isStreaming || isSynthesizing}
          >
            <Ionicons name="arrow-up" size={Typography.fontSize.xl} color={Colors.text.primary} />
          </Pressable>
        </View>
      )}

      {/* Ended state */}
      {isEnded && (
        <View style={[styles.endedBar, { paddingTop: Spacing.md, paddingBottom: Math.max(Spacing.md, insets.bottom) }]}>
          <Ionicons name="checkmark-circle-outline" size={16} color={Colors.accent.primary} style={styles.endedText} />
          <Text style={styles.endedText}>Sesi selesai</Text>
          <View style={{ flexDirection: 'row', gap: 8, flex: 1 }}>
            <Pressable
              style={[styles.newButton, { flex: 1 }]}
              onPress={() => router.replace(`/(main)/brainstorm-result?id=${id}`)}
            >
              <Ionicons name="clipboard-outline" size={14} color={Colors.accent.primary} style={styles.newButtonText} />
              <Text style={styles.newButtonText}>Lihat Ringkasan</Text>
            </Pressable>
            {currentSession?.output && (
              <Pressable
                style={[styles.newButton, { flex: 1, backgroundColor: '#6C5CE7' }]}
                onPress={async () => {
                  try {
                    const { exportBrainstormPdf } = await import('../../../src/utils/brainstorm-pdf');
                    await exportBrainstormPdf({
                      idea: currentSession.idea || '',
                      output: currentSession.output!,
                      focus: currentSession.focus,
                      createdAt: new Date().toISOString(),
                    });
                  } catch (e) {
                    Alert.alert('Export Gagal', String(e));
                  }
                }}
              >
                <Ionicons name="document-text-outline" size={14} color="#fff" style={styles.newButtonText} />
                <Text style={[styles.newButtonText, { color: '#fff' }]}>Export PDF</Text>
              </Pressable>
            )}
          </View>
          <Pressable style={[styles.newButton, { marginTop: 8 }]} onPress={() => router.replace('/(main)/brainstorm-setup')}>
            <Ionicons name="add-circle-outline" size={14} color={Colors.accent.primary} style={styles.newButtonText} />
            <Text style={styles.newButtonText}>Brainstorm Baru</Text>
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },

  // Header
  header: {
    backgroundColor: Colors.background.secondary,
    borderBottomWidth: 1,
    borderBottomColor: Colors.background.tertiary,
    paddingTop: Spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  backText: {
    fontSize: 24,
    color: Colors.text.primary,
  },
  headerCenter: {
    flex: 1,
    marginHorizontal: Spacing.sm,
  },
  headerTitle: {
    fontSize: Typography.fontSize.md,
    fontWeight: 'bold' as '700',
    color: Colors.text.primary,
  },
  endText: {
    fontSize: Typography.fontSize.md,
    color: Colors.accent.tertiary,
    fontWeight: 'bold' as '700',
  },

  // Phase badge
  phaseBadge: {
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  phaseBadgeActive: {},
  phaseBadgeText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
  },
  phaseBadgeTextActive: {
    color: Colors.accent.primary,
  },
  ideaCounter: {
    fontSize: 11,
    color: Colors.accent.primary,
    marginTop: 2,
  },

  // Agent pills
  agentPillsRow: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  agentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background.tertiary,
    borderRadius: 16,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    gap: 4,
  },
  agentPillActive: {
    backgroundColor: Colors.accent.primary + '20',
    borderWidth: 1,
    borderColor: Colors.accent.primary,
  },
  agentPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.text.muted,
  },
  agentPillDotActive: {
    backgroundColor: Colors.accent.primary,
  },
  agentPillText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
  },
  agentPillTextActive: {
    color: Colors.text.primary,
  },
  agentPillRole: {
    fontSize: 10,
    color: Colors.text.muted,
  },

  // Chat
  chatList: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },

  // Message
  messageContainer: {
    flexDirection: 'row',
    marginBottom: Spacing.sm,
    alignItems: 'flex-start',
    gap: Spacing.sm,
    maxWidth: '100%',
  },
  messageContainerUser: {
    justifyContent: 'flex-end',
  },
  agentAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.accent.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    flexShrink: 0,
  },
  agentAvatarText: {
    fontSize: 14,
    fontWeight: 'bold' as '700',
    color: Colors.text.inverse,
  },
  messageBubbleWrap: {
    flex: 1,
    minWidth: 0,
  },
  messageBubble: {
    flexShrink: 1,
    borderRadius: 16,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  agentBubble: {
    backgroundColor: Colors.background.secondary,
    borderTopLeftRadius: 4,
    alignSelf: 'flex-start',
  },
  userBubble: {
    backgroundColor: Colors.accent.primary,
    borderTopRightRadius: 4,
    alignSelf: 'flex-end',
  },
  streamingBubble: {
    borderWidth: 1,
    borderColor: Colors.accent.primary + '40',
  },
  agentName: {
    fontSize: Typography.fontSize.xs,
    fontWeight: 'bold' as '700',
    color: Colors.accent.primary,
    marginBottom: 2,
  },
  messageText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
    lineHeight: Typography.lineHeight.lg,
  },
  userMessageText: {
    color: Colors.text.inverse,
  },
  streamingCursor: {
    color: Colors.accent.primary,
    fontSize: Typography.fontSize.sm,
  },

  // System message
  systemMessageContainer: {
    alignItems: 'center',
    marginVertical: Spacing.sm,
  },
  systemMessageText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    backgroundColor: Colors.background.tertiary,
    borderRadius: 12,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },

  // Typing
  typingContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  typingBubble: {
    backgroundColor: Colors.background.secondary,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  typingName: {
    fontSize: Typography.fontSize.xs,
    fontWeight: 'bold' as '700',
    color: Colors.accent.primary,
    marginBottom: 4,
  },
  typingDotsRow: {
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
  },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.text.muted + '40',
  },
  typingDotActive: {
    backgroundColor: Colors.accent.primary,
  },

  // Synthesis
  synthesisPanel: {
    backgroundColor: Colors.background.secondary,
    borderTopWidth: 1,
    borderTopColor: Colors.accent.primary,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  synthesisHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  synthesisTitle: {
    fontSize: Typography.fontSize.md,
    fontWeight: 'bold' as '700',
    color: Colors.text.primary,
  },
  synthesisClose: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
  },
  synthesisTabs: {
    gap: Spacing.sm,
  },
  synthesisTab: {
    backgroundColor: Colors.accent.primary + '20',
    borderRadius: 12,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  synthesisTabText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.accent.primary,
    fontWeight: '600' as '600',
  },

  // Actions
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.background.primary,
    borderTopWidth: 1,
    borderTopColor: Colors.background.tertiary,
  },
  actionButton: {
    flex: 1,
    backgroundColor: Colors.background.tertiary,
    borderRadius: 10,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  actionButtonPrimary: {
    flex: 1,
    backgroundColor: Colors.accent.primary,
    borderRadius: 10,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  actionButtonText: {
    fontSize: Typography.fontSize.sm,
    fontWeight: '600' as '600',
    color: Colors.text.secondary,
  },
  actionButtonTextPrimary: {
    fontSize: Typography.fontSize.sm,
    fontWeight: '600' as '600',
    color: Colors.text.inverse,
  },
  actionButtonPartyActive: {
    backgroundColor: '#e84393',
  },
  actionButtonTextPartyActive: {
    color: '#ffffff',
  },

  // Input
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.background.primary,
    borderTopWidth: 1,
    borderTopColor: Colors.background.tertiary,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.background.secondary,
    borderRadius: 20,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: Typography.fontSize.sm,
    color: Colors.text.primary,
    maxHeight: 100,
    lineHeight: Typography.lineHeight.lg,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.accent.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.4,
  },
  sendButtonText: {
    fontSize: 20,
    color: Colors.text.inverse,
    fontWeight: 'bold' as '700',
  },

  // Ended
  endedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.background.secondary,
    borderTopWidth: 1,
    borderTopColor: Colors.background.tertiary,
  },
  endedText: {
    fontSize: Typography.fontSize.md,
    fontWeight: 'bold' as '700',
    color: Colors.accent.primary,
  },
  newButton: {
    backgroundColor: Colors.accent.primary,
    borderRadius: 10,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  newButtonText: {
    fontSize: Typography.fontSize.sm,
    fontWeight: '600' as '600',
    color: Colors.text.inverse,
  },

  // Loading/Error states
  centerState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
  },
  errorEmoji: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  errorTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: 'bold' as '700',
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  errorDescription: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  errorButton: {
    backgroundColor: Colors.accent.primary,
    borderRadius: 10,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  errorButtonText: {
    fontSize: Typography.fontSize.md,
    fontWeight: '600' as '600',
    color: Colors.text.inverse,
  },
});
