/** Google GenAI (Gemini) speech-to-text provider. */

import { Buffer } from 'node:buffer';
import { extname } from 'node:path';

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { TranscriptionResponse } from '../../types/stt.js';
import {
  SpeechToTextModel,
  type AudioInput,
  type SpeechToTextConfig,
  type TranscribeOptions,
} from './base.js';

const GOOGLE_AUDIO_MIME_TYPES: Record<string, string> = {
  '.mp3': 'audio/mp3',
  '.wav': 'audio/wav',
  '.aiff': 'audio/aiff',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
};

/**
 * Google GenAI speech-to-text model implementation.
 *
 * Uses the Gemini API for audio transcription via the generateContent
 * endpoint (Gemini audio understanding, not Cloud Speech-to-Text).
 */
export class GoogleSpeechToTextModel extends SpeechToTextModel {
  readonly provider = 'google';

  constructor(modelName?: string, config: SpeechToTextConfig = {}) {
    super(modelName, config);
    this.apiKey = this.apiKey ?? process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Google API key not found. Please set GOOGLE_API_KEY or GEMINI_API_KEY environment variable.',
      );
    }

    const baseHost =
      this.normalizeBaseUrl(this.baseUrl) ??
      this.normalizeBaseUrl(process.env.GEMINI_API_BASE_URL) ??
      'https://generativelanguage.googleapis.com';
    this.baseUrl = `${baseHost}/v1beta`;
  }

  protected getDefaultModel(): string {
    return 'gemini-2.5-flash';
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
      throw new Error(`Google API error: ${message}`);
    }
  }

  /** Get the MIME type from the file extension, restricted to supported formats. */
  protected getMimeType(filename: string): string {
    const extension = extname(filename).toLowerCase();
    const mimeType = GOOGLE_AUDIO_MIME_TYPES[extension];
    if (!mimeType) {
      throw new Error(
        `Unsupported audio format: ${extension}. ` +
          `Supported formats: ${Object.keys(GOOGLE_AUDIO_MIME_TYPES).join(', ')}`,
      );
    }
    return mimeType;
  }

  /** Build the transcription prompt for the Gemini API. */
  protected buildPrompt(language?: string, prompt?: string): string {
    const parts = ['Generate a transcript of the speech in this audio file.'];
    if (language) {
      parts.push(`The audio is in ${language} language.`);
    }
    if (prompt) {
      parts.push(prompt);
    }
    return parts.join(' ');
  }

  async transcribe(
    audio: AudioInput,
    options: TranscribeOptions = {},
  ): Promise<TranscriptionResponse> {
    const { blob, filename } = await this.resolveAudioInput(audio, options.filename);
    const audioBytes = new Uint8Array(await blob.arrayBuffer());
    const mimeType = this.getMimeType(filename);
    const audioBase64 = Buffer.from(audioBytes).toString('base64');

    const modelName = this.getModelName();
    const payload = {
      contents: [
        {
          parts: [
            { text: this.buildPrompt(options.language, options.prompt) },
            {
              inline_data: {
                mime_type: mimeType,
                data: audioBase64,
              },
            },
          ],
        },
      ],
    };

    const response = await this.request(
      `${this.baseUrl}/models/${modelName}:generateContent?key=${this.apiKey}`,
      {
        method: 'POST',
        json: payload,
        signal: options.signal,
      },
    );
    await this.raiseForStatus(response);

    const responseData = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = responseData.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== 'string') {
      throw new Error(
        `Failed to parse transcription from response. ` +
          `Response structure: ${Object.keys(responseData).join(', ')}`,
      );
    }

    return {
      text,
      // Pass through from the request; Gemini does not report detected language.
      language: options.language ?? null,
      duration: null,
      usage: null,
      model: modelName,
      provider: this.provider,
      segments: null,
    };
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: 'gemini-2.5-flash', ownedBy: 'Google', contextWindow: 1000000 },
      { id: 'gemini-2.0-flash', ownedBy: 'Google', contextWindow: 1000000 },
    ];
  }
}
