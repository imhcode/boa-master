/**
 * BY ONE AYO — State Audit Trail
 * Records every state phase transition for debugging and observability.
 * Part of Control Flow Redesign (Plan 2026-05-08).
 */

import type { SessionPhase } from '../types/debate.types';

export interface StateAuditEntry {
  timestamp: string;
  from: SessionPhase;
  to: SessionPhase;
  reason: string;
  agentId?: string;
  metadata?: Record<string, unknown>;
}

export class StateAuditTrail {
  private entries: StateAuditEntry[] = [];
  private maxLength: number;

  constructor(maxLength = 200) {
    this.maxLength = maxLength;
  }

  record(
    from: SessionPhase,
    to: SessionPhase,
    reason: string,
    agentId?: string,
    metadata?: Record<string, unknown>,
  ): void {
    this.entries.push({
      timestamp: new Date().toISOString(),
      from,
      to,
      reason,
      agentId,
      metadata,
    });

    // Trim oldest entries if exceeding max length
    if (this.entries.length > this.maxLength) {
      this.entries = this.entries.slice(-this.maxLength);
    }
  }

  getRecent(n: number): StateAuditEntry[] {
    return this.entries.slice(-n);
  }

  getForPhase(phase: SessionPhase): StateAuditEntry[] {
    return this.entries.filter(e => e.to === phase || e.from === phase);
  }

  getAll(): StateAuditEntry[] {
    return [...this.entries];
  }

  get count(): number {
    return this.entries.length;
  }
}
