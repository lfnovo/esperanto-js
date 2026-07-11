# OpenAI-Compatible

## Overview

The OpenAI-Compatible provider enables you to use any service that implements the OpenAI API format. This includes local deployments, custom endpoints, and third-party services, giving you maximum flexibility while maintaining Esperanto's unified interface.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | Any OpenAI-compatible chat completions endpoint |
| Embeddings | ✅ | Any OpenAI-compatible embeddings endpoint |
| Reranking | ❌ | Not available |
| Speech-to-Text | ✅ | Any OpenAI-compatible transcription endpoint |
| Text-to-Speech | ✅ | Any OpenAI-compatible TTS endpoint |

**Official Documentation:** Varies by implementation

## Prerequisites

### Supported Endpoints

**Local Deployments:**
- [LM Studio](https://lmstudio.ai/) - User-friendly local model server with GUI
- [Ollama](https://ollama.ai/) - Simple local model deployment (via OpenAI-compatible mode)
- [vLLM](https://docs.vllm.ai/) - High-performance inference server
- [LocalAI](https://localai.io/) - Self-hosted OpenAI alternative
- [text-generation-webui](https://github.com/oobabooga/text-generation-webui) - Popular WebUI for local LLMs

**Speech Services:**
- [Speaches](https://github.com/speaches-ai/speaches/) - OpenAI-compatible server for faster-whisper (STT) and Piper/Kokoro (TTS)
- [Shabdabhav](https://github.com/Hardik94/shabdabhav) - OpenAI-compatible server for Piper and Parler TTS models

**Cloud Services:**
- Custom OpenAI-format APIs
- Self-hosted embedding services
- Edge computing deployments

### Installation Requirements

Requirements vary by endpoint. For LM Studio:
1. Download from https://lmstudio.ai
2. Load a model (LLM or embedding)
3. Start the local server (default: `http://localhost:1234`)

## Environment Variables

```bash
# Generic (works for all OpenAI-compatible providers)
OPENAI_COMPATIBLE_BASE_URL="http://localhost:1234/v1"
OPENAI_COMPATIBLE_API_KEY="your-api-key"  # Optional for local endpoints

# Provider-specific (takes precedence)
# Use these when you want different endpoints for different AI capabilities
OPENAI_COMPATIBLE_BASE_URL_LLM="http://localhost:1234/v1"
OPENAI_COMPATIBLE_API_KEY_LLM="your-key"

OPENAI_COMPATIBLE_BASE_URL_EMBEDDING="http://localhost:8080/v1"
OPENAI_COMPATIBLE_API_KEY_EMBEDDING="your-key"

OPENAI_COMPATIBLE_BASE_URL_STT="http://localhost:9000/v1"
OPENAI_COMPATIBLE_API_KEY_STT="your-key"

OPENAI_COMPATIBLE_BASE_URL_TTS="http://localhost:7000/v1"
OPENAI_COMPATIBLE_API_KEY_TTS="your-key"
```

**Configuration Precedence** (highest to lowest):
1. Direct parameters in config object (`baseUrl`, `apiKey`)
2. Provider-specific environment variables (`OPENAI_COMPATIBLE_BASE_URL_LLM`, etc.)
3. Generic environment variables (`OPENAI_COMPATIBLE_BASE_URL`, etc.)
4. Default values

This allows you to use different OpenAI-compatible endpoints for different AI capabilities (LLM, Embedding, STT, TTS) without code changes.

> **Tip:** Bun loads `.env` files automatically; on Node, run with `node --env-file=.env`.

## Custom Provider Profiles

If you frequently use an OpenAI-compatible endpoint, you can register it as a named provider profile instead of specifying `baseUrl` every time:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Register your endpoint once
AIFactory.registerOpenAICompatibleProfile({
  name: "my-company",
  baseUrl: "https://llm.internal.company.com/v1",
  apiKeyEnv: "MY_COMPANY_LLM_KEY",
  defaultModel: "llama-3-70b",
});

// Then use it like any built-in provider
const model = AIFactory.createLanguage("my-company", "llama-3-70b");
const response = await model.chatComplete(messages);
```

Several OpenAI-compatible providers are already registered as built-in profiles: **DeepSeek**, **xAI**, **DashScope** (Qwen), and **MiniMax**. See their individual provider docs for details.

## Quick Start

All model methods in @lfnovo/esperanto are async — there is no separate sync/async API.

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Language model
const model = AIFactory.createLanguage("openai-compatible", "your-model-name", {
  baseUrl: "http://localhost:1234/v1",
});

// Embedding model
const embedder = AIFactory.createEmbedding("openai-compatible", "nomic-embed-text", {
  baseUrl: "http://localhost:1234/v1",
});

// Speech-to-text
const transcriber = AIFactory.createSpeechToText(
  "openai-compatible",
  "faster-whisper-large-v3",
  { baseUrl: "http://localhost:8000" },
);

// Text-to-speech
const speaker = AIFactory.createTextToSpeech("openai-compatible", "piper-tts", {
  baseUrl: "http://localhost:8000",
});
```

## Capabilities

### Language Models (LLM)

**Common Endpoints:**
- LM Studio: `http://localhost:1234/v1`
- Ollama: `http://localhost:11434/v1`
- vLLM: `http://localhost:8000/v1`
- Custom: `https://your-endpoint.com/v1`

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage(
  "openai-compatible",
  "lmstudio-community/Meta-Llama-3.1-8B-Instruct-GGUF",
  {
    baseUrl: "http://localhost:1234/v1", // Required
    apiKey: "lm-studio",                 // Optional
    temperature: 0.7,                    // Standard OpenAI params
    maxTokens: 1000,
  },
);
```

**Example - LM Studio:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Connect to LM Studio running locally
const model = AIFactory.createLanguage(
  "openai-compatible",
  "lmstudio-community/Meta-Llama-3.1-8B-Instruct-GGUF",
  {
    baseUrl: "http://localhost:1234/v1",
    apiKey: "lm-studio",
  },
);

const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "Explain quantum computing in simple terms." },
];

// Regular completion
const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);

// Streaming completion
for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

**Example - vLLM:**

```typescript
// Connect to vLLM server
const model = AIFactory.createLanguage("openai-compatible", "facebook/opt-125m", {
  baseUrl: "http://localhost:8000/v1",
  temperature: 0.8,
});

const response = await model.chatComplete(messages);
```

**Example - Custom Endpoint:**

```typescript
// Use any OpenAI-compatible endpoint
const model = AIFactory.createLanguage("openai-compatible", "custom-model", {
  baseUrl: "https://api.yourcompany.com/v1",
  apiKey: "your-service-token",
});

const response = await model.chatComplete(messages);
```

**Example - JSON Mode:**

```typescript
// Note: JSON mode support depends on endpoint implementation
const model = AIFactory.createLanguage("openai-compatible", "your-model", {
  baseUrl: "http://localhost:1234/v1",
  structured: { type: "json" },
});

const messages = [
  { role: "user", content: "List three programming languages as JSON" },
];

const response = await model.chatComplete(messages);
```

### Embeddings

**Common Models (via LM Studio/LocalAI):**
- nomic-embed-text (768 dimensions)
- all-MiniLM-L6-v2 (384 dimensions)
- e5-large-v2 (1024 dimensions)
- bge-large-en-v1.5 (1024 dimensions)

**Configuration:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

const embedder = AIFactory.createEmbedding("openai-compatible", "nomic-embed-text", {
  baseUrl: "http://localhost:1234/v1",
  apiKey: "not-required",                          // Often not needed
  timeout: 120,                                    // Seconds
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,  // Task optimization via prefixes
});
```

**Example - Basic Embeddings:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create embedding model
const embedder = AIFactory.createEmbedding("openai-compatible", "nomic-embed-text", {
  baseUrl: "http://localhost:1234/v1",
});

// Generate embeddings (returns number[][])
const texts = ["Hello, world!", "Local embeddings are great"];
const embeddings = await embedder.embed(texts);

// Access embeddings
embeddings.forEach((embedding, i) => {
  console.log(`Text ${i}: ${embedding.length} dimensions`);
});
```

**Example - Large Batch Processing:**

```typescript
// Increase timeout for large batches
const embedder = AIFactory.createEmbedding("openai-compatible", "nomic-embed-text", {
  baseUrl: "http://localhost:1234/v1",
  timeout: 300, // 5 minutes for large batches
});

// Process many documents
const largeBatch = Array.from({ length: 1000 }, (_, i) => `Document ${i}`);
const embeddings = await embedder.embed(largeBatch);
```

**Example - Task-Optimized:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Query embeddings
const queryModel = AIFactory.createEmbedding("openai-compatible", "nomic-embed-text", {
  baseUrl: "http://localhost:1234/v1",
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});

// Document embeddings
const docModel = AIFactory.createEmbedding("openai-compatible", "nomic-embed-text", {
  baseUrl: "http://localhost:1234/v1",
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});
```

### Speech-to-Text

**Supported Implementations:**
- [Speaches](https://github.com/speaches-ai/speaches/) - faster-whisper models
- Custom faster-whisper deployments
- OpenAI Whisper servers
- Custom STT endpoints

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const transcriber = AIFactory.createSpeechToText(
  "openai-compatible",
  "faster-whisper-large-v3",
  {
    baseUrl: "http://localhost:8000",
    apiKey: "your-api-key", // Optional
    timeout: 600,           // 10 minutes for large files
  },
);
```

**Example - Basic Transcription:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create STT model
const stt = AIFactory.createSpeechToText("openai-compatible", "faster-whisper-large-v3", {
  baseUrl: "http://localhost:8000",
});

// Transcribe audio
const response = await stt.transcribe("meeting.mp3");
console.log(response.text);
```

**Example - With Language and Context:**

```typescript
// Improve accuracy with language and context
const response = await stt.transcribe("podcast.wav", {
  language: "en",
  prompt: "This is a technical discussion about AI and machine learning",
});
console.log(`Transcription: ${response.text}`);
console.log(`Language: ${response.language}`);
```

**Example - Batch Transcription:**

```typescript
const stt = AIFactory.createSpeechToText("openai-compatible", "faster-whisper-large-v3", {
  baseUrl: "http://localhost:8000",
});

const files = ["audio1.mp3", "audio2.wav", "audio3.m4a"];
for (const audioFile of files) {
  const response = await stt.transcribe(audioFile);
  console.log(`${audioFile}: ${response.text.slice(0, 100)}...`);
}
```

### Text-to-Speech

**Supported Implementations:**
- [Speaches](https://github.com/speaches-ai/speaches/) - Piper, Kokoro models
- [Shabdabhav](https://github.com/Hardik94/shabdabhav) - Piper and Parler models
- Custom Piper-TTS deployments
- Custom TTS endpoints

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const speaker = AIFactory.createTextToSpeech("openai-compatible", "piper-tts", {
  baseUrl: "http://localhost:8000", // Required
  apiKey: "your-api-key",           // Optional
});
```

**Example - Basic TTS:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create TTS model
const tts = AIFactory.createTextToSpeech(
  "openai-compatible",
  "speaches-ai/Kokoro-82M-v1.0-ONNX",
  { baseUrl: "http://localhost:8000" },
);

// Generate speech
const response = await tts.generateSpeech(
  "Hello from OpenAI-compatible TTS!",
  "af_heart", // Use voice supported by your endpoint
  { outputFile: "output.mp3" },
);

console.log(`Generated ${response.audioData.length} bytes of audio`);
```

**Example - Custom Parameters:**

```typescript
// Pass additional parameters supported by your endpoint
const response = await tts.generateSpeech(
  "Custom speech generation",
  "en_US-amy-medium",
  {
    speed: 1.2,             // Custom parameter
    responseFormat: "wav",  // Audio format: mp3, opus, aac, flac, wav, pcm
    quality: "high",        // Custom parameter
  },
);
```

## Advanced Features

### Sending Provider-Specific Extras

Some OpenAI-compatible servers (vLLM, llama.cpp, text-generation-webui, etc.) accept request body fields that are not part of the OpenAI spec, such as `top_k`, `min_p`, `repetition_penalty`, or `guided_json` for structured generation. You can pass these via `extraBody`. The keys inside `extraBody` are sent to the server verbatim.

**Instance-level extras** — applied to every request made by this model instance:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("openai-compatible", "meta-llama/Llama-3-70b", {
  baseUrl: "http://localhost:8000/v1",
  extraBody: { top_k: 40, repetition_penalty: 1.1 },
});

const response = await model.chatComplete(messages); // top_k and repetition_penalty included
```

**Per-call extras** — applied only to that specific call, passed in the options object:

```typescript
// Use guided_json for structured output via vLLM
const schema = { type: "object", properties: { name: { type: "string" } } };
const response = await model.chatComplete(messages, {
  extraBody: { guided_json: schema },
});
```

**Merge semantics** — when both instance-level and per-call extras are provided, they are shallow-merged with the per-call value winning on key collision:

```typescript
const model = AIFactory.createLanguage("openai-compatible", "my-model", {
  baseUrl: "http://localhost:8000/v1",
  extraBody: { top_k: 40 }, // default for all calls
});

// This call uses top_k=99 (per-call overrides) and guided_json from per-call
const response = await model.chatComplete(messages, {
  extraBody: { top_k: 99, guided_json: schema },
});
```

Passing `extraBody: undefined` or `extraBody: {}` at call time leaves the instance-level extras unchanged.

**Reserved keys** — a small set of keys is stripped from `extraBody` before merging into the payload, because Esperanto already manages them via the dedicated API surface and allowing an override would desync the request from the response-handling logic:

- `stream` — streaming is selected by calling `chatCompleteStream` instead of `chatComplete`; the response-parsing branch is chosen from the method you call, so flipping the wire value via `extraBody` would mismatch parsing.
- `tools`, `tool_choice`, `parallel_tool_calls` — controlled by the `tools` / `toolChoice` / `parallelToolCalls` options; the tool-call validator (`validateToolCalls: true`) checks responses against the resolved tool set, so overriding via `extraBody` would validate against the wrong schema.

If you pass any of these inside `extraBody`, they are dropped. Use the dedicated options instead.

### Multi-Endpoint Configuration

Use different endpoints for different capabilities:

```bash
# Set up environment for multiple endpoints
export OPENAI_COMPATIBLE_BASE_URL_LLM="http://localhost:1234/v1"
export OPENAI_COMPATIBLE_BASE_URL_EMBEDDING="http://localhost:8080/v1"
export OPENAI_COMPATIBLE_BASE_URL_STT="http://192.168.1.100:9000"
export OPENAI_COMPATIBLE_BASE_URL_TTS="http://192.168.1.100:7000"
```

```typescript
// Each capability automatically uses its specific endpoint
const llm = AIFactory.createLanguage("openai-compatible", "llama-3");
const embedder = AIFactory.createEmbedding("openai-compatible", "nomic-embed");
const stt = AIFactory.createSpeechToText("openai-compatible", "whisper");
const tts = AIFactory.createTextToSpeech("openai-compatible", "piper");
```

### Model Discovery

Some endpoints support listing available models:

```typescript
// If endpoint supports /v1/models
const model = AIFactory.createLanguage("openai-compatible", "any-model", {
  baseUrl: "http://localhost:1234/v1",
});

const models = await model.listModels();
for (const m of models) {
  console.log(m.id);
}
```

### Graceful Degradation

The provider handles varying feature support:

```typescript
try {
  // Attempt JSON mode
  const model = AIFactory.createLanguage("openai-compatible", "model-name", {
    baseUrl: "http://localhost:1234/v1",
    structured: { type: "json" },
  });
  const response = await model.chatComplete(messages);
} catch (error) {
  // Falls back gracefully if not supported
  console.log(`JSON mode not supported: ${error}`);
}
```

## Troubleshooting

### Common Errors

**Connection Error:**
```
Error: Failed to connect to endpoint
```
**Solution:**
1. Ensure your endpoint is running and accessible
2. Verify the base URL is correct (include `/v1` if required)
3. Check firewall/network settings

**Authentication Error:**
```
Error: Unauthorized
```
**Solution:**
1. Check if your endpoint requires an API key
2. Verify the API key is correct
3. Some local endpoints don't require authentication - try removing the apiKey

**Model Not Found:**
```
Error: Model 'xxx' not found
```
**Solution:**
1. Verify your model name matches what's loaded in your endpoint
2. Check the endpoint's model list (if available)
3. For LM Studio: ensure the model is loaded in the GUI

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase timeout for large requests:
```typescript
const model = AIFactory.createLanguage("openai-compatible", "your-model", {
  baseUrl: "http://localhost:1234/v1",
  timeout: 600, // 10 minutes (seconds)
});
```

### LM Studio Setup

1. Download and install [LM Studio](https://lmstudio.ai/)
2. Download a model from the "Discover" tab
3. Load the model in the "Chat" tab
4. Click the "Local Server" tab and start the server
5. Use base URL: `http://localhost:1234/v1`

**LM Studio Example:**
```typescript
const model = AIFactory.createLanguage(
  "openai-compatible",
  "lmstudio-community/Meta-Llama-3.1-8B-Instruct-GGUF",
  {
    baseUrl: "http://localhost:1234/v1",
    apiKey: "not-required",
  },
);
```

### Endpoint Compatibility

**Required Endpoints:**
- **LLM**: `POST /v1/chat/completions`
- **Embedding**: `POST /v1/embeddings`
- **STT**: `POST /audio/transcriptions`
- **TTS**: `POST /audio/speech`

**Optional Endpoints:**
- `GET /v1/models` - List available models
- `GET /audio/voices` - List available voices (TTS)

## Use Cases

### When to Choose OpenAI-Compatible

**Perfect for:**
- Privacy-sensitive applications (local processing)
- Local/on-premise deployments
- Custom or specialized models
- Cost optimization with high volume
- Development and testing environments
- Air-gapped/offline environments
- Integration with existing local infrastructure

**Consider alternatives if:**
- Want zero-setup cloud solution
- Need guaranteed enterprise SLA
- Prefer not to manage infrastructure
- Want cutting-edge cloud features immediately

### Deployment Scenarios

**1. Local Development:**
```typescript
// LM Studio for easy local testing
const model = AIFactory.createLanguage("openai-compatible", "local-model", {
  baseUrl: "http://localhost:1234/v1",
});
```

**2. Production Self-Hosted:**
```typescript
// vLLM for high-performance production
const model = AIFactory.createLanguage("openai-compatible", "production-model", {
  baseUrl: "https://llm.yourcompany.com/v1",
  apiKey: "your-service-token",
});
```

**3. Edge Computing:**
```typescript
// Local inference on edge devices
const model = AIFactory.createLanguage("openai-compatible", "edge-model", {
  baseUrl: "http://edge-device.local:8000/v1",
});
```

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [Embeddings Guide](../capabilities/embedding.md)
- [Speech-to-Text Guide](../capabilities/speech-to-text.md)
- [Text-to-Speech Guide](../capabilities/text-to-speech.md)
- [Ollama Provider](./ollama.md)
- [OpenAI Provider](./openai.md)
