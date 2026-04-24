/**
 * BY ONE AYO — Action System
 * Processes user actions: counter, defend, calm, walk_out, message.
 * Pure functions — no side effects
 */

import type { AgentState, UserState, SessionState, AlignmentState } from '../types/debate.types';
import type { EngineConfig, EngineEvent, InputMetrics } from './types';
import { TensionEventType, AlignmentEventType } from './types';
import { updateTension } from './tension';
import { updateAlignment } from './alignment';
import { spikeHR, reduceHR } from './heart-rate';

interface ActionResult {
  agent: AgentState;
  user: UserState;
  events: EngineEvent[];
}

interface BatchActionResult {
  agents: AgentState[];
  user: UserState;
  events: EngineEvent[];
}

/**
 * Counter action: attack back at the target agent.
 * Reduces agent tension, spikes user HR, sets lastArgumentStrength.
 */
export function processCounterAction(
  agent: AgentState,
  user: UserState,
  config: EngineConfig,
): ActionResult {
  const events: EngineEvent[] = [];

  // Tension: agent takes a hit
  const tensionResult = updateTension(agent, TensionEventType.COUNTER, config);
  const updatedAgent: AgentState = {
    ...agent,
    tension: tensionResult.tension,
  };

  events.push({
    type: 'tension_update',
    agentId: agent.id,
    old: agent.tension,
    new: tensionResult.tension,
    state: tensionResult.state,
  });

  // HR: user spikes from aggressive action
  const hrResult = spikeHR(user, 5, config);
  const updatedUser: UserState = {
    ...user,
    hr: hrResult.hr,
    hrState: hrResult.state,
    lastArgumentStrength: 'strong',
  };

  events.push({
    type: 'hr_update',
    old: user.hr,
    new: hrResult.hr,
    state: hrResult.state,
  });

  return { agent: updatedAgent, user: updatedUser, events };
}

/**
 * Defend action: reduce incoming damage, lower HR.
 * Sets user to a "defending" state briefly (via lastArgumentStrength).
 */
export function processDefendAction(
  user: UserState,
  config: EngineConfig,
): { user: UserState; events: EngineEvent[] } {
  const events: EngineEvent[] = [];

  const hrResult = reduceHR(user, 5, config);
  const updatedUser: UserState = {
    ...user,
    hr: hrResult.hr,
    hrState: hrResult.state,
  };

  events.push({
    type: 'hr_update',
    old: user.hr,
    new: hrResult.hr,
    state: hrResult.state,
  });

  return { user: updatedUser, events };
}

/**
 * Calm action: reduce user HR, reduce ALL agents' tension, boost ALL agents' alignment.
 */
export function processCalmAction(
  agents: AgentState[],
  user: UserState,
  config: EngineConfig,
): BatchActionResult {
  const events: EngineEvent[] = [];

  // HR: user calms down
  const hrResult = reduceHR(user, 10, config);
  const updatedUser: UserState = {
    ...user,
    hr: hrResult.hr,
    hrState: hrResult.state,
  };

  events.push({
    type: 'hr_update',
    old: user.hr,
    new: hrResult.hr,
    state: hrResult.state,
  });

  // All agents: tension -3 (CALM event), alignment +5 (VALIDATED event)
  const updatedAgents = agents.map(agent => {
    const tensionResult = updateTension(agent, TensionEventType.CALM, config);
    const alignmentResult = updateAlignment(agent, AlignmentEventType.VALIDATED, config);

    events.push({
      type: 'tension_update',
      agentId: agent.id,
      old: agent.tension,
      new: tensionResult.tension,
      state: tensionResult.state,
    });

    events.push({
      type: 'alignment_update',
      agentId: agent.id,
      old: agent.alignment,
      new: alignmentResult.alignment,
      state: alignmentResult.state,
    });

    return {
      ...agent,
      tension: tensionResult.tension,
      alignment: alignmentResult.alignment,
      mode: alignmentResult.mode,
    };
  });

  return { agents: updatedAgents, user: updatedUser, events };
}

/**
 * Walk out action: end the debate immediately.
 */
export function processWalkOut(
  session: SessionState,
): { session: SessionState; events: EngineEvent[] } {
  const events: EngineEvent[] = [];

  if (session.phase !== 'end') {
    events.push({
      type: 'phase_change',
      old: session.phase,
      new: 'end',
    });
  }

  return {
    session: {
      ...session,
      phase: 'end',
      // Store end reason on session via turn count as signal —
      // the actual endedReason is handled in shouldEndDebate.
    },
    events,
  };
}

/**
 * Normal message action: user sends a text message.
 * Determines strength, updates tension and alignment for the target agent.
 */
export function processMessageAction(
  agent: AgentState,
  user: UserState,
  event: { messageStrength: 'strong' | 'weak' | 'none'; metrics?: InputMetrics },
  config: EngineConfig,
): ActionResult {
  const events: EngineEvent[] = [];

  const strength = event.messageStrength ?? 'none';

  // Update alignment based on argument strength
  let alignmentEvent: AlignmentEventType;
  let tensionEvent: TensionEventType;

  switch (strength) {
    case 'strong':
      alignmentEvent = AlignmentEventType.STRONG_ARGUMENT;
      tensionEvent = TensionEventType.VALIDATED;
      break;
    case 'weak':
      alignmentEvent = AlignmentEventType.WEAK_ARGUMENT;
      tensionEvent = TensionEventType.IGNORED;
      break;
    case 'none':
    default:
      // No significant impact
      return {
        agent: { ...agent },
        user: { ...user, lastArgumentStrength: 'none' },
        events: [],
      };
  }

  // Update tension
  const tensionResult = updateTension(agent, tensionEvent, config);

  events.push({
    type: 'tension_update',
    agentId: agent.id,
    old: agent.tension,
    new: tensionResult.tension,
    state: tensionResult.state,
  });

  // Update alignment
  const alignmentResult = updateAlignment(agent, alignmentEvent, config);

  events.push({
    type: 'alignment_update',
    agentId: agent.id,
    old: agent.alignment,
    new: alignmentResult.alignment,
    state: alignmentResult.state,
  });

  const updatedAgent: AgentState = {
    ...agent,
    tension: tensionResult.tension,
    alignment: alignmentResult.alignment,
    mode: alignmentResult.mode,
  };

  const updatedUser: UserState = {
    ...user,
    lastArgumentStrength: strength,
  };

  return { agent: updatedAgent, user: updatedUser, events };
}
