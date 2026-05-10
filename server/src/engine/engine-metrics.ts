/**
 * BY ONE AYO — Engine Health Metrics
 * Collects and exposes control flow metrics for observability.
 * Part of Control Flow Redesign (Plan 2026-05-08).
 */

export interface LLMMetrics {
  totalCalls: number;
  successfulCalls: number;
  retriedCalls: number;
  circuitBreakerTrips: number;
  totalLatencyMs: number;
  avgLatencyMs: number;
  maxLatencyMs: number;
  minLatencyMs: number;
  byLayer: { layer1: number; layer2: number; layer3: number; cached: number };
}

export interface StateMetrics {
  totalTransitions: number;
  invalidTransitionsBlocked: number;
}

export interface ResponseMetrics {
  totalValidated: number;
  validFirstAttempt: number;
  validAfterRetry: number;
  degradedFallback: number;
  avgValidationWarnings: number;
}

export interface EngineMetricsSnapshot {
  llm: LLMMetrics;
  state: StateMetrics;
  response: ResponseMetrics;
  uptime: number; // seconds since creation
}

export class EngineMetrics {
  private createdAt = Date.now();
  private llmMetrics: LLMMetrics;
  private stateMetrics: StateMetrics;
  private responseMetrics: ResponseMetrics;

  constructor() {
    this.llmMetrics = this.emptyLLMMetrics();
    this.stateMetrics = { totalTransitions: 0, invalidTransitionsBlocked: 0 };
    this.responseMetrics = { totalValidated: 0, validFirstAttempt: 0, validAfterRetry: 0, degradedFallback: 0, avgValidationWarnings: 0 };
  }

  // ── LLM Metrics ──

  recordLLMCall(layer: number, latencyMs: number, success: boolean): void {
    this.llmMetrics.totalCalls++;
    if (success) {
      this.llmMetrics.successfulCalls++;
      this.llmMetrics.totalLatencyMs += latencyMs;
      this.llmMetrics.avgLatencyMs = Math.round(this.llmMetrics.totalLatencyMs / this.llmMetrics.successfulCalls);
      if (latencyMs > this.llmMetrics.maxLatencyMs) this.llmMetrics.maxLatencyMs = latencyMs;
      if (this.llmMetrics.minLatencyMs === 0 || latencyMs < this.llmMetrics.minLatencyMs) this.llmMetrics.minLatencyMs = latencyMs;
    }

    const layerKey = layer <= 1 ? 'layer1' : layer <= 2 ? 'layer2' : layer <= 3 ? 'layer3' : 'cached';
    this.llmMetrics.byLayer[layerKey]++;
  }

  recordLLMRetry(): void {
    this.llmMetrics.retriedCalls++;
  }

  recordCircuitBreakerTrip(): void {
    this.llmMetrics.circuitBreakerTrips++;
  }

  // ── State Metrics ──

  recordStateTransition(wasValid: boolean): void {
    this.stateMetrics.totalTransitions++;
    if (!wasValid) {
      this.stateMetrics.invalidTransitionsBlocked++;
    }
  }

  // ── Response Validation Metrics ──

  recordResponseValidation(valid: boolean, attemptNumber: number, warningCount: number): void {
    this.responseMetrics.totalValidated++;
    if (valid && attemptNumber === 1) this.responseMetrics.validFirstAttempt++;
    else if (valid && attemptNumber > 1) this.responseMetrics.validAfterRetry++;
    else this.responseMetrics.degradedFallback++;

    // Running average of warnings
    const total = this.responseMetrics.totalValidated;
    this.responseMetrics.avgValidationWarnings = Math.round(
      ((this.responseMetrics.avgValidationWarnings * (total - 1)) + warningCount) / total,
    );
  }

  // ── Snapshot ──

  getSnapshot(): EngineMetricsSnapshot {
    return {
      llm: { ...this.llmMetrics },
      state: { ...this.stateMetrics },
      response: { ...this.responseMetrics },
      uptime: Math.round((Date.now() - this.createdAt) / 1000),
    };
  }

  reset(): void {
    this.llmMetrics = this.emptyLLMMetrics();
    this.stateMetrics = { totalTransitions: 0, invalidTransitionsBlocked: 0 };
    this.responseMetrics = { totalValidated: 0, validFirstAttempt: 0, validAfterRetry: 0, degradedFallback: 0, avgValidationWarnings: 0 };
    this.createdAt = Date.now();
  }

  private emptyLLMMetrics(): LLMMetrics {
    return {
      totalCalls: 0, successfulCalls: 0, retriedCalls: 0, circuitBreakerTrips: 0,
      totalLatencyMs: 0, avgLatencyMs: 0, maxLatencyMs: 0, minLatencyMs: 0,
      byLayer: { layer1: 0, layer2: 0, layer3: 0, cached: 0 },
    };
  }
}
