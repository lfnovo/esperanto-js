/** Static model discovery functions for all providers.
 *
 * These functions list available models from providers without instantiating
 * provider classes. Caching is handled by `getProviderModels` in
 * `model-discovery.ts` — the functions here always hit the network (or return
 * hardcoded catalogs for providers without a models API).
 */

import type { Model, ModelType } from './types/model.js';
import type { ModelDiscoveryConfig } from './model-discovery.js';
import { httpRequest, safeText } from './utils/http.js';
import { getSslVerify } from './utils/ssl.js';
import { getTimeout } from './utils/timeout.js';

/** Perform a discovery HTTP GET with the shared timeout/SSL resolution. */
async function discoveryFetch(
  url: string,
  config: ModelDiscoveryConfig,
  headers: Record<string, string> = {},
): Promise<Response> {
  return httpRequest(
    url,
    {
      timeout: getTimeout(config, 'language'),
      sslVerify: getSslVerify(config),
    },
    { method: 'GET', headers },
  );
}

/** Parse an OpenAI-style error body ({"error": {"message": ...}}). */
async function openAiStyleErrorMessage(response: Response): Promise<string> {
  const text = await safeText(response);
  try {
    const errorData = JSON.parse(text) as { error?: { message?: string } };
    const message = errorData?.error?.message;
    if (message) return message;
  } catch {
    // fall through
  }
  return text ? `HTTP ${response.status}: ${text}` : `HTTP ${response.status}`;
}

/** Parse a body whose error message lives at the top level ({"message": ...}). */
async function messageErrorMessage(response: Response): Promise<string> {
  const text = await safeText(response);
  try {
    const errorData = JSON.parse(text) as { message?: string };
    const message = errorData?.message;
    if (message) return message;
  } catch {
    // fall through
  }
  return text ? `HTTP ${response.status}: ${text}` : `HTTP ${response.status}`;
}

/** Whether the error was thrown by discovery itself (API error) vs the network. */
function isDiscoveryError(e: unknown, prefix: string): e is Error {
  return e instanceof Error && e.message.startsWith(prefix);
}

/** Get available models from OpenAI. */
export async function getOpenAIModels(config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  const apiKey = config.apiKey ?? process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'OpenAI API key not found. Provide apiKey or set OPENAI_API_KEY environment variable.',
    );
  }

  const baseUrl = config.baseUrl ?? process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1';
  // Match the Python default: filter to language models unless modelType is
  // explicitly provided (pass null to list all models).
  const modelType = 'modelType' in config ? (config.modelType ?? null) : 'language';

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  if (typeof config.organization === 'string' && config.organization) {
    headers['OpenAI-Organization'] = config.organization;
  }

  try {
    const response = await discoveryFetch(`${baseUrl}/models`, config, headers);

    if (response.status >= 400) {
      throw new Error(`OpenAI API error: ${await openAiStyleErrorMessage(response)}`);
    }

    const modelsData = (await response.json()) as {
      data: Array<{ id: string; owned_by?: string; context_window?: number | null }>;
    };

    const allModels: Model[] = [];
    for (const model of modelsData.data) {
      const modelId = model.id;

      let include = false;
      if (modelType === null) {
        include = true;
      } else if (modelType === 'language' && modelId.startsWith('gpt')) {
        include = true;
      } else if (modelType === 'embedding' && modelId.startsWith('text-embedding')) {
        include = true;
      } else if (modelType === 'speech_to_text' && modelId.startsWith('whisper')) {
        include = true;
      } else if (modelType === 'text_to_speech' && modelId.startsWith('tts')) {
        include = true;
      }

      if (include) {
        allModels.push({
          id: modelId,
          ownedBy: model.owned_by ?? 'openai',
          contextWindow: model.context_window ?? null,
        });
      }
    }

    return allModels;
  } catch (e) {
    if (isDiscoveryError(e, 'OpenAI API error')) throw e;
    throw new Error(
      `Failed to fetch OpenAI models: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}

/**
 * Get available models from Anthropic.
 *
 * Anthropic doesn't provide a models API endpoint, so this returns a
 * hardcoded list of known models.
 */
export async function getAnthropicModels(
  _config: ModelDiscoveryConfig = {},
): Promise<Model[]> {
  return [
    { id: 'claude-3-5-sonnet-20241022', ownedBy: 'anthropic', contextWindow: 200000 },
    { id: 'claude-3-5-sonnet-20240620', ownedBy: 'anthropic', contextWindow: 200000 },
    { id: 'claude-3-5-haiku-20241022', ownedBy: 'anthropic', contextWindow: 200000 },
    { id: 'claude-3-opus-20240229', ownedBy: 'anthropic', contextWindow: 200000 },
    { id: 'claude-3-sonnet-20240229', ownedBy: 'anthropic', contextWindow: 200000 },
    { id: 'claude-3-haiku-20240307', ownedBy: 'anthropic', contextWindow: 200000 },
  ];
}

/** Get available models from Google Gemini. */
export async function getGoogleModels(config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  const apiKey = config.apiKey ?? process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Google API key not found. Provide apiKey or set GOOGLE_API_KEY environment variable.',
    );
  }

  const baseUrl = config.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta';

  try {
    const response = await discoveryFetch(
      `${baseUrl}/models?key=${encodeURIComponent(apiKey)}`,
      config,
    );

    if (response.status >= 400) {
      throw new Error(`Google API error: ${await openAiStyleErrorMessage(response)}`);
    }

    const modelsData = (await response.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
        inputTokenLimit?: number | null;
      }>;
    };

    const allModels: Model[] = [];
    for (const model of modelsData.models ?? []) {
      const modelName = model.name ?? '';
      // Google returns models with a "name" like "models/gemini-1.5-pro"
      const modelId = modelName.includes('/')
        ? (modelName.split('/').pop() as string)
        : modelName;

      // Only include generative models (skip embedding models here)
      if (modelId && (model.supportedGenerationMethods ?? []).includes('generateContent')) {
        allModels.push({
          id: modelId,
          ownedBy: 'google',
          contextWindow: model.inputTokenLimit ?? null,
        });
      }
    }

    return allModels;
  } catch (e) {
    if (isDiscoveryError(e, 'Google API error')) throw e;
    throw new Error(
      `Failed to fetch Google models: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}

interface OpenAiStyleListOptions {
  provider: string;
  envVar: string;
  defaultBaseUrl: string;
  defaultOwnedBy: string;
  contextWindowField?: string;
  errorLabel: string;
  errorParser?: (response: Response) => Promise<string>;
}

/** Shared implementation for OpenAI-style `GET {base}/models` endpoints. */
async function getOpenAiStyleModels(
  config: ModelDiscoveryConfig,
  options: OpenAiStyleListOptions,
): Promise<Model[]> {
  const apiKey = config.apiKey ?? process.env[options.envVar];
  if (!apiKey) {
    throw new Error(
      `${options.provider} API key not found. Provide apiKey or set ${options.envVar} environment variable.`,
    );
  }

  const baseUrl = config.baseUrl ?? options.defaultBaseUrl;
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };

  try {
    const response = await discoveryFetch(`${baseUrl}/models`, config, headers);

    if (response.status >= 400) {
      const parser = options.errorParser ?? openAiStyleErrorMessage;
      throw new Error(`${options.errorLabel} API error: ${await parser(response)}`);
    }

    const modelsData = (await response.json()) as {
      data?: Array<Record<string, unknown>>;
    };

    const contextField = options.contextWindowField ?? 'context_window';
    return (modelsData.data ?? []).map((model) => ({
      id: model.id as string,
      ownedBy: (model.owned_by as string | undefined) ?? options.defaultOwnedBy,
      contextWindow: (model[contextField] as number | undefined) ?? null,
    }));
  } catch (e) {
    if (isDiscoveryError(e, `${options.errorLabel} API error`)) throw e;
    throw new Error(
      `Failed to fetch ${options.errorLabel} models: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}

/** Get available models from Mistral AI. */
export async function getMistralModels(config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  return getOpenAiStyleModels(config, {
    provider: 'Mistral',
    envVar: 'MISTRAL_API_KEY',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    defaultOwnedBy: 'mistral',
    contextWindowField: 'max_context_length',
    errorLabel: 'Mistral',
    errorParser: messageErrorMessage,
  });
}

/** Get available models from Groq. */
export async function getGroqModels(config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  return getOpenAiStyleModels(config, {
    provider: 'Groq',
    envVar: 'GROQ_API_KEY',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultOwnedBy: 'groq',
    errorLabel: 'Groq',
  });
}

/** Get available models from DeepSeek. */
export async function getDeepSeekModels(config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  return getOpenAiStyleModels(config, {
    provider: 'DeepSeek',
    envVar: 'DEEPSEEK_API_KEY',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultOwnedBy: 'deepseek',
    errorLabel: 'DeepSeek',
  });
}

/** Get available models from xAI. */
export async function getXaiModels(config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  return getOpenAiStyleModels(config, {
    provider: 'xAI',
    envVar: 'XAI_API_KEY',
    defaultBaseUrl: 'https://api.x.ai/v1',
    defaultOwnedBy: 'xai',
    errorLabel: 'xAI',
  });
}

/** Get available models from Ollama. */
export async function getOllamaModels(config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  const baseUrl = config.baseUrl ?? process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';

  try {
    const response = await discoveryFetch(`${baseUrl}/api/tags`, config);

    if (response.status >= 400) {
      throw new Error(`Ollama API error: HTTP ${response.status}`);
    }

    const modelsData = (await response.json()) as {
      models?: Array<{ name: string }>;
    };

    return (modelsData.models ?? []).map((model) => ({
      id: model.name,
      ownedBy: 'ollama',
      contextWindow: null, // Ollama doesn't provide this in the API
    }));
  } catch (e) {
    if (isDiscoveryError(e, 'Ollama API error')) throw e;
    throw new Error(
      `Failed to fetch Ollama models: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}

/** Get available models from OpenRouter (API key is optional for listing). */
export async function getOpenRouterModels(
  config: ModelDiscoveryConfig = {},
): Promise<Model[]> {
  const apiKey = config.apiKey ?? process.env.OPENROUTER_API_KEY;
  const baseUrl = config.baseUrl ?? 'https://openrouter.ai/api/v1';

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  try {
    const response = await discoveryFetch(`${baseUrl}/models`, config, headers);

    if (response.status >= 400) {
      throw new Error(`OpenRouter API error: ${await openAiStyleErrorMessage(response)}`);
    }

    const modelsData = (await response.json()) as {
      data?: Array<{ id: string; owned_by?: string; context_length?: number | null }>;
    };

    return (modelsData.data ?? []).map((model) => ({
      id: model.id,
      ownedBy: model.owned_by ?? 'openrouter',
      contextWindow: model.context_length ?? null,
    }));
  } catch (e) {
    if (isDiscoveryError(e, 'OpenRouter API error')) throw e;
    throw new Error(
      `Failed to fetch OpenRouter models: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}

/**
 * Get available models from Jina AI. Jina doesn't provide a models API
 * endpoint, so this returns a hardcoded list of known models.
 */
export async function getJinaModels(_config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  return [
    // Embedding models
    { id: 'jina-embeddings-v4', ownedBy: 'jina', contextWindow: 8192 },
    { id: 'jina-embeddings-v3', ownedBy: 'jina', contextWindow: 8192 },
    { id: 'jina-embeddings-v2-base-en', ownedBy: 'jina', contextWindow: 8192 },
    { id: 'jina-embeddings-v2-base-de', ownedBy: 'jina', contextWindow: 8192 },
    { id: 'jina-embeddings-v2-base-zh', ownedBy: 'jina', contextWindow: 8192 },
    { id: 'jina-embeddings-v2-base-code', ownedBy: 'jina', contextWindow: 8192 },
    // Reranker models
    { id: 'jina-reranker-v2-base-multilingual', ownedBy: 'jina', contextWindow: 1024 },
    { id: 'jina-reranker-v1-base-en', ownedBy: 'jina', contextWindow: 512 },
    { id: 'jina-reranker-v1-turbo-en', ownedBy: 'jina', contextWindow: 512 },
    { id: 'jina-reranker-v1-tiny-en', ownedBy: 'jina', contextWindow: 512 },
    { id: 'jina-colbert-v2', ownedBy: 'jina', contextWindow: 8192 },
  ];
}

/**
 * Get available models from Voyage AI. Voyage doesn't provide a models API
 * endpoint, so this returns a hardcoded list of known models.
 */
export async function getVoyageModels(_config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  return [
    // Embedding models
    { id: 'voyage-3', ownedBy: 'voyage', contextWindow: 32000 },
    { id: 'voyage-3-lite', ownedBy: 'voyage', contextWindow: 32000 },
    { id: 'voyage-finance-2', ownedBy: 'voyage', contextWindow: 32000 },
    { id: 'voyage-multilingual-2', ownedBy: 'voyage', contextWindow: 32000 },
    { id: 'voyage-law-2', ownedBy: 'voyage', contextWindow: 16000 },
    { id: 'voyage-code-2', ownedBy: 'voyage', contextWindow: 16000 },
    { id: 'voyage-2', ownedBy: 'voyage', contextWindow: 16000 },
    { id: 'voyage-large-2', ownedBy: 'voyage', contextWindow: 16000 },
    { id: 'voyage-large-2-instruct', ownedBy: 'voyage', contextWindow: 16000 },
    // Reranker models
    { id: 'rerank-2', ownedBy: 'voyage', contextWindow: 8000 },
    { id: 'rerank-2-lite', ownedBy: 'voyage', contextWindow: 8000 },
    { id: 'rerank-1', ownedBy: 'voyage', contextWindow: 8000 },
  ];
}

/**
 * Get available models from Google Vertex AI. Vertex AI uses the same models
 * as Google Gemini but accessed through a different endpoint; this returns a
 * hardcoded list.
 */
export async function getVertexModels(_config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  return [
    { id: 'gemini-1.5-pro', ownedBy: 'google', contextWindow: 2097152 },
    { id: 'gemini-1.5-flash', ownedBy: 'google', contextWindow: 1048576 },
    { id: 'gemini-1.0-pro', ownedBy: 'google', contextWindow: 32760 },
    { id: 'gemini-pro', ownedBy: 'google', contextWindow: 32760 },
    { id: 'text-embedding-004', ownedBy: 'google', contextWindow: 2048 },
    { id: 'text-multilingual-embedding-002', ownedBy: 'google', contextWindow: 2048 },
  ];
}

/**
 * Get available models from Perplexity. Perplexity doesn't provide a models
 * API endpoint, so this returns a hardcoded list of known models.
 */
export async function getPerplexityModels(
  _config: ModelDiscoveryConfig = {},
): Promise<Model[]> {
  return [
    { id: 'llama-3.1-sonar-small-128k-online', ownedBy: 'perplexity', contextWindow: 127072 },
    { id: 'llama-3.1-sonar-large-128k-online', ownedBy: 'perplexity', contextWindow: 127072 },
    { id: 'llama-3.1-sonar-huge-128k-online', ownedBy: 'perplexity', contextWindow: 127072 },
    { id: 'llama-3.1-sonar-small-128k-chat', ownedBy: 'perplexity', contextWindow: 131072 },
    { id: 'llama-3.1-sonar-large-128k-chat', ownedBy: 'perplexity', contextWindow: 131072 },
    { id: 'llama-3.1-8b-instruct', ownedBy: 'perplexity', contextWindow: 131072 },
    { id: 'llama-3.1-70b-instruct', ownedBy: 'perplexity', contextWindow: 131072 },
  ];
}

/**
 * Get available models from Azure OpenAI. Azure uses deployments, not a
 * models API, so this returns an empty list.
 */
export async function getAzureModels(_config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  return [];
}

/** Get available models from OpenAI-compatible endpoints (LM Studio, vLLM, ...). */
export async function getOpenAICompatibleModels(
  config: ModelDiscoveryConfig = {},
): Promise<Model[]> {
  if (!config.baseUrl) {
    throw new Error(
      'baseUrl is required for OpenAI-compatible model discovery. ' +
        'Provide the base URL of your OpenAI-compatible endpoint ' +
        "(e.g., 'http://localhost:1234/v1' for LM Studio).",
    );
  }

  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  const modelType = config.modelType ?? null;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

  try {
    const response = await discoveryFetch(`${baseUrl}/models`, config, headers);

    if (response.status >= 400) {
      throw new Error(
        `OpenAI-compatible API error: ${await openAiStyleErrorMessage(response)}`,
      );
    }

    const modelsData = (await response.json()) as {
      data?: Array<{ id?: string; owned_by?: string; context_window?: number | null }>;
    };

    const allModels: Model[] = [];
    for (const model of modelsData.data ?? []) {
      const modelId = model.id ?? '';
      const lowered = modelId.toLowerCase();

      // Optional type filtering (if provided)
      if (modelType !== null) {
        let include = false;
        if (
          modelType === 'language' &&
          (lowered.includes('gpt') || lowered.includes('chat') || lowered.includes('instruct'))
        ) {
          include = true;
        } else if (modelType === 'embedding' && lowered.includes('embedding')) {
          include = true;
        } else if (modelType === 'speech_to_text' && lowered.includes('whisper')) {
          include = true;
        } else if (modelType === 'text_to_speech' && lowered.includes('tts')) {
          include = true;
        }

        if (!include) continue;
      }

      allModels.push({
        id: modelId,
        ownedBy: model.owned_by ?? 'unknown',
        contextWindow: model.context_window ?? null,
      });
    }

    return allModels;
  } catch (e) {
    if (isDiscoveryError(e, 'OpenAI-compatible API error')) throw e;
    throw new Error(
      `Failed to fetch OpenAI-compatible models: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}

/**
 * Get available local Transformers models. The Python provider scans a local
 * cache directory; the TS port has no local transformers support, so this
 * returns an empty list (matching the Python placeholder behavior).
 */
export async function getTransformersModels(
  _config: ModelDiscoveryConfig = {},
): Promise<Model[]> {
  return [];
}

/**
 * Deepgram Aura voice catalog. Deepgram does not expose a /models endpoint
 * for the Aura voice family; each voice id is also a model id.
 */
const DEEPGRAM_VOICE_IDS = [
  // Aura-2 English voices
  'aura-2-thalia-en', 'aura-2-andromeda-en', 'aura-2-helena-en', 'aura-2-apollo-en',
  'aura-2-arcas-en', 'aura-2-aries-en', 'aura-2-amalthea-en', 'aura-2-asteria-en',
  'aura-2-athena-en', 'aura-2-atlas-en', 'aura-2-aurora-en', 'aura-2-callista-en',
  'aura-2-cora-en', 'aura-2-cordelia-en', 'aura-2-delia-en', 'aura-2-draco-en',
  'aura-2-electra-en', 'aura-2-harmonia-en', 'aura-2-hera-en', 'aura-2-hermes-en',
  'aura-2-hyperion-en', 'aura-2-iris-en', 'aura-2-janus-en', 'aura-2-juno-en',
  'aura-2-jupiter-en', 'aura-2-luna-en', 'aura-2-mars-en', 'aura-2-minerva-en',
  'aura-2-neptune-en', 'aura-2-odysseus-en', 'aura-2-ophelia-en', 'aura-2-orion-en',
  'aura-2-orpheus-en', 'aura-2-pandora-en', 'aura-2-phoebe-en', 'aura-2-pluto-en',
  'aura-2-saturn-en', 'aura-2-selene-en', 'aura-2-theia-en', 'aura-2-vesta-en',
  'aura-2-zeus-en',
  // Aura-2 Spanish voices
  'aura-2-celeste-es', 'aura-2-estrella-es', 'aura-2-nestor-es', 'aura-2-sirio-es',
  'aura-2-carina-es', 'aura-2-alvaro-es', 'aura-2-diana-es', 'aura-2-aquila-es',
  'aura-2-selena-es', 'aura-2-javier-es', 'aura-2-agustina-es', 'aura-2-antonia-es',
  'aura-2-gloria-es', 'aura-2-luciano-es', 'aura-2-olivia-es', 'aura-2-silvia-es',
  'aura-2-valerio-es',
  // Aura-2 French voices
  'aura-2-agathe-fr', 'aura-2-hector-fr',
  // Aura-2 German voices
  'aura-2-julius-de', 'aura-2-viktoria-de', 'aura-2-elara-de', 'aura-2-aurelia-de',
  'aura-2-lara-de', 'aura-2-fabian-de', 'aura-2-kara-de',
  // Aura-2 Italian voices
  'aura-2-livia-it', 'aura-2-dionisio-it', 'aura-2-melia-it', 'aura-2-elio-it',
  'aura-2-flavio-it', 'aura-2-maia-it', 'aura-2-cinzia-it', 'aura-2-cesare-it',
  'aura-2-perseo-it', 'aura-2-demetra-it',
  // Aura-2 Japanese voices
  'aura-2-fujin-ja', 'aura-2-izanami-ja', 'aura-2-uzume-ja', 'aura-2-ebisu-ja',
  'aura-2-ama-ja',
  // Aura-2 Dutch voices
  'aura-2-rhea-nl', 'aura-2-sander-nl', 'aura-2-beatrix-nl', 'aura-2-daphne-nl',
  'aura-2-cornelia-nl', 'aura-2-hestia-nl', 'aura-2-lars-nl', 'aura-2-roman-nl',
  'aura-2-leda-nl',
  // Aura-1 English voices
  'aura-asteria-en', 'aura-luna-en', 'aura-stella-en', 'aura-athena-en',
  'aura-hera-en', 'aura-orion-en', 'aura-arcas-en', 'aura-perseus-en',
  'aura-angus-en', 'aura-orpheus-en', 'aura-helios-en', 'aura-zeus-en',
] as const;

/**
 * Get available models from Deepgram TTS. Deepgram does not expose a /models
 * endpoint for the Aura voice family, so this returns the static catalog.
 */
export async function getDeepgramModels(
  _config: ModelDiscoveryConfig = {},
): Promise<Model[]> {
  return DEEPGRAM_VOICE_IDS.map((voiceId) => ({
    id: voiceId,
    ownedBy: 'deepgram',
    contextWindow: null,
  }));
}

/**
 * Get available models from Cohere. Covers all Cohere capabilities (chat,
 * embed, rerank) via the /v1/models endpoint. The `endpoints` array on each
 * model is used to tag its Esperanto type.
 */
export async function getCohereModels(config: ModelDiscoveryConfig = {}): Promise<Model[]> {
  const apiKey = config.apiKey ?? process.env.COHERE_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Cohere API key not found. Provide apiKey or set COHERE_API_KEY environment variable.',
    );
  }

  const baseUrl = (config.baseUrl ?? 'https://api.cohere.com').replace(/\/+$/, '');
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };

  // Map a Cohere model's supported endpoints to an Esperanto model type.
  const endpointToType: Record<string, ModelType> = {
    chat: 'language',
    embed: 'embedding',
    rerank: 'reranker',
    generate: 'language',
    classify: 'language',
  };

  try {
    const allModels: Model[] = [];
    let pageToken: string | null = null;

    // Cohere paginates /v1/models via next_page_token; follow every page.
    for (;;) {
      const params = new URLSearchParams({ page_size: '1000' });
      if (pageToken) params.set('page_token', pageToken);

      const response = await discoveryFetch(
        `${baseUrl}/v1/models?${params.toString()}`,
        config,
        headers,
      );

      if (response.status >= 400) {
        throw new Error(`Cohere API error: ${await messageErrorMessage(response)}`);
      }

      const modelsData = (await response.json()) as {
        models?: Array<{
          name?: string;
          endpoints?: string[];
          context_length?: number | null;
        }>;
        next_page_token?: string | null;
      };

      for (const model of modelsData.models ?? []) {
        const modelId = model.name;
        if (!modelId) continue;

        let modelType: ModelType | null = null;
        for (const endpoint of model.endpoints ?? []) {
          const mapped = endpointToType[endpoint];
          if (mapped) {
            modelType = mapped;
            break;
          }
        }

        allModels.push({
          id: modelId,
          ownedBy: 'cohere',
          contextWindow: model.context_length ?? null,
          type: modelType,
        });
      }

      pageToken = modelsData.next_page_token ?? null;
      if (!pageToken) break;
    }

    return allModels;
  } catch (e) {
    if (isDiscoveryError(e, 'Cohere API error')) throw e;
    throw new Error(
      `Failed to fetch Cohere models: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
}
