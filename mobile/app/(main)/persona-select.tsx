// ============================================================
// BY ONE AYO -- Persona Select Screen
// Grid of persona cards for selecting debate opponents
// ============================================================

import {
  router
} from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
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

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';
import { PERSONAS, type PersonaConfig } from '../../src/data/personas';
import PersonaCard from '../../src/components/PersonaCard';
import DifficultyBadge from '../../src/components/DifficultyBadge';
import { apiClient } from '../../src/utils/api';
import { useUIStore } from '../../src/store/uiStore';

// --- Filter tabs ---

type FilterTab = 'all' | 'easy' | 'medium' | 'hard' | 'premium';

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'easy', label: 'Easy' },
  { key: 'medium', label: 'Medium' },
  { key: 'hard', label: 'Hard' },
  { key: 'premium', label: 'Premium' },
];

const MAX_AGENTS = 4;

// --- Filter logic ---

function matchesFilter(persona: PersonaConfig, tab: FilterTab): boolean {
  switch (tab) {
    case 'all':
      return true;
    case 'premium':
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
  const language = useUIStore((s) => s.language);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');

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
    const idea = topic.trim() || 'Let\'s debate a topic of your choice';

    setStarting(true);
    setStartError('');

    try {
      const { data } = await apiClient.post<{ id: string; idea: string }>('/debate/start', {
        idea,
        agents: selectedKeys,
        language,
      });

      router.push(`/(main)/debate/${data.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start debate';
      setStartError(message);
    } finally {
      setStarting(false);
    }
  }, [selected, topic, starting]);

  const isAtLimit = selected.size >= MAX_AGENTS;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor={Colors.background.primary} />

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

      {/* Search bar */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, title, or category..."
          placeholderTextColor={Colors.text.muted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>

      {/* Topic input */}
      <View style={styles.topicContainer}>
        <TextInput
          style={styles.topicInput}
          placeholder="What's your debate topic or idea?"
          placeholderTextColor={Colors.text.muted}
          value={topic}
          onChangeText={setTopic}
          autoCorrect={false}
          returnKeyType="done"
          editable={!starting}
        />
      </View>
      {startError ? <Text style={styles.startErrorText}>{startError}</Text> : null}

      {/* Filter tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabsRow}
      >
        {FILTER_TABS.map((tab) => (
          <Pressable
            key={tab.key}
            style={[
              styles.tab,
              activeTab === tab.key && styles.tabActive,
            ]}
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
          {isAtLimit && (
            <Text style={styles.limitText}>— limit reached</Text>
          )}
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
      <View style={styles.footer}>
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
              Start Debate{selected.size > 0 ? ` (${selected.size})` : ''}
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
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
  },
  headerSubtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    marginTop: Spacing.xs,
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

  // Topic
  topicContainer: {
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  topicInput: {
    backgroundColor: Colors.accent.primary + '15',
    borderRadius: 10,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    fontSize: Typography.fontSize.md,
    color: Colors.text.primary,
    borderWidth: 1,
    borderColor: Colors.accent.primary + '40',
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
    fontWeight: Typography.fontWeight.medium as '500',
    color: Colors.text.secondary,
  },
  tabLabelActive: {
    color: Colors.text.primary,
    fontWeight: Typography.fontWeight.semibold as '600',
  },

  // Selection bar
  selectionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  selectionInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectionText: {
    fontSize: Typography.fontSize.md,
    color: Colors.accent.primary,
    fontWeight: Typography.fontWeight.semibold as '600',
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl * 2,
  },
  emptyEmoji: {
    fontSize: 40,
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
    marginBottom: Spacing.xs,
  },
  emptySubtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
  },

  // Footer
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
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
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  startButtonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
});
