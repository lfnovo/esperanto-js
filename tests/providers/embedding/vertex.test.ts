/** Tests for the Google Vertex AI embedding provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { VertexEmbeddingModel } from '../../../src/providers/embedding/vertex.js';
import { jsonResponse, mockFetch, type FetchMock } from '../../helpers/mock-fetch.js';

const ENV_KEYS = ['VERTEX_PROJECT', 'GOOGLE_CLOUD_PROJECT', 'VERTEX_LOCATION'];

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

const predictResponse = {
  predictions: [{ embeddings: { values: [0.1, 0.2, 0.3] } }],
};

/** Create a model with a pre-cached access token so no gcloud call happens. */
function makeModel(modelName?: string): VertexEmbeddingModel {
  const model = new VertexEmbeddingModel(modelName, { vertexProject: 'test-project' });
  const impl = model as unknown as { accessToken: string | null; tokenExpiry: number };
  impl.accessToken = 'mock_access_token';
  impl.tokenExpiry = Date.now() / 1000 + 3600;
  return model;
}

describe('VertexEmbeddingModel', () => {
  test('provider name', () => {
    expect(makeModel().provider).toBe('vertex');
  });

  test('initialization with config project', () => {
    const model = new VertexEmbeddingModel(undefined, { vertexProject: 'test-project' });
    expect(model.projectId).toBe('test-project');
    expect(model.location).toBe('us-central1');
    expect(model.baseUrl).toBe('https://us-central1-aiplatform.googleapis.com/v1');
  });

  test('initialization with VERTEX_PROJECT env var', () => {
    process.env.VERTEX_PROJECT = 'env-test-project';
    const model = new VertexEmbeddingModel();
    expect(model.projectId).toBe('env-test-project');
  });

  test('initialization with GOOGLE_CLOUD_PROJECT fallback', () => {
    process.env.GOOGLE_CLOUD_PROJECT = 'gcp-project';
    const model = new VertexEmbeddingModel();
    expect(model.projectId).toBe('gcp-project');
  });

  test('initialization without project throws', () => {
    expect(() => new VertexEmbeddingModel()).toThrow('Google Cloud project ID not found');
  });

  test('custom location changes base url', () => {
    const model = new VertexEmbeddingModel(undefined, {
      vertexProject: 'p',
      vertexLocation: 'europe-west1',
    });
    expect(model.baseUrl).toBe('https://europe-west1-aiplatform.googleapis.com/v1');
  });

  test('default model name', () => {
    expect(makeModel().getModelName()).toBe('text-embedding-005');
  });

  test('embed posts one predict request per text with bearer token', async () => {
    mock = mockFetch(() => jsonResponse(predictResponse));
    const model = makeModel('textembedding-gecko');

    const embeddings = await model.embed(['Hello, world!', 'Second']);

    expect(mock.requests).toHaveLength(2);
    const request = mock.requests[0]!;
    expect(request.url).toBe(
      'https://us-central1-aiplatform.googleapis.com/v1/projects/test-project/locations/us-central1/publishers/google/models/textembedding-gecko:predict',
    );
    expect(request.headers.authorization).toBe('Bearer mock_access_token');
    expect(request.json).toEqual({ instances: [{ content: 'Hello, world!' }] });
    expect(embeddings).toEqual([
      [0.1, 0.2, 0.3],
      [0.1, 0.2, 0.3],
    ]);
  });

  test('embed cleans text', async () => {
    mock = mockFetch(() => jsonResponse(predictResponse));
    const model = makeModel();

    await model.embed(['Hello\nWorld']);

    expect(mock.requests[0]!.json).toEqual({ instances: [{ content: 'Hello World' }] });
  });

  test('error response raises parsed message', async () => {
    mock = mockFetch(() => jsonResponse({ error: { message: 'Permission denied' } }, 403));
    const model = makeModel();

    await expect(model.embed(['hi'])).rejects.toThrow(
      'Vertex AI API error: Permission denied',
    );
  });

  test('listModels returns static model list', async () => {
    const models = await makeModel().listModels();
    expect(models.map((m) => m.id)).toEqual([
      'text-embedding-005',
      'textembedding-gecko',
      'textembedding-gecko-multilingual',
    ]);
    expect(models[0]!.ownedBy).toBe('Google');
    expect(models[0]!.contextWindow).toBe(3072);
  });
});
