/** Voyage AI embedding model provider. */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import { extraApiConfig } from './shared.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';
import { validateAndDecodeEmbedding } from '../../utils/embedding.js';

export class VoyageEmbeddingModel extends EmbeddingModel {
  readonly provider = 'voyage';

  constructor(modelName?: string, config: EmbeddingModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.VOYAGE_API_KEY;
    if (!this.apiKey) {
      throw new Error('Voyage API key not found');
    }

    this.baseUrl = this.normalizeBaseUrl(this.baseUrl ?? 'https://api.voyageai.com/v1');
  }

  protected getDefaultModel(): string {
    return 'voyage-3-large';
  }

  private getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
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
      throw new Error(`Voyage API error: ${message}`);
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

    const data = (await response.json()) as { data: Array<{ embedding?: unknown }> };
    return data.data.map((item, idx) => validateAndDecodeEmbedding(idx, item.embedding));
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: 'voyage-3-large', ownedBy: 'Voyage AI', contextWindow: 32000 },
      { id: 'voyage-3.5', ownedBy: 'Voyage AI', contextWindow: 32000 },
      { id: 'voyage-3.5-lite', ownedBy: 'Voyage AI', contextWindow: 32000 },
      { id: 'voyage-code-3', ownedBy: 'Voyage AI', contextWindow: 32000 },
      { id: 'voyage-finance-2', ownedBy: 'Voyage AI', contextWindow: 32000 },
      { id: 'voyage-law-2', ownedBy: 'Voyage AI', contextWindow: 16000 },
      { id: 'voyage-code-2', ownedBy: 'Voyage AI', contextWindow: 16000 },
    ];
  }
}
