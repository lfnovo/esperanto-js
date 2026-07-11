/** Base language model interface. */

import { BaseProvider, type BaseProviderConfig } from '../base.js';
import type {
  ChatCompletion,
  ChatCompletionChunk,
  ChatMessage,
} from '../../types/response.js';
import type { Tool, ToolChoice } from '../../types/tools.js';
import { validateToolCalls } from '../../types/validation.js';
import type { ProviderType } from '../../utils/timeout.js';

/** Configuration for language model providers. */
export interface LanguageModelConfig extends BaseProviderConfig {
  /** Maximum tokens to generate. Default 850. */
  maxTokens?: number;
  /** Sampling temperature. Default 1.0. */
  temperature?: number;
  /** Nucleus sampling parameter. Default 0.9. */
  topP?: number;
  /**
   * Structured output configuration, e.g. `{ type: "json" }` or
   * `{ type: "json_schema", schema: {...} }`.
   */
  structured?: Record<string, unknown> | null;
  /** Tools the model can call (instance-level default). */
  tools?: Tool[];
  /** Tool choice behavior (instance-level default). */
  toolChoice?: ToolChoice;
  /** Whether to allow multiple tool calls per response. */
  parallelToolCalls?: boolean;
}

/** Per-call options for chat completion. */
export interface ChatCompleteOptions {
  /** Tools the model can call. Overrides the instance-level tools. */
  tools?: Tool[];
  /** Tool choice behavior. Overrides the instance-level setting. */
  toolChoice?: ToolChoice;
  /** Whether to allow multiple tool calls per response. */
  parallelToolCalls?: boolean;
  /**
   * Validate tool call arguments against the tool's JSON schema. Throws
   * ToolCallValidationError on failure. Non-streaming only.
   */
  validateToolCalls?: boolean;
  /** Per-call override for maxTokens. */
  maxTokens?: number;
  /** Per-call override for temperature. */
  temperature?: number;
  /** Per-call override for topP. */
  topP?: number;
  /** Abort signal for cancellation. */
  signal?: AbortSignal;
}

export const DEFAULT_MAX_TOKENS = 850;
export const DEFAULT_TEMPERATURE = 1.0;
export const DEFAULT_TOP_P = 0.9;

/** Base class for all language models. */
export abstract class LanguageModel extends BaseProvider {
  maxTokens: number;
  temperature: number;
  topP: number;
  structured: Record<string, unknown> | null;
  tools: Tool[] | null;
  toolChoice: ToolChoice | null;
  parallelToolCalls: boolean | null;

  constructor(modelName?: string, config: LanguageModelConfig = {}) {
    super(modelName, config);
    this.maxTokens = config.maxTokens ?? DEFAULT_MAX_TOKENS;
    this.temperature = config.temperature ?? DEFAULT_TEMPERATURE;
    this.topP = config.topP ?? DEFAULT_TOP_P;
    this.structured = config.structured ?? null;
    this.tools = config.tools ?? null;
    this.toolChoice = config.toolChoice ?? null;
    this.parallelToolCalls = config.parallelToolCalls ?? null;
  }

  protected getProviderType(): ProviderType {
    return 'language';
  }

  /**
   * Send a chat completion request and return the full response.
   *
   * Messages can include tool call results with `role: "tool"` and
   * `toolCallId`. When the model calls tools, the response message has
   * `toolCalls` populated.
   */
  abstract chatComplete(
    messages: ChatMessage[],
    options?: ChatCompleteOptions,
  ): Promise<ChatCompletion>;

  /**
   * Send a chat completion request and stream the response as chunks.
   *
   * Note: `validateToolCalls` is not supported while streaming — validation
   * requires the complete response.
   */
  abstract chatCompleteStream(
    messages: ChatMessage[],
    options?: ChatCompleteOptions,
  ): AsyncGenerator<ChatCompletionChunk>;

  /** Resolve tools: call-time value takes precedence over instance config. */
  protected resolveTools(tools?: Tool[]): Tool[] | null {
    return tools ?? this.tools;
  }

  /** Resolve toolChoice: call-time value takes precedence over instance config. */
  protected resolveToolChoice(toolChoice?: ToolChoice): ToolChoice | null {
    return toolChoice ?? this.toolChoice;
  }

  /** Resolve parallelToolCalls: call-time value takes precedence over instance config. */
  protected resolveParallelToolCalls(parallelToolCalls?: boolean): boolean | null {
    return parallelToolCalls ?? this.parallelToolCalls;
  }

  /** Resolve maxTokens: call-time value takes precedence over instance config. */
  protected resolveMaxTokens(maxTokens?: number): number {
    return maxTokens ?? this.maxTokens;
  }

  /** Resolve temperature: call-time value takes precedence over instance config. */
  protected resolveTemperature(temperature?: number): number {
    return temperature ?? this.temperature;
  }

  /** Resolve topP: call-time value takes precedence over instance config. */
  protected resolveTopP(topP?: number): number {
    return topP ?? this.topP;
  }

  /**
   * Validate tool calls in a completed response when requested. No-op when
   * validation was not requested, there are no tool calls, or no tools.
   */
  protected maybeValidateToolCalls(
    completion: ChatCompletion,
    tools: Tool[] | null,
    validate: boolean | undefined,
  ): void {
    if (!validate || !tools) return;
    const toolCalls = completion.choices[0]?.message.toolCalls;
    if (toolCalls && toolCalls.length > 0) {
      validateToolCalls(toolCalls, tools);
    }
  }
}
