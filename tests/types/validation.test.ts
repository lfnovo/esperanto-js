import { describe, expect, test } from 'bun:test';

import { ToolCallValidationError } from '../../src/types/exceptions.js';
import type { Tool, ToolCall } from '../../src/types/tools.js';
import {
  findToolByName,
  validateToolCall,
  validateToolCalls,
} from '../../src/types/validation.js';

const weatherTool: Tool = {
  type: 'function',
  function: {
    name: 'get_weather',
    description: 'Get weather for a city',
    parameters: {
      type: 'object',
      properties: {
        city: { type: 'string' },
        days: { type: 'integer' },
        unit: { type: 'string', enum: ['celsius', 'fahrenheit'] },
      },
      required: ['city'],
    },
  },
};

function call(args: string, name = 'get_weather'): ToolCall {
  return { id: 'call_1', type: 'function', function: { name, arguments: args } };
}

describe('validateToolCall', () => {
  test('accepts valid arguments', () => {
    expect(() =>
      validateToolCall(call('{"city": "Tokyo", "days": 3, "unit": "celsius"}'), weatherTool),
    ).not.toThrow();
  });

  test('rejects missing required property', () => {
    expect(() => validateToolCall(call('{"days": 3}'), weatherTool)).toThrow(
      ToolCallValidationError,
    );
  });

  test('rejects wrong type', () => {
    expect(() => validateToolCall(call('{"city": 42}'), weatherTool)).toThrow(
      ToolCallValidationError,
    );
  });

  test('rejects invalid enum value', () => {
    expect(() =>
      validateToolCall(call('{"city": "Tokyo", "unit": "kelvin"}'), weatherTool),
    ).toThrow(ToolCallValidationError);
  });

  test('rejects invalid JSON with a helpful error', () => {
    try {
      validateToolCall(call('{not json'), weatherTool);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ToolCallValidationError);
      expect((e as ToolCallValidationError).errors[0]).toContain('Invalid JSON');
    }
  });

  test('integer type rejects floats but number accepts integers', () => {
    expect(() => validateToolCall(call('{"city": "x", "days": 1.5}'), weatherTool)).toThrow();
    const numberTool: Tool = {
      type: 'function',
      function: {
        name: 't',
        description: '',
        parameters: {
          type: 'object',
          properties: { v: { type: 'number' } },
          required: ['v'],
        },
      },
    };
    expect(() => validateToolCall(call('{"v": 3}', 't'), numberTool)).not.toThrow();
  });

  test('validates nested arrays and objects', () => {
    const nested: Tool = {
      type: 'function',
      function: {
        name: 'n',
        description: '',
        parameters: {
          type: 'object',
          properties: {
            tags: { type: 'array', items: { type: 'string' } },
          },
          required: ['tags'],
        },
      },
    };
    expect(() => validateToolCall(call('{"tags": ["a", "b"]}', 'n'), nested)).not.toThrow();
    expect(() => validateToolCall(call('{"tags": ["a", 1]}', 'n'), nested)).toThrow();
  });
});

describe('validateToolCalls', () => {
  test('rejects unknown tool names', () => {
    expect(() => validateToolCalls([call('{}', 'unknown_tool')], [weatherTool])).toThrow(
      /Unknown tool/,
    );
  });

  test('validates all calls', () => {
    expect(() =>
      validateToolCalls(
        [call('{"city": "Tokyo"}'), call('{"city": "Paris"}')],
        [weatherTool],
      ),
    ).not.toThrow();
  });
});

describe('findToolByName', () => {
  test('finds a tool', () => {
    expect(findToolByName([weatherTool], 'get_weather')).toBe(weatherTool);
  });

  test('returns null when absent', () => {
    expect(findToolByName([weatherTool], 'nope')).toBeNull();
  });
});
