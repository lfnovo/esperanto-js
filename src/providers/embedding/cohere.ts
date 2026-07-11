/** Cohere embedding model provider (native v2 API). */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';
import { validateAndDecodeEmbedding } from '../../utils/embedding.js';

/** Configuration for the Cohere embedding provider. */
export interface CohereEmbeddingModelConfig extends EmbeddingModelConfig {
  /** Cohere input type (search_document, search_query, classification, clustering, image). */
  inputType?: string;
}

/** Cohere's /v2/embed accepts a maximum of 96 texts per request. */
export const COHERE_MAX_BATCH_SIZE = 96;

export class CohereEmbeddingModel extends EmbeddingModel {
  readonly provider = 'cohere';

  /** Cohere requires an input_type; defaults to search_document. */
  inputType: string;

  constructor(modelName?: string, config: CohereEmbeddingModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.COHERE_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Cohere API key not found. Set the COHERE_API_KEY environment variable.',
      );
    }

    // Endpoints carry their own version segment.
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl ?? 'https://api.cohere.com');

    this.inputType = config.inputType ?? 'search_document';
  }

  protected getDefaultModel(): string {
    return 'embed-v4.0';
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
        const data = JSON.parse(text) as { message?: string; error?: string };
        message = data.message ?? data.error ?? `HTTP ${response.status}`;
      } catch {
        message = `HTTP ${response.status}: ${text}`;
      }
      throw new Error(`Cohere API error: ${message}`);
    }
  }

  /** Build the request payload for a single batch of texts. */
  buildPayload(texts: string[]): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      model: this.getModelName(),
      texts,
      input_type: this.inputType,
      embedding_types: ['float'],
    };
    // embed-v4+ supports output_dimension; pass through when configured.
    if (this.outputDimensions) {
      payload.output_dimension = this.outputDimensions;
    }
    return payload;
  }

  private parseResponse(data: { embeddings?: { float?: unknown[] } }): number[][] {
    const floatEmbeddings = data.embeddings?.float ?? [];
    return floatEmbeddings.map((raw, idx) => validateAndDecodeEmbedding(idx, raw));
  }

  async embed(texts: string[]): Promise<number[][]> {
    const cleaned = texts.map((text) => this.cleanText(text));

    const results: number[][] = [];
    // Batch in groups of 96 to respect Cohere's per-request limit.
    for (let start = 0; start < cleaned.length; start += COHERE_MAX_BATCH_SIZE) {
      const batch = cleaned.slice(start, start + COHERE_MAX_BATCH_SIZE);
      const payload = this.buildPayload(batch);

      const response = await this.request(`${this.baseUrl}/v2/embed`, {
        headers: this.getHeaders(),
        json: payload,
      });
      await this.handleError(response);

      results.push(...this.parseResponse((await response.json()) as never));
    }
    return results;
  }

  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/v1/models?endpoint=embed`, {
        headers: this.getHeaders(),
      });
      await this.handleError(response);

      const data = (await response.json()) as {
        models?: Array<{ name: string; context_length?: number }>;
      };
      return (data.models ?? []).map((model) => ({
        id: model.name,
        ownedBy: 'cohere',
        contextWindow: model.context_length ?? null,
        type: 'embedding',
      }));
    } catch {
      return [
        { id: 'embed-v4.0', ownedBy: 'cohere', contextWindow: 128000, type: 'embedding' },
      ];
    }
  }
}
