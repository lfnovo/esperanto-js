# Timeout Configuration

## Overview

Esperanto provides flexible timeout configuration across all provider types with intelligent defaults and multiple configuration methods. This allows you to optimize for different use cases, from real-time applications requiring quick responses to batch processing with longer-running operations.

Timeouts are expressed in **seconds**, matching the Python library. Under the hood, timeouts are enforced with the standard `AbortSignal` mechanism on `fetch` requests.

## Default Timeouts

Different provider types have optimized default timeouts based on typical operation duration:

| Provider Type | Default Timeout | Typical Use Case |
|--------------|-----------------|------------------|
| **Language Models** | 60 seconds | Chat completions, text generation |
| **Embedding** | 60 seconds | Text embeddings, semantic search |
| **Reranking** | 60 seconds | Search result reranking |
| **Speech-to-Text** | 300 seconds (5 min) | Audio transcription |
| **Text-to-Speech** | 300 seconds (5 min) | Audio generation |

## Configuration Methods

Configure timeouts using two methods with a clear priority hierarchy:

### 1. Config Object (Highest Priority)

The most explicit and recommended method - set `timeout` in the config object:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// LLM with custom timeout
const model = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 120, // 2 minutes
});

// Embedding with custom timeout
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small", {
  timeout: 90, // 1.5 minutes
});

// Speech-to-Text with longer timeout for large files
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1", {
  timeout: 600, // 10 minutes
});
```

### 2. Environment Variables

Set global defaults for all instances of a provider type:

```bash
# Set environment variables
export ESPERANTO_LLM_TIMEOUT=90          # 90 seconds for all LLM providers
export ESPERANTO_EMBEDDING_TIMEOUT=120   # 2 minutes for all embedding providers
export ESPERANTO_RERANKER_TIMEOUT=75     # 75 seconds for all reranker providers
export ESPERANTO_STT_TIMEOUT=600         # 10 minutes for all STT providers
export ESPERANTO_TTS_TIMEOUT=400         # 6.5 minutes for all TTS providers
```

```typescript
// These will use environment variable defaults
const model = AIFactory.createLanguage("openai", "gpt-4"); // Uses ESPERANTO_LLM_TIMEOUT
const embedder = AIFactory.createEmbedding("voyage", "voyage-2"); // Uses ESPERANTO_EMBEDDING_TIMEOUT
```

## Priority Order

Configuration resolves in this priority order (highest to lowest):

1. **Config parameter** - Explicit `timeout` in the config object
2. **Environment variable** - Global default for provider type
3. **Provider type default** - Built-in default (60s or 300s)

```typescript
// Example: Final timeout will be 150 seconds (config overrides env var)
// Even if ESPERANTO_LLM_TIMEOUT=90 is set
const model = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 150, // This takes precedence
});
```

## Per-Call Cancellation with AbortSignal

Beyond the instance-level timeout, request methods accept an `AbortSignal` via the `signal` option — `chatComplete`, `transcribe`, `generateSpeech`, and `rerank` all support it. This lets you cancel individual in-flight requests or set per-call deadlines:

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4");

// Per-call deadline (independent of the instance timeout)
const response = await model.chatComplete(messages, {
  signal: AbortSignal.timeout(15_000), // milliseconds, standard Web API
});

// Manual cancellation (e.g. user clicked "stop")
const controller = new AbortController();
const promise = model.chatComplete(messages, { signal: controller.signal });
// later...
controller.abort();
```

## Validation

All timeout values are validated with clear error messages to prevent common mistakes:

### Valid Range

- **Minimum**: 1 second
- **Maximum**: 3600 seconds (1 hour)

### Type Checking

Timeouts must be numbers:

```typescript
// ✅ Valid timeouts
AIFactory.createLanguage("openai", "gpt-4", { timeout: 30 });
AIFactory.createLanguage("openai", "gpt-4", { timeout: 30.5 });
AIFactory.createLanguage("openai", "gpt-4", { timeout: 120 });

// ❌ Invalid timeouts - will throw an Error
AIFactory.createLanguage("openai", "gpt-4", { timeout: -1 });    // negative
AIFactory.createLanguage("openai", "gpt-4", { timeout: 0 });     // zero
AIFactory.createLanguage("openai", "gpt-4", { timeout: 4000 });  // too large
```

### Error Messages

```typescript
// Error for out-of-range values
try {
  const model = AIFactory.createLanguage("openai", "gpt-4", { timeout: -1 });
} catch (error) {
  console.log((error as Error).message);
  // "Timeout must be between 1 and 3600 seconds, got -1"
}
```

### Exported Helpers

The timeout utilities are exported for programmatic use:

```typescript
import {
  getTimeout,
  validateTimeout,
  DEFAULT_TIMEOUTS,
  TIMEOUT_ENV_VARS,
} from "@lfnovo/esperanto";

// Resolve the effective timeout for a provider type
// (config > env var > default)
const seconds = getTimeout("language", { timeout: 120 }); // 120

// Validate a value (throws on invalid input)
validateTimeout(90);

// Inspect defaults and env var names
console.log(DEFAULT_TIMEOUTS);  // { language: 60, embedding: 60, reranker: 60, ... }
console.log(TIMEOUT_ENV_VARS);  // { language: "ESPERANTO_LLM_TIMEOUT", ... }
```

## Production Use Cases

### Real-time Applications

Short timeouts for interactive applications:

```typescript
// Chatbot with quick response requirement
const chatbot = AIFactory.createLanguage("groq", "mixtral-8x7b-32768", {
  timeout: 30, // 30 seconds max - fast inference
});

// Real-time embedding for instant search
const searchEmbedder = AIFactory.createEmbedding("voyage", "voyage-2", {
  timeout: 20, // 20 seconds
});
```

### Batch Processing

Longer timeouts for bulk operations:

```typescript
// Batch embedding of large datasets
const batchEmbedder = AIFactory.createEmbedding("openai", "text-embedding-3-large", {
  timeout: 300, // 5 minutes for large batches
});

// Process thousands of documents
const documents = await loadDocuments(); // Large dataset
const embeddings = await batchEmbedder.embed(documents);
```

### Audio Processing

Extended timeouts for long audio files:

```typescript
// Transcribe hour-long meetings
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1", {
  timeout: 900, // 15 minutes
});

// Transcribe large audio file
const transcript = await transcriber.transcribe("meeting.mp3");

// Generate long-form audio content
const speaker = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2", {
  timeout: 600, // 10 minutes for long narrations
});
```

### Background Jobs

Maximum timeout for background processing:

```typescript
// Long-running document analysis
const analyzer = AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022", {
  timeout: 3600, // 1 hour max
});

// Process in background
async function processDocument(doc: string) {
  const messages = [{ role: "user", content: `Analyze this document: ${doc}` }];
  return analyzer.chatComplete(messages);
}
```

### Microservices Architecture

Different timeouts for different service tiers:

```typescript
// Centralized timeout configuration
const AIServiceConfig = {
  // Quick operations
  QUICK_TIMEOUT: 15,

  // Standard operations
  STANDARD_TIMEOUT: 60,

  // Long operations
  LONG_TIMEOUT: 300,

  createQuickLlm(provider: string, model: string) {
    return AIFactory.createLanguage(provider, model, {
      timeout: this.QUICK_TIMEOUT,
    });
  },

  createStandardEmbedder(provider: string, model: string) {
    return AIFactory.createEmbedding(provider, model, {
      timeout: this.STANDARD_TIMEOUT,
    });
  },

  createBatchTranscriber(provider: string) {
    return AIFactory.createSpeechToText(provider, undefined, {
      timeout: this.LONG_TIMEOUT,
    });
  },
};

// Usage in services
const quickChat = AIServiceConfig.createQuickLlm("groq", "llama3-8b-8192");
const standardEmbedder = AIServiceConfig.createStandardEmbedder("openai", "text-embedding-3-small");
const batchTranscriber = AIServiceConfig.createBatchTranscriber("openai");
```

### Load Testing

Adjust timeouts for different load scenarios:

```typescript
// Normal load
const normalModel = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 60,
});

// High load - shorter timeout to fail fast
const highLoadModel = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 30, // Fail faster under load
});

// Low priority background tasks - longer timeout
const backgroundModel = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 180, // More patient for background work
});
```

## Environment-Specific Configuration

### Development

More generous timeouts for debugging:

```bash
# .env.development
ESPERANTO_LLM_TIMEOUT=300
ESPERANTO_EMBEDDING_TIMEOUT=180
ESPERANTO_STT_TIMEOUT=900
```

### Production

Tighter timeouts for reliability:

```bash
# .env.production
ESPERANTO_LLM_TIMEOUT=60
ESPERANTO_EMBEDDING_TIMEOUT=45
ESPERANTO_STT_TIMEOUT=300
```

### Testing

Very short timeouts to catch issues early:

```bash
# .env.test
ESPERANTO_LLM_TIMEOUT=10
ESPERANTO_EMBEDDING_TIMEOUT=10
ESPERANTO_STT_TIMEOUT=30
```

### Loading Environment-Specific Config

```bash
# Bun (also loads .env automatically)
bun --env-file=.env.production app.ts

# Node
node --env-file=.env.production app.js
```

```typescript
// Models automatically use environment timeouts
const model = AIFactory.createLanguage("openai", "gpt-4");
// Uses timeout from ESPERANTO_LLM_TIMEOUT in the loaded env file
```

## Timeout Handling Strategies

### Retry with Exponential Backoff

```typescript
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function chatWithRetry(provider: string, modelName: string, maxRetries = 3) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      // Increase timeout with each retry: 60s, 120s, 240s
      const timeout = Math.min(60 * 2 ** attempt, 3600); // Cap at 1 hour

      const model = AIFactory.createLanguage(provider, modelName, { timeout });

      // Test the model
      const testMessages = [{ role: "user", content: "test" }];
      await model.chatComplete(testMessages);

      return model;
    } catch (error) {
      if (attempt < maxRetries - 1) {
        const waitTime = 2 ** attempt;
        console.log(`Timeout on attempt ${attempt + 1}, retrying in ${waitTime}s...`);
        await sleep(waitTime * 1000);
      } else {
        throw error;
      }
    }
  }
}

// Usage
const model = await chatWithRetry("openai", "gpt-4");
```

### Fallback to Faster Model

```typescript
interface ModelConfig {
  provider: string;
  modelName: string;
}

async function completeWithFallback(
  messages: ChatMessage[],
  primary: ModelConfig,
  fallback: ModelConfig,
) {
  try {
    // Try primary model with shorter timeout
    const model = AIFactory.createLanguage(primary.provider, primary.modelName, {
      timeout: 30,
    });
    return { response: await model.chatComplete(messages), used: "primary" };
  } catch (error) {
    // Fall back to faster model
    console.log("Primary model timeout, using fallback...");
    const model = AIFactory.createLanguage(fallback.provider, fallback.modelName, {
      timeout: 60,
    });
    return { response: await model.chatComplete(messages), used: "fallback" };
  }
}

// Usage
const primary = { provider: "anthropic", modelName: "claude-3-5-sonnet-20241022" };
const fallback = { provider: "groq", modelName: "mixtral-8x7b-32768" };

const { response, used } = await completeWithFallback(messages, primary, fallback);
console.log(`Used ${used} model`);
```

### Circuit Breaker Pattern

```typescript
class CircuitBreaker {
  private failureCount = 0;
  private lastFailureTime: number | null = null;
  private state: "closed" | "open" | "half-open" = "closed";

  constructor(
    private failureThreshold = 5,
    private timeoutDuration = 60, // seconds
  ) {}

  async call<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === "open") {
      if (Date.now() - (this.lastFailureTime ?? 0) > this.timeoutDuration * 1000) {
        this.state = "half-open";
      } else {
        throw new Error("Circuit breaker is OPEN");
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess() {
    this.failureCount = 0;
    this.state = "closed";
  }

  private onFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.failureThreshold) {
      this.state = "open";
    }
  }
}

// Usage
const breaker = new CircuitBreaker(3, 60);

const model = AIFactory.createLanguage("openai", "gpt-4", { timeout: 30 });

try {
  const response = await breaker.call(() =>
    model.chatComplete([{ role: "user", content: "Hello" }]),
  );
} catch (error) {
  console.log(`Circuit breaker prevented call: ${error}`);
}
```

## Monitoring and Logging

### Track Timeout Performance

```typescript
class TimedModel {
  private callTimes: number[] = [];

  constructor(
    private model: LanguageModel,
    private timeoutSeconds: number,
  ) {}

  async chatComplete(messages: ChatMessage[]) {
    const startTime = Date.now();
    try {
      const response = await this.model.chatComplete(messages);
      const elapsed = (Date.now() - startTime) / 1000;

      this.callTimes.push(elapsed);
      console.info(`Call completed in ${elapsed.toFixed(2)}s`);

      // Warn if approaching timeout
      if (elapsed > this.timeoutSeconds * 0.8) {
        console.warn(
          `Call took ${elapsed.toFixed(2)}s, approaching timeout of ${this.timeoutSeconds}s`,
        );
      }

      return response;
    } catch (error) {
      const elapsed = (Date.now() - startTime) / 1000;
      console.error(`Failed after ${elapsed.toFixed(2)}s`);
      throw error;
    }
  }

  getStats() {
    if (this.callTimes.length === 0) return null;

    return {
      count: this.callTimes.length,
      avg: this.callTimes.reduce((a, b) => a + b, 0) / this.callTimes.length,
      min: Math.min(...this.callTimes),
      max: Math.max(...this.callTimes),
    };
  }
}

// Usage
const baseModel = AIFactory.createLanguage("openai", "gpt-4", { timeout: 60 });
const timedModel = new TimedModel(baseModel, 60);

// Make calls
await timedModel.chatComplete([{ role: "user", content: "Hello" }]);

// Get statistics
const stats = timedModel.getStats();
console.log(`Average response time: ${stats?.avg.toFixed(2)}s`);
```

## Best Practices

### 1. Set Appropriate Defaults

```typescript
// ✅ Good - Reasonable defaults for use case
const chatModel = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 60, // Standard chat timeout
});

// ❌ Bad - Unnecessarily long timeout
const lazyModel = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 3600, // 1 hour for simple chat?
});
```

### 2. Use Environment Variables for Global Defaults

```bash
# Set sensible defaults in environment
export ESPERANTO_LLM_TIMEOUT=60
export ESPERANTO_EMBEDDING_TIMEOUT=45
```

```typescript
// Override only when needed
const standardModel = AIFactory.createLanguage("openai", "gpt-4"); // Uses env default

const longRunningModel = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 300, // Override for specific use case
});
```

### 3. Match Timeout to Provider Speed

```typescript
// Fast providers - shorter timeout
const groqModel = AIFactory.createLanguage("groq", "mixtral-8x7b-32768", {
  timeout: 30, // Groq is very fast
});

// Slower providers - longer timeout
const anthropicModel = AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022", {
  timeout: 120, // Claude can be slower
});
```

### 4. Consider Content Length

```typescript
// Short prompts - short timeout
const quickChat = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 30,
});

// Long documents or complex analysis - longer timeout
const documentAnalyzer = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 180,
});
```

### 5. Document Your Timeout Strategy

```typescript
/**
 * Centralized model creation with documented timeout strategy:
 *
 * - Quick operations (chat, simple queries): 30s
 * - Standard operations (analysis, generation): 60s
 * - Long operations (batch, complex tasks): 300s
 * - Audio operations: 600s
 */
const ModelFactory = {
  TIMEOUT_QUICK: 30,
  TIMEOUT_STANDARD: 60,
  TIMEOUT_LONG: 300,
  TIMEOUT_AUDIO: 600,

  createChatModel() {
    return AIFactory.createLanguage("openai", "gpt-4", {
      timeout: this.TIMEOUT_QUICK,
    });
  },

  createAnalysisModel() {
    return AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022", {
      timeout: this.TIMEOUT_STANDARD,
    });
  },
};
```

## See Also

- [Language Model Capabilities](../capabilities/llm.md) - LLM features and usage
- [Embedding Capabilities](../capabilities/embedding.md) - Embedding features
- [Speech-to-Text Capabilities](../capabilities/speech-to-text.md) - Transcription features
- [Text-to-Speech Capabilities](../capabilities/text-to-speech.md) - Audio generation features
- [OpenAI Provider](../providers/openai.md) - Provider-specific details
