/** Mistral (Voxtral) text-to-speech provider. */

import { Buffer } from 'node:buffer';

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { AudioResponse, Voice } from '../../types/tts.js';
import {
  TextToSpeechModel,
  type GenerateSpeechOptions,
  type TextToSpeechConfig,
} from './base.js';

const RESPONSE_FORMAT_TO_CONTENT_TYPE: Record<string, string> = {
  mp3: 'audio/mp3',
  opus: 'audio/opus',
  flac: 'audio/flac',
  wav: 'audio/wav',
  pcm: 'audio/pcm',
};

/** Mistral Text-to-Speech provider (Voxtral). */
export class MistralTextToSpeechModel extends TextToSpeechModel {
  readonly provider = 'mistral';

  private voicesCache: Record<string, Voice> | null = null;

  constructor(modelName?: string, config: TextToSpeechConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.MISTRAL_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Mistral API key not found. Set MISTRAL_API_KEY environment variable.',
      );
    }
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl) ?? 'https://api.mistral.ai/v1';
  }

  protected getDefaultModel(): string {
    return 'voxtral-mini-tts-2603';
  }

  protected getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: 'application/json',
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
      throw new Error(`Mistral API error: ${message}`);
    }
  }

  async generateSpeech(
    text: string,
    voice: string,
    options: GenerateSpeechOptions = {},
  ): Promise<AudioResponse> {
    try {
      this.validateParameters(text, voice);
      const { outputFile, signal, responseFormat } = options;
      const format = typeof responseFormat === 'string' ? responseFormat : 'mp3';

      const payload = {
        model: this.getModelName(),
        input: text,
        voice_id: voice,
        response_format: format,
      };

      const response = await this.request(`${this.baseUrl}/audio/speech`, {
        method: 'POST',
        headers: this.getHeaders(),
        json: payload,
        signal,
      });
      await this.raiseForStatus(response);

      const data = (await response.json()) as { audio_data: string };
      const audioData = new Uint8Array(Buffer.from(data.audio_data, 'base64'));

      if (outputFile) {
        await this.saveAudio(audioData, outputFile);
      }

      const contentType = RESPONSE_FORMAT_TO_CONTENT_TYPE[format] ?? `audio/${format}`;
      return {
        audioData,
        contentType,
        model: this.getModelName(),
        voice,
        provider: this.provider,
        metadata: { text },
      };
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Mistral API error')) {
        throw error;
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to generate speech: ${message}`, { cause: error });
    }
  }

  async getAvailableVoices(): Promise<Record<string, Voice>> {
    if (this.voicesCache !== null) {
      return this.voicesCache;
    }

    interface VoiceItem {
      id: string;
      name?: string;
      gender?: string;
      languages?: string[];
    }

    const items: VoiceItem[] = [];
    let offset = 0;
    const limit = 100;
    for (;;) {
      const response = await this.request(
        `${this.baseUrl}/audio/voices?limit=${limit}&offset=${offset}`,
        { headers: this.getHeaders() },
      );
      await this.raiseForStatus(response);

      const body = (await response.json()) as { items?: VoiceItem[]; total?: number };
      const pageItems = body.items ?? [];
      items.push(...pageItems);

      const total = body.total;
      if (total != null) {
        if (items.length >= total) break;
      } else if (pageItems.length < limit) {
        break;
      }

      if (pageItems.length === 0) {
        // Avoid an infinite loop.
        break;
      }

      offset += pageItems.length;
    }

    const voices: Record<string, Voice> = {};
    for (const item of items) {
      voices[item.id] = {
        id: item.id,
        name: item.name ?? item.id,
        gender: item.gender ?? 'NEUTRAL',
        languageCode: item.languages?.length ? item.languages[0] : null,
      };
    }
    this.voicesCache = voices;
    return voices;
  }

  async listModels(): Promise<Model[]> {
    return [{ id: 'voxtral-mini-tts-2603', ownedBy: 'mistralai', contextWindow: null }];
  }
}
