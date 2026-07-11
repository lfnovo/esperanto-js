/** Tool-related types shared across all LLM providers. */

/** A function call within a tool call. */
export interface FunctionCall {
  /** Name of the function to call. */
  name: string;
  /** JSON-encoded arguments for the function. */
  arguments: string;
}

/** A tool call emitted by the model. */
export interface ToolCall {
  /** Unique identifier for this tool call. */
  id: string;
  /** Type of tool call. Always "function" today. */
  type: string;
  /** The function call details. */
  function: FunctionCall;
  /** Index for streaming tool calls. */
  index?: number;
}

/** Definition of a function that can be called as a tool. */
export interface ToolFunction {
  /** Name of the function. */
  name: string;
  /** Description of what the function does. */
  description: string;
  /** JSON Schema for the function parameters. */
  parameters: Record<string, unknown>;
  /** Enable strict mode (OpenAI-specific). */
  strict?: boolean;
}

/** A tool definition to send to the model. */
export interface Tool {
  /** Type of tool. Always "function" today. */
  type: string;
  /** The function definition. */
  function: ToolFunction;
}

/**
 * Controls how the model uses tools:
 * - `"auto"`: model decides whether to call tools
 * - `"required"`: model must call at least one tool
 * - `"none"`: model cannot call tools
 * - `{ type: "function", function: { name } }`: force a specific tool
 */
export type ToolChoice =
  | 'auto'
  | 'required'
  | 'none'
  | { type: 'function'; function: { name: string } };
