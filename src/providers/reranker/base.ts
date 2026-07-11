/** Base reranker model interface. */

import { BaseProvider, type BaseProviderConfig } from '../base.js';
import type { RerankResponse } from '../../types/reranker.js';
import type { ProviderType } from '../../utils/timeout.js';

/** Configuration for reranker providers. */
export interface RerankerModelConfig extends BaseProviderConfig {}

/** Per-call options for reranking. */
export interface RerankOptions {
  /** Abort signal for cancellation. */
  signal?: AbortSignal;
}

/** Base class for all reranker providers. */
export abstract class RerankerModel extends BaseProvider {
  protected getProviderType(): ProviderType {
    return 'reranker';
  }

  /**
   * Rerank documents based on relevance to the query. Returns results ranked
   * highest score first; `topK` limits the number of results.
   */
  abstract rerank(
    query: string,
    documents: string[],
    topK?: number,
    options?: RerankOptions,
  ): Promise<RerankResponse>;

  /**
   * Validate and normalize inputs.
   *
   * @throws {Error} If the query is empty, documents are empty, or topK is invalid.
   */
  protected validateInputs(
    query: string,
    documents: string[],
    topK?: number,
  ): { query: string; documents: string[]; topK: number } {
    if (!query || !query.trim()) {
      throw new Error('Query cannot be empty');
    }
    if (!documents || documents.length === 0) {
      throw new Error('Documents list cannot be empty');
    }
    if (documents.some((doc) => typeof doc !== 'string')) {
      throw new Error('All documents must be strings');
    }
    let k = topK ?? documents.length;
    if (k <= 0) throw new Error('topK must be positive');
    if (k > documents.length) k = documents.length;
    return { query: query.trim(), documents, topK: k };
  }

  /** Normalize scores to the 0-1 range using min-max normalization. */
  protected normalizeScores(scores: number[]): number[] {
    if (scores.length === 0) return [];
    const min = Math.min(...scores);
    const max = Math.max(...scores);
    if (max === min) return scores.map(() => 0.5);
    return scores.map((s) => (s - min) / (max - min));
  }
}
