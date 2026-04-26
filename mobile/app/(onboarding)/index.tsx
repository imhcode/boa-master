// ============================================================
// BY ONE AYO -- Onboarding Screens (3-page horizontal swipe)
// Screen 1: What is BY ONE AYO
// Screen 2: How it Works
// Screen 3: Start Debating (CTA)
// ============================================================

import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewToken,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import Colors from '../../src/theme/colors';
import Spacing from '../../src/theme/spacing';
import Typography from '../../src/theme/typography';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// --- Onboarding Page Data ---

interface OnboardingPage {
  id: string;
  title: string;
  description: string;
  emoji: string;
}

const PAGES: OnboardingPage[] = [
  {
    id: 'what',
    title: 'What is BY ONE AYO?',
    description:
      'A multiplayer AI debate engine where AI personas challenge your ideas. They can attack, defend, and even form coalitions against you.',
    emoji: '⚔️',
  },
  {
    id: 'how',
    title: 'How It Works',
    description:
      'Present your idea. AI agents will critique it from different perspectives. Watch tension rise, manage your heart rate, and counter arguments to win them over.',
    emoji: '🧠',
  },
  {
    id: 'start',
    title: 'Start Debating',
    description:
      'Choose your opponents. Defend your ideas. Survive the pressure. Can you convince them all?',
    emoji: '🔥',
  },
];

// --- Components ---

function OnboardingCard({ page }: { page: OnboardingPage }) {
  return (
    <View style={styles.card}>
      <Text style={styles.emoji}>{page.emoji}</Text>
      <Text style={styles.title}>{page.title}</Text>
      <Text style={styles.description}>{page.description}</Text>
    </View>
  );
}

// --- Main Screen ---

export default function OnboardingScreen() {
  const [currentPage, setCurrentPage] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems.length > 0 && viewableItems[0].index !== null) {
        setCurrentPage(viewableItems[0].index);
      }
    },
  ).current;

  const isLastPage = currentPage === PAGES.length - 1;

  async function markOnboardingSeen() {
    await AsyncStorage.setItem('has_seen_onboarding', 'true');
  }

  function handleNext() {
    if (isLastPage) {
      markOnboardingSeen();
      router.replace('/(auth)/login');
    } else {
      flatListRef.current?.scrollToIndex({ index: currentPage + 1 });
    }
  }

  function handleSkip() {
    markOnboardingSeen();
    router.replace('/(auth)/login');
  }

  return (
    <View style={styles.container}>
      {/* Skip button */}
      <Pressable onPress={handleSkip} hitSlop={12}>
        <Text style={styles.skipText}>Skip</Text>
      </Pressable>

      {/* Pages */}
      <FlatList
        ref={flatListRef}
        data={PAGES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <OnboardingCard page={item} />}
        getItemLayout={(_, index) => ({
          length: SCREEN_WIDTH,
          offset: SCREEN_WIDTH * index,
          index,
        })}
      />

      {/* Dots indicator */}
      <View style={styles.dotsContainer}>
        {PAGES.map((_, index) => (
          <View
            key={index}
            style={[
              styles.dot,
              index === currentPage && styles.dotActive,
            ]}
          />
        ))}
      </View>

      {/* CTA button */}
      <Pressable style={styles.button} onPress={handleNext}>
        <Text style={styles.buttonText}>
          {isLastPage ? 'Start First Debate' : 'Next'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background.primary,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
  },
  skipText: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.muted,
    textAlign: 'right',
    marginBottom: Spacing.lg,
  },
  card: {
    width: SCREEN_WIDTH - Spacing.lg * 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  emoji: {
    fontSize: 64,
    marginBottom: Spacing.xl,
  },
  title: {
    fontSize: Typography.fontSize.title,
    fontWeight: Typography.fontWeight.bold as '700',
    color: Colors.text.primary,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  description: {
    fontSize: Typography.fontSize.lg,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: Typography.lineHeight.xl,
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginVertical: Spacing.lg,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.border,
  },
  dotActive: {
    backgroundColor: Colors.accent.primary,
    width: 24,
  },
  button: {
    backgroundColor: Colors.accent.primary,
    paddingVertical: Spacing.md,
    borderRadius: 12,
    alignItems: 'center',
    marginHorizontal: Spacing.lg,
  },
  buttonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold as '600',
    color: Colors.text.primary,
  },
});
