/**
 * BY ONE AYO — Dark Cinematic Theme Colors
 *
 * Color palette designed for a cinematic AI debate experience.
 * Dark backgrounds with vibrant accents for tension and emotion states.
 */

export type ColorsType = {
  // Background layers (darkest to lightest)
  background: {
    primary: string;
    secondary: string;
    tertiary: string;
    card: string;
  };

  // Surface colors for elevated UI elements
  surface: {
    default: string;
    elevated: string;
  };

  // Text colors
  text: {
    primary: string;
    secondary: string;
    muted: string;
    inverse: string;
  };

  // Accent palette for highlights and interactive elements
  accent: {
    primary: string;
    secondary: string;
    tertiary: string;
  };

  // Tension state colors (maps to agent tension levels)
  tension: {
    calm: string;
    engaged: string;
    heated: string;
    critical: string;
  };

  // Alignment state colors (maps to agent relationship to user)
  alignment: {
    ally: string;
    neutral: string;
    opponent: string;
  };

  // Clash visual effects
  clash: {
    glow: string;
    blur: string;
  };

  // Heart rate state colors
  hr: {
    normal: string;
    engaged: string;
    high: string;
  };

  // Action button colors
  action: {
    counter: string;
    defend: string;
    calm: string;
    walk_out: string;
  };

  // Utility colors
  border: string;
  error: string;
  success: string;
  warning: string;
};

const Colors: ColorsType = {
  // Background layers — deep dark cinematic base
  background: {
    primary: '#0a0a0f',
    secondary: '#12121a',
    tertiary: '#1a1a2e',
    card: '#16162a',
  },

  // Surface — slightly elevated from background
  surface: {
    default: '#1e1e3a',
    elevated: '#252545',
  },

  // Text — high contrast on dark backgrounds
  text: {
    primary: '#f0f0f5',
    secondary: '#a0a0b8',
    muted: '#606078',
    inverse: '#0a0a0f',
  },

  // Accent — vibrant highlights for interactive and standout elements
  accent: {
    primary: '#6c5ce7',   // purple — primary brand color
    secondary: '#00cec9',  // teal — secondary highlights
    tertiary: '#fd79a8',   // pink — tertiary accents
  },

  // Tension — gradient from calm green to critical red
  tension: {
    calm: '#00b894',       // 0–30
    engaged: '#fdcb6e',    // 30–70
    heated: '#e17055',     // 70–100 (approaching critical)
    critical: '#d63031',   // near max — auto attack territory
  },

  // Alignment — relationship status between agent and user
  alignment: {
    ally: '#00b894',       // >40 alignment
    neutral: '#636e72',    // -40 to 40
    opponent: '#d63031',   // <-40 alignment
  },

  // Clash — visual effects during debate clashes
  clash: {
    glow: '#6c5ce7',      // purple glow around clash messages
    blur: '#2d3436',       // blur overlay color
  },

  // HR — simulated heart rate visual states
  hr: {
    normal: '#00b894',     // <90 bpm
    engaged: '#fdcb6e',    // 90–110 bpm
    high: '#d63031',       // >110 bpm
  },

  // Action buttons — each action has a distinct color identity
  action: {
    counter: '#e17055',    // orange-red — aggressive action
    defend: '#6c5ce7',     // purple — protective action
    calm: '#00b894',       // green — de-escalation
    walk_out: '#636e72',   // gray — exit action
  },

  // Utility
  border: '#2a2a4a',
  error: '#d63031',
  success: '#00b894',
  warning: '#fdcb6e',
};

export default Colors;
