# Jina

## Overview

Jina provides advanced embedding and reranking capabilities with native support for task optimization, late chunking, and output dimension control. Perfect for production RAG systems and search applications requiring cutting-edge performance.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ❌ | Not available |
| Embeddings | ✅ | Task-aware, late chunking, dimension control |
| Reranking | ✅ | Multilingual support (100+ languages) |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ❌ | Not available |

**Official Documentation:** https://jina.ai/embeddings / https://jina.ai/reranker

## Prerequisites

### Account Requirements
- Jina account (sign up at https://jina.ai)
- API key with credits

### Getting API Keys
1. Visit https://jina.ai/embeddings
2. Click "Get API Key" or sign in
3. Navigate to your account settings
4. Copy your API key

## Environment Variables

```bash
# Jina API key (required)
JINA_API_KEY="jina_..."
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`JINA_API_KEY`)

## Quick Start

All model methods in @lfnovo/esperanto are async — there is no separate sync/async API.

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Embedding model
const embedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3");

// Reranker model
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");
```

## Capabilities

### Embeddings

**Available Models:**

| Model | Dimensions | Context | Best For |
|-------|------------|---------|----------|
| **jina-embeddings-v3** | 1024 | 8192 | Production, multilingual (default) |
| **jina-embeddings-v4** | 1024 | 8192 | Latest, multimodal support |
| **jina-clip-v2** | 512 | N/A | Text + image embeddings |

**Configuration:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT, // Native API support
  lateChunking: true,                             // Native API support
  outputDimensions: 512,                          // Native API support
  truncateAtMaxLength: true,
  timeout: 60,
});
```

**Example - Basic Embeddings:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create embedding model
const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3");

// Generate embeddings (returns number[][])
const texts = ["Hello, world!", "Another text"];
const embeddings = await model.embed(texts);

// Access embeddings
embeddings.forEach((embedding, i) => {
  console.log(`Text ${i}: ${embedding.length} dimensions`);
});
```

**Example - Task-Optimized Embeddings (Native API):**

Jina has **native API support** for task types - not emulation!

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Optimize for search queries (native Jina API)
const queryModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});

// Optimize for document storage (native Jina API)
const documentModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

// Generate optimized embeddings
const queryEmbedding = await queryModel.embed(["search query"]);
const docEmbeddings = await documentModel.embed(["document 1", "document 2"]);
```

**Task Type Mappings (Native Jina API):**

```typescript
import { EmbeddingTaskType } from "@lfnovo/esperanto";

// These map directly to Jina API parameters
EmbeddingTaskType.RETRIEVAL_QUERY;    // → "retrieval.query"
EmbeddingTaskType.RETRIEVAL_DOCUMENT; // → "retrieval.passage"
EmbeddingTaskType.CLASSIFICATION;     // → "classification"
EmbeddingTaskType.CLUSTERING;         // → "separation"
EmbeddingTaskType.SIMILARITY;         // → "text-matching"
EmbeddingTaskType.CODE_RETRIEVAL;     // → "code.query"
```

**Example - Late Chunking (Native API):**

Perfect for long documents:

```typescript
// Native late chunking support in Jina API
const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  lateChunking: true,
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

// Handles documents > 8K tokens intelligently
const longDoc = "Very long document content...".repeat(1000);
const embeddings = await model.embed([longDoc]); // No information loss
```

**Example - Output Dimension Control (Native API):**

```typescript
// Reduce dimensions for faster search (native Jina API)
const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  outputDimensions: 512, // Reduce from 1024 to 512
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

const embeddings = await model.embed(["Text"]);
console.log(embeddings[0].length); // 512 dimensions
// Faster similarity search, lower storage costs
```

**Example - RAG Pipeline Optimization:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Create specialized models for RAG
const queryEmbedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
  outputDimensions: 512, // Faster search
});

const docEmbedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
  lateChunking: true,     // Handle long documents
  outputDimensions: 512,  // Match query dimensions
});

// Embed query
const query = "What is machine learning?";
const queryEmbedding = await queryEmbedder.embed([query]);

// Embed documents
const documents = ["Long document 1...", "Long document 2..."];
const docEmbeddings = await docEmbedder.embed(documents);
```

**Example - Multilingual Embeddings:**

```typescript
// Jina supports 100+ languages
const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3");

const texts = [
  "Hello, world!",       // English
  "Bonjour le monde!",   // French
  "Hola, mundo!",        // Spanish
  "こんにちは世界!",       // Japanese
  "مرحبا بالعالم",      // Arabic
  "Привет, мир!",        // Russian
];

const embeddings = await model.embed(texts);
console.log(`Generated ${embeddings.length} multilingual embeddings`);
```

**Example - Code Search:**

```typescript
// Optimize for code retrieval
const codeModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.CODE_RETRIEVAL,
});

const codeSnippets = [
  "def fibonacci(n): return n if n <= 1 else fibonacci(n-1) + fibonacci(n-2)",
  "class UserManager: def __init__(self): self.users = []",
  "async function fetchData() { return await fetch(url); }",
];

const embeddings = await codeModel.embed(codeSnippets);
```

### Reranking

**Available Models:**

| Model | Languages | Best For |
|-------|-----------|----------|
| **jina-reranker-v2-base-multilingual** | 100+ | Production, multilingual (default) |
| **jina-reranker-v1-base-en** | English | English-only, optimized |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual", {
  timeout: 30,
});
```

**Example - Basic Reranking:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create reranker
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");

const query = "What is machine learning?";
const documents = [
  "Machine learning is a subset of artificial intelligence.",
  "The weather forecast shows rain tomorrow.",
  "Python is a popular programming language for machine learning.",
  "Deep learning uses neural networks with multiple layers.",
  "Coffee is best served hot in the morning.",
];

// Rerank documents by relevance
const results = await reranker.rerank(query, documents, 3);

// Results sorted by relevance (highest first)
results.results.forEach((result, i) => {
  console.log(`${i + 1}. Score: ${result.relevanceScore.toFixed(3)}`);
  console.log(`   Document: ${result.document.slice(0, 60)}...\n`);
});
```

**Example - Multilingual Reranking:**

```typescript
// Use multilingual model for international queries
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");

// German query
const query = "Was ist maschinelles Lernen?";
const documents = [
  "Maschinelles Lernen ist ein Teilbereich der künstlichen Intelligenz.",
  "Das Wetter wird morgen regnerisch.",
  "Python ist eine beliebte Programmiersprache für maschinelles Lernen.",
];

const results = await reranker.rerank(query, documents);
console.log(`Top result: ${results.results[0].document}`);
```

**Example - English-Only Optimization:**

```typescript
// Use English-only model for better performance on English texts
const reranker = AIFactory.createReranker("jina", "jina-reranker-v1-base-en");

const query = "artificial intelligence applications";
const documents = [
  "AI is used in healthcare for diagnosis and treatment planning.",
  "The stock market fluctuates daily based on various factors.",
  "Machine learning algorithms power recommendation systems.",
  "Sports teams use data analytics to improve performance.",
  "Natural language processing enables chatbots and virtual assistants.",
];

const results = await reranker.rerank(query, documents, 3);
```

**Example - RAG System Integration:**

```typescript
// Complete RAG pipeline with Jina
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Step 1: Create embedder
const embedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
  outputDimensions: 512,
});

// Step 2: Create reranker
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");

// Step 3: Query process
const query = "How does photosynthesis work?";

// Initial retrieval (vector search)
const queryEmbedding = await embedder.embed([query]);
const initialDocs = await vectorSearch(queryEmbedding, 20); // Your vector DB

// Rerank for precision
const reranked = await reranker.rerank(query, initialDocs, 5);
const finalDocs = reranked.results.map((r) => r.document);

// Step 4: Use for generation
// Pass finalDocs to your LLM for answer generation
```

## Advanced Features

### Native Task Optimization

Jina embeddings have native API support for task types:

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// All these task types are sent directly to Jina's API
const taskConfigs: [string, string][] = [
  ["retrieval.query", EmbeddingTaskType.RETRIEVAL_QUERY],
  ["retrieval.passage", EmbeddingTaskType.RETRIEVAL_DOCUMENT],
  ["classification", EmbeddingTaskType.CLASSIFICATION],
  ["separation", EmbeddingTaskType.CLUSTERING],
  ["text-matching", EmbeddingTaskType.SIMILARITY],
  ["code.query", EmbeddingTaskType.CODE_RETRIEVAL],
];

for (const [jinaTask, esperantoTask] of taskConfigs) {
  const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
    taskType: esperantoTask,
  });
  // Jina API receives the appropriate task parameter
}
```

### Native Late Chunking

Jina's API natively supports late chunking:

```typescript
// No emulation - sent directly to Jina API
const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  lateChunking: true,
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

// Intelligently handles documents > 8K tokens
const documents = [
  "Very long document 1...".repeat(2000),
  "Very long document 2...".repeat(2000),
];

const embeddings = await model.embed(documents);
```

### Native Dimension Control

Jina API natively supports dimension reduction:

```typescript
// Dimension reduction without quality loss (native Jina)
const dimensions = [1024, 768, 512, 256];

for (const dim of dimensions) {
  const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
    outputDimensions: dim,
  });
  const embeddings = await model.embed(["Test text"]);
  console.log(`${dim} dimensions: ${embeddings[0].length} values`);
}
```

### Combined Advanced Features

```typescript
// Use all advanced features together
const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
  lateChunking: true,          // Handle long documents
  outputDimensions: 512,       // Optimize for speed
  truncateAtMaxLength: true,   // Graceful handling
});

// Process long documents with optimal settings
const longDocuments = ["Document 1...".repeat(1000), "Document 2...".repeat(1000)];
const embeddings = await model.embed(longDocuments);
```

### Timeout Configuration

Customize request timeouts (in seconds):

```typescript
// Embedding with custom timeout
const embedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  timeout: 120, // 2 minutes
});

// Reranker with custom timeout
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual", {
  timeout: 60, // 1 minute
});
```

## Performance Considerations

### Embedding Performance

**Throughput:**
- Fast API response times
- Batch processing supported
- Efficient for high-volume applications

**Quality:**
- State-of-the-art embedding quality
- 100+ language support
- Task-specific optimization

### Reranking Performance

**Speed:**
- Fast reranking inference
- Suitable for real-time applications
- Efficient batch processing

**Accuracy:**
- High-accuracy reranking
- Multilingual support (100+ languages)
- Production-ready quality

### Cost Optimization

```typescript
// Use output dimension control to reduce costs
const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  outputDimensions: 256, // Smaller dimensions
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

// Lower dimensions = faster processing = lower costs
// Test to find optimal dimension for your use case
```

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key is correct and has credits.

**Rate Limit Error:**
```
Error: Rate limit exceeded
```
**Solution:** Check your rate limits and consider upgrading your plan.

**Context Length Error:**
```
Error: Input too long
```
**Solution:** Enable late chunking: `{ lateChunking: true }`

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase timeout: `{ timeout: 120 }`

**Invalid Dimension:**
```
Error: Invalid output dimensions
```
**Solution:** Use supported dimensions (powers of 2, up to 1024).

### Best Practices

1. **Use Task Types:** Take advantage of native task optimization.

2. **Enable Late Chunking:** For documents that might exceed 8K tokens.

3. **Dimension Control:** Use lower dimensions for faster search when quality permits.

4. **Batch Processing:** Process multiple texts in batches for efficiency.

5. **Reranking Strategy:** Retrieve more documents (20-100), then rerank to top 3-10.

6. **Multilingual Support:** Use v2 reranker for multilingual, v1 for English-only.

7. **Monitor Usage:** Track your API usage and costs.

## Use Cases

### Production RAG Systems

```typescript
// High-performance RAG with native features
const queryEmbedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
  outputDimensions: 512,
});

const docEmbedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
  lateChunking: true,
  outputDimensions: 512,
});

const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");

// RAG pipeline: embed query → vector search → rerank → generate
```

### Multilingual Search Engine

```typescript
// Support 100+ languages
const embedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
  outputDimensions: 768,
});

const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");

// Handle queries in any language
// Automatically understand semantic meaning across languages
```

### Code Search Platform

```typescript
// Specialized for code search
const codeEmbedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.CODE_RETRIEVAL,
  outputDimensions: 512,
});

// Embed code repositories
const codeFiles = ["file1.py", "file2.js", "file3.go"];
const embeddings = await codeEmbedder.embed(codeFiles);

// Search with natural language
const query = "function to calculate factorial";
const queryEmbedding = await codeEmbedder.embed([query]);
```

### Document Classification

```typescript
// Optimize for classification tasks
const classifierEmbedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.CLASSIFICATION,
  outputDimensions: 256,
});

// Classify documents by content
const documents = ["Document 1...", "Document 2..."];
const embeddings = await classifierEmbedder.embed(documents);
// Use embeddings for classification model
```

## See Also

- [Embeddings Guide](../capabilities/embedding.md)
- [Reranking Guide](../capabilities/reranking.md)
- [OpenAI Provider](./openai.md)
- [Voyage Provider](./voyage.md)
