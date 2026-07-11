/** Ollama embedding model provider. */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import { extraApiConfig } from './shared.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';
import { validateAndDecodeEmbedding } from '../../utils/embedding.js';

export class OllamaEmbeddingModel extends EmbeddingModel {
  readonly provider = 'ollama';

  constructor(modelName?: string, config: EmbeddingModelConfig = {}) {
    super(modelName, config);

    this.baseUrl = this.normalizeBaseUrl(
      this.baseUrl ??
        process.env.OLLAMA_BASE_URL ??
        process.env.OLLAMA_API_BASE ??
        'http://localhost:11434',
    );
  }

  protected getDefaultModel(): string {
    return 'mxbai-embed-large';
  }

  private getHeaders(): Record<string, string> {
    return { 'Content-Type': 'application/json' };
  }

  private async handleError(response: Response): Promise<void> {
    if (response.status >= 400) {
      let message: string;
      const text = await safeText(response);
      try {
        const data = JSON.parse(text) as { error?: string };
        message = data.error ?? `HTTP ${response.status}`;
      } catch {
        message = `HTTP ${response.status}: ${text}`;
      }
      throw new Error(`Ollama API error: ${message}`);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (!texts || texts.length === 0) {
      throw new Error('Texts cannot be empty');
    }
    for (const text of texts) {
      if (text == null) {
        throw new Error('Text cannot be None');
      }
      if (!text.trim()) {
        throw new Error('Text cannot be empty');
      }
    }

    const cleaned = texts.map((text) => this.cleanText(text));

    const payload = {
      model: this.getModelName(),
      input: cleaned,
      ...extraApiConfig(this.config),
    };

    try {
      const response = await this.request(`${this.baseUrl}/api/embed`, {
        headers: this.getHeaders(),
        json: payload,
      });
      await this.handleError(response);

      const data = (await response.json()) as { embeddings: unknown[] };
      return data.embeddings.map((embedding, idx) =>
        validateAndDecodeEmbedding(idx, embedding),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to get embeddings: ${message}`);
    }
  }

  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/api/tags`, {
        headers: this.getHeaders(),
      });
      await this.handleError(response);

      const data = (await response.json()) as { models?: Array<{ name: string }> };
      return (data.models ?? []).map((model) => ({
        id: model.name,
        ownedBy: 'Ollama',
        contextWindow: 32768, // Default context window for Ollama
      }));
    } catch {
      return [];
    }
  }
}
