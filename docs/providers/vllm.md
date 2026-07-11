# vLLM

## Overview

[vLLM](https://docs.vllm.ai/) is a high-performance inference server for LLMs. It supports the OpenAI-compatible chat completions API, so you can use it via Esperanto's `openai-compatible` provider with zero extra code — just point `baseUrl` at your vLLM server.

vLLM's standout features include PagedAttention for efficient KV cache management, continuous batching, and first-class support for structured generation (guided JSON, regex, grammar).

## Quick Start

All model methods in @lfnovo/esperanto are async — there is no separate sync/async API.

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage(
  "openai-compatible",
  "meta-llama/Llama-3-70b-Instruct",
  {
    baseUrl: "http://localhost:8000/v1",
    apiKey: "not-required", // vLLM does not require an API key by default
  },
);

const messages = [
  { role: "user", content: "Explain PagedAttention in one paragraph." },
];
const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

## Common vLLM-Specific Parameters

vLLM accepts extra sampling and decoding parameters beyond the OpenAI spec. Pass them via `extraBody` so they are forwarded in the request body.

| Parameter | Type | Description |
|-----------|------|-------------|
| `top_k` | `number` | Sample from the top-k most likely tokens (e.g. `40`). |
| `min_p` | `number` | Minimum probability relative to the top token (e.g. `0.05`). Filters low-probability tokens. |
| `repetition_penalty` | `number` | Penalise repeated tokens. Values > 1 discourage repetition (e.g. `1.1`). |
| `guided_json` | `object` | JSON schema for structured generation — vLLM guarantees the output matches the schema. |

Note that the keys inside `extraBody` are sent to the server verbatim, so they use vLLM's own snake_case names.

Full list: [vLLM sampling params docs](https://docs.vllm.ai/en/latest/dev/sampling_params.html).

## Using `extraBody`

### Instance-level extras (applied to every request)

```typescript
const model = AIFactory.createLanguage(
  "openai-compatible",
  "mistralai/Mistral-7B-Instruct-v0.3",
  {
    baseUrl: "http://localhost:8000/v1",
    apiKey: "not-required",
    extraBody: {
      top_k: 40,
      min_p: 0.05,
      repetition_penalty: 1.1,
    },
  },
);

const response = await model.chatComplete(messages);
```

### Per-call extras (structured generation with guided_json)

```typescript
// Define the JSON schema your output must conform to
const personSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    age: { type: "integer" },
  },
  required: ["name", "age"],
};

const response = await model.chatComplete(
  [{ role: "user", content: "Give me a JSON object for a fictional person." }],
  { extraBody: { guided_json: personSchema } },
);

const person = JSON.parse(response.choices[0].message.content);
console.log(person.name, person.age);
```

For more structured output options (regex, grammar, choice), see the [vLLM structured outputs docs](https://docs.vllm.ai/en/latest/usage/structured_outputs.html).

### Merging instance and per-call extras

When you supply both instance-level and per-call `extraBody`, they are shallow-merged with the per-call values winning on key collision:

```typescript
const model = AIFactory.createLanguage(
  "openai-compatible",
  "meta-llama/Llama-3-70b-Instruct",
  {
    baseUrl: "http://localhost:8000/v1",
    apiKey: "not-required",
    extraBody: { top_k: 40, repetition_penalty: 1.1 },
  },
);

// This call overrides top_k and adds guided_json; repetition_penalty stays at 1.1
const response = await model.chatComplete(messages, {
  extraBody: { top_k: 99, guided_json: personSchema },
});
```

## Streaming

`extraBody` works identically with `chatCompleteStream`:

```typescript
for await (const chunk of model.chatCompleteStream(messages, {
  extraBody: { top_k: 40 },
})) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

## Reserved Keys in `extraBody`

Some keys are stripped from `extraBody` before being sent to vLLM and must be used via the dedicated API surface instead:

- `stream` — streaming is selected by calling `chatCompleteStream` instead of `chatComplete`. The response-parsing branch is chosen from the method you call, so flipping the wire value via `extraBody` would desync request mode from parsing.
- `tools`, `tool_choice`, `parallel_tool_calls` — use the `tools` / `toolChoice` / `parallelToolCalls` options. Tool-call validation (when `validateToolCalls: true`) checks responses against the resolved tool set, so overriding via `extraBody` would validate against the wrong schema.

If you include any of these inside `extraBody`, they are dropped; everything else passes through unchanged.

## See Also

- [OpenAI-Compatible Provider](./openai-compatible.md) — full `extraBody` docs and other advanced features
- [vLLM Sampling Parameters](https://docs.vllm.ai/en/latest/dev/sampling_params.html)
- [vLLM Structured Outputs](https://docs.vllm.ai/en/latest/usage/structured_outputs.html)
