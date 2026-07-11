import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { XAITextToSpeechModel } from '../../../src/providers/tts/xai.js';
import {
  binaryResponse,
  errorResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const AUDIO = new TextEncoder().encode('xai-audio');

describe('XAITextToSpeechModel', () => {
  let mock: FetchMock | null = null;
  const savedEnv = {
    XAI_API_KEY: process.env.XAI_API_KEY,
    XAI_BASE_URL: process.env.XAI_BASE_URL,
  };

  beforeEach(() => {
    delete process.env.XAI_API_KEY;
    delete process.env.XAI_BASE_URL;
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  test('throws when no API key is available', () => {
    expect(() => new XAITextToSpeechModel()).toThrow('xAI API key not found');
  });

  test('init resolves env key and base URL', () => {
    process.env.XAI_API_KEY = 'env-key';
    const model = new XAITextToSpeechModel();
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.x.ai');

    process.env.XAI_BASE_URL = 'https://custom.x.ai/';
    const custom = new XAITextToSpeechModel();
    expect(custom.baseUrl).toBe('https://custom.x.ai');
  });

  test('buildUrl strips a trailing /v1 to avoid duplication', () => {
    const model = new XAITextToSpeechModel(undefined, {
      apiKey: 'k',
      baseUrl: 'https://api.x.ai/v1/',
    });
    expect(model.buildUrl('v1/tts')).toBe('https://api.x.ai/v1/tts');
  });

  test('generateSpeech sends the xAI payload shape', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new XAITextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateSpeech('Hello', 'eve');

    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.x.ai/v1/tts');
    expect(request.headers.authorization).toBe('Bearer k');
    expect(request.json).toEqual({
      voice_id: 'eve',
      text: 'Hello',
      language: 'auto',
      output_format: { codec: 'mp3' },
    });

    expect(response.audioData).toEqual(AUDIO);
    expect(response.contentType).toBe('audio/mpeg');
    expect(response.model).toBe('');
    expect(response.voice).toBe('eve');
    expect(response.provider).toBe('xai');
  });

  test('language option and wav format are forwarded', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO, 'audio/wav'));
    const model = new XAITextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateSpeech('Hola', 'ara', {
      language: 'es',
      responseFormat: 'wav',
    });

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.language).toBe('es');
    expect(payload.output_format).toEqual({ codec: 'wav' });
    expect(response.contentType).toBe('audio/wav');
  });

  test('codec option overrides responseFormat', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new XAITextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateSpeech('Hi', 'eve', {
      responseFormat: 'mp3',
      codec: 'mulaw',
    });

    const payload = mock.requests[0]!.json as { output_format: { codec: string } };
    expect(payload.output_format.codec).toBe('mulaw');
    expect(response.contentType).toBe('audio/basic');
  });

  test('output_format fields are nested and unknown extras stay top-level', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new XAITextToSpeechModel(undefined, { apiKey: 'k' });

    await model.generateSpeech('Hi', 'rex', {
      sampleRate: 44100,
      bitrate: 128,
      channels: 2,
      customParam: 'value',
    });

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.output_format).toEqual({
      codec: 'mp3',
      sample_rate: 44100,
      bitrate: 128,
      channels: 2,
    });
    expect(payload.customParam).toBe('value');
    expect(payload.sampleRate).toBeUndefined();
  });

  test('unknown format falls back to audio/<format> content type', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new XAITextToSpeechModel(undefined, { apiKey: 'k' });
    const response = await model.generateSpeech('Hi', 'eve', { responseFormat: 'ogg' });
    expect(response.contentType).toBe('audio/ogg');
  });

  test('saves audio to outputFile', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new XAITextToSpeechModel(undefined, { apiKey: 'k' });
    const dir = mkdtempSync(join(tmpdir(), 'esperanto-tts-'));
    try {
      const outputFile = join(dir, 'sub', 'out.mp3');
      await model.generateSpeech('Hi', 'eve', { outputFile });
      expect(new Uint8Array(readFileSync(outputFile))).toEqual(AUDIO);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('API errors are wrapped', async () => {
    mock = mockFetch(() =>
      errorResponse(429, JSON.stringify({ error: { message: 'Rate limited' } })),
    );
    const model = new XAITextToSpeechModel(undefined, { apiKey: 'k' });

    await expect(model.generateSpeech('Hi', 'eve')).rejects.toThrow(
      'Failed to generate speech: xAI API error: Rate limited',
    );
  });

  test('getAvailableVoices returns the five xAI voices and no models', async () => {
    const model = new XAITextToSpeechModel(undefined, { apiKey: 'k' });
    const voices = await model.getAvailableVoices();
    expect(Object.keys(voices)).toEqual(['eve', 'ara', 'rex', 'sal', 'leo']);
    expect(voices.rex!.gender).toBe('MALE');
    expect(await model.listModels()).toEqual([]);
  });
});
