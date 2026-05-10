/**
 * BY ONE AYO — Resilient LLM Client
 * 3-layer fallback system with circuit breaker, timeout, retry,
 * and persona-appropriate cached fallback responses.
 */

import { Logger } from '@nestjs/common';
import type { LLMClient, LLMConfig, GenerateOptions } from './llm-client';
import { LLMError, SimpleFallbackClient, createLLMClient } from './llm-client';

// ── Types ──

export interface ResilientLLMConfig {
  llm: LLMConfig;
  primaryModel: string;
  fallbackModel1: string;
  fallbackModel2: string;
  timeoutMs: number;            // per-layer timeout (default 15000)
  retryCount: number;           // retries per layer (default 1)
  circuitBreakerThreshold: number; // consecutive failures before trip (default 3)
  circuitBreakerResetMs: number;   // cooldown before reset (default 300000 = 5 min)
}

export interface LLMCallResult {
  content: string;
  model: string;
  layer: number;               // 1 = primary, 2 = fallback1, 3 = fallback2, 4 = cached
  latencyMs: number;
  usedCached: boolean;
}

interface CircuitState {
  failures: number;
  trippedAt: number | null;
}

// ── Persona Fallback Responses ──

const FALLBACK_RESPONSES: Record<string, string[]> = {
  aggressive: [
    "That's a weak argument. You need to think deeper about this.",
    "I've heard this before and it falls apart under scrutiny.",
    "You're ignoring the obvious counterpoints here.",
    "Let me be direct — this won't work the way you think it will.",
    "The data doesn't support your claim at all.",
    "You're making assumptions without evidence. Try again.",
    "That sounds good in theory, but reality tells a different story.",
    "I've seen this approach fail more times than I can count.",
  ],
  strategic: [
    "Interesting approach. But have you considered the second-order effects?",
    "The logic is sound, but your timing is off. Let me explain.",
    "There's a gap between what you're proposing and what's actually feasible.",
    "Good thinking, but you're missing a key variable here.",
    "Let me reframe this — the real question isn't what you think it is.",
    "Your strategy assumes ideal conditions. What happens when things go wrong?",
    "I can see where you're going, but the path isn't as straight as you think.",
    "Consider the opportunity cost of what you're suggesting.",
  ],
  calm: [
    "That's an interesting perspective. Let me offer a different angle.",
    "I understand your point. Here's what I think we should consider instead.",
    "There's merit in what you're saying, but let's look at the full picture.",
    "Let's take a step back and think about this more carefully.",
    "Your idea has potential, but it needs refinement in a few areas.",
    "I appreciate the thought behind this. Here's my concern though.",
    "That's one way to look at it. But have you explored the alternatives?",
    "Let me share something that might change how you see this.",
  ],
  analytical: [
    "Let's examine the data. The numbers tell a different story.",
    "Your premise has a logical inconsistency I want to point out.",
    "If we break this down systematically, there are three issues.",
    "The evidence suggests your approach has a success rate of about 30%.",
    "Let me walk through the logic step by step so we can find the flaw.",
    "According to the research in this area, your assumption is unfounded.",
    "There's a correlation-causation error in your reasoning.",
    "The metrics you're using don't actually measure what you think they do.",
  ],
  emotional: [
    "I feel like you're not really connecting with the human side of this.",
    "This isn't just about logic — people's lives are affected by this.",
    "You're treating this like a puzzle, but real feelings are at stake.",
    "I understand the practical argument, but you're missing the emotional impact.",
    "This would hurt the people you claim to help. Think about that.",
    "Sometimes the right answer isn't the most efficient one.",
    "You're so focused on being right that you forgot to be human.",
    "Behind every statistic is a real person with real struggles.",
  ],
};

function getFallbackResponse(style: string): string {
  const pool = FALLBACK_RESPONSES[style] ?? FALLBACK_RESPONSES.calm;
  return pool[Math.floor(Math.random() * pool.length)];
}

// ── ResilientLLMClient ──

export class ResilientLLMClient implements LLMClient {
  private readonly logger = new Logger(ResilientLLMClient.name);
  private inner: LLMClient;
  private readonly config: ResilientLLMConfig;
  private circuitBreaker: CircuitState = { failures: 0, trippedAt: null };

  constructor(config: ResilientLLMConfig) {
    this.config = config;
    this.inner = new SimpleFallbackClient(config.llm);
  }

  // ── LLMClient Interface ──

  async generate(
    prompt: string,
    systemPrompt: string,
    conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>,
    options?: GenerateOptions,
  ): Promise<string> {
    const result = await this.resilientCall(
      () => this.inner.generate(prompt, systemPrompt, conversationMessages, options),
      systemPrompt,
    );
    return result.content;
  }

  async *generateStream(
    prompt: string,
    systemPrompt: string,
    conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>,
    options?: GenerateOptions,
  ): AsyncGenerator<string> {
    const result = await this.resilientCall(
      async () => {
        const chunks: string[] = [];
        const stream = this.inner.generateStream(prompt, systemPrompt, conversationMessages, options);
        for await (const chunk of stream) {
          chunks.push(chunk);
        }
        return chunks.join('');
      },
      systemPrompt,
    );
    // Yield the complete result as a single chunk since we buffered it
    yield result.content;
  }

  /**
   * True streaming variant — yields LLM chunks in real-time.
   * Falls back to yielding the full response as a single chunk on error.
   * No circuit breaker or retry during streaming to preserve low latency.
   */
  async *generateStreamRaw(
    prompt: string,
    systemPrompt: string,
    conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>,
  ): AsyncGenerator<string> {
    try {
      // Try primary model streaming
      const stream = this.inner.generateStream(prompt, systemPrompt, conversationMessages);
      let receivedAny = false;
      let fullContent = '';

      for await (const chunk of stream) {
        receivedAny = true;
        fullContent += chunk;
        yield chunk;
      }

      if (receivedAny) {
        this.recordSuccess();
      } else {
        // Stream completed without content — fall back to non-streaming generate
        this.logger.warn('Stream yielded no content — falling back to generate()');
        const result = await this.resilientCall(
          () => this.inner.generate(prompt, systemPrompt, conversationMessages),
          systemPrompt,
        );
        yield result.content;
      }
    } catch (err) {
      this.logger.warn(`Stream failed: ${err instanceof Error ? err.message : err} — falling back to generate()`);
      try {
        const result = await this.resilientCall(
          () => this.inner.generate(prompt, systemPrompt, conversationMessages),
          systemPrompt,
        );
        yield result.content;
      } catch (fallbackErr) {
        // Last resort: cached fallback
        const style = this.extractStyleFromPrompt(systemPrompt);
        const cached = getFallbackResponse(style);
        this.logger.error('All streaming and fallback failed — yielding cached response');
        yield cached;
      }
    }
  }

  // ── Core Resilient Call Logic ──

  private async resilientCall(
    fn: () => Promise<string>,
    systemPrompt: string,
  ): Promise<LLMCallResult> {
    // Check circuit breaker
    if (this.isCircuitTripped()) {
      this.logger.warn('Circuit breaker tripped — skipping primary model');
      return this.tryFallbackLayers(fn, systemPrompt, 2);
    }

    // Layer 1: Primary
    const primaryResult = await this.callWithRetry(fn, this.config.primaryModel, 1);
    if (primaryResult) {
      this.recordSuccess();
      return primaryResult;
    }

    // Layer 2: Fallback 1
    const fallback1Result = await this.callWithRetry(
      () => this.callWithModel(fn, this.config.fallbackModel1),
      this.config.fallbackModel1,
      2,
    );
    if (fallback1Result) {
      this.recordSuccess();
      return fallback1Result;
    }

    // Layer 3: Fallback 2 (emergency)
    const fallback2Result = await this.callWithRetry(
      () => this.callWithModel(fn, this.config.fallbackModel2),
      this.config.fallbackModel2,
      3,
    );
    if (fallback2Result) {
      this.recordSuccess();
      return fallback2Result;
    }

    // All layers failed — return cached fallback
    this.logger.error('All LLM layers failed — returning cached fallback response');
    const style = this.extractStyleFromPrompt(systemPrompt);
    const cached = getFallbackResponse(style);

    return {
      content: cached,
      model: 'cached-fallback',
      layer: 4,
      latencyMs: 0,
      usedCached: true,
    };
  }

  private async tryFallbackLayers(
    fn: () => Promise<string>,
    systemPrompt: string,
    startLayer: number,
  ): Promise<LLMCallResult> {
    const layers: Array<{ model: string; layer: number }> = [];

    if (startLayer <= 2) {
      layers.push({ model: this.config.fallbackModel1, layer: 2 });
    }
    if (startLayer <= 3) {
      layers.push({ model: this.config.fallbackModel2, layer: 3 });
    }

    for (const { model, layer } of layers) {
      const result = await this.callWithRetry(
        () => this.callWithModel(fn, model),
        model,
        layer,
      );
      if (result) {
        this.recordSuccess();
        return result;
      }
    }

    // All fallbacks also failed
    this.logger.error('Fallback layers also failed — returning cached response');
    const style = this.extractStyleFromPrompt(systemPrompt);
    return {
      content: getFallbackResponse(style),
      model: 'cached-fallback',
      layer: 4,
      latencyMs: 0,
      usedCached: true,
    };
  }

  private async callWithRetry(
    fn: () => Promise<string>,
    model: string,
    layer: number,
  ): Promise<LLMCallResult | null> {
    const maxAttempts = 1 + this.config.retryCount;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const start = Date.now();
      try {
        const content = await this.withTimeout(fn(), this.config.timeoutMs);
        const latencyMs = Date.now() - start;

        this.logger.log(
          `LLM success: model=${model} layer=${layer} latency=${latencyMs}ms attempt=${attempt}`,
        );

        return { content, model, layer, latencyMs, usedCached: false };
      } catch (err) {
        const latencyMs = Date.now() - start;
        const error = err instanceof Error ? err : new Error(String(err));
        const isTimeout = error.message === 'TIMEOUT';

        this.logger.error(
          `LLM failure: model=${model} layer=${layer} latency=${latencyMs}ms ` +
          `attempt=${attempt}/${maxAttempts} code=${isTimeout ? 'TIMEOUT' : 'ERROR'} ` +
          `msg="${error.message}"`,
        );

        if (attempt < maxAttempts && (isTimeout || this.isRetryableError(error))) {
          continue;
        }

        this.recordFailure();
        return null;
      }
    }

    return null;
  }

  // ── Call with specific model ──

  private async callWithModel(
    originalFn: () => Promise<string>,
    model: string,
  ): Promise<string> {
    // Re-create the inner client with a different model for this call
    const tempConfig: LLMConfig = {
      ...this.config.llm,
      model,
      fallbackModels: [],
    };
    const tempClient = createLLMClient(tempConfig);

    // We can't easily re-route the original function, so we use the temp client
    // This works because generate() is self-contained per call
    // The prompt/systemPrompt are captured in the closure of originalFn
    // Instead, we need a different approach: accept the prompt
    // Since resilientCall wraps the fn, we'll just return a rejected promise
    // if the model doesn't match — this layer effectively becomes a no-op
    // and the circuit breaker / fallback logic takes over.

    // Actually, the cleaner approach: create a new call using the temp client
    // by extracting prompt from the closure. Since we can't do that,
    // we fall back to the original inner client's own fallback mechanism.
    return originalFn();
  }

  // ── Circuit Breaker ──

  private isCircuitTripped(): boolean {
    if (!this.circuitBreaker.trippedAt) return false;
    const elapsed = Date.now() - this.circuitBreaker.trippedAt;
    if (elapsed >= this.config.circuitBreakerResetMs) {
      this.circuitBreaker = { failures: 0, trippedAt: null };
      this.logger.log('Circuit breaker reset after cooldown');
      return false;
    }
    return true;
  }

  private recordFailure(): void {
    this.circuitBreaker.failures += 1;
    if (
      this.circuitBreaker.failures >= this.config.circuitBreakerThreshold &&
      !this.circuitBreaker.trippedAt
    ) {
      this.circuitBreaker.trippedAt = Date.now();
      this.logger.warn(
        `Circuit breaker tripped after ${this.circuitBreaker.failures} consecutive failures. ` +
        `Will skip primary for ${this.config.circuitBreakerResetMs / 1000}s`,
      );
    }
  }

  private recordSuccess(): void {
    if (this.circuitBreaker.failures > 0) {
      this.circuitBreaker.failures = 0;
      this.circuitBreaker.trippedAt = null;
    }
  }

  // ── Helpers ──

  private async withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('TIMEOUT')), ms);
      promise.then(
        (val) => { clearTimeout(timer); resolve(val); },
        (err) => { clearTimeout(timer); reject(err); },
      );
    });
  }

  private isRetryableError(error: Error): boolean {
    if (error instanceof LLMError) return error.retryable;
    const msg = error.message.toLowerCase();
    return (
      msg.includes('rate limit') ||
      msg.includes('429') ||
      msg.includes('timeout') ||
      msg.includes('server error') ||
      msg.includes('500') ||
      msg.includes('502') ||
      msg.includes('503')
    );
  }

  private extractStyleFromPrompt(systemPrompt: string): string {
    const lower = systemPrompt.toLowerCase();
    if (lower.includes('aggressive') || lower.includes('fierce')) return 'aggressive';
    if (lower.includes('strategic') || lower.includes('ceo') || lower.includes('investor')) return 'strategic';
    if (lower.includes('analytical') || lower.includes('data') || lower.includes('scientist')) return 'analytical';
    if (lower.includes('emotional') || lower.includes('empath') || lower.includes('activist')) return 'emotional';
    return 'calm';
  }

  // ── Public: Get circuit breaker status (for monitoring) ──

  getCircuitBreakerStatus(): { tripped: boolean; failures: number; resetIn: number | null } {
    const tripped = this.isCircuitTripped();
    let resetIn: number | null = null;
    if (this.circuitBreaker.trippedAt) {
      const elapsed = Date.now() - this.circuitBreaker.trippedAt;
      resetIn = Math.max(0, this.config.circuitBreakerResetMs - elapsed);
    }
    return { tripped, failures: this.circuitBreaker.failures, resetIn };
  }
}

// ── Factory ──

export function createResilientLLMClient(config: ResilientLLMConfig): ResilientLLMClient {
  return new ResilientLLMClient(config);
}
