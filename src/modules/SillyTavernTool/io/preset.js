import { downloadJson, fileBaseName, safeFileName } from './download'

export const PRESET_FILE_ACCEPT = '.json,application/json'

/** SillyTavern 导出预设时会询问是否移除的连接 / 代理 / 自定义端点字段，导入时默认剔除，避免保存密钥与私有地址 */
export const SENSITIVE_PRESET_FIELDS = [
  'reverse_proxy',
  'proxy_password',
  'custom_url',
  'custom_include_body',
  'custom_exclude_body',
  'custom_include_headers',
  'vertexai_region',
  'vertexai_express_project_id',
  'azure_base_url',
  'azure_deployment_name',
  'workers_ai_account_id',
]

/** 后端已有独立列的字段（不重复放进 parameters） */
const DEDICATED_PRESET_FIELDS = new Set([
  'name',
  'description',
  'parameters',
  'prompts',
  'prompt_order',
  'system_prompt',
  'post_history_instructions',
  'impersonation_prompt',
  'continue_postfix',
  'is_default',
  'is_public',
  'api_connection_id',
  'created_by',
  'tenant_id',
  'preset',
  'preset_name',
])

/**
 * 识别常见 SillyTavern Chat Completion / Prompt Manager 预设字段。
 * 参考 SillyTavern public/scripts/openai.js 的 settingsToUpdate。
 */
const KNOWN_PRESET_KEYS = new Set([
  'chat_completion_source', 'temperature', 'frequency_penalty', 'presence_penalty', 'top_p', 'top_k',
  'top_a', 'min_p', 'repetition_penalty', 'max_context_unlocked', 'openai_max_context',
  'openai_max_tokens', 'max_tokens', 'max_context', 'group_models', 'sort_models', 'openai_model',
  'claude_model', 'openrouter_model', 'openrouter_use_fallback', 'openrouter_providers',
  'openrouter_quantizations', 'openrouter_allow_fallbacks', 'openrouter_middleout',
  'tool_reasoning_mode', 'ai21_model', 'mistralai_model', 'cohere_model', 'perplexity_model',
  'groq_model', 'chutes_model', 'siliconflow_model', 'siliconflow_endpoint', 'minimax_model',
  'minimax_endpoint', 'electronhub_model', 'nanogpt_model', 'nanogpt_provider',
  'nanogpt_payg_override', 'deepseek_model', 'aimlapi_model', 'xai_model', 'pollinations_model',
  'pollinations_endpoint', 'moonshot_model', 'fireworks_model', 'cometapi_model', 'custom_model',
  'google_model', 'vertexai_model', 'zai_model', 'zai_endpoint', 'workers_ai_model',
  'workers_ai_account_id', 'names_behavior', 'send_if_empty', 'impersonation_prompt',
  'new_chat_prompt', 'new_group_chat_prompt', 'new_example_chat_prompt', 'continue_nudge_prompt',
  'bias_preset_selected', 'bias_presets', 'reverse_proxy', 'proxy_password', 'wi_format',
  'scenario_format', 'personality_format', 'group_nudge_prompt', 'stream_openai', 'prompts',
  'prompt_order', 'show_external_models', 'assistant_prefill', 'assistant_impersonation',
  'use_sysprompt', 'vertexai_auth_mode', 'vertexai_region', 'vertexai_express_project_id',
  'squash_system_messages', 'media_inlining', 'inline_image_quality', 'continue_prefill',
  'continue_postfix', 'function_calling', 'tool_call_recurse_limit', 'show_thoughts',
  'reasoning_effort', 'verbosity', 'enable_web_search', 'seed', 'n', 'bypass_status_check',
  'request_images', 'request_image_aspect_ratio', 'request_image_resolution', 'azure_base_url',
  'azure_deployment_name', 'azure_api_version', 'azure_openai_model', 'extensions', 'custom_url',
  'system_prompt', 'post_history_instructions',
  // 旧版 / 文本补全预设常见字段
  'temp', 'top_p', 'top_k', 'rep_pen', 'rep_pen_range', 'rep_pen_slope', 'typical', 'tfs', 'top_a',
  'min_p', 'mirostat', 'mirostat_mode', 'mirostat_tau', 'mirostat_eta', 'sampler_order',
  'max_tokens', 'max_context_length', 'genamt', 'amount_gen', 'streaming', 'stop', 'stopping_strings',
])

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/** 仅凭这些通用字段不足以判定为预设（避免把带 extensions / system_prompt 的世界书误识别为预设） */
const GENERIC_PRESET_KEYS = new Set(['extensions', 'system_prompt', 'post_history_instructions'])

function findMainPromptContent(prompts) {
  if (!Array.isArray(prompts)) return ''
  const main = prompts.find((prompt) => isObject(prompt) && prompt.identifier === 'main')
  if (main && typeof main.content === 'string' && main.content.trim()) return main.content
  const named = prompts.find(
    (prompt) => isObject(prompt) && typeof prompt.name === 'string' && prompt.name.trim().toLowerCase() === 'main prompt',
  )
  if (named && typeof named.content === 'string') return named.content
  return ''
}

/**
 * 把 SillyTavern 预设对象转换为后端 model_presets 的创建载荷。
 */
export function buildPresetPayloadFromObject(decoded, fileStem = '') {
  if (!isObject(decoded)) throw new Error('预设文件内容不是有效的 JSON 对象')

  let source = decoded
  let wrapperName = ''
  let format = 'chat_completion'

  if (decoded.type === 'full' && isObject(decoded.data)) {
    source = decoded.data
    format = 'prompt_manager'
  } else if (isObject(decoded.preset) && !Array.isArray(decoded.preset)) {
    source = decoded.preset
    if (typeof decoded.name === 'string') wrapperName = decoded.name.trim()
  } else if (
    isObject(decoded.data) &&
    (Array.isArray(decoded.data.prompts) || Array.isArray(decoded.data.prompt_order))
  ) {
    source = decoded.data
    format = 'prompt_manager'
  }

  if (format === 'chat_completion' && !Array.isArray(source.prompts) && !Array.isArray(source.prompt_order)) {
    const keys = Object.keys(source)
    if (keys.includes('temp') || keys.includes('rep_pen') || keys.includes('sampler_order')) {
      format = 'text_completion'
    }
  }

  const hasPromptManagerData = Array.isArray(source.prompts) || Array.isArray(source.prompt_order)
  const recognized =
    hasPromptManagerData ||
    Object.keys(source).some((key) => KNOWN_PRESET_KEYS.has(key) && !GENERIC_PRESET_KEYS.has(key))
  if (!recognized) {
    throw new Error('不是可识别的 SillyTavern 预设文件（支持 Chat Completion 预设与 Prompt Manager 导出）')
  }

  const sanitized = { ...source }
  const sensitiveRemoved = []
  for (const field of SENSITIVE_PRESET_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(sanitized, field)) {
      delete sanitized[field]
      sensitiveRemoved.push(field)
    }
  }

  const parameters = {}
  for (const [key, value] of Object.entries(sanitized)) {
    if (DEDICATED_PRESET_FIELDS.has(key)) continue
    if (SENSITIVE_PRESET_FIELDS.includes(key)) continue
    parameters[key] = value
  }

  const prompts = Array.isArray(sanitized.prompts) ? sanitized.prompts : null
  const promptOrder = Array.isArray(sanitized.prompt_order) ? sanitized.prompt_order : null

  let systemPrompt = typeof sanitized.system_prompt === 'string' ? sanitized.system_prompt : ''
  let systemPromptDerived = false
  if (!systemPrompt) {
    const mainContent = findMainPromptContent(prompts)
    if (mainContent) {
      systemPrompt = mainContent
      systemPromptDerived = true
    }
  }

  const continuePostfix =
    typeof sanitized.continue_postfix === 'string' ? sanitized.continue_postfix.slice(0, 512) : ''
  const impersonation =
    typeof sanitized.impersonation_prompt === 'string' ? sanitized.impersonation_prompt : ''
  const postHistory =
    typeof sanitized.post_history_instructions === 'string' ? sanitized.post_history_instructions : null

  const name = (
    wrapperName ||
    (typeof sanitized.name === 'string' ? sanitized.name.trim() : '') ||
    (typeof decoded.name === 'string' ? decoded.name.trim() : '') ||
    fileStem ||
    '导入的预设'
  ).slice(0, 191)

  const description =
    typeof sanitized.description === 'string' && sanitized.description.trim()
      ? sanitized.description.trim().slice(0, 512)
      : `从 SillyTavern 预设文件导入${fileStem ? `：${fileStem}` : ''}`.slice(0, 512)

  const payload = {
    name,
    description,
    api_connection_id: null,
    parameters: Object.keys(parameters).length ? parameters : null,
    prompts,
    prompt_order: promptOrder,
    system_prompt: systemPrompt || null,
    post_history_instructions: postHistory,
    impersonation_prompt: impersonation || null,
    continue_postfix: continuePostfix || null,
    is_default: false,
    is_public: false,
  }

  const summary = {
    name,
    format,
    formatLabel:
      format === 'prompt_manager'
        ? 'Prompt Manager 导出'
        : format === 'text_completion'
          ? '文本补全预设（仅参数）'
          : 'Chat Completion 预设',
    temperature: parameters.temperature ?? parameters.temp ?? null,
    topP: parameters.top_p ?? parameters.topP ?? null,
    maxTokens: parameters.openai_max_tokens ?? parameters.max_tokens ?? parameters.maxTokens ?? null,
    promptCount: prompts ? prompts.length : 0,
    orderGroups: promptOrder ? promptOrder.length : 0,
    parameterCount: Object.keys(parameters).length,
    sensitiveRemoved,
    systemPromptDerived,
    warnings: [
      ...(sensitiveRemoved.length
        ? [`已忽略敏感 / 私有连接字段：${sensitiveRemoved.join('、')}`]
        : []),
      ...(systemPromptDerived
        ? ['已把 prompts 中的主提示词（main）同步到「主系统提示词」字段，便于本站对话直接生效；prompts 数组保持原样。']
        : []),
      ...(format === 'text_completion'
        ? ['检测为文本补全（Text Completion）预设：参数已保存到扩展参数，Prompt Manager 字段不适用。']
        : []),
    ],
  }

  return { payload, summary }
}

export async function parsePresetFile(file) {
  if (!file) throw new Error('请选择预设文件')
  if (file.size > 10 * 1024 * 1024) throw new Error('文件过大（最大 10 MB）')
  let text = await file.text()
  text = text.replace(/^\uFEFF/, '')
  let decoded
  try {
    decoded = JSON.parse(text)
  } catch {
    throw new Error('无法解析预设 JSON，请确认文件是有效的 SillyTavern 预设导出文件')
  }

  const stem = fileBaseName(file.name)
  const { payload, summary } = buildPresetPayloadFromObject(decoded, stem)
  return { kind: 'preset', file, raw: decoded, payload, summary }
}

/**
 * 由后端 model_presets 记录还原 SillyTavern Chat Completion 预设 JSON。
 * parameters 中保存了其余采样 / 模型 / 格式字段，这里与独立列合并导出。
 */
export function buildSillyTavernPresetFile(preset) {
  const out = isObject(preset?.parameters) ? { ...preset.parameters } : {}
  if (Array.isArray(preset?.prompts)) out.prompts = preset.prompts
  if (Array.isArray(preset?.prompt_order)) out.prompt_order = preset.prompt_order
  if (typeof preset?.system_prompt === 'string' && preset.system_prompt) out.system_prompt = preset.system_prompt
  if (typeof preset?.post_history_instructions === 'string' && preset.post_history_instructions) {
    out.post_history_instructions = preset.post_history_instructions
  }
  if (typeof preset?.impersonation_prompt === 'string' && preset.impersonation_prompt) {
    out.impersonation_prompt = preset.impersonation_prompt
  }
  if (typeof preset?.continue_postfix === 'string' && preset.continue_postfix) {
    out.continue_postfix = preset.continue_postfix
  }
  return out
}

export function exportPreset(preset) {
  const data = buildSillyTavernPresetFile(preset)
  const filename = `${safeFileName(preset?.name, `preset-${preset?.id ?? 'export'}`)}.json`
  downloadJson(filename, data)
  return { filename }
}
