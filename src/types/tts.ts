/** Text-to-speech type definitions. */

import type { Usage } from './response.js';

/** Voice information for text-to-speech. */
export interface Voice {
  /** Display name of the voice. */
  name: string;
  /** Unique identifier for the voice. */
  id: string;
  /** Gender of the voice (e.g. "FEMALE", "MALE"). */
  gender: string;
  /** Language code (e.g. "en-US"). */
  languageCode?: string | null;
  /** Description of the voice. */
  description?: string | null;
  /** Accent of the voice (e.g. "American"). */
  accent?: string | null;
  /** Age category of the voice (e.g. "young"). */
  age?: string | null;
  /** Recommended use case for the voice. */
  useCase?: string | null;
  /** URL to a preview audio sample. */
  previewUrl?: string | null;
}

/** Response from text-to-speech generation. */
export interface AudioResponse {
  /** The generated audio data. */
  audioData: Uint8Array;
  /** Duration of the audio in seconds. */
  duration?: number | null;
  /** MIME type of the audio data. */
  contentType: string;
  /** Usage statistics for this generation. */
  usage?: Usage | null;
  /** The model used for generation. */
  model?: string | null;
  /** The voice used for generation. */
  voice?: string | null;
  /** The provider that generated this audio. */
  provider?: string | null;
  /** Additional metadata from the provider. */
  metadata?: Record<string, unknown> | null;
}
