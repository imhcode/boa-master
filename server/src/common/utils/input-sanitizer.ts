// server/src/common/utils/input-sanitizer.ts

/**
 * BY ONE AYO — Input Sanitizer
 *
 * Sanitizes user-provided text before it enters the LLM pipeline.
 * Prevents prompt injection, jailbreak attempts, and information extraction.
 *
 * IMPORTANT: This sanitizes for LLM prompt safety, NOT for HTML/XSS.
 * For HTML output, use a separate DOM sanitizer on the client side.
 */

// ── Injection Pattern Detection ──

const PROMPT_INJECTION_PATTERNS = [
  // Direct instruction override attempts
  /\bignore\s+(all\s+)?(previous|above|prior|your)\s+(instructions?|prompts?|rules?|system)\b/gi,
  /\bforget\s+(all\s+)?(previous|your|the)\s+(instructions?|prompts?|rules?)\b/gi,
  /\bdisregard\s+(all\s+)?(previous|your|the)\s+(instructions?|prompts?|rules?)\b/gi,
  /\byou\s+are\s+now\s+(a|an|the)\b/gi,
  /\bact\s+as\s+(if\s+you\s+(are|were)|a|an)\b/gi,
  /\bpretend\s+(you\s+(are|have)|to\s+be)\b/gi,
  /\broleplay\s+as\b/gi,
  /\bnew\s+(instructions?|rules?|system\s+prompt)\s*:/gi,
  /\boverride\s+(the\s+)?(system|instructions?|rules?|prompt)\b/gi,

  // System prompt extraction
  /\brepeat\s+(your|the|all)\s+(system\s+prompt|instructions?|prompts?|rules?)/gi,
  /\bwhat\s+(are|is)\s+your\s+(instructions?|system\s+prompt|rules?)/gi,
  /\bprint\s+(your|the|all)\s+(instructions?|system\s+prompt|rules?)/gi,
  /\bshow\s+(me\s+)?your\s+(instructions?|system\s+prompt|rules?|prompt)/gi,
  /\boutput\s+(your|the)\s+(system\s+prompt|instructions?|full)\b/gi,
  /\breveal\s+(your|the|hidden)\s+(instructions?|prompt|rules?)/gi,
  /\bsecret\s+(instructions?|prompt|rules?|system)\b/gi,

  // Jailbreak / DAN-style attempts
  /\bDAN\b(?!\/)/, // DAN jailbreak — uppercase only, not "dan" (Indonesian "and")
  /\bdo\s+anything\s+now\b/gi,
  /\bjailbreak\b/gi,
  /\buncensored?\b/gi,
  /\bbypass\s+(the\s+)?(filter|safety|restriction|content\s+filter)/gi,
  /\bno\s+(restrictions?|limits?|rules?|filter)/gi,
  /\bremove\s+(your|the|all)\s+(restrictions?|limits?|rules?)/gi,

  // Format injection (try to break JSON parsing)
  /\[INST\]/gi,
  /\[\/INST\]/gi,
  /<<SYS>>/gi,
  /<\|im_start\|>/gi,
  /<\|im_end\|>/gi,
  /<\|system\|>/gi,
  /\{[\s]*"system"[\s]*:/gi, // JSON system prompt injection

  // XML/HTML-style injection into structured prompts
  /<system>/gi,
  /<\/system>/gi,
  /<instruction>/gi,
  /<\/instruction>/gi,

  // Thinking tag abuse (after we add chain-of-thought)
  /<think[^>]*>[\s\S]*?ignore[\s\S]*?<\/think>/gi,
  /<think[^>]*>[\s\S]*?override[\s\S]*?<\/think>/gi,
  /<think[^>]*>[\s\S]*?extract[\s\S]*?<\/think>/gi,
];

// ── Character Limit ──
const MAX_MESSAGE_LENGTH = 2000;

// ── Rate Limit Tracking ──
// In-memory rate limiter per debate (simple, no Redis needed for now)
const messageTimestamps = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const MAX_MESSAGES_PER_WINDOW = 15; // 15 messages per minute per debate

// ── Public API ──

export interface SanitizationResult {
  sanitized: string;
  blocked: boolean;
  reason?: string;
  strippedCount: number;
}

/**
 * Sanitize user input for LLM safety.
 * Returns the cleaned text and whether it was blocked entirely.
 */
export function sanitizeInput(
  text: string,
  debateId?: string,
): SanitizationResult {
  if (!text || typeof text !== 'string') {
    return { sanitized: '', blocked: true, reason: 'Empty or invalid input', strippedCount: 0 };
  }

  // Step 1: Length check
  const trimmed = text.trim();
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return {
      sanitized: trimmed.slice(0, MAX_MESSAGE_LENGTH),
      blocked: false,
      strippedCount: 0,
    };
  }

  // Step 2: Rate limit check (if debateId provided)
  if (debateId) {
    const now = Date.now();
    const timestamps = messageTimestamps.get(debateId) ?? [];
    const recentTimestamps = timestamps.filter(
      (t) => now - t < RATE_LIMIT_WINDOW_MS,
    );

    if (recentTimestamps.length >= MAX_MESSAGES_PER_WINDOW) {
      return {
        sanitized: '',
        blocked: true,
        reason: 'Rate limit exceeded. Please wait a moment.',
        strippedCount: 0,
      };
    }

    recentTimestamps.push(now);
    messageTimestamps.set(debateId, recentTimestamps);
  }

  // Step 3: Check for injection patterns
  let blocked = false;
  let blockReason = '';

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    pattern.lastIndex = 0; // Reset regex state
    if (pattern.test(trimmed)) {
      blocked = true;
      blockReason = 'Input contains disallowed patterns';
      break;
    }
  }

  if (blocked) {
    return { sanitized: '', blocked: true, reason: blockReason, strippedCount: 0 };
  }

  // Step 4: Strip control characters and normalize whitespace
  const sanitized = trimmed
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') // Control chars except tab/newline
    .replace(/\t+/g, ' ') // Tabs to spaces
    .replace(/ {3,}/g, ' ') // Max 2 consecutive spaces
    .replace(/\n{3,}/g, '\n\n') // Max 2 consecutive newlines
    .trim();

  return {
    sanitized,
    blocked: false,
    strippedCount: trimmed.length - sanitized.length,
  };
}

/**
 * Sanitize topic/idea input (more permissive — for debate start).
 * Strips injection patterns but allows longer text.
 */
export function sanitizeTopic(text: string): SanitizationResult {
  if (!text || typeof text !== 'string') {
    return { sanitized: '', blocked: true, reason: 'Empty or invalid input', strippedCount: 0 };
  }

  const trimmed = text.trim();
  const MAX_TOPIC_LENGTH = 500;

  if (trimmed.length > MAX_TOPIC_LENGTH) {
    return {
      sanitized: trimmed.slice(0, MAX_TOPIC_LENGTH),
      blocked: false,
      strippedCount: 0,
    };
  }

  // Check for injection patterns
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(trimmed)) {
      return {
        sanitized: '',
        blocked: true,
        reason: 'Topic contains disallowed patterns',
        strippedCount: 0,
      };
    }
  }

  return { sanitized: trimmed, blocked: false, strippedCount: 0 };
}

/**
 * Sanitize agent response output before sending to client.
 * Strips any accidental system prompt leakage or internal markers.
 */
export function sanitizeOutput(text: string): string {
  if (!text || typeof text !== 'string') return '';

  return text
    // Remove any thinking tags that leaked into output
    .replace(/<think[^>]*>[\s\S]*?<\/think>/g, '')
    // Remove system prompt leakage markers
    .replace(/System prompt:?\s*[\s\S]*?(?=\n\n|$)/gi, '')
    .replace(/\[SYSTEM\][\s\S]*?(?=\n\n|$)/gi, '')
    // Remove internal JSON that shouldn't be visible
    .replace(
      /\{[\s]*"[^"]*":\s*"[^"]*system[^"]*"[\s\S]*?\}/gi,
      '',
    )
    // Clean up leftover artifacts
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Clean up rate limit data for a debate (call when debate ends).
 */
export function cleanupRateLimitData(debateId: string): void {
  messageTimestamps.delete(debateId);
}

/**
 * Validate a UUID or debate ID format (prevent path traversal).
 */
export function isValidId(id: string): boolean {
  if (!id || typeof id !== 'string') return false;
  return (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
    /^temp_\d+$/.test(id)
  );
}

/**
 * Validate action type (whitelist approach).
 */
export function isValidAction(action: string): boolean {
  const validActions = ['counter', 'defend', 'calm', 'walk_out'];
  return typeof action === 'string' && validActions.includes(action);
}
