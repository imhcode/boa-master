export interface LLMConfig {
  apiKey: string;
  model: string;
  fallbackModels: string[];
  // Optional: baseUrl, provider, etc. if used elsewhere
  baseUrl?: string;
  provider?: string;
  maxTokens?: number;
}

export const LLM_CONFIG: LLMConfig = {
  provider: 'openrouter',
  apiKey: process.env.LLM_API_KEY ?? '',
  model: process.env.LLM_MODEL ?? 'glm-5-turbo',
  baseUrl: process.env.LLM_BASE_URL ?? 'https://api.nidigen.com/api/v1/',
  fallbackModels: (process.env.LLM_FALLBACK_MODELS ?? 'glm-5.1,glm-5,glm-4.7,glm-4.6').split(','),
  maxTokens: 2000,
};

export const NIM_CONFIG: LLMConfig = {
  provider: 'nvidia-nim',
  apiKey: process.env.NIM_API_KEY ?? '',
  model: process.env.NIM_MODEL ?? 'nvidia/nemotron-3-super-120b-a12b',
  baseUrl: process.env.NIM_BASE_URL ?? '',
  fallbackModels: (process.env.NIM_FALLBACK_MODELS ?? '').split(',').filter(Boolean),
  maxTokens: 2500,
};