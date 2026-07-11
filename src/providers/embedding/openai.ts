/** OpenAI embedding model provider. */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import { extraApiConfig } from './shared.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';
import { validateAndDecodeEmbedding } from '../../utils/embedding.js';

interface OpenAIEmbeddingData {
  embedding?: unknown;
}

export class OpenAIEmbeddingModel extends EmbeddingModel {
  readonly provider: string = 'openai';

  constructor(modelName?: string, config: EmbeddingModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.OPENAI_API_KEY;
    if (!this.apiKey) {
      throw new Error('OpenAI API key not found');
    }

    this.baseUrl = this.normalizeBaseUrl(this.baseUrl ?? 'https://api.openai.com/v1');
  }

  protected getDefaultModel(): string {
    return 'text-embedding-3-small';
  }

  protected getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
    if (this.organization) {
      headers['OpenAI-Organization'] = this.organization;
    }
    return headers;
  }

  /** Parse OpenAI error payloads into a normalized error. */
  protected async handleError(response: Response): Promise<void> {
    if (response.status >= 400) {
      let message: string;
      const text = await safeText(response);
      try {
        const data = JSON.parse(text) as { error?: { message?: string } };
        message = data.error?.message ?? `HTTP ${response.status}`;
      } catch {
        message = `HTTP ${response.status}: ${text}`;
      }
      throw new Error(`OpenAI API error: ${message}`);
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

    const data = (await response.json()) as { data: OpenAIEmbeddingData[] };
    return data.data.map((item, idx) => validateAndDecodeEmbedding(idx, item.embedding));
  }

  async listModels(): Promise<Model[]> {
    const response = await this.request(`${this.baseUrl}/models`, {
      headers: this.getHeaders(),
    });
    await this.handleError(response);

    const data = (await response.json()) as {
      data: Array<{ id: string; owned_by?: string; context_window?: number }>;
    };
    return data.data
      .filter((model) => model.id.startsWith('text-embedding'))
      .map((model) => ({
        id: model.id,
        ownedBy: model.owned_by ?? 'openai',
        contextWindow: model.context_window ?? null,
      }));
  }
}
