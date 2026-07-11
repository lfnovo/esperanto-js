import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { OpenAICompatibleSpeechToTextModel } from '../../../src/providers/stt/openai-compatible.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const ENV_KEYS = [
  'OPENAI_COMPATIBLE_BASE_URL',
  'OPENAI_COMPATIBLE_BASE_URL_STT',
  'OPENAI_COMPATIBLE_API_KEY',
  'OPENAI_COMPATIBLE_API_KEY_STT',
] as const;

describe('OpenAICompatibleSpeechToTextModel', () => {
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

  test('throws when no base URL is available', () => {
    expect(() => new OpenAICompatibleSpeechToTextModel()).toThrow(
      'OpenAI-compatible base URL is required',
    );
  });

  test('init defaults api key and strips trailing slash', () => {
    const model = new OpenAICompatibleSpeechToTextModel('faster-whisper', {
      baseUrl: 'http://localhost:8000/',
    });
    expect(model.baseUrl).toBe('http://localhost:8000');
    expect(model.apiKey).toBe('not-required');
    expect(model.getModelName()).toBe('faster-whisper');
    expect(model.provider).toBe('openai-compatible');
  });

  test('modality-specific env vars take precedence over generic ones', () => {
    process.env.OPENAI_COMPATIBLE_BASE_URL = 'http://generic:8000';
    process.env.OPENAI_COMPATIBLE_BASE_URL_STT = 'http://stt:8000';
    process.env.OPENAI_COMPATIBLE_API_KEY = 'generic-key';
    process.env.OPENAI_COMPATIBLE_API_KEY_STT = 'stt-key';

    const model = new OpenAICompatibleSpeechToTextModel();
    expect(model.baseUrl).toBe('http://stt:8000');
    expect(model.apiKey).toBe('stt-key');
    expect(model.getModelName()).toBe('whisper-1');
  });

  test('transcribe posts multipart form data without response_format', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'Local transcription' }));
    const model = new OpenAICompatibleSpeechToTextModel(undefined, {
      baseUrl: 'http://localhost:8000',
      apiKey: 'k',
    });

    const response = await model.transcribe(audioFile, { language: 'en', prompt: 'ctx' });

    const request = mock.requests[0]!;
    expect(request.url).toBe('http://localhost:8000/audio/transcriptions');
    expect(request.headers.authorization).toBe('Bearer k');

    const formData = request.formData!;
    expect(formData.get('model')).toBe('whisper-1');
    expect(formData.get('response_format')).toBeNull();
    expect(formData.get('language')).toBe('en');
    expect(formData.get('prompt')).toBe('ctx');

    expect(response.text).toBe('Local transcription');
    expect(response.language).toBe('en');
    expect(response.segments).toBeNull();
    expect(response.usage).toBeNull();
    expect(response.model).toBe('whisper-1');
    expect(response.provider).toBe('openai-compatible');
  });

  test('transcribe accepts raw bytes with a filename hint', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'x' }));
    const model = new OpenAICompatibleSpeechToTextModel(undefined, {
      baseUrl: 'http://localhost:8000',
    });

    await model.transcribe(new TextEncoder().encode('bytes'), { filename: 'in.wav' });

    const file = mock.requests[0]!.formData!.get('file') as File;
    expect(file.name).toBe('in.wav');
    expect(file.type).toBe('audio/wav');
  });

  test('errors are wrapped with a transcription failure message', async () => {
    mock = mockFetch(() => errorResponse(500, JSON.stringify({ message: 'server exploded' })));
    const model = new OpenAICompatibleSpeechToTextModel(undefined, {
      baseUrl: 'http://localhost:8000',
    });

    await expect(model.transcribe(audioFile)).rejects.toThrow(
      'Failed to transcribe audio: OpenAI-compatible STT endpoint error: server exploded',
    );
  });

  test('listModels maps /models and falls back to empty on failure', async () => {
    mock = mockFetch(() => jsonResponse({ data: [{ id: 'faster-whisper' }] }));
    const model = new OpenAICompatibleSpeechToTextModel(undefined, {
      baseUrl: 'http://localhost:8000',
    });
    expect(await model.listModels()).toEqual([
      { id: 'faster-whisper', ownedBy: 'custom', contextWindow: null },
    ]);
    mock.restore();

    mock = mockFetch(() => errorResponse(404, 'nope'));
    expect(await model.listModels()).toEqual([]);
  });
});
