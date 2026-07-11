/** OpenAI text-to-speech provider. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { AudioResponse, Voice } from '../../types/tts.js';
import {
  TextToSpeechModel,
  type GenerateSpeechOptions,
  type TextToSpeechConfig,
} from './base.js';

/** Map OpenAI response formats to MIME content types. */
export const RESPONSE_FORMAT_TO_CONTENT_TYPE: Record<string, string> = {
  mp3: 'audio/mp3',
  opus: 'audio/opus',
  aac: 'audio/aac',
  flac: 'audio/flac',
  wav: 'audio/wav',
  pcm: 'audio/pcm',
};

const OPENAI_VOICES: Record<string, Voice> = {
  alloy: {
    name: 'alloy',
    id: 'alloy',
    gender: 'NEUTRAL',
    languageCode: 'en-US',
    description: 'Neutral and balanced voice',
  },
  echo: {
    name: 'echo',
    id: 'echo',
    gender: 'MALE',
    languageCode: 'en-US',
    description: 'Mature and deep voice',
  },
  fable: {
    name: 'fable',
    id: 'fable',
    gender: 'FEMALE',
    languageCode: 'en-US',
    description: 'Warm and expressive voice',
  },
  onyx: {
    name: 'onyx',
    id: 'onyx',
    gender: 'MALE',
    languageCode: 'en-US',
    description: 'Smooth and authoritative voice',
  },
  nova: {
    name: 'nova',
    id: 'nova',
    gender: 'FEMALE',
    languageCode: 'en-US',
    description: 'Energetic and bright voice',
  },
  shimmer: {
    name: 'shimmer',
    id: 'shimmer',
    gender: 'FEMALE',
    languageCode: 'en-US',
    description: 'Clear and professional voice',
  },
};

/**
 * OpenAI Text-to-Speech provider.
 *
 * Supports the TTS-1 model family with the alloy, echo, fable, onyx, nova and
 * shimmer voices.
 */
export class OpenAITextToSpeechModel extends TextToSpeechModel {
  readonly provider: string = 'openai';

  constructor(modelName?: string, config: TextToSpeechConfig = {}) {
    super(modelName, config);
    this.apiKey = this.apiKey ?? process.env.OPENAI_API_KEY;
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl) ?? 'https://api.openai.com/v1';
  }

  protected getDefaultModel(): string {
    return 'tts-1';
  }

  protected getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
    };
    if (this.organization) {
      headers['OpenAI-Organization'] = this.organization;
    }
    return headers;
  }

  protected errorLabel(): string {
    return 'OpenAI API error';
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
      throw new Error(`${this.errorLabel()}: ${message}`);
    }
  }

  async generateSpeech(
    text: string,
    voice: string,
    options: GenerateSpeechOptions = {},
  ): Promise<AudioResponse> {
    try {
      const { outputFile, signal, responseFormat, ...rest } = options;
      const format = typeof responseFormat === 'string' ? responseFormat : 'mp3';

      const payload: Record<string, unknown> = {
        model: this.getModelName(),
        voice,
        input: text,
        response_format: format,
        ...rest,
      };

      const response = await this.request(`${this.baseUrl}/audio/speech`, {
        method: 'POST',
        headers: this.getHeaders(),
        json: payload,
        signal,
      });
      await this.raiseForStatus(response);

      const audioData = new Uint8Array(await response.arrayBuffer());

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
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to generate speech: ${message}`, { cause: error });
    }
  }

  async getAvailableVoices(): Promise<Record<string, Voice>> {
    return { ...OPENAI_VOICES };
  }

  async listModels(): Promise<Model[]> {
    const response = await this.request(`${this.baseUrl}/models`, {
      headers: this.getHeaders(),
    });
    await this.raiseForStatus(response);

    const data = (await response.json()) as {
      data: Array<{ id: string; owned_by?: string }>;
    };
    return data.data
      .filter((model) => model.id.startsWith('tts'))
      .map((model) => ({
        id: model.id,
        ownedBy: model.owned_by ?? 'openai',
        contextWindow: null,
      }));
  }
}
