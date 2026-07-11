import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { OpenAITextToSpeechModel } from '../../../src/providers/tts/openai.js';
import {
  binaryResponse,
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const AUDIO = new TextEncoder().encode('fake-audio-bytes');

describe('OpenAITextToSpeechModel', () => {
  let mock: FetchMock | null = null;
  const savedKey = process.env.OPENAI_API_KEY;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    if (savedKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = savedKey;
  });

  test('init resolves config key and default base URL', () => {
    const model = new OpenAITextToSpeechModel('tts-1', { apiKey: 'test-key' });
    expect(model.apiKey).toBe('test-key');
    expect(model.baseUrl).toBe('https://api.openai.com/v1');
    expect(model.provider).toBe('openai');
    expect(model.getModelName()).toBe('tts-1');
  });

  test('init falls back to OPENAI_API_KEY env var and defaults model', () => {
    process.env.OPENAI_API_KEY = 'env-key';
    const model = new OpenAITextToSpeechModel();
    expect(model.apiKey).toBe('env-key');
    expect(model.getModelName()).toBe('tts-1');
  });

  test('custom base URL is normalized', () => {
    const model = new OpenAITextToSpeechModel('tts-1', {
      apiKey: 'k',
      baseUrl: 'https://example.com/v1/',
    });
    expect(model.baseUrl).toBe('https://example.com/v1');
  });

  test('generateSpeech sends the expected request and normalizes the response', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new OpenAITextToSpeechModel('tts-1', {
      apiKey: 'test-key',
      organization: 'org-1',
    });

    const response = await model.generateSpeech('Hello world', 'alloy');

    const request = mock.requests[0]!;
    expect(request.url).toBe('https://api.openai.com/v1/audio/speech');
    expect(request.method).toBe('POST');
    expect(request.headers.authorization).toBe('Bearer test-key');
    expect(request.headers['openai-organization']).toBe('org-1');
    expect(request.json).toEqual({
      model: 'tts-1',
      voice: 'alloy',
      input: 'Hello world',
      response_format: 'mp3',
    });

    expect(response.audioData).toEqual(AUDIO);
    expect(response.contentType).toBe('audio/mp3');
    expect(response.model).toBe('tts-1');
    expect(response.voice).toBe('alloy');
    expect(response.provider).toBe('openai');
    expect(response.metadata).toEqual({ text: 'Hello world' });
  });

  test('responseFormat option changes wire format and content type', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO, 'audio/wav'));
    const model = new OpenAITextToSpeechModel('tts-1', { apiKey: 'k' });

    const response = await model.generateSpeech('Hi', 'nova', { responseFormat: 'wav' });

    expect((mock.requests[0]!.json as Record<string, unknown>).response_format).toBe('wav');
    expect(response.contentType).toBe('audio/wav');
  });

  test('extra provider options are forwarded to the payload', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new OpenAITextToSpeechModel('tts-1', { apiKey: 'k' });

    await model.generateSpeech('Hi', 'alloy', { speed: 1.5 });

    expect((mock.requests[0]!.json as Record<string, unknown>).speed).toBe(1.5);
  });

  test('saves audio to outputFile', async () => {
    mock = mockFetch(() => binaryResponse(AUDIO));
    const model = new OpenAITextToSpeechModel('tts-1', { apiKey: 'k' });
    const dir = mkdtempSync(join(tmpdir(), 'esperanto-tts-'));
    try {
      const outputFile = join(dir, 'nested', 'out.mp3');
      await model.generateSpeech('Hi', 'alloy', { outputFile });
      expect(new Uint8Array(readFileSync(outputFile))).toEqual(AUDIO);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('API error is wrapped with a helpful message', async () => {
    mock = mockFetch(() =>
      errorResponse(401, JSON.stringify({ error: { message: 'Invalid API key' } })),
    );
    const model = new OpenAITextToSpeechModel('tts-1', { apiKey: 'bad' });

    await expect(model.generateSpeech('Hi', 'alloy')).rejects.toThrow(
      'Failed to generate speech: OpenAI API error: Invalid API key',
    );
  });

  test('getAvailableVoices returns the six hardcoded voices', async () => {
    const model = new OpenAITextToSpeechModel('tts-1', { apiKey: 'k' });
    const voices = await model.getAvailableVoices();
    expect(Object.keys(voices)).toEqual(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']);
    expect(voices.alloy!.gender).toBe('NEUTRAL');
    expect(voices.echo!.languageCode).toBe('en-US');
  });

  test('listModels filters TTS models', async () => {
    mock = mockFetch(() =>
      jsonResponse({
        data: [
          { id: 'tts-1', owned_by: 'openai' },
          { id: 'tts-1-hd', owned_by: 'openai' },
          { id: 'gpt-4o', owned_by: 'openai' },
        ],
      }),
    );
    const model = new OpenAITextToSpeechModel('tts-1', { apiKey: 'k' });
    const models = await model.listModels();
    expect(models.map((m) => m.id)).toEqual(['tts-1', 'tts-1-hd']);
    expect(models[0]!.ownedBy).toBe('openai');
  });
});
