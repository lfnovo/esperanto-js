/** Factory for creating AI service instances. */

import type { Model } from './types/model.js';
import type { LanguageModel, LanguageModelConfig } from './providers/llm/base.js';
import type { EmbeddingModel, EmbeddingModelConfig } from './providers/embedding/base.js';
import type { RerankerModel, RerankerModelConfig } from './providers/reranker/base.js';
import type { SpeechToTextModel, SpeechToTextConfig } from './providers/stt/base.js';
import type { TextToSpeechModel, TextToSpeechConfig } from './providers/tts/base.js';
import { languageProviders } from './providers/llm/registry.js';
import { embeddingProviders } from './providers/embedding/registry.js';
import { speechToTextProviders } from './providers/stt/registry.js';
import { textToSpeechProviders } from './providers/tts/registry.js';
import { rerankerProviders } from './providers/reranker/registry.js';
import {
  getAllProfileNames,
  getProfile,
  registerProfile,
  type OpenAICompatibleProfile,
} from './providers/llm/profiles.js';
import { OpenAICompatibleLanguageModel } from './providers/llm/openai-compatible.js';
import {
  getProviderModels as discoverProviderModels,
  type ModelDiscoveryConfig,
} from './model-discovery.js';

function normalizeProviderName(provider: string): string {
  return provider.toLowerCase().replace(/_/g, '-');
}

function resolveProvider<T>(
  registry: Record<string, T>,
  serviceType: string,
  provider: string,
  extraNames: Iterable<string> = [],
): T {
  const normalized = normalizeProviderName(provider);
  const found = registry[normalized];
  if (!found) {
    const supported = [...new Set([...Object.keys(registry), ...extraNames])].sort();
    throw new Error(
      `Provider '${normalized}' not supported for ${serviceType}. ` +
        `Supported providers: ${supported.join(', ')}`,
    );
  }
  return found;
}

/** Factory class for creating AI service instances. */
export class AIFactory {
  /** Available provider names for each model type. */
  static getAvailableProviders(): Record<string, string[]> {
    return {
      language: [
        ...new Set([...Object.keys(languageProviders), ...getAllProfileNames()]),
      ].sort(),
      embedding: Object.keys(embeddingProviders),
      speech_to_text: Object.keys(speechToTextProviders),
      text_to_speech: Object.keys(textToSpeechProviders),
      reranker: Object.keys(rerankerProviders),
    };
  }

  /**
   * Register an OpenAI-compatible provider profile. Once registered, the
   * profile's name can be used as the provider argument in createLanguage().
   */
  static registerOpenAICompatibleProfile(profile: OpenAICompatibleProfile): void {
    registerProfile(profile);
  }

  /**
   * Get available models from a provider without creating an instance.
   * Results are cached for 1 hour.
   */
  static async getProviderModels(
    provider: string,
    config: ModelDiscoveryConfig = {},
  ): Promise<Model[]> {
    return discoverProviderModels(normalizeProviderName(provider), config);
  }

  /** Create a language model instance. */
  static createLanguage(
    provider: string,
    modelName: string,
    config: LanguageModelConfig = {},
  ): LanguageModel {
    const normalized = normalizeProviderName(provider);
    const profile = getProfile(normalized);
    if (profile) {
      return new OpenAICompatibleLanguageModel(modelName, {
        ...config,
        profileName: normalized,
      });
    }
    const ProviderClass = resolveProvider(
      languageProviders,
      'language',
      normalized,
      getAllProfileNames(),
    );
    return new ProviderClass(modelName, config);
  }

  /** Create an embedding model instance. */
  static createEmbedding(
    provider: string,
    modelName: string,
    config: EmbeddingModelConfig = {},
  ): EmbeddingModel {
    const ProviderClass = resolveProvider(embeddingProviders, 'embedding', provider);
    return new ProviderClass(modelName, config);
  }

  /** Create a reranker model instance. */
  static createReranker(
    provider: string,
    modelName?: string,
    config: RerankerModelConfig = {},
  ): RerankerModel {
    const ProviderClass = resolveProvider(rerankerProviders, 'reranker', provider);
    return new ProviderClass(modelName, config);
  }

  /** Create a speech-to-text model instance. */
  static createSpeechToText(
    provider: string,
    modelName?: string,
    config: SpeechToTextConfig = {},
  ): SpeechToTextModel {
    const ProviderClass = resolveProvider(
      speechToTextProviders,
      'speech_to_text',
      provider,
    );
    return new ProviderClass(modelName, config);
  }

  /** Create a text-to-speech model instance. */
  static createTextToSpeech(
    provider: string,
    modelName?: string,
    config: TextToSpeechConfig = {},
  ): TextToSpeechModel {
    const ProviderClass = resolveProvider(
      textToSpeechProviders,
      'text_to_speech',
      provider,
    );
    return new ProviderClass(modelName, config);
  }
}
