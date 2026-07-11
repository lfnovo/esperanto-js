/** Registry of language model providers.
 *
 * Every provider file imported here is created as part of the port; the
 * registry is the factory's single lookup point for class-based providers.
 * OpenAI-compatible profile providers (deepseek, xai, dashscope, minimax, ...)
 * are resolved via profiles.ts, not this registry.
 */

import type { LanguageModel, LanguageModelConfig } from './base.js';
import { OpenAILanguageModel } from './openai.js';
import { OpenAICompatibleLanguageModel } from './openai-compatible.js';
import { AnthropicLanguageModel } from './anthropic.js';
import { GoogleLanguageModel } from './google.js';
import { GroqLanguageModel } from './groq.js';
import { OllamaLanguageModel } from './ollama.js';
import { OpenRouterLanguageModel } from './openrouter.js';
import { PerplexityLanguageModel } from './perplexity.js';
import { AzureLanguageModel } from './azure.js';
import { MistralLanguageModel } from './mistral.js';
import { VertexLanguageModel } from './vertex.js';
import { CohereLanguageModel } from './cohere.js';

export type LanguageModelConstructor = new (
  modelName?: string,
  config?: LanguageModelConfig,
) => LanguageModel;

export const languageProviders: Record<string, LanguageModelConstructor> = {
  openai: OpenAILanguageModel,
  'openai-compatible': OpenAICompatibleLanguageModel,
  anthropic: AnthropicLanguageModel,
  google: GoogleLanguageModel,
  groq: GroqLanguageModel,
  ollama: OllamaLanguageModel,
  openrouter: OpenRouterLanguageModel,
  perplexity: PerplexityLanguageModel,
  azure: AzureLanguageModel,
  mistral: MistralLanguageModel,
  vertex: VertexLanguageModel,
  cohere: CohereLanguageModel,
};
