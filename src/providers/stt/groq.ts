/** Groq speech-to-text provider (OpenAI-compatible Whisper API). */

import type { Model } from '../../types/model.js';
import { OpenAISpeechToTextModel } from './openai.js';

/** Groq speech-to-text model implementation using the OpenAI-compatible API. */
export class GroqSpeechToTextModel extends OpenAISpeechToTextModel {
  override readonly provider: string = 'groq';

  protected override envApiKey(): string | undefined {
    return process.env.GROQ_API_KEY;
  }

  protected override missingKeyMessage(): string {
    return 'Groq API key not found';
  }

  protected override defaultBaseUrl(): string {
    return 'https://api.groq.com/openai/v1';
  }

  protected override getDefaultModel(): string {
    return 'whisper-large-v3';
  }

  override async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/models`, {
        headers: this.getHeaders(),
      });
      await this.raiseForStatus(response);

      const data = (await response.json()) as { data: Array<{ id: string }> };
      return data.data
        .filter((model) => model.id.startsWith('whisper'))
        .map((model) => ({
          id: model.id,
          ownedBy: 'Groq',
          contextWindow: null,
        }));
    } catch {
      return [];
    }
  }
}
