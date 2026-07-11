/**
 * Esperanto: a unified interface for AI model providers.
 *
 * This module exports all public components of the library.
 */

// Factory (primary interface)
export { AIFactory } from './factory.js';

// Shared types
export * from './types/index.js';

// Base classes
export { LanguageModel } from './providers/llm/base.js';
export type { ChatCompleteOptions, LanguageModelConfig } from './providers/llm/base.js';
export { EmbeddingModel } from './providers/embedding/base.js';
export type { EmbeddingModelConfig } from './providers/embedding/base.js';
export { RerankerModel } from './providers/reranker/base.js';
export type { RerankerModelConfig, RerankOptions } from './providers/reranker/base.js';
export { SpeechToTextModel } from './providers/stt/base.js';
export type {
  AudioInput,
  SpeechToTextConfig,
  TranscribeOptions,
} from './providers/stt/base.js';
export { TextToSpeechModel } from './providers/tts/base.js';
export type {
  GenerateSpeechOptions,
  TextToSpeechConfig,
} from './providers/tts/base.js';

// Profiles
export {
  getAllProfileNames,
  getProfile,
  registerProfile,
} from './providers/llm/profiles.js';
export type { OpenAICompatibleProfile } from './providers/llm/profiles.js';

// Model discovery
export { getProviderModels, registerDiscovery } from './model-discovery.js';
export type { ModelDiscoveryConfig } from './model-discovery.js';

// Provider registries (advanced use)
export { languageProviders } from './providers/llm/registry.js';
export { embeddingProviders } from './providers/embedding/registry.js';
export { speechToTextProviders } from './providers/stt/registry.js';
export { textToSpeechProviders } from './providers/tts/registry.js';
export { rerankerProviders } from './providers/reranker/registry.js';

// Provider classes
export { OpenAILanguageModel } from './providers/llm/openai.js';
export { OpenAICompatibleLanguageModel } from './providers/llm/openai-compatible.js';
export { AnthropicLanguageModel } from './providers/llm/anthropic.js';
export { GoogleLanguageModel } from './providers/llm/google.js';
export { GroqLanguageModel } from './providers/llm/groq.js';
export { OllamaLanguageModel } from './providers/llm/ollama.js';
export { OpenRouterLanguageModel } from './providers/llm/openrouter.js';
export { PerplexityLanguageModel } from './providers/llm/perplexity.js';
export { AzureLanguageModel } from './providers/llm/azure.js';
export { MistralLanguageModel } from './providers/llm/mistral.js';
export { VertexLanguageModel } from './providers/llm/vertex.js';
export { CohereLanguageModel } from './providers/llm/cohere.js';

export { OpenAIEmbeddingModel } from './providers/embedding/openai.js';
export { OpenAICompatibleEmbeddingModel } from './providers/embedding/openai-compatible.js';
export { GoogleEmbeddingModel } from './providers/embedding/google.js';
export { OllamaEmbeddingModel } from './providers/embedding/ollama.js';
export { VertexEmbeddingModel } from './providers/embedding/vertex.js';
export { VoyageEmbeddingModel } from './providers/embedding/voyage.js';
export { MistralEmbeddingModel } from './providers/embedding/mistral.js';
export { AzureEmbeddingModel } from './providers/embedding/azure.js';
export { JinaEmbeddingModel } from './providers/embedding/jina.js';
export { OpenRouterEmbeddingModel } from './providers/embedding/openrouter.js';
export { CohereEmbeddingModel } from './providers/embedding/cohere.js';

export { OpenAISpeechToTextModel } from './providers/stt/openai.js';
export { GroqSpeechToTextModel } from './providers/stt/groq.js';
export { ElevenLabsSpeechToTextModel } from './providers/stt/elevenlabs.js';
export { OpenAICompatibleSpeechToTextModel } from './providers/stt/openai-compatible.js';
export { AzureSpeechToTextModel } from './providers/stt/azure.js';
export { GoogleSpeechToTextModel } from './providers/stt/google.js';
export { MistralSpeechToTextModel } from './providers/stt/mistral.js';
export { DeepgramSpeechToTextModel } from './providers/stt/deepgram.js';

export { OpenAITextToSpeechModel } from './providers/tts/openai.js';
export { ElevenLabsTextToSpeechModel } from './providers/tts/elevenlabs.js';
export { GoogleTextToSpeechModel } from './providers/tts/google.js';
export { VertexTextToSpeechModel } from './providers/tts/vertex.js';
export { OpenAICompatibleTextToSpeechModel } from './providers/tts/openai-compatible.js';
export { AzureTextToSpeechModel } from './providers/tts/azure.js';
export { XAITextToSpeechModel } from './providers/tts/xai.js';
export { MistralTextToSpeechModel } from './providers/tts/mistral.js';
export { DeepgramTextToSpeechModel } from './providers/tts/deepgram.js';

export { JinaRerankerModel } from './providers/reranker/jina.js';
export { VoyageRerankerModel } from './providers/reranker/voyage.js';
export { CohereRerankerModel } from './providers/reranker/cohere.js';

// Utilities
export { ModelCache } from './utils/model-cache.js';
export { validateAndDecodeEmbedding } from './utils/embedding.js';
export {
  DEFAULT_TIMEOUTS,
  TIMEOUT_ENV_VARS,
  getTimeout,
  validateTimeout,
} from './utils/timeout.js';
export type { ProviderType } from './utils/timeout.js';
export { getSslVerify } from './utils/ssl.js';
export type { SslVerify } from './utils/ssl.js';
