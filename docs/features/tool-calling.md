# Tool/Function Calling

## Overview

Tool calling (also known as function calling) allows language models to request execution of predefined functions during a conversation. This enables models to interact with external systems, retrieve real-time data, or perform actions on behalf of users.

Esperanto provides a **unified tool calling interface** that works consistently across all supported providers. Define your tools once, and use them with OpenAI, Anthropic, Google, Groq, Mistral, and more.

## Quick Start

```typescript
import { AIFactory, type Tool } from "@lfnovo/esperanto";

// Define a tool
const weatherTool: Tool = {
  type: "function",
  function: {
    name: "get_weather",
    description: "Get the current weather for a location",
    parameters: {
      type: "object",
      properties: {
        location: {
          type: "string",
          description: "City name, e.g., 'San Francisco, CA'",
        },
        unit: {
          type: "string",
          enum: ["celsius", "fahrenheit"],
          description: "Temperature unit",
        },
      },
      required: ["location"],
    },
  },
};

// Create a model with tools
const model = AIFactory.createLanguage("openai", "gpt-4o", {
  tools: [weatherTool],
});

// Send a message that might trigger tool use
const messages = [{ role: "user", content: "What's the weather in Tokyo?" }];
const response = await model.chatComplete(messages);

// Check if the model wants to call a tool
if (response.choices[0].message.toolCalls) {
  const toolCall = response.choices[0].message.toolCalls[0];
  console.log(`Tool: ${toolCall.function.name}`);
  console.log(`Arguments: ${toolCall.function.arguments}`);
}
```

## Tool Definition

### Tool Types

Esperanto provides typed interfaces for tool definitions:

```typescript
import type { Tool, ToolFunction } from "@lfnovo/esperanto";

// ToolFunction defines the function signature
const fn: ToolFunction = {
  name: "search_database",            // Function name (required)
  description: "Search the database", // What the function does (required)
  parameters: {                       // JSON Schema for parameters
    type: "object",
    properties: {
      query: { type: "string" },
      limit: { type: "integer", default: 10 },
    },
    required: ["query"],
  },
  strict: true, // OpenAI-only: Enable strict mode for guaranteed schema adherence
};

// Tool wraps the function
const tool: Tool = {
  type: "function", // Currently only "function" is supported
  function: fn,
};
```

### Parameters Schema

The `parameters` field uses [JSON Schema](https://json-schema.org/) to define the function's input:

```typescript
const parameters = {
  type: "object",
  properties: {
    // String parameter
    name: {
      type: "string",
      description: "The user's name",
    },
    // Number with constraints
    age: {
      type: "integer",
      minimum: 0,
      maximum: 150,
    },
    // Enum (fixed choices)
    status: {
      type: "string",
      enum: ["active", "inactive", "pending"],
    },
    // Array
    tags: {
      type: "array",
      items: { type: "string" },
    },
    // Nested object
    address: {
      type: "object",
      properties: {
        street: { type: "string" },
        city: { type: "string" },
      },
    },
  },
  required: ["name", "status"], // Required fields
};
```

## Using Tools

### Passing Tools

Tools can be configured at two levels:

```typescript
// 1. Instance level - tools available for all calls
const model = AIFactory.createLanguage("openai", "gpt-4o", {
  tools: [weatherTool, searchTool],
});
const response = await model.chatComplete(messages);

// 2. Call level - override for specific request
const overridden = await model.chatComplete(messages, {
  tools: [differentTool], // Overrides instance tools
});
```

### Tool Choice

Control how the model uses tools:

```typescript
// "auto" (default) - Model decides whether to use tools
await model.chatComplete(messages, { toolChoice: "auto" });

// "required" - Model must call at least one tool
await model.chatComplete(messages, { toolChoice: "required" });

// "none" - Model cannot use tools (even if provided)
await model.chatComplete(messages, { toolChoice: "none" });

// Specific tool - Force calling a particular tool
await model.chatComplete(messages, {
  toolChoice: { type: "function", function: { name: "get_weather" } },
});
```

### Parallel Tool Calls

Some providers allow models to request multiple tool calls in a single response:

```typescript
// Allow parallel tool calls (default for most providers)
await model.chatComplete(messages, { parallelToolCalls: true });

// Force single tool call per response
await model.chatComplete(messages, { parallelToolCalls: false });
```

## Processing Tool Calls

### Reading Tool Call Responses

When a model decides to call a tool, the response contains `toolCalls`:

```typescript
const response = await model.chatComplete(messages, { tools });

const message = response.choices[0].message;

if (message.toolCalls) {
  for (const toolCall of message.toolCalls) {
    // Unique ID for this tool call
    console.log(`ID: ${toolCall.id}`);

    // Function name
    console.log(`Function: ${toolCall.function.name}`);

    // Arguments as JSON string
    console.log(`Arguments (raw): ${toolCall.function.arguments}`);

    // Parse arguments
    const args = JSON.parse(toolCall.function.arguments);
    console.log("Arguments (parsed):", args);
  }
} else {
  // Model responded with text instead
  console.log(`Response: ${message.content}`);
}
```

### ToolCall Structure

```typescript
import type { ToolCall } from "@lfnovo/esperanto";

// ToolCall has these fields:
const toolCall: ToolCall = {
  id: "call_abc123",         // Unique identifier
  type: "function",          // Always "function" currently
  function: {
    name: "get_weather",     // Function to call
    arguments: '{"location": "Tokyo"}', // JSON string of arguments
  },
  index: 0,                  // Optional: index for streaming
};
```

## Multi-Turn Conversations

To continue a conversation after tool calls, send the tool results back to the model:

```typescript
import type { ChatMessage } from "@lfnovo/esperanto";

// Initial request
const messages: ChatMessage[] = [
  { role: "user", content: "What's the weather in Tokyo and London?" },
];
const response = await model.chatComplete(messages, { tools });

// Model requests tool calls
const assistantMessage = response.choices[0].message;
if (assistantMessage.toolCalls) {
  // Add assistant's message (with toolCalls) to history
  messages.push({
    role: "assistant",
    toolCalls: assistantMessage.toolCalls.map((tc) => ({
      id: tc.id,
      type: tc.type,
      function: {
        name: tc.function.name,
        arguments: tc.function.arguments,
      },
    })),
  });

  // Execute each tool and add results
  for (const toolCall of assistantMessage.toolCalls) {
    // Execute your tool (implement this based on your needs)
    const result = executeTool(
      toolCall.function.name,
      JSON.parse(toolCall.function.arguments)
    );

    // Add tool result to messages
    messages.push({
      role: "tool",
      toolCallId: toolCall.id,
      content: JSON.stringify(result), // Must be a string
    });
  }

  // Get final response with tool results
  const finalResponse = await model.chatComplete(messages, { tools });
  console.log(finalResponse.content);
}
```

### Complete Multi-Turn Example

```typescript
import { AIFactory, type ChatMessage, type Tool } from "@lfnovo/esperanto";

// Define tools
const tools: Tool[] = [
  {
    type: "function",
    function: {
      name: "get_weather",
      description: "Get weather for a city",
      parameters: {
        type: "object",
        properties: {
          city: { type: "string" },
        },
        required: ["city"],
      },
    },
  },
];

// Simulated tool execution
function executeTool(name: string, args: Record<string, unknown>): object {
  if (name === "get_weather") {
    // In reality, call a weather API
    return { temperature: 22, condition: "sunny", city: args.city };
  }
  return { error: `Unknown tool: ${name}` };
}

// Create model
const model = AIFactory.createLanguage("openai", "gpt-4o");

// Conversation loop
const messages: ChatMessage[] = [
  { role: "user", content: "What's the weather in Paris?" },
];

while (true) {
  const response = await model.chatComplete(messages, { tools });
  const message = response.choices[0].message;

  if (!message.toolCalls) {
    // No more tool calls - print final response
    console.log(`Assistant: ${message.content}`);
    break;
  }

  // Add assistant message with tool calls
  messages.push({
    role: "assistant",
    toolCalls: message.toolCalls.map((tc) => ({
      id: tc.id,
      type: tc.type,
      function: {
        name: tc.function.name,
        arguments: tc.function.arguments,
      },
    })),
  });

  // Execute tools and add results
  for (const toolCall of message.toolCalls) {
    const args = JSON.parse(toolCall.function.arguments);
    const result = executeTool(toolCall.function.name, args);

    messages.push({
      role: "tool",
      toolCallId: toolCall.id,
      content: JSON.stringify(result),
    });
  }
}
```

## Validation

Esperanto can validate tool call arguments against the JSON schema:

```typescript
import { ToolCallValidationError } from "@lfnovo/esperanto";

try {
  const response = await model.chatComplete(messages, {
    tools,
    validateToolCalls: true, // Enable validation
  });
} catch (error) {
  if (error instanceof ToolCallValidationError) {
    console.log(`Tool '${error.toolName}' validation failed:`);
    for (const message of error.errors) {
      console.log(`  - ${message}`);
    }
  } else {
    throw error;
  }
}
```

Validation uses a built-in JSON-Schema-subset validator — no extra dependency is needed.

### Manual Validation

You can also validate tool calls manually:

```typescript
import { validateToolCall, validateToolCalls, findToolByName } from "@lfnovo/esperanto";

// Validate a single tool call
const tool = findToolByName(tools, toolCall.function.name);
if (tool) {
  validateToolCall(toolCall, tool);
}

// Validate all tool calls in a response
if (message.toolCalls) {
  validateToolCalls(message.toolCalls, tools);
}
```

## Streaming with Tools

Tool calls can also be received via streaming:

```typescript
// Streaming with tools
for await (const chunk of model.chatCompleteStream(messages, { tools })) {
  const delta = chunk.choices[0]?.delta;

  if (delta?.content) {
    process.stdout.write(delta.content);
  }

  // Tool calls come in chunks during streaming
  if (delta?.toolCalls) {
    for (const tc of delta.toolCalls) {
      console.log("Tool call chunk:", tc);
    }
  }
}
```

**Note**: When streaming, tool calls arrive incrementally. You'll need to accumulate the chunks to get complete tool call data. The `index` field on tool calls helps track which chunks belong to which tool call.

**Important**: The `validateToolCalls` option is **not supported with streaming**. Tool call validation requires the complete response to validate arguments against the tool schema. To validate tool calls when streaming, collect all chunks first, then use the manual validation utilities (`validateToolCall`, `validateToolCalls`).

## Provider Support

| Provider | Tools | toolChoice | Streaming | Parallel Calls |
|----------|-------|------------|-----------|----------------|
| OpenAI | Yes | Yes | Yes | Yes |
| Anthropic | Yes | Yes | Yes | Yes |
| Google | Yes | Yes | Yes | Varies |
| Groq | Yes | Yes | Yes | Yes |
| Mistral | Yes | Yes | Yes | Yes |
| Azure | Yes | Yes | Yes | Yes |
| Vertex AI | Yes | Yes | Yes | Varies |
| DeepSeek | Yes | Yes | Yes | Varies |
| xAI | Yes | Yes | Yes | Varies |
| OpenRouter | Yes* | Yes* | Yes* | Yes* |
| Ollama | Yes** | Yes** | Yes** | Varies |

\* Depends on underlying model
\** Model-dependent; not all Ollama models support tools

### Provider-Specific Notes

#### OpenAI
- Full support for all tool calling features
- Supports `strict` mode for guaranteed schema adherence
- Reasoning models (o1, o3) have limited tool support

#### Anthropic
- Tools are converted to Anthropic's `input_schema` format automatically
- `toolChoice: "required"` maps to `{"type": "any"}`
- `parallelToolCalls: false` maps to `disable_parallel_tool_use`

#### Google (Gemini)
- Tool IDs are generated by Esperanto (Google doesn't provide them)
- `toolChoice` maps to `function_calling_config.mode`

#### Vertex AI
- Similar to Google but uses the Vertex AI endpoints
- Requires Google Cloud authentication

## Best Practices

### 1. Write Clear Descriptions

Models use descriptions to decide when and how to call tools:

```typescript
// Good - Clear and specific
const goodTool: ToolFunction = {
  name: "search_products",
  description:
    "Search the product catalog by name, category, or price range. " +
    "Returns up to 10 matching products with name, price, and availability.",
  parameters: { /* ... */ },
};

// Bad - Vague
const badTool: ToolFunction = {
  name: "search",
  description: "Searches stuff",
  parameters: { /* ... */ },
};
```

### 2. Use Specific Parameter Types

```typescript
// Good - Specific types with constraints
const good = {
  type: "object",
  properties: {
    price_min: { type: "number", minimum: 0 },
    price_max: { type: "number", minimum: 0 },
    category: { type: "string", enum: ["electronics", "clothing", "food"] },
  },
};

// Bad - Too permissive
const bad = {
  type: "object",
  properties: {
    filters: { type: "object" }, // Too vague
  },
};
```

### 3. Handle Errors Gracefully

```typescript
function executeTool(name: string, args: Record<string, unknown>): string {
  try {
    if (name === "get_weather") {
      return JSON.stringify(fetchWeather(args.city as string));
    }
    return JSON.stringify({ error: `Unknown tool: ${name}` });
  } catch (error) {
    // Return error as tool result - model can handle it
    return JSON.stringify({ error: String(error) });
  }
}
```

### 4. Limit Tool Count

Providing too many tools can confuse the model. Group related functionality:

```typescript
// Instead of many narrow tools:
// get_user_name, get_user_email, get_user_address, ...

// Use one comprehensive tool:
const userInfoTool: Tool = {
  type: "function",
  function: {
    name: "get_user_info",
    description: "Get user information",
    parameters: {
      type: "object",
      properties: {
        user_id: { type: "string" },
        fields: {
          type: "array",
          items: { type: "string", enum: ["name", "email", "address", "phone"] },
        },
      },
    },
  },
};
```

## See Also

- [Language Models (LLM)](../capabilities/llm.md) - Core LLM documentation
- [Provider Guides](../providers/README.md) - Provider-specific setup and features
