import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Buffer } from 'node:buffer';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { VertexTextToSpeechModel } from '../../../src/providers/tts/vertex.js';
import {
  errorResponse,
  jsonResponse,
  mockFetch,
  type FetchMock,
} from '../../helpers/mock-fetch.js';

const AUDIO = new TextEncoder().encode('vertex-audio');
const AUDIO_B64 = Buffer.from(AUDIO).toString('base64');

/** Stub out the gcloud-based token fetch on an instance. */
function stubToken(model: VertexTextToSpeechModel, token = 'stub-token'): void {
  (model as unknown as { getAccessToken: () => Promise<string> }).getAccessToken =
    async () => token;
}

describe('VertexTextToSpeechModel', () => {
  let mock: FetchMock | null = null;
  const savedEnv = {
    VERTEX_PROJECT: process.env.VERTEX_PROJECT,
    GOOGLE_CLOUD_PROJECT: process.env.GOOGLE_CLOUD_PROJECT,
  };

  beforeEach(() => {
    delete process.env.VERTEX_PROJECT;
    delete process.env.GOOGLE_CLOUD_PROJECT;
  });

  afterEach(() => {
    mock?.restore();
    mock = null;
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  test('throws when no project ID is available', () => {
    expect(() => new VertexTextToSpeechModel()).toThrow('Google Cloud project ID not found');
  });

  test('resolves project from config or env vars', () => {
    const fromConfig = new VertexTextToSpeechModel(undefined, { vertexProject: 'proj-1' });
    expect(fromConfig.projectId).toBe('proj-1');
    expect(fromConfig.baseUrl).toBe('https://texttospeech.googleapis.com/v1');
    expect(fromConfig.getModelName()).toBe('standard');

    process.env.GOOGLE_CLOUD_PROJECT = 'proj-env';
    const fromEnv = new VertexTextToSpeechModel();
    expect(fromEnv.projectId).toBe('proj-env');
  });

  test('generateSpeech synthesizes and decodes base64 audio', async () => {
    mock = mockFetch(() => jsonResponse({ audioContent: AUDIO_B64 }));
    const model = new VertexTextToSpeechModel(undefined, { vertexProject: 'p' });
    stubToken(model);

    const response = await model.generateSpeech('Hello', 'en-US-Standard-A');

    const request = mock.requests[0]!;
    expect(request.url).toBe('https://texttospeech.googleapis.com/v1/text:synthesize');
    expect(request.headers.authorization).toBe('Bearer stub-token');
    expect(request.json).toEqual({
      input: { text: 'Hello' },
      voice: { languageCode: 'en-US', name: 'en-US-Standard-A' },
      audioConfig: { audioEncoding: 'MP3' },
    });

    expect(response.audioData).toEqual(AUDIO);
    expect(response.contentType).toBe('audio/mp3');
    expect(response.model).toBe('standard');
    expect(response.voice).toBe('en-US-Standard-A');
    expect(response.provider).toBe('vertex');
  });

  test('saves audio to outputFile', async () => {
    mock = mockFetch(() => jsonResponse({ audioContent: AUDIO_B64 }));
    const model = new VertexTextToSpeechModel(undefined, { vertexProject: 'p' });
    stubToken(model);
    const dir = mkdtempSync(join(tmpdir(), 'esperanto-tts-'));
    try {
      const outputFile = join(dir, 'out.mp3');
      await model.generateSpeech('Hi', 'en-US-Wavenet-B', { outputFile });
      expect(new Uint8Array(readFileSync(outputFile))).toEqual(AUDIO);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('API errors surface the Cloud TTS message', async () => {
    mock = mockFetch(() =>
      errorResponse(403, JSON.stringify({ error: { message: 'Permission denied' } })),
    );
    const model = new VertexTextToSpeechModel(undefined, { vertexProject: 'p' });
    stubToken(model);

    await expect(model.generateSpeech('Hi', 'en-US-Standard-A')).rejects.toThrow(
      'Cloud Text-to-Speech API error: Permission denied',
    );
  });

  test('getAvailableVoices returns common voices', async () => {
    const model = new VertexTextToSpeechModel(undefined, { vertexProject: 'p' });
    const voices = await model.getAvailableVoices();
    expect(Object.keys(voices).length).toBe(6);
    expect(voices['en-US-Standard-A']!.gender).toBe('FEMALE');
    expect(voices['en-US-Neural2-B']!.languageCode).toBe('en-US');
  });

  test('listModels returns the four voice families', async () => {
    const model = new VertexTextToSpeechModel(undefined, { vertexProject: 'p' });
    const models = await model.listModels();
    expect(models.map((m) => m.id)).toEqual(['standard', 'wavenet', 'neural2', 'studio']);
  });
});
