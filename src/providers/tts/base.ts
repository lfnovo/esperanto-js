/** Base text-to-speech model interface. */

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { BaseProvider, type BaseProviderConfig } from '../base.js';
import type { AudioResponse, Voice } from '../../types/tts.js';
import type { ProviderType } from '../../utils/timeout.js';

/** Configuration for text-to-speech providers. */
export interface TextToSpeechConfig extends BaseProviderConfig {
  /** Default voice to use when none is passed per call. */
  voice?: string;
}

/** Per-call options for speech generation. */
export interface GenerateSpeechOptions {
  /** Path to save the generated audio file. */
  outputFile?: string;
  /** Abort signal for cancellation. */
  signal?: AbortSignal;
  /** Provider-specific extras (e.g. speed, output format). */
  [key: string]: unknown;
}

/** Common SSML tags supported across providers. */
export const COMMON_SSML_TAGS = [
  'speak',
  'break',
  'emphasis',
  'prosody',
  'say-as',
  'voice',
  'audio',
  'p',
  's',
  'phoneme',
  'sub',
] as const;

/** Base class for text-to-speech models. */
export abstract class TextToSpeechModel extends BaseProvider {
  /**
   * Generate speech from text.
   *
   * @param text The text to convert to speech.
   * @param voice The voice ID or name to use.
   * @param options Optional output file path and provider-specific extras.
   */
  abstract generateSpeech(
    text: string,
    voice: string,
    options?: GenerateSpeechOptions,
  ): Promise<AudioResponse>;

  /** Get available voices for this TTS provider, keyed by voice ID. */
  abstract getAvailableVoices(): Promise<Record<string, Voice>>;

  protected getProviderType(): ProviderType {
    return 'text_to_speech';
  }

  /** List of SSML tags supported by this provider. */
  getSupportedTags(): readonly string[] {
    return COMMON_SSML_TAGS;
  }

  /**
   * Validate input parameters before generating speech.
   *
   * @throws {Error} If any parameter is invalid.
   */
  protected validateParameters(text: string, voice: string): void {
    if (!text || typeof text !== 'string') {
      throw new Error('Text must be a non-empty string');
    }
    if (!voice || typeof voice !== 'string') {
      throw new Error('Voice must be a non-empty string');
    }
  }

  /** Save audio data to a file, creating parent directories as needed. */
  protected async saveAudio(audioData: Uint8Array, outputFile: string): Promise<string> {
    const outputPath = resolve(outputFile);
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, audioData);
    return outputPath;
  }
}
