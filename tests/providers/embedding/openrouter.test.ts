/** Tests for the OpenRouter embedding provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { OpenRouterEmbeddingModel } from '../../../src/providers/embedding/openrouter.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['OPENROUTER_API_KEY', 'OPENROUTER_BASE_URL'];

let savedEnv: Record<string, string | undefined>;
let mock: FetchMock | null = null;

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  mock?.restore();
  mock = null;
});

const openrouterResponse = {
  data: [{ embedding: [0.1, 0.2, 0.3] }, { embedding: [0.4, 0.5, 0.6] }],
  model: 'openai/text-embedding-3-small',
  usage: { total_tokens: 10 },
};

describe('OpenRouterEmbeddingModel', () => {
  test('initialization with config api key', () => {
    const model = new OpenRouterEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.apiKey).toBe('test-key');
    expect(model.baseUrl).toBe('https://openrouter.ai/api/v1');
  });

  test('initialization with env api key', () => {
    process.env.OPENROUTER_API_KEY = 'env-test-key';
    const model = new OpenRouterEmbeddingModel();
    expect(model.apiKey).toBe('env-test-key');
  });

  test('initialization with custom base url from env', () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    process.env.OPENROUTER_BASE_URL = 'https://custom.openrouter.ai/v1';
    const model = new OpenRouterEmbeddingModel();
    expect(model.baseUrl).toBe('https://custom.openrouter.ai/v1');
  });

  test('initialization with config overrides', () => {
    const model = new OpenRouterEmbeddingModel(undefined, {
      apiKey: 'config-key',
      baseUrl: 'https://custom.api.com/v1',
    });
    expect(model.apiKey).toBe('config-key');
    expect(model.baseUrl).toBe('https://custom.api.com/v1');
  });

  test('initialization without api key throws', () => {
    expect(() => new OpenRouterEmbeddingModel()).toThrow('OpenRouter API key not found');
  });

  test('default model name', () => {
    const model = new OpenRouterEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.getModelName()).toBe('openai/text-embedding-3-small');
  });

  test('custom model name', () => {
    const model = new OpenRouterEmbeddingModel('cohere/embed-english-v3.0', {
      apiKey: 'test-key',
    });
    expect(model.getModelName()).toBe('cohere/embed-english-v3.0');
  });

  test('provider name', () => {
    const model = new OpenRouterEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.provider).toBe('openrouter');
  });

  test('embed sends OpenRouter-specific headers', async () => {
    mock = mockFetch(() => jsonResponse(openrouterResponse));
    const model = new OpenRouterEmbeddingModel('openai/text-embedding-3-small', {
      apiKey: 'test-key',
    });

    const embeddings = await model.embed(['Hello', 'World']);

    expect(embeddings).toEqual([
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ]);
    const request = mock.requests[0]!;
    expect(request.url).toBe('https://openrouter.ai/api/v1/embeddings');
    expect(request.headers.authorization).toBe('Bearer test-key');
    expect(request.headers['http-referer']).toBe('https://github.com/lfnovo/esperanto');
    expect(request.headers['x-title']).toBe('Esperanto');
    const payload = request.json as Record<string, unknown>;
    expect(payload.input).toEqual(['Hello', 'World']);
    expect(payload.model).toBe('openai/text-embedding-3-small');
  });

  test('text cleaning replaces newlines with spaces', async () => {
    mock = mockFetch(() => jsonResponse(openrouterResponse));
    const model = new OpenRouterEmbeddingModel(undefined, { apiKey: 'test-key' });

    await model.embed(['Hello\nWorld', 'Test\nText']);

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.input).toEqual(['Hello World', 'Test Text']);
  });

  test('error handling raises parsed message', async () => {
    mock = mockFetch(() => jsonResponse({ error: { message: 'Invalid API key' } }, 401));
    const model = new OpenRouterEmbeddingModel(undefined, { apiKey: 'bad-key' });

    await expect(model.embed(['test'])).rejects.toThrow(
      'OpenRouter API error: Invalid API key',
    );
  });

  test('error handling for rate limit', async () => {
    mock = mockFetch(() => jsonResponse({ error: { message: 'Rate limit exceeded' } }, 429));
    const model = new OpenRouterEmbeddingModel(undefined, { apiKey: 'test-key' });

    await expect(model.embed(['test'])).rejects.toThrow(
      'OpenRouter API error: Rate limit exceeded',
    );
  });

  test('error handling for non-JSON server error', async () => {
    mock = mockFetch(() => errorResponse(500, 'Internal Server Error'));
    const model = new OpenRouterEmbeddingModel(undefined, { apiKey: 'test-key' });

    await expect(model.embed(['test'])).rejects.toThrow('OpenRouter API error: HTTP 500');
  });

  test('listModels uses dedicated embeddings endpoint', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'openai/text-embedding-3-small', context_length: 8191 },
          { id: 'openai/text-embedding-3-large', context_length: 8191 },
          { id: 'cohere/embed-english-v3.0', context_length: 512 },
          { id: 'voyage/voyage-3-lite', context_length: 32000 },
        ],
      }),
    );
    const model = new OpenRouterEmbeddingModel(undefined, { apiKey: 'test-key' });

    const models = await model.listModels();

    expect(mock.requests[0]!.url).toBe('https://openrouter.ai/api/v1/embeddings/models');
    expect(models).toHaveLength(4);
    expect(models.map((m) => m.id)).toContain('openai/text-embedding-3-small');
    expect(models[0]!.contextWindow).toBe(8191);
  });

  test('listModels extracts ownedBy from model id prefix', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'openai/text-embedding-3-small', context_length: 8191 },
          { id: 'cohere/embed-english-v3.0', context_length: 512 },
        ],
      }),
    );
    const model = new OpenRouterEmbeddingModel(undefined, { apiKey: 'test-key' });

    const models = await model.listModels();

    expect(models[0]!.ownedBy).toBe('openai');
    expect(models[1]!.ownedBy).toBe('cohere');
  });
});
