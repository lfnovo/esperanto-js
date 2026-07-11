/** Registry of text-to-speech providers. */

import type { TextToSpeechModel, TextToSpeechConfig } from './base.js';
import { OpenAITextToSpeechModel } from './openai.js';
import { ElevenLabsTextToSpeechModel } from './elevenlabs.js';
import { GoogleTextToSpeechModel } from './google.js';
import { VertexTextToSpeechModel } from './vertex.js';
import { OpenAICompatibleTextToSpeechModel } from './openai-compatible.js';
import { AzureTextToSpeechModel } from './azure.js';
import { XAITextToSpeechModel } from './xai.js';
import { MistralTextToSpeechModel } from './mistral.js';
import { DeepgramTextToSpeechModel } from './deepgram.js';

export type TextToSpeechConstructor = new (
  modelName?: string,
  config?: TextToSpeechConfig,
) => TextToSpeechModel;

export const textToSpeechProviders: Record<string, TextToSpeechConstructor> = {
  openai: OpenAITextToSpeechModel,
  elevenlabs: ElevenLabsTextToSpeechModel,
  google: GoogleTextToSpeechModel,
  vertex: VertexTextToSpeechModel,
  'openai-compatible': OpenAICompatibleTextToSpeechModel,
  azure: AzureTextToSpeechModel,
  xai: XAITextToSpeechModel,
  mistral: MistralTextToSpeechModel,
  deepgram: DeepgramTextToSpeechModel,
};
