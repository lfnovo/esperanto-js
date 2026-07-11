/** xAI text-to-speech provider. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { AudioResponse, Voice } from '../../types/tts.js';
import {
  TextToSpeechModel,
  type GenerateSpeechOptions,
  type TextToSpeechConfig,
} from './base.js';

const XAI_RESPONSE_FORMAT_TO_CONTENT_TYPE: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  pcm: 'audio/pcm',
  mulaw: 'audio/basic',
  alaw: 'audio/alaw',
};

// Known fields that belong inside the request's `output_format` object
// (camelCase option name -> wire name). Any other extras are forwarded to
// the top level of the request payload.
const OUTPUT_FORMAT_FIELDS: Record<string, string> = {
  codec: 'codec',
  sampleRate: 'sample_rate',
  sample_rate: 'sample_rate',
  bitrate: 'bitrate',
  channels: 'channels',
};

const XAI_VOICES: Record<string, Voice> = {
  eve: { name: 'eve', id: 'eve', gender: 'FEMALE', description: 'Engaging and enthusiastic' },
  ara: { name: 'ara', id: 'ara', gender: 'FEMALE', description: 'Balanced and conversational' },
  rex: {
    name: 'rex',
    id: 'rex',
    gender: 'MALE',
    description: 'Professional and articulate - ideal for business',
  },
  sal: {
    name: 'sal',
    id: 'sal',
    gender: 'MALE',
    description: 'Versatile voice for a wide range of contexts',
  },
  leo: {
    name: 'leo',
    id: 'leo',
    gender: 'MALE',
    description: 'Commanding and decisive - great for instructional content',
  },
};

/**
 * xAI Text-to-Speech provider.
 *
 * Available voices: eve, ara, rex, sal, leo.
 */
export class XAITextToSpeechModel extends TextToSpeechModel {
  readonly provider = 'xai';

  static readonly DEFAULT_BASE_URL = 'https://api.x.ai';

  constructor(modelName?: string, config: TextToSpeechConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.XAI_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'xAI API key not found. Set XAI_API_KEY environment variable, or provide in config.',
      );
    }

    this.baseUrl =
      this.normalizeBaseUrl(this.baseUrl) ??
      this.normalizeBaseUrl(process.env.XAI_BASE_URL) ??
      XAITextToSpeechModel.DEFAULT_BASE_URL;
  }

  protected getDefaultModel(): string {
    return '';
  }

  protected getHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${this.apiKey}` };
  }

  /** Build a full URL, stripping a trailing /v1 to avoid /v1/v1 duplication. */
  buildUrl(path: string): string {
    let base = (this.baseUrl ?? '').replace(/\/+$/, '');
    if (base.endsWith('/v1')) {
      base = base.slice(0, -3);
    }
    return `${base}/${path}`;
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
      throw new Error(`xAI API error: ${message}`);
    }
  }

  async generateSpeech(
    text: string,
    voice: string,
    options: GenerateSpeechOptions = {},
  ): Promise<AudioResponse> {
    try {
      const { outputFile, signal, responseFormat, language, ...rest } = options;

      // The codec option overrides responseFormat for consistency.
      let format = typeof responseFormat === 'string' ? responseFormat : 'mp3';
      if (typeof rest.codec === 'string') {
        format = rest.codec;
        delete rest.codec;
      }

      // Split extras: known output_format fields stay nested, everything
      // else is forwarded as a top-level request param.
      const formatFields: Record<string, unknown> = {};
      for (const [key, wireKey] of Object.entries(OUTPUT_FORMAT_FIELDS)) {
        if (key in rest) {
          formatFields[wireKey] = rest[key];
          delete rest[key];
        }
      }

      const payload: Record<string, unknown> = {
        voice_id: voice || 'eve',
        text,
        language: typeof language === 'string' ? language : 'auto',
        output_format: {
          codec: format,
          ...formatFields,
        },
        ...rest,
      };

      const response = await this.request(this.buildUrl('v1/tts'), {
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

      const contentType =
        XAI_RESPONSE_FORMAT_TO_CONTENT_TYPE[format] ?? `audio/${format}`;
      return {
        audioData,
        contentType,
        model: this.getDefaultModel(),
        voice: voice || 'eve',
        provider: this.provider,
        metadata: { text },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to generate speech: ${message}`, { cause: error });
    }
  }

  async getAvailableVoices(): Promise<Record<string, Voice>> {
    return { ...XAI_VOICES };
  }

  async listModels(): Promise<Model[]> {
    // xAI doesn't have a TTS models API endpoint.
    return [];
  }
}
