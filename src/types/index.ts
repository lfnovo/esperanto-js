/** Shared types for Esperanto. */

export type {
  FunctionCall,
  Tool,
  ToolCall,
  ToolChoice,
  ToolFunction,
} from './tools.js';
export {
  ChatCompletion,
  ChatCompletionChunk,
  DeltaMessage,
  Message,
} from './response.js';
export type {
  ChatCompletionChunkInit,
  ChatCompletionInit,
  ChatMessage,
  Choice,
  MessageInit,
  StreamChoice,
  Usage,
} from './response.js';
export type { Model, ModelType } from './model.js';
export { EmbeddingTaskType } from './task-type.js';
export type {
  TranscriptionResponse,
  TranscriptionSegment,
  TranscriptionUsage,
} from './stt.js';
export type { AudioResponse, Voice } from './tts.js';
export { RerankResponse } from './reranker.js';
export type { RerankResponseInit, RerankResult } from './reranker.js';
export { ToolCallValidationError } from './exceptions.js';
export {
  findToolByName,
  validateToolCall,
  validateToolCalls,
} from './validation.js';
