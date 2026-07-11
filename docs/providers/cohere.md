# Cohere

## Overview

Cohere provides enterprise-grade language, embedding, and reranking models. Esperanto integrates Cohere as a **first-class provider** via its native v2 API (`/v2/chat`, `/v2/embed`, `/v2/rerank`), because Cohere's differentiators — `documents`-based RAG, citations, and `input_type` for embeddings — are not exposed through its OpenAI-compatibility endpoint.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | `command-a-03-2025` (default), chat, streaming, tool calling |
| Embeddings | ✅ | `embed-v4.0` (default), `input_type` aware, auto-batched |
| Reranking | ✅ | `rerank-v4.0-pro` (default), `rerank-v3.5` |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ❌ | Not available |

**Official Documentation:** https://docs.cohere.com

## Environment Variables

```bash
# Cohere API key (required), shared across all three capabilities
COHERE_API_KEY="..."
```

**Variable Priority:**
1. Direct parameter / config (`{ apiKey: "..." }`)
2. Environment variable (`COHERE_API_KEY`)

## Quick Start

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const llm = AIFactory.createLanguage("cohere", "command-a-03-2025");
const embedder = AIFactory.createEmbedding("cohere", "embed-v4.0");
const reranker = AIFactory.createReranker("cohere", "rerank-v4.0-pro");
```

> **Note:** All model methods in @lfnovo/esperanto are async — there is no sync/async split like in the Python library.

## Language Models

```typescript
const llm = AIFactory.createLanguage("cohere", "command-a-03-2025");

const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "Explain RAG in one sentence." },
];

// Standard chat
const response = await llm.chatComplete(messages);
console.log(response.choices[0].message.content);

// Streaming
for await (const chunk of llm.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

### Tool Calling

```typescript
import type { Tool } from "@lfnovo/esperanto";

const tools: Tool[] = [
  {
    type: "function",
    function: {
      name: "get_weather",
      description: "Get weather for a city",
      parameters: {
        type: "object",
        properties: { city: { type: "string" } },
        required: ["city"],
      },
    },
  },
];

const response = await llm.chatComplete(
  [{ role: "user", content: "What's the weather in Tokyo?" }],
  { tools },
);
for (const tc of response.choices[0].message.toolCalls ?? []) {
  console.log(tc.function.name, tc.function.arguments);
}
```

### Cohere-specific RAG (`documents` / `citations`)

Cohere's built-in retrieval features ride along on the request via config. They have no analog on other Esperanto providers, so they are passed through without changing the universal `chatComplete` interface:

```typescript
const llm = AIFactory.createLanguage("cohere", "command-a-03-2025", {
  documents: [{ id: "doc1", data: { text: "Paris is the capital of France." } }],
  citation_options: { mode: "ACCURATE" },
});
const response = await llm.chatComplete([
  { role: "user", content: "What is the capital of France?" },
]);
```

> **Note:** Citations returned by Cohere are **not** surfaced on the universal `ChatCompletion` response in this version (out of scope). The `documents`/`citation_options`/`connectors` config fields only affect the request.

> Cohere uses `p` for nucleus sampling — Esperanto's `topP` parameter is mapped to `p` automatically.

## Embeddings

Cohere requires an `input_type`. Esperanto defaults to `search_document`; override via config. Texts are automatically batched to respect Cohere's 96-texts-per-request limit.

```typescript
// For documents to be indexed — embed() returns number[][]
const embedder = AIFactory.createEmbedding("cohere", "embed-v4.0");
const docVectors = await embedder.embed(["First document.", "Second document."]);

// For a search query
const queryEmbedder = AIFactory.createEmbedding("cohere", "embed-v4.0", {
  inputType: "search_query",
});
const queryVector = await queryEmbedder.embed(["my search query"]);
```

Valid `inputType` values: `search_document`, `search_query`, `classification`, `clustering`, `image`.

## Reranking

```typescript
const reranker = AIFactory.createReranker("cohere", "rerank-v4.0-pro");

const result = await reranker.rerank(
  "What is machine learning?",
  [
    "Machine learning is a subset of AI.",
    "The weather is nice today.",
    "Neural networks are used in ML.",
  ],
  2, // topK
);
for (const r of result.results) {
  console.log(r.index, r.relevanceScore, r.document);
}
```

## Model Discovery

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const models = await AIFactory.getProviderModels("cohere"); // uses COHERE_API_KEY
for (const m of models) {
  console.log(m.id, m.type);
}
```

Discovery queries Cohere's live `/v1/models` endpoint and tags each model's type (`language`, `embedding`, `reranker`) from its supported endpoints. Results are cached for 1 hour.

## Notes

- No SDK dependency — integration is pure HTTP via `fetch` (@lfnovo/esperanto has zero runtime dependencies).
- Non-float embedding types (`int8`, `binary`, etc.) are out of scope; embeddings default to `float`.
