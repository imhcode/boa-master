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
import { Ionicons } from '@expo/vector-icons';

import Stitch from '../../src/theme/stitch';
import Spacing from '../../src/theme/spacing';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// --- Onboarding Page Data ---

interface OnboardingPage {
  id: string;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}

const PAGES: OnboardingPage[] = [
  {
    id: 'what',
    title: 'What is BY ONE AYO?',
    description:
      'A multiplayer AI debate engine where AI personas challenge your ideas. They can attack, defend, and even form coalitions against you.',
    icon: 'chatbubbles-outline',
    color: Stitch.primary.container,
  },
  {
    id: 'how',
    title: 'How It Works',
    description:
      'Present your idea. AI agents will critique it from different perspectives. Watch tension rise, manage your heart rate, and counter arguments to win them over.',
    icon: 'compass-outline',
    color: Stitch.secondary.container,
  },
  {
    id: 'start',
    title: 'Start Debating',
    description:
      'Choose your opponents. Defend your ideas. Survive the pressure. Can you convince them all?',
    icon: 'play-outline',
    color: Stitch.tertiary.default,
  },
];

// --- Components ---

function OnboardingCard({ page }: { page: OnboardingPage }) {
  return (
    <View style={styles.card}>
      <View style={[styles.iconCircle, { backgroundColor: page.color + '20' }]}>
        <Ionicons name={page.icon} size={48} color={page.color} />
      </View>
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
        {PAGES.map((page, index) => (
          <View
            key={index}
            style={[
              styles.dot,
              index === currentPage && { backgroundColor: page.color, width: 24 },
            ]}
          />
        ))}
      </View>

      {/* CTA button */}
      <Pressable
        style={[styles.button, { backgroundColor: PAGES[currentPage].color }]}
        onPress={handleNext}
      >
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
    backgroundColor: Stitch.bg.base,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
  },
  skipText: {
    fontSize: 14,
    color: Stitch.text.outline,
    textAlign: 'right',
    marginBottom: Spacing.lg,
  },
  card: {
    width: SCREEN_WIDTH - Spacing.lg * 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  iconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xxl,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: Stitch.text.onBackground,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  description: {
    fontSize: 16,
    color: Stitch.text.outline,
    textAlign: 'center',
    lineHeight: 24,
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
    backgroundColor: Stitch.glass.border,
  },
  button: {
    paddingVertical: Spacing.md,
    borderRadius: 12,
    alignItems: 'center',
    marginHorizontal: Spacing.lg,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
});
