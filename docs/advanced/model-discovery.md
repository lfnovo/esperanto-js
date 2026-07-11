# Model Discovery

## Overview

Esperanto provides a convenient way to discover available models from providers without creating instances. This allows you to explore what models are available, check their capabilities, and make informed decisions about which models to use in your applications.

The model discovery feature is available through the static `AIFactory.getProviderModels()` method, which queries providers for their available models and returns structured information about each one as `Model[]` (`{ id, ownedBy, contextWindow, type }`).

## Quick Start

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Discover available models from OpenAI
const models = await AIFactory.getProviderModels("openai", { apiKey: "your-api-key" });

for (const model of models) {
  console.log(`${model.id} - owned by ${model.ownedBy}`);
}
```

## Static vs Instance-Based Discovery

### Static Discovery (Recommended)

The recommended approach uses the static factory method:

```typescript
// ✅ Recommended - Static discovery
const models = await AIFactory.getProviderModels("openai", { apiKey: "your-api-key" });
```

**Benefits:**
- No instance creation required
- Cleaner, more straightforward API
- Consistent across all providers
- Results are cached for performance

### Instance-Based Discovery

You can also list models from an existing provider instance:

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", { apiKey: "your-api-key" });
const models = await model.listModels();
```

This is convenient when you already have an instance configured; for pure discovery, prefer the static method.

## Benefits of Static Discovery

### 1. No Instance Creation Required

Query models without setting up providers:

```typescript
// No need to create a model instance first
const models = await AIFactory.getProviderModels("openai", { apiKey: "your-api-key" });

// vs going through an instance
const instance = AIFactory.createLanguage("openai", "gpt-4", { apiKey: "your-api-key" });
const instanceModels = await instance.listModels();
```

### 2. Cached Results

Model lists are cached for 1 hour to reduce API calls:

```typescript
// First call - queries the API
const models1 = await AIFactory.getProviderModels("openai", { apiKey: "your-api-key" });

// Second call within 1 hour - returns cached result (instant!)
const models2 = await AIFactory.getProviderModels("openai", { apiKey: "your-api-key" });
```

### 3. Flexible Configuration

Pass provider-specific configuration:

```typescript
// OpenAI with API key
const openaiModels = await AIFactory.getProviderModels("openai", {
  apiKey: "your-api-key",
});

// OpenAI-compatible with custom base URL
const localModels = await AIFactory.getProviderModels("openai-compatible", {
  baseUrl: "http://localhost:1234/v1",
});

// Google with API key
const googleModels = await AIFactory.getProviderModels("google", {
  apiKey: "your-api-key",
});
```

### 4. Type Filtering

Filter models by type for multi-capability providers:

```typescript
// Get only language models
const languageModels = await AIFactory.getProviderModels("openai", {
  apiKey: "your-api-key",
  modelType: "language",
});

// Get only embedding models
const embeddingModels = await AIFactory.getProviderModels("openai", {
  apiKey: "your-api-key",
  modelType: "embedding",
});

// Get only speech-to-text models
const sttModels = await AIFactory.getProviderModels("openai", {
  apiKey: "your-api-key",
  modelType: "speech_to_text",
});

// Get only text-to-speech models
const ttsModels = await AIFactory.getProviderModels("openai", {
  apiKey: "your-api-key",
  modelType: "text_to_speech",
});
```

## Supported Providers

### OpenAI

Fetches models via API with type filtering support:

```typescript
const models = await AIFactory.getProviderModels("openai", { apiKey: "your-api-key" });

// Example output:
// gpt-4-turbo - owned by openai
// gpt-4 - owned by openai
// gpt-3.5-turbo - owned by openai
// text-embedding-3-small - owned by openai
// whisper-1 - owned by openai

// Filter by type
const languageModels = await AIFactory.getProviderModels("openai", {
  apiKey: "your-api-key",
  modelType: "language",
});
// Only returns: gpt-4-turbo, gpt-4, gpt-3.5-turbo, etc.
```

### OpenAI-Compatible Endpoints

Fetches models from any OpenAI-compatible endpoint:

```typescript
// LM Studio
const lmStudioModels = await AIFactory.getProviderModels("openai-compatible", {
  baseUrl: "http://localhost:1234/v1",
});

// vLLM
const vllmModels = await AIFactory.getProviderModels("openai-compatible", {
  baseUrl: "http://localhost:8000/v1",
});

// LocalAI
const localAiModels = await AIFactory.getProviderModels("openai-compatible", {
  baseUrl: "http://localhost:8080/v1",
});

for (const model of lmStudioModels) {
  console.log(`${model.id} - ${model.ownedBy}`);
}
```

### Anthropic (Claude)

Returns hardcoded list of Claude models:

```typescript
const models = await AIFactory.getProviderModels("anthropic");

for (const model of models) {
  console.log(`${model.id} - Context: ${model.contextWindow} tokens`);
}

// Example output:
// claude-3-5-sonnet-20241022 - Context: 200000 tokens
// claude-3-5-haiku-20241022 - Context: 200000 tokens
// claude-3-opus-20240229 - Context: 200000 tokens
```

### Google/Gemini

Fetches models via API:

```typescript
const models = await AIFactory.getProviderModels("google", { apiKey: "your-api-key" });

for (const model of models) {
  console.log(model.id);
}

// Example output:
// gemini-1.5-pro
// gemini-1.5-flash
// text-embedding-004
```

### Groq

Fetches models via API:

```typescript
const models = await AIFactory.getProviderModels("groq", { apiKey: "your-api-key" });

for (const model of models) {
  console.log(model.id);
}

// Example output:
// mixtral-8x7b-32768
// llama3-70b-8192
// llama3-8b-8192
```

### Mistral

Fetches models via API:

```typescript
const models = await AIFactory.getProviderModels("mistral", { apiKey: "your-api-key" });

for (const model of models) {
  console.log(model.id);
}

// Example output:
// mistral-large-latest
// mistral-medium-latest
// mistral-small-latest
```

### Ollama

Fetches locally available models:

```typescript
const models = await AIFactory.getProviderModels("ollama", {
  baseUrl: "http://localhost:11434", // Optional, defaults to localhost:11434
});

for (const model of models) {
  console.log(model.id);
}

// Example output (your local models):
// llama3.2
// codellama
// mistral
```

### Jina

Returns hardcoded list of embedding and reranking models:

```typescript
const models = await AIFactory.getProviderModels("jina");

for (const model of models) {
  console.log(model.id);
}

// Example output:
// jina-embeddings-v3
// jina-embeddings-v2-base-en
// jina-reranker-v2-base-multilingual
```

### Voyage

Returns hardcoded list of embedding and reranking models:

```typescript
const models = await AIFactory.getProviderModels("voyage");

for (const model of models) {
  console.log(model.id);
}

// Example output:
// voyage-3
// voyage-3-lite
// voyage-code-3
// rerank-2
// rerank-2-lite
```

### Cohere

Fetches models via API (language and embedding):

```typescript
const models = await AIFactory.getProviderModels("cohere", { apiKey: "your-api-key" });

for (const model of models) {
  console.log(model.id);
}
```

## Provider Support Matrix

| Provider | Discovery Method | Type Filtering | Authentication Required |
|----------|------------------|----------------|-------------------------|
| **OpenAI** | API | ✅ Yes | ✅ API Key |
| **OpenAI-Compatible** | API | ❌ No | ⚠️ Optional |
| **Anthropic** | Hardcoded | ❌ No | ❌ No |
| **Google** | API | ❌ No | ✅ API Key |
| **Groq** | API | ❌ No | ✅ API Key |
| **Mistral** | API | ❌ No | ✅ API Key |
| **Ollama** | API (Local) | ❌ No | ❌ No |
| **Jina** | Hardcoded | ❌ No | ❌ No |
| **Voyage** | Hardcoded | ❌ No | ❌ No |
| **Cohere** | API | ❌ No | ✅ API Key |

## Use Cases

### Model Selection UI

Build a UI for users to select models:

```typescript
async function getAvailableModels(provider: string, apiKey?: string) {
  try {
    const models = await AIFactory.getProviderModels(provider, { apiKey });
    return models.map((m) => ({ id: m.id, name: m.id }));
  } catch (error) {
    console.error(`Error fetching models: ${error}`);
    return [];
  }
}

// Usage in a web app (e.g. Express/Hono handler)
app.get("/api/models", async (req, res) => {
  const provider = req.query.provider as string;
  const apiKey = req.headers["x-api-key"] as string | undefined;

  const models = await getAvailableModels(provider, apiKey);
  res.json(models);
});
```

### Feature Detection

Check if a provider supports specific models:

```typescript
async function supportsModel(provider: string, modelId: string, apiKey?: string) {
  const models = await AIFactory.getProviderModels(provider, { apiKey });
  return models.some((m) => m.id === modelId);
}

// Usage
if (await supportsModel("openai", "gpt-4", "your-key")) {
  console.log("GPT-4 is available!");
} else {
  console.log("GPT-4 is not available, falling back...");
}
```

### Model Comparison

Compare available models across providers:

```typescript
async function compareProviders(
  providers: string[],
  apiKeys: Record<string, string | undefined>,
) {
  const results: Record<string, string[] | string> = {};

  for (const provider of providers) {
    try {
      const models = await AIFactory.getProviderModels(provider, {
        apiKey: apiKeys[provider],
      });
      results[provider] = models.map((m) => m.id);
    } catch (error) {
      results[provider] = `Error: ${error}`;
    }
  }

  return results;
}

// Usage
const providers = ["openai", "anthropic", "google"];
const apiKeys = {
  openai: "sk-...",
  google: "AIza...",
  anthropic: undefined, // anthropic doesn't need a key for model discovery
};

const comparison = await compareProviders(providers, apiKeys);
for (const [provider, models] of Object.entries(comparison)) {
  console.log(`\n${provider}:`);
  if (typeof models === "string") {
    console.log(`  ${models}`);
  } else {
    for (const model of models) {
      console.log(`  - ${model}`);
    }
  }
}
```

### Automated Model Selection

Automatically select the best available model:

```typescript
/**
 * Get the best available model from a list of preferences.
 *
 * @param provider Provider name
 * @param preferredModels List of model IDs in order of preference
 * @param apiKey Optional API key
 */
async function getBestModel(
  provider: string,
  preferredModels: string[],
  apiKey?: string,
) {
  const availableModels = await AIFactory.getProviderModels(provider, { apiKey });
  const availableIds = new Set(availableModels.map((m) => m.id));

  for (const preferred of preferredModels) {
    if (availableIds.has(preferred)) {
      return preferred;
    }
  }

  // Fallback to first available model
  return availableModels[0]?.id ?? null;
}

// Usage
const preferred = ["gpt-4-turbo", "gpt-4", "gpt-3.5-turbo"];
const modelId = await getBestModel("openai", preferred, "your-key");

if (modelId) {
  const model = AIFactory.createLanguage("openai", modelId);
  console.log(`Using model: ${modelId}`);
} else {
  console.log("No models available!");
}
```

### Local Model Detection

Check what models are installed locally:

```typescript
async function getLocalOllamaModels() {
  try {
    const models = await AIFactory.getProviderModels("ollama");
    return models.map((m) => m.id);
  } catch (error) {
    console.error(`Ollama not running or error: ${error}`);
    return [];
  }
}

// Usage
const localModels = await getLocalOllamaModels();
if (localModels.length > 0) {
  console.log("Available local models:");
  for (const model of localModels) {
    console.log(`  - ${model}`);
  }
} else {
  console.log("No local models found. Please pull some models with 'ollama pull'");
}
```

### Configuration Validation

Validate configuration before deployment:

```typescript
interface ServiceConfig {
  provider: string;
  model: string;
  apiKey?: string;
}

async function validateDeploymentConfig(config: Record<string, ServiceConfig>) {
  const errors: string[] = [];

  for (const [service, settings] of Object.entries(config)) {
    try {
      const models = await AIFactory.getProviderModels(settings.provider, {
        apiKey: settings.apiKey,
      });
      const availableIds = new Set(models.map((m) => m.id));

      if (!availableIds.has(settings.model)) {
        errors.push(
          `${service}: Model '${settings.model}' not available in ${settings.provider}`,
        );
      }
    } catch (error) {
      errors.push(`${service}: Error checking ${settings.provider} - ${error}`);
    }
  }

  return errors;
}

// Usage
const deploymentConfig = {
  chatService: {
    provider: "openai",
    model: "gpt-4",
    apiKey: "sk-...",
  },
  embeddingService: {
    provider: "voyage",
    model: "voyage-3",
  },
};

const errors = await validateDeploymentConfig(deploymentConfig);
if (errors.length > 0) {
  console.log("Configuration errors:");
  for (const error of errors) {
    console.log(`  - ${error}`);
  }
} else {
  console.log("Configuration validated successfully!");
}
```

## Advanced Features

### Model Metadata

Access detailed model information (when available):

```typescript
const models = await AIFactory.getProviderModels("openai", { apiKey: "your-api-key" });

for (const model of models) {
  console.log(`ID: ${model.id}`);
  console.log(`  Owner: ${model.ownedBy}`);
  if (model.contextWindow != null) {
    console.log(`  Context: ${model.contextWindow} tokens`);
  }
  if (model.type != null) {
    console.log(`  Type: ${model.type}`);
  }
}
```

### Filtering and Sorting

Filter and sort discovered models:

```typescript
async function getSortedModels(
  provider: string,
  options: {
    apiKey?: string;
    filterFn?: (m: Model) => boolean;
    sortKey?: (m: Model) => string;
  } = {},
) {
  let models = await AIFactory.getProviderModels(provider, { apiKey: options.apiKey });

  // Apply filter
  if (options.filterFn) {
    models = models.filter(options.filterFn);
  }

  // Apply sort
  if (options.sortKey) {
    const key = options.sortKey;
    models = [...models].sort((a, b) => key(a).localeCompare(key(b)));
  }

  return models;
}

// Get only GPT-4 models, sorted by name
const gpt4Models = await getSortedModels("openai", {
  apiKey: "your-key",
  filterFn: (m) => m.id.includes("gpt-4"),
  sortKey: (m) => m.id,
});

// Get embedding models
const embeddingModels = await getSortedModels("openai", {
  apiKey: "your-key",
  filterFn: (m) => m.id.includes("embedding"),
});
```

### Caching Strategy

The built-in cache expires after 1 hour. For custom caching:

```typescript
class ModelCache {
  private cache = new Map<string, { models: Model[]; timestamp: number }>();

  constructor(private ttlMinutes = 60) {}

  async getModels(provider: string, config: Record<string, unknown> = {}) {
    const cacheKey = `${provider}:${JSON.stringify(config)}`;

    // Check cache
    const entry = this.cache.get(cacheKey);
    if (entry && Date.now() - entry.timestamp < this.ttlMinutes * 60_000) {
      return entry.models;
    }

    // Fetch fresh data
    const models = await AIFactory.getProviderModels(provider, config);

    // Update cache
    this.cache.set(cacheKey, { models, timestamp: Date.now() });

    return models;
  }
}

// Usage
const cache = new ModelCache(30); // Custom 30-minute cache
const models = await cache.getModels("openai", { apiKey: "your-key" });
```

## Error Handling

### Handle Missing Credentials

```typescript
async function safeGetModels(provider: string, apiKey?: string) {
  try {
    return await AIFactory.getProviderModels(provider, { apiKey });
  } catch (error) {
    const message = String(error).toLowerCase();
    if (message.includes("authentication") || message.includes("api key")) {
      console.error(`Authentication error for ${provider}: ${error}`);
    } else {
      console.error(`Error fetching models from ${provider}: ${error}`);
    }
    return [];
  }
}

// Usage
const models = await safeGetModels("openai", "invalid-key");
if (models.length === 0) {
  console.log("Using fallback configuration...");
}
```

### Retry Logic

```typescript
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getModelsWithRetry(
  provider: string,
  config: Record<string, unknown> = {},
  maxRetries = 3,
) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await AIFactory.getProviderModels(provider, config);
    } catch (error) {
      if (attempt < maxRetries - 1) {
        const waitTime = 2 ** attempt; // Exponential backoff
        console.log(`Attempt ${attempt + 1} failed, retrying in ${waitTime}s...`);
        await sleep(waitTime * 1000);
      } else {
        throw error;
      }
    }
  }
}

// Usage
const models = await getModelsWithRetry("openai", { apiKey: "your-key" }, 3);
```

## Best Practices

### 1. Use Static Discovery

```typescript
// ✅ Good - Use static method
const models = await AIFactory.getProviderModels("openai", { apiKey: "your-key" });

// Instance-based listModels() is fine when you already have an instance,
// but avoid creating instances only to list models
```

### 2. Handle Errors Gracefully

```typescript
let models: Model[] = [];
try {
  models = await AIFactory.getProviderModels("openai", { apiKey: "your-key" });
} catch (error) {
  console.error(`Error: ${error}`);
  // Fallback to empty list
}
```

### 3. Cache Results Appropriately

```typescript
// The built-in 1-hour cache handles this automatically
// For a custom TTL, implement your own caching (see Caching Strategy above)
```

### 4. Validate Before Use

```typescript
const models = await AIFactory.getProviderModels("openai", { apiKey: "your-key" });
if (models.length === 0) {
  throw new Error("No models available");
}

const modelIds = new Set(models.map((m) => m.id));
if (!modelIds.has("gpt-4")) {
  throw new Error("Required model not available");
}
```

### 5. Document Provider Requirements

```typescript
/**
 * Get available models from provider.
 *
 * Requirements:
 * - OpenAI: Requires apiKey
 * - Anthropic: No API key needed for discovery
 * - Ollama: Requires local Ollama installation
 * - OpenAI-compatible: Requires baseUrl
 */
async function getModels(provider: string) {
  // Implementation
}
```

## See Also

- [Language Model Capabilities](../capabilities/llm.md) - LLM features overview
- [Embedding Capabilities](../capabilities/embedding.md) - Embedding features
- [Provider Guides](../providers/) - Provider-specific documentation
