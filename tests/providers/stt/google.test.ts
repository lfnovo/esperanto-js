import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Buffer } from 'node:buffer';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GoogleSpeechToTextModel } from '../../../src/providers/stt/google.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

function geminiTextResponse(text: string): Response {
  return jsonResponse({ candidates: [{ content: { parts: [{ text }] } }] });
}

describe('GoogleSpeechToTextModel', () => {
  let mock: FetchMock | null = null;
  let dir: string;
  let audioFile: string;
  const savedEnv = {
    GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_API_BASE_URL: process.env.GEMINI_API_BASE_URL,
  };

  beforeEach(() => {
    delete process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_BASE_URL;
    dir = mkdtempSync(join(tmpdir(), 'esperanto-stt-'));
    audioFile = join(dir, 'speech.mp3');
    writeFileSync(audioFile, 'fake mp3');
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    rmSync(dir, { recursive: true, force: true });
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  test('throws when no API key is available', () => {
    expect(() => new GoogleSpeechToTextModel()).toThrow('Google API key not found');
  });

  test('resolves GOOGLE_API_KEY then GEMINI_API_KEY', () => {
    process.env.GEMINI_API_KEY = 'gem';
    expect(new GoogleSpeechToTextModel().apiKey).toBe('gem');
    process.env.GOOGLE_API_KEY = 'goog';
    expect(new GoogleSpeechToTextModel().apiKey).toBe('goog');
  });

  test('init composes /v1beta base URL and defaults model', () => {
    const model = new GoogleSpeechToTextModel(undefined, { apiKey: 'k' });
    expect(model.baseUrl).toBe('https://generativelanguage.googleapis.com/v1beta');
    expect(model.getModelName()).toBe('gemini-2.5-flash');
    expect(model.provider).toBe('google');
  });

  test('transcribe posts inline base64 audio to generateContent', async () => {
    mock = mockFetch(() => geminiTextResponse('Transcribed text'));
    const model = new GoogleSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile);

    const request = mock.requests[0]!;
    expect(request.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=k',
    );
    const payload = request.json as {
      contents: Array<{
        parts: [{ text: string }, { inline_data: { mime_type: string; data: string } }];
      }>;
    };
    const [textPart, audioPart] = payload.contents[0]!.parts;
    expect(textPart.text).toBe('Generate a transcript of the speech in this audio file.');
    expect(audioPart.inline_data.mime_type).toBe('audio/mp3');
    expect(Buffer.from(audioPart.inline_data.data, 'base64').toString()).toBe('fake mp3');

    expect(response.text).toBe('Transcribed text');
    expect(response.language).toBeNull();
    expect(response.duration).toBeNull();
    expect(response.segments).toBeNull();
    expect(response.usage).toBeNull();
    expect(response.model).toBe('gemini-2.5-flash');
    expect(response.provider).toBe('google');
  });

  test('language and prompt are folded into the text prompt', async () => {
    mock = mockFetch(() => geminiTextResponse('Ola'));
    const model = new GoogleSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile, {
      language: 'pt',
      prompt: 'Podcast intro.',
    });

    const payload = mock.requests[0]!.json as {
      contents: Array<{ parts: Array<{ text?: string }> }>;
    };
    expect(payload.contents[0]!.parts[0]!.text).toBe(
      'Generate a transcript of the speech in this audio file. The audio is in pt language. Podcast intro.',
    );
    expect(response.language).toBe('pt');
  });

  test('unsupported audio extension throws', async () => {
    const model = new GoogleSpeechToTextModel(undefined, { apiKey: 'k' });
    const badFile = join(dir, 'clip.webm');
    writeFileSync(badFile, 'x');

    await expect(model.transcribe(badFile)).rejects.toThrow('Unsupported audio format: .webm');
  });

  test('raw bytes default to audio.mp3 and audio/mp3 mime', async () => {
    mock = mockFetch(() => geminiTextResponse('x'));
    const model = new GoogleSpeechToTextModel(undefined, { apiKey: 'k' });

    await model.transcribe(new TextEncoder().encode('bytes'));

    const payload = mock.requests[0]!.json as {
      contents: Array<{ parts: Array<{ inline_data?: { mime_type: string } }> }>;
    };
    expect(payload.contents[0]!.parts[1]!.inline_data!.mime_type).toBe('audio/mp3');
  });

  test('unexpected response structure raises a parse error', async () => {
    mock = mockFetch(() => jsonResponse({ candidates: [] }));
    const model = new GoogleSpeechToTextModel(undefined, { apiKey: 'k' });

    await expect(model.transcribe(audioFile)).rejects.toThrow(
      'Failed to parse transcription from response',
    );
  });

  test('API errors surface the Google message', async () => {
    mock = mockFetch(() =>
      errorResponse(400, JSON.stringify({ error: { message: 'Invalid audio' } })),
    );
    const model = new GoogleSpeechToTextModel(undefined, { apiKey: 'k' });

    await expect(model.transcribe(audioFile)).rejects.toThrow(
      'Google API error: Invalid audio',
    );
  });

  test('listModels returns Gemini models with context windows', async () => {
    const model = new GoogleSpeechToTextModel(undefined, { apiKey: 'k' });
    expect(await model.listModels()).toEqual([
      { id: 'gemini-2.5-flash', ownedBy: 'Google', contextWindow: 1000000 },
      { id: 'gemini-2.0-flash', ownedBy: 'Google', contextWindow: 1000000 },
    ]);
  });
});
