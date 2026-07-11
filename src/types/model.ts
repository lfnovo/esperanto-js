/** Model metadata returned by provider discovery. */

export type ModelType =
  | 'language'
  | 'embedding'
  | 'text_to_speech'
  | 'speech_to_text'
  | 'reranker';

/** Information about a model exposed by a provider. */
export interface Model {
  /** The unique identifier of the model. */
  id: string;
  /** The organization that owns the model. */
  ownedBy: string;
  /** Maximum number of tokens the model can process in a single request. */
  contextWindow?: number | null;
  /** The type of model, or null when it cannot be determined. */
  type?: ModelType | null;
}
