/** Google GenAI (Gemini) language model implementation. */

import {
  LanguageModel,
  type ChatCompleteOptions,
  type LanguageModelConfig,
} from './base.js';
import {
  ChatCompletion,
  ChatCompletionChunk,
  DeltaMessage,
  Message,
  type ChatMessage,
} from '../../types/response.js';
import type { Model } from '../../types/model.js';
import type { Tool, ToolCall, ToolChoice } from '../../types/tools.js';
import { parseSseStream, safeText } from '../../utils/http.js';

function generateToolCallId(): string {
  return `call_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export class GoogleLanguageModel extends LanguageModel {
  readonly provider = 'google';

  constructor(modelName?: string, config: LanguageModelConfig = {}) {
    super(modelName, config);

    this.apiKey = this.apiKey ?? process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
    if (!this.apiKey) {
      throw new Error(
        'Google API key not found. Please set GOOGLE_API_KEY environment variable.',
      );
    }

    const baseHost = this.normalizeBaseUrl(
      this.baseUrl ?? process.env.GEMINI_API_BASE_URL ?? 'https://generativelanguage.googleapis.com',
    );
    this.baseUrl = `${baseHost}/v1beta`;
  }

  protected getDefaultModel(): string {
    return 'gemini-2.0-flash';
  }

  private getHeaders(): Record<string, string> {
    return { 'Content-Type': 'application/json' };
  }

  /** Parse Google error payloads into a normalized error. */
  private async handleError(response: Response): Promise<void> {
    if (response.status >= 400) {
      let message: string;
      const text = await safeText(response);
      try {
        const data = JSON.parse(text) as { error?: { message?: string } };
        message = data.error?.message ?? `HTTP ${response.status}`;
      } catch {
        message = `HTTP ${response.status}: ${text}`;
      }
      throw new Error(`Google API error: ${message}`);
    }
  }

  /**
   * Convert messages to Google format: system messages become the
   * system_instruction, tool results become functionResponse parts and
   * assistant toolCalls become functionCall parts.
   */
  private formatMessages(messages: ChatMessage[]): {
    formatted: Array<Record<string, unknown>>;
    systemInstruction: Record<string, unknown> | null;
  } {
    const formatted: Array<Record<string, unknown>> = [];
    let systemInstruction: Record<string, unknown> | null = null;

    for (const msg of messages) {
      const role = msg.role ?? '';
      const content = msg.content;

      if (role === 'system') {
        // Only the first system message is used.
        if (systemInstruction === null) {
          systemInstruction = { parts: [{ text: content }] };
        }
      } else if (role === 'tool') {
        const toolCallId = msg.toolCallId ?? '';
        let responseContent: unknown;
        try {
          responseContent = content ? JSON.parse(content) : {};
        } catch {
          responseContent = { result: content };
        }
        formatted.push({
          role: 'user',
          parts: [
            {
              functionResponse: {
                name: toolCallId, // Google uses name; we carry the toolCallId
                response: responseContent,
              },
            },
          ],
        });
      } else if (role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
        const parts: Array<Record<string, unknown>> = [];
        if (content) parts.push({ text: content });
        for (const tc of msg.toolCalls) {
          let args: unknown;
          try {
            args = JSON.parse(tc.function.arguments || '{}');
          } catch {
            args = {};
          }
          parts.push({ functionCall: { name: tc.function.name, args } });
        }
        formatted.push({ role: 'model', parts });
      } else if (role === 'user') {
        formatted.push({ role: 'user', parts: [{ text: content ?? '' }] });
      } else if (role === 'assistant') {
        formatted.push({ role: 'model', parts: [{ text: content ?? '' }] });
      }
    }

    return { formatted, systemInstruction };
  }

  private createGenerationConfig(options: ChatCompleteOptions): Record<string, unknown> {
    const maxTokens = this.resolveMaxTokens(options.maxTokens);
    const temperature = this.resolveTemperature(options.temperature);
    const topP = this.resolveTopP(options.topP);

    const config: Record<string, unknown> = {
      temperature,
      topP,
    };

    if (maxTokens) config.maxOutputTokens = Math.trunc(maxTokens);

    if (this.structured) {
      const structuredType = this.structured.type;
      if (structuredType === 'json' || structuredType === 'json_object') {
        config.responseMimeType = 'application/json';
      }
    }

    return config;
  }

  /** Convert Esperanto tools to Google's function_declarations format. */
  private convertTools(tools: Tool[] | null): Array<Record<string, unknown>> | null {
    if (!tools || tools.length === 0) return null;
    return [
      {
        function_declarations: tools.map((tool) => ({
          name: tool.function.name,
          description: tool.function.description,
          parameters: tool.function.parameters,
        })),
      },
    ];
  }

  /** Convert toolChoice to Google's tool_config format. */
  private convertToolChoice(toolChoice: ToolChoice | null): Record<string, unknown> | null {
    if (toolChoice === null || toolChoice === undefined) return null;
    if (toolChoice === 'auto') return { function_calling_config: { mode: 'AUTO' } };
    if (toolChoice === 'required') return { function_calling_config: { mode: 'ANY' } };
    if (toolChoice === 'none') return { function_calling_config: { mode: 'NONE' } };
    if (typeof toolChoice === 'object') {
      const toolName = toolChoice.function?.name;
      if (toolName) {
        return {
          function_calling_config: { mode: 'ANY', allowed_function_names: [toolName] },
        };
      }
    }
    return null;
  }

  private buildPayload(
    messages: ChatMessage[],
    options: ChatCompleteOptions,
  ): Record<string, unknown> {
    const { formatted, systemInstruction } = this.formatMessages(messages);

    const payload: Record<string, unknown> = {
      contents: formatted,
      generationConfig: this.createGenerationConfig(options),
    };

    if (systemInstruction) payload.system_instruction = systemInstruction;

    const tools = this.resolveTools(options.tools);
    if (tools && tools.length > 0) {
      payload.tools = this.convertTools(tools);
    }

    const toolConfig = this.convertToolChoice(this.resolveToolChoice(options.toolChoice));
    if (toolConfig) payload.tool_config = toolConfig;

    return payload;
  }

  /** Map a Google finishReason to the standard finish_reason. */
  private mapFinishReason(googleReason: string): string {
    const reason = googleReason.toUpperCase();
    if (reason === 'STOP') return 'stop';
    if (reason === 'MAX_TOKENS') return 'length';
    if (reason === 'SAFETY' || reason === 'RECITATION' || reason === 'OTHER') return 'stop';
    return reason.toLowerCase();
  }

  /** Extract text parts and tool calls from a candidate's parts array. */
  private extractParts(parts: Array<Record<string, unknown>>): {
    text: string | null;
    toolCalls: ToolCall[];
  } {
    const textParts: string[] = [];
    const toolCalls: ToolCall[] = [];

    parts.forEach((part, idx) => {
      if (typeof part.text === 'string') {
        textParts.push(part.text);
      } else if (part.functionCall && typeof part.functionCall === 'object') {
        const fc = part.functionCall as Record<string, unknown>;
        const args = fc.args ?? {};
        toolCalls.push({
          id: generateToolCallId(), // Google doesn't provide IDs
          type: 'function',
          function: {
            name: typeof fc.name === 'string' ? fc.name : '',
            arguments: typeof args === 'object' ? JSON.stringify(args) : String(args),
          },
          index: idx,
        });
      }
    });

    return { text: textParts.length > 0 ? textParts.join('') : null, toolCalls };
  }

  /** Normalize a Google response body into a ChatCompletion. */
  private normalizeResponse(data: Record<string, unknown>): ChatCompletion {
    const candidates = (data.candidates ?? []) as Array<Record<string, unknown>>;
    const candidate = candidates[0] ?? {};
    const content = (candidate.content ?? {}) as Record<string, unknown>;
    const parts = (content.parts ?? []) as Array<Record<string, unknown>>;

    const { text, toolCalls } = this.extractParts(parts);
    // Non-streaming tool calls carry no index (parity with Python).
    const cleanToolCalls = toolCalls.map(({ index: _index, ...tc }) => tc);

    let finishReason = 'stop';
    if (typeof candidate.finishReason === 'string') {
      finishReason = this.mapFinishReason(candidate.finishReason);
    }
    if (toolCalls.length > 0) finishReason = 'tool_calls';

    const usageMetadata = (data.usageMetadata ?? {}) as Record<string, unknown>;
    const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

    return new ChatCompletion({
      id: crypto.randomUUID(),
      choices: [
        {
          index: 0,
          message: new Message({
            role: 'assistant',
            content: text,
            toolCalls: cleanToolCalls.length > 0 ? cleanToolCalls : null,
          }),
          finishReason,
        },
      ],
      created: Math.floor(Date.now() / 1000),
      model: this.getModelName(),
      provider: this.provider,
      usage: {
        completionTokens: num(usageMetadata.candidatesTokenCount),
        promptTokens: num(usageMetadata.promptTokenCount),
        totalTokens: num(usageMetadata.totalTokenCount),
      },
    });
  }

  /** Normalize a Google stream chunk (null when the chunk carries nothing). */
  private normalizeChunk(data: Record<string, unknown>): ChatCompletionChunk | null {
    const candidates = data.candidates as Array<Record<string, unknown>> | undefined;
    if (!candidates || candidates.length === 0) return null;

    const candidate = candidates[0] ?? {};
    const content = candidate.content as Record<string, unknown> | undefined;
    if (!content || !content.parts) return null;

    const parts = content.parts as Array<Record<string, unknown>>;
    const { text, toolCalls } = this.extractParts(parts);

    let finishReason: string | null = null;
    if (typeof candidate.finishReason === 'string') {
      const reason = candidate.finishReason.toUpperCase();
      finishReason =
        reason === 'STOP' ? 'stop' : reason === 'MAX_TOKENS' ? 'length' : reason.toLowerCase();
      if (toolCalls.length > 0) finishReason = 'tool_calls';
    }

    return new ChatCompletionChunk({
      id: crypto.randomUUID(),
      choices: [
        {
          index: 0,
          delta: new DeltaMessage({
            role: 'assistant',
            content: text,
            toolCalls: toolCalls.length > 0 ? toolCalls : null,
          }),
          finishReason,
        },
      ],
      model: this.getModelName(),
      created: Math.floor(Date.now() / 1000),
    });
  }

  async chatComplete(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): Promise<ChatCompletion> {
    const payload = this.buildPayload(messages, options);
    const modelName = this.getModelName();
    const url = `${this.baseUrl}/models/${modelName}:generateContent?key=${this.apiKey}`;

    const response = await this.request(url, {
      json: payload,
      headers: this.getHeaders(),
      signal: options.signal,
    });
    await this.handleError(response);

    const data = (await response.json()) as Record<string, unknown>;
    const result = this.normalizeResponse(data);

    this.maybeValidateToolCalls(
      result,
      this.resolveTools(options.tools),
      options.validateToolCalls,
    );

    return result;
  }

  async *chatCompleteStream(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): AsyncGenerator<ChatCompletionChunk> {
    const payload = this.buildPayload(messages, options);
    const modelName = this.getModelName();
    const url = `${this.baseUrl}/models/${modelName}:streamGenerateContent?alt=sse&key=${this.apiKey}`;

    const response = await this.request(url, {
      json: payload,
      headers: this.getHeaders(),
      signal: options.signal,
    });
    await this.handleError(response);

    for await (const data of parseSseStream(response)) {
      if (data.trim() === '[DONE]') return;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(data) as Record<string, unknown>;
      } catch {
        continue;
      }
      const chunk = this.normalizeChunk(event);
      if (chunk) yield chunk;
    }
  }

  async listModels(): Promise<Model[]> {
    try {
      const response = await this.request(`${this.baseUrl}/models?key=${this.apiKey}`, {
        headers: this.getHeaders(),
      });
      await this.handleError(response);

      const data = (await response.json()) as { models?: Array<Record<string, unknown>> };
      return (data.models ?? []).map((model) => {
        const name = typeof model.name === 'string' ? model.name : '';
        return {
          id: name.split('/').pop() ?? name,
          ownedBy: 'Google',
          contextWindow:
            typeof model.inputTokenLimit === 'number' ? model.inputTokenLimit : null,
        };
      });
    } catch {
      // Fallback to known models if the API call fails.
      return [
        { id: 'gemini-2.0-flash', ownedBy: 'Google', contextWindow: 1000000 },
        { id: 'gemini-1.5-pro', ownedBy: 'Google', contextWindow: 2000000 },
        { id: 'gemini-1.5-flash', ownedBy: 'Google', contextWindow: 1000000 },
      ];
    }
  }
}
