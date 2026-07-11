# Mistral

## Overview

Mistral AI provides high-performance language models and embeddings with a focus on efficiency, multilingual capabilities, and European data residency. Their models are known for excellent performance-to-cost ratios.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | Mistral Large, Small, Codestral, etc. |
| Embeddings | ✅ | mistral-embed |
| Reranking | ❌ | Not available |
| Speech-to-Text | ✅ | Voxtral models — see [mistral_stt.md](./mistral_stt.md) |
| Text-to-Speech | ✅ | Voxtral TTS — see [mistral_tts.md](./mistral_tts.md) |

**Official Documentation:** https://docs.mistral.ai

## Prerequisites

### Account Requirements
- Mistral AI account (sign up at https://console.mistral.ai)
- API key with credits or billing enabled

### Getting API Keys
1. Visit https://console.mistral.ai/api-keys
2. Click "Create new key"
3. Copy and store the key securely

## Environment Variables

```bash
# Mistral API key (required)
MISTRAL_API_KEY="..."
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`MISTRAL_API_KEY`)

## Quick Start

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Language model
const model = AIFactory.createLanguage("mistral", "mistral-large-latest");

// Embedding model
const embedder = AIFactory.createEmbedding("mistral", "mistral-embed");
```

> **Note:** All model methods in @lfnovo/esperanto are async — there is no sync/async split like in the Python library.

## Capabilities

### Language Models (LLM)

**Available Models:**

| Model | Context Window | Best For |
|-------|----------------|----------|
| **mistral-large-latest** | 128K tokens | Most capable, complex reasoning |
| **mistral-small-latest** | 32K tokens | Fast, cost-effective |
| **codestral-latest** | 32K tokens | Code generation and understanding |
| **mistral-nemo** | 128K tokens | Balanced performance |
| **pixtral-12b-latest** | 128K tokens | Multimodal (text + images) |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("mistral", "mistral-large-latest", {
  temperature: 0.7,             // Randomness (0.0 - 1.0)
  maxTokens: 1000,              // Maximum response length
  topP: 0.9,                    // Nucleus sampling
  structured: { type: "json" }, // JSON mode
  timeout: 60,                  // Request timeout in seconds
});
```

**Example - Basic Chat:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create Mistral model
const model = AIFactory.createLanguage("mistral", "mistral-large-latest");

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
// Enable JSON output
const model = AIFactory.createLanguage("mistral", "mistral-large-latest", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "List three European capitals as JSON with country and capital",
}];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
// Response will be valid JSON
```

**Example - Code Generation:**

```typescript
// Use Codestral for code tasks
const codeModel = AIFactory.createLanguage("mistral", "codestral-latest");

const messages = [{
  role: "user",
  content: "Write a TypeScript function to calculate Fibonacci numbers",
}];

const response = await codeModel.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Multilingual:**

```typescript
// Mistral models excel at multilingual tasks
const model = AIFactory.createLanguage("mistral", "mistral-large-latest");

const messages = [
  { role: "user", content: "Explain quantum computing in French" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Temperature Control:**

```typescript
// More creative (higher temperature)
const creativeModel = AIFactory.createLanguage("mistral", "mistral-large-latest", {
  temperature: 1.0,
  maxTokens: 1024,
});

// More focused (lower temperature)
const focusedModel = AIFactory.createLanguage("mistral", "mistral-large-latest", {
  temperature: 0.2,
  maxTokens: 1024,
});
```

**Example - Multi-turn Conversation:**

```typescript
// Build conversation history
const messages = [
  { role: "user", content: "What is Rust programming language?" },
  { role: "assistant", content: "Rust is a systems programming language..." },
  { role: "user", content: "How does it compare to C++?" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

### Embeddings

**Available Models:**
- **mistral-embed** - High-quality embeddings (1024 dimensions)

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const embedder = AIFactory.createEmbedding("mistral", "mistral-embed", {
  timeout: 60, // Request timeout in seconds
});
```

**Example - Basic Embeddings:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create embedding model
const embedder = AIFactory.createEmbedding("mistral", "mistral-embed");

// Generate embeddings
const texts = ["Hello, world!", "Mistral embeddings are great"];
const embeddings = await embedder.embed(texts);

// Access embeddings — embed() returns number[][]
embeddings.forEach((embedding, i) => {
  console.log(`Text ${i}: ${embedding.length} dimensions`);
  console.log(`First 5 values: ${embedding.slice(0, 5)}`);
});
```

**Example - Batch Processing:**

```typescript
// Process many documents
const documents = Array.from({ length: 100 }, (_, i) => `Document ${i} content here`);

const embeddings = await embedder.embed(documents);

console.log(`Generated ${embeddings.length} embeddings`);
```

**Example - Semantic Search:**

```typescript
// Create embeddings for search
const embedder = AIFactory.createEmbedding("mistral", "mistral-embed");

// Embed documents
const documents = [
  "Paris is the capital of France",
  "Berlin is the capital of Germany",
  "Rome is the capital of Italy",
];
const docEmbeddings = await embedder.embed(documents);

// Embed query
const query = "What is the capital of France?";
const queryEmbedding = await embedder.embed([query]);

// Use embeddings for similarity search (with your vector DB)
```

## Advanced Features

### JSON Mode

Mistral supports structured JSON output:

```typescript
const model = AIFactory.createLanguage("mistral", "mistral-large-latest", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "Create a JSON object with user information",
}];

const response = await model.chatComplete(messages);
// Response will be valid JSON
```

### Timeout Configuration

Customize request timeouts:

```typescript
// Extended timeout for complex tasks
const patientModel = AIFactory.createLanguage("mistral", "mistral-large-latest", {
  timeout: 120,
  maxTokens: 4096,
});

// Quick timeout for simple queries
const quickModel = AIFactory.createLanguage("mistral", "mistral-small-latest", {
  timeout: 30,
});
```

## Model Selection Guide

### Mistral Large (Recommended for Quality)
**Best for:** Complex reasoning, analysis, high-quality outputs
- Most capable Mistral model
- Excellent reasoning and analysis
- Strong multilingual performance
- 128K token context window
- Best for production use cases

```typescript
const model = AIFactory.createLanguage("mistral", "mistral-large-latest");
```

### Mistral Small (Recommended for Speed)
**Best for:** Fast responses, cost optimization
- Fast inference
- Cost-effective
- Good for simple tasks
- 32K token context window
- Ideal for high-volume applications

```typescript
const model = AIFactory.createLanguage("mistral", "mistral-small-latest");
```

### Codestral (Best for Code)
**Best for:** Code generation, code understanding
- Optimized for code tasks
- Supports multiple programming languages
- Fast code generation
- 32K token context window
- Best for developer tools

```typescript
const model = AIFactory.createLanguage("mistral", "codestral-latest");
```

### Mistral Nemo
**Best for:** Balanced performance
- Good balance of speed and quality
- 128K token context window
- Multilingual capabilities
- Moderate cost

```typescript
const model = AIFactory.createLanguage("mistral", "mistral-nemo");
```

## Performance Characteristics

### Context Windows
- **Large**: 128K tokens (~96,000 words)
- **Small**: 32K tokens (~24,000 words)
- **Codestral**: 32K tokens
- **Nemo**: 128K tokens

### Multilingual Support
Mistral models excel at:
- French (native language)
- English
- German
- Spanish
- Italian
- Portuguese
- And many more European languages

### Response Speed
- **Small**: Fastest (1-2 seconds)
- **Nemo**: Fast (2-3 seconds)
- **Large**: Moderate (2-4 seconds)
- **Codestral**: Fast for code (1-3 seconds)

## Use Cases

### When to Choose Mistral

**Perfect for:**
- European data residency requirements
- Multilingual applications (especially European languages)
- French language content
- Cost-effective production deployments
- Code generation and analysis
- Balanced performance and cost

**Consider alternatives if:**
- Need strongest possible reasoning (use Claude or GPT-4)
- Primary language is not European
- Need embeddings with task optimization (use Jina or OpenAI)

### Common Applications

**1. Multilingual Customer Support:**
```typescript
const model = AIFactory.createLanguage("mistral", "mistral-large-latest");

// Handles French, German, Spanish, etc.
const messages = [{ role: "user", content: "Comment puis-je vous aider?" }];
```

**2. Code Generation:**
```typescript
const codeModel = AIFactory.createLanguage("mistral", "codestral-latest");

// Generate code in multiple languages
const messages = [{ role: "user", content: "Write a REST API in TypeScript" }];
```

**3. Content Analysis:**
```typescript
const model = AIFactory.createLanguage("mistral", "mistral-large-latest");

// Analyze multilingual content
const messages = [{ role: "user", content: "Analyze this European market report..." }];
```

**4. Document Embeddings:**
```typescript
const embedder = AIFactory.createEmbedding("mistral", "mistral-embed");

// Create semantic search for multilingual docs
const docs = ["English doc", "Document français", "Documento español"];
const embeddings = await embedder.embed(docs);
```

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key at https://console.mistral.ai/api-keys

**Rate Limit Error:**
```
Error: Rate limit exceeded
```
**Solution:** Implement retry logic with exponential backoff or upgrade plan

**Context Length Exceeded:**
```
Error: Prompt too long
```
**Solution:**
- Use Mistral Large or Nemo for longer contexts (128K)
- Reduce message history
- Summarize earlier messages

**Model Not Available:**
```
Error: Model not found
```
**Solution:** Check model name - use "mistral-large-latest" not "mistral-large"

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase timeout:
```typescript
const model = AIFactory.createLanguage("mistral", "mistral-large-latest", {
  timeout: 120,
  maxTokens: 1024,
});
```

### Best Practices

1. **Use Latest Versions:** Always use "-latest" suffix for newest models

2. **Choose Appropriate Model:**
   - Large for quality
   - Small for speed
   - Codestral for code
   - Nemo for balance

3. **Leverage Multilingual:** Mistral excels at European languages

4. **Temperature Settings:**
   - 0.2-0.5 for factual tasks
   - 0.7-0.9 for creative tasks

5. **Streaming:** Use streaming for better UX with longer responses

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [Embeddings Guide](../capabilities/embedding.md)
- [Mistral Speech-to-Text](./mistral_stt.md)
- [Mistral Text-to-Speech](./mistral_tts.md)
- [OpenAI Provider](./openai.md)
- [Anthropic Provider](./anthropic.md)
- [Google Provider](./google.md)
