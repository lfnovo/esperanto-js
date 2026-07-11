/** Tests for the Voyage AI embedding provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { VoyageEmbeddingModel } from '../../../src/providers/embedding/voyage.js';
import { jsonResponse, mockFetch, type FetchMock } from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['VOYAGE_API_KEY'];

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

const voyageResponse = {
  data: [{ embedding: [0.1, 0.2, 0.3] }, { embedding: [0.4, 0.5, 0.6] }],
  model: 'voyage-3-large',
  usage: { total_tokens: 10 },
};

describe('VoyageEmbeddingModel', () => {
  test('initialization with config api key', () => {
    const model = new VoyageEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.apiKey).toBe('test-key');
  });

  test('initialization with env api key', () => {
    process.env.VOYAGE_API_KEY = 'env-key';
    const model = new VoyageEmbeddingModel();
    expect(model.apiKey).toBe('env-key');
  });

  test('initialization without api key throws', () => {
    expect(() => new VoyageEmbeddingModel()).toThrow('Voyage API key not found');
  });

  test('default model name', () => {
    const model = new VoyageEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.getModelName()).toBe('voyage-3-large');
  });

  test('provider name', () => {
    const model = new VoyageEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.provider).toBe('voyage');
  });

  test('listModels returns static list', async () => {
    const model = new VoyageEmbeddingModel(undefined, { apiKey: 'test-key' });
    const models = await model.listModels();
    expect(models).toHaveLength(7);
    const ids = models.map((m) => m.id);
    expect(ids).toContain('voyage-3-large');
    expect(ids).toContain('voyage-code-3');
  });

  test('embed sends payload and auth headers, decodes embeddings', async () => {
    mock = mockFetch(() => jsonResponse(voyageResponse));
    const model = new VoyageEmbeddingModel('voyage-3-large', { apiKey: 'test-key' });

    const embeddings = await model.embed(['Hello', 'World']);

    expect(embeddings).toEqual([
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ]);
    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.voyageai.com/v1/embeddings');
    expect(request.headers.authorization).toBe('Bearer test-key');
    const payload = request.json as Record<string, unknown>;
    expect(payload.input).toEqual(['Hello', 'World']);
    expect(payload.model).toBe('voyage-3-large');
  });

  test('text cleaning replaces newlines with spaces', async () => {
    mock = mockFetch(() => jsonResponse(voyageResponse));
    const model = new VoyageEmbeddingModel(undefined, { apiKey: 'test-key' });

    await model.embed(['Hello\nWorld', 'Test\nText']);

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.input).toEqual(['Hello World', 'Test Text']);
  });

  test('error handling raises parsed message', async () => {
    mock = mockFetch(() => jsonResponse({ error: { message: 'Invalid API key' } }, 401));
    const model = new VoyageEmbeddingModel(undefined, { apiKey: 'bad-key' });

    await expect(model.embed(['test'])).rejects.toThrow('Voyage API error: Invalid API key');
  });

  test('embed null embedding raises with index', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [{ embedding: [0.1, 0.2, 0.3] }, { embedding: null }],
        model: 'voyage-3-large',
      }),
    );
    const model = new VoyageEmbeddingModel(undefined, { apiKey: 'test-key' });

    await expect(model.embed(['text one', 'text two'])).rejects.toThrow('index 1');
  });
});
