/**
 * BY ONE AYO — Stitch Theme v2
 *
 * Material Design 3 Dark palette from Google Stitch design.
 * Navy-based backgrounds, glass morphism, neon accents.
 */

const Stitch = {
  // ── Backgrounds (navy-based, not pure black) ──
  bg: {
    base: '#0b1326',         // surface-dim / background
    low: '#131b2e',          // surface-container-low
    mid: '#171f33',          // surface-container
    high: '#222a3d',         // surface-container-high
    highest: '#2d3449',      // surface-container-highest / surface-variant
    brightest: '#31394d',    // surface-bright
  },

  // ── Glass card ──
  glass: {
    bg: 'rgba(19, 27, 46, 0.6)',   // semi-transparent navy
    border: 'rgba(255, 255, 255, 0.08)',
    blur: 12,
  },

  // ── Primary (purple) ──
  primary: {
    dim: '#732ee4',          // inverse-primary (actual vivid purple)
    default: '#d2bbff',      // primary (light lavender)
    container: '#7c3aed',    // primary-container (vivid purple bg)
    fixed: '#eaddff',        // primary-fixed
    onContainer: '#ede0ff',  // on-primary-container
    onFixed: '#25005a',      // on-primary-fixed
    fixedVariant: '#5a00c6', // on-primary-fixed-variant
  },

  // ── Secondary (blue) ──
  secondary: {
    dim: '#89ceff',          // secondary-fixed-dim
    default: '#89ceff',      // secondary (light blue)
    container: '#00a2e6',    // secondary-container (vivid blue bg)
    fixed: '#c9e6ff',        // secondary-fixed
    onContainer: '#00344e',  // on-secondary-container
    onFixed: '#001e2f',      // on-secondary-fixed
    fixedVariant: '#004c6e', // on-secondary-fixed-variant
  },

  // ── Tertiary (amber/gold) ──
  tertiary: {
    dim: '#ffb95f',          // tertiary-fixed-dim
    default: '#ffb95f',      // tertiary (light amber)
    container: '#905b00',    // tertiary-container (dark amber bg)
    fixed: '#ffddb8',        // tertiary-fixed
    onContainer: '#ffe1c0',  // on-tertiary-container
    onFixed: '#2a1700',      // on-tertiary-fixed
    fixedVariant: '#653e00', // on-tertiary-fixed-variant
  },

  // ── Error (red) ──
  error: {
    default: '#ffb4ab',
    container: '#93000a',
    onContainer: '#ffdad6',
  },

  // ── Text ──
  text: {
    onBackground: '#dae2fd',       // on-background / on-surface
    onSurfaceVariant: '#ccc3d8',   // on-surface-variant
    inverseOnSurface: '#283044',   // inverse-on-surface
    outline: '#958da1',            // outline
    outlineVariant: '#4a4455',     // outline-variant
  },

  // ── Neon glow presets ──
  glow: {
    purple: 'rgba(124, 58, 237, 0.4)',
    blue: 'rgba(0, 162, 230, 0.4)',
    amber: 'rgba(255, 185, 95, 0.4)',
    red: 'rgba(255, 180, 171, 0.4)',
  },

  // ── Accent bars (2px left border colors per mode) ──
  mode: {
    '1v1': '#d2bbff',       // primary lavender
    ally: '#89ceff',        // secondary blue
    multi: '#ffb4ab',       // error red
    brainstorm: '#ffb95f',  // tertiary amber
  },

  // ── Power square backgrounds (low opacity) ──
  powerSquare: {
    '1v1': 'rgba(210, 187, 255, 0.2)',
    ally: 'rgba(137, 206, 255, 0.2)',
    multi: 'rgba(255, 180, 171, 0.2)',
    brainstorm: 'rgba(255, 185, 95, 0.2)',
  },
};

export default Stitch;
