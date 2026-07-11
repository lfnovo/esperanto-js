# Configuration Guide

This guide covers all configuration options for Esperanto, including environment variables, parameters, and best practices.

## Environment Variables

Esperanto uses environment variables for API keys and provider configuration. The variable names are identical to the Python library.

### Using Environment Variables

**Option 1: Export in shell**
```bash
export OPENAI_API_KEY="sk-..."
export ANTHROPIC_API_KEY="sk-ant-..."
```

**Option 2: .env file**

Bun loads `.env` automatically; on Node use the built-in flag:

```bash
node --env-file=.env app.js
```

```typescript
// No loader code needed - the runtime provides the variables
import { AIFactory } from "@lfnovo/esperanto";
const model = AIFactory.createLanguage("openai", "gpt-4");
```

**Option 3: Direct configuration (not recommended for production)**
```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  apiKey: "sk-...",
});
```

## Provider Configuration

### Cloud API Providers

#### OpenAI
```bash
OPENAI_API_KEY=sk-...
```

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  apiKey: "sk-...", // Or from env var
  organization: "org-...", // Optional
  baseUrl: "https://api.openai.com/v1", // Optional custom endpoint
  temperature: 0.7,
  maxTokens: 1000,
  timeout: 60,
});
```

→ **[Full OpenAI Setup Guide](./providers/openai.md)**

#### Anthropic
```bash
ANTHROPIC_API_KEY=sk-ant-...
```

```typescript
const model = AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022", {
  apiKey: "sk-ant-...", // Or from env var
  temperature: 0.7,
  maxTokens: 1000,
  timeout: 60,
});
```

→ **[Full Anthropic Setup Guide](./providers/anthropic.md)**

#### Google (GenAI)
```bash
GOOGLE_API_KEY=...
# Optional: Override base URL
GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com
```

```typescript
const model = AIFactory.createLanguage("google", "gemini-pro", {
  apiKey: "...", // Or from env var
  timeout: 60,
});
```

→ **[Full Google Setup Guide](./providers/google.md)**

#### Groq
```bash
GROQ_API_KEY=...
```

→ **[Full Groq Setup Guide](./providers/groq.md)**

#### Mistral
```bash
MISTRAL_API_KEY=...
```

→ **[Full Mistral Setup Guide](./providers/mistral.md)**

#### DeepSeek
```bash
DEEPSEEK_API_KEY=...
```

→ **[Full DeepSeek Setup Guide](./providers/deepseek.md)**

#### Perplexity
```bash
PERPLEXITY_API_KEY=...
```

→ **[Full Perplexity Setup Guide](./providers/perplexity.md)**

#### xAI
```bash
XAI_API_KEY=...
```

→ **[Full xAI Setup Guide](./providers/xai.md)**

#### DashScope (Qwen)
```bash
DASHSCOPE_API_KEY=...
```

→ **[Full DashScope Setup Guide](./providers/dashscope.md)**

#### MiniMax
```bash
MINIMAX_API_KEY=...
```

→ **[Full MiniMax Setup Guide](./providers/minimax.md)**

#### OpenRouter
```bash
OPENROUTER_API_KEY=...
```

→ **[Full OpenRouter Setup Guide](./providers/openrouter.md)**

#### Jina
```bash
JINA_API_KEY=...
```

→ **[Full Jina Setup Guide](./providers/jina.md)**

#### Voyage
```bash
VOYAGE_API_KEY=...
```

→ **[Full Voyage Setup Guide](./providers/voyage.md)**

#### ElevenLabs
```bash
ELEVENLABS_API_KEY=...
```

→ **[Full ElevenLabs Setup Guide](./providers/elevenlabs.md)**

### Enterprise Providers

#### Azure OpenAI

**Generic configuration (works for all modalities):**
```bash
AZURE_OPENAI_API_KEY=...
AZURE_OPENAI_ENDPOINT=https://your-resource.openai.azure.com
AZURE_OPENAI_API_VERSION=2024-02-01
```

**Modality-specific configuration (takes precedence):**
```bash
# For LLM
AZURE_OPENAI_API_KEY_LLM=...
AZURE_OPENAI_ENDPOINT_LLM=...
AZURE_OPENAI_API_VERSION_LLM=...

# For Embeddings
AZURE_OPENAI_API_KEY_EMBEDDING=...
AZURE_OPENAI_ENDPOINT_EMBEDDING=...
AZURE_OPENAI_API_VERSION_EMBEDDING=...

# For Speech-to-Text
AZURE_OPENAI_API_KEY_STT=...
AZURE_OPENAI_ENDPOINT_STT=...
AZURE_OPENAI_API_VERSION_STT=...

# For Text-to-Speech
AZURE_OPENAI_API_KEY_TTS=...
AZURE_OPENAI_ENDPOINT_TTS=...
AZURE_OPENAI_API_VERSION_TTS=...
```

**Priority order:**
1. Modality-specific variables (highest)
2. Generic variables
3. Legacy variables (backward compatibility)

→ **[Full Azure Setup Guide](./providers/azure.md)**

#### Vertex AI

```bash
VERTEX_PROJECT=your-gcp-project-id
VERTEX_LOCATION=us-east5
GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
```

→ **[Full Vertex AI Setup Guide](./providers/vertex.md)**

### Local/Self-Hosted Providers

#### Ollama

```bash
OLLAMA_BASE_URL=http://localhost:11434
```

No API key needed. Requires Ollama installed locally.

→ **[Full Ollama Setup Guide](./providers/ollama.md)**

#### OpenAI-Compatible

**Generic configuration (works for all modalities):**
```bash
OPENAI_COMPATIBLE_BASE_URL=http://localhost:1234/v1
OPENAI_COMPATIBLE_API_KEY=...  # Optional, depends on endpoint
```

**Modality-specific configuration:**
```bash
# For LLM
OPENAI_COMPATIBLE_BASE_URL_LLM=http://localhost:1234/v1
OPENAI_COMPATIBLE_API_KEY_LLM=...

# For Embeddings
OPENAI_COMPATIBLE_BASE_URL_EMBEDDING=http://localhost:8080/v1
OPENAI_COMPATIBLE_API_KEY_EMBEDDING=...

# For Speech-to-Text
OPENAI_COMPATIBLE_BASE_URL_STT=http://localhost:9000/v1
OPENAI_COMPATIBLE_API_KEY_STT=...

# For Text-to-Speech
OPENAI_COMPATIBLE_BASE_URL_TTS=http://localhost:7000/v1
OPENAI_COMPATIBLE_API_KEY_TTS=...
```

**Use cases:**
- LM Studio (local LLM server)
- vLLM (high-performance inference)
- Local Ollama with OpenAI compatibility
- Custom OpenAI-compatible endpoints

→ **[Full OpenAI-Compatible Setup Guide](./providers/openai-compatible.md)**

> **Note:** The Python library's in-process `transformers` provider is not part of the TS port. Use Ollama or an OpenAI-compatible server for local models — see [Python differences](./python-differences.md).

## Timeout Configuration

Control request timeouts globally or per-provider-type. Timeouts are expressed in **seconds**, same as the Python library.

### Default Timeouts

- **LLM, Embedding, Reranking:** 60 seconds
- **Speech-to-Text, Text-to-Speech:** 300 seconds (5 minutes)

### Global Timeout Configuration

Set via environment variables:

```bash
# Override defaults for all providers
ESPERANTO_LLM_TIMEOUT=90           # 90 seconds for LLMs
ESPERANTO_EMBEDDING_TIMEOUT=120    # 2 minutes for embeddings
ESPERANTO_RERANKER_TIMEOUT=75      # 75 seconds for rerankers
ESPERANTO_STT_TIMEOUT=600          # 10 minutes for STT
ESPERANTO_TTS_TIMEOUT=400          # 6.5 minutes for TTS
```

### Per-Instance Configuration

Override via the config object:

```typescript
// Via config object (highest priority)
const model = AIFactory.createLanguage("openai", "gpt-4", {
  timeout: 120, // 2 minutes
});

// STT/TTS accept the same config key
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1", {
  timeout: 600, // 10 minutes
});
```

### Priority Order

1. **Config parameter** (highest priority)
2. **Environment variable** (`ESPERANTO_*_TIMEOUT`)
3. **Provider type default** (60s or 300s)

→ **[Full Timeout Configuration Guide](./advanced/timeout-configuration.md)**

## SSL Verification Configuration

Configure SSL certificate verification for providers using HTTPS connections. This is useful when connecting to local services with self-signed certificates.

### Default Behavior

SSL verification is **enabled by default** for security. All HTTPS connections verify SSL certificates using the system's certificate store.

### Platform Note: Bun vs Node

SSL options are fully honored on **Bun**, whose `fetch` supports per-request TLS options. On plain **Node**, the settings are accepted but Node's global `fetch` does not support per-request TLS overrides — use the Node-level fallbacks instead:

```bash
# Node fallbacks
NODE_TLS_REJECT_UNAUTHORIZED=0        # equivalent of verifySsl: false
NODE_EXTRA_CA_CERTS=/path/to/ca.pem   # equivalent of sslCaBundle
```

### Disabling SSL Verification

> **Security Warning:** Disabling SSL verification exposes you to man-in-the-middle attacks. Only disable for development/testing with local services. Esperanto emits a runtime warning when verification is disabled.

**Via environment variable:**

```bash
ESPERANTO_SSL_VERIFY=false
```

**Via config parameter:**

```typescript
const model = AIFactory.createLanguage("ollama", "llama3", {
  verifySsl: false,
});
```

### Using Custom CA Certificates

For self-signed certificates, the **recommended** approach is to specify a custom CA bundle instead of disabling verification:

**Via environment variable:**

```bash
ESPERANTO_SSL_CA_BUNDLE=/path/to/ca-bundle.pem
```

**Via config parameter:**

```typescript
const model = AIFactory.createLanguage("ollama", "llama3", {
  sslCaBundle: "/path/to/ca-bundle.pem",
});
```

### Priority Order

1. **Config parameter** `sslCaBundle` (highest priority)
2. **Config parameter** `verifySsl`
3. **Environment variable** `ESPERANTO_SSL_CA_BUNDLE`
4. **Environment variable** `ESPERANTO_SSL_VERIFY`
5. **Default** `true` (SSL verification enabled)

### Common Use Cases

**Local Ollama with reverse proxy (self-signed cert):**

```typescript
// Option 1: Disable verification (development only)
const insecureModel = AIFactory.createLanguage("ollama", "llama3", {
  baseUrl: "https://localhost:8443",
  verifySsl: false,
});

// Option 2: Use custom CA bundle (recommended)
const model = AIFactory.createLanguage("ollama", "llama3", {
  baseUrl: "https://localhost:8443",
  sslCaBundle: "/etc/ssl/certs/my-ca.pem",
});
```

**LM Studio behind Caddy proxy:**

```bash
# In .env
OPENAI_COMPATIBLE_BASE_URL=https://lmstudio.local
ESPERANTO_SSL_CA_BUNDLE=/path/to/caddy-ca.pem
```

```typescript
const model = AIFactory.createLanguage("openai-compatible", "my-model");
```

### SSL Configuration Applies To

All provider types:
- Language Models (LLM)
- Embedding Models
- Speech-to-Text (STT)
- Text-to-Speech (TTS)
- Rerankers

## Proxy Configuration

Esperanto uses the runtime's global `fetch`, so proxy behavior follows your runtime:

- **Bun:** honors the standard `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` environment variables automatically.
- **Node:** the built-in `fetch` does not read proxy environment variables by default. On Node >= 24 set `NODE_USE_ENV_PROXY=1` to enable them; on older versions configure a global proxy agent (e.g. undici's `EnvHttpProxyAgent`) at application startup.

### Environment Variables

```bash
# HTTP proxy (for http:// requests)
HTTP_PROXY=http://proxy.example.com:8080
http_proxy=http://proxy.example.com:8080

# HTTPS proxy (for https:// requests)
HTTPS_PROXY=http://proxy.example.com:8080
https_proxy=http://proxy.example.com:8080

# Hosts to bypass proxy (comma-separated)
NO_PROXY=localhost,127.0.0.1,.internal.com
no_proxy=localhost,127.0.0.1,.internal.com
```

Both uppercase and lowercase versions are supported.

### Proxy URL Formats

```bash
# HTTP proxy
HTTP_PROXY=http://proxy.example.com:8080

# HTTPS proxy (note: proxy URL is usually http://, not https://)
HTTPS_PROXY=http://proxy.example.com:8080

# Proxy with authentication
HTTP_PROXY=http://username:password@proxy.example.com:8080
```

### Common Use Cases

**Corporate network with proxy:**

```bash
# In .env
HTTP_PROXY=http://corporate-proxy.internal:3128
HTTPS_PROXY=http://corporate-proxy.internal:3128
NO_PROXY=localhost,127.0.0.1,.internal.com
```

```typescript
// All providers automatically use the proxy (Bun, or Node with proxy enabled)
const model = AIFactory.createLanguage("openai", "gpt-4");
const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small");
```

**Bypass proxy for local services:**

```bash
# In .env
HTTP_PROXY=http://proxy.example.com:8080
HTTPS_PROXY=http://proxy.example.com:8080
NO_PROXY=localhost,127.0.0.1,ollama.local
```

```typescript
// External APIs go through the proxy
const model = AIFactory.createLanguage("openai", "gpt-4");

// Local Ollama bypasses the proxy (if in NO_PROXY)
const localModel = AIFactory.createLanguage("ollama", "llama3");
```

## Common Parameters

### Language Models (LLM)

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  // Sampling parameters
  temperature: 0.7, // 0.0-2.0, creativity
  topP: 0.9, // Nucleus sampling
  maxTokens: 1000, // Response length limit

  // Output format
  structured: { type: "json" }, // JSON output mode
  // (for token-by-token output use model.chatCompleteStream())

  // Performance
  timeout: 60, // Request timeout in seconds

  // Authentication (if not using env vars)
  apiKey: "...",

  // Provider-specific
  organization: "...", // OpenAI only
  baseUrl: "...", // Custom endpoints
});
```

### Embeddings

```typescript
import { EmbeddingTaskType } from "@lfnovo/esperanto";

const embedder = AIFactory.createEmbedding("openai", "text-embedding-3-small", {
  // Performance
  timeout: 60,

  // Advanced (provider-specific)
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY, // Native on Jina, Google; emulated elsewhere
  lateChunking: true, // Jina only
  outputDimensions: 512, // Jina, OpenAI (some models)

  // Authentication
  apiKey: "...",
});
```

### Reranking

```typescript
const reranker = AIFactory.createReranker("jina", "jina-reranker-v2-base-multilingual", {
  timeout: 60,
  apiKey: "...",
});
```

### Speech-to-Text

```typescript
const transcriber = AIFactory.createSpeechToText("openai", "whisper-1", {
  timeout: 300, // Longer for audio processing
  apiKey: "...",
});

// Language and prompt are per-call options
const transcript = await transcriber.transcribe("audio.mp3", {
  language: "en", // ISO-639-1 code
  prompt: "Technical podcast about AI",
});
```

### Text-to-Speech

```typescript
const speaker = AIFactory.createTextToSpeech("openai", "tts-1", {
  timeout: 300, // Longer for audio generation
  voice: "nova", // Default voice
  apiKey: "...",
});
```

## Configuration Patterns

### Development vs Production

**Development:**
```bash
# .env.development
OPENAI_API_KEY=...
ESPERANTO_LLM_TIMEOUT=30  # Faster timeouts for testing
```

**Production:**
```bash
# .env.production
OPENAI_API_KEY=...
ESPERANTO_LLM_TIMEOUT=120  # Longer timeouts for reliability
```

Load environment-specific config:

```bash
# Bun
bun --env-file=.env.production app.ts

# Node
node --env-file=.env.production app.js
```

### Multi-Environment Setup

```typescript
function getModel() {
  if (process.env.ENV === "production") {
    // Production: OpenAI for quality
    return AIFactory.createLanguage("openai", "gpt-4");
  }
  // Development: Ollama for cost savings
  return AIFactory.createLanguage("ollama", "llama3.2");
}

const model = getModel();
```

### Provider Fallback

```typescript
function createLlmWithFallback() {
  try {
    return AIFactory.createLanguage("openai", "gpt-4", { timeout: 30 });
  } catch (error) {
    console.warn(`Primary failed: ${error}, falling back to Groq`);
    return AIFactory.createLanguage("groq", "mixtral-8x7b-32768");
  }
}

const model = createLlmWithFallback();
```

### Multi-Provider Configuration

```bash
# .env
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
JINA_API_KEY=...
ELEVENLABS_API_KEY=...
```

```typescript
// Use best provider for each task
const llm = AIFactory.createLanguage("anthropic", "claude-3-5-sonnet-20241022");
const embedder = AIFactory.createEmbedding("jina", "jina-embeddings-v3");
const speaker = AIFactory.createTextToSpeech("elevenlabs", "eleven_multilingual_v2");
```

## Best Practices

### Security

**DO:**
- ✅ Use environment variables for API keys
- ✅ Use `.env` file in development (add to `.gitignore`)
- ✅ Use secret management in production (AWS Secrets Manager, etc.)
- ✅ Rotate API keys regularly
- ✅ Use least-privilege keys when possible

**DON'T:**
- ❌ Hard-code API keys in source code
- ❌ Commit `.env` files to version control
- ❌ Share API keys in logs or error messages
- ❌ Use production keys in development

### Performance

- **Timeouts:** Set appropriate timeouts based on expected operation duration
- **Concurrency:** All methods are async — use `Promise.all` for concurrent requests
- **Cancellation:** Pass an `AbortSignal` via the per-call `signal` option to cancel in-flight requests
- **Caching:** Cache model instances when possible (AIFactory does this automatically)

### Error Handling

```typescript
import { AIFactory } from "@lfnovo/esperanto";

try {
  const model = AIFactory.createLanguage("openai", "gpt-4");
  const response = await model.chatComplete(messages);
} catch (error) {
  if (error instanceof Error && error.name === "TimeoutError") {
    // Request timeout
    console.error(`Request timed out: ${error.message}`);
  } else {
    // Configuration errors (missing API key, invalid parameters)
    // or API errors (network, provider errors)
    console.error(`Error: ${error}`);
  }
}
```

### Testing

**Use different providers for test vs production:**

```typescript
// test helper
function createTestLlm() {
  if (process.env.CI) {
    // CI: Use mock or free provider
    return createMockLlm();
  }
  // Local: Use real provider
  return AIFactory.createLanguage("openai", "gpt-4");
}
```

## Validation

Esperanto validates configuration parameters:

- **Timeout:** Must be 1-3600 seconds
- **Temperature:** Must be 0.0-2.0 (LLM)
- **API Keys:** Must be provided (via env var or config)
- **Model Names:** Validated against available models (where possible)

Invalid configuration throws an `Error` with a descriptive message.

## See Also

- **[Provider Comparison](./providers/README.md)** - Choose your providers
- **[Provider Setup Guides](./providers/)** - Detailed setup per provider
- **[Timeout Configuration](./advanced/timeout-configuration.md)** - Advanced timeout options
- **[Quick Start Guide](./quickstart.md)** - Get started quickly

---

**Need help with a specific provider?** → Check [Provider Setup Guides](./providers/)
