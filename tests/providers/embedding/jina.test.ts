/** Tests for the Jina AI embedding provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { JinaEmbeddingModel } from '../../../src/providers/embedding/jina.js';
import { EmbeddingTaskType } from '../../../src/types/task-type.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['JINA_API_KEY'];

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

describe('JinaEmbeddingModel', () => {
  test('initialization with api key', () => {
    const model = new JinaEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.apiKey).toBe('test-key');
    expect(model.baseUrl).toBe('https://api.jina.ai/v1/embeddings');
    expect(model.provider).toBe('jina');
  });

  test('initialization with env var', () => {
    process.env.JINA_API_KEY = 'env-key';
    const model = new JinaEmbeddingModel();
    expect(model.apiKey).toBe('env-key');
  });

  test('initialization without api key throws', () => {
    expect(() => new JinaEmbeddingModel()).toThrow('Jina API key not found');
  });

  test('default and custom model', () => {
    expect(new JinaEmbeddingModel(undefined, { apiKey: 'k' }).getModelName()).toBe(
      'jina-embeddings-v3',
    );
    expect(new JinaEmbeddingModel('jina-embeddings-v4', { apiKey: 'k' }).getModelName()).toBe(
      'jina-embeddings-v4',
    );
  });

  test('task type mapping', () => {
    const model = new JinaEmbeddingModel(undefined, {
      apiKey: 'test-key',
      taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
    });
    expect(model.taskType).toBe(EmbeddingTaskType.RETRIEVAL_QUERY);
    expect(model.mapTaskType()).toBe('retrieval.query');
  });

  test('task type string conversion', () => {
    const model = new JinaEmbeddingModel(undefined, {
      apiKey: 'test-key',
      taskType: 'retrieval.query',
    });
    expect(model.taskType).toBe(EmbeddingTaskType.RETRIEVAL_QUERY);
  });

  test('supported features are preserved on the instance', () => {
    const model = new JinaEmbeddingModel(undefined, {
      apiKey: 'test-key',
      taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
      lateChunking: true,
      outputDimensions: 512,
      truncateAtMaxLength: false,
    });
    expect(model.taskType).toBe(EmbeddingTaskType.RETRIEVAL_QUERY);
    expect(model.lateChunking).toBe(true);
    expect(model.outputDimensions).toBe(512);
    expect(model.truncateAtMaxLength).toBe(false);
  });

  test('build request payload basic', () => {
    const model = new JinaEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.buildRequestPayload(['Hello world'])).toEqual({
      model: 'jina-embeddings-v3',
      input: [{ text: 'Hello world' }],
      truncate: true,
    });
  });

  test('build request payload with task type', () => {
    const model = new JinaEmbeddingModel(undefined, {
      apiKey: 'test-key',
      taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
    });
    expect(model.buildRequestPayload(['Query text']).task).toBe('retrieval.query');
  });

  test('build request payload with all features', () => {
    const model = new JinaEmbeddingModel('jina-embeddings-v4', {
      apiKey: 'test-key',
      taskType: EmbeddingTaskType.CLASSIFICATION,
      lateChunking: true,
      outputDimensions: 512,
      truncateAtMaxLength: false,
    });
    expect(model.buildRequestPayload(['Classify this'])).toEqual({
      model: 'jina-embeddings-v4',
      input: [{ text: 'Classify this' }],
      task: 'classification',
      late_chunking: true,
      dimensions: 512,
    });
  });

  test('embed success sends payload with task in body', async () => {
    mock = mockFetch(() =>
      jsonResponse({ data: [{ embedding: [0.1, 0.2, 0.3] }, { embedding: [0.4, 0.5, 0.6] }] }),
    );
    const model = new JinaEmbeddingModel(undefined, {
      apiKey: 'test-key',
      taskType: EmbeddingTaskType.CLASSIFICATION,
    });

    const embeddings = await model.embed(['text1', 'text2']);

    expect(embeddings).toEqual([
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ]);
    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.jina.ai/v1/embeddings');
    expect(request.headers.authorization).toBe('Bearer test-key');
    const payload = request.json as Record<string, unknown>;
    expect(payload.task).toBe('classification');
  });

  test('embed with empty text list returns empty result without a request', async () => {
    mock = mockFetch(() => jsonResponse({}));
    const model = new JinaEmbeddingModel(undefined, { apiKey: 'test-key' });

    expect(await model.embed([])).toEqual([]);
    expect(mock.requests).toHaveLength(0);
  });

  test('error handling parses error type and message', async () => {
    mock = mockFetch(() =>
      jsonResponse({ error: { type: 'invalid_request', message: 'Invalid input' } }, 400),
    );
    const model = new JinaEmbeddingModel(undefined, { apiKey: 'test-key' });

    await expect(model.embed(['test'])).rejects.toThrow(
      'Jina API error (invalid_request): Invalid input',
    );
  });

  test('error handling with non-JSON body', async () => {
    mock = mockFetch(() => errorResponse(502, 'Bad Gateway'));
    const model = new JinaEmbeddingModel(undefined, { apiKey: 'test-key' });

    await expect(model.embed(['test'])).rejects.toThrow('Jina API error: 502 - Bad Gateway');
  });

  test('text cleaning applied in payload', async () => {
    mock = mockFetch(() => jsonResponse({ data: [{ embedding: [0.1] }] }));
    const model = new JinaEmbeddingModel(undefined, { apiKey: 'test-key' });

    await model.embed(['Hello  world\n\nTest']);

    const payload = mock.requests[0]!.json as { input: Array<{ text: string }> };
    expect(payload.input[0]!.text).toBe('Hello world Test');
  });

  test('native task optimization does not add prefixes', () => {
    const model = new JinaEmbeddingModel(undefined, {
      apiKey: 'test-key',
      taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
    });
    const impl = model as unknown as { applyTaskOptimization(t: string[]): string[] };
    expect(impl.applyTaskOptimization(['search query'])).toEqual(['search query']);
  });

  test('native late chunking does not chunk locally', () => {
    const model = new JinaEmbeddingModel(undefined, {
      apiKey: 'test-key',
      lateChunking: true,
    });
    const texts = ['very long text '.repeat(100)];
    const impl = model as unknown as { applyLateChunking(t: string[]): string[] };
    expect(impl.applyLateChunking(texts)).toEqual(texts);
  });

  test('embed null embedding raises with index', async () => {
    mock = mockFetch(() =>
      jsonResponse({ data: [{ embedding: [0.1, 0.2, 0.3] }, { embedding: null }] }),
    );
    const model = new JinaEmbeddingModel(undefined, { apiKey: 'test-key' });

    await expect(model.embed(['text one', 'text two'])).rejects.toThrow('index 1');
  });

  test('listModels returns static list', async () => {
    const model = new JinaEmbeddingModel(undefined, { apiKey: 'test-key' });
    const models = await model.listModels();
    expect(models.length).toBeGreaterThan(0);
    const ids = models.map((m) => m.id);
    expect(ids).toContain('jina-embeddings-v4');
    expect(ids).toContain('jina-embeddings-v3');
  });
});
