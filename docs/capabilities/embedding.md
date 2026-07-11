# Embedding Models

## Overview

Embedding models convert text into high-dimensional vectors that capture semantic meaning. These vectors enable similarity search, clustering, classification, and other vector-based operations essential for modern AI applications.

## Common Use Cases

- **Semantic Search**: Find documents similar to a query based on meaning
- **Recommendation Systems**: Match users with relevant content
- **Clustering & Classification**: Group similar texts, categorize documents
- **Retrieval-Augmented Generation (RAG)**: Provide context to LLMs

## Interface

### Creating an Embedding Model

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Basic usage
const embedder = AIFactory.createEmbedding(
  "openai",
  "text-embedding-3-small"
);

// With configuration
const embedderWithConfig = AIFactory.createEmbedding(
  "jina",
  "jina-embeddings-v3",
  {
    timeout: 60,
    outputDimensions: 512,
  }
);
```

### Core Methods

All model methods are async.

#### `embed(texts)`

Generates embeddings and returns plain vectors — one `number[]` per input text.

```typescript
const texts = [
  "Machine learning is a subset of AI",
  "Deep learning uses neural networks",
];

const vectors = await embedder.embed(texts); // number[][]
```

## Parameters

### Common Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `timeout` | number | 60 | Request timeout in seconds |
| `truncateAtMaxLength` | boolean | true | Truncate texts that exceed the model's maximum length |

### Input Format

```typescript
// Array of strings
const texts = ["First text", "Second text", "Third text"];
```

## Response Structure

All embedding providers return plain arrays of vectors (`number[][]`) — no wrapper object to unpack:

```typescript
const vectors = await embedder.embed(texts);

vectors[0];          // Vector for first text (number[])
vectors.length;      // One vector per input text
vectors[0].length;   // Vector dimension
```

## Task-Aware Embeddings

Esperanto supports task-specific optimization across all embedding providers. Providers either support this natively or emulate it through intelligent text processing.

### Available Task Types

```typescript
import { EmbeddingTaskType } from "@lfnovo/esperanto";

// Task types
EmbeddingTaskType.RETRIEVAL_QUERY;        // Search queries
EmbeddingTaskType.RETRIEVAL_DOCUMENT;     // Documents to store
EmbeddingTaskType.SIMILARITY;             // General text similarity
EmbeddingTaskType.CLASSIFICATION;         // Text classification
EmbeddingTaskType.CLUSTERING;             // Document clustering
EmbeddingTaskType.CODE_RETRIEVAL;         // Code search
EmbeddingTaskType.QUESTION_ANSWERING;     // Q&A optimization
EmbeddingTaskType.FACT_VERIFICATION;      // Fact checking
```

### Using Task Types

```typescript
const embedder = AIFactory.createEmbedding(
  "jina",
  "jina-embeddings-v3",
  {
    taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
  }
);

const queryVector = await embedder.embed(["What is machine learning?"]);
```

### Provider Support

| Feature | Native Support | Emulated Support |
|---------|---------------|------------------|
| Task Types | Jina, Google | OpenAI, Others |
| Late Chunking | Jina | - |
| Output Dimensions | Jina, OpenAI | - |

→ **See [Task-Aware Embeddings Guide](../advanced/task-aware-embeddings.md)** for detailed information.

## Advanced Features

### Output Dimensions

Control vector size for some providers:

```typescript
const embedder = AIFactory.createEmbedding(
  "jina",
  "jina-embeddings-v3",
  { outputDimensions: 512 } // Default: 1024
);
```

**Supported**: Jina, OpenAI (some models)

### Late Chunking

Improve long-context embeddings:

```typescript
const embedder = AIFactory.createEmbedding(
  "jina",
  "jina-embeddings-v3",
  { lateChunking: true }
);
```

**Supported**: Jina (native), potentially others via provider-specific APIs

## Provider Selection

→ **See [Provider Comparison](../providers/README.md)** for detailed comparison and selection guide.

### Quick Provider Guide

- **OpenAI**: Industry standard, excellent quality, broad compatibility
- **Jina**: Advanced features (task types, late chunking, dimensions control)
- **Google**: Native task type support, competitive pricing
- **Voyage**: Specialized for retrieval, strong performance
- **Azure**: Enterprise compliance, private deployment
- **Ollama**: Local models, simple setup

## Examples

### Basic Embedding

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");

const texts = [
  "Esperanto is a universal AI interface",
  "Machine learning models process data",
];

const vectors = await embedder.embed(texts);

console.log(`Generated ${vectors.length} vectors`);
console.log(`Vector dimension: ${vectors[0].length}`);
```

### Task-Optimized Search

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Embed documents
const docEmbedder = AIFactory.createEmbedding(
  "jina", "jina-embeddings-v3",
  { taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT }
);

const documents = [
  "Python is a programming language",
  "JavaScript is used for web development",
  "Java is popular for enterprise applications",
];

const docVectors = await docEmbedder.embed(documents);

// Embed query
const queryEmbedder = AIFactory.createEmbedding(
  "jina", "jina-embeddings-v3",
  { taskType: EmbeddingTaskType.RETRIEVAL_QUERY }
);

const queryVector = await queryEmbedder.embed([
  "Which language is best for web development?",
]);

// Compute similarity (cosine similarity, etc.)
// ...
```

### Parallel Batch Processing

```typescript
const embedder = AIFactory.createEmbedding("voyage", "voyage-2");

const largeCorpus: string[] = [/* ... many documents ... */];

// Split into batches and process concurrently
const batchSize = 50;
const batches: string[][] = [];
for (let i = 0; i < largeCorpus.length; i += batchSize) {
  batches.push(largeCorpus.slice(i, i + batchSize));
}

const results = await Promise.all(batches.map((batch) => embedder.embed(batch)));
const vectors = results.flat();
```

### Dimensionality Control

```typescript
// Standard dimensions (1024)
const embedderFull = AIFactory.createEmbedding(
  "jina", "jina-embeddings-v3"
);

// Reduced dimensions (faster, less storage)
const embedderSmall = AIFactory.createEmbedding(
  "jina", "jina-embeddings-v3",
  { outputDimensions: 256 }
);

const text = ["Sample text for embedding"];

const fullVector = await embedderFull.embed(text);
const smallVector = await embedderSmall.embed(text);

console.log(`Full: ${fullVector[0].length} dims`);
console.log(`Small: ${smallVector[0].length} dims`);
```

## Similarity Computation

Esperanto returns raw vectors. Use a simple helper (or your favorite math library) for similarity:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

function cosineSimilarity(vec1: number[], vec2: number[]): number {
  let dot = 0;
  let norm1 = 0;
  let norm2 = 0;
  for (let i = 0; i < vec1.length; i++) {
    dot += vec1[i] * vec2[i];
    norm1 += vec1[i] * vec1[i];
    norm2 += vec2[i] * vec2[i];
  }
  return dot / (Math.sqrt(norm1) * Math.sqrt(norm2));
}

// Example
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");

const texts = ["AI and machine learning", "Artificial intelligence research"];
const vectors = await embedder.embed(texts);

const similarity = cosineSimilarity(vectors[0], vectors[1]);
console.log(`Similarity: ${similarity.toFixed(4)}`);
```

## Advanced Topics

- **Task-Aware Embeddings**: [docs/advanced/task-aware-embeddings.md](../advanced/task-aware-embeddings.md)
- **Timeout Configuration**: [docs/advanced/timeout-configuration.md](../advanced/timeout-configuration.md)
- **Differences from the Python library**: [docs/python-differences.md](../python-differences.md)

## See Also

- [Provider Setup Guides](../providers/README.md)
- [Reranking Models](./reranking.md)
- [Language Models](./llm.md)
