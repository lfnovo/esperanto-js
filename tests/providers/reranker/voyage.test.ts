/** Tests for the Voyage reranker provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { VoyageRerankerModel } from '../../../src/providers/reranker/voyage.js';
import { RerankResponse } from '../../../src/types/reranker.js';
import {
  mockFetch,
  jsonResponse,
  errorResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['VOYAGE_API_KEY'];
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

function makeModel(modelName = 'rerank-2') {
  return new VoyageRerankerModel(modelName, { apiKey: 'test-key' });
}

describe('VoyageRerankerModel initialization', () => {
  test('initializes with api key from config', () => {
    const reranker = new VoyageRerankerModel('rerank-2', { apiKey: 'test-api-key' });
    expect(reranker.apiKey).toBe('test-api-key');
    expect(reranker.getModelName()).toBe('rerank-2');
    expect(reranker.provider).toBe('voyage');
    expect(reranker.baseUrl).toBe('https://api.voyageai.com/v1');
  });

  test('throws when api key is missing', () => {
    expect(() => new VoyageRerankerModel()).toThrow('Voyage API key not found');
  });

  test('reads api key from VOYAGE_API_KEY env var', () => {
    process.env.VOYAGE_API_KEY = 'env-api-key';
    const reranker = new VoyageRerankerModel();
    expect(reranker.apiKey).toBe('env-api-key');
  });

  test('uses default model when none given', () => {
    const reranker = new VoyageRerankerModel(undefined, { apiKey: 'test-key' });
    expect(reranker.getModelName()).toBe('rerank-2');
  });

  test('strips trailing slash from custom base url', () => {
    const reranker = new VoyageRerankerModel(undefined, {
      apiKey: 'test-key',
      baseUrl: 'https://custom.voyage.example/v1/',
    });
    expect(reranker.baseUrl).toBe('https://custom.voyage.example/v1');
  });
});

describe('VoyageRerankerModel validation', () => {
  test('rejects empty query', async () => {
    await expect(makeModel().rerank('', ['doc1'])).rejects.toThrow('Query cannot be empty');
  });

  test('rejects empty documents', async () => {
    await expect(makeModel().rerank('query', [])).rejects.toThrow(
      'Documents list cannot be empty',
    );
  });

  test('rejects non-positive topK', async () => {
    await expect(makeModel().rerank('query', ['doc1'], -1)).rejects.toThrow(
      'topK must be positive',
    );
  });
});

describe('VoyageRerankerModel rerank', () => {
  test('sends correct payload, headers and endpoint', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        model: 'rerank-2',
        data: [{ index: 0, document: 'doc1', relevance_score: 0.9 }],
      }),
    );

    await makeModel().rerank('test query', ['doc1', 'doc2'], 1);

    const request = fetchMock.requests[0]!;
    expect(request.url).toBe('https://api.voyageai.com/v1/rerank');
    expect(request.method).toBe('POST');
    expect(request.headers.authorization).toBe('Bearer test-key');
    expect(request.headers['content-type']).toBe('application/json');
    expect(request.json).toEqual({
      model: 'rerank-2',
      query: 'test query',
      documents: ['doc1', 'doc2'],
      top_k: 1, // Voyage uses top_k
      return_documents: true,
    });
  });

  test('clamps topK to number of documents', async () => {
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));
    await makeModel().rerank('query', ['a', 'b'], 5);
    expect((fetchMock.requests[0]!.json as { top_k: number }).top_k).toBe(2);
  });

  test('normalizes scores to 0-1 and sorts highest first', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        data: [
          { index: 0, document: 'best', relevance_score: 0.8 },
          { index: 1, document: 'middle', relevance_score: 0.4 },
          { index: 2, document: 'worst', relevance_score: 0.2 },
        ],
      }),
    );

    const response = await makeModel().rerank('query', ['best', 'middle', 'worst']);

    expect(response).toBeInstanceOf(RerankResponse);
    expect(response.results[0]!.relevanceScore).toBe(1);
    expect(response.results[2]!.relevanceScore).toBe(0);
    expect(response.results.map((r) => r.document)).toEqual(['best', 'middle', 'worst']);
  });

  test('maps identical scores to 0.5', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        data: [
          { index: 0, document: 'a', relevance_score: 0.3 },
          { index: 1, document: 'b', relevance_score: 0.3 },
        ],
      }),
    );
    const response = await makeModel().rerank('query', ['a', 'b']);
    expect(response.results.map((r) => r.relevanceScore)).toEqual([0.5, 0.5]);
  });

  test('falls back to original documents when response omits them', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        data: [
          { index: 1, relevance_score: 0.9 },
          { index: 0, relevance_score: 0.1 },
        ],
      }),
    );

    const response = await makeModel().rerank('query', ['doc zero', 'doc one']);
    expect(response.results[0]!.document).toBe('doc one');
    expect(response.results[0]!.index).toBe(1);
    expect(response.results[1]!.document).toBe('doc zero');
  });

  test('maps usage into the common Usage type', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        data: [{ index: 0, document: 'a', relevance_score: 0.9 }],
        usage: { total_tokens: 42 },
      }),
    );

    const response = await makeModel().rerank('query', ['a']);
    expect(response.usage).toEqual({ promptTokens: 0, completionTokens: 0, totalTokens: 42 });
  });

  test('uses model from response, falling back to configured model', async () => {
    fetchMock = mockFetch(() => jsonResponse({ model: 'rerank-2.5', data: [] }));
    const response = await makeModel().rerank('query', ['a']);
    expect(response.model).toBe('rerank-2.5');

    fetchMock.restore();
    fetchMock = mockFetch(() => jsonResponse({ data: [] }));
    const response2 = await makeModel('custom-model').rerank('query', ['a']);
    expect(response2.model).toBe('custom-model');
  });

  test('surfaces structured API errors', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({ error: { message: 'Rate limited', type: 'rate_limit' } }, 429),
    );
    await expect(makeModel().rerank('query', ['a'])).rejects.toThrow(
      'Voyage API error (rate_limit): Rate limited',
    );
  });

  test('surfaces non-JSON API errors with status code', async () => {
    fetchMock = mockFetch(() => errorResponse(503, 'Service Unavailable'));
    await expect(makeModel().rerank('query', ['a'])).rejects.toThrow(
      'Voyage API error: 503 - Service Unavailable',
    );
  });

  test('wraps network errors', async () => {
    fetchMock = mockFetch(() => {
      throw new TypeError('Unable to connect');
    });
    await expect(makeModel().rerank('query', ['a'])).rejects.toThrow(
      'Network error calling Voyage API: Unable to connect',
    );
  });
});

describe('VoyageRerankerModel listModels', () => {
  test('lists known Voyage reranker models', async () => {
    const models = await makeModel().listModels();
    const ids = models.map((m) => m.id);
    expect(ids).toContain('rerank-2');
    expect(ids).toContain('rerank-1');
    expect(models.every((m) => m.ownedBy === 'voyage')).toBe(true);
  });
});
