import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Buffer } from 'node:buffer';

import { GoogleTextToSpeechModel } from '../../../src/providers/tts/google.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const PCM = new TextEncoder().encode('pcm-data');
const PCM_B64 = Buffer.from(PCM).toString('base64');

function geminiAudioResponse(): Response {
  return jsonResponse({
    candidates: [{ content: { parts: [{ inlineData: { data: PCM_B64 } }] } }],
  });
}

describe('GoogleTextToSpeechModel', () => {
  let mock: FetchMock | null = null;
  const savedEnv = {
    GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_API_BASE_URL: process.env.GEMINI_API_BASE_URL,
  };

  beforeEach(() => {
    delete process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_BASE_URL;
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
    expect(() => new GoogleTextToSpeechModel()).toThrow('Google API key not found');
  });

  test('falls back to GEMINI_API_KEY and composes /v1beta base URL', () => {
    process.env.GEMINI_API_KEY = 'gem-key';
    const model = new GoogleTextToSpeechModel();
    expect(model.apiKey).toBe('gem-key');
    expect(model.baseUrl).toBe('https://generativelanguage.googleapis.com/v1beta');
    expect(model.getModelName()).toBe('gemini-3.1-flash-tts-preview');
  });

  test('GEMINI_API_BASE_URL overrides the API host', () => {
    process.env.GEMINI_API_BASE_URL = 'https://proxy.example.com/';
    const model = new GoogleTextToSpeechModel(undefined, { apiKey: 'k' });
    expect(model.baseUrl).toBe('https://proxy.example.com/v1beta');
  });

  test('generateSpeech on default model omits systemInstruction and converts PCM to WAV', async () => {
    mock = mockFetch(() => geminiAudioResponse());
    const model = new GoogleTextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateSpeech('Hello', 'kore');

    const request = mock.requests[0]!;
    expect(request.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-tts-preview:generateContent?key=k',
    );
    const payload = request.json as Record<string, unknown>;
    expect(payload.systemInstruction).toBeUndefined();
    expect(payload.contents).toEqual([{ parts: [{ text: 'Hello' }] }]);
    expect(payload.generationConfig).toEqual({
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'kore' } } },
    });

    // WAV container: RIFF header + 44-byte header + PCM payload
    expect(response.contentType).toBe('audio/wav');
    expect(response.audioData.length).toBe(44 + PCM.length);
    expect(new TextDecoder().decode(response.audioData.slice(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(response.audioData.slice(8, 12))).toBe('WAVE');
    expect(response.audioData.slice(44)).toEqual(PCM);
    expect(response.voice).toBe('kore');
    expect(response.provider).toBe('google');
  });

  test('legacy gemini-2.5 models include systemInstruction', async () => {
    mock = mockFetch(() => geminiAudioResponse());
    const model = new GoogleTextToSpeechModel('gemini-2.5-flash-preview-tts', { apiKey: 'k' });

    await model.generateSpeech('Hello', 'puck');

    const payload = mock.requests[0]!.json as Record<string, unknown>;
    expect(payload.systemInstruction).toEqual({
      parts: [{ text: 'Read aloud the following text.' }],
    });
  });

  test('generateMultiSpeakerSpeech builds speakerVoiceConfigs', async () => {
    mock = mockFetch(() => geminiAudioResponse());
    const model = new GoogleTextToSpeechModel(undefined, { apiKey: 'k' });

    const response = await model.generateMultiSpeakerSpeech('Joe: hi\nJane: hello', [
      { speaker: 'Joe', voice: 'Kore' },
      { speaker: 'Jane', voice: 'Puck' },
    ]);

    const payload = mock.requests[0]!.json as {
      generationConfig: { speechConfig: Record<string, unknown> };
      systemInstruction?: unknown;
    };
    expect(payload.systemInstruction).toBeUndefined();
    expect(payload.generationConfig.speechConfig).toEqual({
      multiSpeakerVoiceConfig: {
        speakerVoiceConfigs: [
          { speaker: 'Joe', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
          { speaker: 'Jane', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } },
        ],
      },
    });
    expect(response.voice).toBe('multi-speaker');
  });

  test('getAvailableVoices returns the prebuilt voice catalog', async () => {
    const model = new GoogleTextToSpeechModel(undefined, { apiKey: 'k' });
    const voices = await model.getAvailableVoices();
    expect(Object.keys(voices).length).toBe(30);
    expect(voices.kore).toEqual({
      name: 'InformativeKore',
      id: 'kore',
      gender: 'FEMALE',
      description: 'InformativeKore',
    });
  });

  test('listModels returns hardcoded Gemini TTS models', async () => {
    const model = new GoogleTextToSpeechModel(undefined, { apiKey: 'k' });
    const models = await model.listModels();
    expect(models.map((m) => m.id)).toEqual([
      'gemini-3.1-flash-tts-preview',
      'gemini-2.5-flash-preview-tts',
      'gemini-2.5-pro-preview-tts',
    ]);
    expect(models[0]!.ownedBy).toBe('Google');
  });

  test('API errors surface the error message', async () => {
    mock = mockFetch(() =>
      errorResponse(400, JSON.stringify({ error: { message: 'Invalid voice' } })),
    );
    const model = new GoogleTextToSpeechModel(undefined, { apiKey: 'k' });

    await expect(model.generateSpeech('Hi', 'nonexistent')).rejects.toThrow(
      'Google API error: Invalid voice',
    );
  });
});
