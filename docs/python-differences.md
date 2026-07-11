# Differences from the Python Library

Esperanto TS (`@lfnovo/esperanto`) is a faithful port of the Python [esperanto](https://github.com/lfnovo/esperanto) library. The provider surface, configuration hierarchy, environment variables, and response shapes match the Python library — with names converted to camelCase. A few things are intentionally different.

## Naming and Async

- **camelCase everywhere**: `chat_complete` → `chatComplete`, `max_tokens` → `maxTokens`, `relevance_score` → `relevanceScore`, `top_k` → `topK`, and so on.
- **Async only**: there is no sync/async method pair like Python's `chat_complete` / `achat_complete`. Every network method is async and returns a `Promise`:

```typescript
const response = await model.chatComplete(messages);

for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

- **Embeddings return plain arrays**: `await model.embed(texts)` returns `number[][]` (one vector per input text), not a response object with `.data[0].embedding`.

## Not Ported

### Transformers provider (local models)

The Python library ships a `transformers` provider that runs local PyTorch models for embeddings and reranking (Qwen, CrossEncoder, BAAI, Jina, Mixedbread, ...). The TS port is **HTTP-only** — there is no local-model provider and no torch dependency. If you need local models, either:

- Run them behind a local server with an OpenAI-compatible API (Ollama, LM Studio, vLLM) and use the [`openai-compatible`](./providers/openai-compatible.md) or [`ollama`](./providers/ollama.md) provider, or
- Use the Python library.

### LangChain integration

Python's `model.to_langchain()` conversion is not in the TS port. There is no LangChain.js bridge; use the models directly.

## Behavior Differences

### SSL verification on Node vs Bun

`verifySsl: false` and `sslCaBundle` (and their `ESPERANTO_SSL_VERIFY` / `ESPERANTO_SSL_CA_BUNDLE` environment variables) are **fully honored on Bun**, whose `fetch` supports per-request TLS options.

On plain **Node.js**, the settings are accepted (and the insecure warning is still emitted) but Node's global `fetch` (undici) does not support per-request TLS overrides, so they have limited effect. On Node, fall back to the platform-level knobs:

```bash
# Node-level equivalents (process-wide)
NODE_TLS_REJECT_UNAUTHORIZED=0 node app.js   # disable verification (insecure)
NODE_EXTRA_CA_CERTS=/path/to/ca.pem node app.js  # custom CA bundle
```

### Tool call validation

`validateToolCalls: true` on `chatComplete` validates tool call arguments against each tool's JSON Schema using a **built-in JSON-Schema-subset validator**. Unlike Python, no extra dependency is needed (Python requires `pip install jsonschema`). Validation failures throw `ToolCallValidationError` with `toolName` and `errors` fields. As in Python, validation is not available while streaming.

## Everything Else Matches

- Same provider names, same factory pattern (`AIFactory.createLanguage("openai", "gpt-4o", { ... })`).
- Same environment variables (`OPENAI_API_KEY`, `ESPERANTO_LLM_TIMEOUT`, `ESPERANTO_SSL_VERIFY`, ...).
- Same configuration priority: config object > environment variables > defaults.
- Same timeout semantics (seconds; 60s default, 300s for STT/TTS; max 3600).
- Same normalized response objects, including `message.thinking` / `message.cleanedContent` for reasoning models and 0-1 normalized reranker scores.
