# xAI (Grok)

## Overview

xAI provides access to Grok, an AI assistant with real-time knowledge and a unique personality. Grok models are designed to be helpful, truthful, and engaging, with access to current information.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | Grok models |
| Embeddings | ❌ | Not available |
| Reranking | ❌ | Not available |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ✅ | Multiple voices |

**Official Documentation:** https://docs.x.ai

## Prerequisites

### Account Requirements
- xAI account (sign up at https://x.ai)
- API key with access enabled

### Getting API Keys
1. Visit https://console.x.ai
2. Navigate to API Keys section
3. Create a new API key
4. Copy and store the key securely

## Environment Variables

```bash
# xAI API key (required)
XAI_API_KEY="xai-..."
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`XAI_API_KEY`)

## Quick Start

All model methods in @lfnovo/esperanto are async — there is no separate sync/async API.

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create Grok model
const model = AIFactory.createLanguage("xai", "grok-beta");

// Chat completion
const messages = [{ role: "user", content: "What's happening in AI today?" }];
const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

> **Note:** xAI LLM support is implemented as a built-in OpenAI-compatible provider profile — you use it exactly like any other provider via `AIFactory.createLanguage("xai", ...)`. Text-to-speech uses a dedicated provider class via `AIFactory.createTextToSpeech("xai", ...)`.

## Capabilities

### Language Models (LLM)

**Available Models:**

| Model | Context Window | Best For |
|-------|----------------|----------|
| **grok-beta** | 128K tokens | Latest Grok with current knowledge |
| **grok-2-latest** | 128K tokens | Stable production model (default) |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("xai", "grok-beta", {
  temperature: 0.7,  // Randomness (0.0 - 2.0)
  maxTokens: 1000,   // Maximum response length
  topP: 0.9,         // Nucleus sampling
  timeout: 60,       // Request timeout (seconds)
});
```

**Example - Basic Chat:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create Grok model
const model = AIFactory.createLanguage("xai", "grok-beta");

// Simple chat
const messages = [
  { role: "system", content: "You are Grok, a helpful AI assistant." },
  { role: "user", content: "What's the capital of France?" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Current Events:**

```typescript
// Grok has access to real-time information
const model = AIFactory.createLanguage("xai", "grok-beta");

const messages = [
  { role: "user", content: "What are the latest developments in AI this week?" },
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

**Example - Multi-turn Conversation:**

```typescript
// Build conversation with Grok's personality
const messages = [
  { role: "user", content: "What do you think about AI safety?" },
  { role: "assistant", content: "AI safety is crucial..." },
  { role: "user", content: "What are the main challenges?" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Temperature Control:**

```typescript
// More creative (higher temperature)
const creativeModel = AIFactory.createLanguage("xai", "grok-beta", {
  temperature: 1.2,
  maxTokens: 1024,
});

// More focused (lower temperature)
const focusedModel = AIFactory.createLanguage("xai", "grok-beta", {
  temperature: 0.3,
  maxTokens: 1024,
});

const messages = [
  { role: "user", content: "Write a creative story about Mars colonization." },
];

const creativeResponse = await creativeModel.chatComplete(messages);
const focusedResponse = await focusedModel.chatComplete(messages);
```

**Example - Long Context:**

```typescript
// Grok supports 128K token context
const model = AIFactory.createLanguage("xai", "grok-beta");

const longDocument = `
[Your long document content here - up to 128K tokens]
`;

const messages = [
  {
    role: "user",
    content: `Analyze this document and provide key insights:\n\n${longDocument}`,
  },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Code Generation:**

```typescript
const model = AIFactory.createLanguage("xai", "grok-beta");

const messages = [
  {
    role: "user",
    content: "Write a TypeScript function to implement a simple neural network from scratch",
  },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

> **Note on JSON mode:** the xAI endpoint does not support the OpenAI `response_format` parameter, so the `structured` config is not applied for this provider. If you need JSON output, ask for it in the prompt and validate the result yourself.

### Text-to-Speech (TTS)

**Available Voices:**

| Voice | Gender | Description |
|-------|--------|-------------|
| **eve** (default) | Female | Engaging and enthusiastic |
| **ara** | Female | Balanced and conversational |
| **rex** | Male | Professional and articulate - ideal for business |
| **sal** | Male | Versatile voice for a wide range of contexts |
| **leo** | Male | Commanding and decisive - great for instructional content |

**Supported Output Formats:** mp3, wav, pcm, mulaw, alaw

**Example - Basic TTS:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const tts = AIFactory.createTextToSpeech("xai");

const response = await tts.generateSpeech(
  "Hello, welcome to xAI text-to-speech!",
  "eve",
);

// Access audio data
const audioBytes = response.audioData;
```

**Example - Save to File:**

```typescript
const tts = AIFactory.createTextToSpeech("xai");

const response = await tts.generateSpeech(
  "This audio will be saved to a file.",
  "rex",
  { outputFile: "output.mp3" },
);
```

**Example - Different Format:**

```typescript
const tts = AIFactory.createTextToSpeech("xai");

const response = await tts.generateSpeech(
  "This will be in WAV format.",
  "ara",
  { responseFormat: "wav" },
);
console.log(response.contentType); // audio/wav
```

**Example - List Available Voices:**

```typescript
const tts = AIFactory.createTextToSpeech("xai");

const voices = await tts.getAvailableVoices();
for (const [name, voice] of Object.entries(voices)) {
  console.log(`${name}: ${voice.description} (${voice.gender})`);
}
```

## Advanced Features

### Real-Time Knowledge

Grok has access to current information:

```typescript
const model = AIFactory.createLanguage("xai", "grok-beta");

// Ask about recent events
const messages = [
  { role: "user", content: "What happened in tech news today?" },
];

const response = await model.chatComplete(messages);
// Grok provides up-to-date information
```

### Timeout Configuration

Customize request timeouts (in seconds):

```typescript
// Extended timeout for complex tasks
const model = AIFactory.createLanguage("xai", "grok-beta", {
  timeout: 120, // 2 minutes
  maxTokens: 4096,
});
```

## Model Selection Guide

### Grok Beta (Latest)
**Best for:** Latest features, cutting-edge capabilities
- Most recent Grok version
- Latest improvements
- May have new features
- Good for experimentation

```typescript
const model = AIFactory.createLanguage("xai", "grok-beta");
```

### Grok 2 Latest (Stable)
**Best for:** Production deployments, stability
- Stable production model
- Reliable performance
- Good for production use
- Consistent behavior

```typescript
const model = AIFactory.createLanguage("xai", "grok-2-latest");
```

## Performance Characteristics

### Context Window
All Grok models support 128K token context:
- Approximately 96,000 words
- Long document processing
- Extensive conversation history

### Response Speed
- Typical: 2-4 seconds
- Streaming: Starts in < 1 second

### Unique Features
- **Real-time Knowledge**: Access to current information
- **Personality**: Engaging, conversational style
- **Truthfulness**: Focus on accurate, honest responses

## Use Cases

### When to Choose xAI/Grok

**Perfect for:**
- Applications needing current information
- Conversational AI with personality
- General-purpose chat applications
- Research and analysis with up-to-date data
- Creative content generation

**Consider alternatives if:**
- Need strongest reasoning (use Claude Opus)
- Need multimodal capabilities (use GPT-4 Vision, Gemini)
- Need specialized capabilities (embeddings, STT)
- Need guaranteed enterprise SLA

### Common Applications

**1. Current Events Analysis:**
```typescript
const model = AIFactory.createLanguage("xai", "grok-beta");

const messages = [
  { role: "user", content: "Summarize today's major tech announcements" },
];

const response = await model.chatComplete(messages);
```

**2. Research Assistance:**
```typescript
const model = AIFactory.createLanguage("xai", "grok-beta");

const messages = [
  { role: "user", content: "What are the latest breakthroughs in quantum computing?" },
];

const response = await model.chatComplete(messages);
```

**3. Conversational AI:**
```typescript
const model = AIFactory.createLanguage("xai", "grok-beta");

const messages = [
  { role: "user", content: "Tell me an interesting fact about space" },
  { role: "assistant", content: "Did you know that..." },
  { role: "user", content: "That's fascinating! Tell me more" },
];

const response = await model.chatComplete(messages);
```

**4. Code Explanation:**
```typescript
const model = AIFactory.createLanguage("xai", "grok-beta");

const code = `
function fibonacci(n: number): number {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}
`;

const messages = [
  { role: "user", content: `Explain this code and suggest optimizations:\n\n${code}` },
];

const response = await model.chatComplete(messages);
```

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key at https://console.x.ai

**Rate Limit Error:**
```
Error: Rate limit exceeded
```
**Solution:** Implement retry logic with exponential backoff or contact xAI for higher limits

**Context Length Exceeded:**
```
Error: Prompt is too long
```
**Solution:**
- Reduce message history
- Summarize earlier messages
- Maximum is 128K tokens

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase timeout:
```typescript
const model = AIFactory.createLanguage("xai", "grok-beta", {
  timeout: 120,
  maxTokens: 1024,
});
```

**Model Not Available:**
```
Error: Model not found
```
**Solution:** Use exact model names:
- `grok-beta`
- `grok-2-latest`

### Best Practices

1. **Leverage Real-Time Knowledge:** Take advantage of Grok's access to current information

2. **Use Appropriate Model:**
   - Beta for latest features
   - Grok-2-latest for production stability

3. **Temperature Settings:**
   - 0.3-0.5 for factual tasks
   - 0.7-0.9 for conversational tasks
   - 1.0-1.5 for creative tasks

4. **System Messages:** Set clear context and behavior expectations

5. **Streaming:** Use `chatCompleteStream` for better UX with longer responses

6. **Context Management:** Take advantage of 128K context for long documents

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [Text-to-Speech Guide](../capabilities/text-to-speech.md)
- [OpenAI Provider](./openai.md)
- [Anthropic Provider](./anthropic.md)
- [Google Provider](./google.md)
- [Perplexity Provider](./perplexity.md)
