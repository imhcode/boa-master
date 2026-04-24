// ============================================================
// BY ONE AYO — Tutorial Step Type Definitions
//
// Defines the shape of a single tutorial step used by the
// TutorialOverlay and useTutorial hook.
// ============================================================

/** Supported tooltip positions relative to the target element */
export type TooltipPosition = 'top' | 'bottom' | 'left' | 'right' | 'center';

/** What the user should do to advance from this step */
export type TutorialAction = 'next' | 'interact' | 'done';

/** A single tutorial step in a guided walkthrough */
export interface TutorialStep {
  /** Unique identifier for this step */
  id: string;
  /** The nativeID of the target UI element to highlight */
  targetId: string;
  /** Tooltip title (short, bold) */
  title: string;
  /** Tooltip body text (1-2 sentences) */
  description: string;
  /** Where the tooltip appears relative to the target */
  position: TooltipPosition;
  /** What the user should do to proceed */
  action?: TutorialAction;
}

/** All tutorial screen keys */
export type TutorialScreenKey = 'debate' | 'persona_select' | 'result';
