/** Google GenAI (Gemini) text-to-speech provider. */

import { Buffer } from 'node:buffer';

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { AudioResponse, Voice } from '../../types/tts.js';
import {
  TextToSpeechModel,
  type GenerateSpeechOptions,
  type TextToSpeechConfig,
} from './base.js';

const DEFAULT_MODEL = 'gemini-3.1-flash-tts-preview';

// Legacy gemini-2.5-* TTS models reject bare `contents` text with
// "Model tried to generate text" unless a systemInstruction is attached.
// Newer gemini-3.x models reject systemInstruction with
// "Developer instruction is not enabled for this model".
const LEGACY_MODEL_PREFIX = 'gemini-2.5';

function needsSystemInstruction(modelName: string): boolean {
  return Boolean(modelName) && modelName.startsWith(LEGACY_MODEL_PREFIX);
}

function voice(id: string, name: string, gender: string): Voice {
  return { name, id, gender, description: name };
}

const GOOGLE_VOICES: Record<string, Voice> = {
  achernar: voice('achernar', 'UpbeatAchernar', 'FEMALE'),
  achird: voice('achird', 'ForwardAchird', 'NEUTRAL'),
  algenib: voice('algenib', 'ClearAlgenib', 'MALE'),
  algieba: voice('algieba', 'Easy-goingAlgieba', 'MALE'),
  alnilam: voice('alnilam', 'SoftAlnilam', 'MALE'),
  aoede: voice('aoede', 'FirmAoede', 'FEMALE'),
  autonoe: voice('autonoe', 'Easy-goingAutonoe', 'FEMALE'),
  callirrhoe: voice('callirrhoe', 'BreezyCallirrhoe', 'FEMALE'),
  charon: voice('charon', 'UpbeatCharon', 'MALE'),
  despina: voice('despina', 'SmoothDespina', 'FEMALE'),
  enceladus: voice('enceladus', 'BrightEnceladus', 'MALE'),
  erinome: voice('erinome', 'SmoothErinome', 'FEMALE'),
  fenrir: voice('fenrir', 'FirmFenrir', 'MALE'),
  gacrux: voice('gacrux', 'EvenGacrux', 'FEMALE'),
  iapetus: voice('iapetus', 'BreathyIapetus', 'MALE'),
  kore: voice('kore', 'InformativeKore', 'FEMALE'),
  laomedeia: voice('laomedeia', 'InformativeLaomedeia', 'FEMALE'),
  leda: voice('leda', 'ExcitableLeda', 'FEMALE'),
  orus: voice('orus', 'YouthfulOrus', 'MALE'),
  puck: voice('puck', 'BrightPuck', 'MALE'),
  pulcherrima: voice('pulcherrima', 'MaturePulcherrima', 'NEUTRAL'),
  rasalgethi: voice('rasalgethi', 'GravellyRasalgethi', 'MALE'),
  sadachbia: voice('sadachbia', 'GentleSadachbia', 'MALE'),
  sadaltager: voice('sadaltager', 'LivelySadaltager', 'NEUTRAL'),
  schedar: voice('schedar', 'FirmSchedar', 'MALE'),
  sulafat: voice('sulafat', 'KnowledgeableSulafat', 'FEMALE'),
  umbriel: voice('umbriel', 'ClearUmbriel', 'MALE'),
  vindemiatrix: voice('vindemiatrix', 'CasualVindemiatrix', 'FEMALE'),
  zephyr: voice('zephyr', 'Zephyr', 'FEMALE'),
  zubenelgenubi: voice('zubenelgenubi', 'FriendlyZubenelgenubi', 'MALE'),
};

/** Per-speaker voice assignment for multi-speaker generation. */
export interface SpeakerConfig {
  speaker: string;
  voice: string;
}

/**
 * Google GenAI Text-to-Speech provider.
 *
 * Uses the Gemini API for text-to-speech generation. Supports single voice
 * and multi-speaker conversations. Returns 16-bit PCM at 24kHz which is
 * converted to WAV.
 */
export class GoogleTextToSpeechModel extends TextToSpeechModel {
  readonly provider = 'google';

  constructor(modelName?: string, config: TextToSpeechConfig = {}) {
    super(modelName, config);
    this.apiKey = this.apiKey ?? process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Google API key not found. Please set GOOGLE_API_KEY environment variable.',
      );
    }

    const baseHost =
      this.normalizeBaseUrl(this.baseUrl) ??
      this.normalizeBaseUrl(process.env.GEMINI_API_BASE_URL) ??
      'https://generativelanguage.googleapis.com';
    this.baseUrl = `${baseHost}/v1beta`;
  }

  protected getDefaultModel(): string {
    return DEFAULT_MODEL;
  }

  protected override async raiseForStatus(response: Response): Promise<void> {
    if (!response.ok) {
      const text = await safeText(response);
      let message = `HTTP ${response.status}: ${text}`;
      try {
        const data = JSON.parse(text) as { error?: { message?: string } };
        message = data.error?.message ?? `HTTP ${response.status}`;
      } catch {
        // non-JSON error body
      }
      throw new Error(`Google API error: ${message}`);
    }
  }

  /** Convert raw 16-bit mono 24kHz PCM data to a WAV container. */
  protected convertPcmToWav(pcmData: Uint8Array): Uint8Array {
    const sampleRate = 24000;
    const channels = 1;
    const bitsPerSample = 16;
    const byteRate = (sampleRate * channels * bitsPerSample) / 8;
    const blockAlign = (channels * bitsPerSample) / 8;

    const header = new ArrayBuffer(44);
    const view = new DataView(header);
    const writeString = (offset: number, value: string) => {
      for (let i = 0; i < value.length; i += 1) {
        view.setUint8(offset + i, value.charCodeAt(i));
      }
    };

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + pcmData.length, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true); // fmt chunk size
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeString(36, 'data');
    view.setUint32(40, pcmData.length, true);

    const wav = new Uint8Array(44 + pcmData.length);
    wav.set(new Uint8Array(header), 0);
    wav.set(pcmData, 44);
    return wav;
  }

  private async performGeneration(
    payload: Record<string, unknown>,
    modelName: string,
    voiceLabel: string,
    options: GenerateSpeechOptions,
  ): Promise<AudioResponse> {
    const response = await this.request(
      `${this.baseUrl}/models/${modelName}:generateContent?key=${this.apiKey}`,
      {
        method: 'POST',
        json: payload,
        signal: options.signal,
      },
    );
    await this.raiseForStatus(response);

    const data = (await response.json()) as {
      candidates: Array<{
        content: { parts: Array<{ inlineData: { data: string } }> };
      }>;
    };

    const audioDataB64 = data.candidates[0]!.content.parts[0]!.inlineData.data;
    const pcmData = new Uint8Array(Buffer.from(audioDataB64, 'base64'));
    const audioData = this.convertPcmToWav(pcmData);

    if (options.outputFile) {
      await this.saveAudio(audioData, options.outputFile);
    }

    return {
      audioData,
      contentType: 'audio/wav',
      model: modelName,
      voice: voiceLabel,
      provider: this.provider,
    };
  }

  async generateSpeech(
    text: string,
    voice: string,
    options: GenerateSpeechOptions = {},
  ): Promise<AudioResponse> {
    const modelName = this.getModelName();

    const payload: Record<string, unknown> = {
      contents: [{ parts: [{ text }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
      model: modelName,
    };

    if (needsSystemInstruction(modelName)) {
      payload.systemInstruction = {
        parts: [{ text: 'Read aloud the following text.' }],
      };
    }

    return this.performGeneration(payload, modelName, voice, options);
  }

  /**
   * Generate speech with multiple speakers (Google-specific feature).
   *
   * The text should contain the conversation with speaker names; each entry
   * in speakerConfigs maps a speaker name to a prebuilt voice.
   */
  async generateMultiSpeakerSpeech(
    text: string,
    speakerConfigs: SpeakerConfig[],
    options: GenerateSpeechOptions = {},
  ): Promise<AudioResponse> {
    const modelName = this.getModelName();

    const speakerVoiceConfigs = speakerConfigs.map((config) => ({
      speaker: config.speaker,
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName: config.voice },
      },
    }));

    const payload: Record<string, unknown> = {
      contents: [{ parts: [{ text }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: { speakerVoiceConfigs },
        },
      },
      model: modelName,
    };

    if (needsSystemInstruction(modelName)) {
      payload.systemInstruction = {
        parts: [{ text: 'Read aloud the following text.' }],
      };
    }

    return this.performGeneration(payload, modelName, 'multi-speaker', options);
  }

  async getAvailableVoices(): Promise<Record<string, Voice>> {
    return { ...GOOGLE_VOICES };
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: DEFAULT_MODEL, ownedBy: 'Google', contextWindow: null },
      { id: 'gemini-2.5-flash-preview-tts', ownedBy: 'Google', contextWindow: null },
      { id: 'gemini-2.5-pro-preview-tts', ownedBy: 'Google', contextWindow: null },
    ];
  }
}
