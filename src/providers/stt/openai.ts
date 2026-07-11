/** OpenAI (Whisper) speech-to-text provider. */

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

/** OpenAI speech-to-text model implementation. */
export class OpenAISpeechToTextModel extends SpeechToTextModel {
  readonly provider: string = 'openai';

  constructor(modelName?: string, config: SpeechToTextConfig = {}) {
    super(modelName, config);
    this.apiKey = this.apiKey ?? this.envApiKey();
    if (!this.apiKey) {
      throw new Error(this.missingKeyMessage());
    }
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl) ?? this.defaultBaseUrl();
  }

  /** API key environment fallback (overridden by subclasses). */
  protected envApiKey(): string | undefined {
    return process.env.OPENAI_API_KEY;
  }

  /** Error message when no API key is available. */
  protected missingKeyMessage(): string {
    return 'OpenAI API key not found';
  }

  /** Default endpoint (overridden by subclasses). */
  protected defaultBaseUrl(): string {
    return 'https://api.openai.com/v1';
  }

  protected getDefaultModel(): string {
    return 'whisper-1';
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

  /**
   * Response format for the request. Requests `verbose_json` for
   * Whisper-family models so segments and duration are returned without any
   * opt-in. gpt-4o-*-transcribe models don't support `verbose_json`, so they
   * fall back to `json` (no segments or duration).
   */
  protected responseFormat(): string {
    const modelName = this.getModelName();
    const isTranscribeFamily =
      modelName.startsWith('gpt-4o') && modelName.endsWith('-transcribe');
    return isTranscribeFamily ? 'json' : 'verbose_json';
  }

  async transcribe(
    audio: AudioInput,
    options: TranscribeOptions = {},
  ): Promise<TranscriptionResponse> {
    const { blob, filename } = await this.resolveAudioInput(audio, options.filename);

    const formData = new FormData();
    formData.append('file', blob, filename);
    formData.append('model', this.getModelName());
    formData.append('response_format', this.responseFormat());
    if (options.language) formData.append('language', options.language);
    if (options.prompt) formData.append('prompt', options.prompt);

    const response = await this.request(`${this.baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: formData,
      signal: options.signal,
    });
    await this.raiseForStatus(response);

    const responseData = (await response.json()) as Record<string, unknown>;
    return buildTranscriptionResponse(responseData, {
      model: this.getModelName(),
      provider: this.provider,
      metadataKeys: WHISPER_SEGMENT_METADATA_KEYS,
      languageFallback: options.language ?? null,
    });
  }

  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/models`, {
        headers: this.getHeaders(),
      });
      await this.raiseForStatus(response);

      const data = (await response.json()) as {
        data: Array<{ id: string; owned_by?: string }>;
      };
      return data.data
        .filter((model) => model.id.startsWith('whisper'))
        .map((model) => ({
          id: model.id,
          ownedBy: model.owned_by ?? 'openai',
          contextWindow: null,
        }));
    } catch {
      // Model listing may not be permitted for this API key.
      return [];
    }
  }
}
