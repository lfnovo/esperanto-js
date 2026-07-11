import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { OpenAISpeechToTextModel } from '../../../src/providers/stt/openai.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const VERBOSE_RESPONSE = {
  text: 'Hello world',
  language: 'english',
  duration: 3.5,
  segments: [
    {
      id: 0,
      seek: 0,
      start: 0.0,
      end: 2.0,
      text: 'Hello',
      tokens: [1, 2],
      temperature: 0.0,
      avg_logprob: -0.25,
      compression_ratio: 1.1,
      no_speech_prob: 0.01,
    },
    { id: 1, start: 2.0, end: 3.5, text: 'world' },
  ],
};

describe('OpenAISpeechToTextModel', () => {
  let mock: FetchMock | null = null;
  let dir: string;
  let audioFile: string;
  const savedKey = process.env.OPENAI_API_KEY;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    dir = mkdtempSync(join(tmpdir(), 'esperanto-stt-'));
    audioFile = join(dir, 'speech.mp3');
    writeFileSync(audioFile, 'fake mp3 bytes');
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    rmSync(dir, { recursive: true, force: true });
    if (savedKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = savedKey;
  });

  test('throws when no API key is available', () => {
    expect(() => new OpenAISpeechToTextModel()).toThrow('OpenAI API key not found');
  });

  test('init resolves env key and default base URL', () => {
    process.env.OPENAI_API_KEY = 'env-key';
    const model = new OpenAISpeechToTextModel();
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.openai.com/v1');
    expect(model.getModelName()).toBe('whisper-1');
    expect(model.provider).toBe('openai');
  });

  test('transcribe posts multipart form data with verbose_json', async () => {
    mock = mockFetch(() => jsonResponse(VERBOSE_RESPONSE));
    const model = new OpenAISpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile);

    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.openai.com/v1/audio/transcriptions');
    expect(request.headers.authorization).toBe('Bearer k');
    expect(request.headers['content-type']).toBeUndefined();

    const formData = request.formData!;
    expect(formData.get('model')).toBe('whisper-1');
    expect(formData.get('response_format')).toBe('verbose_json');
    const file = formData.get('file') as File;
    expect(file.name).toBe('speech.mp3');
    expect(file.type).toBe('audio/mpeg');
    expect(await file.text()).toBe('fake mp3 bytes');

    expect(response.text).toBe('Hello world');
    expect(response.language).toBe('english');
    expect(response.duration).toBe(3.5);
    expect(response.model).toBe('whisper-1');
    expect(response.provider).toBe('openai');
    expect(response.usage).toBeNull();
  });

  test('segments are mapped with whisper metadata keys', async () => {
    mock = mockFetch(() => jsonResponse(VERBOSE_RESPONSE));
    const model = new OpenAISpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile);

    expect(response.segments!.length).toBe(2);
    const first = response.segments![0]!;
    expect(first.text).toBe('Hello');
    expect(first.start).toBe(0);
    expect(first.end).toBe(2);
    expect(first.metadata).toEqual({
      id: 0,
      seek: 0,
      tokens: [1, 2],
      temperature: 0.0,
      avg_logprob: -0.25,
      compression_ratio: 1.1,
      no_speech_prob: 0.01,
    });
    // Segment fields never leak as first-class properties.
    expect('avg_logprob' in first).toBe(false);
  });

  test('segments stay null when the provider returns none', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'Hi' }));
    const model = new OpenAISpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile);
    expect(response.segments).toBeNull();
    expect(response.duration).toBeNull();
  });

  test('language and prompt options are forwarded and language falls back', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'Hola' }));
    const model = new OpenAISpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile, {
      language: 'es',
      prompt: 'Spanish audio',
    });

    const formData = mock.requests[0]!.formData!;
    expect(formData.get('language')).toBe('es');
    expect(formData.get('prompt')).toBe('Spanish audio');
    expect(response.language).toBe('es');
  });

  test('raw bytes input uses the filename hint for content type', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'Hi' }));
    const model = new OpenAISpeechToTextModel(undefined, { apiKey: 'k' });

    await model.transcribe(new TextEncoder().encode('wav bytes'), { filename: 'clip.wav' });

    const file = mock.requests[0]!.formData!.get('file') as File;
    expect(file.name).toBe('clip.wav');
    expect(file.type).toBe('audio/wav');
  });

  test('gpt-4o transcribe models request json instead of verbose_json', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'Hi' }));
    for (const modelName of ['gpt-4o-transcribe', 'gpt-4o-mini-transcribe']) {
      const model = new OpenAISpeechToTextModel(modelName, { apiKey: 'k' });
      await model.transcribe(audioFile);
    }
    expect(mock.requests[0]!.formData!.get('response_format')).toBe('json');
    expect(mock.requests[1]!.formData!.get('response_format')).toBe('json');
  });

  test('API errors surface the OpenAI message', async () => {
    mock = mockFetch(() =>
      errorResponse(401, JSON.stringify({ error: { message: 'Bad key' } })),
    );
    const model = new OpenAISpeechToTextModel(undefined, { apiKey: 'bad' });

    await expect(model.transcribe(audioFile)).rejects.toThrow('OpenAI API error: Bad key');
  });

  test('listModels filters whisper models and swallows failures', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'whisper-1', owned_by: 'openai' },
          { id: 'gpt-4o', owned_by: 'openai' },
        ],
      }),
    );
    const model = new OpenAISpeechToTextModel(undefined, { apiKey: 'k' });
    expect(await model.listModels()).toEqual([
      { id: 'whisper-1', ownedBy: 'openai', contextWindow: null },
    ]);
    mock.restore();

    mock = mockFetch(() => errorResponse(401, 'no'));
    expect(await model.listModels()).toEqual([]);
  });
});
