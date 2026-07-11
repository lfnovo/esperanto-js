/** Tests for the Cohere embedding provider (native v2 API). */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { CohereEmbeddingModel } from '../../../src/providers/embedding/cohere.js';
import { jsonResponse, mockFetch, type FetchMock } from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['COHERE_API_KEY'];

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

function embedResponse(vectors: number[][]) {
  return {
    embeddings: { float: vectors },
    meta: { billed_units: { input_tokens: 10 } },
  };
}

describe('CohereEmbeddingModel', () => {
  test('initialization with api key', () => {
    const model = new CohereEmbeddingModel('embed-v4.0', { apiKey: 'test-key' });
    expect(model.apiKey).toBe('test-key');
    expect(model.provider).toBe('cohere');
    expect(model.baseUrl).toBe('https://api.cohere.com');
    expect(model.inputType).toBe('search_document');
  });

  test('initialization without api key throws', () => {
    expect(() => new CohereEmbeddingModel('embed-v4.0')).toThrow('Cohere API key not found');
  });

  test('initialization with env var', () => {
    process.env.COHERE_API_KEY = 'env-key';
    const model = new CohereEmbeddingModel('embed-v4.0');
    expect(model.apiKey).toBe('env-key');
  });

  test('default model name', () => {
    const model = new CohereEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.getModelName()).toBe('embed-v4.0');
  });

  test('input type from config', () => {
    const model = new CohereEmbeddingModel('embed-v4.0', {
      apiKey: 'test-key',
      inputType: 'search_query',
    });
    expect(model.inputType).toBe('search_query');
  });

  test('payload shape', () => {
    const model = new CohereEmbeddingModel('embed-v4.0', { apiKey: 'test-key' });
    const payload = model.buildPayload(['hello']);
    expect(payload.model).toBe('embed-v4.0');
    expect(payload.texts).toEqual(['hello']);
    expect(payload.input_type).toBe('search_document');
    expect(payload.embedding_types).toEqual(['float']);
  });

  test('output dimensions included in payload when configured', () => {
    const model = new CohereEmbeddingModel('embed-v4.0', {
      apiKey: 'test-key',
      outputDimensions: 512,
    });
    expect(model.buildPayload(['hello']).output_dimension).toBe(512);
  });

  test('embed posts to /v2/embed and parses float embeddings', async () => {
    mock = mockFetch(() =>
      jsonResponse(
        embedResponse([
          [0.1, 0.2, 0.3],
          [0.4, 0.5, 0.6],
        ]),
      ),
    );
    const model = new CohereEmbeddingModel('embed-v4.0', { apiKey: 'test-key' });

    const result = await model.embed(['Hello', 'World']);

    expect(result).toEqual([
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ]);
    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.cohere.com/v2/embed');
    expect(request.headers.authorization).toBe('Bearer test-key');
    const payload = request.json as Record<string, unknown>;
    expect(payload.input_type).toBe('search_document');
    expect(payload.texts).toEqual(['Hello', 'World']);
  });

  test('batching over 96 texts makes multiple requests', async () => {
    const batches = [
      Array.from({ length: 96 }, (_, i) => [i]),
      Array.from({ length: 96 }, (_, i) => [i]),
      Array.from({ length: 8 }, (_, i) => [i]),
    ];
    let call = 0;
    mock = mockFetch(() => jsonResponse(embedResponse(batches[call++] as number[][])));
    const model = new CohereEmbeddingModel('embed-v4.0', { apiKey: 'test-key' });

    const texts = Array.from({ length: 200 }, (_, i) => `t${i}`);
    const result = await model.embed(texts);

    expect(mock.requests).toHaveLength(3);
    expect(result).toHaveLength(200);
    expect((mock.requests[0]!.json as { texts: string[] }).texts).toHaveLength(96);
    expect((mock.requests[2]!.json as { texts: string[] }).texts).toHaveLength(8);
  });

  test('error handling parses message field', async () => {
    mock = mockFetch(() => jsonResponse({ message: 'invalid api token' }, 401));
    const model = new CohereEmbeddingModel('embed-v4.0', { apiKey: 'bad-key' });

    await expect(model.embed(['test'])).rejects.toThrow('Cohere API error: invalid api token');
  });

  test('embed null embedding raises with index', async () => {
    mock = mockFetch(() =>
      jsonResponse({ embeddings: { float: [[0.1, 0.2], null] } }),
    );
    const model = new CohereEmbeddingModel('embed-v4.0', { apiKey: 'test-key' });

    await expect(model.embed(['a', 'b'])).rejects.toThrow('index 1');
  });

  test('listModels queries the models endpoint with embed filter', async () => {
    mock = mockFetch(() =>
      jsonResponse({ models: [{ name: 'embed-v4.0', context_length: 128000 }] }),
    );
    const model = new CohereEmbeddingModel(undefined, { apiKey: 'test-key' });

    const models = await model.listModels();

    expect(mock.requests[0]!.url).toBe('https://api.cohere.com/v1/models?endpoint=embed');
    expect(models).toEqual([
      { id: 'embed-v4.0', ownedBy: 'cohere', contextWindow: 128000, type: 'embedding' },
    ]);
  });

  test('listModels falls back to static list on error', async () => {
    mock = mockFetch(() => {
      throw new Error('network down');
    });
    const model = new CohereEmbeddingModel(undefined, { apiKey: 'test-key' });

    const models = await model.listModels();

    expect(models).toEqual([
      { id: 'embed-v4.0', ownedBy: 'cohere', contextWindow: 128000, type: 'embedding' },
    ]);
  });
});
