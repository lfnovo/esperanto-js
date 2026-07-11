/** OpenAI-compatible embedding provider for custom endpoints. */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import { extraApiConfig } from './shared.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';
import { validateAndDecodeEmbedding } from '../../utils/embedding.js';

interface CompatibleErrorPayload {
  error?: { message?: string };
  detail?: { message?: string };
  message?: string;
}

export class OpenAICompatibleEmbeddingModel extends EmbeddingModel {
  readonly provider = 'openai-compatible';

  constructor(modelName?: string, config: EmbeddingModelConfig = {}) {
    super(modelName, config);

    // Configuration precedence: config > modality env var > generic env var
    this.baseUrl = this.normalizeBaseUrl(
      this.baseUrl ??
        process.env.OPENAI_COMPATIBLE_BASE_URL_EMBEDDING ??
        process.env.OPENAI_COMPATIBLE_BASE_URL,
    );
    if (!this.baseUrl) {
      throw new Error(
        'OpenAI-compatible base URL is required. ' +
          'Set OPENAI_COMPATIBLE_BASE_URL_EMBEDDING or OPENAI_COMPATIBLE_BASE_URL ' +
          'environment variable or provide baseUrl in config.',
      );
    }

    // Some endpoints don't require authentication.
    this.apiKey =
      this.apiKey ??
      process.env.OPENAI_COMPATIBLE_API_KEY_EMBEDDING ??
      process.env.OPENAI_COMPATIBLE_API_KEY ??
      'not-required';
  }

  protected getDefaultModel(): string {
    return 'text-embedding-3-small';
  }

  private getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  /** Parse errors from multiple common OpenAI-compatible formats. */
  private async handleError(response: Response): Promise<void> {
    if (response.status >= 400) {
      let message: string;
      const text = await safeText(response);
      try {
        const data = JSON.parse(text) as CompatibleErrorPayload;
        message =
          data.error?.message ??
          data.detail?.message ??
          data.message ??
          `HTTP ${response.status}`;
      } catch {
        message = `HTTP ${response.status}: ${text}`;
      }
      throw new Error(`OpenAI-compatible embedding endpoint error: ${message}`);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    try {
      const cleaned = texts.map((text) => this.cleanText(text));

      const payload = {
        input: cleaned,
        model: this.getModelName(),
        encoding_format: 'float',
        ...extraApiConfig(this.config),
      };

      const response = await this.request(`${this.baseUrl}/embeddings`, {
        headers: this.getHeaders(),
        json: payload,
      });
      await this.handleError(response);

      const data = (await response.json()) as { data: Array<{ embedding?: unknown }> };
      return data.data.map((item, idx) => validateAndDecodeEmbedding(idx, item.embedding));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to generate embeddings: ${message}`);
    }
  }

  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/models`, {
        headers: this.getHeaders(),
      });
      await this.handleError(response);

      const data = (await response.json()) as {
        data?: Array<{ id: string; owned_by?: string; context_window?: number }>;
      };
      return (data.data ?? []).map((model) => ({
        id: model.id,
        ownedBy: model.owned_by ?? 'custom',
        contextWindow: model.context_window ?? null,
      }));
    } catch {
      // Endpoint may not support model listing; degrade gracefully.
      return [];
    }
  }
}
