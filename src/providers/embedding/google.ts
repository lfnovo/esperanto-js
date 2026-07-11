/** Google GenAI embedding model provider with native task optimization support. */

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import { EmbeddingTaskType } from '../../types/task-type.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';

/** Task type mapping from universal enum to Gemini API values. */
export const GEMINI_TASK_MAPPING: Record<EmbeddingTaskType, string | null> = {
  [EmbeddingTaskType.RETRIEVAL_QUERY]: 'RETRIEVAL_QUERY',
  [EmbeddingTaskType.RETRIEVAL_DOCUMENT]: 'RETRIEVAL_DOCUMENT',
  [EmbeddingTaskType.CLASSIFICATION]: 'CLASSIFICATION',
  [EmbeddingTaskType.CLUSTERING]: 'CLUSTERING',
  [EmbeddingTaskType.SIMILARITY]: 'SEMANTIC_SIMILARITY',
  [EmbeddingTaskType.CODE_RETRIEVAL]: 'CODE_RETRIEVAL_QUERY',
  [EmbeddingTaskType.QUESTION_ANSWERING]: 'QUESTION_ANSWERING',
  [EmbeddingTaskType.FACT_VERIFICATION]: 'FACT_VERIFICATION',
  [EmbeddingTaskType.DEFAULT]: null,
};

export class GoogleEmbeddingModel extends EmbeddingModel {
  readonly provider = 'google';

  constructor(modelName?: string, config: EmbeddingModelConfig = {}) {
    super(modelName, config);

    this.apiKey =
      this.apiKey ?? process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
    if (!this.apiKey) {
      throw new Error('Google API key not found');
    }

    const baseHost = this.normalizeBaseUrl(
      process.env.GEMINI_API_BASE_URL ?? 'https://generativelanguage.googleapis.com',
    );
    this.baseUrl = `${baseHost}/v1beta`;
  }

  protected getDefaultModel(): string {
    return 'gemini-embedding-001';
  }

  private getHeaders(): Record<string, string> {
    return { 'Content-Type': 'application/json' };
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
      throw new Error(`Google API error: ${message}`);
    }
  }

  private getModelPath(): string {
    const modelName = this.getModelName();
    return modelName.startsWith('models/') ? modelName : `models/${modelName}`;
  }

  /** Convert universal task type to Gemini API parameter. */
  getTaskTypeParam(): string | null {
    if (!this.taskType) return null;
    return GEMINI_TASK_MAPPING[this.taskType] ?? null;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const results: number[][] = [];
    const modelPath = this.getModelPath();
    const geminiTaskType = this.getTaskTypeParam();

    for (let text of texts) {
      text = this.cleanText(text);

      // Fallback to base class emulation if no native mapping exists.
      if (geminiTaskType === null && this.taskType !== EmbeddingTaskType.DEFAULT) {
        const optimized = this.applyTaskOptimization([text]);
        text = optimized[0] ?? text;
      }

      const payload: Record<string, unknown> = {
        model: modelPath,
        content: { parts: [{ text }] },
      };
      if (geminiTaskType) {
        payload.task_type = geminiTaskType;
      }

      const response = await this.request(
        `${this.baseUrl}/${modelPath}:embedContent?key=${this.apiKey}`,
        { headers: this.getHeaders(), json: payload },
      );
      await this.handleError(response);

      const data = (await response.json()) as { embedding: { values: unknown[] } };
      results.push(data.embedding.values.map((value) => Number(value)));
    }

    return results;
  }

  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/models?key=${this.apiKey}`, {
        headers: this.getHeaders(),
      });
      await this.handleError(response);

      const data = (await response.json()) as {
        models?: Array<{ name: string; inputTokenLimit?: number }>;
      };
      return (data.models ?? []).map((model) => ({
        id: model.name.split('/').pop() ?? model.name,
        ownedBy: 'Google',
        contextWindow: model.inputTokenLimit ?? null,
      }));
    } catch {
      // Fallback to known models if the API call fails.
      return [
        { id: 'gemini-embedding-001', ownedBy: 'Google', contextWindow: 2048 },
        { id: 'text-embedding-005', ownedBy: 'Google', contextWindow: 2048 },
      ];
    }
  }
}
