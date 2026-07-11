# Quick Start Guide

Get started with Esperanto in 5 minutes! This guide walks you through installation, setup, and your first AI interactions.

## Installation

Install Esperanto with your package manager of choice:

```bash
bun add @lfnovo/esperanto
# or
npm install @lfnovo/esperanto
```

That's it — Esperanto has **zero runtime dependencies**. There are no optional extras to install; every provider works over plain `fetch`. It runs on Bun >= 1.0 and Node >= 18 (ESM only).

## Your First LLM Call

### 1. Get an API Key

For this quickstart, we'll use OpenAI. Get your API key from [platform.openai.com/api-keys](https://platform.openai.com/api-keys).

Other providers work similarly - see [Provider Comparison](./providers/README.md) to choose.

### 2. Set Environment Variable

```bash
export OPENAI_API_KEY="your-api-key-here"
```

Or create a `.env` file:

```bash
# .env
OPENAI_API_KEY=your-api-key-here
```

Bun loads `.env` automatically; on Node run your script with `node --env-file=.env`.

### 3. Generate Text

All Esperanto model methods are async — there is no separate sync API. Top-level `await` works out of the box on Bun and Node ESM.

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create a language model
const model = AIFactory.createLanguage("openai", "gpt-4");

// Have a conversation
const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "What is Esperanto?" },
];

const response = await model.chatComplete(messages);
console.log(response.content);
```

**Output:**
```
Esperanto is an international auxiliary language created in the late 19th century by L. L. Zamenhof...
```

🎉 **Congratulations!** You just made your first AI call with Esperanto.

## More Examples

### Text Embeddings

Convert text to vectors for semantic search:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create an embedding model
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");

// Generate embeddings
const texts = [
  "Esperanto is a universal AI interface",
  "TypeScript is a programming language",
];

const vectors = await embedder.embed(texts); // number[][]

console.log(`Generated ${vectors.length} vectors`);
console.log(`Vector dimension: ${vectors[0].length}`);
```

### Speech-to-Text

Transcribe audio files:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create a transcriber
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1");

// Transcribe audio
const transcript = await transcriber.transcribe("meeting_recording.mp3");
console.log(transcript.text);
```

### Text-to-Speech

Generate natural-sounding audio:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create a TTS model
const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

// Generate speech and save to file
await speaker.generateSpeech(
  "Hello! This is Esperanto text to speech.",
  "nova",
  { outputFile: "output.mp3" }
);
```

### Reranking

Improve search relevance:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create a reranker
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");

// Rerank documents
const query = "What is machine learning?";
const documents = [
  "Machine learning is a subset of artificial intelligence",
  "The weather is nice today",
  "Python is used in ML development",
];

const response = await reranker.rerank(query, documents, 2);

for (const result of response.results) {
  console.log(`Score: ${result.relevanceScore.toFixed(4)} - ${result.document}`);
}
```

## Switching Providers

The beauty of Esperanto is that switching providers is as simple as changing two parameters:

```typescript
// OpenAI
let model = AIFactory.createLanguage("openai", "gpt-4");

// Switch to Anthropic
model = AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022");

// Switch to Google
model = AIFactory.createLanguage("google", "gemini-pro");

// Switch to local Ollama
model = AIFactory.createLanguage("ollama", "llama3.2");

// Everything else stays the same!
const messages = [{ role: "user", content: "Hello!" }];
const response = await model.chatComplete(messages);
```

No code changes needed - just provider name and model!

## Common Configurations

### Streaming Responses

Get responses token by token:

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4");

const messages = [{ role: "user", content: "Write a haiku about coding" }];

for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

### JSON Output

Request structured JSON responses:

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  structured: { type: "json" },
});

const messages = [
  { role: "user", content: "List three programming languages in JSON format" },
];

const response = await model.chatComplete(messages);
console.log(response.content); // Valid JSON string
```

### Temperature Control

Adjust creativity (0.0 = deterministic, 2.0 = very creative):

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  temperature: 0.3, // More focused
});

// Or per-request
const response = await model.chatComplete(messages, { temperature: 0.9 }); // More creative
```

### Concurrent Requests

All methods are async, so running requests concurrently is just `Promise.all`:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("openai", "gpt-4");

const [greeting, joke] = await Promise.all([
  model.chatComplete([{ role: "user", content: "Hello!" }]),
  model.chatComplete([{ role: "user", content: "Tell me a joke" }]),
]);

console.log(greeting.content);
console.log(joke.content);
```

## Multi-Capability Example

Use multiple AI capabilities together:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create models for different capabilities
const llm = AIFactory.createLanguage("openai", "gpt-4");
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");
const speaker = AIFactory.createTextToSpeech("openai", "tts-1");

// 1. Generate text with LLM
const messages = [{ role: "user", content: "Explain quantum computing in one sentence" }];
const explanation = (await llm.chatComplete(messages)).content;

// 2. Create embeddings for search
const texts = [explanation, "Quantum computers use qubits"];
const embeddings = await embedder.embed(texts);

// 3. Convert to speech
await speaker.generateSpeech(explanation, "nova", { outputFile: "explanation.mp3" });

console.log(`Generated explanation: ${explanation}`);
console.log(`Created ${embeddings.length} embeddings`);
console.log("Saved audio to explanation.mp3");
```

## Local Models (No API Costs!)

Use local models for privacy and zero API costs:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Local LLM with Ollama (requires ollama installed)
const llm = AIFactory.createLanguage("ollama", "llama3.2");

// Local embeddings with Ollama
const embedder = AIFactory.createEmbedding("ollama", "nomic-embed-text");

// Use exactly like cloud models!
const response = await llm.chatComplete([{ role: "user", content: "Hello!" }]);
```

Any OpenAI-compatible local server (LM Studio, vLLM, LocalAI, ...) also works via the `openai-compatible` provider. Note: unlike the Python library, the TS port has no in-process `transformers` provider — see [Python differences](./python-differences.md).

## RAG (Retrieval-Augmented Generation) Pipeline

Complete RAG in 20 lines:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Setup models
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");
const llm = AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022");

// Your knowledge base
const documents = [
  "Esperanto is a universal AI interface for TypeScript",
  "It supports a wide range of AI providers",
  "You can switch providers without changing code",
];

// User query
const query = "What is Esperanto?";

// Step 1: Embed and retrieve (simplified - normally you'd use a vector DB)
const docEmbeddings = await embedder.embed(documents);
const queryEmbedding = await embedder.embed([query]);
// ... compute similarity and get top candidates ...

// Step 2: Rerank for accuracy
const reranked = await reranker.rerank(query, documents, 2);
const context = reranked.results.map((r) => r.document).join("\n");

// Step 3: Generate answer with LLM
const messages = [
  { role: "user", content: `Context:\n${context}\n\nQuestion: ${query}` },
];
const answer = await llm.chatComplete(messages);

console.log(answer.content);
```

## Error Handling

Always handle potential errors:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

try {
  const model = AIFactory.createLanguage("openai", "gpt-4");
  const messages = [{ role: "user", content: "Hello!" }];
  const response = await model.chatComplete(messages);
  console.log(response.content);
} catch (error) {
  // Configuration errors (missing API key, invalid parameters)
  // and API errors (network, provider errors) both surface here
  console.error(`Error: ${error}`);
}
```

## Environment Setup Best Practices

Create a `.env` file for your API keys:

```bash
# .env
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
GOOGLE_API_KEY=...
GROQ_API_KEY=...

# Optional timeout overrides
ESPERANTO_LLM_TIMEOUT=90
ESPERANTO_EMBEDDING_TIMEOUT=120
```

Then load it:

- **Bun:** nothing to do - `.env` is loaded automatically.
- **Node:** run with the built-in flag:

```bash
node --env-file=.env app.js
```

## Next Steps

Now that you've got the basics, explore more:

### Learn Capabilities
- **[Language Models Guide](./capabilities/llm.md)** - Complete LLM documentation
- **[Embeddings Guide](./capabilities/embedding.md)** - Semantic search and vectors
- **[Reranking Guide](./capabilities/reranking.md)** - Improve search relevance
- **[Speech-to-Text Guide](./capabilities/speech-to-text.md)** - Audio transcription
- **[Text-to-Speech Guide](./capabilities/text-to-speech.md)** - Voice generation

### Choose Providers
- **[Provider Comparison](./providers/README.md)** - Compare all supported providers
- **[Provider Setup Guides](./providers/)** - Detailed setup for each provider

### Advanced Features
- **[Task-Aware Embeddings](./advanced/task-aware-embeddings.md)** - Optimize for specific tasks
- **[Timeout Configuration](./advanced/timeout-configuration.md)** - Control request timeouts
- **[Model Discovery](./advanced/model-discovery.md)** - Discover available models
- **[Python Differences](./python-differences.md)** - Differences from the Python library

### Configuration
- **[Configuration Guide](./configuration.md)** - Complete configuration reference

## Get Help

- **[Documentation Index](./README.md)** - All documentation
- **[GitHub Issues](https://github.com/lfnovo/esperanto-js/issues)** - Report bugs or ask questions
- **[Changelog](../CHANGELOG.md)** - Version history

---

**Questions?** Check the [Documentation Index](./README.md) or [Provider Comparison](./providers/README.md).
