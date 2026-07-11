# Architecture & Design Principles

This document defines the core design principles that guide Esperanto TS's development. It is a faithful adaptation of the Python library's [ARCHITECTURE.md](https://github.com/lfnovo/esperanto/blob/main/ARCHITECTURE.md), translated to TypeScript idioms. **Please read this before contributing.**

## Core Principle: Provider Parity

Esperanto's entire value proposition is a **consistent, provider-agnostic interface**. Users can switch providers by changing one parameter, with identical code otherwise:

```ts
// Same code, different provider — this is the promise
let model = AIFactory.createLanguage('openai', 'gpt-4o');
model = AIFactory.createLanguage('anthropic', 'claude-sonnet-4-20250514');
model = AIFactory.createLanguage('google', 'gemini-2.0-flash');

const response = await model.chatComplete(messages); // identical API for all
```

This means:

1. **New features must work across all (or most) providers.** If a feature only makes sense for one provider, it probably doesn't belong in the public interface. Open an issue to discuss the cross-provider design before implementing.

2. **Interface consistency > feature count.** We'd rather ship a feature later with full provider support than ship it early for one provider. Partial implementations create an inconsistent API surface that breaks the core promise.

3. **Graceful degradation when needed.** Some providers genuinely can't support certain features. In those rare cases, throw a clear error — never silently ignore or return unexpected results. The user should always know what to expect.

## TypeScript Translation Decisions

The port keeps the Python library's design principles (HTTP whenever possible, async, single interface) while adopting TypeScript-native patterns:

- **Async-only API.** Python's sync/async method pairs (`chat_complete`/`achat_complete`) collapse into single async methods (`chatComplete`). TypeScript is async by nature; a sync HTTP surface would be a step backwards.
- **Streaming as a separate method.** Python overloads `chat_complete(stream=True)` and changes the return type; TypeScript models this as `chatComplete()` → `Promise<ChatCompletion>` and `chatCompleteStream()` → `AsyncGenerator<ChatCompletionChunk>`, so both are fully typed with no unions.
- **Native `fetch`, zero runtime dependencies.** Python uses httpx clients; the TS port performs one `fetch` per request with `AbortSignal.timeout`. No SDKs, no HTTP library, no validation library.
- **camelCase public surface.** Config keys, response fields and options are camelCase (`maxTokens`, `relevanceScore`, `toolCalls`). Wire payloads keep each provider's native format. Environment variable names are unchanged from Python (`OPENAI_API_KEY`, `ESPERANTO_LLM_TIMEOUT`, ...).
- **Interfaces over data classes; classes only where behavior lives.** Response types are plain interfaces except where the Python types carry computed properties (`Message.thinking`, `ChatCompletion.content`, `RerankResponse.topResult`), which stay as lightweight classes with getters.
- **Static registries instead of dynamic imports.** Python imports provider modules lazily to isolate optional SDK dependencies. With zero dependencies there is nothing to isolate, so providers are statically registered per capability (`src/providers/*/registry.ts`) — simpler and tree-shake friendly.
- **Out of scope**: the `transformers` providers (local torch models) and `to_langchain()` conversion. Esperanto TS is HTTP-only; LangChain.js interop may come later as an optional package.

## Parameter Handling

### Model Quirks vs Unsupported Features

Distinguish **unsupported features** from **model-specific quirks**:

- When a provider can't support a feature at all (e.g. no streaming), throw a clear error.
- When a model has a request-shape quirk that breaks an otherwise-supported parameter (e.g. Claude 4.x rejecting `temperature` + `topP` together), the provider's request-builder sanitizes the request silently. Users should not need to know per-model quirks.

**Why:** Throwing forces users to know which model has which quirk, which defeats the parity promise. But silently dropping a *feature* the provider doesn't support would mislead users into thinking it ran. The split keeps both honest.

### Hot-Swap-First Defaults

Esperanto's defaults must make provider hot-swap "just work." Where the underlying provider's native default would break the parity promise (e.g. Ollama's 2048 `num_ctx` failing typical chat that worked on cloud providers), Esperanto picks a workable default — even if that overrides the provider's default. Users can always override via config or per-call.

### Demand-Driven Abstraction Extension

Extend abstractions (profile systems, base classes, parameter surfaces) only when there's concrete demand — typically two or more provider requests for the same shape. Don't pre-emptively generalize.

### Prefer OpenAI-Compatible

When a provider offers both OpenAI-compatible and a native endpoint, integrate via the OpenAI-compatible path. Native-format integrations are reserved for providers that genuinely lack an OpenAI-compatible endpoint.

### Per-item Metadata Escape Hatch

When normalizing collections of items returned by providers (transcription segments, search results, streaming chunks), expose only the **universal fields** as first-class typed attributes (e.g. `text`, `start`, `end`). Provider-specific extras (`avg_logprob`, `speaker`, `confidence`, etc.) go into an optional `metadata` record on the item itself.

### Unsupported Response Fields Stay `null`

When a provider's native endpoint genuinely doesn't return the data required to populate a common-type field (timestamped segments, word-level timing, etc.), leave the field as `null` and document the provider as "unsupported" for that feature. Do not synthesize the data via prompt-engineering, regex, or heuristic aggregation. `null` is the honest signal: "this provider can't honor the feature."

## Provider Tiers

### First-class Providers

Providers with a fundamentally different API that requires unique implementation logic: **OpenAI** (reference), **Anthropic**, **Google / Vertex AI**, **Azure**, **Ollama**, **Mistral**, **Cohere**. These justify their own provider class.

### Profile-based Providers (OpenAI-Compatible)

Providers that are OpenAI-compatible with a different `baseUrl` and API key are implemented as **profiles** — declarative config objects, not classes: **DeepSeek**, **xAI**, **DashScope (Qwen)**, **MiniMax**.

Profiles live in `src/providers/llm/profiles.ts`. Adding a new OpenAI-compatible provider is a config change, not a new class:

```ts
AIFactory.registerOpenAICompatibleProfile({
  name: 'together',
  baseUrl: 'https://api.together.xyz/v1',
  apiKeyEnv: 'TOGETHER_API_KEY',
  defaultModel: 'meta-llama/Llama-3-70b-chat-hf',
});
const model = AIFactory.createLanguage('together', 'meta-llama/Llama-3-70b-chat-hf');
```

### Extended Providers (OpenAI-Compatible with Custom Code)

Providers that are OpenAI-compatible but add unique behavior that can't be expressed as config keep their own class: **OpenRouter** (custom headers, selective response_format), **Perplexity** (web search parameters).

### When to Add a New Provider

1. **Is it OpenAI-compatible?** Add a profile — don't create a new class.
2. **Does it need custom behavior beyond baseUrl/apiKey/model filtering?** It may need a class extending `OpenAICompatibleLanguageModel`.
3. **Does it have a fundamentally different API?** Then it needs a first-class provider class.
4. **Can it support the full interface?** A provider that can't do streaming, tools, or structured output may not be ready for first-class support.

## Architecture Overview

### Provider Pattern

```
Base class (abstract interface)
  -> Provider implementation (API integration)
    -> Registry entry (discoverability)
      -> Common response types (consistency)
```

### Configuration Priority

Three-tier configuration system (highest to lowest priority):

1. **Config object**: `{ timeout: 120 }`
2. **Environment variables**: `ESPERANTO_LLM_TIMEOUT=90`
3. **Provider defaults**

### Response Types

| Type | Response |
|------|----------|
| Language | `ChatCompletion` / `ChatCompletionChunk` |
| Embedding | `number[][]` |
| Reranker | `RerankResponse` |
| Speech-to-Text | `TranscriptionResponse` |
| Text-to-Speech | `AudioResponse` |

This normalization is what enables the provider-agnostic interface.

## Testing Philosophy

- **Every provider must have unit tests** that mock `fetch` and verify the Esperanto response format (see `tests/helpers/mock-fetch.ts`).
- **Every feature must be tested across all providers that support it.** A feature that works for OpenAI but breaks on Anthropic is a bug, not a partial implementation.
- **Test the interface, not the internals.** Tests should verify that `chatComplete()` returns the right `ChatCompletion` regardless of provider.

Run the full suite before submitting:

```bash
bun test
bun run typecheck
```

## Key Design Decisions

### Why Not Just Wrap LangChain.js / Vercel AI SDK?

Esperanto is a lightweight, focused library. We control the interface, the response types, and the provider implementations. This gives us predictable behavior across providers, zero dependencies, first-class async support, and direct control over streaming, tool calling, and structured output formats.

### Why Zero Dependencies?

The Python library keeps provider SDKs optional; the TS port goes further — every provider is implemented over native `fetch`, so there is nothing to install beyond the library itself. Tool-call validation uses a built-in JSON-Schema-subset validator instead of a dependency.
