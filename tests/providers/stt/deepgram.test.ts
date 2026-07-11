import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DeepgramSpeechToTextModel } from '../../../src/providers/stt/deepgram.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const LISTEN_RESPONSE = {
  metadata: { duration: 7.5 },
  results: {
    channels: [{ alternatives: [{ transcript: 'Hello from Deepgram' }] }],
    utterances: [
      {
        transcript: 'Hello',
        start: 0.1,
        end: 1.9,
        channel: 0,
        confidence: 0.99,
        id: 'utt-1',
        speaker: 0,
      },
      { transcript: 'from Deepgram', start: 2.0, end: 7.5 },
    ],
  },
};

describe('DeepgramSpeechToTextModel', () => {
  let mock: FetchMock | null = null;
  let dir: string;
  let audioFile: string;
  const savedKey = process.env.DEEPGRAM_API_KEY;

  beforeEach(() => {
    delete process.env.DEEPGRAM_API_KEY;
    dir = mkdtempSync(join(tmpdir(), 'esperanto-stt-'));
    audioFile = join(dir, 'speech.mp3');
    writeFileSync(audioFile, 'raw mp3 bytes');
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    rmSync(dir, { recursive: true, force: true });
    if (savedKey === undefined) delete process.env.DEEPGRAM_API_KEY;
    else process.env.DEEPGRAM_API_KEY = savedKey;
  });

  test('throws when no API key is available', () => {
    expect(() => new DeepgramSpeechToTextModel()).toThrow('Deepgram API key not found');
  });

  test('init resolves env key and defaults', () => {
    process.env.DEEPGRAM_API_KEY = 'env-key';
    const model = new DeepgramSpeechToTextModel();
    expect(model.apiKey).toBe('env-key');
    expect(model.baseUrl).toBe('https://api.deepgram.com/v1');
    expect(model.getModelName()).toBe('nova-3');
    expect(model.provider).toBe('deepgram');
  });

  test('transcribe posts raw bytes with model and utterances params', async () => {
    mock = mockFetch(() => jsonResponse(LISTEN_RESPONSE));
    const model = new DeepgramSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile);

    const request = mock.requests[0]!;
    const url = new URL(request.url);
    expect(`${url.origin}${url.pathname}`).toBe('https://api.deepgram.com/v1/listen');
    expect(url.searchParams.get('model')).toBe('nova-3');
    expect(url.searchParams.get('utterances')).toBe('true');
    expect(url.searchParams.get('language')).toBeNull();
    expect(request.headers.authorization).toBe('Token k');
    expect(request.headers['content-type']).toBe('audio/mpeg');
    // Raw body, not multipart.
    expect(request.formData).toBeNull();
    expect(request.body).toBe('raw mp3 bytes');

    expect(response.text).toBe('Hello from Deepgram');
    expect(response.language).toBeNull();
    expect(response.duration).toBe(7.5);
    expect(response.usage).toBeNull();
    expect(response.model).toBe('nova-3');
    expect(response.provider).toBe('deepgram');
  });

  test('language option becomes a query param', async () => {
    mock = mockFetch(() => jsonResponse(LISTEN_RESPONSE));
    const model = new DeepgramSpeechToTextModel('nova-2', { apiKey: 'k' });

    await model.transcribe(audioFile, { language: 'pt' });

    const url = new URL(mock.requests[0]!.url);
    expect(url.searchParams.get('language')).toBe('pt');
    expect(url.searchParams.get('model')).toBe('nova-2');
  });

  test('utterances become segments with Deepgram metadata keys', async () => {
    mock = mockFetch(() => jsonResponse(LISTEN_RESPONSE));
    const model = new DeepgramSpeechToTextModel(undefined, { apiKey: 'k' });

    const response = await model.transcribe(audioFile);

    expect(response.segments!.length).toBe(2);
    const first = response.segments![0]!;
    expect(first.text).toBe('Hello');
    expect(first.start).toBe(0.1);
    expect(first.end).toBe(1.9);
    expect(first.metadata).toEqual({ channel: 0, confidence: 0.99, id: 'utt-1', speaker: 0 });
    expect(response.segments![1]!.metadata).toBeNull();
  });

  test('segments stay null when utterances are absent or empty', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        results: { channels: [{ alternatives: [{ transcript: 'x' }] }], utterances: [] },
      }),
    );
    const model = new DeepgramSpeechToTextModel(undefined, { apiKey: 'k' });
    expect((await model.transcribe(audioFile)).segments).toBeNull();
    mock.restore();

    mock = mockFetch(() =>
      jsonResponse({ results: { channels: [{ alternatives: [{ transcript: 'x' }] }] } }),
    );
    expect((await model.transcribe(audioFile)).segments).toBeNull();
  });

  test('wav file input sends audio/wav content type', async () => {
    mock = mockFetch(() => jsonResponse(LISTEN_RESPONSE));
    const wavFile = join(dir, 'clip.wav');
    writeFileSync(wavFile, 'wav bytes');
    const model = new DeepgramSpeechToTextModel(undefined, { apiKey: 'k' });

    await model.transcribe(wavFile);
    expect(mock.requests[0]!.headers['content-type']).toBe('audio/wav');
  });

  test('raw bytes input uses the filename hint for content type', async () => {
    mock = mockFetch(() => jsonResponse(LISTEN_RESPONSE));
    const model = new DeepgramSpeechToTextModel(undefined, { apiKey: 'k' });

    await model.transcribe(new TextEncoder().encode('ogg bytes'), { filename: 'x.ogg' });
    expect(mock.requests[0]!.headers['content-type']).toBe('audio/ogg');
  });

  test('API errors surface the Deepgram message', async () => {
    mock = mockFetch(() => errorResponse(403, JSON.stringify({ err_msg: 'Invalid token' })));
    const model = new DeepgramSpeechToTextModel(undefined, { apiKey: 'bad' });

    await expect(model.transcribe(audioFile)).rejects.toThrow(
      'Deepgram API error: Invalid token',
    );
  });

  test('listModels includes nova and whisper variants', async () => {
    const model = new DeepgramSpeechToTextModel(undefined, { apiKey: 'k' });
    const ids = (await model.listModels()).map((m) => m.id);
    expect(ids).toContain('nova-3');
    expect(ids).toContain('nova-2');
    expect(ids).toContain('whisper-large');
    expect(ids.length).toBe(7);
  });
});
