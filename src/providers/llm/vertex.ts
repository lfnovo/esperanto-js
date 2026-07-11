/** Google Vertex AI language model implementation. */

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
import { safeText } from '../../utils/http.js';
import { GcpAuth } from '../../utils/gcp-auth.js';

/** Configuration for the Vertex AI provider. */
export interface VertexLanguageModelConfig extends LanguageModelConfig {
  /** Static OAuth2 access token (skips the credential exchange). */
  accessToken?: string;
  /** Google Cloud project ID (env: VERTEX_PROJECT or GOOGLE_CLOUD_PROJECT). */
  projectId?: string;
  /** Vertex AI location (env: VERTEX_LOCATION, default "us-central1"). */
  location?: string;
  /** Service-account JSON key path (env: GOOGLE_APPLICATION_CREDENTIALS). */
  credentialsFile?: string;
}

function generateToolCallId(): string {
  return `call_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export class VertexLanguageModel extends LanguageModel {
  readonly provider = 'vertex';

  readonly projectId: string;
  readonly location: string;
  private readonly auth: GcpAuth;

  constructor(modelName?: string, config: VertexLanguageModelConfig = {}) {
    super(modelName, config);

    const projectId =
      config.projectId ?? process.env.VERTEX_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;
    if (!projectId) {
      throw new Error(
        'Google Cloud project ID not found. Please set VERTEX_PROJECT or GOOGLE_CLOUD_PROJECT environment variable.',
      );
    }
    this.projectId = projectId;
    this.location = config.location ?? process.env.VERTEX_LOCATION ?? 'us-central1';

    this.baseUrl = this.normalizeBaseUrl(
      this.baseUrl ?? `https://${this.location}-aiplatform.googleapis.com/v1`,
    );

    this.auth = new GcpAuth({
      accessToken: config.accessToken,
      credentialsFile: config.credentialsFile,
    });
  }

  protected getDefaultModel(): string {
    return 'gemini-2.0-flash';
  }

  private async getHeaders(): Promise<Record<string, string>> {
    return {
      Authorization: `Bearer ${await this.auth.getAccessToken()}`,
      'Content-Type': 'application/json',
    };
  }

  /** Parse Vertex AI error payloads into a normalized error. */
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
      throw new Error(`Vertex AI API error: ${message}`);
    }
  }

  private getModelPath(): string {
    return `projects/${this.projectId}/locations/${this.location}/publishers/google/models/${this.getModelName()}`;
  }

  /**
   * Convert messages to Vertex AI format: system messages become the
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
                name: toolCallId, // Vertex uses name; we carry the toolCallId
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

    const config: Record<string, unknown> = {};
    if (temperature !== null && temperature !== undefined) config.temperature = temperature;
    if (topP !== null && topP !== undefined) config.topP = topP;
    if (maxTokens) config.maxOutputTokens = Math.trunc(maxTokens);
    return config;
  }

  /** Convert Esperanto tools to Vertex AI's function_declarations format. */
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

  /** Convert toolChoice to Vertex AI's tool_config format. */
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

    const payload: Record<string, unknown> = { contents: formatted };

    const generationConfig = this.createGenerationConfig(options);
    if (Object.keys(generationConfig).length > 0) {
      payload.generationConfig = generationConfig;
    }

    if (systemInstruction) payload.system_instruction = systemInstruction;

    const tools = this.resolveTools(options.tools);
    if (tools && tools.length > 0) {
      payload.tools = this.convertTools(tools);
    }

    const toolConfig = this.convertToolChoice(this.resolveToolChoice(options.toolChoice));
    if (toolConfig) payload.tool_config = toolConfig;

    return payload;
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
          id: generateToolCallId(), // Vertex AI doesn't provide IDs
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

  /** Map a Vertex AI finishReason to the standard finish_reason. */
  private mapFinishReason(vertexReason: string): string {
    const reason = vertexReason.toUpperCase();
    if (reason === 'STOP') return 'stop';
    if (reason === 'MAX_TOKENS') return 'length';
    if (reason === 'SAFETY' || reason === 'RECITATION' || reason === 'OTHER') return 'stop';
    return reason.toLowerCase();
  }

  /** Normalize a Vertex AI response body into a ChatCompletion. */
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

  /** Normalize a Vertex AI chunk (null when the chunk carries nothing). */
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

  private async postGenerateContent(
    messages: ChatMessage[],
    options: ChatCompleteOptions,
  ): Promise<Response> {
    const payload = this.buildPayload(messages, options);
    const url = `${this.baseUrl}/${this.getModelPath()}:generateContent`;

    const response = await this.request(url, {
      json: payload,
      headers: await this.getHeaders(),
      signal: options.signal,
    });
    await this.handleError(response);
    return response;
  }

  async chatComplete(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): Promise<ChatCompletion> {
    const response = await this.postGenerateContent(messages, options);
    const data = (await response.json()) as Record<string, unknown>;
    const result = this.normalizeResponse(data);

    this.maybeValidateToolCalls(
      result,
      this.resolveTools(options.tools),
      options.validateToolCalls,
    );

    return result;
  }

  /**
   * Streamed chat completion. As in the Python provider, the Vertex REST call
   * uses the non-streaming endpoint and yields the full response as a single
   * chunk.
   */
  async *chatCompleteStream(
    messages: ChatMessage[],
    options: ChatCompleteOptions = {},
  ): AsyncGenerator<ChatCompletionChunk> {
    const response = await this.postGenerateContent(messages, options);
    const data = (await response.json()) as Record<string, unknown>;
    const chunk = this.normalizeChunk(data);
    if (chunk) yield chunk;
  }

  async listModels(): Promise<Model[]> {
    return [
      { id: 'gemini-2.0-flash', ownedBy: 'Google', contextWindow: 1000000 },
      { id: 'gemini-1.5-pro', ownedBy: 'Google', contextWindow: 2000000 },
      { id: 'gemini-1.5-flash', ownedBy: 'Google', contextWindow: 1000000 },
      { id: 'gemini-pro', ownedBy: 'Google', contextWindow: 30720 },
    ];
  }
}
