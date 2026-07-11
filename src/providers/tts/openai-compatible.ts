/** OpenAI-compatible text-to-speech provider for custom endpoints. */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { Voice } from '../../types/tts.js';
import type { TextToSpeechConfig } from './base.js';
import { OpenAITextToSpeechModel } from './openai.js';

/**
 * OpenAI-compatible Text-to-Speech provider for custom endpoints.
 *
 * Extends the OpenAI TTS implementation to work with any OpenAI-compatible
 * TTS endpoint, with graceful fallback for features that may not be
 * supported by all endpoints (voice listing, model listing).
 */
export class OpenAICompatibleTextToSpeechModel extends OpenAITextToSpeechModel {
  override readonly provider: string = 'openai-compatible';

  constructor(modelName?: string, config: TextToSpeechConfig = {}) {
    const baseUrl =
      config.baseUrl ??
      process.env.OPENAI_COMPATIBLE_BASE_URL_TTS ??
      process.env.OPENAI_COMPATIBLE_BASE_URL;
    if (!baseUrl) {
      throw new Error(
        'OpenAI-compatible base URL is required. ' +
          'Set OPENAI_COMPATIBLE_BASE_URL_TTS or OPENAI_COMPATIBLE_BASE_URL ' +
          'environment variable or provide baseUrl in config.',
      );
    }

    const apiKey =
      config.apiKey ??
      process.env.OPENAI_COMPATIBLE_API_KEY_TTS ??
      process.env.OPENAI_COMPATIBLE_API_KEY ??
      // Some endpoints don't require authentication.
      'not-required';

    super(modelName, { ...config, apiKey, baseUrl });
    this.baseUrl = this.normalizeBaseUrl(baseUrl);
  }

  protected override errorLabel(): string {
    return 'OpenAI-compatible TTS endpoint error';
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
      throw new Error(`${this.errorLabel()}: ${message}`);
    }
  }

  override async getAvailableVoices(): Promise<Record<string, Voice>> {
    try {
      const response = await this.request(`${this.baseUrl}/audio/voices`, {
        headers: this.getHeaders(),
      });
      await this.raiseForStatus(response);

      const data = (await response.json()) as {
        voices?: Array<{
          id?: string;
          name?: string;
          gender?: string;
          language_code?: string;
          description?: string;
        }>;
      };

      const voices: Record<string, Voice> = {};
      for (const voiceData of data.voices ?? []) {
        if (voiceData.id) {
          voices[voiceData.id] = {
            name: voiceData.name ?? voiceData.id,
            id: voiceData.id,
            gender: voiceData.gender ?? 'NEUTRAL',
            languageCode: voiceData.language_code ?? 'en-US',
            description: voiceData.description ?? '',
          };
        }
      }
      return voices;
    } catch {
      // Endpoint doesn't support voice listing — return a default voice.
      return {
        default: {
          name: 'default',
          id: 'default',
          gender: 'NEUTRAL',
          languageCode: 'en-US',
          description: 'Default voice for OpenAI-compatible endpoint',
        },
      };
    }
  }

  override async listModels(): Promise<Model[]> {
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
