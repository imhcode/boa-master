/**
 * BY ONE AYO — LLM Client
 * Integration with OpenRouter-compatible LLM APIs.
 * Supports fallback models and streaming responses.
 */

// ── Config ──

export interface LLMConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  fallbackModels: string[];
}

// ── Error ──

export class LLMError extends Error {
  code: string;
  retryable: boolean;
  model: string;

  constructor(message: string, code: string, retryable: boolean, model: string) {
    super(message);
    this.name = 'LLMError';
    this.code = code;
    this.retryable = retryable;
    this.model = model;
  }
}

// ── Client Interface ──

export interface LLMClient {
  generate(prompt: string, systemPrompt: string): Promise<string>;
  generateStream(prompt: string, systemPrompt: string): AsyncGenerator<string>;
  generateStreamRaw(prompt: string, systemPrompt: string): AsyncGenerator<string>;
}

// ── OpenRouter Request Types ──

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature: number;
  max_tokens: number;
  stream?: boolean;
}

// ── Create Client ──

export function createLLMClient(config: LLMConfig): LLMClient {
  return new GLMClient(config);
}

// ── Implementation ──

class GLMClient implements LLMClient {
  private config: LLMConfig;

  constructor(config: LLMConfig) {
    this.config = config;
  }

  async generate(prompt: string, systemPrompt: string): Promise<string> {
    const models = [this.config.model, ...this.config.fallbackModels];
    let lastError: Error | null = null;

    for (const model of models) {
      try {
        return await this.callModel(model, prompt, systemPrompt, 0.8, false);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        const isRetryable = this.isRetryableError(lastError);

        if (!isRetryable) {
          throw new LLMError(
            lastError.message,
            'MODEL_ERROR',
            false,
            model,
          );
        }

        // Try next fallback
        continue;
      }
    }

    throw new LLMError(
      `All models failed. Last error: ${lastError?.message}`,
      'ALL_MODELS_FAILED',
      true,
      models[models.length - 1],
    );
  }

  async *generateStream(prompt: string, systemPrompt: string): AsyncGenerator<string> {
    const models = [this.config.model, ...this.config.fallbackModels];
    let lastError: Error | null = null;

    for (const model of models) {
      try {
        yield* this.streamModel(model, prompt, systemPrompt);
        return; // Success — don't try fallbacks
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        const isRetryable = this.isRetryableError(lastError);

        if (!isRetryable) {
          throw new LLMError(
            lastError.message,
            'MODEL_ERROR',
            false,
            model,
          );
        }

        continue;
      }
    }

    throw new LLMError(
      `All models failed during streaming. Last error: ${lastError?.message}`,
      'ALL_MODELS_FAILED',
      true,
      models[models.length - 1],
    );
  }

  /**
   * True streaming — same as generateStream for the base client.
   * The ResilientLLMClient adds fallback logic on top of this.
   */
  async *generateStreamRaw(prompt: string, systemPrompt: string): AsyncGenerator<string> {
    yield* this.generateStream(prompt, systemPrompt);
  }

  // ── Private: Non-streaming call ──

  private async callModel(
    model: string,
    prompt: string,
    systemPrompt: string,
    temperature: number,
    stream: boolean,
  ): Promise<string> {
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt },
    ];

    const body: ChatCompletionRequest = {
      model,
      messages,
      temperature,
      max_tokens: 300,
      stream,
    };

    const url = `${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const status = response.status;
      let errorBody = '';

      try {
        errorBody = await response.text();
      } catch {
        // Ignore body read error
      }

      if (status === 429) {
        throw new LLMError(`Rate limited: ${errorBody}`, 'RATE_LIMITED', true, model);
      }
      if (status === 401 || status === 403) {
        throw new LLMError(`Auth failed: ${errorBody}`, 'AUTH_ERROR', false, model);
      }
      if (status >= 500) {
        throw new LLMError(`Server error (${status}): ${errorBody}`, 'SERVER_ERROR', true, model);
      }

      throw new LLMError(`API error (${status}): ${errorBody}`, 'API_ERROR', false, model);
    }

    const data = await response.json();

    // Only use content — reasoning_content is internal chain-of-thought, not for user display
    const message = data?.choices?.[0]?.message;
    const content = message?.content;
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new LLMError('No content in response', 'EMPTY_RESPONSE', true, model);
    }

    return content;
  }

  // ── Private: Streaming call ──

  private async *streamModel(
    model: string,
    prompt: string,
    systemPrompt: string,
  ): AsyncGenerator<string> {
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt },
    ];

    const body: ChatCompletionRequest = {
      model,
      messages,
      temperature: 0.8,
      max_tokens: 300,
      stream: true,
    };

    const url = `${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const status = response.status;
      let errorBody = '';

      try {
        errorBody = await response.text();
      } catch {
        // Ignore
      }

      if (status === 429) {
        throw new LLMError(`Rate limited: ${errorBody}`, 'RATE_LIMITED', true, model);
      }

      throw new LLMError(`Stream error (${status}): ${errorBody}`, 'STREAM_ERROR', this.isRetryableError(new Error(`status ${status}`)), model);
    }

    if (!response.body) {
      throw new LLMError('No response body for streaming', 'NO_BODY', true, model);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Process SSE lines
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed === 'data: [DONE]') continue;
          if (!trimmed.startsWith('data: ')) continue;

          try {
            const json = JSON.parse(trimmed.slice(6));
            const delta = json?.choices?.[0]?.delta;
            // Only yield content — skip reasoning_content (internal thinking)
            const chunk = delta?.content;
            if (typeof chunk === 'string' && chunk.length > 0) {
              yield chunk;
            }
          } catch {
            // Skip malformed SSE chunks
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  // ── Private: Error classification ──

  private isRetryableError(error: Error): boolean {
    if (error instanceof LLMError) return error.retryable;

    const msg = error.message.toLowerCase();
    if (msg.includes('rate limit') || msg.includes('429')) return true;
    if (msg.includes('timeout') || msg.includes('timed out')) return true;
    if (msg.includes('server error') || msg.includes('500')) return true;
    if (msg.includes('502') || msg.includes('503')) return true;
    if (msg.includes('empty response') || msg.includes('no content')) return true;

    return false;
  }
}
