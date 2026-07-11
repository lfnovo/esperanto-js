# MiniMax

## Overview

MiniMax provides high-performance language models with large context windows (204K tokens) at competitive pricing through an OpenAI-compatible API.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | MiniMax-M2.5 series |
| Embeddings | ❌ | Not available |
| Reranking | ❌ | Not available |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ❌ | Not available |

**Official Documentation:** https://platform.minimaxi.com/

## Prerequisites

### Account Requirements
- MiniMax account at https://platform.minimaxi.com/
- API key with credits

### Getting API Keys
1. Visit https://platform.minimaxi.com/
2. Navigate to API Keys
3. Create and copy your API key

## Environment Variables

```bash
# MiniMax API key (required)
MINIMAX_API_KEY="your-api-key"
```

**Default base URL:** `https://api.minimax.io/v1`

## Quick Start

All model methods in @lfnovo/esperanto are async — there is no separate sync/async API.

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create MiniMax model
const model = AIFactory.createLanguage("minimax", "MiniMax-M2.5");

// Chat completion
const messages = [{ role: "user", content: "Explain quantum computing" }];
const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

## Available Models

| Model | Context Window | Best For |
|-------|---------------|----------|
| `MiniMax-M2.5` | 204K | Flagship model, complex tasks |
| `MiniMax-M2.5-highspeed` | 204K | Faster variant, latency-sensitive tasks |

## Features

### Streaming

```typescript
const model = AIFactory.createLanguage("minimax", "MiniMax-M2.5");

for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

### JSON Mode

```typescript
const model = AIFactory.createLanguage("minimax", "MiniMax-M2.5", {
  structured: { type: "json" },
});
```

## Configuration

```typescript
// With explicit API key
const model = AIFactory.createLanguage("minimax", "MiniMax-M2.5", {
  apiKey: "your-key",
});
```
