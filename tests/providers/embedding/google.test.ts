/** Tests for the Google GenAI embedding provider, including task type translation. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import {
  GEMINI_TASK_MAPPING,
  GoogleEmbeddingModel,
} from '../../../src/providers/embedding/google.js';
import { EmbeddingTaskType } from '../../../src/types/task-type.js';
import { jsonResponse, mockFetch, type FetchMock } from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['GOOGLE_API_KEY', 'GEMINI_API_KEY', 'GEMINI_API_BASE_URL'];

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

const embeddingResponse = { embedding: { values: [0.1, 0.2, 0.3] } };

describe('GoogleEmbeddingModel', () => {
  test('provider name', () => {
    const model = new GoogleEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.provider).toBe('google');
  });

  test('initialization with config api key', () => {
    const model = new GoogleEmbeddingModel(undefined, { apiKey: 'config-test-key' });
    expect(model.apiKey).toBe('config-test-key');
  });

  test('initialization with GOOGLE_API_KEY env var', () => {
    process.env.GOOGLE_API_KEY = 'env-test-key';
    const model = new GoogleEmbeddingModel();
    expect(model.apiKey).toBe('env-test-key');
  });

  test('initialization falls back to GEMINI_API_KEY', () => {
    process.env.GEMINI_API_KEY = 'gemini-key';
    const model = new GoogleEmbeddingModel();
    expect(model.apiKey).toBe('gemini-key');
  });

  test('initialization without api key throws', () => {
    expect(() => new GoogleEmbeddingModel()).toThrow('Google API key not found');
  });

  test('default model name', () => {
    const model = new GoogleEmbeddingModel(undefined, { apiKey: 'test-key' });
    expect(model.getModelName()).toBe('gemini-embedding-001');
  });

  test('embed posts one request per text to embedContent', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new GoogleEmbeddingModel('text-embedding-004', { apiKey: 'test-key' });

    const embeddings = await model.embed(['one', 'two', 'three']);

    expect(mock.requests).toHaveLength(3);
    const request = mock.requests[0]!;
    expect(request.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=test-key',
    );
    const payload = request.json as Record<string, unknown>;
    expect(payload.model).toBe('models/text-embedding-004');
    expect(payload.content).toEqual({ parts: [{ text: 'one' }] });
    expect(embeddings).toEqual([
      [0.1, 0.2, 0.3],
      [0.1, 0.2, 0.3],
      [0.1, 0.2, 0.3],
    ]);
  });

  test('GEMINI_API_BASE_URL overrides the host', async () => {
    process.env.GEMINI_API_BASE_URL = 'http://proxy.local/';
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new GoogleEmbeddingModel('text-embedding-004', { apiKey: 'test-key' });

    await model.embed(['one']);

    expect(mock.requests[0]!.url).toStartWith('http://proxy.local/v1beta/models/');
  });

  test('task type mapping covers all universal task types', () => {
    const model = new GoogleEmbeddingModel(undefined, { apiKey: 'test-key' });
    const expected: Array<[EmbeddingTaskType, string | null]> = [
      [EmbeddingTaskType.RETRIEVAL_QUERY, 'RETRIEVAL_QUERY'],
      [EmbeddingTaskType.RETRIEVAL_DOCUMENT, 'RETRIEVAL_DOCUMENT'],
      [EmbeddingTaskType.CLASSIFICATION, 'CLASSIFICATION'],
      [EmbeddingTaskType.CLUSTERING, 'CLUSTERING'],
      [EmbeddingTaskType.SIMILARITY, 'SEMANTIC_SIMILARITY'],
      [EmbeddingTaskType.CODE_RETRIEVAL, 'CODE_RETRIEVAL_QUERY'],
      [EmbeddingTaskType.QUESTION_ANSWERING, 'QUESTION_ANSWERING'],
      [EmbeddingTaskType.FACT_VERIFICATION, 'FACT_VERIFICATION'],
      [EmbeddingTaskType.DEFAULT, null],
    ];
    for (const [taskType, geminiValue] of expected) {
      model.taskType = taskType;
      expect(model.getTaskTypeParam()).toBe(geminiValue);
      expect(taskType in GEMINI_TASK_MAPPING).toBe(true);
    }
    model.taskType = null;
    expect(model.getTaskTypeParam()).toBeNull();
  });

  test('native task type is included in the payload', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new GoogleEmbeddingModel('text-embedding-004', {
      apiKey: 'test-key',
      taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
    });

    await model.embed(['test text']);

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.task_type).toBe('RETRIEVAL_QUERY');
    // No prefix applied - native support.
    expect(payload.content).toEqual({ parts: [{ text: 'test text' }] });
  });

  test('string task type is converted', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = new GoogleEmbeddingModel('text-embedding-004', {
      apiKey: 'test-key',
      taskType: 'retrieval.query',
    });

    expect(model.taskType).toBe(EmbeddingTaskType.RETRIEVAL_QUERY);
    await model.embed(['test text']);
    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.task_type).toBe('RETRIEVAL_QUERY');
  });

  test('DEFAULT or missing task type omits task_type from payload', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));

    const defaultModel = new GoogleEmbeddingModel('text-embedding-004', {
      apiKey: 'test-key',
      taskType: EmbeddingTaskType.DEFAULT,
    });
    await defaultModel.embed(['test text']);
    expect(mock.requests[0]!.json).not.toHaveProperty('task_type');

    const plainModel = new GoogleEmbeddingModel('text-embedding-004', { apiKey: 'test-key' });
    await plainModel.embed(['test text']);
    expect(mock.requests[1]!.json).not.toHaveProperty('task_type');
  });

  test('invalid task type falls back gracefully', () => {
    const model = new GoogleEmbeddingModel('text-embedding-004', {
      apiKey: 'test-key',
      taskType: 'invalid_task_type',
    });
    expect(model.taskType).toBeNull();
    expect(model.getTaskTypeParam()).toBeNull();
  });

  test('all Gemini task types work end-to-end', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const cases: Array<[EmbeddingTaskType, string]> = [
      [EmbeddingTaskType.SIMILARITY, 'SEMANTIC_SIMILARITY'],
      [EmbeddingTaskType.CODE_RETRIEVAL, 'CODE_RETRIEVAL_QUERY'],
      [EmbeddingTaskType.CLASSIFICATION, 'CLASSIFICATION'],
    ];
    for (const [taskType, geminiValue] of cases) {
      const model = new GoogleEmbeddingModel('text-embedding-004', {
        apiKey: 'test-key',
        taskType,
      });
      await model.embed(['test text']);
      const payload = mock.requests[mock.requests.length - 1]!.json as Record<string, unknown>;
      expect(payload.task_type).toBe(geminiValue);
    }
  });

  test('error response raises parsed message', async () => {
    mock = mockFetch(() => jsonResponse({ error: { message: 'Invalid key' } }, 403));
    const model = new GoogleEmbeddingModel(undefined, { apiKey: 'bad-key' });

    await expect(model.embed(['hi'])).rejects.toThrow('Google API error: Invalid key');
  });

  test('listModels parses models response', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        models: [{ name: 'models/text-embedding-004', inputTokenLimit: 2048 }],
      }),
    );
    const model = new GoogleEmbeddingModel(undefined, { apiKey: 'test-key' });

    const models = await model.listModels();

    expect(models).toEqual([
      { id: 'text-embedding-004', ownedBy: 'Google', contextWindow: 2048 },
    ]);
  });

  test('listModels falls back to known models on error', async () => {
    mock = mockFetch(() => {
      throw new Error('network down');
    });
    const model = new GoogleEmbeddingModel(undefined, { apiKey: 'test-key' });

    const models = await model.listModels();

    expect(models.map((m) => m.id)).toEqual(['gemini-embedding-001', 'text-embedding-005']);
  });
});
