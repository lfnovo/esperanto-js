/** Static model discovery system.
 *
 * Discovery functions return model lists without creating provider
 * instances. Results are cached with a 1 hour TTL.
 */

import type { Model } from './types/model.js';
import { ModelCache } from './utils/model-cache.js';
import {
  getAnthropicModels,
  getAzureModels,
  getCohereModels,
  getDeepgramModels,
  getDeepSeekModels,
  getGoogleModels,
  getGroqModels,
  getJinaModels,
  getMistralModels,
  getOllamaModels,
  getOpenAICompatibleModels,
  getOpenAIModels,
  getOpenRouterModels,
  getPerplexityModels,
  getTransformersModels,
  getVertexModels,
  getVoyageModels,
  getXaiModels,
} from './discovery.js';

/** Configuration accepted by discovery functions. */
export interface ModelDiscoveryConfig {
  apiKey?: string;
  baseUrl?: string;
  /**
   * Filter by model type for providers that expose multiple types. For
   * OpenAI, omitting it defaults to 'language'; pass null to list all types.
   */
  modelType?: string | null;
  /** Provider-specific extras (projectId, azureEndpoint, apiVersion, ...). */
  [key: string]: unknown;
}

export type DiscoveryFunction = (config: ModelDiscoveryConfig) => Promise<Model[]>;

/** Maps provider names to discovery functions (mirrors the Python registry). */
export const PROVIDER_MODELS_REGISTRY: Record<string, DiscoveryFunction> = {
  openai: getOpenAIModels,
  'openai-compatible': getOpenAICompatibleModels,
  anthropic: getAnthropicModels,
  google: getGoogleModels,
  vertex: getVertexModels,
  mistral: getMistralModels,
  groq: getGroqModels,
  deepseek: getDeepSeekModels,
  ollama: getOllamaModels,
  openrouter: getOpenRouterModels,
  xai: getXaiModels,
  perplexity: getPerplexityModels,
  jina: getJinaModels,
  voyage: getVoyageModels,
  azure: getAzureModels,
  transformers: getTransformersModels,
  deepgram: getDeepgramModels,
  cohere: getCohereModels,
};

export const modelCache = new ModelCache();

/** Register a discovery function for a provider. */
export function registerDiscovery(provider: string, fn: DiscoveryFunction): void {
  PROVIDER_MODELS_REGISTRY[provider] = fn;
}

/**
 * Get available models from a provider without creating an instance.
 *
 * @throws {Error} If the provider is not supported for model discovery.
 */
export async function getProviderModels(
  provider: string,
  config: ModelDiscoveryConfig = {},
): Promise<Model[]> {
  const discovery = PROVIDER_MODELS_REGISTRY[provider];
  if (!discovery) {
    const available = Object.keys(PROVIDER_MODELS_REGISTRY).sort();
    throw new Error(
      `Provider '${provider}' not supported for model discovery. ` +
        `Supported providers: ${available.join(', ')}`,
    );
  }

  // Distinguish "modelType omitted" (provider default) from an explicit value.
  const modelTypeKey = 'modelType' in config ? String(config.modelType) : 'default';
  const cacheKey = `${provider}:${modelTypeKey}:${config.apiKey ?? ''}:${config.baseUrl ?? ''}`;
  const cached = modelCache.get(cacheKey);
  if (cached) return cached;

  const models = await discovery(config);
  modelCache.set(cacheKey, models);
  return models;
}
