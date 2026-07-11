/** Google Vertex AI embedding model provider. */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { EmbeddingModel, type EmbeddingModelConfig } from './base.js';
import type { Model } from '../../types/model.js';
import { safeText } from '../../utils/http.js';

const execFileAsync = promisify(execFile);

/** Configuration for the Vertex AI embedding provider. */
export interface VertexEmbeddingModelConfig extends EmbeddingModelConfig {
  /** Google Cloud project ID. Falls back to VERTEX_PROJECT / GOOGLE_CLOUD_PROJECT. */
  vertexProject?: string;
  /** Google Cloud location. Falls back to VERTEX_LOCATION, default "us-central1". */
  vertexLocation?: string;
}

export class VertexEmbeddingModel extends EmbeddingModel {
  readonly provider = 'vertex';

  projectId: string;
  location: string;

  /** Cached OAuth access token and its expiry (epoch seconds). */
  protected accessToken: string | null = null;
  protected tokenExpiry = 0;

  constructor(modelName?: string, config: VertexEmbeddingModelConfig = {}) {
    super(modelName, config);

    const projectId =
      config.vertexProject ??
      process.env.VERTEX_PROJECT ??
      process.env.GOOGLE_CLOUD_PROJECT;
    if (!projectId) {
      throw new Error(
        'Google Cloud project ID not found. Please set VERTEX_PROJECT or GOOGLE_CLOUD_PROJECT environment variable.',
      );
    }
    this.projectId = projectId;
    this.location = config.vertexLocation ?? process.env.VERTEX_LOCATION ?? 'us-central1';

    this.baseUrl = `https://${this.location}-aiplatform.googleapis.com/v1`;
  }

  protected getDefaultModel(): string {
    return 'text-embedding-005';
  }

  /** Get an OAuth 2.0 access token for Google Cloud APIs via gcloud. */
  protected async getAccessToken(): Promise<string> {
    const now = Date.now() / 1000;

    // Reuse the cached token while valid (with a 5-minute buffer).
    if (this.accessToken && now < this.tokenExpiry - 300) {
      return this.accessToken;
    }

    try {
      const { stdout } = await execFileAsync('gcloud', [
        'auth',
        'application-default',
        'print-access-token',
      ]);
      this.accessToken = stdout.trim();
      // Tokens typically expire in 1 hour.
      this.tokenExpiry = now + 3600;
      return this.accessToken;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Failed to get access token. Make sure you're authenticated with 'gcloud auth application-default login': ${message}`,
      );
    }
  }

  private async getHeaders(): Promise<Record<string, string>> {
    return {
      Authorization: `Bearer ${await this.getAccessToken()}`,
      'Content-Type': 'application/json',
    };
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
      throw new Error(`Vertex AI API error: ${message}`);
    }
  }

  private getModelPath(): string {
    return `projects/${this.projectId}/locations/${this.location}/publishers/google/models/${this.getModelName()}`;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const cleaned = texts.map((text) => this.cleanText(text));

    const results: number[][] = [];
    const modelPath = this.getModelPath();

    for (const text of cleaned) {
      const payload = { instances: [{ content: text }] };

      const response = await this.request(`${this.baseUrl}/${modelPath}:predict`, {
        headers: await this.getHeaders(),
        json: payload,
      });
      await this.handleError(response);

      const data = (await response.json()) as {
        predictions: Array<{ embeddings: { values: unknown[] } }>;
      };
      const values = data.predictions[0]?.embeddings.values ?? [];
      results.push(values.map((value) => Number(value)));
    }

    return results;
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: 'text-embedding-005', ownedBy: 'Google', contextWindow: 3072 },
      { id: 'textembedding-gecko', ownedBy: 'Google', contextWindow: 3072 },
      { id: 'textembedding-gecko-multilingual', ownedBy: 'Google', contextWindow: 3072 },
    ];
  }
}
