/** OpenRouter language model provider (OpenAI-compatible API). */

import type { Model } from '../../types/model.js';
import { OpenAILanguageModel } from './openai.js';

const EXCLUDED_MODEL_PREFIXES = ['text-embedding', 'whisper', 'tts'];

/** OpenRouter language model implementation using the OpenAI-compatible API. */
export class OpenRouterLanguageModel extends OpenAILanguageModel {
  protected override resolveAccess(): void {
    this.baseUrl = this.normalizeBaseUrl(
      this.baseUrl ?? process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1',
    );
    this.apiKey = this.apiKey ?? process.env.OPENROUTER_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'OpenRouter API key not found. Set the OPENROUTER_API_KEY environment variable.',
      );
    }
  }

  override get provider(): string {
    return 'openrouter';
  }

  protected override getDefaultModel(): string {
    return 'anthropic/claude-2';
  }

  protected override errorLabel(): string {
    return 'OpenRouter';
  }

  protected override getHeaders(): Record<string, string> {
    return {
      ...super.getHeaders(),
      // OpenRouter-specific required headers
      'HTTP-Referer': 'https://github.com/lfnovo/esperanto',
      'X-Title': 'Esperanto',
    };
  }

  protected override applyStructured(params: Record<string, unknown>): void {
    super.applyStructured(params);
    // OpenRouter doesn't support JSON response format for non-OpenAI models.
    const model = this.getModelName().toLowerCase();
    if (
      'response_format' in params &&
      !(model.startsWith('openai/') || model.startsWith('gpt-'))
    ) {
      delete params.response_format;
    }
  }

  override async listModels(): Promise<Model[]> {
    const response = await this.request(`${this.baseUrl}/models`, {
      headers: this.getHeaders(),
    });
    await this.raiseForStatus(response, this.errorLabel());

    const data = (await response.json()) as { data?: Record<string, unknown>[] };
    return (data.data ?? [])
      .filter(
        (model) =>
          typeof model.id === 'string' &&
          !EXCLUDED_MODEL_PREFIXES.some((prefix) => (model.id as string).startsWith(prefix)),
      )
      .map((model) => {
        const id = model.id as string;
        return {
          id,
          ownedBy: id.includes('/') ? (id.split('/')[0] as string) : 'OpenRouter',
          contextWindow:
            typeof model.context_window === 'number' ? model.context_window : null,
        };
      });
  }
}
