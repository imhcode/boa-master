// ============================================================
// BY ONE AYO — Tutorial Step Definitions
//
// All tutorial steps organized by screen. Each screen has a
// sequential walkthrough that highlights key UI elements.
// ============================================================

import type { TutorialStep, TutorialScreenKey } from '../components/tutorial/TutorialStep';

// ─── Debate Screen Tutorial (8 steps) ─────────────────────────

const DEBATE_STEPS: TutorialStep[] = [
  {
    id: 'debate-topic',
    targetId: 'debate-header',
    title: 'This is your debate topic',
    description: 'The main idea being debated is shown here. Keep it in mind as you build your arguments.',
    position: 'bottom',
    action: 'next',
  },
  {
    id: 'debate-agents',
    targetId: 'debate-agent-status',
    title: 'These are your opponents',
    description: 'AI agents with different personalities will challenge your idea. Watch how they react.',
    position: 'bottom',
    action: 'next',
  },
  {
    id: 'debate-chat',
    targetId: 'debate-chat-list',
    title: 'The debate arena',
    description: 'This is where the debate happens. Messages flow in real-time with cinematic effects.',
    position: 'center',
    action: 'next',
  },
  {
    id: 'debate-input',
    targetId: 'debate-input',
    title: 'Type your argument',
    description: 'Enter your counter-arguments here. Be clear and logical — agents will judge your reasoning.',
    position: 'top',
    action: 'interact',
  },
  {
    id: 'debate-actions',
    targetId: 'debate-action-buttons',
    title: 'Action buttons',
    description: 'Use Counter to strike back, Defend to reduce damage, Calm to lower pressure, or Walk Out to end the debate.',
    position: 'top',
    action: 'next',
  },
  {
    id: 'debate-tension',
    targetId: 'debate-tension-bar',
    title: 'Watch the tension!',
    description: 'High tension triggers Boss Moments — dramatic attacks you must survive. Keep agents calm or face the consequences.',
    position: 'bottom',
    action: 'next',
  },
  {
    id: 'debate-alignment',
    targetId: 'debate-alignment-indicator',
    title: 'Track alliances',
    description: 'Turn opponents into allies with strong arguments. Allies will defend you during debates.',
    position: 'bottom',
    action: 'next',
  },
  {
    id: 'debate-hr',
    targetId: 'debate-hr-display',
    title: 'Your heart rate',
    description: 'This reflects the debate pressure. Use the Calm action to bring it down when things get intense.',
    position: 'top',
    action: 'done',
  },
];

// ─── Persona Select Tutorial (4 steps) ────────────────────────

const PERSONA_SELECT_STEPS: TutorialStep[] = [
  {
    id: 'persona-grid',
    targetId: 'persona-grid',
    title: 'Browse AI personas',
    description: 'Each persona has a unique personality and debate style. Choose wisely — they affect the challenge.',
    position: 'bottom',
    action: 'next',
  },
  {
    id: 'persona-filter',
    targetId: 'persona-filter-tabs',
    title: 'Filter by difficulty',
    description: 'Easy personas are forgiving. Hard ones will push you to your limits. Premium unlocks special challengers.',
    position: 'bottom',
    action: 'next',
  },
  {
    id: 'persona-cards',
    targetId: 'persona-card',
    title: 'Select your opponents',
    description: 'Tap to select up to 4 agents. Mix different styles for a more dynamic debate.',
    position: 'center',
    action: 'interact',
  },
  {
    id: 'persona-start',
    targetId: 'persona-start-button',
    title: 'Start when ready!',
    description: 'Once you have at least 1 agent selected, hit Start to begin the debate.',
    position: 'top',
    action: 'done',
  },
];

// ─── Result Screen Tutorial (3 steps) ─────────────────────────

const RESULT_STEPS: TutorialStep[] = [
  {
    id: 'result-score',
    targetId: 'result-score-section',
    title: 'Your debate score',
    description: 'Logic, defense, and consistency are scored. Aim for a high overall grade to earn more XP.',
    position: 'bottom',
    action: 'next',
  },
  {
    id: 'result-agents',
    targetId: 'result-agent-reactions',
    title: 'Agent reactions',
    description: 'See how each agent reacted to your arguments. Did you make allies or create enemies?',
    position: 'bottom',
    action: 'next',
  },
  {
    id: 'result-xp',
    targetId: 'result-xp-section',
    title: 'Earn XP and level up',
    description: 'Every debate earns XP. Survive coalition attacks and convert agents for bonus rewards.',
    position: 'top',
    action: 'done',
  },
];

// ─── Map ──────────────────────────────────────────────────────

/** Get tutorial steps for a given screen */
export function getTutorialSteps(screenKey: TutorialScreenKey): TutorialStep[] {
  switch (screenKey) {
    case 'debate':
      return DEBATE_STEPS;
    case 'persona_select':
      return PERSONA_SELECT_STEPS;
    case 'result':
      return RESULT_STEPS;
  }
}

export { DEBATE_STEPS, PERSONA_SELECT_STEPS, RESULT_STEPS };
