# OpenAI

## Overview

OpenAI provides access to GPT models, Whisper speech recognition, text-to-speech, and embeddings through their comprehensive API platform.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | GPT-4o, o1, o3, GPT-3.5 |
| Embeddings | ✅ | text-embedding-3-small/large, ada-002 |
| Reranking | ❌ | Not available |
| Speech-to-Text | ✅ | Whisper models |
| Text-to-Speech | ✅ | TTS-1, TTS-1-HD |

**Official Documentation:** https://platform.openai.com/docs

## Prerequisites

### Account Requirements
- OpenAI account (sign up at https://platform.openai.com)
- API key with billing enabled

### Getting API Keys
1. Visit https://platform.openai.com/api-keys
2. Click "Create new secret key"
3. Copy and store the key securely (it won't be shown again)

## Environment Variables

```bash
# OpenAI API key (required)
OPENAI_API_KEY="sk-..."
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`OPENAI_API_KEY`)

> Bun loads `.env` files automatically; on Node use `node --env-file=.env`.

## Quick Start

### Via Factory (Recommended)

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Language model
const model = AIFactory.createLanguage("openai", "gpt-4");

// Embedding model
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");

// Speech-to-text
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1");

// Text-to-speech
const speaker = AIFactory.createTextToSpeech("openai", "tts-1");
```

### Direct Instantiation

```typescript
import {
  OpenAILanguageModel,
  OpenAIEmbeddingModel,
  OpenAISpeechToTextModel,
  OpenAITextToSpeechModel,
} from "@lfnovo/esperanto";

// Language model
const llm = new OpenAILanguageModel("gpt-4", { apiKey: "your-api-key" });

// Embedding model
const embedder = new OpenAIEmbeddingModel("text-embedding-3-small", {
  apiKey: "your-api-key",
});

// Speech-to-text
const stt = new OpenAISpeechToTextModel("whisper-1", { apiKey: "your-api-key" });

// Text-to-speech
const tts = new OpenAITextToSpeechModel("tts-1", { apiKey: "your-api-key" });
```

> All model methods (`chatComplete`, `embed`, `transcribe`, `generateSpeech`, ...) are async — there is no sync/async duality like in the Python library.

## Capabilities

### Language Models (LLM)

**Available Models:**
- **gpt-4o** - Latest GPT-4 Optimized model with vision capabilities
- **gpt-4-turbo** - Fast GPT-4 with 128K context window
- **gpt-4** - Original GPT-4 model
- **gpt-3.5-turbo** - Fast and cost-effective model
- **o1-preview** - Advanced reasoning model (o1 series)
- **o1-mini** - Lighter o1 model
- **o3-mini** - Latest o3 series model

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("openai", "gpt-4", {
  temperature: 0.7,              // Randomness (0.0 - 2.0)
  maxTokens: 1000,               // Maximum response length
  topP: 0.9,                     // Nucleus sampling
  structured: { type: "json" },  // JSON mode
  baseUrl: undefined,            // Custom endpoint (optional)
  organization: undefined,       // Organization ID (optional)
});
```

**Example - Basic Chat:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create model
const model = AIFactory.createLanguage("openai", "gpt-4");

// Chat completion
const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "What's the capital of France?" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Streaming:**

```typescript
for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

**Example - JSON Mode:**

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  structured: { type: "json" },
});

const messages = [
  { role: "user", content: "List three European capitals as JSON" },
];

const response = await model.chatComplete(messages);
// Response will be valid JSON
```

### Embeddings

**Available Models:**

| Model | Dimensions | Cost (per 1M tokens) | Best For |
|-------|------------|---------------------|----------|
| **text-embedding-3-small** | 1536 | $0.02 | General use, cost-effective |
| **text-embedding-3-large** | 3072 | $0.13 | Highest quality, complex tasks |
| **text-embedding-ada-002** | 1536 | $0.10 | Legacy, compatibility |

**Configuration:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

const model = AIFactory.createEmbedding("openai", "text-embedding-3-large", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,  // Task optimization via prefixes
  outputDimensions: 1024,  // Reduce from default 3072
  timeout: 60,             // Request timeout in seconds
});
```

**Example - Basic Embeddings:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create embedding model
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");

// Generate embeddings — returns number[][], one vector per input text
const texts = ["Hello, world!", "Another text"];
const embeddings = await embedder.embed(texts);

// Access embeddings
embeddings.forEach((embedding, i) => {
  console.log(`Text ${i}: ${embedding.length} dimensions`);
  console.log(`First 5 values: ${embedding.slice(0, 5)}`);
});
```

**Example - Task-Optimized Embeddings:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Optimize for search queries
const queryModel = AIFactory.createEmbedding("openai", "text-embedding-3-large", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});

// Optimize for document storage
const documentModel = AIFactory.createEmbedding("openai", "text-embedding-3-large", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

// Generate embeddings
const queryEmbedding = await queryModel.embed(["search query"]);
const docEmbeddings = await documentModel.embed(["document 1", "document 2"]);
```

**Example - Custom Dimensions:**

```typescript
// Reduce embedding size for performance
const model = AIFactory.createEmbedding("openai", "text-embedding-3-large", {
  outputDimensions: 512,  // Down from 3072
});

const embeddings = await model.embed(["text"]);
console.log(`Dimensions: ${embeddings[0].length}`);  // 512
```

### Speech-to-Text

**Available Models:**
- **whisper-1** - Latest Whisper model for speech recognition

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const transcriber = AIFactory.createSpeechToText("openai", "whisper-1", {
  timeout: 300,  // 5 minutes for large files
});
```

**Example - Basic Transcription:**

```typescript
import { readFile } from "node:fs/promises";
import { AIFactory } from "@lfnovo/esperanto";

// Create speech-to-text model
const model = AIFactory.createSpeechToText("openai", "whisper-1");

// Transcribe from a file path
const response = await model.transcribe("audio.mp3");
console.log(response.text);

// Transcribe from raw bytes (Uint8Array, ArrayBuffer, Blob or File)
const bytes = await readFile("audio.mp3");
const fromBytes = await model.transcribe(bytes, { filename: "audio.mp3" });
console.log(fromBytes.text);
```

**Example - With Language and Context:**

```typescript
// Improve accuracy with language and context
const response = await model.transcribe("podcast.mp3", {
  language: "en",  // Specify language
  prompt: "This is a technical podcast about machine learning and AI",
});
console.log(response.text);
console.log(`Language detected: ${response.language}`);
```

**Example - Segments and Duration:**

OpenAI Whisper returns timestamped segments by default. Esperanto always
requests `response_format=verbose_json`, so callers get them without any extra
configuration:

```typescript
const response = await model.transcribe("audio.mp3");

console.log(`Duration: ${response.duration?.toFixed(2)}s`);
console.log(`Language: ${response.language}`);

if (response.segments) {
  for (const segment of response.segments) {
    console.log(`[${segment.start.toFixed(2)}s - ${segment.end.toFixed(2)}s] ${segment.text}`);
    // Per-segment provider extras (avg_logprob, compression_ratio,
    // no_speech_prob, temperature, tokens, id, seek) live in metadata.
    const confidenceSignal = segment.metadata?.avg_logprob;
    if (confidenceSignal !== undefined) {
      console.log(`  avg_logprob: ${confidenceSignal}`);
    }
  }
}
```

### Text-to-Speech

**Available Models:**
- **tts-1** - Standard quality, faster generation
- **tts-1-hd** - High quality, more natural sounding

**Available Voices:**
- **alloy** - Balanced, neutral voice
- **echo** - Male voice with clarity
- **fable** - British accent, storytelling tone
- **onyx** - Deep, authoritative male voice
- **nova** - Young, energetic female voice
- **shimmer** - Warm, expressive female voice

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const speaker = AIFactory.createTextToSpeech("openai", "tts-1-hd", {
  timeout: 300,  // 5 minutes timeout
});
```

**Example - Basic Speech Generation:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create text-to-speech model
const model = AIFactory.createTextToSpeech("openai", "tts-1");

// Generate speech
const response = await model.generateSpeech("Hello, world!", "alloy", {
  outputFile: "greeting.mp3",
});

console.log(`Generated ${response.audioData.length} bytes of audio`);
console.log(`Content type: ${response.contentType}`);
```

**Example - Voice Customization:**

```typescript
// HD quality with speed control
const model = AIFactory.createTextToSpeech("openai", "tts-1-hd");

const response = await model.generateSpeech(
  "This speech has custom speed settings",
  "nova",
  {
    speed: 1.2,  // Faster speech (0.25 to 4.0)
    outputFile: "fast_speech.mp3",
  },
);
```

**Example - Multiple Voices:**

```typescript
// Generate greetings in different voices
const voices = ["alloy", "echo", "fable", "onyx", "nova", "shimmer"];

for (const voice of voices) {
  await model.generateSpeech(`Hello from ${voice}!`, voice, {
    outputFile: `greeting_${voice}.mp3`,
  });
  console.log(`Generated ${voice} greeting`);
}
```

## Advanced Features

### Custom Base URL
Use a custom endpoint for OpenAI-compatible services:

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  baseUrl: "https://custom-endpoint.com/v1",
  apiKey: "your-api-key",
});
```

### Organization Support
For users with multiple organizations:

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  organization: "org-xxxxxxxxxxxxx",
});
```

### Timeout Configuration
Customize request timeouts (values are in seconds):

```typescript
// LLM with custom timeout
const model = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 120,  // 2 minutes
});

// Embedding with custom timeout
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small", {
  timeout: 90,  // 1.5 minutes
});

// Speech-to-text with longer timeout
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1", {
  timeout: 600,  // 10 minutes for large files
});
```

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key is correct and has billing enabled.

**Rate Limit Error:**
```
Error: Rate limit exceeded
```
**Solution:** Implement retry logic with exponential backoff or upgrade your plan.

**Context Length Exceeded:**
```
Error: This model's maximum context length is X tokens
```
**Solution:** Reduce the message history or use a model with a larger context window.

**Invalid Model Name:**
```
Error: The model 'xxx' does not exist
```
**Solution:** Check the model name spelling and ensure you have access to that model.

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase the timeout configuration or check your network connection.

### Audio Format Issues

**Supported Audio Formats (Speech-to-Text):**
- MP3, MP4, MPEG, MPGA, M4A, WAV, WEBM
- Maximum file size: 25 MB

**TTS Output Format:**
- MP3 format by default
- Configurable via the `responseFormat` extra: `"mp3"`, `"opus"`, `"aac"`, `"flac"`, `"wav"`, `"pcm"`
- Stereo output
- 24kHz sample rate (tts-1) or 44.1kHz (tts-1-hd)

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [Embeddings Guide](../capabilities/embedding.md)
- [Speech-to-Text Guide](../capabilities/speech-to-text.md)
- [Text-to-Speech Guide](../capabilities/text-to-speech.md)
- [Anthropic Provider](./anthropic.md)
- [Google Provider](./google.md)
