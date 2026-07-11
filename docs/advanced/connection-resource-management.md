# Connection Resource Management

## HTTP Client Management

All Esperanto providers (LLM, Embedding, Reranker, STT, TTS) make their requests through the runtime's global `fetch`. Unlike the Python library — which manages `httpx` client objects that must be closed — there are **no HTTP client objects to create, close, or wrap in context managers** in the TypeScript port.

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// No client lifecycle to manage
const model = AIFactory.createLanguage("openai", "gpt-4");
const response = await model.chatComplete(messages);

// Nothing to close - the runtime handles connection pooling
// and keep-alive automatically (Bun and Node both do this for fetch)
```

This means:

- **No `close()` / `aclose()` methods** — they don't exist and aren't needed.
- **No context managers** — model instances are plain objects; let them go out of scope.
- **Connection reuse is automatic** — the runtime's fetch implementation pools and reuses connections across requests, including for long-running servers with high request volumes.

## What You Still Control

While there is no client lifecycle, two related concerns remain in your hands:

### Timeouts

Every provider enforces a configurable request timeout (60s for LLM/embedding/reranker, 300s for STT/TTS by default):

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 120, // seconds
});
```

See [Timeout Configuration](./timeout-configuration.md) for the full priority rules and environment variables.

### Cancelling In-Flight Requests

To release a connection early — for example when a user navigates away or a request is superseded — pass an `AbortSignal` via the per-call `signal` option. It is supported on `chatComplete`, `transcribe`, `generateSpeech`, and `rerank`:

```typescript
const controller = new AbortController();

const promise = model.chatComplete(messages, { signal: controller.signal });

// Cancel whenever needed - the underlying fetch is aborted immediately
controller.abort();
```

For a per-call deadline, use the standard helper:

```typescript
const response = await model.chatComplete(messages, {
  signal: AbortSignal.timeout(15_000), // milliseconds
});
```

## Long-Running Applications

For web servers and daemons, simply create model instances once and reuse them — no shutdown hook is required for Esperanto itself:

```typescript
class AIService {
  private model = AIFactory.createLanguage("openai", "gpt-4");

  process(messages: ChatMessage[]) {
    return this.model.chatComplete(messages);
  }

  // No shutdown() needed - there are no clients to close
}
```

## See Also

- [Timeout Configuration](./timeout-configuration.md) - Request timeout controls
- [Python Differences](../python-differences.md) - Full list of differences from the Python library
