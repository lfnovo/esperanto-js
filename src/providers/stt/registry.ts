/** Registry of speech-to-text providers. */

import type { SpeechToTextModel, SpeechToTextConfig } from './base.js';
import { OpenAISpeechToTextModel } from './openai.js';
import { GroqSpeechToTextModel } from './groq.js';
import { ElevenLabsSpeechToTextModel } from './elevenlabs.js';
import { OpenAICompatibleSpeechToTextModel } from './openai-compatible.js';
import { AzureSpeechToTextModel } from './azure.js';
import { GoogleSpeechToTextModel } from './google.js';
import { MistralSpeechToTextModel } from './mistral.js';
import { DeepgramSpeechToTextModel } from './deepgram.js';

export type SpeechToTextConstructor = new (
  modelName?: string,
  config?: SpeechToTextConfig,
) => SpeechToTextModel;

export const speechToTextProviders: Record<string, SpeechToTextConstructor> = {
  openai: OpenAISpeechToTextModel,
  groq: GroqSpeechToTextModel,
  elevenlabs: ElevenLabsSpeechToTextModel,
  'openai-compatible': OpenAICompatibleSpeechToTextModel,
  azure: AzureSpeechToTextModel,
  google: GoogleSpeechToTextModel,
  mistral: MistralSpeechToTextModel,
  deepgram: DeepgramSpeechToTextModel,
};
