/** Mistral (Voxtral) speech-to-text provider. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { TranscriptionResponse, TranscriptionUsage } from '../../types/stt.js';
import {
  SpeechToTextModel,
  buildTranscriptionResponse,
  type AudioInput,
  type SpeechToTextConfig,
  type TranscribeOptions,
} from './base.js';

// Mistral-specific per-segment fields routed through
// TranscriptionSegment.metadata rather than promoted to first-class fields.
const MISTRAL_SEGMENT_METADATA_KEYS = ['id', 'confidence', 'speaker', 'language'] as const;

/** Mistral speech-to-text model implementation (Voxtral). */
export class MistralSpeechToTextModel extends SpeechToTextModel {
  readonly provider = 'mistral';

  constructor(modelName?: string, config: SpeechToTextConfig = {}) {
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
    return 'voxtral-mini-latest';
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

  /** Map Mistral's usage payload into TranscriptionUsage, or null. */
  private buildUsage(usageData: Record<string, unknown> | undefined): TranscriptionUsage | null {
    if (!usageData) return null;
    return {
      inputSeconds: (usageData.prompt_audio_seconds as number | undefined) ?? null,
      inputTokens: (usageData.prompt_tokens as number | undefined) ?? null,
      outputTokens: (usageData.completion_tokens as number | undefined) ?? null,
      totalTokens: (usageData.total_tokens as number | undefined) ?? null,
    };
  }

  async transcribe(
    audio: AudioInput,
    options: TranscribeOptions = {},
  ): Promise<TranscriptionResponse> {
    const { blob, filename } = await this.resolveAudioInput(audio, options.filename);

    // Do NOT set response_format — Mistral rejects unknown fields and
    // already returns the verbose shape (segments + usage) natively.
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

    const responseData = (await response.json()) as Record<string, unknown>;
    return buildTranscriptionResponse(responseData, {
      model: this.getModelName(),
      provider: this.provider,
      metadataKeys: MISTRAL_SEGMENT_METADATA_KEYS,
      usage: this.buildUsage(responseData.usage as Record<string, unknown> | undefined),
    });
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: 'voxtral-mini-latest', ownedBy: 'mistralai', contextWindow: null },
      { id: 'voxtral-small-latest', ownedBy: 'mistralai', contextWindow: null },
    ];
  }
}
