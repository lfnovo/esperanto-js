/** Tests for the Azure OpenAI embedding provider. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { AzureEmbeddingModel } from '../../../src/providers/embedding/azure.js';
import { jsonResponse, mockFetch, type FetchMock } from '../../helpers/mock-fetch.js';

const ENV_KEYS = [
  'AZURE_OPENAI_API_KEY_EMBEDDING',
  'AZURE_OPENAI_API_KEY',
  'AZURE_OPENAI_ENDPOINT_EMBEDDING',
  'AZURE_OPENAI_ENDPOINT',
  'AZURE_OPENAI_API_VERSION_EMBEDDING',
  'AZURE_OPENAI_API_VERSION',
  'OPENAI_API_VERSION',
];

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
  data: [
    { embedding: [0.1, 0.2, 0.3], index: 0 },
    { embedding: [0.4, 0.5, 0.6], index: 1 },
  ],
};

function makeModel(): AzureEmbeddingModel {
  return new AzureEmbeddingModel('text-embedding-3-large', {
    apiKey: 'test-key',
    baseUrl: 'https://endpoint',
    apiVersion: '2023-05-15',
  });
}

describe('AzureEmbeddingModel', () => {
  test('initialization with parameters', () => {
    const model = new AzureEmbeddingModel('my-deployment', {
      apiKey: 'test-key',
      baseUrl: 'https://endpoint',
      apiVersion: '2023-05-15',
    });
    expect(model.apiKey).toBe('test-key');
    expect(model.azureEndpoint).toBe('https://endpoint');
    expect(model.apiVersion).toBe('2023-05-15');
    expect(model.deploymentName).toBe('my-deployment');
  });

  test('initialization with azureEndpoint config key', () => {
    const model = new AzureEmbeddingModel('my-deployment', {
      apiKey: 'test-key',
      azureEndpoint: 'https://azure-endpoint/',
      apiVersion: '2023-05-15',
    });
    expect(model.azureEndpoint).toBe('https://azure-endpoint');
  });

  test('initialization with env vars', () => {
    process.env.AZURE_OPENAI_API_KEY = 'test-key';
    process.env.AZURE_OPENAI_ENDPOINT = 'https://env-endpoint';
    process.env.AZURE_OPENAI_API_VERSION = '2023-01-01';
    const model = new AzureEmbeddingModel('env-deployment');
    expect(model.apiKey).toBe('test-key');
    expect(model.azureEndpoint).toBe('https://env-endpoint');
    expect(model.apiVersion).toBe('2023-01-01');
    expect(model.deploymentName).toBe('env-deployment');
  });

  test('embedding-specific env vars take precedence', () => {
    process.env.AZURE_OPENAI_API_KEY_EMBEDDING = 'embedding-key';
    process.env.AZURE_OPENAI_API_KEY = 'generic-key';
    process.env.AZURE_OPENAI_ENDPOINT_EMBEDDING = 'https://embedding-endpoint';
    process.env.AZURE_OPENAI_ENDPOINT = 'https://generic-endpoint';
    process.env.AZURE_OPENAI_API_VERSION_EMBEDDING = '2024-01-01';
    process.env.AZURE_OPENAI_API_VERSION = '2023-01-01';
    const model = new AzureEmbeddingModel('deployment');
    expect(model.apiKey).toBe('embedding-key');
    expect(model.azureEndpoint).toBe('https://embedding-endpoint');
    expect(model.apiVersion).toBe('2024-01-01');
  });

  test('initialization without api key throws', () => {
    expect(
      () =>
        new AzureEmbeddingModel('deployment', {
          baseUrl: 'https://endpoint',
          apiVersion: '2023-01-01',
        }),
    ).toThrow('Azure OpenAI API key not found');
  });

  test('initialization without endpoint throws', () => {
    expect(
      () => new AzureEmbeddingModel('deployment', { apiKey: 'key', apiVersion: '2023-01-01' }),
    ).toThrow('Azure OpenAI endpoint not found');
  });

  test('initialization without api version throws', () => {
    expect(
      () => new AzureEmbeddingModel('deployment', { apiKey: 'key', baseUrl: 'https://endpoint' }),
    ).toThrow('Azure OpenAI API version not found');
  });

  test('default model name', () => {
    const model = new AzureEmbeddingModel(undefined, {
      apiKey: 'test-key',
      baseUrl: 'https://endpoint',
      apiVersion: '2023-05-15',
    });
    expect(model.getModelName()).toBe('text-embedding-3-small');
    expect(model.deploymentName).toBe('text-embedding-3-small');
  });

  test('provider name and empty model list', async () => {
    const model = makeModel();
    expect(model.provider).toBe('azure');
    expect(await model.listModels()).toEqual([]);
  });

  test('embed builds deployment URL with api-key header', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = makeModel();

    const embeddings = await model.embed(['Hello', 'World']);

    expect(embeddings).toEqual([
      [0.1, 0.2, 0.3],
      [0.4, 0.5, 0.6],
    ]);
    const request = mock.requests[0]!;
    expect(request.url).toBe(
      'https://endpoint/openai/deployments/text-embedding-3-large/embeddings?api-version=2023-05-15',
    );
    expect(request.headers['api-key']).toBe('test-key');
    expect(request.headers.authorization).toBeUndefined();
    const payload = request.json as Record<string, unknown>;
    expect(payload.input).toEqual(['Hello', 'World']);
    expect(payload.model).toBe('text-embedding-3-large');
  });

  test('text cleaning matrix', async () => {
    mock = mockFetch(() => jsonResponse(embeddingResponse));
    const model = makeModel();

    await model.embed([
      'Hello, world!',
      'Hello    world!',
      'Hello , world.',
      'Wait.. what?',
      'This is a test.\nNew line here.',
      'Multiple\n\nnew\nlines...',
      'Spaces before . commas , and dots . ',
      ' Leading and trailing spaces ',
    ]);

    const payload = mock.requests[0]!.json as { input: string[] };
    expect(payload.input).toEqual([
      'Hello, world!',
      'Hello world!',
      'Hello, world.',
      'Wait. what?',
      'This is a test. New line here.',
      'Multiple new lines.',
      'Spaces before. commas, and dots.',
      'Leading and trailing spaces',
    ]);
  });

  test('error handling raises parsed message', async () => {
    mock = mockFetch(() => jsonResponse({ error: { message: 'Invalid deployment' } }, 404));
    const model = makeModel();

    await expect(model.embed(['test'])).rejects.toThrow(
      'Azure OpenAI API error: Invalid deployment',
    );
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
    const model = makeModel();

    await expect(model.embed(['text one', 'text two'])).rejects.toThrow('index 1');
  });
});
