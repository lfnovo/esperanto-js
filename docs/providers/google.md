# Google (GenAI)

## Overview

Google provides access to Gemini models for language tasks, embeddings with native task optimization, speech-to-text audio transcription, and text-to-speech through the Generative AI API.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | Gemini 2.0 Flash, Gemini 1.5 Pro |
| Embeddings | ✅ | text-embedding-004 with native task types |
| Reranking | ❌ | Not available |
| Speech-to-Text | ✅ | Gemini audio transcription (gemini-2.5-flash) |
| Text-to-Speech | ✅ | 30+ unique voices with personalities |

**Official Documentation:** https://ai.google.dev/docs

## Prerequisites

### Account Requirements
- Google account
- Google AI Studio access (https://makersuite.google.com/app/apikey)
- API key for Generative AI

### Getting API Keys
1. Visit https://makersuite.google.com/app/apikey
2. Click "Create API Key"
3. Copy and store the key securely

## Environment Variables

```bash
# Google API key (required) - either variable works
GOOGLE_API_KEY="AIza..."
# or
GEMINI_API_KEY="AIza..."

# Optional: Override base URL (useful for network restrictions or proxies)
# GEMINI_API_BASE_URL="https://generativelanguage.googleapis.com"
```

**Custom Base URL:**
The `GEMINI_API_BASE_URL` environment variable allows you to override the default Gemini API endpoint. This is useful when:
- The default endpoint is not accessible in your network
- You need to use a proxy or alternative routing
- You're testing with a mock or staging environment

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`GOOGLE_API_KEY` or `GEMINI_API_KEY`)

> Bun loads `.env` files automatically; on Node use `node --env-file=.env`.

## Quick Start

### Via Factory (Recommended)

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Language model
const model = AIFactory.createLanguage("google", "gemini-2.0-flash");

// Embedding model
const embedder = AIFactory.createEmbedding("google", "text-embedding-004");

// Text-to-speech
const speaker = AIFactory.createTextToSpeech("google", "gemini-3.1-flash-tts-preview");
```

### Direct Instantiation

```typescript
import {
  GoogleLanguageModel,
  GoogleEmbeddingModel,
  GoogleTextToSpeechModel,
} from "@lfnovo/esperanto";

// Language model
const llm = new GoogleLanguageModel("gemini-2.0-flash", { apiKey: "your-api-key" });

// Embedding model
const embedder = new GoogleEmbeddingModel("text-embedding-004", {
  apiKey: "your-api-key",
});

// Text-to-speech
const tts = new GoogleTextToSpeechModel("gemini-3.1-flash-tts-preview", {
  apiKey: "your-api-key",
});
```

> All model methods are async — there is no sync/async duality like in the Python library.

## Capabilities

### Language Models (LLM)

**Available Models:**
- **gemini-2.0-flash** - Latest, fast and capable model
- **gemini-1.5-pro** - Most capable Gemini 1.5 model
- **gemini-1.5-flash** - Fast and efficient

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("google", "gemini-2.0-flash", {
  temperature: 0.7,              // Randomness (0.0 - 2.0)
  maxTokens: 1000,               // Maximum response length
  topP: 0.9,                     // Nucleus sampling
  structured: { type: "json" },  // JSON mode
  timeout: 60,                   // Request timeout in seconds
});
```

**Example - Basic Chat:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create model
const model = AIFactory.createLanguage("google", "gemini-2.0-flash");

// Chat completion
const messages = [
  { role: "user", content: "Explain machine learning in simple terms." },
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
const model = AIFactory.createLanguage("google", "gemini-2.0-flash", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "List three cities with their populations as JSON",
}];

const response = await model.chatComplete(messages);
// Response will be valid JSON
```

**Example - Custom Base URL:**

```typescript
// Use custom endpoint (for proxies or network restrictions)
process.env.GEMINI_API_BASE_URL = "https://custom-proxy.com";

const model = AIFactory.createLanguage("google", "gemini-2.0-flash");
// Will use custom base URL
```

### Embeddings

**Available Models:**

| Model | Dimensions | Best For |
|-------|------------|----------|
| **text-embedding-004** | 768 | Latest, highest quality |
| **embedding-001** | 768 | General purpose, stable |

**Native Task Types:**

Google has **native API support** for task optimization. The following task types map directly to Gemini API parameters:

```typescript
import { EmbeddingTaskType } from "@lfnovo/esperanto";

// Task type mappings (native Gemini API support)
EmbeddingTaskType.RETRIEVAL_QUERY       // → "RETRIEVAL_QUERY"
EmbeddingTaskType.RETRIEVAL_DOCUMENT    // → "RETRIEVAL_DOCUMENT"
EmbeddingTaskType.SIMILARITY            // → "SEMANTIC_SIMILARITY"
EmbeddingTaskType.CLASSIFICATION        // → "CLASSIFICATION"
EmbeddingTaskType.CLUSTERING            // → "CLUSTERING"
EmbeddingTaskType.CODE_RETRIEVAL        // → "CODE_RETRIEVAL_QUERY"
EmbeddingTaskType.QUESTION_ANSWERING    // → "QUESTION_ANSWERING"
EmbeddingTaskType.FACT_VERIFICATION    // → "FACT_VERIFICATION"
```

**Configuration:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

const model = AIFactory.createEmbedding("google", "text-embedding-004", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,  // Native optimization
  timeout: 60,
});
```

**Example - Basic Embeddings:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create embedding model
const model = AIFactory.createEmbedding("google", "text-embedding-004");

// Generate embeddings — returns number[][], one vector per input text
const texts = ["Hello, world!", "Another text"];
const embeddings = await model.embed(texts);

// Access embeddings
embeddings.forEach((embedding, i) => {
  console.log(`Text ${i}: ${embedding.length} dimensions`);
});
```

**Example - Task-Optimized Embeddings:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Optimize for search queries (native API support)
const queryModel = AIFactory.createEmbedding("google", "text-embedding-004", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});

// Optimize for document storage (native API support)
const documentModel = AIFactory.createEmbedding("google", "text-embedding-004", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

// Generate optimized embeddings
const queryEmbedding = await queryModel.embed(["search query"]);
const docEmbeddings = await documentModel.embed(["document 1", "document 2"]);
```

**Example - Fact Verification:**

```typescript
// Google-specific task type for fact-checking
const factModel = AIFactory.createEmbedding("google", "text-embedding-004", {
  taskType: EmbeddingTaskType.FACT_VERIFICATION,
});

const statements = [
  "The Earth orbits the Sun",
  "Water boils at 100°C at sea level",
];

const embeddings = await factModel.embed(statements);
```

**Example - Question Answering:**

```typescript
// Optimize for Q&A tasks
const qaModel = AIFactory.createEmbedding("google", "text-embedding-004", {
  taskType: EmbeddingTaskType.QUESTION_ANSWERING,
});

const questions = ["What is Python?", "How does photosynthesis work?"];
const embeddings = await qaModel.embed(questions);
```

### Speech-to-Text

Google's Speech-to-Text capability uses Gemini's audio transcription via the `generateContent` endpoint. **Note**: This is NOT Cloud Speech-to-Text API v2 Chirp 3, but Gemini's audio understanding feature which provides comparable transcription quality with simpler authentication.

**Supported Audio Formats:**
- MP3 (`.mp3`)
- WAV (`.wav`)
- AIFF (`.aiff`)
- AAC (`.aac`)
- OGG Vorbis (`.ogg`)
- FLAC (`.flac`)

**Default Model:** `gemini-2.5-flash`

**Audio File Size Limits:**
- Request size limit: ~20MB total (including base64-encoded audio)
- For larger files (>20MB), you would need to use Google's Files API (not currently implemented)

**Basic Usage:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create STT instance
const model = AIFactory.createSpeechToText("google", "gemini-2.5-flash");

// Transcribe audio file
const response = await model.transcribe("path/to/audio.mp3");
console.log(response.text);

// With language hint
const withLanguage = await model.transcribe("path/to/audio.mp3", {
  language: "en",
});

// With custom prompt for guidance
const withPrompt = await model.transcribe("path/to/audio.mp3", {
  prompt: "Focus on technical terminology",
});
```

**Using raw audio bytes:**

```typescript
import { readFile } from "node:fs/promises";

// Transcribe from bytes (Uint8Array, ArrayBuffer, Blob or File)
const bytes = await readFile("audio.mp3");
const response = await model.transcribe(bytes, { filename: "audio.mp3" });
console.log(response.text);
```

**Response Structure:**

```typescript
// TranscriptionResponse fields
response.text;      // Transcribed text
response.model;     // Model used (e.g., "gemini-2.5-flash")
response.language;  // Language code (if provided in request)
```

**Important Notes:**
- The `language` option is optional and serves as a hint to improve accuracy
- The `prompt` option can guide the transcription focus (e.g., "medical terminology", "technical jargon")
- Audio is base64-encoded and sent inline with the request
- No streaming support (entire audio must be processed at once)
- Gemini supports 68+ languages but doesn't return detected language in response

**Timeout Configuration:**

```typescript
// Custom timeout (default is 300 seconds for STT)
const model = AIFactory.createSpeechToText("google", "gemini-2.5-flash", {
  timeout: 600,  // 10 minutes for large files
});
```

### Text-to-Speech

**Available Voices:**

Google TTS provides 30+ unique voices with distinct personalities:

| Voice | Gender | Personality | Example Use Case |
|-------|--------|-------------|------------------|
| **achernar** | Female | Upbeat | Energetic content |
| **charon** | Male | Upbeat | Engaging narration |
| **kore** | Female | Informative | Educational content |
| **puck** | Male | Bright | Lively presentations |
| **sulafat** | Female | Knowledgeable | Expert explanations |
| **umbriel** | Male | Professional | Business content |
| **gacrux** | Female | Clear | Professional narration |
| **despina** | Female | Smooth/Gentle | Calm narration |
| **sadachbia** | Male | Smooth/Gentle | Soothing content |
| **algenib** | Male | Clear | Technical content |
| **enceladus** | Male | Bright/Energetic | Dynamic content |
| **leda** | Female | Engaging | Interactive content |
| **laomedeia** | Female | Informative | Tutorial content |
| **erinome** | Female | Smooth | Relaxing content |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const speaker = AIFactory.createTextToSpeech("google", "gemini-3.1-flash-tts-preview", {
  timeout: 300,  // 5 minutes timeout
});
```

**Example - Basic Speech Generation:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create text-to-speech model
const model = AIFactory.createTextToSpeech("google", "gemini-3.1-flash-tts-preview");

// Generate speech
const response = await model.generateSpeech(
  "Hello from Google Text-to-Speech!",
  "charon",  // Upbeat male voice
  { outputFile: "greeting.wav" },
);

console.log(`Generated ${response.audioData.length} bytes of audio`);
```

**Example - Voice Customization:**

```typescript
// Professional female voice for business content
await model.generateSpeech(
  "Welcome to our quarterly earnings call.",
  "gacrux",  // Clear, professional female
  { outputFile: "business.wav" },
);

// Energetic male voice for dynamic content
await model.generateSpeech(
  "Get ready for an exciting journey!",
  "enceladus",  // Bright, energetic male
  { outputFile: "energetic.wav" },
);
```

**Example - Multi-Speaker Conversations:**

Google TTS supports creating dialogues with different voices for each speaker:

```typescript
// Define conversation with speaker names
const conversationText = `
Joe: Hi there! How are you doing today?
Jane: I'm doing great, thanks for asking! How about you?
Joe: I'm wonderful. Did you see the latest AI developments?
Jane: Yes! The multi-speaker TTS technology is really impressive.
`;

// Configure speakers with different voices
const speakerConfigs = [
  { speaker: "Joe", voice: "charon" },  // Male, upbeat voice
  { speaker: "Jane", voice: "kore" },   // Female, informative voice
];

// Generate multi-speaker audio
const response = await model.generateMultiSpeakerSpeech(
  conversationText,
  speakerConfigs,
  { outputFile: "conversation.wav" },
);

console.log(`Generated multi-speaker dialogue with ${speakerConfigs.length} voices`);
```

**Example - Interview Dialogue:**

```typescript
const model = AIFactory.createTextToSpeech("google", "gemini-3.1-flash-tts-preview");

const interviewText = `
Interviewer: Welcome to our tech podcast. Today we're discussing AI.
Expert: Thank you for having me. AI is transforming every industry.
Interviewer: What's the most exciting development you've seen recently?
Expert: Multi-modal AI that can understand and generate text, images, and audio.
`;

const speakerConfigs = [
  { speaker: "Interviewer", voice: "puck" },  // Bright, engaging male
  { speaker: "Expert", voice: "sulafat" },    // Knowledgeable female
];

const response = await model.generateMultiSpeakerSpeech(
  interviewText,
  speakerConfigs,
  { outputFile: "ai_interview.wav" },
);
```

## Advanced Features

### Native Task Optimization
Google embeddings have native API support for task types - no emulation needed:

```typescript
// All these task types are sent directly to Google's API
const taskTypes = [
  EmbeddingTaskType.RETRIEVAL_QUERY,
  EmbeddingTaskType.RETRIEVAL_DOCUMENT,
  EmbeddingTaskType.SIMILARITY,
  EmbeddingTaskType.CLASSIFICATION,
  EmbeddingTaskType.CLUSTERING,
  EmbeddingTaskType.CODE_RETRIEVAL,
  EmbeddingTaskType.QUESTION_ANSWERING,
  EmbeddingTaskType.FACT_VERIFICATION,
];

for (const taskType of taskTypes) {
  const model = AIFactory.createEmbedding("google", "text-embedding-004", {
    taskType,
  });
}
```

### Custom Base URL
Override the default API endpoint:

```typescript
// Set custom base URL
process.env.GEMINI_API_BASE_URL = "https://custom-proxy.com";

// All Google providers will use this URL
const model = AIFactory.createLanguage("google", "gemini-2.0-flash");
const embedder = AIFactory.createEmbedding("google", "text-embedding-004");
```

### Timeout Configuration
Customize request timeouts (values are in seconds):

```typescript
// LLM with custom timeout
const model = AIFactory.createLanguage("google", "gemini-2.0-flash", {
  timeout: 120,  // 2 minutes
});

// Embedding with custom timeout
const embedder = AIFactory.createEmbedding("google", "text-embedding-004", {
  timeout: 90,  // 1.5 minutes
});
```

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key is correct and active in Google AI Studio.

**Rate Limit Error:**
```
Error: Quota exceeded
```
**Solution:** Check your quota in Google AI Studio and request an increase if needed.

**Network Error with Base URL:**
```
Error: Failed to connect to endpoint
```
**Solution:** Check `GEMINI_API_BASE_URL` is correctly set or remove it to use default.

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase the timeout configuration.

### Best Practices

1. **Use Native Task Types:** Take advantage of Google's native task optimization for embeddings.

2. **Choose Right Voice:** Select voices that match your content's tone and audience.

3. **Multi-Speaker Content:** Use multi-speaker feature for dialogues and conversations.

4. **API Key Security:** Always use environment variables for API keys in production.

5. **Custom Base URL:** Only set `GEMINI_API_BASE_URL` when you need to use a proxy or alternative routing.

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [Embeddings Guide](../capabilities/embedding.md)
- [Text-to-Speech Guide](../capabilities/text-to-speech.md)
- [OpenAI Provider](./openai.md)
- [Anthropic Provider](./anthropic.md)
- [Azure Provider](./azure.md)
