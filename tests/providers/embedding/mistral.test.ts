/** Tests for the Mistral embedding provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { MistralEmbeddingModel } from '../../../src/providers/embedding/mistral.js';
import { jsonResponse, mockFetch, type FetchMock } from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['MISTRAL_API_KEY'];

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

function embedResponse(texts: string[]) {
  return {
    data: texts.map((_, i) => ({ object: 'embedding', index: i, embedding: [0.1, 0.2, 0.3] })),
    object: 'list',
    usage: { prompt_tokens: 5, total_tokens: 5 },
  };
}

describe('MistralEmbeddingModel', () => {
  test('provider name', () => {
    const model = new MistralEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.provider).toBe('mistral');
  });

  test('initialization with config api key', () => {
    const model = new MistralEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.apiKey).toBe('test-key');
  });

  test('initialization with env var', () => {
    process.env.MISTRAL_API_KEY = 'env-test-key';
    const model = new MistralEmbeddingModel();
    expect(model.apiKey).toBe('env-test-key');
  });

  test('initialization without api key throws', () => {
    expect(() => new MistralEmbeddingModel()).toThrow('Mistral API key not found');
  });

  test('default model name', () => {
    const model = new MistralEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.getModelName()).toBe('mistral-embed');
  });

  test('embed sends payload to fixed endpoint', async () => {
    mock = mockFetch((_, __, request) => {
      const payload = request.json as { input: string[] };
      return jsonResponse(embedResponse(payload.input));
    });
    const model = new MistralEmbeddingModel('mistral-embed', { apiKey: 'test-key' });

    const result = await model.embed(['Hello world']);

    expect(result).toEqual([[0.1, 0.2, 0.3]]);
    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.mistral.ai/v1/embeddings');
    expect(request.headers.authorization).toBe('Bearer test-key');
    const payload = request.json as Record<string, unknown>;
    expect(payload.model).toBe('mistral-embed');
    expect(payload.input).toEqual(['Hello world']);
  });

  test('embed with empty list returns empty result', async () => {
    mock = mockFetch((_, __, request) => {
      const payload = request.json as { input: string[] };
      return jsonResponse(embedResponse(payload.input));
    });
    const model = new MistralEmbeddingModel(undefined, { apiKey: 'test-key' });

    expect(await model.embed([])).toEqual([]);
  });

  test('listModels returns static list', async () => {
    const model = new MistralEmbeddingModel(undefined, { apiKey: 'test-key' });
    const models = await model.listModels();
    expect(models).toEqual([{ id: 'mistral-embed', ownedBy: 'mistralai', contextWindow: null }]);
  });

  test('error handling raises parsed message', async () => {
    mock = mockFetch(() => jsonResponse({ error: { message: 'Unauthorized' } }, 401));
    const model = new MistralEmbeddingModel(undefined, { apiKey: 'bad-key' });

    await expect(model.embed(['test'])).rejects.toThrow('Mistral API error: Unauthorized');
  });

  test('embed null embedding raises with index', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [
          { embedding: [0.1, 0.2, 0.3], index: 0 },
          { embedding: null, index: 1 },
        ],
        object: 'list',
      }),
    );
    const model = new MistralEmbeddingModel(undefined, { apiKey: 'test-key' });

    await expect(model.embed(['text one', 'text two'])).rejects.toThrow('index 1');
  });
});
