# Mistral Text-to-Speech (Voxtral)

## Overview

Mistral's Voxtral model provides high-quality text-to-speech generation with multiple voices.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | See [mistral.md](mistral.md) |
| Embeddings | ✅ | See [mistral.md](mistral.md) |
| Reranking | ❌ | Not available |
| Speech-to-Text | ✅ | See [mistral_stt.md](mistral_stt.md) |
| Text-to-Speech | ✅ | Voxtral model |

**Official Documentation:** https://docs.mistral.ai/capabilities/audio/

## Prerequisites

### Account Requirements
- Mistral AI account
- API key with access to Voxtral

### Getting API Keys
1. Visit https://console.mistral.ai/api-keys
2. Create a new API key
3. Store the key securely

## Environment Variables

```bash
# Mistral API key (required) — same key used for LLM and embedding providers
MISTRAL_API_KEY="your-api-key"
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`MISTRAL_API_KEY`)

## Quick Start

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const tts = AIFactory.createTextToSpeech("mistral", "voxtral-mini-tts-2603", {
  apiKey: "your-api-key",
});

const response = await tts.generateSpeech("Hello, world!", "gb_jane_neutral");
```

> **Note:** All model methods in @lfnovo/esperanto are async — `generateSpeech` returns a `Promise<AudioResponse>`.

## Available Models

| Model | Description |
|-------|-------------|
| `voxtral-mini-tts-2603` | Voxtral Mini — default TTS model |

## Voice Selection

Mistral provides preset voices accessible via `getAvailableVoices()`:

```typescript
const voices = await tts.getAvailableVoices();
for (const [voiceId, voice] of Object.entries(voices)) {
  console.log(`${voiceId}: ${voice.name} (${voice.gender})`);
}
```

**Known preset voices:**

| Voice ID | Description |
|----------|-------------|
| `gb_jane_neutral` | Jane — neutral British English voice |
| `en_paul_neutral` | Paul — neutral English voice |

To discover all available voices dynamically:

```typescript
const voices = await tts.getAvailableVoices();
```

## Response Formats

Mistral supports the following audio formats:

| Format | Content-Type | Notes |
|--------|-------------|-------|
| `mp3` | `audio/mp3` | Default format |
| `wav` | `audio/wav` | Uncompressed audio |
| `flac` | `audio/flac` | Lossless compression |
| `opus` | `audio/opus` | Efficient compression |
| `pcm` | `audio/pcm` | Raw PCM audio |

```typescript
const response = await tts.generateSpeech("Hello", "gb_jane_neutral", {
  responseFormat: "wav",
});
```

## Saving to File

```typescript
const response = await tts.generateSpeech("Hello, world!", "gb_jane_neutral", {
  outputFile: "output.mp3",
});
```

Alternatively, write the raw audio bytes yourself:

```typescript
import { writeFile } from "node:fs/promises";

const response = await tts.generateSpeech("Hello, world!", "gb_jane_neutral");
await writeFile("output.mp3", response.audioData);
```

## Response Object

`generateSpeech` resolves to an `AudioResponse`:

| Field | Type | Description |
|-------|------|-------------|
| `audioData` | `Uint8Array` | Raw audio bytes (base64-decoded from API) |
| `contentType` | `string` | MIME type (e.g., `audio/mp3`) |
| `model` | `string` | Model used |
| `voice` | `string` | Voice ID used |
| `provider` | `string` | Always `"mistral"` |
| `metadata` | `object` | Contains the original `text` |

## Error Handling

```typescript
try {
  const response = await tts.generateSpeech("Hello", "gb_jane_neutral");
} catch (error) {
  console.error(`TTS failed: ${(error as Error).message}`);
}
```

Errors raised by the Mistral API are surfaced as `Error` with the message prefix `"Mistral API error: ..."`.
