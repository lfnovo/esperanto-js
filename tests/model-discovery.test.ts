/** Tests for static model discovery. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import {
  PROVIDER_MODELS_REGISTRY,
  getProviderModels,
  modelCache,
  registerDiscovery,
} from '../src/model-discovery.js';
import {
  getAnthropicModels,
  getAzureModels,
  getCohereModels,
  getDeepgramModels,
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
} from '../src/discovery.js';
import {
  mockFetch,
  jsonResponse,
  errorResponse,
  type FetchMock,
} from './helpers/mock-fetch.js';

const ENV_KEYS = [
  'OPENAI_API_KEY',
  'OPENAI_BASE_URL',
  'GOOGLE_API_KEY',
  'GEMINI_API_KEY',
  'COHERE_API_KEY',
  'MISTRAL_API_KEY',
  'GROQ_API_KEY',
  'DEEPSEEK_API_KEY',
  'XAI_API_KEY',
  'OPENROUTER_API_KEY',
  'OLLAMA_BASE_URL',
];

let savedEnv: Record<string, string | undefined>;
let fetchMock: FetchMock | null = null;

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  modelCache.clear();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  fetchMock?.restore();
  fetchMock = null;
});

describe('provider registry', () => {
  test('contains all providers from the Python registry', () => {
    const expectedProviders = [
      'openai',
      'openai-compatible',
      'anthropic',
      'google',
      'vertex',
      'mistral',
      'groq',
      'deepseek',
      'ollama',
      'openrouter',
      'xai',
      'perplexity',
      'jina',
      'voyage',
      'azure',
      'transformers',
      'deepgram',
      'cohere',
    ];

    for (const provider of expectedProviders) {
      expect(PROVIDER_MODELS_REGISTRY).toHaveProperty(provider);
    }
    expect(Object.keys(PROVIDER_MODELS_REGISTRY)).toHaveLength(expectedProviders.length);
  });

  test('all registry entries are functions', () => {
    for (const fn of Object.values(PROVIDER_MODELS_REGISTRY)) {
      expect(typeof fn).toBe('function');
    }
  });

  test('unknown provider raises a helpful error', async () => {
    await expect(getProviderModels('invalid')).rejects.toThrow(
      "Provider 'invalid' not supported for model discovery",
    );
  });

  test('registerDiscovery adds a provider', async () => {
    registerDiscovery('custom-test-provider', async () => [
      { id: 'custom-model', ownedBy: 'custom' },
    ]);
    try {
      const models = await getProviderModels('custom-test-provider');
      expect(models).toEqual([{ id: 'custom-model', ownedBy: 'custom' }]);
    } finally {
      delete PROVIDER_MODELS_REGISTRY['custom-test-provider'];
    }
  });
});

describe('OpenAI discovery', () => {
  test('filters to language models by default', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'gpt-4', owned_by: 'openai' },
          { id: 'gpt-3.5-turbo', owned_by: 'openai' },
          { id: 'text-embedding-3-small', owned_by: 'openai' },
        ],
      }),
    );

    const models = await getOpenAIModels({ apiKey: 'test-key' });

    expect(models).toHaveLength(2);
    expect(models.every((m) => m.id.startsWith('gpt'))).toBe(true);
  });

  test('returns all types when modelType is null', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'gpt-4', owned_by: 'openai' },
          { id: 'text-embedding-3-small', owned_by: 'openai' },
          { id: 'whisper-1', owned_by: 'openai' },
          { id: 'tts-1', owned_by: 'openai' },
        ],
      }),
    );

    const models = await getOpenAIModels({ apiKey: 'test-key', modelType: null });
    expect(models).toHaveLength(4);
  });

  test('filters embedding / stt / tts model types', async () => {
    const data = {
      data: [
        { id: 'gpt-4' },
        { id: 'text-embedding-3-small' },
        { id: 'whisper-1' },
        { id: 'tts-1' },
      ],
    };
    fetchMock = mockFetch(() => jsonResponse(data));

    expect(
      (await getOpenAIModels({ apiKey: 'k', modelType: 'embedding' })).map((m) => m.id),
    ).toEqual(['text-embedding-3-small']);
    expect(
      (await getOpenAIModels({ apiKey: 'k', modelType: 'speech_to_text' })).map((m) => m.id),
    ).toEqual(['whisper-1']);
    expect(
      (await getOpenAIModels({ apiKey: 'k', modelType: 'text_to_speech' })).map((m) => m.id),
    ).toEqual(['tts-1']);
  });

  test('throws when API key is missing', async () => {
    await expect(getOpenAIModels()).rejects.toThrow('OpenAI API key not found');
  });

  test('surfaces API errors', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({ error: { message: 'Invalid API key' } }, 401),
    );
    await expect(getOpenAIModels({ apiKey: 'bad-key' })).rejects.toThrow(
      'OpenAI API error: Invalid API key',
    );
  });

  test('uses API key from environment', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));
    process.env.OPENAI_API_KEY = 'env-key';

    await getOpenAIModels();

    expect(fetchMock.requests[0]!.headers.authorization).toBe('Bearer env-key');
  });

  test('explicit baseUrl param overrides the default', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));

    await getOpenAIModels({ apiKey: 'k', baseUrl: 'https://my-litellm.example.com/v1' });

    expect(fetchMock.requests[0]!.url).toBe('https://my-litellm.example.com/v1/models');
  });

  test('OPENAI_BASE_URL env var is used when no explicit baseUrl given', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));
    process.env.OPENAI_BASE_URL = 'https://env-proxy.example.com/v1';

    await getOpenAIModels({ apiKey: 'k' });

    expect(fetchMock.requests[0]!.url).toBe('https://env-proxy.example.com/v1/models');
  });

  test('explicit baseUrl takes precedence over OPENAI_BASE_URL', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));
    process.env.OPENAI_BASE_URL = 'https://env-proxy.example.com/v1';

    await getOpenAIModels({ apiKey: 'k', baseUrl: 'https://my-litellm.example.com/v1' });

    expect(fetchMock.requests[0]!.url).toBe('https://my-litellm.example.com/v1/models');
  });

  test('sends organization header when configured', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));
    await getOpenAIModels({ apiKey: 'k', organization: 'org-123' });
    expect(fetchMock.requests[0]!.headers['openai-organization']).toBe('org-123');
  });

  test('wraps network errors', async () => {
    fetchMock = mockFetch(() => {
      throw new TypeError('Connection failed');
    });
    await expect(getOpenAIModels({ apiKey: 'k' })).rejects.toThrow(
      'Failed to fetch OpenAI models',
    );
  });
});

describe('Anthropic discovery', () => {
  test('returns hardcoded model list', async () => {
    const models = await getAnthropicModels();
    expect(models.length).toBeGreaterThan(0);
    expect(models.every((m) => m.ownedBy === 'anthropic')).toBe(true);
    expect(models.some((m) => m.id.includes('claude'))).toBe(true);
    expect(models.every((m) => m.contextWindow === 200000)).toBe(true);
  });
});

describe('Google discovery', () => {
  test('parses models and filters to generative ones', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        models: [
          {
            name: 'models/gemini-pro',
            supportedGenerationMethods: ['generateContent'],
            inputTokenLimit: 32760,
          },
          {
            name: 'models/gemini-pro-vision',
            supportedGenerationMethods: ['generateContent'],
          },
          {
            name: 'models/text-embedding-004',
            supportedGenerationMethods: ['embedContent'],
          },
        ],
      }),
    );

    const models = await getGoogleModels({ apiKey: 'test-key' });

    expect(models).toHaveLength(2);
    expect(models[0]).toEqual({ id: 'gemini-pro', ownedBy: 'google', contextWindow: 32760 });
  });

  test('throws when API key is missing', async () => {
    await expect(getGoogleModels()).rejects.toThrow('Google API key not found');
  });

  test('passes API key as query parameter (GOOGLE_API_KEY env)', async () => {
    fetchMock = mockFetch(() => jsonResponse({ models: [] }));
    process.env.GOOGLE_API_KEY = 'env-key';

    await getGoogleModels();

    expect(fetchMock.requests[0]!.url).toContain('key=env-key');
  });

  test('falls back to GEMINI_API_KEY env var', async () => {
    fetchMock = mockFetch(() => jsonResponse({ models: [] }));
    process.env.GEMINI_API_KEY = 'gemini-key';

    await getGoogleModels();

    expect(fetchMock.requests[0]!.url).toContain('key=gemini-key');
  });
});

describe('Cohere discovery', () => {
  test('tags model types from endpoints', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        models: [
          { name: 'command-a-03-2025', endpoints: ['chat'], context_length: 256000 },
          { name: 'embed-v4.0', endpoints: ['embed'] },
          { name: 'rerank-v4.0-pro', endpoints: ['rerank'] },
        ],
      }),
    );

    const models = await getCohereModels({ apiKey: 'test-key' });

    expect(models).toHaveLength(3);
    const byId = Object.fromEntries(models.map((m) => [m.id, m]));
    expect(byId['command-a-03-2025']!.type).toBe('language');
    expect(byId['command-a-03-2025']!.contextWindow).toBe(256000);
    expect(byId['embed-v4.0']!.type).toBe('embedding');
    expect(byId['rerank-v4.0-pro']!.type).toBe('reranker');
  });

  test('throws when API key is missing', async () => {
    await expect(getCohereModels()).rejects.toThrow('Cohere API key not found');
  });

  test('uses COHERE_API_KEY env var', async () => {
    fetchMock = mockFetch(() => jsonResponse({ models: [] }));
    process.env.COHERE_API_KEY = 'env-key';

    await getCohereModels();

    expect(fetchMock.requests[0]!.headers.authorization).toBe('Bearer env-key');
  });

  test('follows pagination via next_page_token', async () => {
    let call = 0;
    fetchMock = mockFetch(() => {
      call += 1;
      if (call === 1) {
        return jsonResponse({
          models: [{ name: 'command-a-03-2025', endpoints: ['chat'] }],
          next_page_token: 'tok2',
        });
      }
      return jsonResponse({ models: [{ name: 'embed-v4.0', endpoints: ['embed'] }] });
    });

    const models = await getCohereModels({ apiKey: 'test-key' });

    expect(fetchMock.requests).toHaveLength(2);
    expect(models.map((m) => m.id).sort()).toEqual(['command-a-03-2025', 'embed-v4.0']);
    expect(fetchMock.requests[1]!.url).toContain('page_token=tok2');
  });

  test('surfaces API errors with top-level message', async () => {
    fetchMock = mockFetch(() => jsonResponse({ message: 'invalid api token' }, 401));
    await expect(getCohereModels({ apiKey: 'bad' })).rejects.toThrow(
      'Cohere API error: invalid api token',
    );
  });
});

describe('OpenAI-compatible discovery', () => {
  test('throws when baseUrl is missing', async () => {
    await expect(getOpenAICompatibleModels()).rejects.toThrow('baseUrl is required');
  });

  test('lists models without type filter', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'local-model-1', owned_by: 'local' },
          { id: 'local-model-2', owned_by: 'local' },
        ],
      }),
    );

    const models = await getOpenAICompatibleModels({ baseUrl: 'http://localhost:1234/v1' });

    expect(models).toHaveLength(2);
    expect(models[0]).toEqual({ id: 'local-model-1', ownedBy: 'local', contextWindow: null });
  });

  test('filters by model type using id keywords', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'llama-chat', owned_by: 'meta' },
          { id: 'text-embedding-local', owned_by: 'local' },
        ],
      }),
    );

    const models = await getOpenAICompatibleModels({
      baseUrl: 'http://localhost:1234/v1',
      modelType: 'language',
    });

    expect(models).toHaveLength(1);
    expect(models[0]!.id).toBe('llama-chat');
  });

  test('includes Authorization header when apiKey given', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));

    await getOpenAICompatibleModels({ baseUrl: 'http://localhost:1234/v1', apiKey: 'k' });

    expect(fetchMock.requests[0]!.headers.authorization).toBe('Bearer k');
  });

  test('strips trailing slash from baseUrl', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));

    await getOpenAICompatibleModels({ baseUrl: 'http://localhost:1234/v1/' });

    expect(fetchMock.requests[0]!.url).toBe('http://localhost:1234/v1/models');
  });
});

describe('OpenAI-style providers', () => {
  test('Mistral maps max_context_length and requires a key', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        data: [{ id: 'mistral-large-latest', owned_by: 'mistral', max_context_length: 128000 }],
      }),
    );

    const models = await getMistralModels({ apiKey: 'k' });
    expect(fetchMock.requests[0]!.url).toBe('https://api.mistral.ai/v1/models');
    expect(models[0]).toEqual({
      id: 'mistral-large-latest',
      ownedBy: 'mistral',
      contextWindow: 128000,
    });

    await expect(getMistralModels()).rejects.toThrow('Mistral API key not found');
  });

  test('Groq hits its models endpoint with auth', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({ data: [{ id: 'llama-3.3-70b', context_window: 131072 }] }),
    );

    const models = await getGroqModels({ apiKey: 'groq-key' });
    expect(fetchMock.requests[0]!.url).toBe('https://api.groq.com/openai/v1/models');
    expect(fetchMock.requests[0]!.headers.authorization).toBe('Bearer groq-key');
    expect(models[0]).toEqual({ id: 'llama-3.3-70b', ownedBy: 'groq', contextWindow: 131072 });
  });

  test('OpenRouter works without an API key and maps context_length', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({ data: [{ id: 'meta/llama-3', context_length: 8192 }] }),
    );

    const models = await getOpenRouterModels();

    expect(fetchMock.requests[0]!.url).toBe('https://openrouter.ai/api/v1/models');
    expect(fetchMock.requests[0]!.headers.authorization).toBeUndefined();
    expect(models[0]).toEqual({ id: 'meta/llama-3', ownedBy: 'openrouter', contextWindow: 8192 });
  });
});

describe('Ollama discovery', () => {
  test('lists models from /api/tags', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({ models: [{ name: 'llama3.2:latest' }, { name: 'qwen3:8b' }] }),
    );

    const models = await getOllamaModels();

    expect(fetchMock.requests[0]!.url).toBe('http://localhost:11434/api/tags');
    expect(models).toEqual([
      { id: 'llama3.2:latest', ownedBy: 'ollama', contextWindow: null },
      { id: 'qwen3:8b', ownedBy: 'ollama', contextWindow: null },
    ]);
  });

  test('respects OLLAMA_BASE_URL env var', async () => {
    fetchMock = mockFetch(() => jsonResponse({ models: [] }));
    process.env.OLLAMA_BASE_URL = 'http://remote:11434';

    await getOllamaModels();

    expect(fetchMock.requests[0]!.url).toBe('http://remote:11434/api/tags');
  });
});

describe('hardcoded catalogs', () => {
  test('Jina returns embedding and reranker models', async () => {
    const models = await getJinaModels();
    const ids = models.map((m) => m.id);
    expect(ids).toContain('jina-embeddings-v3');
    expect(ids).toContain('jina-reranker-v2-base-multilingual');
    expect(models).toHaveLength(11);
  });

  test('Voyage returns embedding and reranker models', async () => {
    const models = await getVoyageModels();
    const ids = models.map((m) => m.id);
    expect(ids).toContain('voyage-3');
    expect(ids).toContain('rerank-2');
    expect(models).toHaveLength(12);
  });

  test('Vertex returns gemini and embedding models', async () => {
    const models = await getVertexModels();
    expect(models).toHaveLength(6);
    expect(models.every((m) => m.ownedBy === 'google')).toBe(true);
  });

  test('Perplexity returns hardcoded models', async () => {
    const models = await getPerplexityModels();
    expect(models).toHaveLength(7);
    expect(models.every((m) => m.ownedBy === 'perplexity')).toBe(true);
  });

  test('Deepgram returns the Aura voice catalog', async () => {
    const models = await getDeepgramModels();
    expect(models).toHaveLength(103);
    expect(models.every((m) => m.ownedBy === 'deepgram')).toBe(true);
    expect(models.map((m) => m.id)).toContain('aura-2-thalia-en');
  });

  test('Azure and Transformers return empty lists', async () => {
    expect(await getAzureModels()).toEqual([]);
    expect(await getTransformersModels()).toEqual([]);
  });
});

describe('getProviderModels caching', () => {
  test('caches results per provider/config', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [{ id: 'gpt-4' }] }));

    const models1 = await getProviderModels('openai', { apiKey: 'test-key' });
    const models2 = await getProviderModels('openai', { apiKey: 'test-key' });

    expect(fetchMock.requests).toHaveLength(1);
    expect(models1).toEqual(models2);
  });

  test('different configs create different cache entries', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));

    await getProviderModels('openai', { apiKey: 'key1' });
    await getProviderModels('openai', { apiKey: 'key2' });

    expect(fetchMock.requests).toHaveLength(2);
  });

  test('clearing the cache forces a refetch', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));

    await getProviderModels('openai', { apiKey: 'test-key' });
    modelCache.clear();
    await getProviderModels('openai', { apiKey: 'test-key' });

    expect(fetchMock.requests).toHaveLength(2);
  });
});
