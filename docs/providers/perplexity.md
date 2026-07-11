# Perplexity

## Overview

Perplexity provides AI models with integrated web search capabilities, enabling access to up-to-date information and real-time data. Their Sonar models combine language understanding with live web search for current, factual responses.

**Supported Capabilities:**

| Capability | Supported | Notes |
|------------|-----------|-------|
| Language Models (LLM) | ✅ | Sonar models with web search integration |
| Embeddings | ❌ | Not available |
| Reranking | ❌ | Not available |
| Speech-to-Text | ❌ | Not available |
| Text-to-Speech | ❌ | Not available |

**Official Documentation:** https://docs.perplexity.ai

## Prerequisites

### Account Requirements
- Perplexity account (sign up at https://www.perplexity.ai)
- API key with credits or billing enabled

### Getting API Keys
1. Visit https://www.perplexity.ai/settings/api
2. Generate a new API key
3. Copy and store the key securely

## Environment Variables

```bash
# Perplexity API key (required)
PERPLEXITY_API_KEY="pplx-..."
```

**Variable Priority:**
1. Direct parameter in code (`apiKey: "..."`)
2. Environment variable (`PERPLEXITY_API_KEY`)

## Quick Start

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create Perplexity model
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online");

// Ask a question with real-time web search
const messages = [{ role: "user", content: "What are the latest AI developments?" }];
const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

> **Note:** All model methods in @lfnovo/esperanto are async — there is no sync/async split like in the Python library.

## Capabilities

### Language Models (LLM)

**Available Models:**

| Model | Context Window | Web Search | Best For |
|-------|----------------|------------|----------|
| **llama-3.1-sonar-small-128k-online** | 128K tokens | ✅ | Fast, current information |
| **llama-3.1-sonar-large-128k-online** | 128K tokens | ✅ | Comprehensive research |
| **llama-3.1-sonar-huge-128k-online** | 128K tokens | ✅ | Most capable, detailed answers |

**Configuration:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  temperature: 0.7,                       // Randomness (0.0 - 1.0)
  maxTokens: 1000,                        // Maximum response length
  topP: 0.9,                              // Nucleus sampling
  searchDomainFilter: ["news.com"],       // Limit search domains
  returnImages: true,                     // Include images in results
  returnRelatedQuestions: true,           // Get related questions
  searchRecencyFilter: "week",            // Filter by time period
});
```

**Example - Basic Web Search:**

```typescript
import { AIFactory } from "@lfnovo/esperanto";

// Create Perplexity model with web search
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online");

// Ask about current events
const messages = [{ role: "user", content: "What are today's top tech news?" }];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - With Search Domain Filter:**

```typescript
// Filter search to specific domains
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchDomainFilter: ["techcrunch.com", "theverge.com", "arstechnica.com"],
});

const messages = [{ role: "user", content: "Latest AI breakthroughs?" }];
const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - Exclude Domains:**

```typescript
// Exclude specific domains (prefix with -)
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchDomainFilter: ["-spam.com", "-unreliable.org"],
});

const messages = [{ role: "user", content: "Climate change research" }];
const response = await model.chatComplete(messages);
```

**Example - Search Recency Filter:**

```typescript
// Get only recent information
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchRecencyFilter: "day", // Options: "day", "week", "month", "year"
});

const messages = [{ role: "user", content: "Today's stock market performance" }];
const response = await model.chatComplete(messages);
```

**Example - With Related Questions:**

```typescript
// Request related questions
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  returnRelatedQuestions: true,
});

const messages = [{ role: "user", content: "How does quantum computing work?" }];
const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
// Related questions will be included in the response
```

**Example - Include Images:**

```typescript
// Request image results
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  returnImages: true,
});

const messages = [{ role: "user", content: "Show me the latest SpaceX launches" }];
const response = await model.chatComplete(messages);
// Images will be included in the response
```

**Example - Streaming:**

```typescript
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online");

const messages = [{ role: "user", content: "Explain recent developments in AI" }];

for await (const chunk of model.chatCompleteStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta.content ?? "");
}
```

**Example - Multi-turn Conversation:**

```typescript
// Build conversation with context
const messages = [
  { role: "user", content: "What are the latest AI models released this month?" },
  { role: "assistant", content: "This month saw releases of..." },
  { role: "user", content: "Which one is best for coding?" },
];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
```

**Example - JSON Mode:**

```typescript
// Enable JSON output
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  structured: { type: "json" },
});

const messages = [{
  role: "user",
  content: "List the top 5 tech companies by market cap as JSON with name and value",
}];

const response = await model.chatComplete(messages);
console.log(response.choices[0].message.content);
// Response will be valid JSON
```

## Advanced Features

### Search Domain Filtering

Control which domains are searched:

```typescript
// Include specific domains
const researchModel = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchDomainFilter: [
    "arxiv.org",           // Include research papers
    "github.com",          // Include code repositories
    "stackoverflow.com",   // Include developer Q&A
  ],
});

// Exclude unreliable sources
const filteredModel = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchDomainFilter: [
    "-tabloid.com",        // Exclude tabloids
    "-spam.org",           // Exclude spam sites
    "news.com",            // Include trusted news
    "research.edu",        // Include research sites
  ],
});
```

### Search Recency Control

Filter results by time period:

```typescript
// Get very recent information (last 24 hours)
const dayModel = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchRecencyFilter: "day",
});

// Get recent information (last 7 days)
const weekModel = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchRecencyFilter: "week",
});

// Get information from last month
const monthModel = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchRecencyFilter: "month",
});

// Get information from last year
const yearModel = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchRecencyFilter: "year",
});
```

### Web Search Options

Control search context and behavior:

```typescript
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  webSearchOptions: {
    contextSize: "large", // Amount of context to use
    numResults: 10,       // Number of search results
  },
});
```

### Enhanced Results

Get additional information with responses:

```typescript
// Get images and related questions
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  returnImages: true,
  returnRelatedQuestions: true,
});

const messages = [{ role: "user", content: "Latest Mars rover discoveries" }];
const response = await model.chatComplete(messages);
// Response includes images and suggested follow-up questions
```

## Model Selection Guide

### Sonar Small (Recommended for Speed)
**Best for:** Quick answers, high-volume queries
- Fastest response times
- Most cost-effective
- Still provides accurate, current information
- Good for simple questions

```typescript
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-small-128k-online");
```

### Sonar Large (Recommended for Quality)
**Best for:** Balanced performance, comprehensive answers
- Excellent balance of speed and quality
- More detailed responses
- Better reasoning capabilities
- Good for most use cases

```typescript
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online");
```

### Sonar Huge (Best Quality)
**Best for:** Complex research, detailed analysis
- Most comprehensive responses
- Best reasoning and analysis
- Highest quality answers
- Use when quality is paramount

```typescript
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-huge-128k-online");
```

## Use Cases

### Real-Time Information

```typescript
// Current events
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchRecencyFilter: "day",
});

const messages = [{ role: "user", content: "What happened in tech today?" }];
```

### Research and Analysis

```typescript
// Academic research
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-huge-128k-online", {
  searchDomainFilter: ["arxiv.org", "scholar.google.com"],
  returnRelatedQuestions: true,
});

const messages = [{ role: "user", content: "Latest quantum computing research" }];
```

### Market Intelligence

```typescript
// Financial information
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchDomainFilter: ["bloomberg.com", "reuters.com", "wsj.com"],
  searchRecencyFilter: "day",
});

const messages = [{ role: "user", content: "Today's market analysis for tech stocks" }];
```

### Content Verification

```typescript
// Fact-checking with credible sources
const model = AIFactory.createLanguage("perplexity", "llama-3.1-sonar-large-128k-online", {
  searchDomainFilter: [
    "reuters.com",
    "apnews.com",
    "factcheck.org",
    "-tabloid.com",
    "-conspiracy.org",
  ],
});

const messages = [{ role: "user", content: "Verify this claim: [claim to verify]" }];
```

## Troubleshooting

### Common Errors

**Authentication Error:**
```
Error: Invalid API key
```
**Solution:** Verify your API key is correct and active at https://www.perplexity.ai/settings/api

**Rate Limit Error:**
```
Error: Rate limit exceeded
```
**Solution:** Implement retry logic with exponential backoff or upgrade your plan

**Context Length Exceeded:**
```
Error: Request exceeds token limit
```
**Solution:** Reduce message history or content length (max 128K tokens)

**Invalid Domain Filter:**
```
Error: Invalid search_domain_filter
```
**Solution:** Check domain format (e.g., "domain.com" not "https://domain.com")

**Invalid Recency Filter:**
```
Error: Invalid search_recency_filter
```
**Solution:** Use valid values: "day", "week", "month", or "year"

### Best Practices

1. **Use Domain Filtering:** Always filter domains for focused, reliable results

2. **Set Recency Appropriately:** Use "day" for current events, "month" or "year" for historical

3. **Choose Right Model:** Small for speed, Large for balance, Huge for quality

4. **Enable Related Questions:** Helps users explore topics more deeply

5. **Stream for UX:** Use streaming for better user experience with longer responses

6. **Exclude Unreliable Sources:** Use "-domain.com" to exclude low-quality sites

## Performance Characteristics

### Response Times
- **Small**: 1-3 seconds (with web search)
- **Large**: 2-5 seconds (with web search)
- **Huge**: 3-8 seconds (with web search)

### Context Window
All Sonar models support 128K token context:
- Approximately 96,000 words
- Extensive conversation history
- Long document processing

### Web Search Integration
- Real-time web search included
- Automatic citation of sources
- Up-to-date information (as recent as today)
- Configurable search parameters

## See Also

- [Language Models Guide](../capabilities/llm.md)
- [OpenAI Provider](./openai.md)
- [Anthropic Provider](./anthropic.md)
- [Google Provider](./google.md)
