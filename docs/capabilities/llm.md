# Language Models (LLM)

## Overview

Language Models are the core text generation capability in Esperanto. They process text prompts and generate human-like responses, supporting various tasks from simple Q&A to complex reasoning and analysis.

## Common Use Cases

- **Conversational AI**: Chatbots, virtual assistants, customer support
- **Content Generation**: Articles, summaries, creative writing, code generation
- **Analysis & Reasoning**: Document analysis, decision support, problem-solving
- **Text Transformation**: Translation, rewriting, formatting, extraction

## Interface

### Creating a Language Model

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Using the factory (recommended)
const model = AIFactory.createLanguage(
  "openai",                        // Provider name
  "gpt-4",                         // Model identifier
  {                                // Optional configuration
    temperature: 0.7,              // Creativity (0.0-2.0)
    maxTokens: 1000,               // Response length limit
    topP: 0.9,                     // Nucleus sampling
    structured: { type: "json" },  // JSON output mode
    timeout: 60,                   // Request timeout in seconds
  }
);
```

### Core Methods

All model methods are async — there is no sync/async duality like in the Python sibling library.

#### `chatComplete(messages, options?)`

Text generation from message history.

```typescript
const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "What is machine learning?" },
];

const response = await model.chatComplete(messages);
console.log(response.content); // Shortcut for response.choices[0].message.content
```

### Streaming Responses

Use `chatCompleteStream` to receive responses token by token:

```typescript
for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

## Parameters

### Common Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `temperature` | number | 1.0 | Controls randomness (0.0 = deterministic, 2.0 = very random) |
| `maxTokens` | number | 850 | Maximum tokens in response |
| `topP` | number | 0.9 | Nucleus sampling threshold (alternative to temperature) |
| `structured` | object | undefined | Enable structured output (e.g., `{ type: "json" }`) |
| `timeout` | number | 60 | Request timeout in seconds |

### Message Format

Messages follow the OpenAI chat format (`ChatMessage`):

```typescript
{
  role: "system" | "user" | "assistant" | "tool",
  content: string  // The message text
}
```

### Parameter Priority

For parameters like `temperature` and `maxTokens`:

1. **Per-call options** (highest priority): `await model.chatComplete(messages, { temperature: 0.5 })`
2. **Config object**: `AIFactory.createLanguage(..., { temperature: 0.7 })`
3. **Provider default** (lowest priority)

## Response Structure

All LLM providers return standardized `ChatCompletion` objects:

```typescript
const response = await model.chatComplete(messages);

// Access response content
response.content;                          // Shortcut to message content
response.choices[0].message.content;       // Full path to content
response.choices[0].message.role;          // "assistant"

// Metadata
response.model;                            // Model name used
response.usage?.totalTokens;               // Total tokens consumed
response.usage?.promptTokens;              // Input tokens
response.usage?.completionTokens;          // Output tokens

// Streaming responses
for await (const chunk of model.chatCompleteStream(messages)) {
  chunk.choices[0]?.delta.content;         // Incremental content
}
```

### Handling Reasoning Traces

Some models (like Qwen3, DeepSeek R1) include chain-of-thought reasoning in `<think>` tags. The `Message` class provides convenient getters to parse these:

```typescript
const response = await model.chatComplete(messages);
const msg = response.choices[0].message;

// Full response with reasoning
msg.content;         // "<think>Let me analyze...</think>\n\n42"

// Just the reasoning trace (returns null if no <think> tags)
msg.thinking;        // "Let me analyze..."

// Just the actual answer (with <think> tags removed)
msg.cleanedContent;  // "42"
```

Multiple `<think>` blocks are concatenated. If the response has no `<think>` tags, `thinking` returns `null` and `cleanedContent` returns the full content unchanged.

## Structured Output

Request JSON-formatted responses (where supported):

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  structured: { type: "json" },
});

const messages = [
  { role: "user", content: "List three countries in JSON format" },
];

const response = await model.chatComplete(messages);
// Response content will be valid JSON
```

**Supported Providers**: OpenAI, Anthropic, Google, Groq, OpenAI-Compatible (varies), Mistral, DeepSeek, xAI, DashScope, MiniMax, OpenRouter, Azure, Perplexity

## Provider Selection

→ **See [Provider Comparison](../providers/README.md)** for detailed comparison and selection guide.

### Quick Provider Guide

- **OpenAI**: Industry standard, best overall quality, extensive model selection
- **Anthropic**: Excellent reasoning, long context support, safety-focused
- **Google (Gemini)**: Strong multimodal, competitive pricing
- **OpenAI-Compatible**: Local deployment (Ollama, LM Studio, vLLM)
- **Groq**: Fastest inference, limited model selection
- **Azure**: Enterprise compliance, private deployment
- **Ollama**: Local models, privacy-focused, no API costs

## Advanced Topics

- **Tool/Function Calling**: [docs/features/tool-calling.md](../features/tool-calling.md) - Let models call functions
- **Timeout Configuration**: [docs/advanced/timeout-configuration.md](../advanced/timeout-configuration.md)
- **Model Discovery**: [docs/advanced/model-discovery.md](../advanced/model-discovery.md)
- **Differences from the Python library**: [docs/python-differences.md](../python-differences.md)

## Examples

### Basic Chat Completion

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("openai", "gpt-4");

const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "Explain quantum computing in one sentence." },
];

const response = await model.chatComplete(messages);
console.log(response.content);
```

### Streaming with Temperature Control

```typescript
const model = AIFactory.createLanguage(
  "anthropic", "claude-3-5-sonnet-20241022",
  { temperature: 0.3 }
);

const messages = [{ role: "user", content: "Write a haiku about coding" }];

for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

### JSON Output

```typescript
const model = AIFactory.createLanguage("openai", "gpt-4", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "Extract key information as JSON: 'John Smith, age 30, lives in NYC'",
}];

const response = await model.chatComplete(messages);
console.log(response.content); // Valid JSON string
```

### Multi-Turn Conversation

```typescript
const model = AIFactory.createLanguage("google", "gemini-pro");

const messages = [
  { role: "system", content: "You are a math tutor." },
  { role: "user", content: "What is 15 * 24?" },
  { role: "assistant", content: "15 * 24 = 360" },
  { role: "user", content: "How did you calculate that?" },
];

const response = await model.chatComplete(messages);
console.log(response.content);
```

### Handling Reasoning Traces

```typescript
// Works with models that include <think> tags (Qwen3, DeepSeek R1, etc.)
const model = AIFactory.createLanguage(
  "openai-compatible", "qwen/qwen3-4b",
  { baseUrl: "http://localhost:1234/v1" }
);

const messages = [{ role: "user", content: "What is 15 * 24?" }];
const response = await model.chatComplete(messages);
const msg = response.choices[0].message;

// Get just the answer, without the reasoning
console.log(msg.cleanedContent); // "360"

// Or inspect the reasoning for debugging
if (msg.thinking) {
  console.log(`Model's reasoning: ${msg.thinking}`);
}
```

### Tool Calling

```typescript
import { AIFactory, type Tool } from "@lfnovo/esperanto";

// Define a tool
const tools: Tool[] = [
  {
    type: "function",
    function: {
      name: "get_weather",
      description: "Get weather for a location",
      parameters: {
        type: "object",
        properties: { city: { type: "string" } },
        required: ["city"],
      },
    },
  },
];

// Use tools with any provider
const model = AIFactory.createLanguage("openai", "gpt-4o");
const response = await model.chatComplete(
  [{ role: "user", content: "What's the weather in Tokyo?" }],
  { tools }
);

// Check for tool calls
for (const tc of response.choices[0].message.toolCalls ?? []) {
  console.log(`Tool: ${tc.function.name}, Args: ${tc.function.arguments}`);
}
```

See [Tool Calling Guide](../features/tool-calling.md) for complete documentation.

## See Also

- [Provider Setup Guides](../providers/README.md)
- [Tool Calling](../features/tool-calling.md)
- [Embedding Models](./embedding.md)
- [Speech-to-Text](./speech-to-text.md)
- [Text-to-Speech](./text-to-speech.md)
