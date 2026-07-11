/** Tests for the OpenAI embedding provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { OpenAIEmbeddingModel } from '../../../src/providers/embedding/openai.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['OPENAI_API_KEY'];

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
  data: [{ embedding: [0.1, 0.2, 0.3], index: 0, object: 'embedding' }],
  model: 'text-embedding-3-small',
  object: 'list',
  usage: { total_tokens: 4 },
};

describe('OpenAIEmbeddingModel', () => {
  test('provider name', () => {
    const model = new OpenAIEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.provider).toBe('openai');
  });

  test('initialization with config api key', () => {
    const model = new OpenAIEmbeddingModel(undefined, { apiKey: 'config-test-key' });
    expect(model.apiKey).toBe('config-test-key');
  });

  test('initialization with env var', () => {
    process.env.OPENAI_API_KEY = 'env-test-key';
    const model = new OpenAIEmbeddingModel();
    expect(model.apiKey).toBe('env-test-key');
  });

  test('initialization without api key throws', () => {
    expect(() => new OpenAIEmbeddingModel()).toThrow('OpenAI API key not found');
  });

  test('default model name', () => {
    const model = new OpenAIEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.getModelName()).toBe('text-embedding-3-small');
  });

  test('embed sends payload and auth headers, decodes embeddings', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new OpenAIEmbeddingModel('text-embedding-3-small', { apiKey: 'test-key' });

    const embeddings = await model.embed(['Hello, world!', 'Test text']);

    expect(mock.requests).toHaveLength(1);
    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.openai.com/v1/embeddings');
    expect(request.headers.authorization).toBe('Bearer test-key');
    const payload = request.json as Record<string, unknown>;
    expect(payload.input).toEqual(['Hello, world!', 'Test text']);
    expect(payload.model).toBe('text-embedding-3-small');
    expect(embeddings).toEqual([[0.1, 0.2, 0.3]]);
  });

  test('embed cleans text (newlines replaced with spaces)', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new OpenAIEmbeddingModel(undefined, { apiKey: 'test-key' });

    await model.embed(['Hello\nWorld', 'Test\nText']);

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.input).toEqual(['Hello World', 'Test Text']);
  });

  test('organization header included when configured', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new OpenAIEmbeddingModel(undefined, {
      apiKey: 'test-key',
      organization: 'org-123',
    });

    await model.embed(['hi']);

    expect(mock.requests[0]!.headers['openai-organization']).toBe('org-123');
  });

  test('extra config params pass through, advanced features filtered', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new OpenAIEmbeddingModel(undefined, {
      apiKey: 'test-key',
      user: 'test-user',
      taskType: 'retrieval.query',
      lateChunking: true,
      outputDimensions: 256,
      truncateAtMaxLength: false,
    });

    await model.embed(['hi']);

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.user).toBe('test-user');
    expect(payload).not.toHaveProperty('taskType');
    expect(payload).not.toHaveProperty('lateChunking');
    expect(payload).not.toHaveProperty('outputDimensions');
    expect(payload).not.toHaveProperty('truncateAtMaxLength');
    // Advanced config values are still stored on the instance.
    expect(model.taskType).toBe('retrieval.query');
    expect(model.lateChunking).toBe(true);
    expect(model.outputDimensions).toBe(256);
    expect(model.truncateAtMaxLength).toBe(false);
  });

  test('custom base url from config', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new OpenAIEmbeddingModel(undefined, {
      apiKey: 'test-key',
      baseUrl: 'http://localhost:9999/v1/',
    });

    await model.embed(['hi']);

    expect(mock.requests[0]!.url).toBe('http://localhost:9999/v1/embeddings');
  });

  test('embed null embedding raises with index', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [
          { embedding: [0.1, 0.2, 0.3], index: 0 },
          { embedding: null, index: 1 },
        ],
      }),
    );
    const model = new OpenAIEmbeddingModel(undefined, { apiKey: 'test-key' });

    await expect(model.embed(['text one', 'text two'])).rejects.toThrow('index 1');
  });

  test('embed error response raises parsed message', async () => {
    mock = mockFetch(() =>
      jsonResponse({ error: { message: 'Invalid API key' } }, 401),
    );
    const model = new OpenAIEmbeddingModel(undefined, { apiKey: 'bad-key' });

    await expect(model.embed(['hi'])).rejects.toThrow('OpenAI API error: Invalid API key');
  });

  test('embed error response with non-JSON body', async () => {
    mock = mockFetch(() => errorResponse(500, 'Internal Server Error'));
    const model = new OpenAIEmbeddingModel(undefined, { apiKey: 'test-key' });

    await expect(model.embed(['hi'])).rejects.toThrow('OpenAI API error: HTTP 500');
  });

  test('listModels returns only embedding models', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        object: 'list',
        data: [
          { id: 'text-embedding-3-small', object: 'model', owned_by: 'openai' },
          { id: 'text-embedding-3-large', object: 'model', owned_by: 'openai' },
          { id: 'gpt-4', object: 'model', owned_by: 'openai' },
        ],
      }),
    );
    const model = new OpenAIEmbeddingModel(undefined, { apiKey: 'test-key' });

    const models = await model.listModels();

    expect(mock.requests[0]!.url).toBe('https://api.openai.com/v1/models');
    expect(mock.requests[0]!.headers.authorization).toBe('Bearer test-key');
    expect(models).toHaveLength(2);
    expect(models[0]!.id).toBe('text-embedding-3-small');
    expect(models[1]!.id).toBe('text-embedding-3-large');
    expect(models[0]!.ownedBy).toBe('openai');
  });
});
