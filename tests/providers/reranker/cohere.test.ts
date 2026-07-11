/** Tests for the Cohere reranker provider (native v2 API). */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { CohereRerankerModel } from '../../../src/providers/reranker/cohere.js';
import { RerankResponse } from '../../../src/types/reranker.js';
import {
  mockFetch,
  jsonResponse,
  errorResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['COHERE_API_KEY'];
let savedEnv: Record<string, string | undefined>;
let fetchMock: FetchMock | null = null;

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
  fetchMock?.restore();
  fetchMock = null;
});

function makeModel(modelName = 'rerank-v4.0-pro') {
  return new CohereRerankerModel(modelName, { apiKey: 'test-key' });
}

function mockRerankBody() {
  return {
    results: [
      { index: 0, relevance_score: 0.95 },
      { index: 2, relevance_score: 0.42 },
      { index: 1, relevance_score: 0.1 },
    ],
    meta: { billed_units: { search_units: 1 } },
  };
}

describe('CohereRerankerModel initialization', () => {
  test('initializes with api key from config', () => {
    const reranker = new CohereRerankerModel('rerank-v4.0-pro', { apiKey: 'test-api-key' });
    expect(reranker.apiKey).toBe('test-api-key');
    expect(reranker.provider).toBe('cohere');
    expect(reranker.baseUrl).toBe('https://api.cohere.com');
  });

  test('throws when api key is missing', () => {
    expect(() => new CohereRerankerModel()).toThrow('Cohere API key not found');
  });

  test('reads api key from COHERE_API_KEY env var', () => {
    process.env.COHERE_API_KEY = 'env-api-key';
    const reranker = new CohereRerankerModel();
    expect(reranker.apiKey).toBe('env-api-key');
  });

  test('uses default model when none given', () => {
    const reranker = new CohereRerankerModel(undefined, { apiKey: 'test-key' });
    expect(reranker.getModelName()).toBe('rerank-v4.0-pro');
  });

  test('strips trailing slash from custom base url', () => {
    const reranker = new CohereRerankerModel(undefined, {
      apiKey: 'test-key',
      baseUrl: 'https://custom.cohere.example/',
    });
    expect(reranker.baseUrl).toBe('https://custom.cohere.example');
  });
});

describe('CohereRerankerModel validation', () => {
  test('rejects empty query', async () => {
    await expect(makeModel().rerank('', ['doc1'])).rejects.toThrow('Query cannot be empty');
  });

  test('rejects empty documents', async () => {
    await expect(makeModel().rerank('query', [])).rejects.toThrow(
      'Documents list cannot be empty',
    );
  });

  test('rejects non-positive topK', async () => {
    await expect(makeModel().rerank('query', ['doc1'], 0)).rejects.toThrow(
      'topK must be positive',
    );
  });
});

describe('CohereRerankerModel rerank', () => {
  test('sends top_n payload to the v2 rerank endpoint', async () => {
    fetchMock = mockFetch(() => jsonResponse(mockRerankBody()));

    await makeModel().rerank('q', ['a', 'b', 'c'], 1);

    const request = fetchMock.requests[0]!;
    expect(request.url).toBe('https://api.cohere.com/v2/rerank');
    expect(request.method).toBe('POST');
    expect(request.headers.authorization).toBe('Bearer test-key');
    expect(request.headers['content-type']).toBe('application/json');
    expect(request.json).toEqual({
      model: 'rerank-v4.0-pro',
      query: 'q',
      documents: ['a', 'b', 'c'],
      top_n: 1, // Cohere uses top_n, not top_k
    });
    expect(request.json as object).not.toHaveProperty('top_k');
  });

  test('attaches documents from the original list by index', async () => {
    fetchMock = mockFetch(() => jsonResponse(mockRerankBody()));

    const documents = ['best match', 'worst match', 'middle match'];
    const response = await makeModel().rerank('query', documents);

    expect(response).toBeInstanceOf(RerankResponse);
    expect(response.results).toHaveLength(3);
    expect(response.results[0]!.document).toBe('best match');
    expect(response.results[1]!.document).toBe('middle match');
    expect(response.results[2]!.document).toBe('worst match');
    expect(response.results.map((r) => r.index)).toEqual([0, 2, 1]);
  });

  test('normalizes scores to 0-1 sorted highest first', async () => {
    fetchMock = mockFetch(() => jsonResponse(mockRerankBody()));

    const response = await makeModel().rerank('query', ['a', 'b', 'c']);
    const scores = response.results.map((r) => r.relevanceScore);
    expect(scores[0]).toBe(1);
    expect(scores[2]).toBe(0);
    expect(scores[1]!).toBeGreaterThan(0);
    expect(scores[1]!).toBeLessThan(1);
  });

  test('uses the configured model name in the response', async () => {
    fetchMock = mockFetch(() => jsonResponse(mockRerankBody()));
    const response = await makeModel().rerank('query', ['a', 'b', 'c']);
    expect(response.model).toBe('rerank-v4.0-pro');
  });

  test('maps billed_units token usage into the common Usage type', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        results: [{ index: 0, relevance_score: 0.9 }],
        meta: { billed_units: { input_tokens: 12, output_tokens: 3 } },
      }),
    );

    const response = await makeModel().rerank('query', ['a']);
    expect(response.usage).toEqual({ promptTokens: 12, completionTokens: 3, totalTokens: 15 });
  });

  test('returns null usage when billed_units is absent', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({ results: [{ index: 0, relevance_score: 0.9 }] }),
    );
    const response = await makeModel().rerank('query', ['a']);
    expect(response.usage).toBeNull();
  });

  test('surfaces API errors with top-level message', async () => {
    fetchMock = mockFetch(() => jsonResponse({ message: 'invalid api token' }, 401));
    await expect(makeModel().rerank('query', ['a'])).rejects.toThrow(
      'Cohere API error: invalid api token',
    );
  });

  test('surfaces non-JSON API errors with status code', async () => {
    fetchMock = mockFetch(() => errorResponse(500, 'boom'));
    await expect(makeModel().rerank('query', ['a'])).rejects.toThrow(
      'Cohere API error: 500 - boom',
    );
  });

  test('wraps network errors', async () => {
    fetchMock = mockFetch(() => {
      throw new TypeError('Unable to connect');
    });
    await expect(makeModel().rerank('query', ['a'])).rejects.toThrow(
      'Network error calling Cohere API: Unable to connect',
    );
  });
});

describe('CohereRerankerModel listModels', () => {
  test('fetches rerank models from the v1 models endpoint', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        models: [
          { name: 'rerank-v4.0-pro', context_length: 4096 },
          { name: 'rerank-v3.5', context_length: 4096 },
        ],
      }),
    );

    const models = await makeModel().listModels();

    const request = fetchMock.requests[0]!;
    expect(request.url).toBe('https://api.cohere.com/v1/models?endpoint=rerank');
    expect(request.headers.authorization).toBe('Bearer test-key');
    expect(models).toEqual([
      { id: 'rerank-v4.0-pro', ownedBy: 'cohere', contextWindow: 4096, type: 'reranker' },
      { id: 'rerank-v3.5', ownedBy: 'cohere', contextWindow: 4096, type: 'reranker' },
    ]);
  });

  test('falls back to hardcoded models on API failure', async () => {
    fetchMock = mockFetch(() => errorResponse(500, 'down'));

    const models = await makeModel().listModels();

    const ids = models.map((m) => m.id);
    expect(ids).toEqual(['rerank-v4.0-pro', 'rerank-v3.5']);
    expect(models.every((m) => m.type === 'reranker')).toBe(true);
  });
});
