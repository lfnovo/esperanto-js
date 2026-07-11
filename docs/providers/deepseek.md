# DeepSeek

## Overview

DeepSeek provides powerful language models with a focus on reasoning, coding, and general-purpose tasks. Their models offer competitive performance at attractive pricing, making them a strong choice for production applications.

In @lfnovo/esperanto, DeepSeek is implemented as a **built-in OpenAI-compatible profile** — use it directly as a provider name with `AIFactory.createLanguage`.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | deepseek-chat, deepseek-reasoner |
| Embeddings | ❌ | Not available |
| Reranking | ❌ | Not available |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ❌ | Not available |

**Official Documentation:** https://platform.deepseek.com/docs

## Prerequisites

### Account Requirements
- DeepSeek account (sign up at https://platform.deepseek.com)
- API key with credits or billing enabled

### Getting API Keys
1. Visit https://platform.deepseek.com/api_keys
2. Click "Create API Key"
3. Copy and store the key securely

## Environment Variables

```bash
# DeepSeek API key (required)
DEEPSEEK_API_KEY="sk-..."
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`DEEPSEEK_API_KEY`)

## Quick Start

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create DeepSeek model
const model = AIFactory.createLanguage("deepseek", "deepseek-chat");

// Chat completion
const messages = [{ role: "user", content: "Explain quantum computing" }];
const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

> **Note:** All model methods in @lfnovo/esperanto are async — there is no sync/async split like in the Python library. DeepSeek is one of the built-in OpenAI-compatible profiles (alongside `xai`, `dashscope`, and `minimax`) — see the [OpenAI-Compatible Provider](./openai-compatible.md) for how profiles work.

## Capabilities

### Language Models (LLM)

**Available Models:**

| Model | Context Window | Best For |
|-------|----------------|----------|
| **deepseek-chat** | 64K tokens | General purpose, balanced performance |
| **deepseek-reasoner** | 64K tokens | Complex reasoning, step-by-step thinking |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("deepseek", "deepseek-chat", {
  temperature: 0.7,             // Randomness (0.0 - 2.0)
  maxTokens: 1000,              // Maximum response length
  topP: 0.9,                    // Nucleus sampling
  structured: { type: "json" }, // JSON mode
  timeout: 60,                  // Request timeout in seconds
});
```

**Example - Basic Chat:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create DeepSeek model
const model = AIFactory.createLanguage("deepseek", "deepseek-chat");

// Simple chat
const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "What's the capital of France?" },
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
// Enable JSON output
const model = AIFactory.createLanguage("deepseek", "deepseek-chat", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "List three programming languages as JSON with name, year, and creator",
}];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
// Response will be valid JSON
```

**Example - Reasoning Model:**

```typescript
// Use deepseek-reasoner for complex reasoning
const reasoner = AIFactory.createLanguage("deepseek", "deepseek-reasoner");

const messages = [{
  role: "user",
  content: "Solve this logic puzzle: If all roses are flowers and some flowers fade quickly, can we conclude that some roses fade quickly?",
}];

const response = await reasoner.chatComplete(messages);
console.log(response.choices[0].message.content);
// Model will show step-by-step reasoning
```

**Example - Code Generation:**

```typescript
// DeepSeek excels at coding tasks
const model = AIFactory.createLanguage("deepseek", "deepseek-chat");

const messages = [{
  role: "user",
  content: "Write a TypeScript function to implement binary search with error handling",
}];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Multi-turn Conversation:**

```typescript
// Build conversation with context
const messages = [
  { role: "user", content: "What is Rust?" },
  { role: "assistant", content: "Rust is a systems programming language..." },
  { role: "user", content: "What are its main advantages over C++?" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Temperature Control:**

```typescript
// More creative (higher temperature)
const creativeModel = AIFactory.createLanguage("deepseek", "deepseek-chat", {
  temperature: 1.5,
  maxTokens: 1024,
});

// More focused (lower temperature)
const focusedModel = AIFactory.createLanguage("deepseek", "deepseek-chat", {
  temperature: 0.3,
  maxTokens: 1024,
});

const messages = [{ role: "user", content: "Write a creative story about AI." }];

const creativeResponse = await creativeModel.chatComplete(messages);
const focusedResponse = await focusedModel.chatComplete(messages);
```

**Example - Long Context:**

```typescript
// DeepSeek supports 64K token context
const model = AIFactory.createLanguage("deepseek", "deepseek-chat");

const longDocument = `
[Your long document content here - up to 64K tokens]
`;

const messages = [
  { role: "user", content: `Analyze and summarize this document:\n\n${longDocument}` },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

## Advanced Features

### JSON Mode

DeepSeek supports structured JSON output:

```typescript
const model = AIFactory.createLanguage("deepseek", "deepseek-chat", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "Create a JSON object representing a book with title, author, year, and genres",
}];

const response = await model.chatComplete(messages);
// Response will be valid JSON
```

### Reasoning Model

Use deepseek-reasoner for complex logical tasks:

```typescript
const reasoner = AIFactory.createLanguage("deepseek", "deepseek-reasoner");

// Complex reasoning task
const messages = [{
  role: "user",
  content: `
    Three friends - Alice, Bob, and Carol - have different favorite colors: red, blue, and green.
    - Alice doesn't like red
    - Bob's favorite is not blue
    - Carol's favorite is green
    What is each person's favorite color?
  `,
}];

const response = await reasoner.chatComplete(messages);
// Model provides step-by-step reasoning
```

### Timeout Configuration

Customize request timeouts:

```typescript
// Extended timeout for complex tasks
const model = AIFactory.createLanguage("deepseek", "deepseek-chat", {
  timeout: 120, // 2 minutes
  maxTokens: 4096,
});
```

## Model Selection Guide

### DeepSeek Chat (Recommended for General Use)
**Best for:** Most use cases, balanced performance
- Excellent general-purpose capabilities
- Strong coding abilities
- Good reasoning skills
- Fast response times
- Cost-effective for production

```typescript
const model = AIFactory.createLanguage("deepseek", "deepseek-chat");
```

### DeepSeek Reasoner (Best for Complex Reasoning)
**Best for:** Logic puzzles, complex analysis, step-by-step reasoning
- Shows reasoning process
- Excellent for logical tasks
- Good for mathematical problems
- Educational use cases
- Transparent thinking process

```typescript
const model = AIFactory.createLanguage("deepseek", "deepseek-reasoner");
```

## Performance Characteristics

### Context Window
Both models support 64K token context:
- Approximately 48,000 words
- Long document processing
- Extensive conversation history

### Response Speed
- **Chat**: Fast (1-3 seconds typical)
- **Reasoner**: Moderate (2-5 seconds, includes reasoning steps)

### Strengths
- **Coding**: Excellent code generation and understanding
- **Reasoning**: Strong logical reasoning capabilities
- **Cost**: Competitive pricing
- **Context**: Good long-context handling (64K tokens)

## Use Cases

### When to Choose DeepSeek

**Perfect for:**
- Code generation and analysis
- Logical reasoning tasks
- Cost-sensitive production deployments
- General-purpose applications
- Educational tools (with reasoner model)
- Long-context tasks

**Consider alternatives if:**
- Need strongest reasoning (use Claude Opus or GPT-4)
- Need multimodal capabilities
- Require specialized domain knowledge
- Need embeddings or other modalities

### Common Applications

**1. Code Generation:**
```typescript
const model = AIFactory.createLanguage("deepseek", "deepseek-chat");

const messages = [{
  role: "user",
  content: "Create a TypeScript class for a binary search tree with insert, search, and delete methods",
}];

const response = await model.chatComplete(messages);
```

**2. Logical Analysis:**
```typescript
const reasoner = AIFactory.createLanguage("deepseek", "deepseek-reasoner");

const messages = [{
  role: "user",
  content: "Analyze the logic of this argument: [complex argument]",
}];

const response = await reasoner.chatComplete(messages);
```

**3. Code Review:**
```typescript
const model = AIFactory.createLanguage("deepseek", "deepseek-chat");

const code = `
function calculateSum(numbers: number[]): number {
  let total = 0;
  for (const num of numbers) {
    total += num;
  }
  return total;
}
`;

const messages = [{
  role: "user",
  content: `Review this code and suggest improvements:\n\n${code}`,
}];

const response = await model.chatComplete(messages);
```

**4. Educational Explanations:**
```typescript
const reasoner = AIFactory.createLanguage("deepseek", "deepseek-reasoner");

const messages = [{
  role: "user",
  content: "Explain how quicksort algorithm works with step-by-step reasoning",
}];

const response = await reasoner.chatComplete(messages);
```

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key at https://platform.deepseek.com/api_keys

**Rate Limit Error:**
```
Error: Rate limit exceeded
```
**Solution:** Implement retry logic with exponential backoff or upgrade plan

**Context Length Exceeded:**
```
Error: Prompt is too long
```
**Solution:**
- Reduce message history
- Summarize earlier messages
- Maximum is 64K tokens

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase timeout:
```typescript
const model = AIFactory.createLanguage("deepseek", "deepseek-chat", {
  timeout: 120,
  maxTokens: 1024,
});
```

**Invalid Model Name:**
```
Error: Model not found
```
**Solution:** Use exact model names:
- `deepseek-chat`
- `deepseek-reasoner`

### Best Practices

1. **Choose Right Model:**
   - Use `deepseek-chat` for most tasks
   - Use `deepseek-reasoner` when you need to see the thinking process

2. **Temperature Settings:**
   - 0.3-0.5 for factual/code tasks
   - 0.7-1.0 for creative tasks
   - Up to 2.0 for highly creative outputs

3. **System Messages:** Use clear system messages to set context and behavior

4. **Streaming:** Enable streaming for better UX with longer responses

5. **JSON Mode:** Use structured output when you need parseable results

6. **Context Management:** Take advantage of 64K context for long documents

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [OpenAI-Compatible Provider](./openai-compatible.md)
- [OpenAI Provider](./openai.md)
- [Anthropic Provider](./anthropic.md)
- [Mistral Provider](./mistral.md)
- [Google Provider](./google.md)
