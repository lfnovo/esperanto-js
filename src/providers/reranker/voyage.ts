/** Voyage reranker provider implementation. */

import { RerankerModel, type RerankerModelConfig, type RerankOptions } from './base.js';
import { RerankResponse, type RerankResult } from '../../types/reranker.js';
import type { Usage } from '../../types/response.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';

interface VoyageRawResult {
  index?: number;
  document?: string | null;
  relevance_score?: number;
}

/** Voyage reranker provider with HTTP API integration. */
export class VoyageRerankerModel extends RerankerModel {
  readonly provider = 'voyage';

  constructor(modelName?: string, config: RerankerModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.VOYAGE_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Voyage API key not found. Set VOYAGE_API_KEY environment variable or pass apiKey parameter.',
      );
    }

    this.baseUrl = this.normalizeBaseUrl(this.baseUrl ?? 'https://api.voyageai.com/v1');
  }

  protected getDefaultModel(): string {
    return 'rerank-2';
  }

  private getHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
  }

  private async handleError(response: Response): Promise<never> {
    const text = await safeText(response);
    try {
      const errorData = JSON.parse(text) as {
        error?: { message?: string; type?: string };
      };
      if (errorData && typeof errorData === 'object' && errorData.error) {
        const message = errorData.error.message ?? 'Unknown error';
        const type = errorData.error.type ?? 'Unknown';
        throw new Error(`Voyage API error (${type}): ${message}`);
      }
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('Voyage API error')) throw e;
    }
    throw new Error(`Voyage API error: ${response.status} - ${text}`);
  }

  private parseResponse(
    responseData: Record<string, unknown>,
    documents: string[],
  ): RerankResponse {
    const rawResults = (responseData.data as VoyageRawResult[] | undefined) ?? [];
    const rawScores = rawResults.map((r) => r.relevance_score ?? 0.0);
    const normalizedScores = this.normalizeScores(rawScores);

    const results: RerankResult[] = rawResults.map((raw, i) => {
      const index = raw.index ?? i;
      let document = raw.document;
      // Use original document if not returned in response
      if (document === null || document === undefined) {
        document = index < documents.length ? (documents[index] as string) : '';
      }
      return {
        index,
        document,
        relevanceScore: normalizedScores[i] ?? 0.0,
      };
    });
    results.sort((a, b) => b.relevanceScore - a.relevanceScore);

    let usage: Usage | null = null;
    if (responseData.usage && typeof responseData.usage === 'object') {
      const usageData = responseData.usage as Record<string, number | undefined>;
      usage = {
        promptTokens: usageData.prompt_tokens ?? 0,
        completionTokens: usageData.completion_tokens ?? 0,
        totalTokens: usageData.total_tokens ?? 0,
      };
    }

    return new RerankResponse({
      results,
      model: (responseData.model as string | undefined) ?? this.getModelName(),
      usage,
    });
  }

  async rerank(
    query: string,
    documents: string[],
    topK?: number,
    options: RerankOptions = {},
  ): Promise<RerankResponse> {
    const validated = this.validateInputs(query, documents, topK);

    const payload = {
      model: this.getModelName(),
      query: validated.query,
      documents: validated.documents,
      top_k: validated.topK,
      return_documents: true, // Always return documents for consistent interface
    };

    let response: Response;
    try {
      response = await this.request(`${this.baseUrl}/rerank`, {
        method: 'POST',
        headers: this.getHeaders(),
        json: payload,
        signal: options.signal,
      });
    } catch (e) {
      if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
        throw new Error('Request to Voyage API timed out');
      }
      throw new Error(
        `Network error calling Voyage API: ${e instanceof Error ? e.message : String(e)}`,
      );
    }

    if (response.status !== 200) {
      await this.handleError(response);
    }

    const responseData = (await response.json()) as Record<string, unknown>;
    return this.parseResponse(responseData, validated.documents);
  }

  /** Available Voyage reranker models. */
  async listModels(): Promise<Model[]> {
    return [
      { id: 'rerank-2', ownedBy: 'voyage', contextWindow: 4000 },
      { id: 'rerank-1', ownedBy: 'voyage', contextWindow: 4000 },
    ];
  }
}
