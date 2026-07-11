# Vertex AI

## Overview

Vertex AI is Google Cloud's enterprise AI platform, providing access to Gemini models, embeddings, and text-to-speech capabilities with enterprise-grade security and scalability.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | Gemini 1.5 Pro, Gemini 2.0 Flash |
| Embeddings | ✅ | text-embedding-004, text-multilingual-embedding-002 |
| Reranking | ❌ | Not available |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ✅ | Cloud Text-to-Speech voices (Standard, WaveNet, Neural2) |

**Official Documentation:** https://cloud.google.com/vertex-ai/docs

## Prerequisites

### Account Requirements
- Google Cloud account with billing enabled
- Vertex AI API enabled in your project
- Service account with appropriate permissions

### Getting Started
1. Create a Google Cloud Project at https://console.cloud.google.com
2. Enable the Vertex AI API
3. Create a service account with Vertex AI User role
4. Download the service account key JSON file (or authenticate with `gcloud auth application-default login`)
5. Note your project ID and preferred location (region)

## Environment Variables

```bash
# Google Application Credentials (required)
GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account-key.json"

# Vertex AI project configuration (required)
VERTEX_PROJECT="your-project-id"
VERTEX_LOCATION="us-east5"  # or us-central1, europe-west1, etc.
```

**Variable Priority:**
1. Direct parameters in config object
2. Environment variables (`GOOGLE_APPLICATION_CREDENTIALS`, `VERTEX_PROJECT`, `VERTEX_LOCATION`)

> `GOOGLE_CLOUD_PROJECT` is also accepted as a fallback for the project ID. The embedding and text-to-speech providers authenticate via Application Default Credentials using the `gcloud` CLI (`gcloud auth application-default login`).

## Quick Start

### Via Factory (Recommended)

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Language model
const model = AIFactory.createLanguage("vertex", "gemini-1.5-pro");

// Embedding model
const embedder = AIFactory.createEmbedding("vertex", "text-embedding-004");

// Text-to-speech
const speaker = AIFactory.createTextToSpeech("vertex", "standard");
```

### Direct Instantiation

```typescript
import {
  VertexLanguageModel,
  VertexEmbeddingModel,
  VertexTextToSpeechModel,
} from "@lfnovo/esperanto";

// Language model
const llm = new VertexLanguageModel("gemini-1.5-pro", {
  projectId: "your-project-id",
  location: "us-east5",
  credentialsFile: "/path/to/service-account-key.json",
});

// Embedding model
const embedder = new VertexEmbeddingModel("text-embedding-004", {
  vertexProject: "your-project-id",
  vertexLocation: "us-east5",
});

// Text-to-speech
const tts = new VertexTextToSpeechModel("standard", {
  vertexProject: "your-project-id",
});
```

> All model methods are async — there is no sync/async duality like in the Python library.

## Capabilities

### Language Models (LLM)

**Available Models:**
- **gemini-2.0-flash** - Latest, fast and capable model
- **gemini-1.5-pro** - Most capable Gemini 1.5 model
- **gemini-1.5-flash** - Fast and efficient

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("vertex", "gemini-1.5-pro", {
  temperature: 0.7,              // Randomness (0.0 - 2.0)
  maxTokens: 8000,               // Maximum response length
  topP: 0.9,                     // Nucleus sampling
  structured: { type: "json" },  // JSON mode
  projectId: "your-project-id",
  location: "us-east5",
});
```

**Example - Basic Chat:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create model
const model = AIFactory.createLanguage("vertex", "gemini-1.5-pro");

// Chat completion
const messages = [
  { role: "user", content: "Explain cloud computing in simple terms." },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Streaming:**

```typescript
for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

**Example - JSON Mode:**

```typescript
const model = AIFactory.createLanguage("vertex", "gemini-2.0-flash", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "List three cloud services with their descriptions as JSON",
}];

const response = await model.chatComplete(messages);
// Response will be valid JSON
```

### Embeddings

**Available Models:**

| Model | Dimensions | Best For |
|-------|------------|----------|
| **text-embedding-004** | 768 | Latest, highest quality |
| **text-multilingual-embedding-002** | 768 | Multilingual content |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createEmbedding("vertex", "text-embedding-004", {
  vertexProject: "your-project-id",
  vertexLocation: "us-east5",
  timeout: 60,
});
```

**Example - Basic Embeddings:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create embedding model
const model = AIFactory.createEmbedding("vertex", "text-embedding-004");

// Generate embeddings — returns number[][], one vector per input text
const texts = ["Cloud computing is scalable", "Enterprise AI solutions"];
const embeddings = await model.embed(texts);

// Access embeddings
embeddings.forEach((embedding, i) => {
  console.log(`Text ${i}: ${embedding.length} dimensions`);
});
```

**Example - Multilingual Embeddings:**

```typescript
// Use multilingual model for international content
const model = AIFactory.createEmbedding("vertex", "text-multilingual-embedding-002");

const texts = [
  "Hello, world!",           // English
  "Bonjour le monde!",       // French
  "Hola, mundo!",            // Spanish
  "こんにちは世界!",            // Japanese
];

const embeddings = await model.embed(texts);
console.log(`Generated ${embeddings.length} multilingual embeddings`);
```

**Example - Batch Processing:**

```typescript
// Process large batches efficiently
const model = AIFactory.createEmbedding("vertex", "text-embedding-004");

// Large document corpus
const documents = Array.from({ length: 1000 }, (_, i) => `Document ${i} content...`);

// Process in batches (Vertex handles batching automatically)
const embeddings = await model.embed(documents);
console.log(`Processed ${embeddings.length} document embeddings`);
```

### Text-to-Speech

Vertex text-to-speech uses the Cloud Text-to-Speech API with `gcloud` application-default credentials for authentication.

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const speaker = AIFactory.createTextToSpeech("vertex", "standard", {
  vertexProject: "your-project-id",
  timeout: 300,  // 5 minutes timeout
});
```

**Example - Basic Speech Generation:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create text-to-speech model
const model = AIFactory.createTextToSpeech("vertex", "standard");

// Generate speech
const response = await model.generateSpeech(
  "Welcome to Vertex AI Text-to-Speech!",
  "en-US-Wavenet-B",
  { outputFile: "greeting.mp3" },
);

console.log(`Generated ${response.audioData.length} bytes of audio`);
```

**Example - Voice Customization:**

```typescript
// Professional male voice
await model.generateSpeech(
  "Welcome to our enterprise platform.",
  "en-US-Wavenet-B",  // Male voice
  { outputFile: "professional.mp3" },
);

// Natural female voice
await model.generateSpeech(
  "Thank you for choosing our service.",
  "en-US-Wavenet-A",  // Female voice
  { outputFile: "natural.mp3" },
);
```

**Available Voices:**

The TypeScript port ships with a curated set of English (US) voices:

- **en-US-Standard-A**: Female, standard
- **en-US-Standard-B**: Male, standard
- **en-US-Wavenet-A**: Female, WaveNet
- **en-US-Wavenet-B**: Male, WaveNet
- **en-US-Neural2-A**: Female, Neural2
- **en-US-Neural2-B**: Male, Neural2

```typescript
const voices = await model.getAvailableVoices();
for (const [id, voice] of Object.entries(voices)) {
  console.log(`${id}: ${voice.gender} - ${voice.description}`);
}
```

> Multi-speaker speech generation is a Google (GenAI) TTS feature — see the [Google provider](./google.md#text-to-speech). It is not available on the Vertex provider in the TypeScript port.

## Advanced Features

### Enterprise Security

Vertex AI provides enterprise-grade security features:

```typescript
// Use service account with minimal permissions
const model = AIFactory.createLanguage("vertex", "gemini-1.5-pro", {
  projectId: "production-project",
  location: "us-central1",
  credentialsFile: "/secure/path/service-account.json",
});

// All data stays within your Google Cloud project
const response = await model.chatComplete(messages);
```

### Regional Deployment

Choose regions for data residency and compliance:

```typescript
// EU data residency
const euModel = AIFactory.createLanguage("vertex", "gemini-1.5-pro", {
  projectId: "eu-project",
  location: "europe-west1",  // Data stays in EU
});

// US deployment
const usModel = AIFactory.createLanguage("vertex", "gemini-2.0-flash", {
  projectId: "us-project",
  location: "us-central1",  // US region
});
```

### Timeout Configuration

Customize request timeouts (values are in seconds):

```typescript
// LLM with custom timeout
const model = AIFactory.createLanguage("vertex", "gemini-1.5-pro", {
  timeout: 180,  // 3 minutes
});

// Embedding with custom timeout
const embedder = AIFactory.createEmbedding("vertex", "text-embedding-004", {
  timeout: 120,  // 2 minutes
});
```

## Region Availability

**Recommended Regions:**
- **us-central1** - Iowa, USA (lowest latency for US)
- **us-east5** - Ohio, USA
- **europe-west1** - Belgium (EU data residency)
- **europe-west4** - Netherlands
- **asia-southeast1** - Singapore
- **asia-northeast1** - Tokyo

**Choosing a Region:**
- Consider data residency requirements
- Choose regions close to your users for lower latency
- Check Vertex AI pricing by region
- Ensure your required models are available in the region

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Could not load credentials
```
**Solution:** Verify `GOOGLE_APPLICATION_CREDENTIALS` points to a valid service account JSON file, or run `gcloud auth application-default login`.

**Permission Error:**
```
Error: Permission denied
```
**Solution:** Ensure your service account has the "Vertex AI User" role in the project.

**Project Not Found:**
```
Error: Project not found
```
**Solution:** Verify `VERTEX_PROJECT` is set correctly and the project exists.

**Region Not Available:**
```
Error: Model not available in region
```
**Solution:** Check if your model is available in the specified `VERTEX_LOCATION`. Try a different region.

**API Not Enabled:**
```
Error: Vertex AI API not enabled
```
**Solution:** Enable the Vertex AI API in your Google Cloud Console.

**Quota Exceeded:**
```
Error: Quota exceeded
```
**Solution:** Check your quotas in Google Cloud Console and request increases if needed.

### Best Practices

1. **Use Service Accounts:** Always use service accounts with minimal required permissions.

2. **Regional Selection:** Choose regions based on data residency and latency requirements.

3. **Credentials Security:** Store service account keys securely and use environment variables.

4. **Project Organization:** Use separate projects for development, staging, and production.

5. **Monitor Usage:** Use Google Cloud Console to monitor API usage and costs.

6. **Timeout Configuration:** Set appropriate timeouts based on your use case.

7. **Error Handling:** Implement proper error handling for production applications.

## Cost Optimization

### Cost-Effective Strategies

**Use Appropriate Models:**
```typescript
// For simple tasks, use Gemini 2.0 Flash (cheaper)
const simpleModel = AIFactory.createLanguage("vertex", "gemini-2.0-flash");

// For complex tasks, use Gemini 1.5 Pro
const complexModel = AIFactory.createLanguage("vertex", "gemini-1.5-pro");
```

**Batch Embeddings:**
```typescript
// Process in larger batches for better efficiency
const model = AIFactory.createEmbedding("vertex", "text-embedding-004");

// Batch processing is more cost-effective
const largeBatch = Array.from({ length: 1000 }, (_, i) => `Document ${i}`);
const embeddings = await model.embed(largeBatch);
```

**Monitor and Budget:**
- Set up billing alerts in Google Cloud Console
- Use Cloud Monitoring to track API usage
- Implement request caching where appropriate
- Consider committed use discounts for high volume

## Use Cases

### Enterprise RAG Systems

```typescript
// Secure enterprise knowledge base
const embedder = AIFactory.createEmbedding("vertex", "text-embedding-004");
const llm = AIFactory.createLanguage("vertex", "gemini-1.5-pro");

// Embed company documents (data stays in your Google Cloud)
const documents = ["Company policy 1", "Product documentation", "Training materials"];
const docEmbeddings = await embedder.embed(documents);

// Query with data residency compliance
const query = "What is our remote work policy?";
const response = await llm.chatComplete([{ role: "user", content: query }]);
```

### Multilingual Support

```typescript
// Global application with multilingual content
const embedder = AIFactory.createEmbedding("vertex", "text-multilingual-embedding-002");
const llm = AIFactory.createLanguage("vertex", "gemini-1.5-pro");

// Handle multiple languages seamlessly
const texts = {
  en: "Welcome to our platform",
  fr: "Bienvenue sur notre plateforme",
  de: "Willkommen auf unserer Plattform",
  ja: "私たちのプラットフォームへようこそ",
};

const embeddings = await embedder.embed(Object.values(texts));
```

### Compliance-First Deployment

```typescript
// GDPR-compliant EU deployment
const euLlm = AIFactory.createLanguage("vertex", "gemini-1.5-pro", {
  projectId: "eu-compliant-project",
  location: "europe-west1",  // Data stays in EU
});

// Process sensitive data with regional constraints
const response = await euLlm.chatComplete(messages);
// Data never leaves EU region
```

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [Embeddings Guide](../capabilities/embedding.md)
- [Text-to-Speech Guide](../capabilities/text-to-speech.md)
- [Google Provider](./google.md)
- [Azure Provider](./azure.md)
