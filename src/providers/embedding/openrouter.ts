/** OpenRouter embedding model provider (OpenAI-compatible API). */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import { extraApiConfig } from './shared.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';

export class OpenRouterEmbeddingModel extends EmbeddingModel {
  readonly provider = 'openrouter';

  constructor(modelName?: string, config: EmbeddingModelConfig = {}) {
    super(modelName, config);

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

  protected getDefaultModel(): string {
    return 'openai/text-embedding-3-small';
  }

  protected getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://github.com/lfnovo/esperanto',
      'X-Title': 'Esperanto',
    };
  }

  private async handleError(response: Response): Promise<void> {
    if (response.status >= 400) {
      let message: string;
      const text = await safeText(response);
      try {
        const data = JSON.parse(text) as { error?: { message?: string } };
        message = data.error?.message ?? `HTTP ${response.status}`;
      } catch {
        message = `HTTP ${response.status}: ${text}`;
      }
      throw new Error(`OpenRouter API error: ${message}`);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    const cleaned = texts.map((text) => this.cleanText(text));

    const payload = {
      input: cleaned,
      model: this.getModelName(),
      ...extraApiConfig(this.config),
    };

    const response = await this.request(`${this.baseUrl}/embeddings`, {
      headers: this.getHeaders(),
      json: payload,
    });
    await this.handleError(response);

    const data = (await response.json()) as { data: Array<{ embedding: unknown[] }> };
    return data.data.map((item) => item.embedding.map((value) => Number(value)));
  }

  async listModels(): Promise<Model[]> {
    // OpenRouter's /embeddings/models endpoint returns only embedding models.
    const response = await this.request(`${this.baseUrl}/embeddings/models`, {
      headers: this.getHeaders(),
    });
    await this.handleError(response);

    const data = (await response.json()) as {
      data: Array<{ id: string; context_length?: number }>;
    };
    return data.data.map((model) => ({
      id: model.id,
      ownedBy: model.id.includes('/') ? (model.id.split('/')[0] as string) : 'OpenRouter',
      contextWindow: model.context_length ?? null,
    }));
  }
}
