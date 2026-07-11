import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MistralSpeechToTextModel } from '../../../src/providers/stt/mistral.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const VERBOSE_RESPONSE = {
  text: 'Bonjour le monde',
  language: 'fr',
  duration: 4.2,
  segments: [
    { id: 0, start: 0.0, end: 2.0, text: 'Bonjour', confidence: 0.98, speaker: 'A', language: 'fr' },
    { id: 1, start: 2.0, end: 4.2, text: 'le monde' },
  ],
  usage: {
    prompt_audio_seconds: 4,
    prompt_tokens: 10,
    completion_tokens: 5,
    total_tokens: 15,
  },
};

describe('MistralSpeechToTextModel', () => {
  let mock: FetchMock | null = null;
  let dir: string;
  let audioFile: string;
  const savedKey = process.env.MISTRAL_API_KEY;

  beforeEach(() => {
    delete process.env.MISTRAL_API_KEY;
    dir = mkdtempSync(join(tmpdir(), 'esperanto-stt-'));
    audioFile = join(dir, 'speech.mp3');
    writeFileSync(audioFile, 'fake mp3');
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    rmSync(dir, { recursive: true, force: true });
    if (savedKey === undefined) delete process.env.MISTRAL_API_KEY;
    else process.env.MISTRAL_API_KEY = savedKey;
  });

  test('throws when no API key is available', () => {
    expect(() => new MistralSpeechToTextModel()).toThrow('Mistral API key not found');
  });

  test('init resolves env key and defaults', () => {
    process.env.MISTRAL_API_KEY = 'env-key';
    const model = new MistralSpeechToTextModel();
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.mistral.ai/v1');
    expect(model.getModelName()).toBe('voxtral-mini-latest');
    expect(model.provider).toBe('mistral');
  });

  test('transcribe posts multipart WITHOUT response_format', async () => {
    mock = mockFetch(() => jsonResponse(VERBOSE_RESPONSE));
    const model = new MistralSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile, { language: 'fr', prompt: 'ctx' });

    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.mistral.ai/v1/audio/transcriptions');
    expect(request.headers.authorization).toBe('Bearer k');

    const formData = request.formData!;
    expect(formData.get('model')).toBe('voxtral-mini-latest');
    // Mistral rejects response_format — it must never be sent.
    expect(formData.get('response_format')).toBeNull();
    expect(formData.get('language')).toBe('fr');
    expect(formData.get('prompt')).toBe('ctx');

    expect(response.text).toBe('Bonjour le monde');
    expect(response.language).toBe('fr');
    expect(response.duration).toBe(4.2);
    expect(response.model).toBe('voxtral-mini-latest');
    expect(response.provider).toBe('mistral');
  });

  test('segments are mapped with Mistral metadata keys', async () => {
    mock = mockFetch(() => jsonResponse(VERBOSE_RESPONSE));
    const model = new MistralSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile);

    expect(response.segments!.length).toBe(2);
    expect(response.segments![0]!.metadata).toEqual({
      id: 0,
      confidence: 0.98,
      speaker: 'A',
      language: 'fr',
    });
    expect(response.segments![1]!.metadata).toEqual({ id: 1 });
  });

  test('usage is populated from the Mistral usage block', async () => {
    mock = mockFetch(() => jsonResponse(VERBOSE_RESPONSE));
    const model = new MistralSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile);
    expect(response.usage).toEqual({
      inputSeconds: 4,
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
    });
  });

  test('usage and segments stay null when absent', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'plain' }));
    const model = new MistralSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile);
    expect(response.usage).toBeNull();
    expect(response.segments).toBeNull();
  });

  test('wav filename produces audio/wav content type', async () => {
    mock = mockFetch(() => jsonResponse({ text: 'x' }));
    const wavFile = join(dir, 'clip.wav');
    writeFileSync(wavFile, 'wav');
    const model = new MistralSpeechToTextModel(undefined, { apiKey: 'k' });

    await model.transcribe(wavFile);
    const file = mock.requests[0]!.formData!.get('file') as File;
    expect(file.type).toBe('audio/wav');
    expect(file.name).toBe('clip.wav');
  });

  test('API errors surface the Mistral message', async () => {
    mock = mockFetch(() =>
      errorResponse(422, JSON.stringify({ error: { message: 'Invalid model' } })),
    );
    const model = new MistralSpeechToTextModel(undefined, { apiKey: 'k' });

    await expect(model.transcribe(audioFile)).rejects.toThrow(
      'Mistral API error: Invalid model',
    );
  });

  test('listModels returns the Voxtral models', async () => {
    const model = new MistralSpeechToTextModel(undefined, { apiKey: 'k' });
    expect(await model.listModels()).toEqual([
      { id: 'voxtral-mini-latest', ownedBy: 'mistralai', contextWindow: null },
      { id: 'voxtral-small-latest', ownedBy: 'mistralai', contextWindow: null },
    ]);
  });
});
