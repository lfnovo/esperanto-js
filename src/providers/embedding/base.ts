/** Base embedding model interface. */

import { BaseProvider, type BaseProviderConfig } from '../base.js';
import { EmbeddingTaskType } from '../../types/task-type.js';
import type { ProviderType } from '../../utils/timeout.js';

/** Configuration for embedding model providers. */
export interface EmbeddingModelConfig extends BaseProviderConfig {
  /** Task type for task-aware embeddings. */
  taskType?: EmbeddingTaskType | string;
  /** Enable late chunking (providers without native support use a simple splitter). */
  lateChunking?: boolean;
  /** Requested output dimensionality, when the provider supports it. */
  outputDimensions?: number;
  /** Truncate inputs at the model's max length. Default true. */
  truncateAtMaxLength?: boolean;
}

const TASK_PREFIX_MAP: Partial<Record<EmbeddingTaskType, string>> = {
  [EmbeddingTaskType.RETRIEVAL_QUERY]: 'query: ',
  [EmbeddingTaskType.RETRIEVAL_DOCUMENT]: 'passage: ',
  [EmbeddingTaskType.SIMILARITY]: 'similarity: ',
  [EmbeddingTaskType.CLASSIFICATION]: 'classify: ',
  [EmbeddingTaskType.CLUSTERING]: 'cluster: ',
  [EmbeddingTaskType.CODE_RETRIEVAL]: 'code: ',
  [EmbeddingTaskType.QUESTION_ANSWERING]: 'question: ',
  [EmbeddingTaskType.FACT_VERIFICATION]: 'verify: ',
};

function normalizeTaskType(
  value: EmbeddingTaskType | string | undefined,
): EmbeddingTaskType | null {
  if (!value) return null;
  const values = Object.values(EmbeddingTaskType) as string[];
  if (values.includes(value)) return value as EmbeddingTaskType;
  // Backward compatibility: underscore-to-dot conversion (e.g. retrieval_query)
  const normalized = value.replace(/_/g, '.');
  if (values.includes(normalized)) return normalized as EmbeddingTaskType;
  return null;
}

/** Base class for all embedding models. */
export abstract class EmbeddingModel extends BaseProvider {
  taskType: EmbeddingTaskType | null;
  lateChunking: boolean;
  outputDimensions: number | null;
  truncateAtMaxLength: boolean;

  constructor(modelName?: string, config: EmbeddingModelConfig = {}) {
    super(modelName, config);
    this.taskType = normalizeTaskType(config.taskType);
    this.lateChunking = config.lateChunking ?? false;
    this.outputDimensions = config.outputDimensions ?? null;
    this.truncateAtMaxLength = config.truncateAtMaxLength ?? true;
  }

  protected getProviderType(): ProviderType {
    return 'embedding';
  }

  /**
   * Create embeddings for the given texts. Returns one embedding per input
   * text, in order.
   */
  abstract embed(texts: string[]): Promise<number[][]>;

  /**
   * Clean and normalize text for embedding: collapses whitespace, removes
   * repeated punctuation and replaces newlines with spaces.
   */
  protected cleanText(text: string): string {
    return text
      .replace(/[\n\r]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/\s+([.,])/g, '$1')
      .replace(/\.{2,}/g, '.')
      .trim();
  }

  /**
   * Apply task-specific optimization to texts. The default implementation
   * adds task-specific prefixes for providers without native task support;
   * providers with native support override this to return texts unchanged.
   */
  protected applyTaskOptimization(texts: string[]): string[] {
    if (!this.taskType || this.taskType === EmbeddingTaskType.DEFAULT) {
      return texts;
    }
    const prefix = TASK_PREFIX_MAP[this.taskType] ?? '';
    return prefix ? texts.map((text) => prefix + text) : texts;
  }

  /**
   * Apply late chunking if enabled. Simple sentence-boundary chunking for
   * providers without native support.
   */
  protected applyLateChunking(texts: string[], maxChunkSize = 512): string[] {
    if (!this.lateChunking) return texts;

    const chunked: string[] = [];
    for (const text of texts) {
      if (text.length <= maxChunkSize) {
        chunked.push(text);
        continue;
      }
      const sentences = text.split('. ');
      let current = '';
      for (let sentence of sentences) {
        sentence = sentence.trim();
        if (!sentence) continue;
        if (!sentence.endsWith('.')) sentence += '.';
        if (current && current.length + sentence.length + 1 > maxChunkSize) {
          chunked.push(current.trim());
          current = sentence;
        } else {
          current = `${current} ${sentence}`.trim();
        }
      }
      if (current) chunked.push(current.trim());
    }
    return chunked;
  }
}
