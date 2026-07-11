/** ElevenLabs speech-to-text provider. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { TranscriptionResponse } from '../../types/stt.js';
import {
  SpeechToTextModel,
  type AudioInput,
  type SpeechToTextConfig,
  type TranscribeOptions,
} from './base.js';

/** ElevenLabs speech-to-text model implementation (Scribe). */
export class ElevenLabsSpeechToTextModel extends SpeechToTextModel {
  readonly provider = 'elevenlabs';

  constructor(modelName?: string, config: SpeechToTextConfig = {}) {
    super(modelName, config);
    this.apiKey = this.apiKey ?? process.env.ELEVENLABS_API_KEY;
    if (!this.apiKey) {
      throw new Error('ElevenLabs API key not found');
    }
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl) ?? 'https://api.elevenlabs.io/v1';
  }

  protected getDefaultModel(): string {
    return 'scribe_v1';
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

  async transcribe(
    audio: AudioInput,
    options: TranscribeOptions = {},
  ): Promise<TranscriptionResponse> {
    const { blob, filename } = await this.resolveAudioInput(audio, options.filename);

    // ElevenLabs STT doesn't support language or prompt parameters.
    const formData = new FormData();
    formData.append('file', blob, filename);
    formData.append('model_id', this.getModelName());

    const response = await this.request(`${this.baseUrl}/speech-to-text`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: formData,
      signal: options.signal,
    });
    await this.raiseForStatus(response);

    const responseData = (await response.json()) as { text: string };

    return {
      text: responseData.text,
      // ElevenLabs doesn't return detected language.
      language: options.language ?? null,
      duration: null,
      usage: null,
      model: this.getModelName(),
      provider: this.provider,
      segments: null,
    };
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: 'scribe_v1', ownedBy: 'ElevenLabs', contextWindow: null },
      { id: 'scribe_v1_experimental', ownedBy: 'ElevenLabs', contextWindow: null },
    ];
  }
}
