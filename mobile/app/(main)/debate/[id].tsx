// ============================================================
// BY ONE AYO — Live Debate Screen
// Main chat UI with streaming, action buttons, and status bars
// Route: /(main)/debate/[id]
// ============================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import { useDebateStore } from '../../../src/store/debateStore';
import { useUserStore } from '../../../src/store/userStore';
import { useUIStore } from '../../../src/store/uiStore';
import type { DebateMessage, UserAction } from '../../../src/types';

import ChatMessage from '../../../src/components/ChatMessage';
import TypingIndicator from '../../../src/components/TypingIndicator';
import ActionButtons from '../../../src/components/ActionButtons';
import DebateHeader from '../../../src/components/DebateHeader';
import TensionBar from '../../../src/components/TensionBar';
import AlignmentIndicator from '../../../src/components/AlignmentIndicator';
import HeartRateDisplay from '../../../src/components/HeartRateDisplay';

export default function LiveDebateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    currentDebate,
    agents,
    turns,
    sessionState,
    isStreaming,
    addTurn,
    updateSessionState,
    setStreaming,
    endDebate,
  } = useDebateStore();
  const { userState } = useUserStore();
  const { showOverlay, hideOverlay } = useUIStore();

  const [inputText, setInputText] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const flatListRef = useRef<FlatList>(null);
  const inputRef = useRef<TextInput>(null);

  const isUserTurn = sessionState.phase === 'user_turn';
  const isEnded = sessionState.phase === 'end';

  // --- Auto-scroll to bottom ---
  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [turns, streamingText, scrollToBottom]);

  // --- Mock: simulate agent response for development ---
  const simulateAgentResponse = useCallback(() => {
    if (!currentDebate || isEnded) return;

    const agent = agents[0];
    if (!agent) return;

    updateSessionState({ phase: 'agent_turn', activeAgent: agent.name });

    const responses = [
      "That's an interesting idea, but have you considered the market saturation?",
      "I see potential here, but the execution risk is significant.",
      "Your logic has a gap — how do you plan to acquire initial users?",
      "Interesting perspective. But what happens when competitors catch up?",
      "The financial projections seem optimistic. Can you back those numbers?",
    ];

    const fullMessage = responses[Math.floor(Math.random() * responses.length)];

    // Simulate streaming word by word
    setStreaming(true);
    setStreamingText('');
    const words = fullMessage.split(' ');
    let accumulated = '';

    words.forEach((word, i) => {
      setTimeout(() => {
        accumulated += (i === 0 ? '' : ' ') + word;
        setStreamingText(accumulated);

        if (i === words.length - 1) {
          setStreaming(false);
          setStreamingText('');

          addTurn({
            id: crypto.randomUUID(),
            role: 'agent',
            agentName: agent.name,
            message: fullMessage,
            type: 'attack',
            strength: 'medium',
            clash: false,
            timestamp: Date.now(),
          });

          updateSessionState({
            phase: 'user_turn',
            activeAgent: null,
            turn: sessionState.turn + 1,
          });
        }
      }, i * 120);
    });
  }, [currentDebate, agents, isEnded, sessionState.turn, addTurn, updateSessionState, setStreaming]);

  // --- Send user message ---
  const handleSend = useCallback(() => {
    const text = inputText.trim();
    if (!text || !isUserTurn) return;

    setInputText('');

    addTurn({
      id: crypto.randomUUID(),
      role: 'user',
      message: text,
      type: 'normal',
      strength: 'low',
      clash: false,
      timestamp: Date.now(),
    });

    inputRef.current?.blur();

    // Trigger agent response after a short delay
    setTimeout(() => simulateAgentResponse(), 800);
  }, [inputText, isUserTurn, addTurn, simulateAgentResponse]);

  // --- Handle action button ---
  const handleAction = useCallback((action: UserAction) => {
    if (!isUserTurn) return;

    if (action === 'walk_out') {
      addTurn({
        id: crypto.randomUUID(),
        role: 'user',
        message: 'walked out',
        type: 'walk_out',
        strength: 'low',
        clash: false,
        timestamp: Date.now(),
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

      router.replace(`/debate/${currentDebate?.id}`);
      return;
    }

    addTurn({
      id: crypto.randomUUID(),
      role: 'user',
      message: `[${action}]`,
      type: action,
      strength: 'medium',
      clash: false,
      timestamp: Date.now(),
    });

    // Agent responds to action
    setTimeout(() => simulateAgentResponse(), 800);
  }, [isUserTurn, currentDebate, addTurn, endDebate, simulateAgentResponse, router]);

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
            onPress={() => router.replace('/(main)')}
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
      keyboardVerticalOffset={0}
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
