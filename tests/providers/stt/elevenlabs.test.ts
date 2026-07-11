import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ElevenLabsSpeechToTextModel } from '../../../src/providers/stt/elevenlabs.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

describe('ElevenLabsSpeechToTextModel', () => {
  let mock: FetchMock | null = null;
  let dir: string;
  const savedKey = process.env.ELEVENLABS_API_KEY;

  beforeEach(() => {
    delete process.env.ELEVENLABS_API_KEY;
    dir = mkdtempSync(join(tmpdir(), 'esperanto-stt-'));
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    rmSync(dir, { recursive: true, force: true });
    if (savedKey === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = savedKey;
  });

  function writeAudio(name: string): string {
    const path = join(dir, name);
    writeFileSync(path, 'audio-bytes');
    return path;
  }

  test('throws when no API key is available', () => {
    expect(() => new ElevenLabsSpeechToTextModel()).toThrow('ElevenLabs API key not found');
  });

  test('init resolves env key and defaults', () => {
    process.env.ELEVENLABS_API_KEY = 'env-key';
    const model = new ElevenLabsSpeechToTextModel();
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.elevenlabs.io/v1');
    expect(model.getModelName()).toBe('scribe_v1');
    expect(model.provider).toBe('elevenlabs');
  });

  test('transcribe posts multipart form data with model_id', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'Hello from Scribe' }));
    const model = new ElevenLabsSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(writeAudio('speech.mp3'));

    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.elevenlabs.io/v1/speech-to-text');
    expect(request.headers['xi-api-key']).toBe('k');

    const formData = request.formData!;
    expect(formData.get('model_id')).toBe('scribe_v1');
    // ElevenLabs STT doesn't support language or prompt.
    expect(formData.get('language')).toBeNull();
    expect(formData.get('prompt')).toBeNull();
    const file = formData.get('file') as File;
    expect(file.name).toBe('speech.mp3');
    expect(file.type).toBe('audio/mpeg');

    expect(response.text).toBe('Hello from Scribe');
    expect(response.language).toBeNull();
    expect(response.duration).toBeNull();
    expect(response.segments).toBeNull();
    expect(response.usage).toBeNull();
    expect(response.model).toBe('scribe_v1');
    expect(response.provider).toBe('elevenlabs');
  });

  test('language option is echoed back (not detected by the provider)', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'Oi' }));
    const model = new ElevenLabsSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(writeAudio('speech.mp3'), { language: 'pt' });
    expect(response.language).toBe('pt');
  });

  test.each([
    ['clip.wav', 'audio/wav'],
    ['clip.flac', 'audio/flac'],
    ['clip.ogg', 'audio/ogg'],
    ['clip.xyz', 'audio/mpeg'],
  ])('content type is guessed from the filename (%s)', async (name, expected) => {
    mock = mockFetch(() => jsonResponse({ text: 'x' }));
    const model = new ElevenLabsSpeechToTextModel(undefined, { apiKey: 'k' });

    await model.transcribe(writeAudio(name));

    const file = mock.requests[0]!.formData!.get('file') as File;
    expect(file.type).toBe(expected);
  });

  test('API errors surface the detail message', async () => {
    mock = mockFetch(() =>
      errorResponse(401, JSON.stringify({ detail: { message: 'Invalid key' } })),
    );
    const model = new ElevenLabsSpeechToTextModel(undefined, { apiKey: 'bad' });

    await expect(model.transcribe(writeAudio('a.mp3'))).rejects.toThrow(
      'ElevenLabs API error: Invalid key',
    );
  });

  test('listModels returns the Scribe models', async () => {
    const model = new ElevenLabsSpeechToTextModel(undefined, { apiKey: 'k' });
    expect(await model.listModels()).toEqual([
      { id: 'scribe_v1', ownedBy: 'ElevenLabs', contextWindow: null },
      { id: 'scribe_v1_experimental', ownedBy: 'ElevenLabs', contextWindow: null },
    ]);
  });
});
