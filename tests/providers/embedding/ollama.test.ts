/** Tests for the Ollama embedding provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { OllamaEmbeddingModel } from '../../../src/providers/embedding/ollama.js';
import { jsonResponse, mockFetch, type FetchMock } from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['OLLAMA_BASE_URL', 'OLLAMA_API_BASE'];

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

const embedResponse = {
  model: 'mxbai-embed-large',
  embeddings: [[0.1, 0.2, 0.3]],
  total_duration: 1000000,
};

describe('OllamaEmbeddingModel', () => {
  test('provider name', () => {
    const model = new OllamaEmbeddingModel();
    expect(model.provider).toBe('ollama');
  });

  test('initialization with config base url', () => {
    const model = new OllamaEmbeddingModel(undefined, { baseUrl: 'http://custom:11434' });
    expect(model.baseUrl).toBe('http://custom:11434');
  });

  test('initialization with env var', () => {
    process.env.OLLAMA_BASE_URL = 'http://env:11434';
    const model = new OllamaEmbeddingModel();
    expect(model.baseUrl).toBe('http://env:11434');
  });

  test('initialization with OLLAMA_API_BASE fallback', () => {
    process.env.OLLAMA_API_BASE = 'http://apibase:11434';
    const model = new OllamaEmbeddingModel();
    expect(model.baseUrl).toBe('http://apibase:11434');
  });

  test('initialization default base url', () => {
    const model = new OllamaEmbeddingModel();
    expect(model.baseUrl).toBe('http://localhost:11434');
  });

  test('default model name', () => {
    const model = new OllamaEmbeddingModel();
    expect(model.getModelName()).toBe('mxbai-embed-large');
  });

  test('embed with empty list throws', async () => {
    const model = new OllamaEmbeddingModel();
    await expect(model.embed([])).rejects.toThrow('Texts cannot be empty');
  });

  test('embed with empty text throws', async () => {
    const model = new OllamaEmbeddingModel();
    await expect(model.embed([''])).rejects.toThrow('Text cannot be empty');
  });

  test('embed with null text throws', async () => {
    const model = new OllamaEmbeddingModel();
    await expect(model.embed([null as unknown as string])).rejects.toThrow(
      'Text cannot be None',
    );
  });

  test('embed posts batch payload to /api/embed', async () => {
    mock = mockFetch(() => jsonResponse(embedResponse));
    const model = new OllamaEmbeddingModel('mxbai-embed-large', {
      baseUrl: 'http://localhost:11434',
    });

    const embeddings = await model.embed(['Hello, world!']);

    expect(embeddings).toEqual([[0.1, 0.2, 0.3]]);
    const request = mock.requests[0]!;
    expect(request.url).toBe('http://localhost:11434/api/embed');
    const payload = request.json as Record<string, unknown>;
    expect(payload.input).toEqual(['Hello, world!']);
    expect(payload.model).toBe('mxbai-embed-large');
  });

  test('embed multiple texts uses a single batch call', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        model: 'mxbai-embed-large',
        embeddings: [
          [0.1, 0.2, 0.3],
          [0.4, 0.5, 0.6],
        ],
      }),
    );
    const model = new OllamaEmbeddingModel();

    const embeddings = await model.embed(['Hello, world!', 'Another text']);

    expect(mock.requests).toHaveLength(1);
    expect(embeddings).toEqual([
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ]);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.input).toEqual(['Hello, world!', 'Another text']);
  });

  test('extra config options pass through to payload', async () => {
    mock = mockFetch(() => jsonResponse(embedResponse));
    const model = new OllamaEmbeddingModel(undefined, {
      keep_alive: '5m',
      options: { num_ctx: 4096 },
    });

    await model.embed(['hello']);

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.keep_alive).toBe('5m');
    expect(payload.options).toEqual({ num_ctx: 4096 });
  });

  test('embed null embedding raises with index (wrapped)', async () => {
    mock = mockFetch(() =>
      jsonResponse({ model: 'mxbai-embed-large', embeddings: [[0.1, 0.2, 0.3], null] }),
    );
    const model = new OllamaEmbeddingModel();

    await expect(model.embed(['text one', 'text two'])).rejects.toThrow(
      /Failed to get embeddings:.*index 1/s,
    );
  });

  test('embed api error is wrapped', async () => {
    mock = mockFetch(() => jsonResponse({ error: 'model not found' }, 404));
    const model = new OllamaEmbeddingModel();

    await expect(model.embed(['hello'])).rejects.toThrow(
      'Failed to get embeddings: Ollama API error: model not found',
    );
  });

  test('listModels returns tags', async () => {
    mock = mockFetch(() => jsonResponse({ models: [{ name: 'mxbai-embed-large' }] }));
    const model = new OllamaEmbeddingModel();

    const models = await model.listModels();

    expect(mock.requests[0]!.url).toBe('http://localhost:11434/api/tags');
    expect(models).toEqual([
      { id: 'mxbai-embed-large', ownedBy: 'Ollama', contextWindow: 32768 },
    ]);
  });

  test('listModels returns empty list on error', async () => {
    mock = mockFetch(() => {
      throw new Error('connection refused');
    });
    const model = new OllamaEmbeddingModel();

    expect(await model.listModels()).toEqual([]);
  });
});
