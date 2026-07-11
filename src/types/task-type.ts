/** Universal task types for embedding optimization.
 *
 * All embedding providers in Esperanto support these task types, either
 * through native API support or emulation.
 */
export const EmbeddingTaskType = {
  /** Optimized for search queries. */
  RETRIEVAL_QUERY: 'retrieval.query',
  /** Optimized for document storage. */
  RETRIEVAL_DOCUMENT: 'retrieval.document',
  /** General text similarity. */
  SIMILARITY: 'similarity',
  /** Text classification. */
  CLASSIFICATION: 'classification',
  /** Document clustering. */
  CLUSTERING: 'clustering',
  /** Code search optimization. */
  CODE_RETRIEVAL: 'code.retrieval',
  /** Optimized for Q&A tasks. */
  QUESTION_ANSWERING: 'question_answering',
  /** Optimized for fact checking. */
  FACT_VERIFICATION: 'fact_verification',
  /** No specific optimization. */
  DEFAULT: 'default',
} as const;

export type EmbeddingTaskType =
  (typeof EmbeddingTaskType)[keyof typeof EmbeddingTaskType];
