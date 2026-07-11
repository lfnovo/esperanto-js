/** Speech-to-text type definitions. */

/** A single timestamped segment of a transcription. */
export interface TranscriptionSegment {
  /** Segment text. */
  text: string;
  /** Start time in seconds. */
  start: number;
  /** End time in seconds. */
  end: number;
  /**
   * Provider-specific extras for this segment (e.g. avgLogprob, confidence,
   * speaker). See provider docs for the keys.
   */
  metadata?: Record<string, unknown> | null;
}

/** Usage statistics for a transcription request. */
export interface TranscriptionUsage {
  /** Audio duration sent to the provider, in seconds (if reported). */
  inputSeconds?: number | null;
  /** Input/prompt tokens consumed (if reported). */
  inputTokens?: number | null;
  /** Output/completion tokens produced (if reported). */
  outputTokens?: number | null;
  /** Total tokens for the request (if reported). */
  totalTokens?: number | null;
}

/** Response from speech-to-text transcription. */
export interface TranscriptionResponse {
  /** The transcribed text. */
  text: string;
  /** The detected or specified language of the audio. */
  language?: string | null;
  /** Duration of the audio in seconds. */
  duration?: number | null;
  /** Usage statistics for this transcription. */
  usage?: TranscriptionUsage | null;
  /** The model used for transcription. */
  model?: string | null;
  /** The provider that produced this transcription. */
  provider?: string | null;
  /** Additional metadata from the provider. */
  metadata?: Record<string, unknown> | null;
  /**
   * Timestamped segments of the transcription, when the provider supports it.
   * Providers that don't return segment-level data leave this as null —
   * segments are never synthesized from `text`.
   */
  segments?: TranscriptionSegment[] | null;
}
