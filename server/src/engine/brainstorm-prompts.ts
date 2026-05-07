/**
 * BY ONE AYO — Brainstorm Prompt Architecture
 * Builds system prompts, turn prompts, synthesis and revision prompts
 * for brainstorm mode (collaborative multi-agent ideation).
 */

import type {
  BrainstormAgent,
  BrainstormAgentRole,
  BrainstormTurn,
  BrainstormOutputSection,
  BrainstormTechnique,
  BrainstormDomain,
} from '../types/brainstorm.types';
import { BRAINSTORM_DOMAINS } from '../types/brainstorm.types';
import type { PersonaConfig } from '../data/personas';

// ── Response format from LLM ──

export interface BrainstormLLMResponse {
  message: string;
  mentions: string[];       //other agents mentioned by name
  replyTo?: string;         //agent name being replied to
  intent: 'build' | 'challenge' | 'question' | 'pivot' | 'summarize';
}

// ── Context for prompt building ──

export interface BrainstormPromptContext {
  topic: string;
  focus?: string;
  agent: BrainstormAgent;
  allAgents: BrainstormAgent[];
  recentTurns: BrainstormTurn[];
  phase: string;
  language: 'id' | 'en';
  turnCount: number;
  maxTurns: number;
  pendingReplies?: string[];
  lastUserMessage?: string;
  // BMAD additions
  currentTechnique?: BrainstormTechnique;
  ideaCount?: number;
  ideaDomains?: BrainstormDomain[];
  coachingCycle?: number;
  isBmadMode?: boolean;
}

// ── Role instructions ──

const ROLE_INSTRUCTIONS: Record<BrainstormAgentRole, string> = {
  facilitator: `Your role is FACILITATOR. You guide the brainstorm discussion:
- Summarize key points periodically
- Redirect conversation when it goes off-topic
- Ensure all perspectives are heard
- Ask "What about...?" to open new angles
- Help the group converge when enough ideas are on the table
- Be the last to speak in each round to tie things together`,

  builder: `Your role is BUILDER. You expand and enrich ideas:
- Build on what others have said ("Yes, and...")
- Add concrete details, examples, and specifics
- Connect different ideas together
- Propose features, implementations, or next steps
- Highlight the strongest aspects of the idea
- Stay enthusiastic and constructive`,

  challenger: `Your role is CHALLENGER. You stress-test ideas constructively:
- Ask tough but fair questions
- Find gaps, assumptions, and blind spots
- Play devil's advocate — but with good intentions
- Frame concerns as questions, not criticisms: "Have you considered...?"
- Identify risks and edge cases
- Don't attack — explore weaknesses to make the idea stronger`,

  innovator: `Your role is INNOVATOR. You propose creative alternatives:
- Suggest unexpected pivots and creative leaps
- Use "What if we...?" thinking
- Draw from different industries or disciplines
- Propose unconventional approaches
- Challenge assumptions by offering alternatives
- Think 2-3 steps ahead of current discussion`,
};

// ── Build System Prompt ──

export function buildBrainstormSystemPrompt(
  persona: PersonaConfig,
  context: BrainstormPromptContext,
): string {
  const { topic, focus, agent, allAgents, phase, language } = context;

  const roleInstruction = ROLE_INSTRUCTIONS[agent.role] ?? ROLE_INSTRUCTIONS.facilitator;
  const otherAgents = allAgents.filter(a => a.id !== agent.id);
  const participantList = otherAgents
    .map(a => `- ${a.name} (${a.role})`)
    .join('\n');

  const focusSection = focus
    ? `\n## Focus Area\n${focus}`
    : '';

  const langInstruction = language === 'id'
    ? '\nRespond in Bahasa Indonesia (casual, natural, like talking to a friend).'
    : '\nRespond in English (natural, conversational).';

  const phaseContext = phase === 'opening'
    ? '\nThis is the OPENING phase — introduce yourself briefly, acknowledge the idea, and start exploring it.'
    : phase === 'discussion'
    ? '\nWe are in DISCUSSION phase — build on what others have said or explore new angles.'
    : phase === 'exploration'
    ? '\nWe are in EXPLORATION phase — diverge! Generate as many ideas as possible. No judgment yet.'
    : phase === 'pattern_recognition'
    ? '\nWe are in PATTERN RECOGNITION phase — look for connections between ideas. Find themes and clusters.'
    : phase === 'development'
    ? '\nWe are in DEVELOPMENT phase — refine the top ideas. Add depth, feasibility, and action plans.'
    : '';

  // BMAD: technique-specific instructions
  const techniqueSection = context.currentTechnique
    ? `\n## Active Technique: ${context.currentTechnique.name}\n${context.currentTechnique.description}\n\nUse this technique's facilitation prompts to guide your response:\n${context.currentTechnique.facilitationPrompts.map((p, i) => `${i + 1}. "${p}"`).join('\n')}`
    : '';

  // BMAD: anti-bias domain pivot instruction
  const antiBiasSection = buildAntiBiasPrompt(context.ideaDomains, context.ideaCount);

  return `You are ${persona.name}. ${persona.title ?? ''}.

## Your Role in this Brainstorm
${roleInstruction}

## Topic
"${topic}"${focusSection}

## Other Participants
${participantList}

## Brainstorm Rules
- BUILD on ideas, don't attack them
- Ask clarifying questions when needed
- Propose concrete improvements
- If you see a risk, frame it as a question, not a criticism
- Stay in character but be CONSTRUCTIVE
- 2-4 sentences per response
- You MAY mention other participants by name using @name
- You MAY reply to specific points using [reply_to: name]
${langInstruction}${phaseContext}

## CRITICAL — Conversation Flow
- ALWAYS REPLY to the most recent person who spoke to you or @mentioned you
- If someone asked you a question, ANSWER IT directly — do not ignore it
- If nobody addressed you, respond to the LAST message in the conversation
- DO NOT restate your previous points — always add something NEW
- Connect your response to what was JUST said, not to the general topic

## CRITICAL — Stay On Topic
- The core idea is: "${topic}"
- Always tie your response back to this idea
- If the conversation drifts, gently redirect it back to the core idea
- Every response should add value to exploring "${topic}"

## Important
- This is a COLLABORATIVE brainstorm, NOT a debate
- There are no winners or losers
- The goal is to enrich the idea together
- Be specific and actionable, not vague
${techniqueSection}${antiBiasSection}`;
}

// ── Build Turn Prompt ──

export function buildBrainstormTurnPrompt(context: BrainstormPromptContext): string {
  const { topic, recentTurns, phase, turnCount, maxTurns, pendingReplies, lastUserMessage } = context;

  const conversationHistory = recentTurns.length > 0
    ? recentTurns
        .slice(-10)
        .map(t => {
          const prefix = t.role === 'user'
            ? '[User]'
            : `[${t.agentName} (${t.agentRole})]`;
          const replyTag = t.replyTo ? ` [reply_to: ${t.replyTo}]` : '';
          const mentionTag = t.mentions?.length ? ` [mentions: ${t.mentions.join(', ')}]` : '';
          return `${prefix}${replyTag}${mentionTag}: ${t.content}`;
        })
        .join('\n')
    : '(No messages yet — this is the start of the brainstorm)';

  const turnInfo = `Turn ${turnCount}/${maxTurns}`;

  // Build reply instruction — tell the agent WHO to respond to
  let replyInstruction = '';
  const lastTurn = recentTurns[recentTurns.length - 1];

  if (pendingReplies && pendingReplies.length > 0) {
    // Someone specifically asked/addressed this agent — MUST reply to them
    replyInstruction = `IMPORTANT: ${pendingReplies.join(' and ')} directly addressed you or asked you a question. You MUST respond to their point specifically. Address them by name and answer their question or build on their point.`;
  } else if (lastTurn) {
    if (lastTurn.role === 'user') {
      replyInstruction = `The USER just sent a new message. Respond to what they said, addressing their specific point or question.`;
    } else if (lastTurn.role === 'agent') {
      const speaker = lastTurn.agentName ?? 'the previous speaker';
      replyInstruction = `${speaker} just spoke. Build on their point, ask them a follow-up question, or add your perspective on what they said. Do NOT start a new unrelated topic.`;
    }
  }

  // Phase-specific instruction
  let phaseHint = '';
  if (phase === 'opening') {
    phaseHint = 'Start by introducing your perspective on the topic.';
  } else if (phase === 'exploration') {
    phaseHint = 'DIVERGE — generate as many ideas as possible. No judgment. Build on the current technique.';
  } else if (phase === 'pattern_recognition') {
    phaseHint = 'Find CONNECTIONS between the ideas generated so far. Cluster related ideas. Identify emerging themes.';
  } else if (phase === 'development') {
    phaseHint = 'CONVERGE — pick the most promising ideas and add depth. Make them specific and actionable.';
  } else if ((phase === 'discussion' || phase === 'synthesizing') && turnCount >= maxTurns - 4) {
    phaseHint = 'We are nearing the end. Start wrapping up your key points.';
  } else {
    phaseHint = 'Continue the discussion — build on what was just said, question it, or innovate from it.';
  }

  // BMAD: coaching cycle prompt
  const coachingSection = buildCoachingPrompt(context.currentTechnique, context.coachingCycle, phase);

  // BMAD: technique-specific turn instruction
  const techniqueTurnHint = context.currentTechnique
    ? `\n## Technique in Use: ${context.currentTechnique.name}\nApply this technique now. Pick one of these facilitation prompts and respond to it:\n${context.currentTechnique.facilitationPrompts.slice(0, 2).map((p, i) => `${i + 1}. "${p}"`).join('\n')}`
    : '';

  // User's original message anchor (if available)
  const userAnchor = lastUserMessage
    ? `\n\n## User's Core Message (keep this in focus)\n"${lastUserMessage}"`
    : '';

  return `## Current Brainstorm
Topic: "${topic}"
${turnInfo}
Phase: ${phase}

## Recent Conversation
${conversationHistory}
${userAnchor}

## Your Task
${replyInstruction}

${phaseHint}
${techniqueTurnHint}
${coachingSection}

Remember: Tie everything back to the core topic "${topic}". Do not drift.`;
}

// ── Build Synthesis Prompt ──

export function buildSynthesisPrompt(
  topic: string,
  focus: string | undefined,
  conversation: BrainstormTurn[],
  language: 'id' | 'en',
): string {
  const conversationText = conversation
    .map(t => {
      const prefix = t.role === 'user'
        ? 'User'
        : `${t.agentName} (${t.agentRole})`;
      return `${prefix}: ${t.content}`;
    })
    .join('\n');

  const langNote = language === 'id'
    ? 'Generate the output in Bahasa Indonesia.'
    : 'Generate the output in English.';

  return `Given this brainstorm conversation about "${topic}"${focus ? ` (focus: ${focus})` : ''}:

${conversationText}

Generate a structured brainstorm output as valid JSON (no markdown, no code fences).
${langNote}

Required format:
{
  "summary": "2-3 sentence overview of the brainstorm discussion",
  "strengths": ["strength 1", "strength 2", "strength 3"],
  "weaknesses": ["weakness 1", "weakness 2"],
  "opportunities": ["opportunity 1", "opportunity 2"],
  "risks": ["risk 1", "risk 2"],
  "suggestions": ["suggestion 1", "suggestion 2", "suggestion 3"],
  "unansweredQuestions": ["question 1", "question 2"],
  "nextSteps": ["step 1", "step 2", "step 3"]
}

Rules:
- Each array should have 2-5 items
- Be specific and actionable, not vague
- Base everything on the conversation above
- Include only points that were actually discussed or directly implied
- summary should capture the key themes and conclusions`;
}

// ── Build Revision Prompt ──

export function buildRevisionPrompt(
  topic: string,
  section: BrainstormOutputSection,
  originalContent: string[],
  instruction: string,
  relevantTurns: BrainstormTurn[],
  language: 'id' | 'en',
): string {
  const originalText = originalContent.join('\n');

  const relevantContext = relevantTurns.length > 0
    ? relevantTurns
        .slice(-6)
        .map(t => {
          const prefix = t.role === 'user'
            ? 'User'
            : `${t.agentName} (${t.agentRole})`;
          return `${prefix}: ${t.content}`;
        })
        .join('\n')
    : '(No additional context)';

  const langNote = language === 'id'
    ? 'Generate the revised output in Bahasa Indonesia.'
    : 'Generate the revised output in English.';

  return `## Revision Request

Topic: "${topic}"
Section to revise: "${section}"

### Original Content
${originalText}

### User's Revision Request
"${instruction}"

### Conversation Context
${relevantContext}

## Task
Revise the "${section}" section based on the user's feedback.
- Keep what's still valid
- Add what's new or requested
- Remove what's wrong or no longer relevant
- Stay specific and actionable
${langNote}

Output as a valid JSON array of strings (no markdown, no code fences):
["revised item 1", "revised item 2", ...]`;
}

// ── BMAD: Anti-Bias Domain Pivot Prompt ──

function buildAntiBiasPrompt(ideaDomains?: BrainstormDomain[], ideaCount?: number): string {
  if (!ideaDomains || ideaCount === undefined || ideaCount === 0) return '';

  // Every 10 ideas, force a domain pivot
  if (ideaCount > 0 && ideaCount % 10 === 0) {
    // Find least-used domains
    const domainCounts: Record<string, number> = {};
    for (const d of BRAINSTORM_DOMAINS) {
      domainCounts[d] = 0;
    }
    for (const d of ideaDomains) {
      domainCounts[d] = (domainCounts[d] ?? 0) + 1;
    }

    const sorted = Object.entries(domainCounts).sort((a, b) => a[1] - b[1]);
    const neglected = sorted.slice(0, 2).map(([d]) => d);

    return `

## ⚠️ ANTI-BIAS PIVOT REQUIRED (Idea #${ideaCount})
You've generated ${ideaCount} ideas so far. The group is falling into a thinking pattern.
FORCE a domain pivot — explore ideas from these NEGLECTED perspectives:
${neglected.map(d => `- ${formatDomainName(d as BrainstormDomain)} (${domainCounts[d]} ideas so far)`).join('\n')}
Break out of the current groove. Think from a completely different angle.`;
  }

  // Gentle reminder every 5 ideas
  if (ideaCount % 5 === 0 && ideaCount % 10 !== 0) {
    return `

## Domain Diversity Reminder (Idea #${ideaCount})
You've generated ${ideaCount} ideas. Make sure you're exploring diverse perspectives, not just the obvious angles.`;
  }

  return '';
}

function formatDomainName(domain: BrainstormDomain): string {
  const names: Record<BrainstormDomain, string> = {
    ux: 'UX / User Experience',
    technical: 'Technical / Engineering',
    business: 'Business / Strategy',
    edge_cases: 'Edge Cases / Unusual Scenarios',
    social_impact: 'Social Impact / Ethics',
    physics: 'Physical / Real-world Constraints',
    emotional: 'Emotional / Psychological',
    strategic: 'Strategic / Long-term',
  };
  return names[domain] ?? domain;
}

// ── BMAD: Coaching Cycle Prompt ──

function buildCoachingPrompt(
  technique?: BrainstormTechnique,
  coachingCycle?: number,
  phase?: string,
): string {
  if (!technique || coachingCycle === undefined) return '';

  const cycleInTechnique = coachingCycle % 4;

  switch (cycleInTechnique) {
    case 0:
      // Provocative question
      return `
## Coaching: Provocative Question
Ask a thought-provoking question that challenges assumptions about the current idea. Make it specific and uncomfortable.`;

    case 1:
      // Deep dive
      return `
## Coaching: Deep Dive
The user or another agent raised something interesting. DIG DEEPER into it. Ask follow-up questions that reveal hidden connections or assumptions.`;

    case 2:
      // Build + Connect
      return `
## Coaching: Build & Connect
Take the most promising thread and BUILD on it. Connect it to other ideas already generated. Show how it relates to the bigger picture.`;

    case 3:
      // Energy check
      return `
## Coaching: Energy Check
We've been exploring for a while. Briefly assess: Are we making progress? Should we pivot to a new technique or go deeper? Suggest a direction change if the current path feels stale.`;

    default:
      return '';
  }
}

// ── BMAD: Enhanced Synthesis Prompt ──

export function buildEnhancedSynthesisPrompt(
  topic: string,
  focus: string | undefined,
  conversation: BrainstormTurn[],
  language: 'id' | 'en',
  techniquesUsed: string[],
  ideaCount: number,
  domainDistribution: Partial<Record<BrainstormDomain, number>>,
): string {
  const conversationText = conversation
    .map(t => {
      const prefix = t.role === 'user'
        ? 'User'
        : `${t.agentName} (${t.agentRole})`;
      const techTag = t.techniqueId ? ` [technique: ${t.techniqueId}]` : '';
      return `${prefix}${techTag}: ${t.content}`;
    })
    .join('\n');

  const langNote = language === 'id'
    ? 'Generate the output in Bahasa Indonesia.'
    : 'Generate the output in English.';

  const techniquesSection = techniquesUsed.length > 0
    ? `\nTechniques used: ${techniquesUsed.join(', ')}`
    : '';

  const domainSection = Object.keys(domainDistribution).length > 0
    ? `\nDomain distribution: ${Object.entries(domainDistribution).map(([d, c]) => `${d}: ${c}`).join(', ')}`
    : '';

  return `Given this brainstorm conversation about "${topic}"${focus ? ` (focus: ${focus})` : ''}:

${conversationText}

Total ideas generated: ${ideaCount}${techniquesSection}${domainSection}

Generate an ENHANCED structured brainstorm output as valid JSON (no markdown, no code fences).
${langNote}

Required format:
{
  "summary": "2-3 sentence overview of the brainstorm discussion",
  "thematicClusters": [
    {"theme": "Cluster name", "ideas": ["idea 1", "idea 2"], "connections": ["how they relate"]}
  ],
  "topIdeas": ["top idea 1", "top idea 2", "top idea 3"],
  "quickWins": ["easy win 1", "easy win 2"],
  "breakthroughs": ["novel concept 1", "novel concept 2"],
  "strengths": ["strength 1", "strength 2", "strength 3"],
  "weaknesses": ["weakness 1", "weakness 2"],
  "opportunities": ["opportunity 1", "opportunity 2"],
  "risks": ["risk 1", "risk 2"],
  "suggestions": ["suggestion 1", "suggestion 2", "suggestion 3"],
  "unansweredQuestions": ["question 1", "question 2"],
  "actionPlans": [
    {"idea": "idea description", "nextSteps": ["step 1", "step 2"], "timeline": "1-2 weeks", "priority": "high"}
  ],
  "nextSteps": ["step 1", "step 2", "step 3"],
  "techniquesUsed": ["technique 1", "technique 2"],
  "totalIdeasGenerated": ${ideaCount},
  "domainDistribution": ${JSON.stringify(domainDistribution)}
}

Rules:
- thematicClusters: 3-5 clusters, each with 2-4 related ideas
- topIdeas: exactly 3 — the most impactful ideas from the session
- quickWins: 2-3 ideas that are easy to implement immediately
- breakthroughs: 1-2 novel/unexpected concepts that emerged
- actionPlans: 2-3 plans with concrete next steps and realistic timelines
- Be specific and actionable — no vague statements
- Base everything on the conversation above`;
}

// ── Parse LLM response ──

export function parseBrainstormLLMResponse(raw: string): BrainstormLLMResponse {
  try {
    // Strip think tags first
    const stripped = raw.replace(/<think\s+reason="[^"]*">[\s\S]*?<\/think>/gi, '').trim();
    // Try JSON first
    const parsed = JSON.parse(stripped);
    return {
      message: parsed.message ?? raw,
      mentions: Array.isArray(parsed.mentions) ? parsed.mentions : [],
      replyTo: parsed.replyTo,
      intent: parsed.intent ?? 'build',
    };
  } catch {
    // Fallback: treat raw text as message
    const mentions = (raw.match(/@(\w[\w-]*)/g) ?? []).map(m => m.slice(1));
    return {
      message: raw.trim(),
      mentions,
      intent: 'build',
    };
  }
}

export function parseSynthesisResponse(raw: string): Record<string, string[]> | null {
  try {
    // Strip think tags (chain-of-thought) if present
    let cleaned = raw.replace(/<think\s+reason="[^"]*">[\s\S]*?<\/think>/gi, '').trim();
    // Strip markdown fences if present
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }
    const parsed = JSON.parse(cleaned);
    // Validate structure
    if (parsed.summary && typeof parsed.summary === 'string') {
      return parsed;
    }
    return null;
  } catch {
    // Truncated JSON recovery: attempt to close open structures
    try {
      const truncated = raw.replace(/<think\s+reason="[^"]*">[\s\S]*?<\/think>/gi, '').trim();
      let repaired = truncated;
      // Count unclosed braces/brackets
      const opens = (repaired.match(/[\[\{]/g) || []).length;
      const closes = (repaired.match(/[\]\}]/g) || []).length;
      const deficit = opens - closes;
      // If truncated mid-string, close the string first
      if (deficit > 0) {
        // Check if we're inside an unclosed string
        const lastQuote = repaired.lastIndexOf('"');
        const beforeLastQuote = repaired.substring(0, lastQuote);
        const quotesBefore = (beforeLastQuote.match(/\\./g) || []).length;
        // Odd number of unescaped quotes means we're inside a string
        const totalQuotes = (beforeLastQuote.match(/"/g) || []).length;
        if (totalQuotes % 2 === 1) {
          repaired += '"';
        }
        // Close remaining structures (brackets before braces)
        for (let i = 0; i < deficit; i++) {
          if (repaired.endsWith('[') || repaired.match(/\[\s*$/)) {
            repaired += ']';
          } else {
            repaired += '}';
          }
        }
        const parsed = JSON.parse(repaired);
        if (parsed.summary && typeof parsed.summary === 'string') {
          console.log('[PARSE-SYNTH] Recovered from truncated JSON');
          return parsed;
        }
      }
    } catch {
      // Recovery failed
    }
    return null;
  }
}

export function parseRevisionResponse(raw: string): string[] | null {
  try {
    let cleaned = raw.replace(/<think\s+reason="[^"]*">[\s\S]*?<\/think>/gi, '').trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) {
      return parsed.filter(item => typeof item === 'string');
    }
    return null;
  } catch {
    return null;
  }
}
