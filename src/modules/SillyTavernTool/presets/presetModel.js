/**
 * 模型预设的结构化数据模型（纯函数，不依赖 React）。
 *
 * 存储仍然沿用 SillyTavern 的兼容结构：
 *   parameters     采样参数 / 行为开关
 *   prompts        提示词定义数组（main、jailbreak、自定义提示词、marker 槽位…）
 *   prompt_order   [{ character_id, order: [{ identifier, enabled }] }]
 *
 * 编辑器把 parameters 拆成「结构化控件」+「未归类的高级参数 JSON」；
 * 把 prompts + prompt_order 合成按执行顺序排列、可拖动 / 可逐条开关的提示词列表。
 * 保存时把主提示词 / 后历史指令回写到顶层 system_prompt / post_history_instructions，
 * 与后端 PromptAssemblyService 的取值优先级保持一致。
 */

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

export const deepClone = (value) => {
  if (value === undefined || value === null) return value
  if (typeof structuredClone === 'function') return structuredClone(value)
  return JSON.parse(JSON.stringify(value))
}

/** 新建顺序组默认沿用旧版虚拟角色 id；导入的标准 SillyTavern 预设使用 100001 */
export const GLOBAL_PROMPT_GROUP_ID = 100000
/** SillyTavern Chat Completion 的全局默认顺序组 id */
export const ST_GLOBAL_PROMPT_GROUP_ID = 100001

/* ------------------------------------------------------------------ */
/* 参数描述                                                           */
/* ------------------------------------------------------------------ */

export const SAMPLING_PARAMS = [
  {
    key: 'temperature',
    aliases: ['temp_openai', 'temp'],
    label: 'Temperature',
    short: '随机性',
    min: 0,
    max: 2,
    step: 0.01,
    precision: 2,
    default: 1,
    help: '控制采样随机性：越高越发散、越有创造力，越低越稳定。常见范围 0.7 – 1.0。',
  },
  {
    key: 'top_p',
    aliases: ['top_p_openai'],
    label: 'Top P',
    short: '核采样',
    min: 0,
    max: 1,
    step: 0.01,
    precision: 2,
    default: 1,
    help: '核采样累计概率阈值，只从概率最高的 token 集合中采样。通常保持 1 或 0.9 – 0.95。',
  },
  {
    key: 'top_k',
    aliases: ['top_k_openai'],
    label: 'Top K',
    short: '候选数',
    min: 0,
    max: 200,
    step: 1,
    precision: 0,
    default: 0,
    help: '只从概率最高的 K 个 token 中采样；0 表示关闭。',
  },
  {
    key: 'top_a',
    aliases: ['top_a_openai'],
    label: 'Top A',
    short: '动态阈值',
    min: 0,
    max: 1,
    step: 0.01,
    precision: 2,
    default: 0,
    help: '按最高概率平方动态裁剪候选 token；0 表示关闭。',
  },
  {
    key: 'min_p',
    aliases: ['min_p_openai'],
    label: 'Min P',
    short: '最小概率',
    min: 0,
    max: 1,
    step: 0.01,
    precision: 2,
    default: 0,
    help: '相对最高概率的最小保留阈值；0 表示关闭。',
  },
  {
    key: 'frequency_penalty',
    aliases: ['freq_pen_openai', 'frequency_penalty_openai'],
    label: 'Frequency Penalty',
    short: '频率惩罚',
    min: -2,
    max: 2,
    step: 0.01,
    precision: 2,
    default: 0,
    help: '按 token 出现次数惩罚重复；负值会鼓励重复。',
  },
  {
    key: 'presence_penalty',
    aliases: ['pres_pen_openai', 'presence_penalty_openai'],
    label: 'Presence Penalty',
    short: '存在惩罚',
    min: -2,
    max: 2,
    step: 0.01,
    precision: 2,
    default: 0,
    help: '按 token 是否出现过施加惩罚，鼓励引入新话题。',
  },
  {
    key: 'repetition_penalty',
    aliases: ['repetition_penalty_openai'],
    label: 'Repetition Penalty',
    short: '重复惩罚',
    min: 0,
    max: 3,
    step: 0.01,
    precision: 2,
    default: 1,
    help: '重复惩罚系数；1 表示不惩罚，大于 1 抑制重复（部分模型支持）。',
  },
]

export const LENGTH_PARAMS = [
  {
    key: 'openai_max_tokens',
    aliases: ['max_tokens', 'max_output_tokens', 'max_reply_tokens'],
    label: '最大回复 Tokens',
    short: '单条回复上限',
    min: 16,
    max: 131072,
    step: 1,
    precision: 0,
    default: 300,
    help: '单次生成最多输出的 token 数。写长文或角色扮演时建议 1024 – 4096。',
  },
  {
    key: 'openai_max_context',
    aliases: ['max_context', 'max_context_length'],
    label: '最大上下文 Tokens',
    short: '上下文窗口',
    min: 512,
    max: 1048576,
    step: 64,
    precision: 0,
    default: 4096,
    help: '发送给模型的历史 + 提示词总预算。越大能记住越多内容，但成本更高。',
  },
]

export const BEHAVIOR_FLAGS = [
  {
    key: 'stream_openai',
    aliases: ['streaming'],
    label: '流式输出',
    default: false,
    help: '生成时逐段返回内容，而不是等待完整回复后一次性显示。',
  },
  {
    key: 'continue_prefill',
    label: '继续预填充',
    default: false,
    help: '让助手从已有回复的末尾继续写，而不是重新开始回答。',
  },
  {
    key: 'squash_system_messages',
    label: '合并系统消息',
    default: false,
    help: '把相邻的 system 消息合并为一条，部分模型对多条 system 指令更敏感。',
  },
  {
    key: 'show_thoughts',
    label: '显示思考过程',
    default: true,
    help: '若模型返回 reasoning / thinking 内容，则在回复中展示。',
  },
]

export const ALL_STRUCTURED_PARAMS = [...SAMPLING_PARAMS, ...LENGTH_PARAMS, ...BEHAVIOR_FLAGS]
export const NUMERIC_PARAMS = [...SAMPLING_PARAMS, ...LENGTH_PARAMS]

/** key 与所有别名 → 参数描述 */
export const PARAM_BY_KEY = new Map()
for (const descriptor of ALL_STRUCTURED_PARAMS) {
  PARAM_BY_KEY.set(descriptor.key, descriptor)
  for (const alias of descriptor.aliases || []) PARAM_BY_KEY.set(alias, descriptor)
}

/** 把 parameters 拆成结构化参数（规范 key）与未归类的高级参数 */
export function splitStructuredParameters(parameters) {
  const structured = {}
  const advanced = {}
  if (!isPlainObject(parameters)) return { structured, advanced }

  for (const [key, value] of Object.entries(parameters)) {
    const descriptor = PARAM_BY_KEY.get(key)
    if (!descriptor) {
      advanced[key] = value
      continue
    }
    if (BEHAVIOR_FLAGS.includes(descriptor)) {
      if (typeof value === 'boolean') {
        structured[descriptor.key] = value
      } else if (value === 0 || value === 1 || value === '0' || value === '1' || value === 'true' || value === 'false') {
        structured[descriptor.key] = value === true || value === 1 || value === '1' || value === 'true'
      } else {
        // 非法类型不丢弃，留在高级参数里让用户看到
        advanced[key] = value
      }
      continue
    }
    const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
    if (Number.isFinite(numeric)) {
      structured[descriptor.key] = numeric
    } else {
      advanced[key] = value
    }
  }
  return { structured, advanced }
}

export const formatParamNumber = (value, precision = 2) => {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return ''
  return precision === 0 ? String(Math.round(numeric)) : String(Number(numeric.toFixed(precision)))
}

/* ------------------------------------------------------------------ */
/* SillyTavern 默认提示词与顺序（取自 SillyTavern PromptManager.js）   */
/* ------------------------------------------------------------------ */

export const DEFAULT_PROMPTS = [
  {
    name: 'Main Prompt',
    system_prompt: true,
    role: 'system',
    content: "Write {{char}}'s next reply in a fictional chat between {{charIfNotGroup}} and {{user}}.",
    identifier: 'main',
  },
  {
    name: 'Auxiliary Prompt',
    system_prompt: true,
    role: 'system',
    content: '',
    identifier: 'nsfw',
  },
  {
    identifier: 'dialogueExamples',
    name: 'Chat Examples',
    system_prompt: true,
    marker: true,
  },
  {
    name: 'Post-History Instructions',
    system_prompt: true,
    role: 'system',
    content: '',
    identifier: 'jailbreak',
  },
  {
    identifier: 'chatHistory',
    name: 'Chat History',
    system_prompt: true,
    marker: true,
  },
  {
    identifier: 'worldInfoAfter',
    name: 'World Info (after)',
    system_prompt: true,
    marker: true,
  },
  {
    identifier: 'worldInfoBefore',
    name: 'World Info (before)',
    system_prompt: true,
    marker: true,
  },
  {
    identifier: 'enhanceDefinitions',
    role: 'system',
    name: 'Enhance Definitions',
    content:
      "If you have more knowledge of {{char}}, add to the character's lore and personality to enhance them but keep the Character Sheet's definitions absolute.",
    system_prompt: true,
    marker: false,
  },
  {
    identifier: 'charDescription',
    name: 'Char Description',
    system_prompt: true,
    marker: true,
  },
  {
    identifier: 'charPersonality',
    name: 'Char Personality',
    system_prompt: true,
    marker: true,
  },
  {
    identifier: 'scenario',
    name: 'Scenario',
    system_prompt: true,
    marker: true,
  },
  {
    identifier: 'personaDescription',
    name: 'Persona Description',
    system_prompt: true,
    marker: true,
  },
]

export const DEFAULT_PROMPT_ORDER = [
  { identifier: 'main', enabled: true },
  { identifier: 'worldInfoBefore', enabled: true },
  { identifier: 'personaDescription', enabled: true },
  { identifier: 'charDescription', enabled: true },
  { identifier: 'charPersonality', enabled: true },
  { identifier: 'scenario', enabled: true },
  { identifier: 'enhanceDefinitions', enabled: false },
  { identifier: 'nsfw', enabled: true },
  { identifier: 'worldInfoAfter', enabled: true },
  { identifier: 'dialogueExamples', enabled: true },
  { identifier: 'chatHistory', enabled: true },
  { identifier: 'jailbreak', enabled: true },
]

export const DEFAULT_GROUP = {
  character_id: GLOBAL_PROMPT_GROUP_ID,
  order: DEFAULT_PROMPT_ORDER,
}

/** 需要由角色卡 / 世界书 / 会话等运行时数据填充的槽位说明 */
export const SLOT_FILL_HINTS = {
  worldInfoBefore: '由世界书 before 条目填充；停用后这些世界书设定不会发送给模型。',
  worldInfoAfter: '由世界书 after 条目填充；停用后这些世界书设定不会发送给模型。',
  charDescription: '由角色卡的「描述」字段填充；停用后模型将看不到角色描述。',
  charPersonality: '由角色卡的「性格」字段填充。',
  scenario: '由角色卡的「场景」字段填充。',
  dialogueExamples: '由角色卡的「示例对话」字段填充。',
  personaDescription: '由当前用户的人设简介填充。',
  chatHistory: '由当前会话的聊天记录填充；停用后模型将看不到历史消息（仍会收到你的最新消息）。',
}

export const DEFAULT_PROMPT_IDENTIFIERS = new Set([
  ...DEFAULT_PROMPTS.map((prompt) => prompt.identifier),
  'impersonate',
])

const KNOWN_PROMPT_NAMES = {
  ...Object.fromEntries(DEFAULT_PROMPTS.map((prompt) => [prompt.identifier, prompt.name])),
  impersonate: 'Impersonate',
}

export const ROLE_OPTIONS = [
  { value: 'system', label: 'System · 系统' },
  { value: 'user', label: 'User · 用户' },
  { value: 'assistant', label: 'Assistant · 助手' },
]

export const roleLabel = (role) => {
  if (role === 'user') return 'User'
  if (role === 'assistant') return 'Assistant'
  return 'System'
}

/** 判断某个提示词槽位的内容是否由运行时注入 */
export const slotFillHint = (prompt) => {
  if (!prompt) return ''
  return SLOT_FILL_HINTS[prompt.identifier] || ''
}

/** 只有自定义（非内置、非系统、非 marker）提示词允许删除 / 复制 */
export const canDeletePrompt = (prompt) => {
  if (!prompt) return false
  if (prompt.marker || prompt.system_prompt) return false
  return !DEFAULT_PROMPT_IDENTIFIERS.has(prompt.identifier)
}

export const canDuplicatePrompt = (prompt) => canDeletePrompt(prompt)

export const canEditPromptContent = (prompt) => Boolean(prompt) && !prompt.marker && !slotFillHint(prompt)

/** 单个提示词的身份标签 */
export const promptKind = (prompt) => {
  if (!prompt) return 'custom'
  if (prompt.marker || SLOT_FILL_HINTS[prompt.identifier]) return 'marker'
  if (prompt.system_prompt) return 'system'
  return 'custom'
}

const newPromptIdentifier = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `prompt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * 把任意 prompts + prompt_order 规范成「每个分组都恰好按顺序列出每个提示词一次」的结构。
 * - 缺失的 prompt 定义会从分组顺序中反推（保留未知槽位）
 * - 未出现在分组顺序里的 prompt 会追加到末尾，默认停用，由用户决定是否启用
 */
export function normalizePromptState(promptsInput, promptOrderInput, { defaultsIfEmpty = true } = {}) {
  let rawPrompts = Array.isArray(promptsInput)
    ? promptsInput.filter(isPlainObject).map((prompt) => deepClone(prompt))
    : []
  if (!rawPrompts.length && defaultsIfEmpty) rawPrompts = deepClone(DEFAULT_PROMPTS)

  const usedIds = new Set()
  const prompts = rawPrompts.map((prompt, index) => {
    let base = String(prompt.identifier ?? '').trim()
    if (!base) base = `prompt_${index + 1}`
    let identifier = base
    let suffix = 2
    while (usedIds.has(identifier)) identifier = `${base}_${suffix++}`
    usedIds.add(identifier)
    return {
      ...prompt,
      identifier,
      name: typeof prompt.name === 'string' && prompt.name.trim() ? prompt.name : KNOWN_PROMPT_NAMES[identifier] || identifier,
      role: ['system', 'user', 'assistant'].includes(prompt.role) ? prompt.role : 'system',
      system_prompt: Boolean(prompt.system_prompt),
      marker: Boolean(prompt.marker),
    }
  })
  const byId = new Map(prompts.map((prompt) => [prompt.identifier, prompt]))

  const rawGroups = Array.isArray(promptOrderInput) ? promptOrderInput.filter(isPlainObject) : []

  const ensurePromptFromOrder = (identifier) => {
    if (byId.has(identifier)) return
    const synthesized = {
      identifier,
      name: KNOWN_PROMPT_NAMES[identifier] || identifier,
      role: 'system',
      system_prompt: true,
      marker: false,
      content: '',
    }
    prompts.push(synthesized)
    byId.set(identifier, synthesized)
  }

  let groups
  if (rawGroups.length) {
    groups = rawGroups.map((rawGroup) => {
      const order = []
      const seen = new Set()
      for (const item of Array.isArray(rawGroup.order) ? rawGroup.order : []) {
        if (!isPlainObject(item)) continue
        const identifier = String(item.identifier ?? item.id ?? '').trim()
        if (!identifier || seen.has(identifier)) continue
        seen.add(identifier)
        ensurePromptFromOrder(identifier)
        order.push({ ...deepClone(item), identifier, enabled: item.enabled !== false })
      }
      for (const prompt of prompts) {
        if (!seen.has(prompt.identifier)) {
          order.push({ identifier: prompt.identifier, enabled: false })
          seen.add(prompt.identifier)
        }
      }
      return {
        ...deepClone(rawGroup),
        character_id: rawGroup.character_id ?? rawGroup.characterId ?? GLOBAL_PROMPT_GROUP_ID,
        order,
      }
    })
  } else if (prompts.length) {
    const order = []
    const seen = new Set()
    for (const item of DEFAULT_PROMPT_ORDER) {
      if (!byId.has(item.identifier)) continue
      order.push({ ...item })
      seen.add(item.identifier)
    }
    for (const prompt of prompts) {
      if (!seen.has(prompt.identifier)) order.push({ identifier: prompt.identifier, enabled: true })
    }
    groups = [{ character_id: GLOBAL_PROMPT_GROUP_ID, order }]
  } else {
    groups = [{ character_id: GLOBAL_PROMPT_GROUP_ID, order: [] }]
  }

  return { prompts, groups }
}

/* ------------------------------------------------------------------ */
/* 预设 ↔ 编辑器状态                                                   */
/* ------------------------------------------------------------------ */

const setPromptContentIfProvided = (prompts, identifier, value) => {
  if (typeof value !== 'string' || !value.trim()) return
  const prompt = prompts.find((item) => item.identifier === identifier)
  if (prompt && !SLOT_FILL_HINTS[identifier]) prompt.content = value
}

/** 从已有预设创建编辑器状态；新建时使用 SillyTavern 默认参数与默认提示词 */
export function editorStateFromPreset(preset, mode = 'edit') {
  const isEdit = mode === 'edit' && isPlainObject(preset)
  const normalized = normalizePromptState(isEdit ? preset.prompts : null, isEdit ? preset.prompt_order : null, {
    defaultsIfEmpty: true,
  })

  if (isEdit) {
    // 后端 PromptAssemblyService 对 main / jailbreak / impersonate 槽位会读取顶层字段，
    // 打开编辑器时以顶层字段为准，避免界面上改了主提示词但运行时仍走旧值。
    setPromptContentIfProvided(normalized.prompts, 'main', preset.system_prompt)
    setPromptContentIfProvided(normalized.prompts, 'jailbreak', preset.post_history_instructions)
    setPromptContentIfProvided(normalized.prompts, 'impersonate', preset.impersonation_prompt)
  }

  const split = isEdit ? splitStructuredParameters(preset.parameters) : { structured: {}, advanced: {} }
  if (!isEdit) {
    for (const descriptor of ALL_STRUCTURED_PARAMS) split.structured[descriptor.key] = descriptor.default
  }

  const hasImpersonatePrompt = normalized.prompts.some((prompt) => prompt.identifier === 'impersonate')

  return {
    name: isEdit ? String(preset.name ?? '') : '',
    description: isEdit ? String(preset.description ?? '') : '',
    api_connection_id:
      isEdit && preset.api_connection_id !== null && preset.api_connection_id !== undefined
        ? String(preset.api_connection_id)
        : '',
    is_default: isEdit ? Boolean(preset.is_default) : false,
    is_public: isEdit ? Boolean(preset.is_public) : false,
    structured: split.structured,
    advancedText: Object.keys(split.advanced).length ? JSON.stringify(split.advanced, null, 2) : '',
    prompts: normalized.prompts,
    groups: normalized.groups,
    impersonation_prompt: isEdit && !hasImpersonatePrompt ? String(preset.impersonation_prompt ?? '') : '',
    continue_postfix: isEdit ? String(preset.continue_postfix ?? '') : '',
  }
}

/** 把编辑器状态组装为 POST / PATCH 载荷；返回 { payload, errors } */
export function buildPresetPayload(state) {
  const errors = {}
  const name = String(state.name ?? '').trim()
  const description = String(state.description ?? '').trim()
  const continuePostfix = String(state.continue_postfix ?? '').trim()

  if (!name) errors.name = '请填写预设名称'
  else if (name.length > 191) errors.name = '预设名称不能超过 191 个字符'
  if (description.length > 512) errors.description = '描述不能超过 512 个字符'
  if (continuePostfix.length > 512) errors.continue_postfix = '续写后缀不能超过 512 个字符'

  // 结构化参数
  const structured = {}
  for (const descriptor of ALL_STRUCTURED_PARAMS) {
    if (!Object.prototype.hasOwnProperty.call(state.structured || {}, descriptor.key)) continue
    const value = state.structured[descriptor.key]
    if (BEHAVIOR_FLAGS.includes(descriptor)) {
      structured[descriptor.key] = Boolean(value)
      continue
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) continue
    structured[descriptor.key] = value
  }

  // 高级参数（JSON）
  let advanced = {}
  const advancedText = String(state.advancedText ?? '').trim()
  if (advancedText) {
    try {
      const parsed = JSON.parse(advancedText)
      if (!isPlainObject(parsed)) {
        errors.advanced = '扩展参数必须是 JSON 对象，例如 { "chat_completion_source": "custom" }'
      } else {
        advanced = parsed
        const conflicts = Object.keys(parsed).filter((key) => PARAM_BY_KEY.has(key))
        if (conflicts.length) {
          errors.advanced = `扩展参数里包含已在上方管理的字段：${conflicts.join('、')}。请在上方结构化控件中修改，避免同一项出现两个值。`
        }
      }
    } catch (parseError) {
      errors.advanced = `扩展参数 JSON 格式不正确：${parseError.message}`
    }
  }

  const prompts = (state.prompts || []).map((prompt) => ({ ...deepClone(prompt) }))
  const promptById = new Map(prompts.map((prompt) => [prompt.identifier, prompt]))
  for (const prompt of prompts) {
    if (!prompt.identifier) errors.prompts = '存在缺少 identifier 的提示词'
    if (!prompt.name) prompt.name = prompt.identifier
    if (!['system', 'user', 'assistant'].includes(prompt.role)) prompt.role = 'system'
  }

  const prompt_order = (state.groups || []).map((group) => {
    const seen = new Set()
    const order = []
    for (const item of Array.isArray(group.order) ? group.order : []) {
      const identifier = String(item.identifier ?? '')
      if (!identifier || seen.has(identifier) || !promptById.has(identifier)) continue
      seen.add(identifier)
      order.push({ ...deepClone(item), identifier, enabled: item.enabled !== false })
    }
    return {
      ...deepClone(group),
      character_id: group.character_id ?? GLOBAL_PROMPT_GROUP_ID,
      order,
    }
  })
  if (!prompt_order.length) prompt_order.push({ character_id: GLOBAL_PROMPT_GROUP_ID, order: [] })

  // 顶层字段与提示词管理同步：PromptAssemblyService 对 main / jailbreak / impersonate
  // 会优先读取这些列（角色卡字段优先覆盖），因此保存时必须回写，保证所见即所用。
  const mainPrompt = promptById.get('main')
  const jailbreakPrompt = promptById.get('jailbreak')
  const impersonatePrompt = promptById.get('impersonate')
  const textOrNull = (value) => (String(value ?? '').trim() ? String(value) : null)

  const mergedParameters = { ...advanced, ...structured }
  const payload = {
    name,
    description: description || null,
    api_connection_id: state.api_connection_id === '' || state.api_connection_id == null ? null : Number(state.api_connection_id),
    parameters: Object.keys(mergedParameters).length ? mergedParameters : null,
    prompts,
    prompt_order,
    system_prompt: mainPrompt ? textOrNull(mainPrompt.content) : null,
    post_history_instructions: jailbreakPrompt ? textOrNull(jailbreakPrompt.content) : null,
    impersonation_prompt: impersonatePrompt ? textOrNull(impersonatePrompt.content) : textOrNull(state.impersonation_prompt),
    continue_postfix: continuePostfix || null,
    is_default: Boolean(state.is_default),
    is_public: Boolean(state.is_public),
  }

  return { payload, errors, hasErrors: Object.keys(errors).length > 0 }
}

/* ------------------------------------------------------------------ */
/* 列表摘要                                                           */
/* ------------------------------------------------------------------ */

/**
 * 选取实际生效的顺序组：ST 全局 #100001 → 旧版全局 #100000 → 第一组。
 * 与后端 PromptAssemblyService 的回退顺序保持一致。
 */
export const activeOrderGroup = (groups) => {
  const list = Array.isArray(groups) ? groups : []
  return (
    list.find((group) => String(group.character_id) === String(ST_GLOBAL_PROMPT_GROUP_ID)) ||
    list.find((group) => String(group.character_id) === String(GLOBAL_PROMPT_GROUP_ID)) ||
    list[0] ||
    null
  )
}

/** 列表页摘要：提示词启用数量、采样参数数量 */
export function summarizePreset(preset) {
  const groups = Array.isArray(preset?.prompt_order) ? preset.prompt_order.filter(isPlainObject) : []
  const group = activeOrderGroup(groups)
  const order = Array.isArray(group?.order) ? group.order.filter(isPlainObject) : []
  const enabled = order.filter((item) => item.enabled !== false).length
  const prompts = Array.isArray(preset?.prompts) ? preset.prompts : []
  const parameters = isPlainObject(preset?.parameters) ? preset.parameters : {}
  const temperature = parameters.temperature ?? parameters.temp_openai
  const hasTemperature = temperature !== undefined && temperature !== null && Number.isFinite(Number(temperature))

  return {
    total: order.length || prompts.length,
    enabled: order.length ? enabled : prompts.filter((prompt) => prompt?.enabled !== false).length,
    groupCount: groups.length,
    parameterCount: Object.keys(parameters).length,
    temperature: hasTemperature ? Number(temperature) : null,
  }
}

/** 组标签 */
export const groupLabel = (group, index) => {
  if (!group) return `顺序组 ${index + 1}`
  const id = group.character_id
  if (String(id) === String(ST_GLOBAL_PROMPT_GROUP_ID)) return '全局默认顺序 (#100001)'
  if (String(id) === String(GLOBAL_PROMPT_GROUP_ID)) return '全局默认顺序 (#100000)'
  return `角色专属顺序 (#${id ?? '未知'})`
}

export { newPromptIdentifier }
