import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { OpenAICompatibleTextToSpeechModel } from '../../../src/providers/tts/openai-compatible.js';
import {
  binaryResponse,
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const AUDIO = new TextEncoder().encode('compat-audio');

const ENV_KEYS = [
  'OPENAI_COMPATIBLE_BASE_URL',
  'OPENAI_COMPATIBLE_BASE_URL_TTS',
  'OPENAI_COMPATIBLE_API_KEY',
  'OPENAI_COMPATIBLE_API_KEY_TTS',
  'OPENAI_API_KEY',
] as const;

describe('OpenAICompatibleTextToSpeechModel', () => {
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

  test('throws when no base URL is available', () => {
    expect(() => new OpenAICompatibleTextToSpeechModel()).toThrow(
      'OpenAI-compatible base URL is required',
    );
  });

  test('init with config strips trailing slash and defaults api key', () => {
    const model = new OpenAICompatibleTextToSpeechModel('piper-tts', {
      baseUrl: 'http://localhost:8000/',
    });
    expect(model.baseUrl).toBe('http://localhost:8000');
    expect(model.apiKey).toBe('not-required');
    expect(model.provider).toBe('openai-compatible');
    expect(model.getModelName()).toBe('piper-tts');
  });

  test('modality-specific env vars take precedence over generic ones', () => {
    process.env.OPENAI_COMPATIBLE_BASE_URL = 'http://generic:8000';
    process.env.OPENAI_COMPATIBLE_BASE_URL_TTS = 'http://tts:8000';
    process.env.OPENAI_COMPATIBLE_API_KEY = 'generic-key';
    process.env.OPENAI_COMPATIBLE_API_KEY_TTS = 'tts-key';

    const model = new OpenAICompatibleTextToSpeechModel();
    expect(model.baseUrl).toBe('http://tts:8000');
    expect(model.apiKey).toBe('tts-key');
    expect(model.getModelName()).toBe('tts-1');
  });

  test('config values override env vars', () => {
    process.env.OPENAI_COMPATIBLE_BASE_URL_TTS = 'http://env:8000';
    const model = new OpenAICompatibleTextToSpeechModel(undefined, {
      baseUrl: 'http://config:9000',
      apiKey: 'config-key',
    });
    expect(model.baseUrl).toBe('http://config:9000');
    expect(model.apiKey).toBe('config-key');
  });

  test('generateSpeech uses OpenAI request shape against the custom endpoint', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new OpenAICompatibleTextToSpeechModel('piper', {
      baseUrl: 'http://localhost:8000',
      apiKey: 'k',
    });

    const response = await model.generateSpeech('Hello', 'default');

    const request = mock.requests[0]!;
    expect(request.url).toBe('http://localhost:8000/audio/speech');
    expect(request.headers.authorization).toBe('Bearer k');
    expect(request.json).toEqual({
      model: 'piper',
      voice: 'default',
      input: 'Hello',
      response_format: 'mp3',
    });
    expect(response.provider).toBe('openai-compatible');
    expect(response.audioData).toEqual(AUDIO);
  });

  test('getAvailableVoices maps a custom /audio/voices endpoint', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        voices: [
          { id: 'v1', name: 'Voice One', gender: 'FEMALE', language_code: 'pt-BR' },
          { name: 'no-id-skipped' },
        ],
      }),
    );
    const model = new OpenAICompatibleTextToSpeechModel(undefined, {
      baseUrl: 'http://localhost:8000',
    });

    const voices = await model.getAvailableVoices();
    expect(Object.keys(voices)).toEqual(['v1']);
    expect(voices.v1!.languageCode).toBe('pt-BR');
  });

  test('getAvailableVoices falls back to a default voice on failure', async () => {
    mock = mockFetch(() => errorResponse(404, 'not found'));
    const model = new OpenAICompatibleTextToSpeechModel(undefined, {
      baseUrl: 'http://localhost:8000',
    });

    const voices = await model.getAvailableVoices();
    expect(Object.keys(voices)).toEqual(['default']);
    expect(voices.default!.gender).toBe('NEUTRAL');
  });

  test('listModels maps /models and falls back to empty on failure', async () => {
    mock = mockFetch(() => jsonResponse({ data: [{ id: 'piper', owned_by: 'local' }] }));
    const model = new OpenAICompatibleTextToSpeechModel(undefined, {
      baseUrl: 'http://localhost:8000',
    });
    expect(await model.listModels()).toEqual([
      { id: 'piper', ownedBy: 'local', contextWindow: null },
    ]);
    mock.restore();

    mock = mockFetch(() => errorResponse(500, 'boom'));
    expect(await model.listModels()).toEqual([]);
  });

  test('error handling tries multiple error formats', async () => {
    mock = mockFetch(() => errorResponse(400, JSON.stringify({ message: 'Direct message' })));
    const model = new OpenAICompatibleTextToSpeechModel(undefined, {
      baseUrl: 'http://localhost:8000',
    });

    await expect(model.generateSpeech('Hi', 'default')).rejects.toThrow(
      'Failed to generate speech: OpenAI-compatible TTS endpoint error: Direct message',
    );
  });
});
