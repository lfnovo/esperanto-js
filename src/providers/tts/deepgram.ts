/** Deepgram text-to-speech provider (Aura model family). */

import { safeText } from '../../utils/http.js';
import type { Model } from '../../types/model.js';
import type { AudioResponse, Voice } from '../../types/tts.js';
import {
  TextToSpeechModel,
  type GenerateSpeechOptions,
  type TextToSpeechConfig,
} from './base.js';

function dgVoice(id: string, name: string, gender: string, languageCode: string): Voice {
  return { name, id, gender, languageCode };
}

/** Deepgram Aura voice catalog. */
export const DEEPGRAM_VOICES: Record<string, Voice> = {
  // Aura-2 English voices
  'aura-2-thalia-en': dgVoice('aura-2-thalia-en', 'Thalia', 'FEMALE', 'en'),
  'aura-2-andromeda-en': dgVoice('aura-2-andromeda-en', 'Andromeda', 'FEMALE', 'en'),
  'aura-2-helena-en': dgVoice('aura-2-helena-en', 'Helena', 'FEMALE', 'en'),
  'aura-2-apollo-en': dgVoice('aura-2-apollo-en', 'Apollo', 'MALE', 'en'),
  'aura-2-arcas-en': dgVoice('aura-2-arcas-en', 'Arcas', 'MALE', 'en'),
  'aura-2-aries-en': dgVoice('aura-2-aries-en', 'Aries', 'MALE', 'en'),
  'aura-2-amalthea-en': dgVoice('aura-2-amalthea-en', 'Amalthea', 'FEMALE', 'en'),
  'aura-2-asteria-en': dgVoice('aura-2-asteria-en', 'Asteria', 'FEMALE', 'en'),
  'aura-2-athena-en': dgVoice('aura-2-athena-en', 'Athena', 'FEMALE', 'en'),
  'aura-2-atlas-en': dgVoice('aura-2-atlas-en', 'Atlas', 'MALE', 'en'),
  'aura-2-aurora-en': dgVoice('aura-2-aurora-en', 'Aurora', 'FEMALE', 'en'),
  'aura-2-callista-en': dgVoice('aura-2-callista-en', 'Callista', 'FEMALE', 'en'),
  'aura-2-cora-en': dgVoice('aura-2-cora-en', 'Cora', 'FEMALE', 'en'),
  'aura-2-cordelia-en': dgVoice('aura-2-cordelia-en', 'Cordelia', 'FEMALE', 'en'),
  'aura-2-delia-en': dgVoice('aura-2-delia-en', 'Delia', 'FEMALE', 'en'),
  'aura-2-draco-en': dgVoice('aura-2-draco-en', 'Draco', 'MALE', 'en'),
  'aura-2-electra-en': dgVoice('aura-2-electra-en', 'Electra', 'FEMALE', 'en'),
  'aura-2-harmonia-en': dgVoice('aura-2-harmonia-en', 'Harmonia', 'FEMALE', 'en'),
  'aura-2-hera-en': dgVoice('aura-2-hera-en', 'Hera', 'FEMALE', 'en'),
  'aura-2-hermes-en': dgVoice('aura-2-hermes-en', 'Hermes', 'MALE', 'en'),
  'aura-2-hyperion-en': dgVoice('aura-2-hyperion-en', 'Hyperion', 'MALE', 'en'),
  'aura-2-iris-en': dgVoice('aura-2-iris-en', 'Iris', 'FEMALE', 'en'),
  'aura-2-janus-en': dgVoice('aura-2-janus-en', 'Janus', 'MALE', 'en'),
  'aura-2-juno-en': dgVoice('aura-2-juno-en', 'Juno', 'FEMALE', 'en'),
  'aura-2-jupiter-en': dgVoice('aura-2-jupiter-en', 'Jupiter', 'MALE', 'en'),
  'aura-2-luna-en': dgVoice('aura-2-luna-en', 'Luna', 'FEMALE', 'en'),
  'aura-2-mars-en': dgVoice('aura-2-mars-en', 'Mars', 'MALE', 'en'),
  'aura-2-minerva-en': dgVoice('aura-2-minerva-en', 'Minerva', 'FEMALE', 'en'),
  'aura-2-neptune-en': dgVoice('aura-2-neptune-en', 'Neptune', 'MALE', 'en'),
  'aura-2-odysseus-en': dgVoice('aura-2-odysseus-en', 'Odysseus', 'MALE', 'en'),
  'aura-2-ophelia-en': dgVoice('aura-2-ophelia-en', 'Ophelia', 'FEMALE', 'en'),
  'aura-2-orion-en': dgVoice('aura-2-orion-en', 'Orion', 'MALE', 'en'),
  'aura-2-orpheus-en': dgVoice('aura-2-orpheus-en', 'Orpheus', 'MALE', 'en'),
  'aura-2-pandora-en': dgVoice('aura-2-pandora-en', 'Pandora', 'FEMALE', 'en'),
  'aura-2-phoebe-en': dgVoice('aura-2-phoebe-en', 'Phoebe', 'FEMALE', 'en'),
  'aura-2-pluto-en': dgVoice('aura-2-pluto-en', 'Pluto', 'MALE', 'en'),
  'aura-2-saturn-en': dgVoice('aura-2-saturn-en', 'Saturn', 'MALE', 'en'),
  'aura-2-selene-en': dgVoice('aura-2-selene-en', 'Selene', 'FEMALE', 'en'),
  'aura-2-theia-en': dgVoice('aura-2-theia-en', 'Theia', 'FEMALE', 'en'),
  'aura-2-vesta-en': dgVoice('aura-2-vesta-en', 'Vesta', 'FEMALE', 'en'),
  'aura-2-zeus-en': dgVoice('aura-2-zeus-en', 'Zeus', 'MALE', 'en'),
  // Aura-2 Spanish voices
  'aura-2-celeste-es': dgVoice('aura-2-celeste-es', 'Celeste', 'FEMALE', 'es'),
  'aura-2-estrella-es': dgVoice('aura-2-estrella-es', 'Estrella', 'FEMALE', 'es'),
  'aura-2-nestor-es': dgVoice('aura-2-nestor-es', 'Nestor', 'MALE', 'es'),
  'aura-2-sirio-es': dgVoice('aura-2-sirio-es', 'Sirio', 'MALE', 'es'),
  'aura-2-carina-es': dgVoice('aura-2-carina-es', 'Carina', 'FEMALE', 'es'),
  'aura-2-alvaro-es': dgVoice('aura-2-alvaro-es', 'Alvaro', 'MALE', 'es'),
  'aura-2-diana-es': dgVoice('aura-2-diana-es', 'Diana', 'FEMALE', 'es'),
  'aura-2-aquila-es': dgVoice('aura-2-aquila-es', 'Aquila', 'FEMALE', 'es'),
  'aura-2-selena-es': dgVoice('aura-2-selena-es', 'Selena', 'FEMALE', 'es'),
  'aura-2-javier-es': dgVoice('aura-2-javier-es', 'Javier', 'MALE', 'es'),
  'aura-2-agustina-es': dgVoice('aura-2-agustina-es', 'Agustina', 'FEMALE', 'es'),
  'aura-2-antonia-es': dgVoice('aura-2-antonia-es', 'Antonia', 'FEMALE', 'es'),
  'aura-2-gloria-es': dgVoice('aura-2-gloria-es', 'Gloria', 'FEMALE', 'es'),
  'aura-2-luciano-es': dgVoice('aura-2-luciano-es', 'Luciano', 'MALE', 'es'),
  'aura-2-olivia-es': dgVoice('aura-2-olivia-es', 'Olivia', 'FEMALE', 'es'),
  'aura-2-silvia-es': dgVoice('aura-2-silvia-es', 'Silvia', 'FEMALE', 'es'),
  'aura-2-valerio-es': dgVoice('aura-2-valerio-es', 'Valerio', 'MALE', 'es'),
  // Aura-2 French voices
  'aura-2-agathe-fr': dgVoice('aura-2-agathe-fr', 'Agathe', 'FEMALE', 'fr'),
  'aura-2-hector-fr': dgVoice('aura-2-hector-fr', 'Hector', 'MALE', 'fr'),
  // Aura-2 German voices
  'aura-2-julius-de': dgVoice('aura-2-julius-de', 'Julius', 'MALE', 'de'),
  'aura-2-viktoria-de': dgVoice('aura-2-viktoria-de', 'Viktoria', 'FEMALE', 'de'),
  'aura-2-elara-de': dgVoice('aura-2-elara-de', 'Elara', 'FEMALE', 'de'),
  'aura-2-aurelia-de': dgVoice('aura-2-aurelia-de', 'Aurelia', 'FEMALE', 'de'),
  'aura-2-lara-de': dgVoice('aura-2-lara-de', 'Lara', 'FEMALE', 'de'),
  'aura-2-fabian-de': dgVoice('aura-2-fabian-de', 'Fabian', 'MALE', 'de'),
  'aura-2-kara-de': dgVoice('aura-2-kara-de', 'Kara', 'FEMALE', 'de'),
  // Aura-2 Italian voices
  'aura-2-livia-it': dgVoice('aura-2-livia-it', 'Livia', 'FEMALE', 'it'),
  'aura-2-dionisio-it': dgVoice('aura-2-dionisio-it', 'Dionisio', 'MALE', 'it'),
  'aura-2-melia-it': dgVoice('aura-2-melia-it', 'Melia', 'FEMALE', 'it'),
  'aura-2-elio-it': dgVoice('aura-2-elio-it', 'Elio', 'MALE', 'it'),
  'aura-2-flavio-it': dgVoice('aura-2-flavio-it', 'Flavio', 'MALE', 'it'),
  'aura-2-maia-it': dgVoice('aura-2-maia-it', 'Maia', 'FEMALE', 'it'),
  'aura-2-cinzia-it': dgVoice('aura-2-cinzia-it', 'Cinzia', 'FEMALE', 'it'),
  'aura-2-cesare-it': dgVoice('aura-2-cesare-it', 'Cesare', 'MALE', 'it'),
  'aura-2-perseo-it': dgVoice('aura-2-perseo-it', 'Perseo', 'MALE', 'it'),
  'aura-2-demetra-it': dgVoice('aura-2-demetra-it', 'Demetra', 'FEMALE', 'it'),
  // Aura-2 Japanese voices
  'aura-2-fujin-ja': dgVoice('aura-2-fujin-ja', 'Fujin', 'MALE', 'ja'),
  'aura-2-izanami-ja': dgVoice('aura-2-izanami-ja', 'Izanami', 'FEMALE', 'ja'),
  'aura-2-uzume-ja': dgVoice('aura-2-uzume-ja', 'Uzume', 'FEMALE', 'ja'),
  'aura-2-ebisu-ja': dgVoice('aura-2-ebisu-ja', 'Ebisu', 'MALE', 'ja'),
  'aura-2-ama-ja': dgVoice('aura-2-ama-ja', 'Ama', 'FEMALE', 'ja'),
  // Aura-2 Dutch voices
  'aura-2-rhea-nl': dgVoice('aura-2-rhea-nl', 'Rhea', 'FEMALE', 'nl'),
  'aura-2-sander-nl': dgVoice('aura-2-sander-nl', 'Sander', 'MALE', 'nl'),
  'aura-2-beatrix-nl': dgVoice('aura-2-beatrix-nl', 'Beatrix', 'FEMALE', 'nl'),
  'aura-2-daphne-nl': dgVoice('aura-2-daphne-nl', 'Daphne', 'FEMALE', 'nl'),
  'aura-2-cornelia-nl': dgVoice('aura-2-cornelia-nl', 'Cornelia', 'FEMALE', 'nl'),
  'aura-2-hestia-nl': dgVoice('aura-2-hestia-nl', 'Hestia', 'FEMALE', 'nl'),
  'aura-2-lars-nl': dgVoice('aura-2-lars-nl', 'Lars', 'MALE', 'nl'),
  'aura-2-roman-nl': dgVoice('aura-2-roman-nl', 'Roman', 'MALE', 'nl'),
  'aura-2-leda-nl': dgVoice('aura-2-leda-nl', 'Leda', 'FEMALE', 'nl'),
  // Aura-1 English legacy voices
  'aura-asteria-en': dgVoice('aura-asteria-en', 'Asteria (Aura-1)', 'FEMALE', 'en'),
  'aura-luna-en': dgVoice('aura-luna-en', 'Luna (Aura-1)', 'FEMALE', 'en'),
  'aura-stella-en': dgVoice('aura-stella-en', 'Stella (Aura-1)', 'FEMALE', 'en'),
  'aura-athena-en': dgVoice('aura-athena-en', 'Athena (Aura-1)', 'FEMALE', 'en'),
  'aura-hera-en': dgVoice('aura-hera-en', 'Hera (Aura-1)', 'FEMALE', 'en'),
  'aura-orion-en': dgVoice('aura-orion-en', 'Orion (Aura-1)', 'MALE', 'en'),
  'aura-arcas-en': dgVoice('aura-arcas-en', 'Arcas (Aura-1)', 'MALE', 'en'),
  'aura-perseus-en': dgVoice('aura-perseus-en', 'Perseus (Aura-1)', 'MALE', 'en'),
  'aura-angus-en': dgVoice('aura-angus-en', 'Angus (Aura-1)', 'MALE', 'en'),
  'aura-orpheus-en': dgVoice('aura-orpheus-en', 'Orpheus (Aura-1)', 'MALE', 'en'),
  'aura-helios-en': dgVoice('aura-helios-en', 'Helios (Aura-1)', 'MALE', 'en'),
  'aura-zeus-en': dgVoice('aura-zeus-en', 'Zeus (Aura-1)', 'MALE', 'en'),
};

const DEFAULT_ENCODING = 'mp3';

// Query parameters forwarded to /v1/speak (camelCase option -> wire name).
const SPEAK_PARAM_FIELDS: Record<string, string> = {
  container: 'container',
  sampleRate: 'sample_rate',
  sample_rate: 'sample_rate',
  bitRate: 'bit_rate',
  bit_rate: 'bit_rate',
  speed: 'speed',
};

/** Deepgram Text-to-Speech provider using the Aura model family. */
export class DeepgramTextToSpeechModel extends TextToSpeechModel {
  readonly provider = 'deepgram';

  constructor(modelName?: string, config: TextToSpeechConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.DEEPGRAM_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Deepgram API key not found. Set DEEPGRAM_API_KEY environment variable.',
      );
    }

    // Strip trailing slashes, then a trailing /v1 segment if the caller
    // already included it — endpoint composition always re-adds /v1.
    let baseUrl = this.normalizeBaseUrl(this.baseUrl) ?? 'https://api.deepgram.com';
    if (baseUrl.endsWith('/v1')) {
      baseUrl = baseUrl.slice(0, -'/v1'.length);
    }
    this.baseUrl = baseUrl;
  }

  protected getDefaultModel(): string {
    return 'aura-2-thalia-en';
  }

  protected getHeaders(): Record<string, string> {
    return { Authorization: `Token ${this.apiKey}` };
  }

  protected override async raiseForStatus(response: Response): Promise<void> {
    if (!response.ok) {
      const text = await safeText(response);
      let message = `HTTP ${response.status}: ${text}`;
      try {
        const data = JSON.parse(text) as { err_msg?: string; message?: string };
        message = data.err_msg ?? data.message ?? `HTTP ${response.status}`;
      } catch {
        // non-JSON error body
      }
      throw new Error(`Deepgram API error: ${message}`);
    }
  }

  async generateSpeech(
    text: string,
    voice: string,
    options: GenerateSpeechOptions = {},
  ): Promise<AudioResponse> {
    try {
      const resolvedVoice = voice || this.getModelName();
      const encoding =
        typeof options.encoding === 'string' ? options.encoding : DEFAULT_ENCODING;

      const params = new URLSearchParams({ model: resolvedVoice, encoding });
      for (const [key, wireKey] of Object.entries(SPEAK_PARAM_FIELDS)) {
        const value = options[key];
        if (value !== undefined && !params.has(wireKey)) {
          params.set(wireKey, String(value));
        }
      }

      const response = await this.request(
        `${this.baseUrl}/v1/speak?${params.toString()}`,
        {
          method: 'POST',
          headers: this.getHeaders(),
          json: { text },
          signal: options.signal,
        },
      );
      await this.raiseForStatus(response);

      const audioData = new Uint8Array(await response.arrayBuffer());

      // When `container` is set, the audio bytes are wrapped (e.g. ogg-encapsulated
      // opus); the on-the-wire MIME reflects the container, not the codec.
      const container = options.container;
      const contentType =
        typeof container === 'string' && container !== 'none'
          ? `audio/${container}`
          : `audio/${encoding}`;

      if (options.outputFile) {
        await this.saveAudio(audioData, options.outputFile);
      }

      return {
        audioData,
        contentType,
        model: resolvedVoice,
        voice: resolvedVoice,
        provider: this.provider,
      };
    } catch (error) {
      // API errors already carry the canonical "Deepgram API error: ..." message;
      // transport/filesystem errors get wrapped.
      if (error instanceof Error && error.message.startsWith('Deepgram API error')) {
        throw error;
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to generate speech: ${message}`, { cause: error });
    }
  }

  async getAvailableVoices(): Promise<Record<string, Voice>> {
    return { ...DEEPGRAM_VOICES };
  }

  async listModels(): Promise<Model[]> {
    return Object.keys(DEEPGRAM_VOICES).map((voiceId) => ({
      id: voiceId,
      ownedBy: 'deepgram',
      contextWindow: null,
    }));
  }
}
