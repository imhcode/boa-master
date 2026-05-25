// ============================================================
// BY ONE AYO -- Persona Select Screen
// Grid of persona cards for selecting debate opponents
// Receives idea from route params (idea-input screen)
// ============================================================

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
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

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { PERSONAS, type PersonaConfig } from '../../src/data/personas';
import PersonaCard from '../../src/components/PersonaCard';
import DifficultyBadge from '../../src/components/DifficultyBadge';
import { apiClient } from '../../src/utils/api';
import { useUIStore } from '../../src/store/uiStore';

// --- Filter tabs ---

type FilterTab = "all" | "easy" | "medium" | "hard" | "premium";

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "easy", label: "Easy" },
  { key: "medium", label: "Medium" },
  { key: "hard", label: "Hard" },
  { key: "premium", label: "Premium" },
];

type AgentRole = 'ally' | 'opponent';

// Max agents depends on mode: ally mode = 4 (1 ally + 3 opponents), others = 3
const DEFAULT_MAX_AGENTS = 3;
const ALLY_MAX_AGENTS = 4;

// --- Filter logic ---

function matchesFilter(persona: PersonaConfig, tab: FilterTab): boolean {
  switch (tab) {
    case "all":
      return true;
    case "premium":
      return persona.is_premium;
    default:
      return persona.difficulty === tab;
  }
}

function matchesSearch(persona: PersonaConfig, query: string): boolean {
  if (!query.trim()) return true;
  const q = query.toLowerCase();
  return (
    persona.name.toLowerCase().includes(q) ||
    persona.title.toLowerCase().includes(q) ||
    persona.category.toLowerCase().includes(q)
  );
}

// --- Main Screen ---

export default function PersonaSelectScreen() {
  const params = useLocalSearchParams<{ idea?: string; mode?: string }>();
  const language = useUIStore((s) => s.language);
  const insets = useSafeAreaInsets();
  const [selection, setSelection] = useState<Map<string, AgentRole>>(new Map());
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");

  const debateMode = params.mode ?? '1v1';
  const isAllyMode = debateMode === 'ally';
  const isMultiMode = debateMode === 'multi';
  const maxAgents = isAllyMode ? ALLY_MAX_AGENTS : DEFAULT_MAX_AGENTS;
  const minAgents = isAllyMode ? 2 : 1; // Ally mode needs at least 1 ally + 1 opponent

  // Redirect if no idea provided
  useEffect(() => {
    if (!params.idea) {
      router.replace("/(main)/idea-input");
    }
  }, [params.idea]);

  const idea = params.idea || "";

  const filteredPersonas = useMemo(() => {
    return PERSONAS.filter(
      (p) => matchesFilter(p, activeTab) && matchesSearch(p, searchQuery),
    );
  }, [activeTab, searchQuery]);

  // Track selected count for limit
  const selectedSize = selection.size;
  const hasAlly = Array.from(selection.values()).some((r) => r === 'ally');
  const hasFoe = Array.from(selection.values()).some((r) => r === 'opponent');

  const togglePersona = useCallback((key: string) => {
    setSelection((prev) => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
      } else if (next.size < maxAgents) {
        // In ally mode: first agent = ally, rest = opponent
        // In other modes: all opponents
        if (isAllyMode) {
          const role: AgentRole = !hasAlly || prev.size === 0 ? 'ally' : 'opponent';
          next.set(key, role);
        } else {
          next.set(key, 'opponent');
        }
      }
      return next;
    });
  }, [hasAlly, maxAgents, isAllyMode]);

  const toggleRole = useCallback((key: string) => {
    setSelection((prev) => {
      const next = new Map(prev);
      const current = next.get(key);
      if (current === 'ally') {
        // Switch this one to opponent — remove old ally status
        next.set(key, 'opponent');
      } else if (current === 'opponent') {
        // Switch this one to ally — demote existing ally to opponent
        for (const [k, v] of next) {
          if (v === 'ally') next.set(k, 'opponent');
        }
        next.set(key, 'ally');
      }
      return next;
    });
  }, []);

  const handleStart = useCallback(async () => {
    if (selection.size === 0 || starting) return;

    // Ally mode validation: must have at least 1 ally + 1 opponent
    if (isAllyMode) {
      if (!hasAlly) {
        setStartError('Ally mode requires 1 ally. Long press an agent to set as ally.');
        return;
      }
      if (!hasFoe) {
        setStartError('Ally mode requires at least 1 opponent.');
        return;
      }
    }

    const selectedKeys = Array.from(selection.keys());
    const roles = Object.fromEntries(selection.entries());

    setStarting(true);
    setStartError("");

    try {
      const { data } = await apiClient.post<{
        id: string;
        idea: string;
        userId?: string;
      }>("/debate/start", {
        idea,
        agents: selectedKeys,
        mode: isAllyMode ? 'ally' : selectedKeys.length > 1 ? 'multi' : '1v1',
        roles,
        language,
      });

      // Pass userId as query param so debate page can use it for WebSocket auth
      const userIdParam = data.userId
        ? `?userId=${encodeURIComponent(data.userId)}`
        : "";
      router.push(`/(main)/debate/${data.id}${userIdParam}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to start debate";
      setStartError(message);
    } finally {
      setStarting(false);
    }
  }, [selection, idea, starting, language]);

  const handleEditIdea = () => {
    router.push({
      pathname: "/(main)/idea-input" as const,
      params: { idea },
    });
  };

  const isAtLimit = selectedSize >= maxAgents;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={Colors.background.primary}
      />

      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="arrow-back" size={24} color={Colors.text.secondary} />
        </Pressable>
        <Text style={styles.headerTitle}>
          {isAllyMode ? 'Ally Mode' : isMultiMode ? 'Free-for-All' : 'Choose Opponents'}
        </Text>
        <Text style={styles.headerSubtitle}>
          {isAllyMode
            ? ' Pick 1 Ally +  2–3 Opponents (long press to toggle)'
            : isMultiMode
              ? ' Select 2–4 opponents — no allies here'
              : ' Pick 1 opponent for a classic debate'}
        </Text>
      </View>

      {/* Idea Preview Card */}
      <View style={styles.ideaPreview}>
        <View style={styles.ideaPreviewLabel}>
          <Ionicons name="chatbubble-outline" size={14} color={Colors.text.muted} style={styles.ideaPreviewEmoji} />
          <Text style={styles.ideaPreviewLabelText}>Your idea</Text>
          <Pressable
            onPress={handleEditIdea}
            style={styles.editButton}
            hitSlop={8}
          >
            <Text style={styles.editButtonText}>Edit</Text>
          </Pressable>
        </View>
        <Text style={styles.ideaPreviewText} numberOfLines={3}>
          {idea}
        </Text>
      </View>

      {/* Search bar */}
      {/*<View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, title, or category..."
          placeholderTextColor={Colors.text.muted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>*/}

      {startError ? (
        <Text style={styles.startErrorText}>{startError}</Text>
      ) : null}

      {/* Filter tabs */}
      <ScrollView
        horizontal
        style={{ maxHeight: 40 }}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabsRow}
      >
        {FILTER_TABS.map((tab) => (
          <Pressable
            key={tab.key}
            style={[styles.tab, activeTab === tab.key && styles.tabActive]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text
              style={[
                styles.tabLabel,
                activeTab === tab.key && styles.tabLabelActive,
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Selection info bar */}
      <View style={styles.selectionBar}>
        <View style={styles.selectionInfo}>
          <Text style={styles.selectionText}>
            {selectedSize} of {maxAgents} selected
          </Text>
          {hasAlly && <Ionicons name="people" size={16} color={Colors.text.secondary} style={styles.allyText} />}
          {isAllyMode && !hasAlly && selectedSize > 0 && <Ionicons name="alert-circle-outline" size={16} color={Colors.warning} style={styles.noAllyText} />}
          {isAllyMode && hasAlly && !hasFoe && selectedSize > 1 && <Ionicons name="alert-circle-outline" size={16} color={Colors.warning} style={styles.noAllyText} />}
          {isAtLimit && <Text style={styles.limitText}>— limit reached</Text>}
        </View>
        {selectedSize > 0 && (
          <Pressable onPress={() => setSelection(new Map())}>
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        )}
      </View>

      {/* Persona Grid */}
      <FlatList
        data={filteredPersonas}
        numColumns={2}
        keyExtractor={(item) => item.key}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.grid}
        style={styles.flexList}
        renderItem={({ item }) => (
          <PersonaCard
            persona={item}
            selected={selection.has(item.key)}
            role={selection.get(item.key) ?? null}
            disabled={isAtLimit && !selection.has(item.key)}
            onPress={() => togglePersona(item.key)}
            onLongPress={() => selection.has(item.key) && toggleRole(item.key)}
          />
        )}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="search-outline" size={40} color={Colors.text.muted} style={styles.emptyEmoji} />
            <Text style={styles.emptyTitle}>No personas found</Text>
            <Text style={styles.emptySubtitle}>
              Try adjusting your search or filters
            </Text>
          </View>
        }
      />

      {/* Footer with Start button */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.sm }]}>
        <Pressable
          style={[
            styles.startButton,
            (selectedSize === 0 || starting || (isAllyMode && (!hasAlly || !hasFoe))) && styles.buttonDisabled,
          ]}
          onPress={handleStart}
          disabled={selectedSize === 0 || starting || (isAllyMode && (!hasAlly || !hasFoe))}
        >
          {starting ? (
            <ActivityIndicator color={Colors.text.primary} />
          ) : (
            <Text style={styles.startButtonText}>
              Start Debate{selectedSize > 0 ? ` (${selectedSize})` : ""}
            </Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },

  // Header
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  backText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    marginBottom: Spacing.sm,
  },
  headerTitle: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as "700",
    color: Colors.text.primary,
  },
  headerSubtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    marginTop: Spacing.xs,
  },

  // Idea Preview
  ideaPreview: {
    marginHorizontal: Spacing.lg,
    backgroundColor: Colors.accent.primary + "10",
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.accent.primary + "25",
  },
  ideaPreviewLabel: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  ideaPreviewEmoji: {
    fontSize: 14,
    marginRight: Spacing.xs,
  },
  ideaPreviewLabelText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    flex: 1,
  },
  editButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  editButtonText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.accent.primary,
    fontWeight: Typography.fontWeight.medium as "500",
  },
  ideaPreviewText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    lineHeight: Typography.lineHeight.lg,
  },

  // Search
  searchContainer: {
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  searchInput: {
    backgroundColor: Colors.surface.default,
    borderRadius: 10,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  startErrorText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.error,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },

  // Filter tabs
  tabsRow: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  tab: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    backgroundColor: Colors.surface.default,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tabActive: {
    backgroundColor: Colors.accent.primary,
    borderColor: Colors.accent.primary,
  },
  tabLabel: {
    fontSize: Typography.fontSize.sm,
    fontWeight: Typography.fontWeight.medium as "500",
    color: Colors.text.secondary,
  },
  tabLabelActive: {
    color: Colors.text.primary,
    fontWeight: Typography.fontWeight.semibold as "600",
  },

  // Selection bar
  selectionBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  selectionInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  selectionText: {
    fontSize: Typography.fontSize.md,
    color: Colors.accent.primary,
    fontWeight: Typography.fontWeight.semibold as "600",
  },
  limitText: {
    fontSize: Typography.fontSize.sm,
    color: Colors.text.muted,
    marginLeft: Spacing.xs,
  },
  allyText: {
    fontSize: Typography.fontSize.md,
  },
  noAllyText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.warning,
    fontWeight: Typography.fontWeight.medium as '500',
  },
  clearText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
  },

  // Grid
  grid: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  row: {
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },

  // Empty state
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.xxl * 2,
  },
  emptyEmoji: {
    fontSize: 40,
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as "600",
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
  },
  emptySubtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
  },

  // Footer
  flexList: {
    flex: 1,
  },
  footer: {
    backgroundColor: Colors.background.primary,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  startButton: {
    backgroundColor: Colors.accent.primary,
    paddingVertical: Spacing.md,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  startButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as "600",
    color: Colors.text.primary,
  },
});
