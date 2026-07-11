import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Buffer } from 'node:buffer';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MistralTextToSpeechModel } from '../../../src/providers/tts/mistral.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const AUDIO = new TextEncoder().encode('mistral-audio');
const AUDIO_B64 = Buffer.from(AUDIO).toString('base64');

describe('MistralTextToSpeechModel', () => {
  let mock: FetchMock | null = null;
  const savedKey = process.env.MISTRAL_API_KEY;

  beforeEach(() => {
    delete process.env.MISTRAL_API_KEY;
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    if (savedKey === undefined) delete process.env.MISTRAL_API_KEY;
    else process.env.MISTRAL_API_KEY = savedKey;
  });

  test('throws when no API key is available', () => {
    expect(() => new MistralTextToSpeechModel()).toThrow('Mistral API key not found');
  });

  test('init resolves env key and defaults', () => {
    process.env.MISTRAL_API_KEY = 'env-key';
    const model = new MistralTextToSpeechModel();
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.mistral.ai/v1');
    expect(model.getModelName()).toBe('voxtral-mini-tts-2603');
  });

  test('generateSpeech posts JSON and decodes the base64 audio_data response', async () => {
    mock = mockFetch(() => jsonResponse({ audio_data: AUDIO_B64 }));
    const model = new MistralTextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateSpeech('Hello', 'voice-1');

    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.mistral.ai/v1/audio/speech');
    expect(request.headers.authorization).toBe('Bearer k');
    expect(request.json).toEqual({
      model: 'voxtral-mini-tts-2603',
      input: 'Hello',
      voice_id: 'voice-1',
      response_format: 'mp3',
    });

    expect(response.audioData).toEqual(AUDIO);
    expect(response.contentType).toBe('audio/mp3');
    expect(response.model).toBe('voxtral-mini-tts-2603');
    expect(response.voice).toBe('voice-1');
    expect(response.provider).toBe('mistral');
    expect(response.metadata).toEqual({ text: 'Hello' });
  });

  test('responseFormat option changes wire format and content type', async () => {
    mock = mockFetch(() => jsonResponse({ audio_data: AUDIO_B64 }));
    const model = new MistralTextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateSpeech('Hi', 'v', { responseFormat: 'wav' });

    expect((mock.requests[0]!.json as Record<string, unknown>).response_format).toBe('wav');
    expect(response.contentType).toBe('audio/wav');
  });

  test('validates parameters before requesting', async () => {
    const model = new MistralTextToSpeechModel(undefined, { apiKey: 'k' });
    await expect(model.generateSpeech('', 'v')).rejects.toThrow(
      'Text must be a non-empty string',
    );
    await expect(model.generateSpeech('hi', '')).rejects.toThrow(
      'Voice must be a non-empty string',
    );
  });

  test('saves audio to outputFile', async () => {
    mock = mockFetch(() => jsonResponse({ audio_data: AUDIO_B64 }));
    const model = new MistralTextToSpeechModel(undefined, { apiKey: 'k' });
    const dir = mkdtempSync(join(tmpdir(), 'esperanto-tts-'));
    try {
      const outputFile = join(dir, 'out.mp3');
      await model.generateSpeech('Hi', 'v', { outputFile });
      expect(new Uint8Array(readFileSync(outputFile))).toEqual(AUDIO);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('API errors keep the canonical message', async () => {
    mock = mockFetch(() =>
      errorResponse(401, JSON.stringify({ error: { message: 'Unauthorized' } })),
    );
    const model = new MistralTextToSpeechModel(undefined, { apiKey: 'bad' });

    await expect(model.generateSpeech('Hi', 'v')).rejects.toThrow(
      'Mistral API error: Unauthorized',
    );
  });

  test('getAvailableVoices paginates and caches results', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => ({
      id: `voice-${i}`,
      name: `Voice ${i}`,
      gender: 'FEMALE',
      languages: ['en'],
    }));
    const page2 = [{ id: 'voice-100', name: 'Voice 100', languages: ['fr'] }];
    mock = mockFetch((url) =>
      url.includes('offset=0')
        ? jsonResponse({ items: page1, total: 101 })
        : jsonResponse({ items: page2, total: 101 }),
    );
    const model = new MistralTextToSpeechModel(undefined, { apiKey: 'k' });

    const voices = await model.getAvailableVoices();
    expect(mock.requests.length).toBe(2);
    expect(mock.requests[0]!.url).toBe('https://api.mistral.ai/v1/audio/voices?limit=100&offset=0');
    expect(mock.requests[1]!.url).toBe(
      'https://api.mistral.ai/v1/audio/voices?limit=100&offset=100',
    );
    expect(Object.keys(voices).length).toBe(101);
    expect(voices['voice-100']!.languageCode).toBe('fr');
    expect(voices['voice-0']!.gender).toBe('FEMALE');

    // Cached: no further requests.
    await model.getAvailableVoices();
    expect(mock.requests.length).toBe(2);
  });

  test('listModels returns the Voxtral TTS model', async () => {
    const model = new MistralTextToSpeechModel(undefined, { apiKey: 'k' });
    expect(await model.listModels()).toEqual([
      { id: 'voxtral-mini-tts-2603', ownedBy: 'mistralai', contextWindow: null },
    ]);
  });
});
