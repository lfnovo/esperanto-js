/** Tests for the OpenAI-compatible embedding provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { OpenAICompatibleEmbeddingModel } from '../../../src/providers/embedding/openai-compatible.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = [
  'OPENAI_COMPATIBLE_BASE_URL_EMBEDDING',
  'OPENAI_COMPATIBLE_BASE_URL',
  'OPENAI_COMPATIBLE_API_KEY_EMBEDDING',
  'OPENAI_COMPATIBLE_API_KEY',
];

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

const embeddingResponse = {
  object: 'list',
  data: [
    { object: 'embedding', index: 0, embedding: [0.1, 0.2, 0.3, 0.4, 0.5] },
    { object: 'embedding', index: 1, embedding: [0.6, 0.7, 0.8, 0.9, 1.0] },
  ],
  model: 'nomic-embed-text',
  usage: { prompt_tokens: 10, total_tokens: 10 },
};

function makeModel(): OpenAICompatibleEmbeddingModel {
  return new OpenAICompatibleEmbeddingModel('nomic-embed-text', {
    apiKey: 'test-key',
    baseUrl: 'http://localhost:1234/v1',
  });
}

describe('OpenAICompatibleEmbeddingModel', () => {
  test('initialization with config', () => {
    const model = makeModel();
    expect(model.provider).toBe('openai-compatible');
    expect(model.getModelName()).toBe('nomic-embed-text');
    expect(model.baseUrl).toBe('http://localhost:1234/v1');
    expect(model.apiKey).toBe('test-key');
  });

  test('initialization with generic env vars', () => {
    process.env.OPENAI_COMPATIBLE_BASE_URL = 'http://localhost:1235/v1';
    process.env.OPENAI_COMPATIBLE_API_KEY = 'env-key';
    const model = new OpenAICompatibleEmbeddingModel('test-model');
    expect(model.baseUrl).toBe('http://localhost:1235/v1');
    expect(model.apiKey).toBe('env-key');
  });

  test('embedding-specific env vars take precedence over generic ones', () => {
    process.env.OPENAI_COMPATIBLE_BASE_URL_EMBEDDING = 'http://embedding-specific:1234';
    process.env.OPENAI_COMPATIBLE_BASE_URL = 'http://generic:5678';
    process.env.OPENAI_COMPATIBLE_API_KEY_EMBEDDING = 'embedding-specific-key';
    process.env.OPENAI_COMPATIBLE_API_KEY = 'generic-key';
    const model = new OpenAICompatibleEmbeddingModel('test-model');
    expect(model.baseUrl).toBe('http://embedding-specific:1234');
    expect(model.apiKey).toBe('embedding-specific-key');
  });

  test('config overrides all env vars', () => {
    process.env.OPENAI_COMPATIBLE_BASE_URL_EMBEDDING = 'http://embedding-env:1234';
    process.env.OPENAI_COMPATIBLE_BASE_URL = 'http://generic-env:5678';
    process.env.OPENAI_COMPATIBLE_API_KEY_EMBEDDING = 'embedding-env-key';
    process.env.OPENAI_COMPATIBLE_API_KEY = 'generic-env-key';
    const model = new OpenAICompatibleEmbeddingModel('test-model', {
      baseUrl: 'http://config:9090',
      apiKey: 'config-key',
    });
    expect(model.baseUrl).toBe('http://config:9090');
    expect(model.apiKey).toBe('config-key');
  });

  test('missing base url throws with both env var names', () => {
    expect(() => new OpenAICompatibleEmbeddingModel('test-model', { apiKey: 'k' })).toThrow(
      /OPENAI_COMPATIBLE_BASE_URL_EMBEDDING.*OPENAI_COMPATIBLE_BASE_URL/s,
    );
  });

  test('trailing slash stripped from base url', () => {
    const model = new OpenAICompatibleEmbeddingModel('test-model', {
      baseUrl: 'http://localhost:1234/v1/',
    });
    expect(model.baseUrl).toBe('http://localhost:1234/v1');
  });

  test('missing api key falls back to "not-required"', () => {
    const model = new OpenAICompatibleEmbeddingModel('test-model', {
      baseUrl: 'http://localhost:1234/v1',
    });
    expect(model.apiKey).toBe('not-required');
  });

  test('default model name', () => {
    const model = new OpenAICompatibleEmbeddingModel(undefined, {
      baseUrl: 'http://localhost:1234/v1',
    });
    expect(model.getModelName()).toBe('text-embedding-3-small');
  });

  test('embed sends OpenAI-format payload with encoding_format', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = makeModel();

    const embeddings = await model.embed(['Hello world', 'How are you?']);

    const request = mock.requests[0]!;
    expect(request.url).toBe('http://localhost:1234/v1/embeddings');
    expect(request.headers.authorization).toBe('Bearer test-key');
    expect(request.headers['content-type']).toBe('application/json');
    const payload = request.json as Record<string, unknown>;
    expect(payload.model).toBe('nomic-embed-text');
    expect(payload.input).toEqual(['Hello world', 'How are you?']);
    expect(payload.encoding_format).toBe('float');
    expect(embeddings).toEqual([
      [0.1, 0.2, 0.3, 0.4, 0.5],
      [0.6, 0.7, 0.8, 0.9, 1.0],
    ]);
  });

  test('embed applies text cleaning', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = makeModel();

    await model.embed(['Hello    world  !', 'This has\n\nnewlines   and    spacing']);

    const payload = mock.requests[0]!.json as { input: string[] };
    expect(payload.input[0]).not.toContain('    ');
    expect(payload.input[1]).not.toContain('\n');
  });

  test('extra config kwargs pass through to payload', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new OpenAICompatibleEmbeddingModel('nomic-embed-text', {
      apiKey: 'test-key',
      baseUrl: 'http://localhost:1234/v1',
      user: 'test-user',
    });

    await model.embed(['Hello world']);

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.user).toBe('test-user');
  });

  test('error handling wraps endpoint errors', async () => {
    mock = mockFetch(() => errorResponse(500, 'Internal server error'));
    const model = makeModel();

    await expect(model.embed(['test'])).rejects.toThrow(
      'OpenAI-compatible embedding endpoint error',
    );
  });

  test('error message parsed from multiple formats', async () => {
    mock = mockFetch(() => jsonResponse({ message: 'Direct message error' }, 400));
    const model = makeModel();

    await expect(model.embed(['test'])).rejects.toThrow('Direct message error');
  });

  test('listModels returns models from /models endpoint', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        object: 'list',
        data: [
          { id: 'nomic-embed-text', object: 'model', owned_by: 'custom' },
          { id: 'text-embedding-3-small', object: 'model', owned_by: 'custom' },
        ],
      }),
    );
    const model = makeModel();

    const models = await model.listModels();

    expect(mock.requests[0]!.url).toBe('http://localhost:1234/v1/models');
    expect(models).toHaveLength(2);
    expect(models[0]!.id).toBe('nomic-embed-text');
    expect(models[0]!.ownedBy).toBe('custom');
  });

  test('listModels falls back to empty list on error', async () => {
    mock = mockFetch(() => {
      throw new Error('Connection error');
    });
    const model = makeModel();

    expect(await model.listModels()).toEqual([]);
  });

  test('embed null embedding raises with index', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        object: 'list',
        data: [
          { object: 'embedding', index: 0, embedding: [0.1, 0.2, 0.3] },
          { object: 'embedding', index: 1, embedding: null },
        ],
      }),
    );
    const model = makeModel();

    await expect(model.embed(['text one', 'text two'])).rejects.toThrow('index 1');
  });

  test('embed null element in vector raises', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        object: 'list',
        data: [{ object: 'embedding', index: 0, embedding: [0.1, null, 0.3] }],
      }),
    );
    const model = makeModel();

    await expect(model.embed(['text one'])).rejects.toThrow('index 0');
  });

  test('embed empty vector raises with index', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        object: 'list',
        data: [
          { object: 'embedding', index: 0, embedding: [0.1, 0.2, 0.3] },
          { object: 'embedding', index: 1, embedding: [] },
        ],
      }),
    );
    const model = makeModel();

    await expect(model.embed(['text one', 'text two'])).rejects.toThrow('index 1');
  });
});
