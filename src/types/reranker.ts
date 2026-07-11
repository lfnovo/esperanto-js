/** Reranker types for Esperanto. */

import type { Usage } from './response.js';

/** Individual reranking result for a document. */
export interface RerankResult {
  /** Original document index. */
  index: number;
  /** Original document text. */
  document: string;
  /** Normalized 0-1 relevance score. */
  relevanceScore: number;
}

export interface RerankResponseInit {
  results: RerankResult[];
  model: string;
  usage?: Usage | null;
}

/** Standardized reranking response across all providers. */
export class RerankResponse {
  /** Ranked results (highest score first). */
  readonly results: RerankResult[];
  /** Model used for reranking. */
  readonly model: string;
  /** Token/request usage if available. */
  readonly usage: Usage | null;

  constructor(init: RerankResponseInit) {
    this.results = init.results;
    this.model = init.model;
    this.usage = init.usage ?? null;
  }

  /** The highest ranked result, or null when there are no results. */
  get topResult(): RerankResult | null {
    return this.results[0] ?? null;
  }

  /** The top `k` results. */
  getTopK(k: number): RerankResult[] {
    return this.results.slice(0, k);
  }
}
