/** OpenAI-compatible speech-to-text provider for custom endpoints. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { TranscriptionResponse } from '../../types/stt.js';
import {
  SpeechToTextModel,
  type AudioInput,
  type SpeechToTextConfig,
  type TranscribeOptions,
} from './base.js';

/**
 * OpenAI-compatible Speech-to-Text provider for custom endpoints
 * (faster-whisper servers, LocalAI, etc.), with graceful fallback for
 * features that may not be supported by all endpoints.
 */
export class OpenAICompatibleSpeechToTextModel extends SpeechToTextModel {
  readonly provider = 'openai-compatible';

  constructor(modelName?: string, config: SpeechToTextConfig = {}) {
    super(modelName, config);

    const baseUrl =
      config.baseUrl ??
      process.env.OPENAI_COMPATIBLE_BASE_URL_STT ??
      process.env.OPENAI_COMPATIBLE_BASE_URL;
    if (!baseUrl) {
      throw new Error(
        'OpenAI-compatible base URL is required. ' +
          'Set OPENAI_COMPATIBLE_BASE_URL_STT or OPENAI_COMPATIBLE_BASE_URL ' +
          'environment variable or provide baseUrl in config.',
      );
    }
    this.baseUrl = this.normalizeBaseUrl(baseUrl);

    this.apiKey =
      this.apiKey ??
      process.env.OPENAI_COMPATIBLE_API_KEY_STT ??
      process.env.OPENAI_COMPATIBLE_API_KEY ??
      // Some endpoints don't require authentication.
      'not-required';
  }

  protected getDefaultModel(): string {
    return 'whisper-1';
  }

  protected getHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${this.apiKey}` };
  }

  protected override async raiseForStatus(response: Response): Promise<void> {
    if (!response.ok) {
      const text = await safeText(response);
      let message = `HTTP ${response.status}: ${text}`;
      try {
        const data = JSON.parse(text) as {
          error?: { message?: string };
          detail?: { message?: string };
          message?: string;
        };
        message =
          data.error?.message ??
          data.detail?.message ??
          data.message ??
          `HTTP ${response.status}`;
      } catch {
        // non-JSON error body
      }
      throw new Error(`OpenAI-compatible STT endpoint error: ${message}`);
    }
  }

  async transcribe(
    audio: AudioInput,
    options: TranscribeOptions = {},
  ): Promise<TranscriptionResponse> {
    try {
      const { blob, filename } = await this.resolveAudioInput(audio, options.filename);

      const formData = new FormData();
      formData.append('file', blob, filename);
      formData.append('model', this.getModelName());
      if (options.language) formData.append('language', options.language);
      if (options.prompt) formData.append('prompt', options.prompt);

      const response = await this.request(`${this.baseUrl}/audio/transcriptions`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: formData,
        signal: options.signal,
      });
      await this.raiseForStatus(response);

      const responseData = (await response.json()) as { text: string };

      return {
        text: responseData.text,
        // OpenAI-compatible endpoints may not return detected language.
        language: options.language ?? null,
        duration: null,
        usage: null,
        model: this.getModelName(),
        provider: this.provider,
        segments: null,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to transcribe audio: ${message}`, { cause: error });
    }
  }

  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/models`, {
        headers: this.getHeaders(),
      });
      await this.raiseForStatus(response);

      const data = (await response.json()) as {
        data?: Array<{ id: string; owned_by?: string }>;
      };
      return (data.data ?? []).map((model) => ({
        id: model.id,
        ownedBy: model.owned_by ?? 'custom',
        contextWindow: null,
      }));
    } catch {
      // Models endpoint not supported by this endpoint.
      return [];
    }
  }
}
