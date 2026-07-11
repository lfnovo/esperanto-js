import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DeepgramTextToSpeechModel } from '../../../src/providers/tts/deepgram.js';
import {
  binaryResponse,
  errorResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const AUDIO = new TextEncoder().encode('deepgram-audio');

describe('DeepgramTextToSpeechModel', () => {
  let mock: FetchMock | null = null;
  const savedKey = process.env.DEEPGRAM_API_KEY;

  beforeEach(() => {
    delete process.env.DEEPGRAM_API_KEY;
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    if (savedKey === undefined) delete process.env.DEEPGRAM_API_KEY;
    else process.env.DEEPGRAM_API_KEY = savedKey;
  });

  test('throws when no API key is available', () => {
    expect(() => new DeepgramTextToSpeechModel()).toThrow('Deepgram API key not found');
  });

  test('init resolves defaults and provider', () => {
    process.env.DEEPGRAM_API_KEY = 'env-key';
    const model = new DeepgramTextToSpeechModel();
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.deepgram.com');
    expect(model.getModelName()).toBe('aura-2-thalia-en');
    expect(model.provider).toBe('deepgram');
  });

  test.each(['https://api.deepgram.com/v1', 'https://api.deepgram.com/v1/'])(
    'base URL normalization strips a trailing /v1 (%s)',
    (configured) => {
      const model = new DeepgramTextToSpeechModel(undefined, {
        apiKey: 'k',
        baseUrl: configured,
      });
      expect(model.baseUrl).toBe('https://api.deepgram.com');
    },
  );

  test('generateSpeech posts text with model and encoding query params', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new DeepgramTextToSpeechModel('aura-2-thalia-en', { apiKey: 'k' });

    const response = await model.generateSpeech('Hello', 'aura-2-luna-en');

    const request = mock.requests[0]!;
    const url = new URL(request.url);
    expect(`${url.origin}${url.pathname}`).toBe('https://api.deepgram.com/v1/speak');
    expect(url.searchParams.get('model')).toBe('aura-2-luna-en');
    expect(url.searchParams.get('encoding')).toBe('mp3');
    expect(request.headers.authorization).toBe('Token k');
    expect(request.json).toEqual({ text: 'Hello' });

    expect(response.audioData).toEqual(AUDIO);
    expect(response.contentType).toBe('audio/mp3');
    expect(response.model).toBe('aura-2-luna-en');
    expect(response.voice).toBe('aura-2-luna-en');
    expect(response.provider).toBe('deepgram');
  });

  test('voice defaults to the model name when empty', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new DeepgramTextToSpeechModel('aura-2-zeus-en', { apiKey: 'k' });

    const response = await model.generateSpeech('Hello', '');

    expect(new URL(mock.requests[0]!.url).searchParams.get('model')).toBe('aura-2-zeus-en');
    expect(response.voice).toBe('aura-2-zeus-en');
  });

  test('encoding override and extra params are forwarded', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new DeepgramTextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateSpeech('Hi', 'aura-2-thalia-en', {
      encoding: 'linear16',
      sampleRate: 24000,
      speed: 1.2,
    });

    const params = new URL(mock.requests[0]!.url).searchParams;
    expect(params.get('encoding')).toBe('linear16');
    expect(params.get('sample_rate')).toBe('24000');
    expect(params.get('speed')).toBe('1.2');
    expect(response.contentType).toBe('audio/linear16');
  });

  test('container overrides the content type', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO, 'audio/ogg'));
    const model = new DeepgramTextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateSpeech('Hi', 'aura-2-thalia-en', {
      encoding: 'opus',
      container: 'ogg',
    });

    const params = new URL(mock.requests[0]!.url).searchParams;
    expect(params.get('container')).toBe('ogg');
    expect(response.contentType).toBe('audio/ogg');
  });

  test('saves audio to outputFile', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new DeepgramTextToSpeechModel(undefined, { apiKey: 'k' });
    const dir = mkdtempSync(join(tmpdir(), 'esperanto-tts-'));
    try {
      const outputFile = join(dir, 'out.mp3');
      await model.generateSpeech('Hi', 'aura-2-thalia-en', { outputFile });
      expect(new Uint8Array(readFileSync(outputFile))).toEqual(AUDIO);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('API errors keep the canonical Deepgram message', async () => {
    mock = mockFetch(() => errorResponse(400, JSON.stringify({ err_msg: 'Bad model' })));
    const model = new DeepgramTextToSpeechModel(undefined, { apiKey: 'k' });

    await expect(model.generateSpeech('Hi', 'nope')).rejects.toThrow(
      'Deepgram API error: Bad model',
    );
  });

  test('transport errors are wrapped as failed generation', async () => {
    mock = mockFetch(() => {
      throw new Error('network down');
    });
    const model = new DeepgramTextToSpeechModel(undefined, { apiKey: 'k' });

    await expect(model.generateSpeech('Hi', 'aura-2-thalia-en')).rejects.toThrow(
      'Failed to generate speech: network down',
    );
  });

  test('getAvailableVoices exposes the Aura catalog and listModels mirrors it', async () => {
    const model = new DeepgramTextToSpeechModel(undefined, { apiKey: 'k' });
    const voices = await model.getAvailableVoices();
    expect(Object.keys(voices).length).toBe(103);
    expect(voices['aura-2-thalia-en']).toEqual({
      name: 'Thalia',
      id: 'aura-2-thalia-en',
      gender: 'FEMALE',
      languageCode: 'en',
    });
    expect(voices['aura-zeus-en']!.name).toBe('Zeus (Aura-1)');

    const models = await model.listModels();
    expect(models.length).toBe(103);
    expect(models[0]).toEqual({ id: 'aura-2-thalia-en', ownedBy: 'deepgram', contextWindow: null });
  });
});
