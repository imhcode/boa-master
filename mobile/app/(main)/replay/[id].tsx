// ============================================================
// BY ONE AYO -- Replay Screen
// Read-only replay of past debate with auto-play & manual mode
// ============================================================

import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import Colors from '../../../src/theme/colors';
import Spacing from '../../../src/theme/spacing';
import Typography from '../../../src/theme/typography';
import { apiClient } from '../../../src/utils/api';
import type { DebateMessage } from '../../../src/types';

type Speed = 1 | 2;

// --- Server response types ---

interface ReplayTurn {
  id: string;
  turnNumber: number;
  content: string;
  type: string;
  role: string;
  agentName?: string;
  tensionBefore?: number;
  tensionAfter?: number;
}

interface ReplayAgent {
  id: string;
  name: string;
  tension: number;
  alignment: number;
  trust: number;
  mode: string;
}

interface ReplayScore {
  logic: number;
  defense: number;
  consistency: number;
  total: number;
  xp: number;
}

interface ReplayData {
  id: string;
  topic: string;
  mode: string;
  status: string;
  agents: ReplayAgent[];
  turns: ReplayTurn[];
  score: ReplayScore | null;
  result?: any;
}

const speakerColors: Record<string, string> = {
  user: Colors.accent.primary,
  ally: '#22c55e',
  opponent: '#ef4444',
};

function getSpeakerMode(msg: DebateMessage): 'user' | 'ally' | 'opponent' {
  if (msg.role === 'user') return 'user';
  return 'opponent';
}

function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ReplayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList>(null);

  const [replayData, setReplayData] = useState<ReplayData | null>(null);
  const [messages, setMessages] = useState<DebateMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [visibleCount, setVisibleCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const totalMessages = messages.length;
  const progress = totalMessages > 0 ? visibleCount / totalMessages : 0;

  // Fetch debate from API
  useEffect(() => {
    let cancelled = false;

    async function fetchDebate() {
      try {
        const { data } = await apiClient.get<ReplayData>(`/debate/${id}`);
        if (cancelled) return;

        setReplayData(data);

        // Map server turns to DebateMessage format
        const mapped: DebateMessage[] = (data.turns || []).map((t, i) => ({
          id: t.id || `turn-${i}`,
          role: (t.role as DebateMessage['role']) || 'agent',
          agentName: t.agentName,
          message: (t as any).content || t.content || (t as any).message || '',
          type: (t.type as DebateMessage['type']) || 'normal',
          strength: 'medium' as const,
          clash: false,
          timestamp: Date.now() - (data.turns.length - i) * 5000, // approximate timestamps
        }));

        setMessages(mapped);
        setVisibleCount(Math.min(3, mapped.length));
        setLoading(false);
      } catch (err: any) {
        if (cancelled) return;
        setError(err?.message || 'Failed to load debate');
        setLoading(false);
      }
    }

    fetchDebate();
    return () => { cancelled = true; };
  }, [id]);

  // Auto-play timer
  useEffect(() => {
    if (isPlaying && visibleCount < totalMessages) {
      const delay = speed === 2 ? 800 : 1500;
      intervalRef.current = setInterval(() => {
        setVisibleCount((prev) => {
          const next = prev + 1;
          if (next >= totalMessages) {
            setIsPlaying(false);
            return totalMessages;
          }
          return next;
        });
      }, delay);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isPlaying, speed, visibleCount, totalMessages]);

  // Auto-scroll
  useEffect(() => {
    if (visibleCount > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [visibleCount]);

  const togglePlay = () => {
    if (visibleCount >= totalMessages) {
      setVisibleCount(Math.min(3, totalMessages));
      setIsPlaying(true);
    } else {
      setIsPlaying(!isPlaying);
    }
  };

  const showAll = () => {
    setVisibleCount(totalMessages);
    setIsPlaying(false);
  };

  const visibleMessages = messages.slice(0, visibleCount);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={Colors.accent.primary} />
          </Pressable>
          <Text style={styles.headerTitle}>Replay</Text>
          <View style={{ width: 60 }} />
        </View>
        <View style={styles.emptyState}>
          <ActivityIndicator size="large" color={Colors.accent.primary} />
          <Text style={styles.emptyTitle}>Loading debate...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !replayData) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={Colors.accent.primary} />
          </Pressable>
          <Text style={styles.headerTitle}>Replay</Text>
          <View style={{ width: 60 }} />
        </View>
        <View style={styles.emptyState}>
          <Ionicons name="search-outline" size={48} color={Colors.text.muted} style={styles.emptyEmoji} />
          <Text style={styles.emptyTitle}>Debate not found</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryButton} onPress={() => router.back()}>
            <Text style={styles.retryButtonText}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={Colors.accent.primary} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {replayData.topic}
        </Text>
        <Pressable onPress={showAll}>
          <Text style={styles.showAllText}>Show All</Text>
        </Pressable>
      </View>

      {/* Progress bar */}
      <View style={styles.progressContainer}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
        </View>
        <Text style={styles.progressText}>
          {visibleCount}/{totalMessages}
        </Text>
      </View>

      {/* Messages */}
      <FlatList
        ref={flatListRef}
        data={visibleMessages}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const mode = getSpeakerMode(item);
          const isUser = mode === 'user';
          return (
            <View
              style={[
                styles.messageBubble,
                isUser && styles.userBubble,
                item.clash && styles.clashBubble,
              ]}
            >
              <View style={styles.messageHeader}>
                <View style={styles.speakerRow}>
                  <View
                    style={[styles.speakerDot, { backgroundColor: speakerColors[mode] }]}
                  />
                  <Text style={styles.speakerName}>
                    {item.role === 'user' ? 'You' : item.agentName ?? 'Agent'}
                  </Text>
                </View>
                <View style={styles.badgeRow}>
                  {item.clash && (
                    <Ionicons name="flash" size={10} color="#ef4444" style={styles.clashBadge} />
                  )}
                  <Text style={styles.strengthBadge}>
                    {item.strength === 'strong' ? <Ionicons name="barbell" size={14} /> : item.strength === 'weak' ? <Ionicons name="sad-outline" size={14} /> : <Ionicons name="chatbubble-outline" size={14} />}
                  </Text>
                  <Text style={styles.timeText}>{formatTimestamp(item.timestamp)}</Text>
                </View>
              </View>
              <Text style={styles.messageContent}>{item.message}</Text>
            </View>
          );
        }}
        contentContainerStyle={[styles.messageList, { paddingBottom: insets.bottom }]}
        showsVerticalScrollIndicator={false}
      />

      {/* Controls */}
      <View style={[styles.controls, { paddingTop: Spacing.md, paddingBottom: Math.max(Spacing.md, insets.bottom) }]}>
        <Pressable style={styles.controlButton} onPress={() => setSpeed(speed === 1 ? 2 : 1)}>
          <Text style={styles.controlText}>{speed}x</Text>
        </Pressable>
        <Pressable style={styles.playButton} onPress={togglePlay}>
          <Text style={styles.playText}>
            {visibleCount >= totalMessages ? '↻' : isPlaying ? '⏸' : '▶'}
          </Text>
        </Pressable>
        <Pressable style={styles.controlButton} onPress={showAll}>
          <Text style={styles.controlText}>⏭</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  backButton: {
    fontSize: Typography.fontSize.md,
    color: Colors.accent.primary,
  },
  headerTitle: {
    flex: 1,
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    textAlign: 'center',
    marginHorizontal: Spacing.sm,
  },
  showAllText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.accent.primary,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    backgroundColor: Colors.border,
    borderRadius: 2,
    marginRight: Spacing.sm,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.accent.primary,
    borderRadius: 2,
  },
  progressText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    width: 40,
    textAlign: 'right',
  },
  messageList: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  messageBubble: {
    backgroundColor: Colors.background.secondary,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  userBubble: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  clashBubble: {
    borderColor: 'rgba(239, 68, 68, 0.5)',
    borderWidth: 2,
  },
  messageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  speakerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  speakerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: Spacing.xs,
  },
  speakerName: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  clashBadge: {
    fontSize: 10,
    color: '#ef4444',
    fontWeight: Typography.fontWeight.bold as '700',
    marginRight: 4,
  },
  strengthBadge: {
    fontSize: 14,
    marginRight: 4,
  },
  timeText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
  },
  messageContent: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    lineHeight: Typography.lineHeight.lg,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background.secondary,
  },
  controlButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
  },
  playButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playText: {
    fontSize: 24,
    color: '#ffffff',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    fontSize: Typography.fontSize.xl,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
  errorText: {
    fontSize: 14,
    color: Colors.error,
    marginBottom: 16,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: Colors.accent.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
});
