import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ElevenLabsTextToSpeechModel } from '../../../src/providers/tts/elevenlabs.js';
import {
  binaryResponse,
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const AUDIO = new TextEncoder().encode('11labs-audio');

describe('ElevenLabsTextToSpeechModel', () => {
  let mock: FetchMock | null = null;
  const savedKey = process.env.ELEVENLABS_API_KEY;

  beforeEach(() => {
    delete process.env.ELEVENLABS_API_KEY;
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    if (savedKey === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = savedKey;
  });

  test('throws when no API key is available', () => {
    expect(() => new ElevenLabsTextToSpeechModel()).toThrow('ElevenLabs API key not provided');
  });

  test('init resolves env key and defaults', () => {
    process.env.ELEVENLABS_API_KEY = 'env-key';
    const model = new ElevenLabsTextToSpeechModel();
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.elevenlabs.io');
    expect(model.getModelName()).toBe('eleven_multilingual_v2');
    expect(model.provider).toBe('elevenlabs');
  });

  test('generateSpeech sends payload with default voice settings', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new ElevenLabsTextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateSpeech('Hello', 'Aria');

    const request = mock.requests[0]!;
    expect(request.url).toBe(
      'https://api.elevenlabs.io/v1/text-to-speech/Aria?output_format=mp3_44100_128',
    );
    expect(request.headers['xi-api-key']).toBe('k');
    expect(request.json).toEqual({
      text: 'Hello',
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
        style: 0.0,
        use_speaker_boost: true,
      },
    });

    expect(response.audioData).toEqual(AUDIO);
    expect(response.contentType).toBe('audio/mp3');
    expect(response.model).toBe('eleven_multilingual_v2');
    expect(response.voice).toBe('Aria');
    expect(response.provider).toBe('elevenlabs');
  });

  test('custom voiceSettings are merged over defaults', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new ElevenLabsTextToSpeechModel(undefined, {
      apiKey: 'k',
      voiceSettings: { stability: 0.9 },
    });

    await model.generateSpeech('Hi', 'Aria');

    const payload = mock.requests[0]!.json as { voice_settings: Record<string, unknown> };
    expect(payload.voice_settings.stability).toBe(0.9);
    expect(payload.voice_settings.similarity_boost).toBe(0.75);
  });

  test('saves audio to outputFile', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new ElevenLabsTextToSpeechModel(undefined, { apiKey: 'k' });
    const dir = mkdtempSync(join(tmpdir(), 'esperanto-tts-'));
    try {
      const outputFile = join(dir, 'out.mp3');
      await model.generateSpeech('Hi', 'Aria', { outputFile });
      expect(new Uint8Array(readFileSync(outputFile))).toEqual(AUDIO);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('getAvailableVoices maps the /v1/voices response', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        voices: [
          {
            voice_id: 'abc123',
            name: 'Aria',
            labels: { gender: 'female', language: 'en' },
            description: 'A warm voice',
            preview_url: 'https://example.com/aria.mp3',
          },
          { voice_id: 'def456', name: 'Bob' },
        ],
      }),
    );
    const model = new ElevenLabsTextToSpeechModel(undefined, { apiKey: 'k' });

    const voices = await model.getAvailableVoices();

    expect(mock.requests[0]!.url).toBe('https://api.elevenlabs.io/v1/voices');
    expect(voices.abc123).toEqual({
      name: 'Aria',
      id: 'abc123',
      gender: 'FEMALE',
      languageCode: 'en',
      description: 'A warm voice',
      previewUrl: 'https://example.com/aria.mp3',
    });
    expect(voices.def456!.gender).toBe('UNKNOWN');
  });

  test('API errors surface the detail message', async () => {
    mock = mockFetch(() =>
      errorResponse(401, JSON.stringify({ detail: { message: 'Invalid key' } })),
    );
    const model = new ElevenLabsTextToSpeechModel(undefined, { apiKey: 'bad' });

    await expect(model.generateSpeech('Hi', 'Aria')).rejects.toThrow(
      'ElevenLabs API error: Invalid key',
    );
  });

  test('listModels returns empty list and SSML tags are limited', async () => {
    const model = new ElevenLabsTextToSpeechModel(undefined, { apiKey: 'k' });
    expect(await model.listModels()).toEqual([]);
    expect(model.getSupportedTags()).toEqual(['speak', 'break', 'emphasis', 'prosody']);
  });
});
