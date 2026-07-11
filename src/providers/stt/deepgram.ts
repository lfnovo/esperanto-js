/** Deepgram speech-to-text provider. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { TranscriptionResponse, TranscriptionSegment } from '../../types/stt.js';
import {
  SpeechToTextModel,
  guessAudioContentType,
  type AudioInput,
  type SpeechToTextConfig,
  type TranscribeOptions,
} from './base.js';

// Deepgram-specific per-utterance fields routed through
// TranscriptionSegment.metadata.
const DEEPGRAM_UTTERANCE_METADATA_KEYS = ['channel', 'confidence', 'id', 'speaker'] as const;

interface DeepgramListenResponse {
  metadata?: { duration?: number };
  results?: {
    channels?: Array<{ alternatives?: Array<{ transcript?: string }> }>;
    utterances?: Array<Record<string, unknown>>;
  };
}

/** Deepgram speech-to-text provider (Nova / Whisper models). */
export class DeepgramSpeechToTextModel extends SpeechToTextModel {
  readonly provider = 'deepgram';

  constructor(modelName?: string, config: SpeechToTextConfig = {}) {
    super(modelName, config);
    this.apiKey = this.apiKey ?? process.env.DEEPGRAM_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Deepgram API key not found. Set DEEPGRAM_API_KEY environment variable.',
      );
    }
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl) ?? 'https://api.deepgram.com/v1';
  }

  protected getDefaultModel(): string {
    return 'nova-3';
  }

  protected getHeaders(contentType: string): Record<string, string> {
    return {
      Authorization: `Token ${this.apiKey}`,
      'Content-Type': contentType,
    };
  }

  protected override async raiseForStatus(response: Response): Promise<void> {
    if (!response.ok) {
      const text = await safeText(response);
      let message = `HTTP ${response.status}: ${text}`;
      try {
        const data = JSON.parse(text) as { err_msg?: string; message?: string };
        message = data.err_msg ?? data.message ?? `HTTP ${response.status}`;
      } catch {
        // non-JSON error body
      }
      throw new Error(`Deepgram API error: ${message}`);
    }
  }

  private buildResponse(responseData: DeepgramListenResponse): TranscriptionResponse {
    const results = responseData.results ?? {};
    const channels = results.channels ?? [];
    const alternatives = channels[0]?.alternatives ?? [];
    const text = (alternatives[0]?.transcript as string | undefined) ?? '';

    const durationRaw = responseData.metadata?.duration;
    const duration = durationRaw != null ? Number(durationRaw) : null;

    const rawUtterances = results.utterances;
    let segments: TranscriptionSegment[] | null = null;
    if (rawUtterances && rawUtterances.length > 0) {
      segments = rawUtterances.map((utterance) => {
        const metadata: Record<string, unknown> = {};
        for (const key of DEEPGRAM_UTTERANCE_METADATA_KEYS) {
          if (key in utterance) metadata[key] = utterance[key];
        }
        return {
          text: String(utterance.transcript ?? ''),
          start: Number(utterance.start ?? 0),
          end: Number(utterance.end ?? 0),
          metadata: Object.keys(metadata).length > 0 ? metadata : null,
        };
      });
    }

    return {
      text,
      language: null,
      duration,
      usage: null,
      model: this.getModelName(),
      provider: this.provider,
      segments,
    };
  }

  async transcribe(
    audio: AudioInput,
    options: TranscribeOptions = {},
  ): Promise<TranscriptionResponse> {
    const { blob, filename } = await this.resolveAudioInput(audio, options.filename);
    const audioData = new Uint8Array(await blob.arrayBuffer());
    const contentType = blob.type || guessAudioContentType(filename);

    const params = new URLSearchParams({
      model: this.getModelName(),
      utterances: 'true',
    });
    if (options.language) params.set('language', options.language);

    const response = await this.request(
      `${this.baseUrl}/listen?${params.toString()}`,
      {
        method: 'POST',
        headers: this.getHeaders(contentType),
        body: audioData,
        signal: options.signal,
      },
    );
    await this.raiseForStatus(response);

    return this.buildResponse((await response.json()) as DeepgramListenResponse);
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: 'nova-3', ownedBy: 'deepgram', contextWindow: null },
      { id: 'nova-2', ownedBy: 'deepgram', contextWindow: null },
      { id: 'whisper-large', ownedBy: 'deepgram', contextWindow: null },
      { id: 'whisper-medium', ownedBy: 'deepgram', contextWindow: null },
      { id: 'whisper-small', ownedBy: 'deepgram', contextWindow: null },
      { id: 'whisper-base', ownedBy: 'deepgram', contextWindow: null },
      { id: 'whisper-tiny', ownedBy: 'deepgram', contextWindow: null },
    ];
  }
}
