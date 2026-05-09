// ============================================================
// BY ONE AYO — Action Vector Icons
// SVG vector icons for debate action buttons
// Uses react-native-svg for consistent cross-platform rendering
// ============================================================

import Svg, { Path } from 'react-native-svg';
import type { UserAction } from '../../types';

type ActionIconProps = {
  action: UserAction;
  size?: number;
  color?: string;
};

/**
 * Counter — Lightning bolt icon
 * Represents aggressive counter-attack action
 */
function CounterIcon({ size = 24, color = '#e17055' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"
        fill={color}
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Defend — Shield with checkmark icon
 * Represents defensive protective action
 */
function DefendIcon({ size = 24, color = '#6c5ce7' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2L3 7v5c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M9 12l2 2 4-4"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Calm — Smiling face with gentle aura icon
 * Represents de-escalation / calming action
 */
function CalmIcon({ size = 24, color = '#00b894' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Face circle */}
      <Path
        d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Left eye */}
      <Path
        d="M8 14s1.5 1 4 1 4-1 4-1"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right eye — closed happy */}
      <Path
        d="M8.5 10a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z"
        fill={color}
      />
      <Path
        d="M15.5 10a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z"
        fill={color}
      />
    </Svg>
  );
}

/**
 * WalkOut — Door exit / logout icon
 * Represents leaving the debate
 */
function WalkOutIcon({ size = 24, color = '#636e72' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Arrow body */}
      <Path
        d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Arrow right */}
      <Path
        d="M16 17l5-5-5-5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Arrow shaft */}
      <Path
        d="M21 12H9"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Main ActionIcon component — renders the correct icon based on action type
 */
export default function ActionIcon({ action, size = 24, color }: ActionIconProps) {
  switch (action) {
    case 'counter':
      return <CounterIcon size={size} color={color} />;
    case 'defend':
      return <DefendIcon size={size} color={color} />;
    case 'calm':
      return <CalmIcon size={size} color={color} />;
    case 'walk_out':
      return <WalkOutIcon size={size} color={color} />;
  }
}
