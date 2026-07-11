import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GroqSpeechToTextModel } from '../../../src/providers/stt/groq.js';
import { jsonResponse, mockFetch, type FetchMock } from '../../helpers/mock-fetch.js';

describe('GroqSpeechToTextModel', () => {
  let mock: FetchMock | null = null;
  let dir: string;
  let audioFile: string;
  const savedEnv = {
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  };

  beforeEach(() => {
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENAI_API_KEY;
    dir = mkdtempSync(join(tmpdir(), 'esperanto-stt-'));
    audioFile = join(dir, 'speech.mp3');
    writeFileSync(audioFile, 'fake mp3 bytes');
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

  test('throws when no API key is available (ignores OPENAI_API_KEY)', () => {
    process.env.OPENAI_API_KEY = 'not-groq';
    expect(() => new GroqSpeechToTextModel()).toThrow('Groq API key not found');
  });

  test('init resolves GROQ_API_KEY and Groq base URL', () => {
    process.env.GROQ_API_KEY = 'groq-key';
    const model = new GroqSpeechToTextModel();
    expect(model.apiKey).toBe('groq-key');
    expect(model.baseUrl).toBe('https://api.groq.com/openai/v1');
    expect(model.getModelName()).toBe('whisper-large-v3');
    expect(model.provider).toBe('groq');
  });

  test('config apiKey and baseUrl override env and defaults', () => {
    const model = new GroqSpeechToTextModel('whisper-large-v3-turbo', {
      apiKey: 'cfg-key',
      baseUrl: 'https://proxy.groq.example/v1/',
    });
    expect(model.apiKey).toBe('cfg-key');
    expect(model.baseUrl).toBe('https://proxy.groq.example/v1');
    expect(model.getModelName()).toBe('whisper-large-v3-turbo');
  });

  test('transcribe posts to Groq endpoint with verbose_json and maps segments', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        text: 'Hello',
        language: 'english',
        duration: 1.2,
        segments: [{ id: 0, start: 0, end: 1.2, text: 'Hello', avg_logprob: -0.1 }],
      }),
    );
    const model = new GroqSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile, { language: 'en', prompt: 'ctx' });

    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.groq.com/openai/v1/audio/transcriptions');
    expect(request.headers.authorization).toBe('Bearer k');
    const formData = request.formData!;
    expect(formData.get('model')).toBe('whisper-large-v3');
    expect(formData.get('response_format')).toBe('verbose_json');
    expect(formData.get('language')).toBe('en');
    expect(formData.get('prompt')).toBe('ctx');

    expect(response.text).toBe('Hello');
    expect(response.provider).toBe('groq');
    expect(response.model).toBe('whisper-large-v3');
    expect(response.duration).toBe(1.2);
    expect(response.segments!.length).toBe(1);
    expect(response.segments![0]!.metadata).toEqual({ id: 0, avg_logprob: -0.1 });
  });

  test('listModels filters whisper models owned by Groq', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [{ id: 'whisper-large-v3' }, { id: 'llama-3.1-8b-instant' }],
      }),
    );
    const model = new GroqSpeechToTextModel(undefined, { apiKey: 'k' });
    expect(await model.listModels()).toEqual([
      { id: 'whisper-large-v3', ownedBy: 'Groq', contextWindow: null },
    ]);
  });
});
