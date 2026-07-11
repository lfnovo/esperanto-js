/** Google Cloud Text-to-Speech provider (via Vertex AI credentials). */

import { Buffer } from 'node:buffer';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { AudioResponse, Voice } from '../../types/tts.js';
import {
  TextToSpeechModel,
  type GenerateSpeechOptions,
  type TextToSpeechConfig,
} from './base.js';

const execFileAsync = promisify(execFile);

/** Configuration for the Vertex TTS provider. */
export interface VertexTextToSpeechConfig extends TextToSpeechConfig {
  /** Google Cloud project ID. Falls back to VERTEX_PROJECT / GOOGLE_CLOUD_PROJECT. */
  vertexProject?: string;
}

function vertexVoice(id: string, gender: string, description: string): Voice {
  return { name: id, id, gender, languageCode: 'en-US', description };
}

const VERTEX_VOICES: Record<string, Voice> = {
  'en-US-Standard-A': vertexVoice(
    'en-US-Standard-A',
    'FEMALE',
    'Standard English (US) Female Voice A',
  ),
  'en-US-Standard-B': vertexVoice(
    'en-US-Standard-B',
    'MALE',
    'Standard English (US) Male Voice B',
  ),
  'en-US-Neural2-A': vertexVoice(
    'en-US-Neural2-A',
    'FEMALE',
    'Neural2 English (US) Female Voice A',
  ),
  'en-US-Neural2-B': vertexVoice(
    'en-US-Neural2-B',
    'MALE',
    'Neural2 English (US) Male Voice B',
  ),
  'en-US-Wavenet-A': vertexVoice(
    'en-US-Wavenet-A',
    'FEMALE',
    'WaveNet English (US) Female Voice A',
  ),
  'en-US-Wavenet-B': vertexVoice(
    'en-US-Wavenet-B',
    'MALE',
    'WaveNet English (US) Male Voice B',
  ),
};

/**
 * Google Cloud Text-to-Speech provider implementation via Vertex AI.
 *
 * Uses the Cloud Text-to-Speech API with gcloud application-default
 * credentials for authentication.
 */
export class VertexTextToSpeechModel extends TextToSpeechModel {
  readonly provider = 'vertex';

  /** Google Cloud project ID. */
  projectId: string;

  private accessToken: string | null = null;
  private tokenExpiry = 0;

  constructor(modelName?: string, config: VertexTextToSpeechConfig = {}) {
    super(modelName, config);

    const projectId =
      config.vertexProject ??
      process.env.VERTEX_PROJECT ??
      process.env.GOOGLE_CLOUD_PROJECT;
    if (!projectId) {
      throw new Error(
        'Google Cloud project ID not found. Please set VERTEX_PROJECT or GOOGLE_CLOUD_PROJECT environment variable.',
      );
    }
    this.projectId = projectId;
    this.baseUrl = 'https://texttospeech.googleapis.com/v1';
  }

  protected getDefaultModel(): string {
    return 'standard';
  }

  /** Get an OAuth 2.0 access token for Google Cloud APIs via gcloud. */
  protected async getAccessToken(): Promise<string> {
    const now = Date.now() / 1000;
    // Reuse a cached token with a 5-minute buffer before expiry.
    if (this.accessToken && now < this.tokenExpiry - 300) {
      return this.accessToken;
    }

    try {
      const { stdout } = await execFileAsync('gcloud', [
        'auth',
        'application-default',
        'print-access-token',
      ]);
      this.accessToken = stdout.trim();
      this.tokenExpiry = now + 3600;
      return this.accessToken;
    } catch (error) {
      throw new Error(
        `Failed to get access token. Make sure you're authenticated with 'gcloud auth application-default login': ${error}`,
      );
    }
  }

  protected async getHeaders(): Promise<Record<string, string>> {
    return {
      Authorization: `Bearer ${await this.getAccessToken()}`,
    };
  }

  protected override async raiseForStatus(response: Response): Promise<void> {
    if (!response.ok) {
      const text = await safeText(response);
      let message = `HTTP ${response.status}: ${text}`;
      try {
        const data = JSON.parse(text) as { error?: { message?: string } };
        message = data.error?.message ?? `HTTP ${response.status}`;
      } catch {
        // non-JSON error body
      }
      throw new Error(`Cloud Text-to-Speech API error: ${message}`);
    }
  }

  async generateSpeech(
    text: string,
    voice: string,
    options: GenerateSpeechOptions = {},
  ): Promise<AudioResponse> {
    // Extract language code from the voice (e.g. "en-US" from "en-US-Standard-A").
    const parts = voice.split('-');
    const languageCode = `${parts[0]}-${parts[1]}`;

    const payload = {
      input: { text },
      voice: { languageCode, name: voice },
      audioConfig: { audioEncoding: 'MP3' },
    };

    const response = await this.request(`${this.baseUrl}/text:synthesize`, {
      method: 'POST',
      headers: await this.getHeaders(),
      json: payload,
      signal: options.signal,
    });
    await this.raiseForStatus(response);

    const data = (await response.json()) as { audioContent: string };
    const audioData = new Uint8Array(Buffer.from(data.audioContent, 'base64'));

    if (options.outputFile) {
      await this.saveAudio(audioData, options.outputFile);
    }

    return {
      audioData,
      contentType: 'audio/mp3',
      model: this.getModelName(),
      voice,
      provider: this.provider,
    };
  }

  async getAvailableVoices(): Promise<Record<string, Voice>> {
    return { ...VERTEX_VOICES };
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: 'standard', ownedBy: 'Google', contextWindow: null },
      { id: 'wavenet', ownedBy: 'Google', contextWindow: null },
      { id: 'neural2', ownedBy: 'Google', contextWindow: null },
      { id: 'studio', ownedBy: 'Google', contextWindow: null },
    ];
  }
}
