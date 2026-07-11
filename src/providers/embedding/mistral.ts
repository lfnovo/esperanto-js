/** Mistral embedding model provider. */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import { extraApiConfig } from './shared.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';
import { validateAndDecodeEmbedding } from '../../utils/embedding.js';

export class MistralEmbeddingModel extends EmbeddingModel {
  readonly provider = 'mistral';

  constructor(modelName?: string, config: EmbeddingModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.MISTRAL_API_KEY;
    if (!this.apiKey) {
      throw new Error('Mistral API key not found. Set MISTRAL_API_KEY environment variable.');
    }

    // Mistral always uses its fixed API endpoint (parity with Python).
    this.baseUrl = 'https://api.mistral.ai/v1';
  }

  protected getDefaultModel(): string {
    return 'mistral-embed';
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
      throw new Error(`Mistral API error: ${message}`);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    const cleaned = texts.map((text) => this.cleanText(text));

    const payload = {
      model: this.getModelName(),
      input: cleaned,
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
    // Mistral's API does not provide a dynamic model listing endpoint for embeddings.
    return [{ id: 'mistral-embed', ownedBy: 'mistralai', contextWindow: null }];
  }
}
