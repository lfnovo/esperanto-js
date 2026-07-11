/** Validation utilities for tool calls.
 *
 * Uses a small built-in JSON Schema validator (no dependencies) covering the
 * subset of JSON Schema commonly used for tool parameters: type, properties,
 * required, enum, items, additionalProperties and nested combinations.
 */

import { ToolCallValidationError } from './exceptions.js';
import type { Tool, ToolCall } from './tools.js';

type Schema = Record<string, unknown>;

function typeOf(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

function matchesType(value: unknown, expected: string): boolean {
  const actual = typeOf(value);
  if (expected === 'number') return actual === 'number' || actual === 'integer';
  return actual === expected;
}

function validateSchema(value: unknown, schema: Schema, path: string, errors: string[]): void {
  const type = schema.type;
  if (typeof type === 'string' && !matchesType(value, type)) {
    errors.push(`${path || 'value'}: expected ${type}, got ${typeOf(value)}`);
    return;
  }
  if (Array.isArray(type) && !type.some((t) => typeof t === 'string' && matchesType(value, t))) {
    errors.push(`${path || 'value'}: expected one of [${type.join(', ')}], got ${typeOf(value)}`);
    return;
  }

  if (Array.isArray(schema.enum) && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) {
    errors.push(`${path || 'value'}: not one of the allowed enum values`);
  }

  if (typeOf(value) === 'object') {
    const obj = value as Record<string, unknown>;
    const properties = (schema.properties ?? {}) as Record<string, Schema>;
    const required = Array.isArray(schema.required) ? (schema.required as string[]) : [];
    for (const key of required) {
      if (!(key in obj)) errors.push(`${path || 'value'}: missing required property '${key}'`);
    }
    for (const [key, propSchema] of Object.entries(properties)) {
      if (key in obj && propSchema && typeof propSchema === 'object') {
        validateSchema(obj[key], propSchema, path ? `${path}.${key}` : key, errors);
      }
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(obj)) {
        if (!(key in properties)) errors.push(`${path || 'value'}: unexpected property '${key}'`);
      }
    }
  }

  if (Array.isArray(value) && schema.items && typeof schema.items === 'object' && !Array.isArray(schema.items)) {
    value.forEach((item, i) =>
      validateSchema(item, schema.items as Schema, `${path || 'value'}[${i}]`, errors),
    );
  }
}

/**
 * Validate tool call arguments against the tool's JSON schema.
 *
 * @throws {ToolCallValidationError} If validation fails.
 */
export function validateToolCall(toolCall: ToolCall, tool: Tool): void {
  let args: unknown;
  try {
    args = JSON.parse(toolCall.function.arguments || '{}');
  } catch (e) {
    throw new ToolCallValidationError(toolCall.function.name, [
      `Invalid JSON in arguments: ${e instanceof Error ? e.message : String(e)}`,
    ]);
  }

  const errors: string[] = [];
  validateSchema(args, tool.function.parameters as Schema, '', errors);
  if (errors.length > 0) {
    throw new ToolCallValidationError(toolCall.function.name, errors);
  }
}

/**
 * Validate multiple tool calls against their corresponding tools.
 *
 * @throws {ToolCallValidationError} If any validation fails.
 */
export function validateToolCalls(toolCalls: ToolCall[], tools: Tool[]): void {
  const lookup = new Map(tools.map((tool) => [tool.function.name, tool]));
  for (const toolCall of toolCalls) {
    const tool = lookup.get(toolCall.function.name);
    if (!tool) {
      throw new ToolCallValidationError(toolCall.function.name, [
        `Unknown tool: '${toolCall.function.name}' not in provided tools`,
      ]);
    }
    validateToolCall(toolCall, tool);
  }
}

/** Find a tool by its function name, or null when not found. */
export function findToolByName(tools: Tool[], name: string): Tool | null {
  return tools.find((tool) => tool.function.name === name) ?? null;
}
