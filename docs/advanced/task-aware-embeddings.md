# Task-Aware Embeddings

## Overview

Task-aware embeddings represent a breakthrough in semantic processing. Instead of one-size-fits-all vectors, you can optimize embeddings for specific tasks, achieving 15-30% performance improvements in search relevance, classification accuracy, and similarity matching.

This advanced feature is available across all embedding providers in Esperanto, with varying levels of native support and emulation.

## The Problem with Generic Embeddings

Traditional embedding approaches use the same model configuration for all use cases:

```typescript
// Traditional approach - same embedding for everything
const genericModel = AIFactory.createEmbedding("openai", "text-embedding-3-small");

// Query: "fast cars"
const queryEmbedding = await genericModel.embed(["fast cars"]);

// Document: "high-performance vehicles"
const docEmbedding = await genericModel.embed(["high-performance vehicles"]);

// Search result might miss the connection! 😞
```

The issue is that queries and documents have different semantic patterns. Queries are typically short and intent-focused, while documents are longer and information-rich. Using the same embedding strategy for both results in suboptimal matching.

## The Task-Aware Solution

Task-aware embeddings optimize the model for specific purposes:

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Specialized models for different purposes
const queryModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});

const documentModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

// Now they're optimized to find each other! ✨
const queryEmbedding = await queryModel.embed(["fast cars"]);
const docEmbedding = await documentModel.embed(["high-performance vehicles"]);
// Much better similarity scores!
```

`EmbeddingTaskType` is a const object whose values are strings like `"retrieval.query"` — you can pass either the constant or its string form. Legacy underscore strings (`"retrieval_query"`) are normalized automatically.

## Universal Task Types

All providers support these task types through a unified interface:

### Retrieval Tasks

Optimize for search and information retrieval:

```typescript
// For search queries (what users type)
const queryModel = AIFactory.createEmbedding(
  "any", // Works with any provider!
  "any-model",
  { taskType: EmbeddingTaskType.RETRIEVAL_QUERY },
);

// For documents (what gets searched)
const documentModel = AIFactory.createEmbedding("any", "any-model", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});
```

**Best for:** Search engines, RAG systems, Q&A platforms, documentation search

**Performance gain:** 15-25% improvement in search relevance

### Classification Tasks

Optimize for categorizing and labeling text:

```typescript
const classificationModel = AIFactory.createEmbedding("google", "text-embedding-004", {
  taskType: EmbeddingTaskType.CLASSIFICATION,
});

// Optimized for categorizing text
const emails = [
  "I want to return this broken item", // → Support
  "When will my order arrive?",        // → Shipping
  "I love this product!",              // → Feedback
];
const embeddings = await classificationModel.embed(emails);
```

**Best for:** Email routing, content moderation, sentiment analysis, topic modeling

**Performance gain:** Better separation between categories, cleaner decision boundaries

### Similarity & Clustering

Optimize for finding similar content:

```typescript
const similarityModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.SIMILARITY,
});

// Find similar content
const articles = ["AI in healthcare", "Medical AI applications", "Sports news"];
const embeddings = await similarityModel.embed(articles);
// First two will be much closer than the third
```

**Best for:** Recommendation systems, duplicate detection, content clustering, plagiarism detection

### Code Retrieval

Optimize for programming-related content:

```typescript
const codeModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.CODE_RETRIEVAL,
});

// Understands programming concepts
const codeSnippets = [
  "def fibonacci(n): return n if n <= 1 else fib(n-1) + fib(n-2)",
  "function factorial(n) { return n <= 1 ? 1 : n * factorial(n-1) }",
  "class Car { constructor(brand) { this.brand = brand; } }",
];
const embeddings = await codeModel.embed(codeSnippets);
```

**Best for:** Code search engines, API documentation, programming tutorials, code completion

### Question Answering

Optimize for Q&A patterns:

```typescript
const qaModel = AIFactory.createEmbedding("google", "text-embedding-004", {
  taskType: EmbeddingTaskType.QUESTION_ANSWERING,
});

// Optimized for Q&A patterns
const questions = ["What is machine learning?", "How does AI work?"];
const answers = ["ML is a subset of AI...", "AI works by processing data..."];

const qEmbeddings = await qaModel.embed(questions);
const aEmbeddings = await qaModel.embed(answers);
```

**Best for:** FAQ systems, educational platforms, customer support, chatbots

### Fact Verification

Optimize for fact-checking and verification:

```typescript
const factModel = AIFactory.createEmbedding("google", "text-embedding-004", {
  taskType: EmbeddingTaskType.FACT_VERIFICATION,
});

// Optimized for fact-checking
const claims = ["The Earth is round", "Water boils at 100°C at sea level"];
const evidence = ["Scientific consensus...", "Physics textbooks state..."];

const claimEmbeddings = await factModel.embed(claims);
const evidenceEmbeddings = await factModel.embed(evidence);
```

**Best for:** Fact-checking systems, misinformation detection, journalism tools, research validation

## Provider Implementation Differences

Different providers implement task-aware embeddings in different ways:

| Provider | Implementation | Performance | Features |
|----------|----------------|-------------|----------|
| **Jina** | Native API | Best | Full task optimization + late chunking |
| **Google** | Native API | Excellent | 8 task types, direct translation |
| **OpenAI** | Smart Prefixes | Good | Intelligent prompt engineering |
| **Others** | Basic Prefixes | Fair | Simple text prefixes |

### Native Implementation

Providers like Jina and Google have native API support for task types. The task type is passed directly to their API:

```typescript
// Jina native task support
const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});
// Task type sent directly to Jina API
```

### Prefix-Based Implementation

Providers without native support use intelligent prefixes:

```typescript
// OpenAI uses smart prefixes
const model = AIFactory.createEmbedding("openai", "text-embedding-3-small", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});
// Text is prefixed with: "Represent this query for retrieving relevant documents: "
```

## Real-World RAG Pipeline

Here's a complete example of using task-aware embeddings in a RAG system:

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Step 1: Create specialized models
const queryModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
  outputDimensions: 512, // Faster search
});

const documentModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
  lateChunking: true,     // Handle long docs
  outputDimensions: 512,  // Match query model
});

// Step 2: Index your knowledge base
const knowledgeBase = [
  "Esperanto is a unified interface for AI models...",
  "Task-aware embeddings optimize for specific use cases...",
  "RAG systems retrieve relevant context before generation...",
];

console.log("🔄 Indexing knowledge base...");
const docEmbeddings = await documentModel.embed(knowledgeBase);

// Step 3: Query processing
async function askQuestion(question: string) {
  // Optimize query embedding for retrieval
  const queryEmbedding = await queryModel.embed([question]);

  // Find most relevant documents
  const similarities = calculateSimilarities(queryEmbedding[0], docEmbeddings);
  const bestDocs = getTopK(similarities, 3);

  return bestDocs;
}

// Step 4: Test the system
const question = "How do I optimize embeddings for search?";
const relevantDocs = await askQuestion(question);
console.log(`📚 Found ${relevantDocs.length} relevant documents`);
```

## Use Cases

### Multi-Task Search Engine

Different content types benefit from different task optimizations:

```typescript
class MultiTaskSearchEngine {
  private textModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
    taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
    outputDimensions: 512,
  });

  private codeModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
    taskType: EmbeddingTaskType.CODE_RETRIEVAL,
    outputDimensions: 512,
  });

  private queryModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
    taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
    outputDimensions: 512,
  });

  async indexContent(items: Array<{ type: string; content: string; embedding?: number[] }>) {
    for (const item of items) {
      if (item.type === "text") {
        [item.embedding] = await this.textModel.embed([item.content]);
      } else if (item.type === "code") {
        [item.embedding] = await this.codeModel.embed([item.content]);
      }
    }

    return items;
  }
}
```

### Email Classification

Optimize for categorization tasks:

```typescript
// Create classification-optimized model
const classifier = AIFactory.createEmbedding("google", "text-embedding-004", {
  taskType: EmbeddingTaskType.CLASSIFICATION,
});

// Pre-compute category embeddings
const categories = {
  support: "Customer support and technical issues",
  sales: "Sales inquiries and product information",
  billing: "Billing, invoices, and payment questions",
};

const categoryEmbeddings: Record<string, number[]> = {};
for (const [name, desc] of Object.entries(categories)) {
  [categoryEmbeddings[name]] = await classifier.embed([desc]);
}

// Classify incoming emails
async function classifyEmail(emailText: string) {
  const [emailEmb] = await classifier.embed([emailText]);

  // Find closest category
  let bestCategory = "";
  let bestScore = -Infinity;
  for (const [name, emb] of Object.entries(categoryEmbeddings)) {
    const score = cosineSimilarity(emailEmb, emb);
    if (score > bestScore) {
      bestScore = score;
      bestCategory = name;
    }
  }

  return bestCategory;
}
```

## Best Practices

### Match Task Types for Queries and Documents

When building search systems, use matching task types:

```typescript
// ✅ Good - Matched task types
const queryModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});

const docModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

// ❌ Bad - Mismatched task types
const badQueryModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.CLASSIFICATION,
});

const badDocModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});
```

### Choose the Right Provider

Select providers based on task type support:

- **Jina**: Best for retrieval tasks with advanced features
- **Google**: Best for diverse task types (8 supported)
- **OpenAI**: Good for general-purpose with prefix optimization

### Combine with Other Features

Task-aware embeddings work well with other advanced features:

```typescript
// Combine task awareness with dimension control and late chunking
const model = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
  lateChunking: true,      // For long documents
  outputDimensions: 512,   // For faster search
});
```

Related config keys: `taskType`, `lateChunking`, `outputDimensions`, and `truncateAtMaxLength` (default `true` — truncate inputs longer than the model's max length instead of erroring).

## Performance Benchmarking

Measure the impact of task-aware embeddings:

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

function cosineSimilarity(a: number[], b: number[]) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function benchmarkTaskOptimization() {
  // Test data
  const queries = ["machine learning tutorial", "python programming guide"];
  const documents = [
    "Learn ML with Python: comprehensive tutorial for beginners",
    "Python programming: complete guide to coding in Python",
  ];

  // Generic model
  const genericModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3");

  // Task-optimized models
  const queryModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
    taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
  });

  const docModel = AIFactory.createEmbedding("jina", "jina-embeddings-v3", {
    taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
  });

  // Calculate similarities
  const calculateSimilarities = (queryEmbs: number[][], docEmbs: number[][]) => {
    const similarities: number[] = [];
    for (const qEmb of queryEmbs) {
      for (const dEmb of docEmbs) {
        similarities.push(cosineSimilarity(qEmb, dEmb));
      }
    }
    return similarities;
  };

  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

  // Generic approach
  const genericQEmbs = await genericModel.embed(queries);
  const genericDEmbs = await genericModel.embed(documents);
  const genericSims = calculateSimilarities(genericQEmbs, genericDEmbs);

  // Task-optimized approach
  const taskQEmbs = await queryModel.embed(queries);
  const taskDEmbs = await docModel.embed(documents);
  const taskSims = calculateSimilarities(taskQEmbs, taskDEmbs);

  // Results
  console.log("🔍 Task-Aware Embedding Benchmark:");
  console.log(`Generic similarities: ${genericSims.map((s) => s.toFixed(3))}`);
  console.log(`Task-optimized similarities: ${taskSims.map((s) => s.toFixed(3))}`);

  const improvement = mean(taskSims) / mean(genericSims) - 1;
  console.log(`📈 Average improvement: ${(improvement * 100).toFixed(1)}%`);
}

// Run benchmark
await benchmarkTaskOptimization();
```

## See Also

- [Embedding Capabilities Guide](../capabilities/embedding.md) - Overview of embedding features
- [Jina Provider](../providers/jina.md) - Native task-aware support
- [Google Provider](../providers/google.md) - Native task-aware support
- [Model Discovery](./model-discovery.md) - Finding compatible models
- [Python Differences](../python-differences.md) - Differences from the Python library
