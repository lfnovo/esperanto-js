/** Azure OpenAI (Whisper) speech-to-text provider. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { TranscriptionResponse } from '../../types/stt.js';
import {
  SpeechToTextModel,
  WHISPER_SEGMENT_METADATA_KEYS,
  buildTranscriptionResponse,
  type AudioInput,
  type SpeechToTextConfig,
  type TranscribeOptions,
} from './base.js';

/** Configuration for the Azure OpenAI STT provider. */
export interface AzureSpeechToTextConfig extends SpeechToTextConfig {
  /** Azure OpenAI endpoint (alias for baseUrl). */
  azureEndpoint?: string;
  /** Azure OpenAI API version. */
  apiVersion?: string;
}

/**
 * Azure OpenAI Speech-to-Text provider.
 *
 * Uses Azure-hosted OpenAI Whisper deployments; `modelName` is the
 * deployment name.
 */
export class AzureSpeechToTextModel extends SpeechToTextModel {
  readonly provider = 'azure';

  /** Azure OpenAI endpoint. */
  azureEndpoint: string;
  /** Azure OpenAI API version. */
  apiVersion: string;
  /** Azure deployment name (mirrors modelName). */
  deploymentName: string;

  constructor(modelName?: string, config: AzureSpeechToTextConfig = {}) {
    super(modelName, config);

    this.apiKey =
      this.apiKey ??
      process.env.AZURE_OPENAI_API_KEY_STT ??
      process.env.AZURE_OPENAI_API_KEY;

    const endpoint =
      this.baseUrl ??
      config.azureEndpoint ??
      process.env.AZURE_OPENAI_ENDPOINT_STT ??
      process.env.AZURE_OPENAI_ENDPOINT;

    const apiVersion =
      config.apiVersion ??
      process.env.AZURE_OPENAI_API_VERSION_STT ??
      process.env.AZURE_OPENAI_API_VERSION;

    if (!this.apiKey) {
      throw new Error(
        'Azure OpenAI API key not found. Set AZURE_OPENAI_API_KEY_STT ' +
          'or AZURE_OPENAI_API_KEY environment variable, or provide in config.',
      );
    }
    if (!endpoint) {
      throw new Error(
        'Azure OpenAI endpoint not found. Set AZURE_OPENAI_ENDPOINT_STT ' +
          'or AZURE_OPENAI_ENDPOINT environment variable, or provide in config.',
      );
    }
    if (!apiVersion) {
      throw new Error(
        'Azure OpenAI API version not found. Set AZURE_OPENAI_API_VERSION_STT ' +
          'or AZURE_OPENAI_API_VERSION environment variable, or provide in config.',
      );
    }

    this.azureEndpoint = this.normalizeBaseUrl(endpoint)!;
    this.apiVersion = apiVersion;
    this.deploymentName = this.getModelName();
  }

  protected getDefaultModel(): string {
    return 'whisper-1';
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

  async transcribe(
    audio: AudioInput,
    options: TranscribeOptions = {},
  ): Promise<TranscriptionResponse> {
    const { blob, filename } = await this.resolveAudioInput(audio, options.filename);

    // Always request verbose_json so segments and duration are returned,
    // matching the OpenAI provider's hot-swap-first defaults.
    const formData = new FormData();
    formData.append('file', blob, filename);
    formData.append('model', this.deploymentName);
    formData.append('response_format', 'verbose_json');
    if (options.language) formData.append('language', options.language);
    if (options.prompt) formData.append('prompt', options.prompt);

    const response = await this.request(this.buildUrl('audio/transcriptions'), {
      method: 'POST',
      headers: this.getHeaders(),
      body: formData,
      signal: options.signal,
    });
    await this.raiseForStatus(response);

    const responseData = (await response.json()) as Record<string, unknown>;
    return buildTranscriptionResponse(responseData, {
      model: this.deploymentName,
      provider: this.provider,
      metadataKeys: WHISPER_SEGMENT_METADATA_KEYS,
      languageFallback: options.language ?? null,
    });
  }

  async listModels(): Promise<Model[]> {
    // Azure doesn't have a models API endpoint — it uses deployments.
    return [];
  }
}
