/** Tests for the Jina reranker provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { JinaRerankerModel } from '../../../src/providers/reranker/jina.js';
import { RerankResponse } from '../../../src/types/reranker.js';
import {
  mockFetch,
  jsonResponse,
  errorResponse,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['JINA_API_KEY'];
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

function makeModel(modelName = 'jina-reranker-v2-base-multilingual') {
  return new JinaRerankerModel(modelName, { apiKey: 'test-key' });
}

describe('JinaRerankerModel initialization', () => {
  test('initializes with api key from config', () => {
    const reranker = new JinaRerankerModel('jina-reranker-v2-base-multilingual', {
      apiKey: 'test-api-key',
    });
    expect(reranker.apiKey).toBe('test-api-key');
    expect(reranker.getModelName()).toBe('jina-reranker-v2-base-multilingual');
    expect(reranker.provider).toBe('jina');
    expect(reranker.baseUrl).toBe('https://api.jina.ai/v1');
  });

  test('throws when api key is missing', () => {
    expect(() => new JinaRerankerModel()).toThrow('Jina API key not found');
  });

  test('reads api key from JINA_API_KEY env var', () => {
    process.env.JINA_API_KEY = 'env-api-key';
    const reranker = new JinaRerankerModel();
    expect(reranker.apiKey).toBe('env-api-key');
  });

  test('uses default model when none given', () => {
    const reranker = new JinaRerankerModel(undefined, { apiKey: 'test-key' });
    expect(reranker.getModelName()).toBe('jina-reranker-v2-base-multilingual');
  });

  test('strips trailing slash from custom base url', () => {
    const reranker = new JinaRerankerModel(undefined, {
      apiKey: 'test-key',
      baseUrl: 'https://custom.jina.example/v1/',
    });
    expect(reranker.baseUrl).toBe('https://custom.jina.example/v1');
  });
});

describe('JinaRerankerModel validation', () => {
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

describe('JinaRerankerModel rerank', () => {
  test('sends correct payload, headers and endpoint', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        model: 'jina-reranker-v2-base-multilingual',
        results: [{ index: 0, document: 'doc1', relevance_score: 0.9 }],
      }),
    );

    await makeModel().rerank('test query', ['doc1', 'doc2'], 1);

    const request = fetchMock.requests[0]!;
    expect(request.url).toBe('https://api.jina.ai/v1/rerank');
    expect(request.method).toBe('POST');
    expect(request.headers.authorization).toBe('Bearer test-key');
    expect(request.headers['content-type']).toBe('application/json');
    expect(request.json).toEqual({
      model: 'jina-reranker-v2-base-multilingual',
      query: 'test query',
      documents: ['doc1', 'doc2'],
      top_n: 1, // Jina uses top_n instead of top_k
      return_documents: true,
    });
  });

  test('clamps topK to number of documents', async () => {
    fetchMock = mockFetch(() => jsonResponse({ results: [] }));
    await makeModel().rerank('query', ['a', 'b'], 10);
    expect((fetchMock.requests[0]!.json as { top_n: number }).top_n).toBe(2);
  });

  test('defaults topK to all documents', async () => {
    fetchMock = mockFetch(() => jsonResponse({ results: [] }));
    await makeModel().rerank('query', ['a', 'b', 'c']);
    expect((fetchMock.requests[0]!.json as { top_n: number }).top_n).toBe(3);
  });

  test('normalizes scores to 0-1 and sorts highest first', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        results: [
          { index: 0, document: 'best', relevance_score: 0.9 },
          { index: 1, document: 'middle', relevance_score: 0.5 },
          { index: 2, document: 'worst', relevance_score: 0.1 },
        ],
      }),
    );

    const response = await makeModel().rerank('query', ['best', 'middle', 'worst']);

    expect(response).toBeInstanceOf(RerankResponse);
    expect(response.results.map((r) => r.relevanceScore)).toEqual([1, 0.5, 0]);
    expect(response.results.map((r) => r.index)).toEqual([0, 1, 2]);
    expect(response.topResult?.document).toBe('best');
  });

  test('maps identical scores to 0.5', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        results: [
          { index: 0, document: 'a', relevance_score: 0.7 },
          { index: 1, document: 'b', relevance_score: 0.7 },
        ],
      }),
    );

    const response = await makeModel().rerank('query', ['a', 'b']);
    expect(response.results.map((r) => r.relevanceScore)).toEqual([0.5, 0.5]);
  });

  test('extracts document text from various response formats', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        results: [
          { index: 0, document: { text: 'Text field document' }, relevance_score: 0.95 },
          { index: 1, document: { content: 'Content field document' }, relevance_score: 0.85 },
          { index: 2, document: { body: 'Body field document' }, relevance_score: 0.75 },
          { index: 3, document: { unknown: 'field' }, relevance_score: 0.65 },
          { index: 4, document: null, relevance_score: 0.55 },
        ],
      }),
    );

    const response = await makeModel().rerank('query', ['d1', 'd2', 'd3', 'd4', 'd5']);

    expect(response.results[0]!.document).toBe('Text field document');
    expect(response.results[1]!.document).toBe('Content field document');
    expect(response.results[2]!.document).toBe('Body field document');
    expect(response.results[3]!.document).toBe('{"unknown":"field"}');
    expect(response.results[4]!.document).toBe('d5'); // fallback to original
  });

  test('handles string documents in response', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        results: [{ index: 0, document: 'Machine learning is AI', relevance_score: 0.95 }],
      }),
    );

    const response = await makeModel().rerank('query', ['Machine learning is AI']);
    expect(response.results[0]!.document).toBe('Machine learning is AI');
  });

  test('maps usage into the common Usage type', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({
        results: [{ index: 0, document: 'a', relevance_score: 0.9 }],
        usage: { prompt_tokens: 10, completion_tokens: 0, total_tokens: 10 },
      }),
    );

    const response = await makeModel().rerank('query', ['a']);
    expect(response.usage).toEqual({ promptTokens: 10, completionTokens: 0, totalTokens: 10 });
  });

  test('returns null usage when absent', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({ results: [{ index: 0, document: 'a', relevance_score: 0.9 }] }),
    );
    const response = await makeModel().rerank('query', ['a']);
    expect(response.usage).toBeNull();
  });

  test('uses model from response, falling back to configured model', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({ model: 'response-model', results: [] }),
    );
    const response = await makeModel().rerank('query', ['a']);
    expect(response.model).toBe('response-model');

    fetchMock.restore();
    fetchMock = mockFetch(() => jsonResponse({ results: [] }));
    const response2 = await makeModel('custom-model').rerank('query', ['a']);
    expect(response2.model).toBe('custom-model');
  });

  test('surfaces structured API errors', async () => {
    fetchMock = mockFetch(() =>
      jsonResponse({ error: { message: 'Invalid API key', type: 'auth_error' } }, 401),
    );
    await expect(makeModel().rerank('query', ['a'])).rejects.toThrow(
      'Jina API error (auth_error): Invalid API key',
    );
  });

  test('surfaces non-JSON API errors with status code', async () => {
    fetchMock = mockFetch(() => errorResponse(500, 'Internal Server Error'));
    await expect(makeModel().rerank('query', ['a'])).rejects.toThrow(
      'Jina API error: 500 - Internal Server Error',
    );
  });

  test('wraps network errors', async () => {
    fetchMock = mockFetch(() => {
      throw new TypeError('Unable to connect');
    });
    await expect(makeModel().rerank('query', ['a'])).rejects.toThrow(
      'Network error calling Jina API: Unable to connect',
    );
  });
});

describe('JinaRerankerModel listModels', () => {
  test('lists known Jina reranker models', async () => {
    const models = await makeModel().listModels();
    const ids = models.map((m) => m.id);
    expect(ids).toContain('jina-reranker-v2-base-multilingual');
    expect(ids).toContain('jina-reranker-v1-base-en');
    expect(models.every((m) => m.ownedBy === 'jina')).toBe(true);
  });
});
