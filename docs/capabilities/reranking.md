# Reranking Models

## Overview

Reranking models improve search relevance by re-scoring retrieved documents against a query. Unlike embeddings which compute similarity in vector space, rerankers directly score query-document pairs for more accurate relevance assessment.

## Common Use Cases

- **Search Refinement**: Re-order initial retrieval results for better accuracy
- **Retrieval-Augmented Generation (RAG)**: Select most relevant context for LLMs
- **Question Answering**: Rank candidate passages by relevance to question
- **Document Filtering**: Score and filter documents by relevance threshold

## Interface

### Creating a Reranker

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Basic usage
const reranker = AIFactory.createReranker(
  "jina",
  "jina-reranker-v2-base-multilingual"
);

// With configuration
const rerankerWithConfig = AIFactory.createReranker(
  "cohere",
  "rerank-v3.5",
  {
    timeout: 60,
  }
);
```

### Core Methods

All model methods are async.

#### `rerank(query, documents, topK?)`

Reranks documents against a query.

```typescript
const query = "What is machine learning?";
const documents = [
  "Machine learning is a subset of artificial intelligence",
  "The weather is nice today",
  "Python is a programming language used in ML",
];

const response = await reranker.rerank(query, documents, 2);

// Results are sorted by relevance (highest first)
for (const result of response.results) {
  console.log(`Score: ${result.relevanceScore.toFixed(4)} - ${result.document}`);
}
```

## Parameters

### Method Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `query` | string | Required | The search query |
| `documents` | string[] | Required | List of documents to rerank |
| `topK` | number | undefined | Return only top K results (undefined = all) |

### Config Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `timeout` | number | 60 | Request timeout in seconds |

## Response Structure

All reranker providers return standardized `RerankResponse` objects:

```typescript
const response = await reranker.rerank(query, documents, 3);

// Results are pre-sorted by relevance score (highest first)
response.results[0].document;         // Most relevant document text
response.results[0].relevanceScore;   // Normalized score (0-1)
response.results[0].index;            // Original position in input list

// Convenience accessors
response.topResult;                   // Highest-scored result (or null)
response.getTopK(2);                  // Top K results

// Metadata
response.model;                       // Model name used

// Iterate results
for (const result of response.results) {
  console.log(`[${result.index}] Score: ${result.relevanceScore.toFixed(4)}`);
  console.log(`  ${result.document.slice(0, 100)}...`);
}
```

### Relevance Scores

- **Range**: 0.0 to 1.0 (normalized across providers)
- **Interpretation**: Higher scores indicate greater relevance
- **Ordering**: Results are always sorted by score (descending)
- **Comparison**: Scores are relative within a single rerank call

## Provider Selection

→ **See [Provider Comparison](../providers/README.md)** for detailed comparison and selection guide.

### Quick Provider Guide

- **Jina**: Strong multilingual support, API-based, good performance
- **Voyage**: Specialized for retrieval, excellent accuracy
- **Cohere**: Mature reranking models, strong multilingual coverage

## Examples

### Basic Reranking

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");

const query = "How to train neural networks?";
const documents = [
  "Neural networks learn through backpropagation and gradient descent",
  "The weather forecast predicts rain tomorrow",
  "Training requires labeled data and computational resources",
  "Cooking pasta takes about 10 minutes",
];

const response = await reranker.rerank(query, documents, 2);

console.log("Most relevant documents:");
response.results.forEach((result, i) => {
  console.log(`${i + 1}. Score: ${result.relevanceScore.toFixed(4)}`);
  console.log(`   ${result.document}\n`);
});
```

### RAG Pipeline Integration

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Step 1: Initial retrieval with embeddings
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");
const query = "What causes climate change?";

// Assume we retrieved 20 candidate documents
const candidates: string[] = [/* ... initial retrieval results ... */];

// Step 2: Rerank to get best matches
const reranker = AIFactory.createReranker("voyage", "rerank-1");
const reranked = await reranker.rerank(query, candidates, 5);

// Step 3: Use top results as context for LLM
const topDocs = reranked.results.map((r) => r.document);
const context = topDocs.join("\n\n");

const model = AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022");
const messages = [{
  role: "user",
  content: `Context:\n${context}\n\nQuestion: ${query}`,
}];

const answer = await model.chatComplete(messages);
console.log(answer.content);
```

### Concurrent Batch Processing

```typescript
const reranker = AIFactory.createReranker("cohere", "rerank-v3.5");

const queries = [
  "machine learning algorithms",
  "natural language processing",
  "computer vision applications",
];

const documentSets: string[][] = [
  [/* documents for query 1 */],
  [/* documents for query 2 */],
  [/* documents for query 3 */],
];

// Process multiple queries concurrently
const results = await Promise.all(
  queries.map((q, i) => reranker.rerank(q, documentSets[i], 3))
);
```

### Score Filtering

```typescript
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");

const query = "Python web frameworks";
const documents = [
  "Django is a high-level Python web framework",
  "Flask is a lightweight Python framework",
  "React is a JavaScript library",
  "FastAPI is a modern Python framework",
  "The ocean is very deep",
];

const response = await reranker.rerank(query, documents);

// Filter by relevance threshold
const threshold = 0.5;
const relevantDocs = response.results.filter(
  (r) => r.relevanceScore >= threshold
);

console.log(`Found ${relevantDocs.length} relevant documents:`);
for (const doc of relevantDocs) {
  console.log(`  [${doc.relevanceScore.toFixed(4)}] ${doc.document}`);
}
```

### Comparing Providers

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const query = "quantum computing applications";
const documents = [
  "Quantum computers use qubits for computation",
  "Classical computers use binary bits",
  "Quantum algorithms can solve certain problems faster",
];

const providers: Array<[string, string]> = [
  ["jina", "jina-reranker-v2-base-multilingual"],
  ["voyage", "rerank-1"],
  ["cohere", "rerank-v3.5"],
];

for (const [provider, modelName] of providers) {
  const reranker = AIFactory.createReranker(provider, modelName);
  const response = await reranker.rerank(query, documents);

  console.log(`\n${provider} (${modelName}):`);
  for (const r of response.results) {
    console.log(`  [${r.index}] Score: ${r.relevanceScore.toFixed(4)}`);
  }
}
```

## Best Practices

### When to Use Reranking

**Use reranking when:**
- You have an initial candidate set from embedding-based retrieval
- Precision is more important than speed
- You need to score specific query-document pairs

**Don't use reranking when:**
- You need to search millions of documents (use embeddings first)
- Real-time response is critical (reranking adds latency)
- You only have a single document to evaluate

### Optimal Workflow

```typescript
// 1. Cast wide net with embeddings (fast, approximate)
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");
// ... retrieve top 50-100 candidates

// 2. Refine with reranker (slower, accurate)
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual");
const finalResults = await reranker.rerank(query, candidates, 5);

// 3. Use top results
```

### Performance Considerations

- **Batch size**: Rerankers process query-document pairs, so 100 documents = 100 pairs
- **Latency**: Expect 100-500ms for small batches, more for larger sets
- **Concurrency**: All calls are async — use `Promise.all` to rerank multiple queries in parallel

## Advanced Topics

- **Timeout Configuration**: [docs/advanced/timeout-configuration.md](../advanced/timeout-configuration.md)
- **Differences from the Python library**: [docs/python-differences.md](../python-differences.md)

## See Also

- [Provider Setup Guides](../providers/README.md)
- [Embedding Models](./embedding.md)
- [Language Models](./llm.md)
