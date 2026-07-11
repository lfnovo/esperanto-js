/** Azure OpenAI text-to-speech provider. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { AudioResponse, Voice } from '../../types/tts.js';
import {
  TextToSpeechModel,
  type GenerateSpeechOptions,
  type TextToSpeechConfig,
} from './base.js';
import { RESPONSE_FORMAT_TO_CONTENT_TYPE } from './openai.js';

/** Configuration for the Azure OpenAI TTS provider. */
export interface AzureTextToSpeechConfig extends TextToSpeechConfig {
  /** Azure OpenAI endpoint (alias for baseUrl). */
  azureEndpoint?: string;
  /** Azure OpenAI API version. */
  apiVersion?: string;
}

const AZURE_VOICES: Record<string, Voice> = {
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
 * Azure OpenAI Text-to-Speech provider.
 *
 * Uses Azure OpenAI TTS deployments; `modelName` is the deployment name.
 */
export class AzureTextToSpeechModel extends TextToSpeechModel {
  readonly provider = 'azure';

  /** Azure OpenAI endpoint. */
  azureEndpoint: string;
  /** Azure OpenAI API version. */
  apiVersion: string;
  /** Azure deployment name (mirrors modelName). */
  deploymentName: string;

  constructor(modelName?: string, config: AzureTextToSpeechConfig = {}) {
    super(modelName, config);

    this.apiKey =
      this.apiKey ??
      process.env.AZURE_OPENAI_API_KEY_TTS ??
      process.env.AZURE_OPENAI_API_KEY;

    const endpoint =
      this.baseUrl ??
      config.azureEndpoint ??
      process.env.AZURE_OPENAI_ENDPOINT_TTS ??
      process.env.AZURE_OPENAI_ENDPOINT;

    const apiVersion =
      config.apiVersion ??
      process.env.AZURE_OPENAI_API_VERSION_TTS ??
      process.env.AZURE_OPENAI_API_VERSION;

    if (!this.apiKey) {
      throw new Error(
        'Azure OpenAI API key not found. Set AZURE_OPENAI_API_KEY_TTS ' +
          'or AZURE_OPENAI_API_KEY environment variable, or provide in config.',
      );
    }
    if (!endpoint) {
      throw new Error(
        'Azure OpenAI endpoint not found. Set AZURE_OPENAI_ENDPOINT_TTS ' +
          'or AZURE_OPENAI_ENDPOINT environment variable, or provide in config.',
      );
    }
    if (!apiVersion) {
      throw new Error(
        'Azure OpenAI API version not found. Set AZURE_OPENAI_API_VERSION_TTS ' +
          'or AZURE_OPENAI_API_VERSION environment variable, or provide in config.',
      );
    }

    this.azureEndpoint = this.normalizeBaseUrl(endpoint)!;
    this.apiVersion = apiVersion;
    this.deploymentName = this.getModelName();
  }

  protected getDefaultModel(): string {
    return 'tts-1';
  }

  protected getHeaders(): Record<string, string> {
    // Azure uses api-key, not Bearer.
    return { 'api-key': this.apiKey ?? '' };
  }

  protected buildUrl(path: string): string {
    return `${this.azureEndpoint}/openai/deployments/${this.deploymentName}/${path}?api-version=${this.apiVersion}`;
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
      throw new Error(`Azure OpenAI API error: ${message}`);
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
        model: this.deploymentName,
        voice,
        input: text,
        response_format: format,
        ...rest,
      };

      const response = await this.request(this.buildUrl('audio/speech'), {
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
        model: this.deploymentName,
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
    return { ...AZURE_VOICES };
  }

  async listModels(): Promise<Model[]> {
    // Azure doesn't have a models API endpoint — it uses deployments.
    return [];
  }
}
