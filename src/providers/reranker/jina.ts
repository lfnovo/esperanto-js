/** Jina reranker provider implementation. */

import { RerankerModel, type RerankerModelConfig, type RerankOptions } from './base.js';
import { RerankResponse, type RerankResult } from '../../types/reranker.js';
import type { Usage } from '../../types/response.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';

interface JinaRawResult {
  index?: number;
  document?: unknown;
  relevance_score?: number;
}

/** Jina reranker provider with HTTP API integration. */
export class JinaRerankerModel extends RerankerModel {
  readonly provider = 'jina';

  constructor(modelName?: string, config: RerankerModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.JINA_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Jina API key not found. Set JINA_API_KEY environment variable or pass apiKey parameter.',
      );
    }

    this.baseUrl = this.normalizeBaseUrl(this.baseUrl ?? 'https://api.jina.ai/v1');
  }

  protected getDefaultModel(): string {
    return 'jina-reranker-v2-base-multilingual';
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
        throw new Error(`Jina API error (${type}): ${message}`);
      }
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('Jina API error')) throw e;
    }
    throw new Error(`Jina API error: ${response.status} - ${text}`);
  }

  /** Extract the document text from Jina's flexible document format. */
  private extractDocument(
    document: unknown,
    index: number,
    documents: string[],
  ): string {
    if (document !== null && typeof document === 'object') {
      const doc = document as Record<string, unknown>;
      if (typeof doc.text === 'string') return doc.text;
      if (typeof doc.content === 'string') return doc.content;
      if (typeof doc.body === 'string') return doc.body;
      return JSON.stringify(document);
    }
    if (document === null || document === undefined) {
      return index < documents.length ? (documents[index] as string) : '';
    }
    return typeof document === 'string' ? document : String(document);
  }

  private parseResponse(
    responseData: Record<string, unknown>,
    documents: string[],
  ): RerankResponse {
    const rawResults = (responseData.results as JinaRawResult[] | undefined) ?? [];
    const rawScores = rawResults.map((r) => r.relevance_score ?? 0.0);
    const normalizedScores = this.normalizeScores(rawScores);

    const results: RerankResult[] = rawResults.map((raw, i) => ({
      index: raw.index ?? i,
      document: this.extractDocument(raw.document, raw.index ?? i, documents),
      relevanceScore: normalizedScores[i] ?? 0.0,
    }));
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
      top_n: validated.topK, // Jina uses top_n instead of top_k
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
        throw new Error('Request to Jina API timed out');
      }
      throw new Error(
        `Network error calling Jina API: ${e instanceof Error ? e.message : String(e)}`,
      );
    }

    if (response.status !== 200) {
      await this.handleError(response);
    }

    const responseData = (await response.json()) as Record<string, unknown>;
    return this.parseResponse(responseData, validated.documents);
  }

  /** Available Jina reranker models. */
  async listModels(): Promise<Model[]> {
    return [
      { id: 'jina-reranker-v2-base-multilingual', ownedBy: 'jina', contextWindow: 1024 },
      { id: 'jina-reranker-v1-base-en', ownedBy: 'jina', contextWindow: 512 },
    ];
  }
}
