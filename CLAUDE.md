# Esperanto TS

TypeScript port of the Python [esperanto](https://github.com/lfnovo/esperanto) library: a unified, provider-agnostic interface for AI models (LLM, embedding, reranking, speech-to-text, text-to-speech) over plain HTTP. Runtime: Bun (works on Node ≥18). Zero runtime dependencies.

## Core Value Proposition

Users switch providers by changing one parameter, with identical code otherwise. **Consistency across providers is the main value proposition** — when adding features, maintain interface uniformity. Read ARCHITECTURE.md before contributing.

## Project Structure

```
src/
├── index.ts                 # Public API exports
├── factory.ts               # AIFactory
├── model-discovery.ts       # Static model discovery (+ src/discovery.ts functions)
├── types/                   # Shared types (response, tools, stt, tts, reranker, ...)
├── utils/                   # timeout, ssl, http (fetch + SSE/NDJSON), model-cache
└── providers/
    ├── base.ts              # BaseProvider (config, timeout/SSL, request helper)
    ├── llm/                 # base, registry, profiles + providers
    ├── embedding/           # base, registry + providers
    ├── reranker/            # base, registry + providers
    ├── stt/                 # base, registry + providers
    └── tts/                 # base, registry + providers
tests/                       # bun:test suites, mirror of src layout
tests/helpers/mock-fetch.ts  # fetch mocking helper used by all provider tests
```

## Key Conventions

- **Async-only**: single `chatComplete` / `embed` / `transcribe` / `generateSpeech` / `rerank` methods. Streaming is a separate method: `chatCompleteStream()` returning `AsyncGenerator<ChatCompletionChunk>`.
- **camelCase public API** (`maxTokens`, `toolCalls`, `relevanceScore`); wire payloads keep each provider's native format. Env var names identical to Python (`OPENAI_API_KEY`, `ESPERANTO_LLM_TIMEOUT`, ...).
- **HTTP via `this.request(url, { json | body, headers, method, signal })`** inherited from BaseProvider — one fetch per call; timeout (`AbortSignal.timeout`) and SSL resolved per the three-tier config priority (config > env > default). Errors via `this.raiseForStatus(response, 'Provider')` → plain `Error`.
- **Providers register statically** in `src/providers/<type>/registry.ts` and are exported from `src/index.ts`. OpenAI-compatible endpoints should be **profiles** (`src/providers/llm/profiles.ts`), not classes.
- **Out of scope**: transformers (local models) providers, `toLangchain`. Don't add runtime dependencies.

## Adding a New Provider

1. Read the base class for the capability + 2-3 sibling providers.
2. Create `src/providers/<type>/<name>.ts`; constructor `(modelName?, config = {})`: `super(...)` first, resolve `apiKey` (config > env), `baseUrl` (config > env > default via `this.normalizeBaseUrl`), throw a clear `Error` when the key is required and missing.
3. Implement all abstract methods; normalize responses to the common types (never return provider-native shapes).
4. Register in `registry.ts`, export from `src/index.ts`, add a discovery function in `src/discovery.ts` if applicable.
5. Write tests in `tests/providers/<type>/<name>.test.ts` using `mock-fetch.ts`; mirror sibling coverage.
6. Add docs in `docs/providers/<name>.md`.

## Validation Commands

```bash
bun test              # full suite (mocked fetch, no real API calls)
bun run typecheck     # tsc --noEmit
bun run build         # dist/ ESM + declarations
```

Both must be clean before a PR. There are no real-API tests in CI.

## Gotchas

- `Message`, `ChatCompletion`, `ChatCompletionChunk`, `RerankResponse` are classes (they carry getters like `.thinking` / `.content` / `.topResult`); construct them via `new`, everything else is a plain interface.
- STT segments/usage stay `null` when the provider doesn't return them — never synthesize (see ARCHITECTURE.md).
- Multipart uploads: pass `body: formData` to `this.request` and do NOT set Content-Type manually.
- `verifySsl: false` / `sslCaBundle` are fully honored on Bun (fetch `tls` extension); on plain Node they are accepted but require runtime-level configuration to take effect.
- Timeout values are in **seconds** (parity with Python), converted to ms internally.
