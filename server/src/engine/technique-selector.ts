/**
 * BY ONE AYO — Technique Selector
 * Selects brainstorming techniques based on the chosen approach.
 */

import type {
  BrainstormTechnique,
  BrainstormApproach,
  BrainstormTechniqueCategory,
} from '../types/brainstorm.types';

import * as techniqueLibrary from './technique-library.json';

const ALL_TECHNIQUES: BrainstormTechnique[] = techniqueLibrary as BrainstormTechnique[];

/**
 * Get all available techniques.
 */
export function getAllTechniques(): BrainstormTechnique[] {
  return ALL_TECHNIQUES;
}

/**
 * Get techniques by category.
 */
export function getTechniquesByCategory(category: BrainstormTechniqueCategory): BrainstormTechnique[] {
  return ALL_TECHNIQUES.filter(t => t.category === category);
}

/**
 * Get a specific technique by ID.
 */
export function getTechniqueById(id: string): BrainstormTechnique | undefined {
  return ALL_TECHNIQUES.find(t => t.id === id);
}

/**
 * Get all unique categories.
 */
export function getAllCategories(): BrainstormTechniqueCategory[] {
  const categories = new Set<BrainstormTechniqueCategory>();
  for (const t of ALL_TECHNIQUES) {
    categories.add(t.category);
  }
  return Array.from(categories);
}

/**
 * Select techniques based on the brainstorm approach.
 */
export function selectTechniques(
  approach: BrainstormApproach,
  topic?: string,
  userSelections?: string[],
): BrainstormTechnique[] {
  switch (approach) {
    case 'ai-recommended':
      return selectAIRecommended(topic);

    case 'user-selected':
      return selectUserSelected(userSelections ?? []);

    case 'random':
      return selectRandom();

    case 'progressive':
      return selectProgressive();

    default:
      return selectRandom();
  }
}

/**
 * AI-recommended: analyze topic keywords → pick relevant techniques.
 * Falls back to diverse random if topic is vague.
 */
function selectAIRecommended(topic?: string): BrainstormTechnique[] {
  if (!topic || topic.trim().length < 5) {
    return selectRandom();
  }

  const topicLower = topic.toLowerCase();
  const scored: Array<{ technique: BrainstormTechnique; score: number }> = [];

  // Keyword → category relevance mapping
  const keywordCategoryMap: Record<string, BrainstormTechniqueCategory[]> = {
    'tech|software|app|code|develop|engineer|program': ['deep', 'structured'],
    'business|startup|revenue|market|customer|profit': ['structured', 'collaborative'],
    'design|ux|ui|user|interface|experience': ['creative', 'introspective'],
    'science|research|experiment|data|analysis': ['deep', 'biomimetic'],
    'social|community|people|culture|society': ['cultural', 'collaborative'],
    'art|creative|music|story|narrative': ['creative', 'wild'],
    'problem|challenge|fix|solve|issue': ['deep', 'theatrical'],
    'idea|innovation|invent|novel|new': ['wild', 'quantum'],
    'environment|nature|green|sustain|eco': ['biomimetic', 'cultural'],
    'strategy|plan|goal|vision|future': ['structured', 'quantum'],
  };

  let maxScore = 0;
  for (const technique of ALL_TECHNIQUES) {
    let score = 0;
    for (const [keywords, categories] of Object.entries(keywordCategoryMap)) {
      if (categories.includes(technique.category) && keywords.split('|').some(k => topicLower.includes(k))) {
        score += 2;
      }
    }
    // Bonus for default techniques
    if (technique.isDefault) score += 1;
    scored.push({ technique, score });
    if (score > maxScore) maxScore = score;
  }

  // If no strong matches, fall back to random
  if (maxScore <= 1) {
    return selectRandom();
  }

  // Pick top 4-5 techniques from different categories
  const sorted = scored
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score);

  const selected: BrainstormTechnique[] = [];
  const usedCategories = new Set<BrainstormTechniqueCategory>();

  for (const { technique } of sorted) {
    if (selected.length >= 5) break;
    if (!usedCategories.has(technique.category) || selected.length < 3) {
      selected.push(technique);
      usedCategories.add(technique.category);
    }
  }

  return selected.length > 0 ? selected : selectRandom();
}

/**
 * User-selected: validate and return user's picks.
 * Falls back to random if selections are invalid.
 */
function selectUserSelected(userSelections: string[]): BrainstormTechnique[] {
  const techniques = userSelections
    .map(id => ALL_TECHNIQUES.find(t => t.id === id))
    .filter((t): t is BrainstormTechnique => t !== undefined);

  return techniques.length > 0 ? techniques : selectRandom();
}

/**
 * Random: pick 3 techniques from different categories.
 */
function selectRandom(): BrainstormTechnique[] {
  const categories = getAllCategories();
  const shuffled = [...categories].sort(() => Math.random() - 0.5);
  const selected: BrainstormTechnique[] = [];

  for (const cat of shuffled.slice(0, 4)) {
    const inCat = ALL_TECHNIQUES.filter(t => t.category === cat);
    if (inCat.length > 0) {
      const pick = inCat[Math.floor(Math.random() * inCat.length)];
      selected.push(pick);
    }
  }

  return selected;
}

/**
 * Progressive: fixed order that follows the creative process.
 * Divergent → Pattern Recognition → Convergent → Action
 */
function selectProgressive(): BrainstormTechnique[] {
  // Divergent phase (expand ideas)
  const divergent = [
    getTechniqueById('scamper')!,
    getTechniqueById('random-entry')!,
  ].filter(Boolean);

  // Pattern phase (find connections)
  const pattern = [
    getTechniqueById('morphological-analysis')!,
  ].filter(Boolean);

  // Convergent phase (refine and select)
  const convergent = [
    getTechniqueById('six-thinking-hats')!,
    getTechniqueById('first-principles')!,
  ].filter(Boolean);

  // Action phase (plan next steps)
  const action = [
    getTechniqueById('five-whys')!,
  ].filter(Boolean);

  return [...divergent, ...pattern, ...convergent, ...action];
}
