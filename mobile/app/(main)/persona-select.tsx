// ============================================================
// BY ONE AYO -- Persona Select Screen
// Grid of persona cards for selecting debate opponents
// Receives idea from route params (idea-input screen)
// ============================================================

import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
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
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "../../src/theme/colors";
import Spacing from "../../src/theme/spacing";
import Typography from "../../src/theme/typography";
import { PERSONAS, type PersonaConfig } from "../../src/data/personas";
import PersonaCard from "../../src/components/PersonaCard";
import DifficultyBadge from "../../src/components/DifficultyBadge";
import { apiClient } from "../../src/utils/api";
import { useUIStore } from "../../src/store/uiStore";

// --- Filter tabs ---

type FilterTab = "all" | "easy" | "medium" | "hard" | "premium";

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "easy", label: "Easy" },
  { key: "medium", label: "Medium" },
  { key: "hard", label: "Hard" },
  { key: "premium", label: "Premium" },
];

const MAX_AGENTS = 3;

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
  const params = useLocalSearchParams<{ idea?: string }>();
  const language = useUIStore((s) => s.language);
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");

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

  const togglePersona = useCallback((key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else if (next.size < MAX_AGENTS) {
        next.add(key);
      }
      return next;
    });
  }, []);

  const handleStart = useCallback(async () => {
    if (selected.size === 0 || starting) return;

    const selectedKeys = Array.from(selected);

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
  }, [selected, idea, starting, language]);

  const handleEditIdea = () => {
    router.push({
      pathname: "/(main)/idea-input" as const,
      params: { idea },
    });
  };

  const isAtLimit = selected.size >= MAX_AGENTS;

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
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Choose Opponents</Text>
        <Text style={styles.headerSubtitle}>
          Select 1–{MAX_AGENTS} personas to debate with
        </Text>
      </View>

      {/* Idea Preview Card */}
      <View style={styles.ideaPreview}>
        <View style={styles.ideaPreviewLabel}>
          <Text style={styles.ideaPreviewEmoji}>💬</Text>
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
            {selected.size} of {MAX_AGENTS} selected
          </Text>
          {isAtLimit && <Text style={styles.limitText}>— limit reached</Text>}
        </View>
        {selected.size > 0 && (
          <Pressable onPress={() => setSelected(new Set())}>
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
            selected={selected.has(item.key)}
            disabled={isAtLimit && !selected.has(item.key)}
            onPress={() => togglePersona(item.key)}
          />
        )}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>🔍</Text>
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
            (selected.size === 0 || starting) && styles.buttonDisabled,
          ]}
          onPress={handleStart}
          disabled={selected.size === 0 || starting}
        >
          {starting ? (
            <ActivityIndicator color={Colors.text.primary} />
          ) : (
            <Text style={styles.startButtonText}>
              Start Debate{selected.size > 0 ? ` (${selected.size})` : ""}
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
