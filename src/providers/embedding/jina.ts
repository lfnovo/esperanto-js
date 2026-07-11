/** Jina AI embedding model provider with native support for advanced features. */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import { EmbeddingTaskType } from '../../types/task-type.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';
import { validateAndDecodeEmbedding } from '../../utils/embedding.js';

/** Task type mapping from universal enum to Jina API values. */
export const JINA_TASK_MAPPING: Partial<Record<EmbeddingTaskType, string | null>> = {
  [EmbeddingTaskType.RETRIEVAL_QUERY]: 'retrieval.query',
  [EmbeddingTaskType.RETRIEVAL_DOCUMENT]: 'retrieval.passage',
  [EmbeddingTaskType.SIMILARITY]: 'text-matching',
  [EmbeddingTaskType.CLASSIFICATION]: 'classification',
  [EmbeddingTaskType.CLUSTERING]: 'separation',
  [EmbeddingTaskType.CODE_RETRIEVAL]: 'code.query',
  [EmbeddingTaskType.DEFAULT]: null,
};

export class JinaEmbeddingModel extends EmbeddingModel {
  readonly provider = 'jina';

  constructor(modelName?: string, config: EmbeddingModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.JINA_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        "Jina API key not found. Please set the JINA_API_KEY environment " +
          "variable or pass it as 'apiKey' parameter.",
      );
    }

    this.baseUrl = this.normalizeBaseUrl(
      this.baseUrl ?? 'https://api.jina.ai/v1/embeddings',
    );
  }

  protected getDefaultModel(): string {
    return 'jina-embeddings-v3';
  }

  /** Jina handles task optimization natively via API - no prefixes. */
  protected override applyTaskOptimization(texts: string[]): string[] {
    return texts;
  }

  /** Jina handles late chunking natively via API - no local chunking. */
  protected override applyLateChunking(texts: string[]): string[] {
    return texts;
  }

  private getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  /** Map universal task type to Jina-specific value. */
  mapTaskType(): string | null {
    if (!this.taskType) return null;
    return JINA_TASK_MAPPING[this.taskType] ?? null;
  }

  /** Build the request payload for the Jina API. */
  buildRequestPayload(texts: string[]): Record<string, unknown> {
    const cleaned = texts.map((text) => this.cleanText(text));

    const payload: Record<string, unknown> = {
      model: this.getModelName(),
      input: cleaned.map((text) => ({ text })),
    };

    if (this.taskType) {
      const jinaTask = this.mapTaskType();
      if (jinaTask) {
        payload.task = jinaTask;
      }
    }

    // All advanced features are natively supported.
    if (this.lateChunking) {
      payload.late_chunking = true;
    }
    if (this.truncateAtMaxLength) {
      payload.truncate = true;
    }
    if (this.outputDimensions) {
      payload.dimensions = this.outputDimensions;
    }

    return payload;
  }

  private async handleError(response: Response): Promise<void> {
    const text = await safeText(response);
    try {
      const data = JSON.parse(text) as { error?: { message?: string; type?: string } };
      const message = data.error?.message ?? 'Unknown error';
      const type = data.error?.type ?? 'Unknown';
      throw new Error(`Jina API error (${type}): ${message}`);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`Jina API error: ${response.status} - ${text}`);
      }
      throw error;
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (!texts || texts.length === 0) return [];

    const payload = this.buildRequestPayload(texts);

    const response = await this.request(this.baseUrl ?? '', {
      headers: this.getHeaders(),
      json: payload,
    });

    if (response.status !== 200) {
      await this.handleError(response);
    }

    const data = (await response.json()) as { data?: Array<{ embedding?: unknown }> };
    return (data.data ?? []).map((item, idx) =>
      validateAndDecodeEmbedding(idx, item.embedding),
    );
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: 'jina-embeddings-v4', ownedBy: 'jina', contextWindow: 8192 },
      { id: 'jina-embeddings-v3', ownedBy: 'jina', contextWindow: 8192 },
      { id: 'jina-embeddings-v2-base-en', ownedBy: 'jina', contextWindow: 8192 },
      { id: 'jina-embeddings-v2-small-en', ownedBy: 'jina', contextWindow: 8192 },
      { id: 'jina-embeddings-v2-base-multilingual', ownedBy: 'jina', contextWindow: 8192 },
      { id: 'jina-clip-v1', ownedBy: 'jina', contextWindow: null }, // Multimodal model
      { id: 'jina-clip-v2', ownedBy: 'jina', contextWindow: null }, // Multimodal model
    ];
  }
}
