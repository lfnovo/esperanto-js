/** ElevenLabs text-to-speech provider. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { AudioResponse, Voice } from '../../types/tts.js';
import {
  TextToSpeechModel,
  type GenerateSpeechOptions,
  type TextToSpeechConfig,
} from './base.js';

/** Default voice settings applied to every generation. */
export const DEFAULT_VOICE_SETTINGS = {
  stability: 0.5,
  similarity_boost: 0.75,
  style: 0.0,
  use_speaker_boost: true,
} as const;

/** Configuration for the ElevenLabs TTS provider. */
export interface ElevenLabsTextToSpeechConfig extends TextToSpeechConfig {
  /** Voice settings merged over the defaults (native wire keys). */
  voiceSettings?: Record<string, unknown>;
}

/**
 * ElevenLabs Text-to-Speech provider.
 *
 * Supports models such as eleven_multilingual_v2 (default),
 * eleven_monolingual_v1 and eleven_turbo_v2.
 */
export class ElevenLabsTextToSpeechModel extends TextToSpeechModel {
  readonly provider = 'elevenlabs';

  /** Voice settings sent with every request (native wire keys). */
  voiceSettings: Record<string, unknown>;

  constructor(modelName?: string, config: ElevenLabsTextToSpeechConfig = {}) {
    super(modelName, config);
    this.apiKey = this.apiKey ?? process.env.ELEVENLABS_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'ElevenLabs API key not provided. Set ELEVENLABS_API_KEY environment variable or pass apiKey parameter.',
      );
    }
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl) ?? 'https://api.elevenlabs.io';
    this.voiceSettings = { ...DEFAULT_VOICE_SETTINGS, ...(config.voiceSettings ?? {}) };
  }

  protected getDefaultModel(): string {
    return 'eleven_multilingual_v2';
  }

  protected getHeaders(): Record<string, string> {
    return { 'xi-api-key': this.apiKey ?? '' };
  }

  protected override async raiseForStatus(response: Response): Promise<void> {
    if (!response.ok) {
      const text = await safeText(response);
      let message = `HTTP ${response.status}: ${text}`;
      try {
        const data = JSON.parse(text) as { detail?: { message?: string } };
        message = data.detail?.message ?? `HTTP ${response.status}`;
      } catch {
        // non-JSON error body
      }
      throw new Error(`ElevenLabs API error: ${message}`);
    }
  }

  async generateSpeech(
    text: string,
    voice: string,
    options: GenerateSpeechOptions = {},
  ): Promise<AudioResponse> {
    const payload = {
      text,
      model_id: this.getModelName(),
      voice_settings: this.voiceSettings,
    };

    const response = await this.request(
      `${this.baseUrl}/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: this.getHeaders(),
        json: payload,
        signal: options.signal,
      },
    );
    await this.raiseForStatus(response);

    const audioData = new Uint8Array(await response.arrayBuffer());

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
    const response = await this.request(`${this.baseUrl}/v1/voices`, {
      headers: this.getHeaders(),
    });
    await this.raiseForStatus(response);

    const data = (await response.json()) as {
      voices: Array<{
        voice_id: string;
        name: string;
        labels?: { gender?: string; language?: string };
        description?: string;
        preview_url?: string;
      }>;
    };

    const voices: Record<string, Voice> = {};
    for (const voiceData of data.voices) {
      voices[voiceData.voice_id] = {
        name: voiceData.name,
        id: voiceData.voice_id,
        gender: (voiceData.labels?.gender ?? 'unknown').toUpperCase(),
        languageCode: voiceData.labels?.language ?? 'en',
        description: voiceData.description ?? '',
        previewUrl: voiceData.preview_url ?? '',
      };
    }
    return voices;
  }

  async listModels(): Promise<Model[]> {
    return [];
  }

  override getSupportedTags(): readonly string[] {
    return ['speak', 'break', 'emphasis', 'prosody'];
  }
}
