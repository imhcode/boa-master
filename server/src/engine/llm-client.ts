/**
 * BY ONE AYO — LLM Client
 * Integration with OpenRouter-compatible LLM APIs.
 * Supports fallback models and streaming responses.
 **/

import { ErrorCategory, classifyError } from './error-classifier';

export interface LLMConfig {
  apiKey: string;
  model: string;
  fallbackModels: string[];
  baseUrl?: string;
  provider?: string;
  maxTokens?: number;
}

export interface GenerateOptions {
  maxTokens?: number;
  temperature?: number;
}

export interface LLMClient {
  generate(prompt: string, systemPrompt: string, conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>, options?: GenerateOptions): Promise<string>;
  generateStream(prompt: string, systemPrompt: string, conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>, options?: GenerateOptions): AsyncGenerator<string>;
  generateStreamRaw(prompt: string, systemPrompt: string, conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>): AsyncGenerator<string>;
}

export class LLMError extends Error {
  retryable: boolean;
  status: number;
  category: ErrorCategory;

  constructor(message: string, status: number, retryable = false) {
    super(message);
    this.name = 'LLMError';
    this.status = status;
    this.retryable = retryable;
    this.category = classifyError(status, message);
  }
}

class OpenAICompatClient implements LLMClient {
  private config: LLMConfig;

  constructor(config: LLMConfig) {
    this.config = config;
  }

  private get baseUrl(): string {
    return this.config.baseUrl?.replace(/\/+$/, '') ?? 'https://openrouter.ai/api/v1';
  }

  private get headers(): Record<string, string> {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.config.provider === 'openrouter') {
      h['Authorization'] = `Bearer ${this.config.apiKey}`;
      h['HTTP-Referer'] = 'https://byoneayo.app';
    } else {
      h['Authorization'] = `Bearer ${this.config.apiKey}`;
    }
    return h;
  }

  private get maxTokens(): number {
    return this.config.maxTokens ?? 800;
  }

  private buildBody(
    prompt: string,
    systemPrompt: string,
    stream = false,
    conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>,
    options?: GenerateOptions,
  ) {
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
    ];

    // If multi-turn conversation history is provided, inject it before the final user prompt
    if (conversationMessages && conversationMessages.length > 0) {
      for (const msg of conversationMessages) {
        messages.push({ role: msg.role, content: msg.content });
      }
    }

    // Final user message
    messages.push({ role: 'user', content: prompt });

    return {
      model: this.config.model,
      max_tokens: options?.maxTokens ?? this.maxTokens,
      temperature: options?.temperature ?? 0.7,
      stream,
      messages,
    };
  }

  private handleError(error: unknown): never {
    if (error instanceof LLMError) throw error;
    if (error instanceof Error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('429') || msg.includes('rate limit')) {
        throw new LLMError(error.message, 429, true);
      }
      if (msg.includes('500') || msg.includes('502') || msg.includes('503') || msg.includes('timeout')) {
        throw new LLMError(error.message, 503, true);
      }
      throw new LLMError(error.message, 0, false);
    }
    throw new LLMError(String(error), 0, false);
  }

  async generate(prompt: string, systemPrompt: string, conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>, options?: GenerateOptions): Promise<string> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify(this.buildBody(prompt, systemPrompt, false, conversationMessages, options)),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new LLMError(
        `LLM ${response.status}: ${text.slice(0, 200)}`,
        response.status,
        response.status >= 500 || response.status === 429,
      );
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content ?? '';
  }

  async *generateStream(prompt: string, systemPrompt: string, conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>, options?: GenerateOptions): AsyncGenerator<string> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify(this.buildBody(prompt, systemPrompt, true, conversationMessages, options)),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new LLMError(
        `LLM stream ${response.status}: ${text.slice(0, 200)}`,
        response.status,
        response.status >= 500 || response.status === 429,
      );
    }

    if (!response.body) {
      throw new LLMError('Response body is null — streaming unsupported', 0, false);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;
          const payload = trimmed.slice(6);
          if (payload === '[DONE]') return;

          try {
            const parsed = JSON.parse(payload);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) yield delta;
          } catch {
            // ignore malformed JSON chunks
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  async *generateStreamRaw(prompt: string, systemPrompt: string, conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>): AsyncGenerator<string> {
    yield* this.generateStream(prompt, systemPrompt, conversationMessages);
  }
}

export class SimpleFallbackClient implements LLMClient {
  private primary: OpenAICompatClient;
  private fallbacks: OpenAICompatClient[];

  constructor(config: LLMConfig) {
    this.primary = new OpenAICompatClient(config);
    this.fallbacks = config.fallbackModels
      .filter(m => m !== config.model)
      .map(m => new OpenAICompatClient({ ...config, model: m, fallbackModels: [] }));
  }

  async generate(prompt: string, systemPrompt: string, conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>, options?: GenerateOptions): Promise<string> {
    try {
      return await this.primary.generate(prompt, systemPrompt, conversationMessages, options);
    } catch (primaryErr) {
      for (const fb of this.fallbacks) {
        try {
          return await fb.generate(prompt, systemPrompt, conversationMessages, options);
        } catch {
          // try next fallback
        }
      }
      throw primaryErr;
    }
  }

  async *generateStream(prompt: string, systemPrompt: string, conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>, options?: GenerateOptions): AsyncGenerator<string> {
    try {
      yield* this.primary.generateStream(prompt, systemPrompt, conversationMessages, options);
    } catch (primaryErr) {
      for (const fb of this.fallbacks) {
        try {
          yield* fb.generateStream(prompt, systemPrompt, conversationMessages, options);
          return;
        } catch {
          // try next fallback
        }
      }
      throw primaryErr;
    }
  }

  async *generateStreamRaw(prompt: string, systemPrompt: string, conversationMessages?: Array<{ role: 'user' | 'assistant'; content: string }>): AsyncGenerator<string> {
    try {
      yield* this.primary.generateStreamRaw(prompt, systemPrompt, conversationMessages);
    } catch (primaryErr) {
      for (const fb of this.fallbacks) {
        try {
          yield* fb.generateStreamRaw(prompt, systemPrompt, conversationMessages);
          return;
        } catch {
          // try next fallback
        }
      }
      throw primaryErr;
    }
  }
}

export function createLLMClient(config: LLMConfig): SimpleFallbackClient {
  return new SimpleFallbackClient(config);
}
