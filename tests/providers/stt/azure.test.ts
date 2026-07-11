import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { AzureSpeechToTextModel } from '../../../src/providers/stt/azure.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = [
  'AZURE_OPENAI_API_KEY',
  'AZURE_OPENAI_API_KEY_STT',
  'AZURE_OPENAI_ENDPOINT',
  'AZURE_OPENAI_ENDPOINT_STT',
  'AZURE_OPENAI_API_VERSION',
  'AZURE_OPENAI_API_VERSION_STT',
] as const;

const CONFIG = {
  apiKey: 'azure-key',
  baseUrl: 'https://my-resource.openai.azure.com',
  apiVersion: '2024-02-01',
};

describe('AzureSpeechToTextModel', () => {
  let mock: FetchMock | null = null;
  let dir: string;
  let audioFile: string;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    dir = mkdtempSync(join(tmpdir(), 'esperanto-stt-'));
    audioFile = join(dir, 'speech.mp3');
    writeFileSync(audioFile, 'fake mp3');
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    rmSync(dir, { recursive: true, force: true });
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  test('throws when API key, endpoint or version is missing', () => {
    expect(() => new AzureSpeechToTextModel()).toThrow('Azure OpenAI API key not found');
    expect(() => new AzureSpeechToTextModel(undefined, { apiKey: 'k' })).toThrow(
      'Azure OpenAI endpoint not found',
    );
    expect(
      () =>
        new AzureSpeechToTextModel(undefined, { apiKey: 'k', baseUrl: 'https://x.example' }),
    ).toThrow('Azure OpenAI API version not found');
  });

  test('modality-specific env vars take precedence and azureEndpoint config works', () => {
    process.env.AZURE_OPENAI_API_KEY = 'generic';
    process.env.AZURE_OPENAI_API_KEY_STT = 'stt-specific';
    process.env.AZURE_OPENAI_API_VERSION = '2024-01-01';

    const model = new AzureSpeechToTextModel('whisper-deploy', {
      azureEndpoint: 'https://cfg.example/',
    });
    expect(model.apiKey).toBe('stt-specific');
    expect(model.azureEndpoint).toBe('https://cfg.example');
    expect(model.apiVersion).toBe('2024-01-01');
    expect(model.deploymentName).toBe('whisper-deploy');
    expect(model.provider).toBe('azure');
  });

  test('default deployment name is whisper-1', () => {
    const model = new AzureSpeechToTextModel(undefined, CONFIG);
    expect(model.deploymentName).toBe('whisper-1');
    expect(model.getModelName()).toBe('whisper-1');
  });

  test('transcribe posts verbose_json multipart to the deployment URL', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        text: 'Azure transcript',
        language: 'english',
        duration: 2.5,
        segments: [
          { id: 0, start: 0, end: 2.5, text: 'Azure transcript', avg_logprob: -0.2, seek: 0 },
        ],
      }),
    );
    const model = new AzureSpeechToTextModel('whisper-deploy', CONFIG);

    const response = await model.transcribe(audioFile, { language: 'en' });

    const request = mock.requests[0]!;
    expect(request.url).toBe(
      'https://my-resource.openai.azure.com/openai/deployments/whisper-deploy/audio/transcriptions?api-version=2024-02-01',
    );
    expect(request.headers['api-key']).toBe('azure-key');
    expect(request.headers.authorization).toBeUndefined();

    const formData = request.formData!;
    expect(formData.get('model')).toBe('whisper-deploy');
    expect(formData.get('response_format')).toBe('verbose_json');
    expect(formData.get('language')).toBe('en');
    const file = formData.get('file') as File;
    expect(file.type).toBe('audio/mpeg');

    expect(response.text).toBe('Azure transcript');
    expect(response.language).toBe('english');
    expect(response.duration).toBe(2.5);
    expect(response.model).toBe('whisper-deploy');
    expect(response.provider).toBe('azure');
    expect(response.segments!.length).toBe(1);
    expect(response.segments![0]!.metadata).toEqual({ id: 0, seek: 0, avg_logprob: -0.2 });
  });

  test('wav filename produces audio/wav content type', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'x' }));
    const wavFile = join(dir, 'clip.wav');
    writeFileSync(wavFile, 'wav bytes');
    const model = new AzureSpeechToTextModel(undefined, CONFIG);

    await model.transcribe(wavFile);
    const file = mock.requests[0]!.formData!.get('file') as File;
    expect(file.type).toBe('audio/wav');
  });

  test('segments stay null when the response has none', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'plain' }));
    const model = new AzureSpeechToTextModel(undefined, CONFIG);

    const response = await model.transcribe(audioFile);
    expect(response.segments).toBeNull();
    expect(response.language).toBeNull();
  });

  test('API errors surface the Azure message', async () => {
    mock = mockFetch(() =>
      errorResponse(403, JSON.stringify({ error: { message: 'Forbidden' } })),
    );
    const model = new AzureSpeechToTextModel(undefined, CONFIG);

    await expect(model.transcribe(audioFile)).rejects.toThrow(
      'Azure OpenAI API error: Forbidden',
    );
  });

  test('listModels returns empty (Azure uses deployments)', async () => {
    const model = new AzureSpeechToTextModel(undefined, CONFIG);
    expect(await model.listModels()).toEqual([]);
  });
});
