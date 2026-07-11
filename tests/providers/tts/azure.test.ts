import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { AzureTextToSpeechModel } from '../../../src/providers/tts/azure.js';
import {
  binaryResponse,
  errorResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const AUDIO = new TextEncoder().encode('azure-audio');

const ENV_KEYS = [
  'AZURE_OPENAI_API_KEY',
  'AZURE_OPENAI_API_KEY_TTS',
  'AZURE_OPENAI_ENDPOINT',
  'AZURE_OPENAI_ENDPOINT_TTS',
  'AZURE_OPENAI_API_VERSION',
  'AZURE_OPENAI_API_VERSION_TTS',
] as const;

const CONFIG = {
  apiKey: 'azure-key',
  baseUrl: 'https://my-resource.openai.azure.com',
  apiVersion: '2024-02-01',
};

describe('AzureTextToSpeechModel', () => {
  let mock: FetchMock | null = null;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  test('throws when API key, endpoint or version is missing', () => {
    expect(() => new AzureTextToSpeechModel('tts-1', {})).toThrow(
      /Azure OpenAI API key not found.*AZURE_OPENAI_API_KEY_TTS.*AZURE_OPENAI_API_KEY/s,
    );
    expect(() => new AzureTextToSpeechModel('tts-1', { apiKey: 'k' })).toThrow(
      'Azure OpenAI endpoint not found',
    );
    expect(
      () => new AzureTextToSpeechModel('tts-1', { apiKey: 'k', baseUrl: 'https://x.example' }),
    ).toThrow('Azure OpenAI API version not found');
  });

  test('modality-specific env vars take precedence over generic ones', () => {
    process.env.AZURE_OPENAI_API_KEY = 'generic';
    process.env.AZURE_OPENAI_API_KEY_TTS = 'tts-specific';
    process.env.AZURE_OPENAI_ENDPOINT = 'https://generic.example/';
    process.env.AZURE_OPENAI_API_VERSION = '2024-01-01';

    const model = new AzureTextToSpeechModel('my-deployment');
    expect(model.apiKey).toBe('tts-specific');
    expect(model.azureEndpoint).toBe('https://generic.example');
    expect(model.apiVersion).toBe('2024-01-01');
    expect(model.deploymentName).toBe('my-deployment');
  });

  test('generateSpeech posts to the deployment URL with api-key auth', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new AzureTextToSpeechModel('tts-deploy', CONFIG);

    const response = await model.generateSpeech('Hello', 'alloy');

    const request = mock.requests[0]!;
    expect(request.url).toBe(
      'https://my-resource.openai.azure.com/openai/deployments/tts-deploy/audio/speech?api-version=2024-02-01',
    );
    expect(request.headers['api-key']).toBe('azure-key');
    expect(request.headers.authorization).toBeUndefined();
    expect(request.json).toEqual({
      model: 'tts-deploy',
      voice: 'alloy',
      input: 'Hello',
      response_format: 'mp3',
    });

    expect(response.audioData).toEqual(AUDIO);
    expect(response.contentType).toBe('audio/mp3');
    expect(response.model).toBe('tts-deploy');
    expect(response.provider).toBe('azure');
  });

  test('responseFormat option changes content type', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO, 'audio/flac'));
    const model = new AzureTextToSpeechModel('tts-1', CONFIG);

    const response = await model.generateSpeech('Hi', 'nova', { responseFormat: 'flac' });
    expect((mock.requests[0]!.json as Record<string, unknown>).response_format).toBe('flac');
    expect(response.contentType).toBe('audio/flac');
  });

  test('API errors are wrapped', async () => {
    mock = mockFetch(() =>
      errorResponse(401, JSON.stringify({ error: { message: 'Access denied' } })),
    );
    const model = new AzureTextToSpeechModel('tts-1', CONFIG);

    await expect(model.generateSpeech('Hi', 'alloy')).rejects.toThrow(
      'Failed to generate speech: Azure OpenAI API error: Access denied',
    );
  });

  test('getAvailableVoices returns OpenAI voice set and listModels is empty', async () => {
    const model = new AzureTextToSpeechModel('tts-1', CONFIG);
    const voices = await model.getAvailableVoices();
    expect(Object.keys(voices)).toEqual(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']);
    expect(await model.listModels()).toEqual([]);
  });
});
