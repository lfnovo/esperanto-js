# Text-to-Speech (TTS)

## Overview

Text-to-Speech models convert written text into natural-sounding audio. They support multiple voices, languages, and audio formats, enabling applications from voice assistants to audiobook generation.

## Common Use Cases

- **Voice Interfaces**: Virtual assistants, smart speakers, IVR systems
- **Content Accessibility**: Audiobooks, screen readers, narration
- **Media Production**: Voice-overs, podcast intro/outros, video narration
- **Notifications**: Voice alerts, announcements, voice-enabled apps

## Interface

### Creating a Text-to-Speech Model

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Basic usage
const speaker = AIFactory.createTextToSpeech(
  "openai",
  "tts-1"
);

// With configuration
const speakerWithConfig = AIFactory.createTextToSpeech(
  "elevenlabs",
  "eleven_multilingual_v2",
  {
    timeout: 300,
    voice: "default",
  }
);
```

### Core Methods

All model methods are async.

#### `generateSpeech(text, voice, options?)`

Generates speech and returns an `AudioResponse` with the audio bytes.

```typescript
// Generate audio
const response = await speaker.generateSpeech(
  "Hello, this is a test of text to speech.",
  "alloy" // Provider-specific voice
);

// Save to file
import { writeFile } from "node:fs/promises";
await writeFile("output.mp3", response.audioData);

// Or let Esperanto write it for you (parent directories are created)
await speaker.generateSpeech("Hello again", "alloy", {
  outputFile: "output.mp3",
});
```

#### `getAvailableVoices()`

Lists the provider's voices, keyed by voice ID.

```typescript
const voices = await speaker.getAvailableVoices();
for (const [id, voice] of Object.entries(voices)) {
  console.log(`${id}: ${voice.name} (${voice.gender})`);
}
```

## Parameters

### Config Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `timeout` | number | 300 | Request timeout in seconds (TTS can take longer) |
| `voice` | string | Provider default | Default voice for speech generation |

### Method Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `text` | string | Required | Text to convert to speech (max length varies by provider) |
| `voice` | string | Config default | Voice identifier |
| `options.outputFile` | string | undefined | Path to also write the generated audio to |
| `options.signal` | AbortSignal | undefined | Abort signal for cancellation |
| `options.*` | unknown | - | Provider-specific extras (e.g. `speed`, output format) |

## Available Voices

Voices vary significantly by provider. Common patterns:

### OpenAI Voices
- `alloy`: Neutral, balanced
- `echo`: Male, clear
- `fable`: Expressive, storytelling
- `onyx`: Deep, authoritative
- `nova`: Energetic, friendly
- `shimmer`: Warm, conversational

### ElevenLabs Voices
- Custom voices via voice ID
- Pre-made voices library
- Voice cloning available

### Google/Vertex Voices
- Language and gender variants
- Neural voices: `en-US-Neural2-A`, `en-US-Neural2-C`, etc.
- Standard voices: `en-US-Standard-A`, etc.

→ **See individual [Provider Setup Guides](../providers/README.md)** for complete voice lists.

## Response Structure

All TTS providers return standardized `AudioResponse` objects:

```typescript
const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

const response = await speaker.generateSpeech("Hello world", "alloy");

response.audioData;    // Uint8Array with the audio bytes
response.contentType;  // e.g. "audio/mpeg"
response.voice;        // Voice used
response.provider;     // Provider name

// Save directly to file
import { writeFile } from "node:fs/promises";
await writeFile("speech.mp3", response.audioData);

// Or process in memory
// ... audio processing libraries can use response.audioData directly
```

## Audio Formats

### Supported Formats (Provider-Dependent)

| Format | Use Case | Quality | Size |
|--------|----------|---------|------|
| `mp3` | General purpose | Good | Medium |
| `opus` | Streaming, VoIP | Good | Small |
| `aac` | Mobile, streaming | Good | Medium |
| `flac` | Lossless archival | Excellent | Large |
| `wav` | Uncompressed editing | Excellent | Very large |
| `pcm` | Raw audio processing | Excellent | Largest |

```typescript
// Pass the format as a provider-specific extra
const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

const audio = await speaker.generateSpeech("Test audio", "alloy", {
  responseFormat: "opus",
});
```

## Provider Selection

→ **See [Provider Comparison](../providers/README.md)** for detailed comparison and selection guide.

### Quick Provider Guide

- **OpenAI**: High quality, natural voices, good pricing
- **ElevenLabs**: Best voice quality, voice cloning, emotional control
- **Google**: Wide language support, neural voices, good quality
- **Azure**: Enterprise compliance, custom neural voices
- **Vertex AI**: Google Cloud-native deployment
- **xAI**: OpenAI-style API, competitive quality
- **Mistral**: Voxtral-based speech generation
- **Deepgram**: Fast, low-latency speech API
- **OpenAI-Compatible**: Local deployment options

## Examples

### Basic Speech Generation

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

const text = "Welcome to Esperanto text to speech.";
await speaker.generateSpeech(text, "nova", { outputFile: "welcome.mp3" });

console.log("Audio saved to welcome.mp3");
```

### Multiple Voices Comparison

```typescript
const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

const text = "This is how I sound.";
const voices = ["alloy", "echo", "fable", "onyx", "nova", "shimmer"];

for (const voice of voices) {
  await speaker.generateSpeech(text, voice, {
    outputFile: `sample_${voice}.mp3`,
  });
}

console.log(`Generated ${voices.length} audio samples`);
```

### Adjust Speech Speed

```typescript
const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

const text = "This speech will be generated at 1.5 times normal speed.";
await speaker.generateSpeech(text, "alloy", {
  speed: 1.5, // 1.5x faster (provider-specific extra)
  outputFile: "fast_speech.mp3",
});
```

### Different Audio Formats

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const text = "Testing different audio formats.";

// High quality for editing
const speakerHd = AIFactory.createTextToSpeech("openai", "tts-1-hd");
await speakerHd.generateSpeech(text, "alloy", {
  responseFormat: "flac",
  outputFile: "high_quality.flac",
});

// Compressed for streaming
const speakerStd = AIFactory.createTextToSpeech("openai", "tts-1");
await speakerStd.generateSpeech(text, "alloy", {
  responseFormat: "opus",
  outputFile: "compressed.opus",
});
```

### Concurrent Batch Generation

```typescript
const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

const texts = [
  "Chapter 1: Introduction",
  "Chapter 2: Getting Started",
  "Chapter 3: Advanced Topics",
];

// Generate all chapters concurrently, writing each to its own file
await Promise.all(
  texts.map((text, i) =>
    speaker.generateSpeech(text, "fable", {
      outputFile: `chapter_${i + 1}.mp3`,
    })
  )
);
```

### Long Text Processing

```typescript
const speaker = AIFactory.createTextToSpeech(
  "openai", "tts-1",
  { timeout: 600 } // 10 minutes for long texts
);

// Split long text into chunks (most providers have length limits)
function splitText(text: string, maxLength = 4000): string[] {
  const sentences = text.split(". ");
  const chunks: string[] = [];
  let currentChunk = "";

  for (const sentence of sentences) {
    if (currentChunk.length + sentence.length < maxLength) {
      currentChunk += sentence + ". ";
    } else {
      chunks.push(currentChunk.trim());
      currentChunk = sentence + ". ";
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

const longText = "..."; // Your long text here
const chunks = splitText(longText);

const audioChunks: Uint8Array[] = [];
for (const [i, chunk] of chunks.entries()) {
  console.log(`Processing chunk ${i + 1}/${chunks.length}`);
  const response = await speaker.generateSpeech(chunk, "alloy");
  audioChunks.push(response.audioData);
}

// Combine audio chunks (requires an audio processing tool)
// e.g. write each chunk to a file and concatenate with ffmpeg:
// ffmpeg -i "concat:chunk_1.mp3|chunk_2.mp3|..." -acodec copy complete.mp3
```

### Generate and Play Audio

```typescript
import { writeFile } from "node:fs/promises";
import { AIFactory } from "@lfnovo/esperanto";

const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

const text = "This audio will be played directly.";
const response = await speaker.generateSpeech(text, "nova");

// Save and play with a system player, e.g. on macOS:
await writeFile("play_me.mp3", response.audioData);
// exec("afplay play_me.mp3")

// Or feed response.audioData to an audio library / Web Audio API
```

### Error Handling

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

try {
  await speaker.generateSpeech("Test text", "alloy", {
    outputFile: "output.mp3",
  });
} catch (error) {
  console.error(`Generation error: ${error}`);
}
```

## Best Practices

### Text Length Limits

Most providers limit input text length (typically 4096 characters for OpenAI). For longer content:

1. **Split at sentence boundaries**: Maintain natural speech flow
2. **Process in chunks**: Generate multiple audio files
3. **Combine audio**: Use an audio processing tool to merge

### Voice Selection

- **Consistency**: Use same voice for related content
- **Audience**: Match voice characteristics to target audience
- **Context**: Formal voices for professional content, friendly for casual
- **Test voices**: Generate samples to find best fit

### Audio Quality vs File Size

```typescript
// Production/archival: Use HD models and lossless formats
const speakerHd = AIFactory.createTextToSpeech("openai", "tts-1-hd");
const archival = await speakerHd.generateSpeech(text, "alloy", {
  responseFormat: "flac",
});

// Streaming/mobile: Use standard models and compressed formats
const speakerStd = AIFactory.createTextToSpeech("openai", "tts-1");
const streaming = await speakerStd.generateSpeech(text, "alloy", {
  responseFormat: "opus",
});
```

### Performance Considerations

- **Timeout**: Allow 1-2 seconds per sentence minimum
- **Concurrency**: All calls are async — use `Promise.all` for multiple texts
- **Caching**: Cache generated audio for repeated text
- **Batch processing**: Process multiple texts in parallel

## Advanced Topics

- **Timeout Configuration**: [docs/advanced/timeout-configuration.md](../advanced/timeout-configuration.md)

## See Also

- [Provider Setup Guides](../providers/README.md)
- [Speech-to-Text](./speech-to-text.md)
- [Language Models](./llm.md)
