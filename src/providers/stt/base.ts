/** Base speech-to-text model interface. */

import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

import { BaseProvider, type BaseProviderConfig } from '../base.js';
import type {
  TranscriptionResponse,
  TranscriptionSegment,
  TranscriptionUsage,
} from '../../types/stt.js';
import type { ProviderType } from '../../utils/timeout.js';

/** Configuration for speech-to-text providers. */
export interface SpeechToTextConfig extends BaseProviderConfig {}

/**
 * Audio input accepted by STT providers: a file path, raw bytes, or a
 * Blob/File (which may carry its own name and content type).
 */
export type AudioInput = string | Uint8Array | ArrayBuffer | Blob;

/** Per-call options for transcription. */
export interface TranscribeOptions {
  /** Language code (e.g. "en", "es"). Auto-detected when omitted. */
  language?: string;
  /** Optional text to guide the transcription. */
  prompt?: string;
  /** Filename hint for content-type detection when passing raw bytes. */
  filename?: string;
  /** Abort signal for cancellation. */
  signal?: AbortSignal;
}

const AUDIO_CONTAINER_EXTENSIONS: Record<string, string> = {
  '.webm': 'audio/webm',
  '.mp4': 'audio/mp4',
  '.mpeg': 'audio/mpeg',
  '.mpga': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/opus',
  '.aac': 'audio/aac',
  '.aiff': 'audio/aiff',
};

/** Guess an audio MIME type from a filename, falling back to audio/mpeg. */
export function guessAudioContentType(filename?: string | null): string {
  if (!filename) return 'audio/mpeg';
  const ext = extname(filename).toLowerCase();
  return AUDIO_CONTAINER_EXTENSIONS[ext] ?? 'audio/mpeg';
}

/**
 * Whisper model-family per-segment fields surfaced via
 * `TranscriptionSegment.metadata` rather than promoted to first-class fields.
 * Reused by OpenAI, Groq and Azure providers.
 */
export const WHISPER_SEGMENT_METADATA_KEYS = [
  'id',
  'seek',
  'tokens',
  'temperature',
  'avg_logprob',
  'compression_ratio',
  'no_speech_prob',
] as const;

/**
 * Map a verbose transcription payload (Whisper-family shape) into a
 * TranscriptionResponse. Provider-specific per-segment extras are routed
 * through `segment.metadata`; segments are never synthesized from text.
 */
export function buildTranscriptionResponse(
  responseData: Record<string, unknown>,
  params: {
    model: string;
    provider: string;
    metadataKeys: readonly string[];
    usage?: TranscriptionUsage | null;
    languageFallback?: string | null;
  },
): TranscriptionResponse {
  const rawSegments = (responseData.segments ?? []) as Array<Record<string, unknown>>;
  let segments: TranscriptionSegment[] | null = null;
  if (rawSegments.length > 0) {
    segments = rawSegments.map((segment) => {
      const metadata: Record<string, unknown> = {};
      for (const key of params.metadataKeys) {
        if (key in segment) metadata[key] = segment[key];
      }
      return {
        text: String(segment.text ?? ''),
        start: Number(segment.start ?? 0),
        end: Number(segment.end ?? 0),
        metadata: Object.keys(metadata).length > 0 ? metadata : null,
      };
    });
  }

  const durationRaw = responseData.duration;
  const duration = durationRaw != null ? Number(durationRaw) : null;

  return {
    text: String(responseData.text ?? ''),
    language: (responseData.language as string | undefined) || params.languageFallback || null,
    duration,
    usage: params.usage ?? null,
    model: params.model,
    provider: params.provider,
    segments,
  };
}

/** Base class for speech-to-text models. */
export abstract class SpeechToTextModel extends BaseProvider {
  protected getProviderType(): ProviderType {
    return 'speech_to_text';
  }

  /**
   * Transcribe audio to text. Accepts a file path, raw bytes, or a Blob/File.
   */
  abstract transcribe(
    audio: AudioInput,
    options?: TranscribeOptions,
  ): Promise<TranscriptionResponse>;

  /**
   * Normalize any AudioInput into a Blob plus filename, reading file paths
   * from disk and honoring a Blob's own type/name when present.
   */
  protected async resolveAudioInput(
    audio: AudioInput,
    filenameHint?: string,
  ): Promise<{ blob: Blob; filename: string }> {
    if (typeof audio === 'string') {
      const data = await readFile(audio);
      const filename = basename(audio);
      return {
        blob: new Blob([new Uint8Array(data)], { type: guessAudioContentType(filename) }),
        filename,
      };
    }
    if (audio instanceof Blob) {
      const filename =
        (audio instanceof File ? audio.name : undefined) ?? filenameHint ?? 'audio.mp3';
      return { blob: audio, filename };
    }
    const bytes =
      audio instanceof ArrayBuffer
        ? new Uint8Array(audio)
        : // Copy into a fresh ArrayBuffer-backed view so BlobPart accepts it
          // (Uint8Array<ArrayBufferLike> may be SharedArrayBuffer-backed).
          new Uint8Array(audio.buffer.slice(audio.byteOffset, audio.byteOffset + audio.byteLength) as ArrayBuffer);
    const filename = filenameHint ?? 'audio.mp3';
    return {
      blob: new Blob([bytes], { type: guessAudioContentType(filename) }),
      filename,
    };
  }
}
