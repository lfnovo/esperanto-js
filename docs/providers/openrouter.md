# OpenRouter

## Overview

OpenRouter provides unified access to multiple AI models from different providers through a single API. It acts as a gateway to models from OpenAI, Anthropic, Google, Meta, Mistral, and many others, offering flexibility and easy model switching.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | Access to 100+ models from multiple providers |
| Embeddings | ✅ | Embedding models routed through OpenRouter |
| Reranking | ❌ | Not available |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ❌ | Not available |

**Official Documentation:** https://openrouter.ai/docs

## Prerequisites

### Account Requirements
- OpenRouter account (sign up at https://openrouter.ai)
- API key with credits or payment method

### Getting API Keys
1. Visit https://openrouter.ai/keys
2. Click "Create Key"
3. Copy and store the key securely

## Environment Variables

```bash
# OpenRouter API key (required)
OPENROUTER_API_KEY="sk-or-v1-..."

# OpenRouter base URL (optional, defaults to https://openrouter.ai/api/v1)
OPENROUTER_BASE_URL="https://openrouter.ai/api/v1"
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`, `baseUrl: "..."`)
2. Environment variables (`OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`)
3. Default base URL (`https://openrouter.ai/api/v1`)

## Quick Start

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create OpenRouter model
// You can use any model available on OpenRouter
const model = AIFactory.createLanguage("openrouter", "anthropic/claude-3.5-sonnet");

// Chat completion
const messages = [{ role: "user", content: "Explain quantum computing" }];
const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

> **Note:** All model methods in @lfnovo/esperanto are async — there is no sync/async split like in the Python library.

## Capabilities

### Language Models (LLM)

**Available Model Categories:**

OpenRouter provides access to 100+ models. Here are some popular choices:

**OpenAI Models:**
- `openai/gpt-4o` - Latest GPT-4 Optimized
- `openai/gpt-4-turbo` - Fast GPT-4
- `openai/gpt-3.5-turbo` - Cost-effective

**Anthropic Models:**
- `anthropic/claude-3.5-sonnet` - Latest Claude
- `anthropic/claude-3-opus` - Most capable Claude
- `anthropic/claude-3-haiku` - Fast Claude

**Google Models:**
- `google/gemini-2.0-flash-exp` - Latest Gemini
- `google/gemini-pro-1.5` - Balanced Gemini

**Meta Models:**
- `meta-llama/llama-3.1-405b-instruct` - Largest Llama
- `meta-llama/llama-3.1-70b-instruct` - Balanced Llama
- `meta-llama/llama-3.1-8b-instruct` - Fast Llama

**Mistral Models:**
- `mistralai/mistral-large` - Most capable Mistral
- `mistralai/mistral-small` - Fast Mistral
- `mistralai/codestral` - Code specialist

**Other Popular Models:**
- `perplexity/llama-3.1-sonar-large-128k-online` - With web search
- `deepseek/deepseek-chat` - Cost-effective
- `qwen/qwen-2.5-72b-instruct` - Multilingual

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("openrouter", "anthropic/claude-3.5-sonnet", {
  temperature: 0.7,             // Randomness (0.0 - 2.0)
  maxTokens: 1000,              // Maximum response length
  topP: 0.9,                    // Nucleus sampling
  structured: { type: "json" }, // JSON mode (model-dependent)
  timeout: 60,                  // Request timeout in seconds
});
```

**Example - Basic Chat:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create OpenRouter model
const model = AIFactory.createLanguage("openrouter", "anthropic/claude-3.5-sonnet");

// Simple chat
const messages = [
  { role: "system", content: "You are a helpful assistant." },
  { role: "user", content: "What's the capital of France?" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Switch Models Easily:**

```typescript
// Try different models with same code
const modelsToTry = [
  "anthropic/claude-3.5-sonnet",
  "openai/gpt-4o",
  "google/gemini-2.0-flash-exp",
  "meta-llama/llama-3.1-70b-instruct",
];

const messages = [{ role: "user", content: "Explain machine learning in simple terms" }];

for (const modelName of modelsToTry) {
  const model = AIFactory.createLanguage("openrouter", modelName);
  const response = await model.chatComplete(messages);
  console.log(`\n${modelName}:`);
  console.log(response.choices[0].message.content.slice(0, 200) + "...");
}
```

**Example - Streaming:**

```typescript
const model = AIFactory.createLanguage("openrouter", "anthropic/claude-3.5-sonnet");

const messages = [{ role: "user", content: "Write a short story about AI" }];

for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

**Example - JSON Mode:**

```typescript
// Note: JSON mode support depends on the specific model
const model = AIFactory.createLanguage("openrouter", "openai/gpt-4o", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "List three programming languages as JSON",
}];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Free Models:**

```typescript
// OpenRouter offers some free models
const freeModel = AIFactory.createLanguage("openrouter", "meta-llama/llama-3.1-8b-instruct:free");

const messages = [{ role: "user", content: "Hello!" }];
const response = await freeModel.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Code Generation:**

```typescript
// Use a code-specialized model
const codeModel = AIFactory.createLanguage("openrouter", "mistralai/codestral");

const messages = [{
  role: "user",
  content: "Write a TypeScript function to implement quicksort",
}];

const response = await codeModel.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Multi-turn Conversation:**

```typescript
// Build conversation with context
const model = AIFactory.createLanguage("openrouter", "openai/gpt-4o");

const messages = [
  { role: "user", content: "What is Python?" },
  { role: "assistant", content: "Python is a high-level programming language..." },
  { role: "user", content: "What are its main advantages?" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Temperature Control:**

```typescript
// More creative (higher temperature)
const creativeModel = AIFactory.createLanguage("openrouter", "anthropic/claude-3.5-sonnet", {
  temperature: 1.2,
  maxTokens: 1024,
});

// More focused (lower temperature)
const focusedModel = AIFactory.createLanguage("openrouter", "anthropic/claude-3.5-sonnet", {
  temperature: 0.3,
  maxTokens: 1024,
});
```

### Embeddings

OpenRouter also routes embedding models through the same API:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const embedder = AIFactory.createEmbedding("openrouter", "openai/text-embedding-3-small");

// embed() returns number[][]
const embeddings = await embedder.embed(["Hello, world!", "Another document"]);
console.log(`${embeddings.length} embeddings, ${embeddings[0].length} dimensions each`);
```

## Advanced Features

### Model Discovery

Browse available models at https://openrouter.ai/models or discover them through Esperanto:

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const models = await AIFactory.getProviderModels("openrouter");
for (const model of models.slice(0, 10)) { // Show first 10
  console.log(model.id);
}
```

### Free Models

OpenRouter offers free access to some models:

```typescript
// Free models (append :free to model ID)
const freeModels = [
  "meta-llama/llama-3.1-8b-instruct:free",
  "google/gemma-2-9b-it:free",
  "mistralai/mistral-7b-instruct:free",
];

const model = AIFactory.createLanguage("openrouter", freeModels[0]);
```

### Cost Optimization

Choose models based on your budget:

```typescript
// Expensive but highest quality
const premiumModel = AIFactory.createLanguage("openrouter", "anthropic/claude-3-opus");

// Balanced cost/performance
const balancedModel = AIFactory.createLanguage("openrouter", "openai/gpt-4o-mini");

// Budget-friendly
const budgetModel = AIFactory.createLanguage("openrouter", "meta-llama/llama-3.1-8b-instruct");
```

### Timeout Configuration

Customize request timeouts:

```typescript
// Extended timeout for complex tasks
const model = AIFactory.createLanguage("openrouter", "anthropic/claude-3-opus", {
  timeout: 120, // 2 minutes
  maxTokens: 4096,
});
```

## Model Selection Guide

### For Quality
**Best:** Claude 3.5 Sonnet, GPT-4o, Claude 3 Opus
```typescript
const model = AIFactory.createLanguage("openrouter", "anthropic/claude-3.5-sonnet");
```

### For Speed
**Best:** GPT-3.5 Turbo, Claude 3 Haiku, Gemini Flash
```typescript
const model = AIFactory.createLanguage("openrouter", "google/gemini-2.0-flash-exp");
```

### For Coding
**Best:** Codestral, GPT-4o, Claude 3.5 Sonnet
```typescript
const model = AIFactory.createLanguage("openrouter", "mistralai/codestral");
```

### For Cost
**Best:** Free models, Llama 3.1 8B, GPT-4o-mini
```typescript
const model = AIFactory.createLanguage("openrouter", "meta-llama/llama-3.1-8b-instruct");
```

### For Long Context
**Best:** Claude 3 (200K), GPT-4 Turbo (128K), Gemini 1.5 Pro (2M)
```typescript
const model = AIFactory.createLanguage("openrouter", "google/gemini-pro-1.5");
```

### For Multilingual
**Best:** Qwen 2.5, Mistral models, Gemini
```typescript
const model = AIFactory.createLanguage("openrouter", "qwen/qwen-2.5-72b-instruct");
```

## Use Cases

### When to Choose OpenRouter

**Perfect for:**
- Model comparison and benchmarking
- Flexibility to switch providers easily
- Access to models not directly available
- Fallback strategies (try multiple models)
- Cost optimization across providers
- Single API for multiple providers
- Avoiding vendor lock-in

**Consider alternatives if:**
- Using only one provider consistently
- Need provider-specific features
- Want direct provider billing
- Require lowest possible latency

### Common Applications

**1. Model Comparison:**
```typescript
async function compareModels(question: string, models: string[]) {
  const results: Record<string, string> = {};
  for (const modelName of models) {
    const model = AIFactory.createLanguage("openrouter", modelName);
    const messages = [{ role: "user", content: question }];
    const response = await model.chatComplete(messages);
    results[modelName] = response.choices[0].message.content;
  }
  return results;
}

const models = [
  "anthropic/claude-3.5-sonnet",
  "openai/gpt-4o",
  "google/gemini-2.0-flash-exp",
];

const results = await compareModels("Explain quantum computing", models);
```

**2. Fallback Strategy:**
```typescript
async function chatWithFallback(messages: { role: string; content: string }[]) {
  // Try models in order of preference
  const models = [
    "anthropic/claude-3.5-sonnet",
    "openai/gpt-4o",
    "meta-llama/llama-3.1-70b-instruct",
  ];

  for (const modelName of models) {
    try {
      const model = AIFactory.createLanguage("openrouter", modelName);
      return await model.chatComplete(messages);
    } catch (error) {
      console.log(`Failed with ${modelName}: ${(error as Error).message}`);
    }
  }

  throw new Error("All models failed");
}
```

**3. Cost-Optimized Pipeline:**
```typescript
// Use cheap model for simple tasks, premium for complex
async function smartCompletion(question: string, complexity: "low" | "medium" | "high" = "low") {
  let model;
  if (complexity === "low") {
    model = AIFactory.createLanguage("openrouter", "meta-llama/llama-3.1-8b-instruct");
  } else if (complexity === "medium") {
    model = AIFactory.createLanguage("openrouter", "openai/gpt-4o-mini");
  } else {
    model = AIFactory.createLanguage("openrouter", "anthropic/claude-3-opus");
  }

  const messages = [{ role: "user", content: question }];
  return model.chatComplete(messages);
}
```

**4. Specialized Tasks:**
```typescript
// Use best model for each task type
function getSpecializedModel(taskType: "code" | "creative" | "analysis" | "chat") {
  const models = {
    code: "mistralai/codestral",
    creative: "anthropic/claude-3.5-sonnet",
    analysis: "openai/gpt-4o",
    chat: "meta-llama/llama-3.1-70b-instruct",
  };
  return AIFactory.createLanguage("openrouter", models[taskType]);
}

const codeModel = getSpecializedModel("code");
const creativeModel = getSpecializedModel("creative");
```

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key at https://openrouter.ai/keys

**Insufficient Credits:**
```
Error: Insufficient credits
```
**Solution:** Add credits at https://openrouter.ai/credits

**Model Not Available:**
```
Error: Model not found
```
**Solution:**
- Check model ID at https://openrouter.ai/models
- Ensure correct format: `provider/model-name`

**Rate Limit Error:**
```
Error: Rate limit exceeded
```
**Solution:** Implement retry logic or upgrade plan

**Timeout Error:**
```
Error: Request timed out
```
**Solution:** Increase timeout:
```typescript
const model = AIFactory.createLanguage("openrouter", "anthropic/claude-3-opus", {
  timeout: 120,
});
```

### Best Practices

1. **Use Full Model IDs:** Always include provider prefix (e.g., `anthropic/claude-3.5-sonnet`)

2. **Monitor Costs:** Different models have different pricing - check https://openrouter.ai/models

3. **Free Models:** Append `:free` for free tier (limited availability)

4. **Model Selection:** Choose based on your specific needs (quality, speed, cost)

5. **Fallback Strategy:** Implement fallbacks for production applications

6. **Check Capabilities:** Not all models support all features (JSON mode, function calling, etc.)

7. **Credits:** Keep credits topped up for uninterrupted service

## Performance Characteristics

### Response Times
Varies by model:
- **Fast models**: GPT-3.5, Claude Haiku (1-2 seconds)
- **Balanced**: GPT-4o, Gemini Flash (2-4 seconds)
- **Premium**: Claude Opus, GPT-4 (3-8 seconds)

### Context Windows
Varies by model:
- **Standard**: 4K-32K tokens (most models)
- **Extended**: 128K tokens (GPT-4 Turbo, Claude)
- **Long**: 200K tokens (Claude 3)
- **Very Long**: 1-2M tokens (Gemini 1.5)

### Pricing
Check current pricing at https://openrouter.ai/models
- Ranges from free to premium
- Pay only for what you use
- No subscription required

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [OpenAI Provider](./openai.md)
- [Anthropic Provider](./anthropic.md)
- [Google Provider](./google.md)
- [Mistral Provider](./mistral.md)
