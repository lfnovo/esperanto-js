# Voyage

## Overview

Voyage provides specialized embeddings and reranking optimized for retrieval tasks, with strong performance on code search and domain-specific applications.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ❌ | Not available |
| Embeddings | ✅ | voyage-3, voyage-code-2, voyage-law-2 |
| Reranking | ✅ | rerank-2, rerank-1 |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ❌ | Not available |

**Official Documentation:** https://docs.voyageai.com

## Prerequisites

### Account Requirements
- Voyage AI account (sign up at https://www.voyageai.com)
- API key with credits

### Getting API Keys
1. Visit https://dash.voyageai.com
2. Navigate to API Keys section
3. Click "Create new API key"
4. Copy and store the key securely

## Environment Variables

```bash
# Voyage API key (required)
VOYAGE_API_KEY="pa-..."
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`VOYAGE_API_KEY`)

## Quick Start

All model methods in @lfnovo/esperanto are async — there is no separate sync/async API.

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Embedding model
const embedder = AIFactory.createEmbedding("voyage", "voyage-3");

// Reranker model
const reranker = AIFactory.createReranker("voyage", "rerank-2");
```

## Capabilities

### Embeddings

**Available Models:**

| Model | Dimensions | Context | Best For |
|-------|------------|---------|----------|
| **voyage-3** | 1024 | 32K | Latest, general purpose (default) |
| **voyage-2** | 1024 | 16K | Previous generation |
| **voyage-code-2** | 1536 | 16K | Code search and understanding |
| **voyage-law-2** | 1024 | 16K | Legal domain specialization |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createEmbedding("voyage", "voyage-3", {
  timeout: 60,
});
```

**Example - Basic Embeddings:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create embedding model
const model = AIFactory.createEmbedding("voyage", "voyage-3");

// Generate embeddings (returns number[][])
const texts = ["Hello, world!", "Another text"];
const embeddings = await model.embed(texts);

// Access embeddings
embeddings.forEach((embedding, i) => {
  console.log(`Text ${i}: ${embedding.length} dimensions`);
});
```

**Example - General Purpose Search:**

```typescript
// Use voyage-3 for general retrieval tasks
const model = AIFactory.createEmbedding("voyage", "voyage-3");

// Embed documents for search
const documents = [
  "Machine learning is a subset of artificial intelligence.",
  "Python is a popular programming language.",
  "Deep learning uses neural networks.",
  "Natural language processing enables text understanding.",
];

const docEmbeddings = await model.embed(documents);

// Embed query
const query = "What is machine learning?";
const queryEmbedding = await model.embed([query]);

// Use embeddings for similarity search
```

**Example - Code Search:**

```typescript
// Use voyage-code-2 for code retrieval
const codeModel = AIFactory.createEmbedding("voyage", "voyage-code-2");

// Embed code snippets
const codeSnippets = [
  "def fibonacci(n): return n if n <= 1 else fibonacci(n-1) + fibonacci(n-2)",
  "class UserManager: def __init__(self): self.users = []",
  "async function fetchData() { return await fetch(url); }",
  "public class Calculator { public int add(int a, int b) { return a + b; } }",
];

const codeEmbeddings = await codeModel.embed(codeSnippets);

// Search with natural language
const query = "function to calculate fibonacci sequence";
const queryEmbedding = await codeModel.embed([query]);
```

**Example - Legal Domain:**

```typescript
// Use voyage-law-2 for legal documents
const legalModel = AIFactory.createEmbedding("voyage", "voyage-law-2");

// Embed legal texts
const legalDocs = [
  "The parties agree to arbitration under the rules of...",
  "This contract is governed by the laws of...",
  "Indemnification clause: The party agrees to hold harmless...",
  "Termination: Either party may terminate with 30 days notice...",
];

const legalEmbeddings = await legalModel.embed(legalDocs);

// Search legal documents
const query = "contract termination conditions";
const queryEmbedding = await legalModel.embed([query]);
```

**Example - Large Context:**

```typescript
// voyage-3 supports up to 32K tokens
const model = AIFactory.createEmbedding("voyage", "voyage-3");

// Handle very long documents
const longDocument = "...".repeat(5000); // Large document (up to 32K tokens)

const embeddings = await model.embed([longDocument]);
console.log(`Embedded document with ${longDocument.length} characters`);
```

**Example - Batch Processing:**

```typescript
// Process large batches efficiently
const model = AIFactory.createEmbedding("voyage", "voyage-3");

// Large corpus
const documents = Array.from({ length: 1000 }, (_, i) => `Document ${i} content...`);

// Process in batches (Voyage handles batching)
const embeddings = await model.embed(documents);
console.log(`Processed ${embeddings.length} embeddings`);
```

### Reranking

**Available Models:**

| Model | Best For |
|-------|----------|
| **rerank-2** | Latest, highest accuracy (default) |
| **rerank-1** | Previous generation |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const reranker = AIFactory.createReranker("voyage", "rerank-2", {
  timeout: 30,
});
```

**Example - Basic Reranking:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create reranker
const reranker = AIFactory.createReranker("voyage", "rerank-2");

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

**Example - Code Search Reranking:**

```typescript
// Rerank code search results
const reranker = AIFactory.createReranker("voyage", "rerank-2");

const query = "function to sort an array";
const codeResults = [
  "def bubble_sort(arr): for i in range(len(arr)): ...",
  "class DatabaseConnection: def __init__(self): ...",
  "def quicksort(arr): if len(arr) <= 1: return arr ...",
  "import numpy as np # Matrix operations",
  "def merge_sort(arr): if len(arr) > 1: ...",
];

const results = await reranker.rerank(query, codeResults, 3);
console.log("Most relevant code:");
for (const result of results.results) {
  console.log(`Score: ${result.relevanceScore.toFixed(3)}`);
  console.log(`Code: ${result.document.slice(0, 50)}...\n`);
}
```

**Example - RAG Pipeline:**

```typescript
// Complete RAG pipeline with Voyage
import { AIFactory } from "@lfnovo/esperanto";

// Step 1: Create embedder
const embedder = AIFactory.createEmbedding("voyage", "voyage-3");

// Step 2: Create reranker
const reranker = AIFactory.createReranker("voyage", "rerank-2");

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

**Example - Two-Stage Retrieval:**

```typescript
// Stage 1: Fast vector search with embeddings
const embedder = AIFactory.createEmbedding("voyage", "voyage-3");
const queryEmbedding = await embedder.embed(["user query"]);
const candidates = await vectorSearch(queryEmbedding, 100); // Retrieve many

// Stage 2: Precise reranking
const reranker = AIFactory.createReranker("voyage", "rerank-2");
const finalResults = await reranker.rerank("user query", candidates, 10);

// Get top 10 most relevant documents
const topDocs = finalResults.results.map((r) => r.document);
```

## Advanced Features

### Domain-Specific Models

Voyage provides specialized models for specific domains:

```typescript
// Code search optimization
const codeModel = AIFactory.createEmbedding("voyage", "voyage-code-2");
const codeEmbeddings = await codeModel.embed(codeSnippets);

// Legal domain optimization
const legalModel = AIFactory.createEmbedding("voyage", "voyage-law-2");
const legalEmbeddings = await legalModel.embed(legalDocuments);

// General purpose
const generalModel = AIFactory.createEmbedding("voyage", "voyage-3");
const generalEmbeddings = await generalModel.embed(generalTexts);
```

### Large Context Window

Voyage-3 supports very large contexts:

```typescript
import { readFile } from "node:fs/promises";

// Handle documents up to 32K tokens
const model = AIFactory.createEmbedding("voyage", "voyage-3");

// No chunking needed for most documents
const veryLongDoc = await readFile("large_file.txt", "utf8"); // Up to 32K tokens
const embedding = await model.embed([veryLongDoc]);
```

### Timeout Configuration

Customize request timeouts (in seconds):

```typescript
// Embedding with custom timeout
const embedder = AIFactory.createEmbedding("voyage", "voyage-3", {
  timeout: 120, // 2 minutes
});

// Reranker with custom timeout
const reranker = AIFactory.createReranker("voyage", "rerank-2", {
  timeout: 60, // 1 minute
});
```

## Model Selection Guide

### Voyage-3
**Best for:** General-purpose retrieval, latest model
- 32K context window (largest)
- 1024 dimensions
- Best general performance
- Latest improvements

```typescript
const model = AIFactory.createEmbedding("voyage", "voyage-3");
```

### Voyage-Code-2
**Best for:** Code search and understanding
- Optimized for code retrieval
- Understands programming concepts
- 1536 dimensions (more detail)
- 16K context window

```typescript
const codeModel = AIFactory.createEmbedding("voyage", "voyage-code-2");
```

### Voyage-Law-2
**Best for:** Legal documents and contracts
- Specialized for legal domain
- Understands legal terminology
- 1024 dimensions
- 16K context window

```typescript
const legalModel = AIFactory.createEmbedding("voyage", "voyage-law-2");
```

### Rerank-2
**Best for:** High-accuracy reranking
- Latest reranking model
- Best accuracy
- Production ready

```typescript
const reranker = AIFactory.createReranker("voyage", "rerank-2");
```

## Performance Characteristics

### Embedding Performance

**Context Windows:**
- Voyage-3: 32K tokens (industry-leading)
- Voyage-2: 16K tokens
- Voyage-Code-2: 16K tokens
- Voyage-Law-2: 16K tokens

**Dimensions:**
- Voyage-3: 1024
- Voyage-2: 1024
- Voyage-Code-2: 1536 (richer representations)
- Voyage-Law-2: 1024

**Throughput:**
- Fast API response times
- Efficient batch processing
- Scalable for production

### Reranking Performance

**Speed:**
- Fast inference
- Real-time applications
- Efficient for large candidate sets

**Accuracy:**
- State-of-the-art reranking quality
- Strong performance on diverse domains
- Production-ready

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
**Solution:** Ensure your text is within model limits (32K for voyage-3, 16K for others).

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase timeout: `{ timeout: 120 }`

**Model Not Available:**
```
Error: Model not found
```
**Solution:** Verify model name is correct. Use "voyage-3", "voyage-code-2", etc.

### Best Practices

1. **Choose Right Model:** Use domain-specific models for specialized content.

2. **Large Context:** Take advantage of 32K context window with voyage-3.

3. **Batch Processing:** Process multiple texts in batches for efficiency.

4. **Reranking Strategy:** Retrieve 20-100 candidates, rerank to top 3-10.

5. **Code Search:** Use voyage-code-2 for code-related tasks.

6. **Legal Content:** Use voyage-law-2 for legal documents.

7. **Monitor Usage:** Track your API usage and costs.

## Use Cases

### General Search Engine

```typescript
// Build search with voyage-3
const embedder = AIFactory.createEmbedding("voyage", "voyage-3");
const reranker = AIFactory.createReranker("voyage", "rerank-2");

// Embed documents
const documents = ["doc1", "doc2", "doc3"];
const docEmbeddings = await embedder.embed(documents);

// Store in vector database
// ...

// Search pipeline
const queryEmbedding = await embedder.embed(["user query"]);
const candidates = await vectorDb.search(queryEmbedding, 50);
const finalResults = await reranker.rerank("user query", candidates, 10);
```

### Code Search Platform

```typescript
// Specialized code search
const codeEmbedder = AIFactory.createEmbedding("voyage", "voyage-code-2");
const reranker = AIFactory.createReranker("voyage", "rerank-2");

// Index code repositories
const codeFiles = await readRepositoryFiles();
const codeEmbeddings = await codeEmbedder.embed(codeFiles);

// Search with natural language
const query = "authentication middleware implementation";
const queryEmbedding = await codeEmbedder.embed([query]);
const codeMatches = await searchCode(queryEmbedding);
const rankedMatches = await reranker.rerank(query, codeMatches, 5);
```

### Legal Document Retrieval

```typescript
// Legal document search
const legalEmbedder = AIFactory.createEmbedding("voyage", "voyage-law-2");
const reranker = AIFactory.createReranker("voyage", "rerank-2");

// Index legal documents
const legalDocs = await readLegalDocuments();
const legalEmbeddings = await legalEmbedder.embed(legalDocs);

// Search legal database
const query = "force majeure clause interpretation";
const queryEmbedding = await legalEmbedder.embed([query]);
const relevantDocs = await searchLegalDb(queryEmbedding);
const rankedDocs = await reranker.rerank(query, relevantDocs, 10);
```

### Research Paper Search

```typescript
// Academic paper retrieval
const embedder = AIFactory.createEmbedding("voyage", "voyage-3");
const reranker = AIFactory.createReranker("voyage", "rerank-2");

// Handle long research papers (32K context)
const papers = await readResearchPapers(); // Full paper abstracts and content
const paperEmbeddings = await embedder.embed(papers);

// Search with complex queries
const query = "transformer architectures for natural language understanding";
const queryEmbedding = await embedder.embed([query]);
const paperMatches = await searchPapers(queryEmbedding, 50);
const topPapers = await reranker.rerank(query, paperMatches, 10);
```

### Multi-Domain Application

```typescript
// Switch models based on content type
function getEmbedder(contentType: string) {
  if (contentType === "code") {
    return AIFactory.createEmbedding("voyage", "voyage-code-2");
  } else if (contentType === "legal") {
    return AIFactory.createEmbedding("voyage", "voyage-law-2");
  }
  return AIFactory.createEmbedding("voyage", "voyage-3");
}

// Use appropriate model for each content type
const codeEmbedder = getEmbedder("code");
const legalEmbedder = getEmbedder("legal");
const generalEmbedder = getEmbedder("general");
```

## Comparison with Other Providers

**vs OpenAI:**
- Larger context window (32K vs 8K)
- Domain-specific models
- Competitive pricing

**vs Jina:**
- No task type parameters (simpler API)
- Strong retrieval performance
- Domain specialization (code, legal)

## See Also

- [Embeddings Guide](../capabilities/embedding.md)
- [Reranking Guide](../capabilities/reranking.md)
- [OpenAI Provider](./openai.md)
- [Jina Provider](./jina.md)
