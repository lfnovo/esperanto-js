# Groq

## Overview

Groq provides ultra-fast inference for open-source language models and Whisper speech recognition through their custom LPU (Language Processing Unit) hardware.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | Mixtral, Llama, Gemma models |
| Embeddings | ❌ | Not available |
| Reranking | ❌ | Not available |
| Speech-to-Text | ✅ | Whisper models with faster inference |
| Text-to-Speech | ❌ | Not available |

**Official Documentation:** https://console.groq.com/docs

## Prerequisites

### Account Requirements
- Groq account (sign up at https://console.groq.com)
- API key with credits

### Getting API Keys
1. Visit https://console.groq.com/keys
2. Click "Create API Key"
3. Copy and store the key securely

## Environment Variables

```bash
# Groq API key (required)
GROQ_API_KEY="gsk_..."
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`GROQ_API_KEY`)

> Bun loads `.env` files automatically; on Node use `node --env-file=.env`.

## Quick Start

### Via Factory (Recommended)

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Language model
const model = AIFactory.createLanguage("groq", "mixtral-8x7b-32768");

// Speech-to-text
const transcriber = AIFactory.createSpeechToText("groq", "whisper-large-v3");
```

### Direct Instantiation

```typescript
import { GroqLanguageModel, GroqSpeechToTextModel } from "@lfnovo/esperanto";

// Language model
const llm = new GroqLanguageModel("mixtral-8x7b-32768", { apiKey: "your-api-key" });

// Speech-to-text
const stt = new GroqSpeechToTextModel("whisper-large-v3", { apiKey: "your-api-key" });
```

> All model methods are async — there is no sync/async duality like in the Python library.

## Capabilities

### Language Models (LLM)

**Available Models:**

| Model | Context Window | Best For |
|-------|----------------|----------|
| **mixtral-8x7b-32768** | 32K tokens | Balanced performance, high quality |
| **llama-3.3-70b-versatile** | 128K tokens | Latest Llama, versatile tasks |
| **llama-3.1-70b-versatile** | 128K tokens | Previous Llama version |
| **llama-3.1-8b-instant** | 128K tokens | Fast responses, cost-effective |
| **gemma2-9b-it** | 8K tokens | Google's Gemma, instruction-tuned |
| **gemma-7b-it** | 8K tokens | Smaller Gemma variant |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("groq", "mixtral-8x7b-32768", {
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
const model = AIFactory.createLanguage("groq", "mixtral-8x7b-32768");

// Chat completion
const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "Explain machine learning briefly." },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Fast Inference with Llama:**

```typescript
// Use Llama 3.1 8B for ultra-fast responses
const model = AIFactory.createLanguage("groq", "llama-3.1-8b-instant");

const messages = [{ role: "user", content: "What is Python?" }];
const response = await model.chatComplete(messages);
// Extremely fast response time thanks to Groq's LPU
```

**Example - Large Context with Llama 70B:**

```typescript
// Llama 3.3 70B with 128K context window
const model = AIFactory.createLanguage("groq", "llama-3.3-70b-versatile");

// Handle long documents
const longDoc = "...".repeat(10000);  // Large document

const messages = [{
  role: "user",
  content: `Summarize this document:\n\n${longDoc}`,
}];

const response = await model.chatComplete(messages);
```

**Example - Streaming:**

```typescript
// Streaming - extremely fast token generation
for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

**Example - JSON Mode:**

```typescript
const model = AIFactory.createLanguage("groq", "mixtral-8x7b-32768", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "List three countries with their capitals as JSON",
}];

const response = await model.chatComplete(messages);
// Response will be valid JSON
```

### Speech-to-Text

**Available Models:**

| Model | Best For |
|-------|----------|
| **whisper-large-v3** | Highest accuracy, multiple languages |
| **whisper-large-v3-turbo** | Faster inference, good accuracy |
| **distil-whisper-large-v3-en** | English-only, optimized for speed |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const transcriber = AIFactory.createSpeechToText("groq", "whisper-large-v3", {
  timeout: 300,  // 5 minutes for large files
});
```

**Example - Basic Transcription:**

```typescript
import { readFile } from "node:fs/promises";
import { AIFactory } from "@lfnovo/esperanto";

// Create speech-to-text model
const model = AIFactory.createSpeechToText("groq", "whisper-large-v3");

// Transcribe audio - ultra-fast with Groq's LPU
const response = await model.transcribe("audio.mp3");
console.log(response.text);

// Transcribe from raw bytes (Uint8Array, ArrayBuffer, Blob or File)
const bytes = await readFile("audio.mp3");
const fromBytes = await model.transcribe(bytes, { filename: "audio.mp3" });
console.log(fromBytes.text);
```

**Example - Fast English Transcription:**

```typescript
// Use distil-whisper for English-only, faster processing
const model = AIFactory.createSpeechToText("groq", "distil-whisper-large-v3-en");

const response = await model.transcribe("english_audio.mp3");
console.log(response.text);
// Extremely fast transcription for English content
```

**Example - With Language and Context:**

```typescript
// Improve accuracy with language and prompt
const response = await model.transcribe("podcast.mp3", {
  language: "en",
  prompt: "This is a technical podcast about machine learning and AI",
});
console.log(`Transcription: ${response.text}`);
console.log(`Language: ${response.language}`);
```

**Example - Segments and Duration:**

Groq inherits OpenAI's `verbose_json` behavior, so segments and duration come
back automatically:

```typescript
const response = await model.transcribe("audio.mp3");

console.log(`Duration: ${response.duration?.toFixed(2)}s`);

if (response.segments) {
  for (const segment of response.segments) {
    console.log(`[${segment.start.toFixed(2)}s - ${segment.end.toFixed(2)}s] ${segment.text}`);
    // Per-segment Whisper extras (avg_logprob, compression_ratio, etc.)
    // live in segment.metadata.
  }
}
```

**Example - Batch Processing:**

```typescript
import { writeFile } from "node:fs/promises";
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createSpeechToText("groq", "whisper-large-v3-turbo");

// Process multiple audio files quickly
const audioFiles = ["file1.mp3", "file2.wav", "file3.m4a"];
const transcriptions: Array<{ file: string; text: string; language: string | null }> = [];

for (const filePath of audioFiles) {
  const response = await model.transcribe(filePath);
  transcriptions.push({
    file: filePath,
    text: response.text,
    language: response.language,
  });
  console.log(`Transcribed ${filePath}: ${response.text.length} characters`);
}

// Save all transcriptions
for (const transcript of transcriptions) {
  const outputFile = transcript.file.replace(/\.(mp3|wav|m4a)$/, ".txt");
  await writeFile(outputFile, transcript.text);
}
```

**Example - Real-time Processing:**

```typescript
const model = AIFactory.createSpeechToText("groq", "whisper-large-v3-turbo");

// Process audio files as they become available
const audioQueue = ["chunk1.wav", "chunk2.wav", "chunk3.wav"];

for (const audioChunk of audioQueue) {
  const response = await model.transcribe(audioChunk);
  console.log(`Chunk transcription: ${response.text}`);

  // Process immediately
  if (response.text.toLowerCase().includes("urgent")) {
    console.log("Urgent content detected!");
  }
}
```

## Advanced Features

### Ultra-Fast Inference
Groq's LPU (Language Processing Unit) provides exceptional inference speed:

```typescript
const model = AIFactory.createLanguage("groq", "llama-3.1-8b-instant");

const messages = [{ role: "user", content: "What is the speed of light?" }];

const start = Date.now();
const response = await model.chatComplete(messages);
const elapsed = (Date.now() - start) / 1000;

console.log(`Response in ${elapsed.toFixed(2)} seconds`);
// Typically sub-second for short responses
```

### Streaming Performance
Groq excels at streaming with high token generation speeds:

```typescript
const model = AIFactory.createLanguage("groq", "mixtral-8x7b-32768");

const messages = [{ role: "user", content: "Write a short story about AI." }];

const start = Date.now();
let tokenCount = 0;

for await (const chunk of model.chatCompleteStream(messages)) {
  const content = chunk.choices[0]?.delta.content;
  if (content) {
    process.stdout.write(content);
    tokenCount += content.split(/\s+/).filter(Boolean).length;
  }
}

const elapsed = (Date.now() - start) / 1000;
console.log(`\n\nGenerated ${tokenCount} tokens in ${elapsed.toFixed(2)}s`);
console.log(`Speed: ${Math.round(tokenCount / elapsed)} tokens/second`);
```

### Timeout Configuration
Customize request timeouts (values are in seconds):

```typescript
// LLM with custom timeout
const model = AIFactory.createLanguage("groq", "mixtral-8x7b-32768", {
  timeout: 120,  // 2 minutes
});

// STT with longer timeout for large files
const transcriber = AIFactory.createSpeechToText("groq", "whisper-large-v3", {
  timeout: 600,  // 10 minutes
});
```

## Model Selection Guide

### Mixtral 8x7B
**Best for:** Balanced performance and quality
- Excellent reasoning capabilities
- Good for complex tasks
- 32K context window
- Fast inference on Groq LPU

```typescript
const model = AIFactory.createLanguage("groq", "mixtral-8x7b-32768");
```

### Llama 3.3 70B Versatile
**Best for:** Latest capabilities, long context
- Latest Llama model
- 128K context window
- Versatile for various tasks
- Strong performance

```typescript
const model = AIFactory.createLanguage("groq", "llama-3.3-70b-versatile");
```

### Llama 3.1 8B Instant
**Best for:** Speed and cost-efficiency
- Ultra-fast responses
- Cost-effective
- 128K context window
- Good for simple tasks

```typescript
const model = AIFactory.createLanguage("groq", "llama-3.1-8b-instant");
```

### Whisper Large V3
**Best for:** High-accuracy transcription
- Best accuracy
- Multiple languages
- Slower than turbo

```typescript
const transcriber = AIFactory.createSpeechToText("groq", "whisper-large-v3");
```

### Whisper Large V3 Turbo
**Best for:** Fast transcription
- Faster than standard
- Good accuracy
- Multiple languages

```typescript
const transcriber = AIFactory.createSpeechToText("groq", "whisper-large-v3-turbo");
```

### Distil-Whisper Large V3 EN
**Best for:** English-only, maximum speed
- English-only
- Fastest transcription
- Optimized model

```typescript
const transcriber = AIFactory.createSpeechToText("groq", "distil-whisper-large-v3-en");
```

## Performance Characteristics

### LLM Inference Speed
Groq's LPU provides exceptional speed:
- **Llama 3.1 8B**: 500+ tokens/second
- **Mixtral 8x7B**: 300+ tokens/second
- **Llama 3.3 70B**: 200+ tokens/second

### Speech-to-Text Speed
Faster than traditional Whisper implementations:
- **Whisper Large V3**: 5-10x faster than CPU
- **Whisper Turbo**: 2-3x faster than large v3
- **Distil-Whisper**: Fastest for English

### Context Windows
- **Mixtral**: 32K tokens
- **Llama 3.x**: 128K tokens
- **Gemma**: 8K tokens

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key is correct in the Groq console.

**Rate Limit Error:**
```
Error: Rate limit exceeded
```
**Solution:** Groq has generous rate limits. If exceeded, wait or contact support for increases.

**Model Not Available:**
```
Error: Model not found
```
**Solution:** Ensure you're using a valid model name. Check the Groq documentation for available models.

**Audio Format Issues:**
```
Error: Unsupported audio format
```
**Solution:** Groq supports MP3, MP4, MPEG, MPGA, M4A, WAV, WEBM formats. Maximum file size: 25 MB.

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase the timeout configuration, especially for long audio files.

### Best Practices

1. **Leverage Speed:** Take advantage of Groq's ultra-fast inference for real-time applications.

2. **Choose Right Model:** Use 8B models for speed, 70B models for quality, Mixtral for balance.

3. **Streaming:** Always use streaming for better user experience with Groq's high token generation speed.

4. **Context Windows:** Utilize large context windows (128K) for long documents.

5. **English-Only Audio:** Use distil-whisper for English content for maximum speed.

6. **Batch Processing:** Process multiple requests efficiently thanks to fast inference.

## Use Cases

### Real-time Chat Applications
```typescript
// Ultra-fast responses for interactive chat
const model = AIFactory.createLanguage("groq", "llama-3.1-8b-instant");

// Sub-second response times
const response = await model.chatComplete(messages);
```

### Live Transcription
```typescript
// Fast transcription for live events
const transcriber = AIFactory.createSpeechToText("groq", "whisper-large-v3-turbo");

// Process audio chunks quickly
const response = await transcriber.transcribe("live_chunk.wav");
```

### High-Volume Processing
```typescript
// Process many requests quickly
const model = AIFactory.createLanguage("groq", "mixtral-8x7b-32768");

// Fast inference allows high throughput
for (const item of largeDataset) {
  const response = await model.chatComplete([{ role: "user", content: item }]);
}
```

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [Speech-to-Text Guide](../capabilities/speech-to-text.md)
- [OpenAI Provider](./openai.md)
- [Anthropic Provider](./anthropic.md)
- [Google Provider](./google.md)
