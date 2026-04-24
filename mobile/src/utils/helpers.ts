// BY ONE AYO — Helper Utilities
// Pure functions and convenience helpers used across the app

/**
 * Format a Date as HH:MM for display in chat timestamps.
 *
 * @param date - The date to format
 * @returns Time string in "HH:MM" format (24-hour)
 */
export function formatTimestamp(date: Date): string {
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Truncate a message string to a maximum length, appending an ellipsis
 * when the original text exceeds that length.
 *
 * @param msg  - The message to truncate
 * @param maxLength - Maximum character count before truncation
 * @returns The original message or a truncated version ending with "..."
 */
export function truncateMessage(msg: string, maxLength: number): string {
  if (msg.length <= maxLength) return msg;
  return msg.slice(0, maxLength) + '...';
}

/**
 * Create a debounced version of a function that delays invocation until
 * `delay` milliseconds have elapsed since the last call.
 *
 * @param fn    - The function to debounce
 * @param delay - Delay in milliseconds
 * @returns A debounced wrapper around `fn`
 */
export function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  delay: number,
): (...args: Parameters<T>) => void {
  let timerId: ReturnType<typeof setTimeout> | null = null;

  return (...args: Parameters<T>) => {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
    timerId = setTimeout(() => {
      fn(...args);
      timerId = null;
    }, delay);
  };
}

/**
 * Generate a simple UUID-like identifier.
 * Uses crypto.randomUUID when available, otherwise falls back to
 * a Math.random-based implementation.
 *
 * @returns A string matching the UUID v4 format
 */
export function generateId(): string {
  // Prefer native crypto API (available in Hermes / modern runtimes)
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  // Fallback: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

/**
 * Return a representative emoji for a known agent persona name.
 * Falls back to a generic robot emoji for unrecognised names.
 *
 * @param name - The persona name (case-insensitive match)
 * @returns A single emoji character
 */
export function getPersonaEmoji(name: string): string {
  const map: Record<string, string> = {
    // Business
    ceo: '\uD83D\uDC68\u200D\uD83D\uDCBC',       // man with tie
    investor: '\uD83D\uDCB0',                      // money bag
    'product manager': '\uD83D\uDCCB',              // clipboard
    marketer: '\uD83D\uDCE3',                       // megaphone

    // Society
    presiden: '\uD83D\uDCDB',                       // person with raised hand
    aktivis: '\uD83D\uDDE3\uFE0F',                  // raised fist
    guru: '\uD83D\uDCDA',                            // books
    petani: '\uD83C\uDF3E',                          // rice

    // Tech
    developer: '\uD83D\uDCBB',                       // laptop
    hacker: '\uD83D\uDD13',                          // locked with key
    'ai researcher': '\uD83E\uDD16',                 // robot

    // Personality
    skeptic: '\uD83E\uDD14',                         // thinking face
    optimist: '\uD83D\uDE0A',                        // smiling face
    realist: '\uD83D\uDE10',                         // neutral face
    cynic: '\uD83D\uDE44',                           // rolling eyes

    // Fun Layer
    'future you': '\uD83D\uDD2E',                    // crystal ball
    'harsh critic': '\uD83D\uDC80',                   // skull
    'supportive friend': '\uD83E\uDD17',              // hug
  };

  return map[name.toLowerCase()] ?? '\uD83E\uDD16'; // fallback: robot
}

/**
 * Return an emoji representing the agent's current alliance mode.
 *
 * @param mode - The agent's alliance mode
 * @returns A single emoji character
 */
export function getAlignmentEmoji(mode: 'ally' | 'neutral' | 'opponent'): string {
  const map: Record<'ally' | 'neutral' | 'opponent', string> = {
    ally: '\uD83E\uDD1D',       // handshake
    neutral: '\uD83D\uDCAC',     // speech balloon
    opponent: '\u2694\uFE0F',    // crossed swords
  };
  return map[mode];
}

/**
 * Return an emoji representing the current tension level.
 *
 * - 0–30   (calm):    blue circle
 * - 31–70  (engaged): orange flame
 * - 71–100 (heated):  red flame
 *
 * @param tension - The agent's tension value (0–100)
 * @returns A single emoji character
 */
export function getTensionEmoji(tension: number): string {
  if (tension <= 30) return '\uD83D\uDD35';   // blue circle
  if (tension <= 70) return '\uD83D\uDD06';   // orange flame
  return '\uD83D\uDD25';                       // red flame
}

/**
 * Return a promise that resolves after the specified delay.
 *
 * @param ms - Delay in milliseconds
 * @returns A promise that resolves when the delay has elapsed
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
