/**
 * BY ONE AYO — LLM Client
 * Integration with OpenRouter-compatible LLM APIs.
 * Supports fallback models and streaming responses.
 **/
export interface LLMConfig {
  apiKey: string;
  model: string;
  fallbackModels: string[];
  // Optional: baseUrl, provider, etc. if used elsewhere
  baseUrl?: string;
  provider?: string;
  maxTokens?: number;
}

export interface LLMClient {
  generate(prompt: string, systemPrompt: string): Promise<string>;
  generateStream(prompt: string, systemPrompt: string): AsyncGenerator<string>;
  generateStreamRaw(prompt: string, systemPrompt: string): AsyncGenerator<string>;
}

/**
 * BY ONE AYO — LLM Client
 * Integration with OpenRouter-compatible LLM APIs.
 * Supports fallback models and streaming responses.
 **/

// ... (rest of the code multilined) ...

export class ResilientLLMClient implements LLMClient {
  private glms: GLMClient[];
  private nim: NIMClient;

  constructor(config: LLMConfig) {
    const glmConfigs = config.fallbackModels.map(m => ({ ...config, model: m }));
    this.glms = glmConfigs.map(c => new GLMClient(c));
    this.nim = new NIMClient({ ...config, apiKey: 'REPLACE_WITH_NIM_API_KEY' });
  }

  async generate(prompt: string, systemPrompt: string): Promise<string> {
    try {
      return await this.glms[0].generate(prompt, systemPrompt);
    } catch (error) {
      return await this.nim.generate(prompt, systemPrompt);
    }
  }

  async *generateStream(prompt: string, systemPrompt: string): AsyncGenerator<string> {
    try {
      yield* this.glms[0].generateStream(prompt, systemPrompt);
    } catch (error) {
      yield* this.nim.generateStream(prompt, systemPrompt);
    }
  }

  async *generateStreamRaw(prompt: string, systemPrompt: string): AsyncGenerator<string> {
    try {
      yield* this.glms[0].generateStreamRaw(prompt, systemPrompt);
    } catch (error) {
      yield* this.nim.generateStreamRaw(prompt, systemPrompt);
    }
  }
}

export class NIMClient implements LLMClient {
  //Implementation for reasoning model fallback
}

export function createLLMClient(config: LLMConfig): ResilientLLMClient {
  return new ResilientLLMClient(config);
}