/**
 * BY ONE AYO — Response Validator
 * Runtime type validation for LLM responses.
 * Catches structurally invalid responses (message is number, targets is string, etc.)
 * Part of Control Flow Redesign (Plan 2026-05-08).
 */

import type { LLMResponse } from './prompts';

export interface ValidationResult {
  valid: boolean;
  response: LLMResponse;
  warnings: string[];
}

const VALID_EMOTIONS = ['neutral', 'angry', 'excited', 'thoughtful', 'sarcastic', 'empathetic', 'defensive', 'curious', 'amused', 'frustrated', 'calm', 'intense', 'furious', 'disgusted', 'cold_fury', 'devastating', 'righteous', 'desperate', 'defiant', 'bitter', 'disappointed', 'impressed', 'skeptical'];
const VALID_STRENGTHS: string[] = ['low', 'medium', 'high', 'critical', 'strong', 'weak'];
const VALID_INTENTS: string[] = ['neutral', 'attack', 'defend', 'support', 'question', 'counter_agent', 'redirect', 'validate', 'pivot'];

function isValidString(val: unknown, fieldName: string, warnings: string[]): string {
  if (typeof val === 'string') return val.trim();
  warnings.push(`${fieldName}: expected string, got ${typeof val}`);
  return '';
}

function isValidStringArray(val: unknown, fieldName: string, warnings: string[]): string[] {
  if (!Array.isArray(val)) {
    if (val !== undefined) warnings.push(`${fieldName}: expected array, got ${typeof val}`);
    return [];
  }
  return val.filter((item): item is string => typeof item === 'string');
}

export function validateLLMResponse(data: unknown): ValidationResult {
  const warnings: string[] = [];

  if (typeof data !== 'object' || data === null) {
    return {
      valid: false,
      response: {
        message: typeof data === 'string' ? data.slice(0, 500) : '',
        emotion: 'neutral',
        targets: [],
        argumentStrength: 'medium',
        mentions: [],
        intent: 'neutral',
      },
      warnings: [`Response is not an object: ${typeof data}`],
    };
  }

  const obj = data as Record<string, unknown>;

  const message = isValidString(obj.message, 'message', warnings);
  const emotion = obj.emotion !== undefined
    ? (VALID_EMOTIONS.includes(obj.emotion as string)
      ? obj.emotion as string
      : (warnings.push(`emotion: invalid value "${obj.emotion}"`), 'neutral'))
    : 'neutral';

  const targets = isValidStringArray(obj.targets, 'targets', warnings);

  const argumentStrength = obj.argumentStrength !== undefined
    ? (VALID_STRENGTHS.includes(obj.argumentStrength as string)
      ? normalizeStrength(obj.argumentStrength as string)
      : (warnings.push(`argumentStrength: invalid value "${obj.argumentStrength}"`), 'medium'))
    : 'medium';

  const mentions = isValidStringArray(obj.mentions, 'mentions', warnings);

  const intent = obj.intent !== undefined
    ? (VALID_INTENTS.includes(obj.intent as string)
      ? obj.intent as LLMResponse['intent']
      : (warnings.push(`intent: invalid value "${obj.intent}"`), 'neutral'))
    : 'neutral';

  const replyTo = obj.replyTo !== undefined && typeof obj.replyTo === 'string' ? obj.replyTo : undefined;

  if (warnings.length > 0) {
    console.warn(`[ResponseValidator] ${warnings.length} issue(s): ${warnings.join('; ')}`);
  }

  return {
    valid: warnings.length === 0,
    response: { message, emotion, targets, argumentStrength, mentions, intent, replyTo },
    warnings,
  };
}

/**
 * Normalize argument strength values.
 * The LLMResponse interface uses 'strong' | 'medium' | 'weak',
 * but prompts sometimes specify 'low' | 'medium' | 'high' | 'critical'.
 */
function normalizeStrength(value: string): 'strong' | 'medium' | 'weak' {
  switch (value) {
    case 'strong':
    case 'high':
    case 'critical':
      return 'strong';
    case 'weak':
    case 'low':
      return 'weak';
    case 'medium':
    default:
      return 'medium';
  }
}
