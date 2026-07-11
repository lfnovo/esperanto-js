/** OpenAI-compatible provider profiles for config-driven virtual providers.
 *
 * Instead of creating a new class for each OpenAI-compatible endpoint, define
 * a profile and register it. The factory creates an
 * OpenAICompatibleLanguageModel configured by the profile.
 */

/** Declarative configuration for an OpenAI-compatible provider. */
export interface OpenAICompatibleProfile {
  /** Provider identifier used in `AIFactory.createLanguage(provider, ...)`. */
  name: string;
  /** Default API endpoint URL. */
  baseUrl: string;
  /** Environment variable name for the API key (e.g. "DEEPSEEK_API_KEY"). */
  apiKeyEnv: string;
  /** Default model name when none is specified. */
  defaultModel: string;
  /** Optional environment variable for base URL override. */
  baseUrlEnv?: string;
  /** Whether the endpoint supports the response_format parameter. Default true. */
  supportsResponseFormat?: boolean;
  /** Only include models whose ID starts with this prefix in listModels(). */
  modelPrefixFilter?: string;
  /** Override the ownedBy field in model listings. */
  ownedBy?: string;
  /** Human-readable name for error messages (e.g. "DeepSeek"). Defaults to name. */
  displayName?: string;
}

export const BUILTIN_PROFILES: Record<string, OpenAICompatibleProfile> = {
  deepseek: {
    name: 'deepseek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    baseUrlEnv: 'DEEPSEEK_BASE_URL',
    defaultModel: 'deepseek-chat',
    ownedBy: 'DeepSeek',
    displayName: 'DeepSeek',
  },
  xai: {
    name: 'xai',
    baseUrl: 'https://api.x.ai/v1',
    apiKeyEnv: 'XAI_API_KEY',
    baseUrlEnv: 'XAI_BASE_URL',
    defaultModel: 'grok-2-latest',
    supportsResponseFormat: false,
    modelPrefixFilter: 'grok',
    ownedBy: 'X.AI',
    displayName: 'XAI',
  },
  dashscope: {
    name: 'dashscope',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKeyEnv: 'DASHSCOPE_API_KEY',
    baseUrlEnv: 'DASHSCOPE_BASE_URL',
    defaultModel: 'qwen-plus',
    ownedBy: 'Alibaba Cloud',
    displayName: 'DashScope',
  },
  minimax: {
    name: 'minimax',
    baseUrl: 'https://api.minimax.io/v1',
    apiKeyEnv: 'MINIMAX_API_KEY',
    baseUrlEnv: 'MINIMAX_BASE_URL',
    defaultModel: 'MiniMax-M2.5',
    ownedBy: 'MiniMax',
    displayName: 'MiniMax',
  },
};

const userProfiles = new Map<string, OpenAICompatibleProfile>();

/** Look up a profile by name. User profiles take precedence over builtins. */
export function getProfile(name: string): OpenAICompatibleProfile | null {
  return userProfiles.get(name) ?? BUILTIN_PROFILES[name] ?? null;
}

/** Register a user-defined provider profile. */
export function registerProfile(profile: OpenAICompatibleProfile): void {
  if (!profile || typeof profile !== 'object') {
    throw new TypeError('profile must be an OpenAICompatibleProfile object');
  }
  if (!profile.name) {
    throw new Error('profile.name must be a non-empty string');
  }
  const normalized = profile.name.toLowerCase().replace(/_/g, '-');
  userProfiles.set(normalized, profile);
}

/** The combined set of builtin and user profile names. */
export function getAllProfileNames(): Set<string> {
  return new Set([...Object.keys(BUILTIN_PROFILES), ...userProfiles.keys()]);
}
