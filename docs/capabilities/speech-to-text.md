# Speech-to-Text (STT)

## Overview

Speech-to-Text models transcribe audio files into text. They support various audio formats, languages, and can include features like timestamp generation and language detection.

## Common Use Cases

- **Transcription**: Meeting notes, podcast transcripts, interview documentation
- **Voice Interfaces**: Voice commands, dictation, voice search
- **Content Accessibility**: Captions for videos, subtitles for media
- **Audio Analysis**: Call center analytics, compliance monitoring

## Interface

### Creating a Speech-to-Text Model

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Basic usage
const transcriber = AIFactory.createSpeechToText(
  "openai",
  "whisper-1"
);

// With configuration
const transcriberWithConfig = AIFactory.createSpeechToText(
  "groq",
  "whisper-large-v3",
  {
    timeout: 300, // Longer timeout for large files
  }
);
```

### Core Methods

All model methods are async.

#### `transcribe(audio, options?)`

Transcribes audio from a file path, raw bytes, or a `Blob`/`File`.

```typescript
// From file path
const result = await transcriber.transcribe("/path/to/audio.mp3");
console.log(result.text);

// From raw bytes (pass a filename hint for content-type detection)
import { readFile } from "node:fs/promises";

const bytes = await readFile("/path/to/audio.mp3");
const fromBytes = await transcriber.transcribe(bytes, { filename: "audio.mp3" });
console.log(fromBytes.text);
```

## Parameters

### Config Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `timeout` | number | 300 | Request timeout in seconds (STT operations take longer) |

### Method Options (`TranscribeOptions`)

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `language` | string | undefined | Source language (ISO-639-1 code, e.g., "en", "es"); auto-detected when omitted |
| `prompt` | string | undefined | Optional context to guide transcription |
| `filename` | string | undefined | Filename hint for content-type detection when passing raw bytes |
| `signal` | AbortSignal | undefined | Abort signal for cancellation |

### Supported Audio Formats

Common supported formats (varies by provider):
- **MP3**: Most widely supported
- **WAV**: Uncompressed audio
- **M4A**: Apple audio format
- **FLAC**: Lossless compression
- **OGG**: Open format
- **WebM**: Web multimedia

## Response Structure

All providers return a standardized `TranscriptionResponse`:

```typescript
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1");
const response = await transcriber.transcribe("audio.mp3");

console.log(response.text);
// Output: "This is the transcribed text from the audio file."
```

### Segments and Duration

Whisper-family providers (OpenAI, Groq, Azure) automatically request the verbose response shape so that segments and duration are always available on the returned `TranscriptionResponse`. You don't need to pass any config:

```typescript
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1");
const response = await transcriber.transcribe("audio.mp3");

console.log(response.text);        // Full transcription
console.log(response.language);    // "english" (detected)
console.log(response.duration);    // 125.5 (seconds)

// Timestamped segments are populated automatically
for (const segment of response.segments ?? []) {
  console.log(`[${segment.start.toFixed(2)}s - ${segment.end.toFixed(2)}s] ${segment.text}`);
  // Whisper-specific extras live in segment.metadata:
  // avg_logprob, compression_ratio, no_speech_prob, temperature, tokens, id, seek
}
```

Mistral natively returns segments as well, and exposes per-audio billing on `response.usage?.inputSeconds`. Providers that don't return segments (ElevenLabs, Google) leave `response.segments` as `null` — Esperanto never synthesizes segments from text alone.

## Provider Selection

→ **See [Provider Comparison](../providers/README.md)** for detailed comparison and selection guide.

### Quick Provider Guide

- **OpenAI**: Industry standard Whisper model, excellent accuracy
- **Groq**: Fastest transcription, Whisper-based, low latency
- **Google**: Gemini audio transcription, supports multiple formats, simple API key auth
- **Azure**: Enterprise compliance, private deployment
- **ElevenLabs**: Specialized for voice, good multilingual support
- **Mistral**: Native segments and per-audio billing metadata
- **Deepgram**: Fast, accurate, purpose-built speech API
- **OpenAI-Compatible**: Local Whisper deployment (faster-whisper, etc.)

## Examples

### Basic Transcription

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const transcriber = AIFactory.createSpeechToText("openai", "whisper-1");

// Transcribe audio file
const result = await transcriber.transcribe("meeting_recording.mp3");
console.log(result.text);
```

### With Language Specification

```typescript
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1");

const result = await transcriber.transcribe("spanish_audio.mp3", {
  language: "es", // Spanish
});
console.log(result.text);
```

### With Context Prompt

```typescript
const transcriber = AIFactory.createSpeechToText("groq", "whisper-large-v3");

// Provide context for better accuracy
const prompt = "This is a technical discussion about machine learning and neural networks.";

const result = await transcriber.transcribe("tech_talk.mp3", { prompt });
console.log(result.text);
```

### Google (Gemini) Transcription

```typescript
// Basic Gemini transcription
const transcriber = AIFactory.createSpeechToText("google", "gemini-2.5-flash");

const result = await transcriber.transcribe("audio.mp3");
console.log(result.text);

// With language hint for better accuracy
const ptResult = await transcriber.transcribe("portuguese_audio.mp3", {
  language: "pt",
});
console.log(ptResult.text);

// With custom prompt for specialized content
const medicalResult = await transcriber.transcribe("medical_consultation.mp3", {
  prompt: "This is a medical consultation. Focus on medical terminology and patient symptoms.",
});
console.log(medicalResult.text);
```

> **Note**: Esperanto's Google STT provider uses Gemini API's audio transcription capabilities, not Cloud Speech-to-Text API v2 (Chirp 3). This provides simpler authentication (API key only) and consistent integration with other Google GenAI features. Supported formats: MP3, WAV, AIFF, AAC, OGG, FLAC.

### Concurrent Batch Processing

```typescript
const transcriber = AIFactory.createSpeechToText(
  "openai", "whisper-1",
  { timeout: 600 } // 10 minutes for large files
);

const audioFiles = [
  "episode_01.mp3",
  "episode_02.mp3",
  "episode_03.mp3",
];

const transcripts = await Promise.all(
  audioFiles.map((file) => transcriber.transcribe(file))
);

transcripts.forEach((transcript, i) => {
  console.log(`\n=== Episode ${i + 1} ===`);
  console.log(transcript.text.slice(0, 200), "...");
});
```

### Detailed Transcription with Timestamps

```typescript
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1");

const result = await transcriber.transcribe("interview.mp3");

console.log(`Language detected: ${result.language}`);
console.log(`Duration: ${result.duration?.toFixed(2)} seconds`);
console.log("\nSegments:");

for (const segment of result.segments ?? []) {
  console.log(`[${segment.start.toFixed(2)}s - ${segment.end.toFixed(2)}s] ${segment.text}`);
}
```

### Error Handling

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const transcriber = AIFactory.createSpeechToText("openai", "whisper-1");

try {
  const result = await transcriber.transcribe("audio.mp3");
  console.log(result.text);
} catch (error) {
  console.error(`Transcription error: ${error}`);
}
```

## Best Practices

### File Size Limits

Most providers have file size limits (typically 25MB). For larger files:

```typescript
// Option 1: Split audio file before transcription
// Use ffmpeg or similar tool to split into chunks

// Option 2: Use streaming if supported by provider

// Option 3: Compress audio file
// ffmpeg -i input.wav -ar 16000 -ac 1 output.mp3
```

### Audio Quality Recommendations

- **Sample rate**: 16kHz minimum for speech
- **Format**: MP3 or M4A for good compression
- **Mono vs Stereo**: Mono sufficient for speech, saves bandwidth
- **Bitrate**: 64-128 kbps adequate for voice

### Accuracy Tips

1. **Clear audio**: Reduce background noise before transcription
2. **Specify language**: Better accuracy than auto-detection
3. **Use prompts**: Provide context for technical terms or names
4. **Choose right model**: Larger models (e.g., whisper-large) for difficult audio

### Performance Considerations

- **Timeout**: Allow 1-2 minutes per minute of audio minimum
- **Concurrency**: All calls are async — use `Promise.all` for multiple files
- **Local deployment**: OpenAI-Compatible with faster-whisper for best speed

## Advanced Topics

- **Timeout Configuration**: [docs/advanced/timeout-configuration.md](../advanced/timeout-configuration.md)

## See Also

- [Provider Setup Guides](../providers/README.md)
- [Text-to-Speech](./text-to-speech.md)
- [Language Models](./llm.md)
