# Esperanto Documentation

Welcome to the Esperanto TS documentation! Esperanto provides a unified interface for interacting with multiple AI model providers through a consistent API — this is the TypeScript port of the Python [esperanto](https://github.com/lfnovo/esperanto) library, for Bun and Node.

## 🚀 Quick Links

- **[Quick Start Guide](./quickstart.md)** - Get started in 5 minutes
- **[Provider Comparison](./providers/README.md)** - Choose the right provider
- **[Configuration Guide](./configuration.md)** - Environment setup
- **[Differences from Python](./python-differences.md)** - What changed in the TS port
- **[Main README](../README.md)** - Project overview and installation

## 📚 Documentation Structure

### Capabilities (What Can I Do?)

Learn about each AI capability and how to use it:

- **[Language Models (LLM)](./capabilities/llm.md)** - Text generation, chat, reasoning
- **[Embeddings](./capabilities/embedding.md)** - Vector representations for semantic search
- **[Reranking](./capabilities/reranking.md)** - Improve search relevance
- **[Speech-to-Text](./capabilities/speech-to-text.md)** - Audio transcription
- **[Text-to-Speech](./capabilities/text-to-speech.md)** - Voice generation

### Features

- **[Tool Calling](./features/tool-calling.md)** - Let models call your functions

### Providers (How Do I Set This Up?)

Complete setup guides for each provider:

**Cloud API Providers:**
- [OpenAI](./providers/openai.md) - GPT-4, Embeddings, Whisper, TTS
- [Anthropic](./providers/anthropic.md) - Claude models
- [Google (GenAI)](./providers/google.md) - Gemini, Embeddings, STT, TTS
- [Groq](./providers/groq.md) - Fastest inference
- [Mistral](./providers/mistral.md) - European AI ([STT](./providers/mistral_stt.md), [TTS](./providers/mistral_tts.md))
- [DeepSeek](./providers/deepseek.md) - Cost-effective reasoning
- [Perplexity](./providers/perplexity.md) - Web-search LLM
- [xAI](./providers/xai.md) - Grok models
- [DashScope](./providers/dashscope.md) - Alibaba Qwen models
- [MiniMax](./providers/minimax.md) - MiniMax models
- [OpenRouter](./providers/openrouter.md) - 100+ models, one API
- [Cohere](./providers/cohere.md) - LLM, embeddings, reranking
- [Jina](./providers/jina.md) - Advanced embeddings & reranking
- [Voyage](./providers/voyage.md) - Specialized retrieval
- [ElevenLabs](./providers/elevenlabs.md) - Premium voice quality
- [Deepgram](./providers/deepgram.md) - Speech-to-text and Aura TTS voices

**Enterprise Providers:**
- [Azure OpenAI](./providers/azure.md) - Enterprise compliance
- [Vertex AI](./providers/vertex.md) - Google Cloud

**Local/Self-Hosted:**
- [Ollama](./providers/ollama.md) - Local model deployment
- [OpenAI-Compatible](./providers/openai-compatible.md) - LM Studio, vLLM, etc.
- [vLLM](./providers/vllm.md) - High-performance inference server

> Looking for the Python library's local `transformers` provider? It is not part of the TS port — see [Differences from Python](./python-differences.md).

**[📊 Provider Comparison Matrix](./providers/README.md)** - Compare all providers

### Advanced Topics

Deep dives into specialized features:

- **[Task-Aware Embeddings](./advanced/task-aware-embeddings.md)** - Optimize embeddings for specific tasks
- **[Timeout Configuration](./advanced/timeout-configuration.md)** - Request timeout management
- **[Model Discovery](./advanced/model-discovery.md)** - Discover available models
- **[Connection & Resource Management](./advanced/connection-resource-management.md)** - HTTP behavior, cancellation

## 🎯 Find What You Need

### By Goal

**"I want to generate text"**
→ [Language Models Guide](./capabilities/llm.md) → [Choose Provider](./providers/README.md)

**"I want semantic search"**
→ [Embeddings Guide](./capabilities/embedding.md) → [Reranking Guide](./capabilities/reranking.md)

**"I want voice capabilities"**
→ [Speech-to-Text Guide](./capabilities/speech-to-text.md) or [Text-to-Speech Guide](./capabilities/text-to-speech.md)

**"I need privacy/local deployment"**
→ [Ollama](./providers/ollama.md) or [OpenAI-Compatible](./providers/openai-compatible.md)

**"I need enterprise features"**
→ [Azure OpenAI](./providers/azure.md) or [Vertex AI](./providers/vertex.md)

**"I want the best quality"**
→ [OpenAI](./providers/openai.md) (GPT-4), [Anthropic](./providers/anthropic.md) (Claude), [ElevenLabs](./providers/elevenlabs.md) (voice)

**"I want the fastest responses"**
→ [Groq](./providers/groq.md)

**"I want cost optimization"**
→ [DeepSeek](./providers/deepseek.md), [Ollama](./providers/ollama.md), or [OpenRouter](./providers/openrouter.md)

### By Provider

**"How do I set up [Provider]?"**
→ Check [Providers directory](./providers/) for provider-specific guides

**"Which provider should I use?"**
→ [Provider Comparison Matrix](./providers/README.md)

**"What models are available?"**
→ See individual provider pages or use [Model Discovery](./advanced/model-discovery.md)

### By Feature

**"How do I use task-aware embeddings?"**
→ [Task-Aware Embeddings](./advanced/task-aware-embeddings.md)

**"How do I use tool calling?"**
→ [Tool Calling](./features/tool-calling.md)

**"How do I configure timeouts?"**
→ [Timeout Configuration](./advanced/timeout-configuration.md)

**"How do I use local models?"**
→ [Ollama](./providers/ollama.md) or [OpenAI-Compatible](./providers/openai-compatible.md)

## 💡 Common Patterns

### Single Provider Setup

Use one provider for all capabilities:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// OpenAI for everything
const llm = AIFactory.createLanguage("openai", "gpt-4o");
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1");
const speaker = AIFactory.createTextToSpeech("openai", "tts-1");
```

### Multi-Provider Setup

Choose best-in-class for each capability:

```typescript
// Best reasoning
const llm = AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022");

// Best embeddings with advanced features
const embedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3");

// Best voice quality
const speaker = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2");
```

### Local/Cloud Hybrid

Privacy-sensitive data locally, specialized tasks in cloud:

```typescript
// Local for privacy
const localLlm = AIFactory.createLanguage("ollama", "llama3.2");
const localEmbedder = AIFactory.createEmbedding("ollama", "mxbai-embed-large");

// Cloud for specialized needs
const cloudLlm = AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022");
```

## 📖 Documentation Conventions

### Code Examples

All examples use the **Factory pattern** (recommended):

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("provider", "model-name");
```

Direct instantiation is also supported (see individual capability guides).

### Environment Variables

Configure providers via environment variables (see [Configuration Guide](./configuration.md)). Bun loads `.env` files automatically; on Node use `node --env-file=.env`.

### Async Support

All model methods are async — await them (top-level await works on Bun and Node ESM):

```typescript
const response = await model.chatComplete(messages);

// Streaming
for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

Unlike the Python library, there are no separate sync/async method pairs — see [Differences from Python](./python-differences.md).

## 🆘 Getting Help

### Documentation Issues

- **Provider setup unclear?** → Check the provider page
- **Capability usage unclear?** → Check the capability guide
- **Feature not working?** → Check provider page troubleshooting section
- **Need examples?** → Every guide includes multiple examples

### Common Questions

**Q: Which provider should I use?**
→ See [Provider Comparison Matrix](./providers/README.md)

**Q: How do I get API keys?**
→ See Prerequisites section in each provider page

**Q: Can I use multiple providers?**
→ Yes! See Multi-Provider Setup above

**Q: Do I need to pay for everything?**
→ No! See [Ollama](./providers/ollama.md) and [OpenAI-Compatible](./providers/openai-compatible.md) for free/local options

**Q: How do I configure timeouts?**
→ See [Timeout Configuration](./advanced/timeout-configuration.md)

**Q: How does this differ from the Python library?**
→ See [Differences from Python](./python-differences.md)

### External Resources

- **GitHub**: [github.com/lfnovo/esperanto-js](https://github.com/lfnovo/esperanto-js)
- **npm**: [npmjs.com/package/@lfnovo/esperanto](https://www.npmjs.com/package/@lfnovo/esperanto)
- **Issues**: [github.com/lfnovo/esperanto-js/issues](https://github.com/lfnovo/esperanto-js/issues)
- **Python sibling**: [github.com/lfnovo/esperanto](https://github.com/lfnovo/esperanto)

## 📄 License

MIT License - See [LICENSE](../LICENSE) for details.

---

**Ready to get started?** → [Quick Start Guide](./quickstart.md)
