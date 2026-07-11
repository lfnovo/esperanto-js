# Azure OpenAI

## Overview

Azure OpenAI Service provides access to OpenAI models through Microsoft Azure's enterprise-grade infrastructure with additional security, compliance, and regional deployment options.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | GPT-4, GPT-3.5 via Azure deployments |
| Embeddings | ✅ | text-embedding-3-small/large, ada-002 |
| Reranking | ❌ | Not available |
| Speech-to-Text | ✅ | Whisper via Azure deployments |
| Text-to-Speech | ✅ | TTS-1, TTS-1-HD via Azure deployments |

**Official Documentation:** https://learn.microsoft.com/azure/ai-services/openai/

## Prerequisites

### Account Requirements
- Azure subscription
- Azure OpenAI resource created in Azure Portal
- Deployments created for models you want to use

### Setting Up Azure OpenAI
1. Create Azure OpenAI resource in Azure Portal
2. Create deployments for your desired models (e.g., "gpt-4-deployment")
3. Note your endpoint URL (e.g., `https://your-resource.openai.azure.com/`)
4. Get your API key from the resource's "Keys and Endpoint" section

### Important: Deployment Names
In Azure OpenAI, you use **deployment names**, not model names. The model name parameter in Esperanto corresponds to your Azure deployment name.

Example: If you created a deployment called "my-gpt4-deployment" for GPT-4, use:
```typescript
const model = AIFactory.createLanguage("azure", "my-gpt4-deployment");
```

## Environment Variables

```bash
# Generic (works for all modalities)
AZURE_OPENAI_API_KEY="your-azure-api-key"
AZURE_OPENAI_ENDPOINT="https://your-resource.openai.azure.com/"
AZURE_OPENAI_API_VERSION="2024-10-21"

# Modality-specific (takes precedence over generic)
# Use these when you want different deployments for different AI capabilities

# Language Models
# AZURE_OPENAI_API_KEY_LLM="your-llm-key"
# AZURE_OPENAI_ENDPOINT_LLM="https://your-llm-resource.openai.azure.com/"
# AZURE_OPENAI_API_VERSION_LLM="2024-10-21"

# Embeddings
# AZURE_OPENAI_API_KEY_EMBEDDING="your-embedding-key"
# AZURE_OPENAI_ENDPOINT_EMBEDDING="https://your-embedding-resource.openai.azure.com/"
# AZURE_OPENAI_API_VERSION_EMBEDDING="2024-12-01-preview"

# Speech-to-Text
# AZURE_OPENAI_API_KEY_STT="your-stt-key"
# AZURE_OPENAI_ENDPOINT_STT="https://your-stt-resource.openai.azure.com/"
# AZURE_OPENAI_API_VERSION_STT="2024-10-21"

# Text-to-Speech
# AZURE_OPENAI_API_KEY_TTS="your-tts-key"
# AZURE_OPENAI_ENDPOINT_TTS="https://your-tts-resource.openai.azure.com/"
# AZURE_OPENAI_API_VERSION_TTS="2024-10-21"
```

**Variable Priority:**
1. Direct parameters in code (`apiKey`, `azureEndpoint`, `apiVersion`)
2. Modality-specific env vars (`AZURE_OPENAI_*_LLM`, `AZURE_OPENAI_*_EMBEDDING`, etc.)
3. Generic env vars (`AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT`, etc.)

> Bun loads `.env` files automatically; on Node use `node --env-file=.env`.

## Quick Start

### Via Factory (Recommended)

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Language model (using deployment name)
const model = AIFactory.createLanguage("azure", "your-gpt4-deployment");

// Embedding model (using deployment name)
const embedder = AIFactory.createEmbedding("azure", "your-embedding-deployment");

// Speech-to-text (using deployment name)
const transcriber = AIFactory.createSpeechToText("azure", "your-whisper-deployment");

// Text-to-speech (using deployment name)
const speaker = AIFactory.createTextToSpeech("azure", "your-tts-deployment");
```

### Direct Instantiation

```typescript
import {
  AzureLanguageModel,
  AzureEmbeddingModel,
  AzureSpeechToTextModel,
  AzureTextToSpeechModel,
} from "@lfnovo/esperanto";

// Language model
const llm = new AzureLanguageModel("your-deployment-name", {
  apiKey: "your-azure-key",
  azureEndpoint: "https://your-resource.openai.azure.com/",
  apiVersion: "2024-10-21",
});

// Embedding model
const embedder = new AzureEmbeddingModel("your-embedding-deployment", {
  apiKey: "your-azure-key",
  azureEndpoint: "https://your-resource.openai.azure.com/",
  apiVersion: "2024-12-01-preview",
});

// Speech-to-text
const stt = new AzureSpeechToTextModel("your-whisper-deployment", {
  apiKey: "your-azure-key",
  azureEndpoint: "https://your-resource.openai.azure.com/",
  apiVersion: "2024-10-21",
});

// Text-to-speech
const tts = new AzureTextToSpeechModel("your-tts-deployment", {
  apiKey: "your-azure-key",
  azureEndpoint: "https://your-resource.openai.azure.com/",
  apiVersion: "2024-10-21",
});
```

> All model methods are async — there is no sync/async duality like in the Python library.

## Capabilities

### Language Models (LLM)

**Available Models:**
Same models as OpenAI, deployed through Azure:
- **GPT-4 series** - gpt-4, gpt-4-turbo, gpt-4o
- **GPT-3.5 series** - gpt-3.5-turbo

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage(
  "azure",
  "your-deployment-name",  // Your Azure deployment name
  {
    temperature: 0.7,              // Randomness (0.0 - 2.0)
    maxTokens: 1000,               // Maximum response length
    topP: 0.9,                     // Nucleus sampling
    structured: { type: "json" },  // JSON mode
    apiKey: "your-key",            // Optional if using env vars
    azureEndpoint: "https://your-resource.openai.azure.com/",
    apiVersion: "2024-02-01",
  },
);
```

**Example - Basic Chat:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create model using environment variables
const model = AIFactory.createLanguage("azure", "my-gpt4-deployment");

// Chat completion
const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "What's the capital of France?" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Explicit Configuration:**

```typescript
// Without environment variables
const model = AIFactory.createLanguage("azure", "my-gpt4-deployment", {
  apiKey: "your-azure-key",
  azureEndpoint: "https://your-resource.openai.azure.com/",
  apiVersion: "2024-10-21",
  temperature: 0.7,
  structured: { type: "json" },  // Azure supports JSON mode
});

const messages = [{ role: "user", content: "Translate 'hello' to Spanish." }];
const response = await model.chatComplete(messages);
```

**Example - Streaming:**

```typescript
for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

### Embeddings

**Available Models:**
Same as OpenAI, deployed through Azure:
- **text-embedding-3-small** (1536 dimensions)
- **text-embedding-3-large** (3072 dimensions)
- **text-embedding-ada-002** (1536 dimensions)

**Configuration:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

const model = AIFactory.createEmbedding("azure", "your-embedding-deployment", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,  // Task optimization
  outputDimensions: 1024,  // Reduce dimensions (3-large only)
  apiKey: "your-key",
  azureEndpoint: "https://your-resource.openai.azure.com/",
  apiVersion: "2024-12-01-preview",
});
```

**Example - Basic Embeddings:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create embedding model
const embedder = AIFactory.createEmbedding("azure", "my-embedding-deployment");

// Generate embeddings — returns number[][], one vector per input text
const texts = ["Hello, world!", "Another text"];
const embeddings = await embedder.embed(texts);

// Access embeddings
embeddings.forEach((embedding, i) => {
  console.log(`Text ${i}: ${embedding.length} dimensions`);
});
```

**Example - Task-Optimized:**

```typescript
import { AIFactory, EmbeddingTaskType } from "@lfnovo/esperanto";

// Query embeddings
const queryModel = AIFactory.createEmbedding("azure", "my-embedding-deployment", {
  taskType: EmbeddingTaskType.RETRIEVAL_QUERY,
});

// Document embeddings
const documentModel = AIFactory.createEmbedding("azure", "my-embedding-deployment", {
  taskType: EmbeddingTaskType.RETRIEVAL_DOCUMENT,
});

const queryEmb = await queryModel.embed(["search query"]);
const docEmb = await documentModel.embed(["document 1", "document 2"]);
```

### Speech-to-Text

**Available Models:**
- **whisper** - Whisper model via Azure deployment

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const transcriber = AIFactory.createSpeechToText("azure", "your-whisper-deployment", {
  timeout: 300,  // 5 minutes for large files
  apiKey: "your-key",
  azureEndpoint: "https://your-resource.openai.azure.com/",
  apiVersion: "2024-02-01",
});
```

**Example - Basic Transcription:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create speech-to-text model
const model = AIFactory.createSpeechToText("azure", "my-whisper-deployment");

// Transcribe audio
const response = await model.transcribe("meeting.mp3");
console.log(response.text);
```

**Example - With Language and Context:**

```typescript
// Improve accuracy
const response = await model.transcribe("podcast.wav", {
  language: "en",
  prompt: "This is a technical discussion about AI and machine learning",
});
console.log(`Transcription: ${response.text}`);
```

**Example - Batch Transcription:**

```typescript
const model = AIFactory.createSpeechToText("azure", "my-whisper-deployment");

const files = ["audio1.mp3", "audio2.wav", "audio3.m4a"];
for (const audioFile of files) {
  const response = await model.transcribe(audioFile);
  console.log(`${audioFile}: ${response.text.slice(0, 100)}...`);
}
```

**Example - Segments and Duration:**

Azure's Whisper deployments return the same `verbose_json` shape as OpenAI.
Esperanto requests it automatically, so you get timestamped segments and
duration without any extra configuration:

```typescript
const response = await model.transcribe("meeting.mp3");

console.log(`Duration: ${response.duration?.toFixed(2)}s`);
console.log(`Language: ${response.language}`);

if (response.segments) {
  for (const segment of response.segments) {
    console.log(`[${segment.start.toFixed(2)}s - ${segment.end.toFixed(2)}s] ${segment.text}`);
    // Whisper extras (avg_logprob, compression_ratio, no_speech_prob,
    // temperature, tokens, id, seek) live in segment.metadata.
  }
}
```

### Text-to-Speech

**Available Models:**
- **tts-1** - Standard quality
- **tts-1-hd** - High definition quality

**Available Voices:**
Same as OpenAI:
- **alloy** - Balanced, neutral voice
- **echo** - Male voice with clarity
- **fable** - British accent, storytelling tone
- **onyx** - Deep, authoritative male voice
- **nova** - Young, energetic female voice
- **shimmer** - Warm, expressive female voice

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const speaker = AIFactory.createTextToSpeech("azure", "your-tts-deployment", {
  timeout: 300,
  apiKey: "your-key",
  azureEndpoint: "https://your-resource.openai.azure.com/",
  apiVersion: "2024-02-01",
});
```

**Example - Basic Speech Generation:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create text-to-speech model
const model = AIFactory.createTextToSpeech("azure", "my-tts-deployment");

// Generate speech
const response = await model.generateSpeech(
  "Hello from Azure Text-to-Speech!",
  "alloy",
  { outputFile: "greeting.mp3" },
);

console.log(`Generated ${response.audioData.length} bytes of audio`);
```

**Example - Voice Customization:**

```typescript
// HD quality with speed control
const response = await model.generateSpeech(
  "This speech has custom speed settings",
  "nova",
  {
    speed: 1.2,  // Faster speech
    outputFile: "fast_speech.mp3",
  },
);
```

## Advanced Features

### Modality-Specific Configuration
Use different Azure resources for different capabilities:

```bash
# Set environment variables for different resources
export AZURE_OPENAI_API_KEY_LLM="key-for-llm"
export AZURE_OPENAI_ENDPOINT_LLM="https://llm-resource.openai.azure.com/"

export AZURE_OPENAI_API_KEY_EMBEDDING="key-for-embeddings"
export AZURE_OPENAI_ENDPOINT_EMBEDDING="https://embedding-resource.openai.azure.com/"

export AZURE_OPENAI_API_KEY_STT="key-for-stt"
export AZURE_OPENAI_ENDPOINT_STT="https://stt-resource.openai.azure.com/"

export AZURE_OPENAI_API_KEY_TTS="key-for-tts"
export AZURE_OPENAI_ENDPOINT_TTS="https://tts-resource.openai.azure.com/"
```

```typescript
// Each capability uses its specific configuration
const llm = AIFactory.createLanguage("azure", "gpt4-deployment");           // Uses LLM vars
const embedder = AIFactory.createEmbedding("azure", "embed-deployment");   // Uses EMBEDDING vars
const stt = AIFactory.createSpeechToText("azure", "whisper-deployment");   // Uses STT vars
const tts = AIFactory.createTextToSpeech("azure", "tts-deployment");       // Uses TTS vars
```

### Enterprise Features
- **Private Networks**: VNet integration for secure communication
- **Compliance**: SOC 2, HIPAA, and other certifications
- **Regional Control**: Deploy in specific Azure regions for data residency
- **Integrated Billing**: Usage appears on your Azure subscription
- **Enterprise Support**: SLA guarantees and Microsoft support

### Timeout Configuration
Customize request timeouts (values are in seconds):

```typescript
// LLM with custom timeout
const model = AIFactory.createLanguage("azure", "my-deployment", {
  timeout: 120,  // 2 minutes
});

// STT with longer timeout for large files
const transcriber = AIFactory.createSpeechToText("azure", "whisper-deployment", {
  timeout: 600,  // 10 minutes
});
```

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key is correct in the Azure Portal under "Keys and Endpoint".

**Deployment Not Found:**
```
Error: The API deployment for this resource does not exist
```
**Solution:** Ensure you're using the correct deployment name (not model name). Check your deployments in Azure Portal.

**Incorrect Endpoint:**
```
Error: Failed to connect
```
**Solution:** Verify your endpoint URL is correct. It should be in the format:
`https://your-resource-name.openai.azure.com/`

**API Version Error:**
```
Error: Invalid API version
```
**Solution:** Use a valid API version. Recommended:
- `2024-10-21` - Latest stable version (recommended for all modalities)
- `2024-12-01-preview` - Preview features (e.g., embeddings with custom dimensions)

**Rate Limit Error:**
```
Error: Rate limit exceeded
```
**Solution:** Check your Azure OpenAI quota and request an increase if needed.

### Best Practices

1. **Use Deployment Names:** Always use your Azure deployment names, not OpenAI model names.

2. **Environment Variables:** Use modality-specific env vars when using multiple Azure resources.

3. **API Versions:** Keep API versions updated. Check Azure documentation for the latest.

4. **Private Endpoints:** Use VNet integration for production workloads requiring private connectivity.

5. **Regional Deployment:** Deploy in regions close to your users for better latency.

6. **Monitoring:** Use Azure Monitor to track usage and performance.

7. **Cost Management:** Set up Azure cost alerts to monitor OpenAI usage.

## Azure vs OpenAI

**Choose Azure OpenAI if you:**
- Need enterprise compliance (HIPAA, SOC 2, etc.)
- Require regional data residency
- Want integrated Azure billing
- Need private network connectivity
- Already use Azure infrastructure
- Require Microsoft support SLAs

**Choose OpenAI if you:**
- Want latest features immediately
- Prefer simpler setup
- Don't need enterprise features
- Want direct OpenAI billing

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [Embeddings Guide](../capabilities/embedding.md)
- [Speech-to-Text Guide](../capabilities/speech-to-text.md)
- [Text-to-Speech Guide](../capabilities/text-to-speech.md)
- [OpenAI Provider](./openai.md)
- [Google Provider](./google.md)
