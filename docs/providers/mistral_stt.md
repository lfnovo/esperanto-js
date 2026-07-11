# Mistral Speech-to-Text

## Overview

Mistral provides speech-to-text transcription via its Voxtral models.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Speech-to-Text | ✅ | Voxtral models |
| Language auto-detection | ✅ | Returned in response |

**Official Documentation:** https://docs.mistral.ai/capabilities/speech-to-text/

## Prerequisites

### Account Requirements

- Mistral account (sign up at https://console.mistral.ai)
- API key with access to audio endpoints

### Getting API Keys

1. Visit https://console.mistral.ai/api-keys
2. Create a new API key
3. Copy and store it securely

## Environment Variables

```bash
MISTRAL_API_KEY="your-api-key"
```

## Quick Start

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const transcriber = AIFactory.createSpeechToText("mistral");
const response = await transcriber.transcribe("audio.mp3");
console.log(response.text);
console.log(response.language); // auto-detected by Mistral
```

> **Note:** All model methods in @lfnovo/esperanto are async — `transcribe` returns a `Promise<TranscriptionResponse>`.

## Models

| Model | Description |
|-------|-------------|
| `voxtral-mini-latest` | Default; fast, lightweight |
| `voxtral-small-latest` | Higher accuracy |

```typescript
const transcriber = AIFactory.createSpeechToText("mistral", "voxtral-small-latest");
```

## Options

```typescript
const response = await transcriber.transcribe("audio.mp3", {
  language: "fr",             // optional ISO 639-1 hint
  prompt: "Podcast sur l'IA", // optional context
});
```

Audio input can be a file path string, `Uint8Array`, `ArrayBuffer`, or `Blob`/`File`. When passing raw bytes, use the `filename` option as a content-type hint:

```typescript
import { readFile } from "node:fs/promises";

const bytes = await readFile("audio.mp3");
const response = await transcriber.transcribe(bytes, { filename: "audio.mp3" });
```

## Response Format

```typescript
// TranscriptionResponse
{
  text: "Transcribed text here",
  language: "en",      // detected language from Mistral
  duration: 12.4,      // audio duration in seconds (when provided)
  model: "voxtral-mini-latest",
  provider: "mistral",
  segments: [
    // TranscriptionSegment
    {
      text: "Transcribed text here",
      start: 0.0,
      end: 12.4,
      metadata: {
        id: 0,
        confidence: 0.95,
        speaker: "speaker_0",
        language: "en",
      },
    },
    // ... more segments
  ],
  usage: {
    inputSeconds: 12.4, // audio seconds billed (Mistral-specific)
    inputTokens: 120,
    outputTokens: 80,
    totalTokens: 200,
  },
}
```

### Iterating over segments

Mistral natively returns timestamped segments. Esperanto exposes them on
`response.segments` so you can render captions, build subtitles, or extract
per-speaker turns:

```typescript
const response = await transcriber.transcribe("interview.mp3");

if (response.segments) {
  for (const segment of response.segments) {
    const speaker = segment.metadata?.speaker;
    console.log(`[${segment.start.toFixed(2)}s - ${segment.end.toFixed(2)}s] ${speaker}: ${segment.text}`);
  }
}

if (response.usage?.inputSeconds) {
  console.log(`Billed for ${response.usage.inputSeconds.toFixed(2)}s of audio`);
}
```

## Error Handling

```typescript
try {
  const response = await transcriber.transcribe("audio.mp3");
} catch (error) {
  console.error(`Transcription failed: ${(error as Error).message}`);
}
```
