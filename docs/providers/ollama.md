# Ollama

## Overview

Ollama enables local deployment of various open-source language models and embeddings with a simple API interface. It provides privacy-focused, self-hosted AI capabilities without cloud dependencies.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | Llama, Mistral, Qwen, Phi, and many more |
| Embeddings | ✅ | nomic-embed-text, mxbai-embed-large, etc. |
| Reranking | ❌ | Not available |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ❌ | Not available |

**Official Documentation:** https://ollama.ai

## Prerequisites

### Installation Requirements
1. Download and install Ollama from https://ollama.ai
2. Start the Ollama service (runs on `http://localhost:11434` by default)

### Getting Started with Ollama
```bash
# Install Ollama (macOS/Linux)
curl -fsSL https://ollama.ai/install.sh | sh

# Pull a language model
ollama pull llama3.1

# Pull an embedding model
ollama pull nomic-embed-text

# List installed models
ollama list
```

## Environment Variables

```bash
# Ollama base URL (optional, defaults to http://localhost:11434)
OLLAMA_BASE_URL="http://localhost:11434"
```

**Variable Priority:**
1. Direct parameter in code (`baseUrl: "..."`)
2. Environment variable (`OLLAMA_BASE_URL`)
3. Default value (`http://localhost:11434`)

## Quick Start

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Language model
const model = AIFactory.createLanguage("ollama", "llama3.1");

// Embedding model
const embedder = AIFactory.createEmbedding("ollama", "nomic-embed-text");
```

> **Note:** All model methods in @lfnovo/esperanto are async — there is no sync/async split like in the Python library.

## Capabilities

### Language Models (LLM)

**Popular Models:**

| Model Family | Example Models | Size Range | Best For |
|--------------|---------------|------------|----------|
| **Llama** | llama3.1, llama3.2, llama2 | 1B - 405B | General purpose, instruction following |
| **Mistral** | mistral, mistral-nemo, mixtral | 7B - 8x7B | Fast, efficient reasoning |
| **Qwen** | qwen2.5, qwen2.5-coder | 0.5B - 72B | Coding, multilingual tasks |
| **Phi** | phi3, phi3.5 | 3.8B - 14B | Efficient, mobile deployment |
| **Gemma** | gemma2, gemma | 2B - 27B | Google's open models |
| **Codellama** | codellama | 7B - 70B | Code generation |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("ollama", "llama3.1", {
  baseUrl: "http://localhost:11434", // Custom endpoint
  temperature: 0.7,                  // Randomness (0.0 - 1.0)
  maxTokens: 1000,                   // Max tokens to generate
  topP: 0.9,                         // Nucleus sampling
  keepAlive: "5m",                   // Keep model loaded
  numCtx: 32768,                     // Context window size (tokens)
});
```

**Context Window (`numCtx`):**

Esperanto uses a default context window of **8,192 tokens** for Ollama models. This default was chosen to work reliably on hardware with 8 GB VRAM — Ollama's built-in default of 2,048 tokens is too small for typical chat workloads, while a 128K default causes out-of-memory errors on common consumer GPUs. 8,192 strikes a balance that works out of the box on most hardware.

Override via config whenever you need more (or less) context:

```typescript
// Default — 8192 tokens, safe for 8 GB VRAM hardware
const defaultModel = AIFactory.createLanguage("ollama", "llama3.1");

// Increase for longer conversations or documents
const largerModel = AIFactory.createLanguage("ollama", "llama3.1", {
  numCtx: 32768,
});

// Use a very large context window if your hardware supports it
const hugeModel = AIFactory.createLanguage("ollama", "llama3.1", {
  numCtx: 131072, // 128K tokens — needs 24 GB+ VRAM
});
```

> **Note:** Larger context windows require more RAM/VRAM. Models like Llama 3.1 support up to 128K tokens, while some models (e.g., llama3-gradient) can go higher with sufficient hardware (64GB+ RAM/VRAM).

**Keep Alive (`keepAlive`):**

The `keepAlive` parameter controls how long Ollama keeps the model loaded in memory after a request. By default, Esperanto does **not** set this value, leaving it to Ollama's default behavior.

```typescript
// Keep model loaded for 10 minutes (faster subsequent calls)
const warmModel = AIFactory.createLanguage("ollama", "llama3.1", {
  keepAlive: "10m",
});

// Unload immediately after use (free memory)
const coldModel = AIFactory.createLanguage("ollama", "llama3.1", {
  keepAlive: "0",
});

// Keep loaded indefinitely
const pinnedModel = AIFactory.createLanguage("ollama", "llama3.1", {
  keepAlive: "-1",
});
```

> **Tip:** Use `keepAlive: "0"` when running batch jobs to free memory between requests, or use longer durations like `"30m"` for interactive applications where low latency matters.

**Example - Basic Chat:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create Ollama model
const model = AIFactory.createLanguage("ollama", "llama3.1");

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

**Example - Code Generation:**

```typescript
// Use code-specialized model
const codeModel = AIFactory.createLanguage("ollama", "qwen2.5-coder");

const messages = [{
  role: "user",
  content: "Write a TypeScript function to calculate factorial",
}];

const response = await codeModel.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Remote Ollama Server:**

```typescript
// Connect to Ollama running on another machine
const model = AIFactory.createLanguage("ollama", "llama3.1", {
  baseUrl: "http://192.168.1.100:11434",
});

const response = await model.chatComplete(messages);
```

### Embeddings

**Available Models:**

```bash
# Popular embedding models
ollama pull nomic-embed-text     # 274MB, good quality
ollama pull mxbai-embed-large    # 669MB, high quality
ollama pull snowflake-arctic-embed  # 669MB, enterprise-grade
ollama pull all-minilm           # Small, fast
```

| Model | Size | Dimensions | Best For |
|-------|------|------------|----------|
| **nomic-embed-text** | 274MB | 768 | General purpose, efficient |
| **mxbai-embed-large** | 669MB | 1024 | High quality embeddings |
| **snowflake-arctic-embed** | 669MB | 1024 | Enterprise applications |
| **all-minilm** | 133MB | 384 | Fast, lightweight |

**Configuration:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

const embedder = AIFactory.createEmbedding("ollama", "nomic-embed-text", {
  baseUrl: "http://localhost:11434",                // Custom endpoint
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,   // Task optimization via prefixes
});
```

**Example - Basic Embeddings:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create embedding model
const embedder = AIFactory.createEmbedding("ollama", "nomic-embed-text");

// Generate embeddings — embed() returns number[][]
const texts = ["Hello, world!", "Another document", "More text"];
const embeddings = await embedder.embed(texts);

// Access embeddings
embeddings.forEach((embedding, i) => {
  console.log(`Text ${i}: ${embedding.length} dimensions`);
});
```

**Example - Task-Optimized Embeddings:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Optimize for queries
const queryModel = AIFactory.createEmbedding("ollama", "nomic-embed-text", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});

// Optimize for documents
const docModel = AIFactory.createEmbedding("ollama", "nomic-embed-text", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

// Generate embeddings
const query = await queryModel.embed(["search query"]);
const docs = await docModel.embed(["doc 1", "doc 2"]);
```

## Advanced Features

### Model Management

**List Available Models:**
```bash
# Via Ollama CLI
ollama list

# Via Ollama API
curl http://localhost:11434/api/tags
```

**Pull New Models:**
```bash
# Download a specific model
ollama pull llama3.1

# Download specific version
ollama pull llama3.1:13b

# Download specific quantization
ollama pull llama3.1:70b-q4_K_M
```

**Remove Models:**
```bash
ollama rm llama3.1
```

### Model Variants and Quantization

Ollama supports different quantization levels (Q4, Q5, Q6, Q8) that trade off model size vs quality:

```bash
# Smallest, fastest (lower quality)
ollama pull llama3.1:q4_K_M

# Balanced
ollama pull llama3.1:q5_K_M

# Higher quality (larger size)
ollama pull llama3.1:q8_0
```

### Custom Base URL

Connect to Ollama running on a different machine or port:

```typescript
// Remote server
const remoteModel = AIFactory.createLanguage("ollama", "llama3.1", {
  baseUrl: "http://192.168.1.100:11434",
});

// Custom port
const customPortModel = AIFactory.createLanguage("ollama", "llama3.1", {
  baseUrl: "http://localhost:8080",
});
```

### Performance Optimization

**Keep Model Loaded:**
```typescript
// Keep model in memory for faster subsequent calls
const model = AIFactory.createLanguage("ollama", "llama3.1", {
  keepAlive: "30m", // Keep for 30 minutes
});
```

**Unload Model:**
```typescript
// Free memory immediately after use
const model = AIFactory.createLanguage("ollama", "llama3.1", {
  keepAlive: "0",
});
```

## Troubleshooting

### Common Errors

**Connection Error:**
```
Error: Failed to connect to Ollama
```
**Solution:**
1. Ensure Ollama is running: `ollama serve`
2. Check the base URL is correct
3. Verify the port is accessible

**Model Not Found:**
```
Error: Model 'llama3.1' not found
```
**Solution:** Pull the model first:
```bash
ollama pull llama3.1
```

**Out of Memory:**
```
Error: Out of memory
```
**Solution:**
1. Use a smaller model variant (e.g., `llama3.1:7b` instead of `llama3.1:70b`)
2. Use quantized models (q4_K_M is most memory-efficient)
3. Close other applications to free RAM
4. Unload models after use with `keepAlive: "0"`
5. Reduce context window size with `numCtx: 8192`

**Model Ignores Context / Wrong Answers:**
```
Issue: Model gives generic answers ignoring provided context
```
**Solution:**
This usually means the context window is too small and your input is being truncated. Esperanto defaults to 8,192 tokens. If your conversation or document is longer, increase `numCtx`:
```typescript
const model = AIFactory.createLanguage("ollama", "llama3.1", {
  numCtx: 32768, // Increase context window
});
```

**Slow Performance:**
**Solution:**
1. Use quantized models (Q4, Q5) for faster inference
2. Use smaller model variants
3. Enable GPU acceleration if available
4. Keep models loaded with `keepAlive` for repeated calls

### System Requirements

**Minimum Requirements:**
- 8GB RAM for 7B models
- 16GB RAM for 13B models
- 32GB+ RAM for 70B+ models

**GPU Acceleration:**
- NVIDIA GPU with CUDA support (recommended)
- Apple Silicon (M1/M2/M3) - automatic Metal acceleration
- AMD ROCm support (Linux)

### Checking Ollama Status

```bash
# Check if Ollama is running
curl http://localhost:11434/api/tags

# View logs
ollama logs

# Check GPU usage
nvidia-smi  # For NVIDIA GPUs
```

## Use Cases

### When to Choose Ollama

**Perfect for:**
- Privacy-sensitive applications (100% local)
- Offline/air-gapped environments
- Development and testing
- Learning and experimentation
- Cost optimization (no API fees)
- Full control over model versions
- Custom model fine-tuning

**Consider alternatives if:**
- Need guaranteed enterprise SLA
- Want latest cutting-edge models immediately
- Limited local compute resources
- Require 24/7 availability without managing infrastructure

### Model Selection Guide

**For General Chat:**
- llama3.1 (7B or 13B) - Balanced performance
- mistral (7B) - Fast, efficient
- phi3.5 - Mobile/edge deployment

**For Coding:**
- qwen2.5-coder - Best code generation
- codellama - Strong code understanding
- deepseek-coder - Competitive alternative

**For Embeddings:**
- nomic-embed-text - General purpose (recommended)
- mxbai-embed-large - Higher quality
- all-minilm - Fast, lightweight

**For Multilingual:**
- qwen2.5 - Excellent multilingual support
- llama3.1 - Good multilingual capabilities

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [Embeddings Guide](../capabilities/embedding.md)
- [OpenAI-Compatible Provider](./openai-compatible.md)
- [Differences from the Python library](../python-differences.md)
