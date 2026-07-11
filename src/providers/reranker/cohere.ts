/** Cohere reranker provider implementation (native v2 API). */

import { RerankerModel, type RerankerModelConfig, type RerankOptions } from './base.js';
import { RerankResponse, type RerankResult } from '../../types/reranker.js';
import type { Usage } from '../../types/response.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';

interface CohereRawResult {
  index?: number;
  relevance_score?: number;
}

/** Cohere reranker provider using the native v2 rerank API. */
export class CohereRerankerModel extends RerankerModel {
  readonly provider = 'cohere';

  constructor(modelName?: string, config: RerankerModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.COHERE_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Cohere API key not found. Set the COHERE_API_KEY environment variable.',
      );
    }

    // Endpoints carry their own version segment
    this.baseUrl = this.normalizeBaseUrl(this.baseUrl ?? 'https://api.cohere.com');
  }

  protected getDefaultModel(): string {
    return 'rerank-v4.0-pro';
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
      const errorData = JSON.parse(text) as { message?: string; error?: string };
      if (errorData && typeof errorData === 'object') {
        const message = errorData.message ?? errorData.error ?? 'Unknown error';
        throw new Error(`Cohere API error: ${message}`);
      }
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('Cohere API error')) throw e;
    }
    throw new Error(`Cohere API error: ${response.status} - ${text}`);
  }

  /**
   * Parse the Cohere API response. Cohere returns results already sorted by
   * relevance (descending) with `index` and `relevance_score`. Documents are
   * attached from the original list by index (Cohere v2 does not echo them
   * back).
   */
  private parseResponse(
    responseData: Record<string, unknown>,
    documents: string[],
  ): RerankResponse {
    const rawResults = (responseData.results as CohereRawResult[] | undefined) ?? [];
    const rawScores = rawResults.map((r) => r.relevance_score ?? 0.0);
    const normalizedScores = this.normalizeScores(rawScores);

    const results: RerankResult[] = rawResults.map((raw, i) => {
      const index = raw.index ?? i;
      return {
        index,
        document: index < documents.length ? (documents[index] as string) : '',
        relevanceScore: normalizedScores[i] ?? 0.0,
      };
    });
    results.sort((a, b) => b.relevanceScore - a.relevanceScore);

    let usage: Usage | null = null;
    const meta = responseData.meta as Record<string, unknown> | undefined;
    const billed = meta?.billed_units as Record<string, number | undefined> | undefined;
    if (billed) {
      const inputTokens = billed.input_tokens ?? 0;
      const outputTokens = billed.output_tokens ?? 0;
      usage = {
        promptTokens: inputTokens,
        completionTokens: outputTokens,
        totalTokens: inputTokens + outputTokens,
      };
    }

    return new RerankResponse({
      results,
      model: this.getModelName(),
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

    // Cohere uses top_n (not top_k) to cap the number of results
    const payload = {
      model: this.getModelName(),
      query: validated.query,
      documents: validated.documents,
      top_n: validated.topK,
    };

    let response: Response;
    try {
      response = await this.request(`${this.baseUrl}/v2/rerank`, {
        method: 'POST',
        headers: this.getHeaders(),
        json: payload,
        signal: options.signal,
      });
    } catch (e) {
      if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
        throw new Error('Request to Cohere API timed out');
      }
      throw new Error(
        `Network error calling Cohere API: ${e instanceof Error ? e.message : String(e)}`,
      );
    }

    if (response.status !== 200) {
      await this.handleError(response);
    }

    const responseData = (await response.json()) as Record<string, unknown>;
    return this.parseResponse(responseData, validated.documents);
  }

  /** Available Cohere reranker models (fetched from the API when possible). */
  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(
        `${this.baseUrl}/v1/models?endpoint=rerank`,
        { method: 'GET', headers: this.getHeaders() },
      );
      if (response.status !== 200) {
        await this.handleError(response);
      }
      const modelsData = (await response.json()) as {
        models?: Array<{ name: string; context_length?: number }>;
      };
      return (modelsData.models ?? []).map((model) => ({
        id: model.name,
        ownedBy: 'cohere',
        contextWindow: model.context_length ?? null,
        type: 'reranker' as const,
      }));
    } catch {
      return [
        {
          id: 'rerank-v4.0-pro',
          ownedBy: 'cohere',
          contextWindow: 4096,
          type: 'reranker',
        },
        {
          id: 'rerank-v3.5',
          ownedBy: 'cohere',
          contextWindow: 4096,
          type: 'reranker',
        },
      ];
    }
  }
}
