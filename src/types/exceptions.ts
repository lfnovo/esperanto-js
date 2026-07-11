/** Exceptions for Esperanto common types. */

/** Raised when tool call arguments fail JSON schema validation. */
export class ToolCallValidationError extends Error {
  /** Name of the tool that failed validation. */
  readonly toolName: string;
  /** List of validation error messages. */
  readonly errors: string[];

  constructor(toolName: string, errors: string[]) {
    super(`Tool '${toolName}' validation failed: ${errors.join('; ')}`);
    this.name = 'ToolCallValidationError';
    this.toolName = toolName;
    this.errors = errors;
  }
}
