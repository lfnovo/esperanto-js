# Changelog

All notable changes to this project will be documented in this file.

## [0.1.0] - 2026-07-11

Initial release: TypeScript port of the Python [esperanto](https://github.com/lfnovo/esperanto) library (feature parity target: esperanto 2.24.0).

### Added

- **AIFactory** with `createLanguage`, `createEmbedding`, `createSpeechToText`, `createTextToSpeech`, `createReranker` and static `getProviderModels` model discovery (1h TTL cache).
- **Language models** (async `chatComplete` + streaming `chatCompleteStream`): OpenAI, OpenAI-compatible, Anthropic, Google (Gemini), Vertex AI, Groq, Ollama, OpenRouter, Perplexity, Azure OpenAI, Mistral, Cohere — plus OpenAI-compatible profiles (DeepSeek, xAI, DashScope, MiniMax) and runtime profile registration.
- **Unified tool calling** across providers with optional JSON-schema validation (built-in validator, no dependencies).
- **Structured output**, `<think>` reasoning-trace helpers (`message.thinking`, `message.cleanedContent`), usage normalization.
- **Embeddings**: OpenAI, OpenAI-compatible, Google, Vertex, Ollama, Voyage, Mistral, Azure, Jina, OpenRouter, Cohere — with task-aware embedding support (`taskType`, `outputDimensions`, `lateChunking`).
- **Speech-to-text**: OpenAI, Groq, ElevenLabs, OpenAI-compatible, Azure, Google, Mistral, Deepgram.
- **Text-to-speech**: OpenAI, ElevenLabs, Google, Vertex, OpenAI-compatible, Azure, xAI, Mistral, Deepgram.
- **Rerankers**: Jina, Voyage, Cohere.
- Three-tier configuration (config object > env vars > defaults), timeout and SSL configuration compatible with the Python env vars (`ESPERANTO_LLM_TIMEOUT`, `ESPERANTO_SSL_VERIFY`, ...).

### Not ported (by design)

- `transformers` embedding/reranker providers (local torch models) — Esperanto TS is HTTP-only.
- `to_langchain()` conversions.
- Deprecated Python aliases (`create_llm`, `create_stt`, `create_tts`, `.models` property) — the TS API starts clean.
