/**
 * 把任意 MVU 变量树整理成可读的角色档案结构。
 *
 * 目标不是把 JSON 字段原样列出来，而是按阅读语义分到：
 * 档案 / 身体 / 状态 / 记录 / 羁绊 / 世界 六个标签页，
 * 同时兼容两种常见形态：
 * - 战斗卡：主角.基本信息 / 核心状态 / 战斗临时 / 生理状态 / 世界 / 进程；
 * - 档案卡：主角.核心人设 / 社会影响 / 魔法契约 / 相貌与身材 / 私密特征。
 */

const HIDDEN_KEY = /^[_$]/
const TECHNICAL_KEY = /创建完毕|解析完成|初始化|已加载|加载完成|已创建|创建完成|锁定|就绪|ready|initialized|created|prepared/i

export const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
export const isPrimitive = (value) => value === null || value === undefined || ['string', 'number', 'boolean'].includes(typeof value)
export const safeEntries = (value) => (isObject(value) ? Object.entries(value).filter(([key]) => !HIDDEN_KEY.test(key) && !TECHNICAL_KEY.test(key)) : [])
export const firstDefined = (...values) => values.find((value) => value !== undefined && value !== null && value !== '')

export function clip(text, max = 160) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (!value) return '—'
  return value.length > max ? `${value.slice(0, max - 2)}…` : value
}

export function compactValue(value, max = 120) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—'
  if (typeof value === 'string') return clip(value, max)
  if (Array.isArray(value)) {
    if (!value.length) return '—'
    if (value.every(isPrimitive)) return clip(value.map((item) => compactValue(item, 40)).join(' · '), max)
    return `${value.length} 项`
  }
  if (isObject(value)) {
    const entries = safeEntries(value)
    if (!entries.length) return '—'
    const current = value['当前'] ?? value.current
    const maximum = value['最大'] ?? value.max
    if (current !== undefined || maximum !== undefined) {
      return maximum !== undefined
        ? `${compactValue(current, 40)} / ${compactValue(maximum, 40)}`
        : compactValue(current, max)
    }
    const preferred = ['名称', '姓名', '内容', '描述', '关系', '状态']
    for (const key of preferred) {
      if (value[key] !== undefined && isPrimitive(value[key])) return clip(value[key], max)
    }
    return clip(entries.slice(0, 3).map(([key, item]) => `${key} ${compactValue(item, 40)}`).join(' · '), max)
  }
  return clip(value, max)
}

function clean(value, options = {}) {
  if (Array.isArray(value)) return value.map((item) => clean(item, options))
  if (!isObject(value)) return value
  const result = {}
  for (const [key, item] of Object.entries(value)) {
    if (HIDDEN_KEY.test(key)) continue
    if (options.dropTechnical && TECHNICAL_KEY.test(key)) continue
    if (options.dropKeys && options.dropKeys.some((pattern) => pattern.test(key))) continue
    result[key] = clean(item, options)
  }
  return result
}

function hasUsefulContent(value) {
  if (value === null || value === undefined) return false
  if (Array.isArray(value)) return value.length > 0
  if (isObject(value)) return safeEntries(clean(value, { dropTechnical: true })).length > 0
  return String(value).trim() !== ''
}

function findActorKey(state) {
  if (!isObject(state)) return null
  for (const preferred of ['主角', '角色', '人物', '我']) {
    if (isObject(state[preferred])) return preferred
  }
  for (const [key, value] of Object.entries(state)) {
    if (HIDDEN_KEY.test(key) || !isObject(value)) continue
    if (['基本信息', '核心状态', '核心人设', '社会影响', '魔法契约', '相貌与身材', '私密特征'].some((field) => isObject(value[field]))) {
      return key
    }
  }
  return null
}

function classifyActorKey(key) {
  if (/相貌|外貌|外观|身材|身体|服装|部位|私密|敏感|体液|健康|伤势|体态|皮肤|脸型|五官|发型|眼睛|乳房|乳首|阴唇|子宫|受孕|肌肉|改造|持有物|生理/.test(key)) {
    return 'body'
  }
  if (/记录|日志|事件|经历|任务|记忆|统计|生涯|遭遇|性癖|子嗣|成就|历史/.test(key)) {
    return 'records'
  }
  if (/关系|羁绊|人际|人物/.test(key)) {
    return 'relations'
  }
  if (/世界|地点|关卡|地图|场景/.test(key)) {
    return 'world'
  }
  if (/核心状态|战斗|状态|属性|进程|系统|人格/.test(key)) {
    return 'status'
  }
  return 'profile'
}

function classifyTopLevelKey(key) {
  if (/^(进程|系统状态|当前阶段|回合|战斗|状态)/.test(key)) return 'status'
  if (/世界|地点|关卡|地图|场景|势力|规则/.test(key)) return 'world'
  if (/关系|羁绊|人物|人际/.test(key)) return 'relations'
  if (/记录|日志|事件|经历|任务|记忆|统计|成就|历史|剧情|线索/.test(key)) return 'records'
  if (/身体|生理|健康|伤势|服装|外貌|器官|敏感/.test(key)) return 'body'
  return 'profile'
}

function sectionTitle(key) {
  const titles = {
    基本信息: '核心人设',
    基本资料: '核心人设',
    核心人设: '核心人设',
    核心状态: '核心状态',
    战斗临时: '战斗状态',
    生理状态: '生理状态',
    世界: '世界情报档案',
    世界情报档案: '世界情报档案',
    进程: '当前进程',
    系统状态: '系统状态',
    社会影响: '社会影响',
    魔法契约: '魔法契约',
    相貌与身材: '相貌与身材',
    外貌: '相貌与身材',
    外观: '相貌与身材',
    私密特征: '私密特征',
  }
  return titles[key] || key.replace(/^当前/, '')
}

function findGroup(actor, patterns) {
  for (const [key, value] of safeEntries(actor)) {
    if (isObject(value) && patterns.some((pattern) => pattern.test(key))) return value
  }
  return {}
}

function quickStatsFrom(core, basic, world) {
  const items = []
  const add = (label, value) => {
    if (value === null || value === undefined || value === '') return
    const text = compactValue(value, 32)
    if (!text || text === '—') return
    items.push({ label, value: text, text: `${label} ${text}` })
  }

  for (const [key, value] of safeEntries(core)) add(key, value)
  for (const [key, value] of safeEntries(basic)) {
    if (/年龄|基础强度|等级|身高|体脂|三围/.test(key)) add(key, value)
  }
  for (const [key, value] of safeEntries(world)) {
    if (/威胁|等级|强度/.test(key) && isPrimitive(value)) add(key, value)
  }

  const scoreFor = (label) => {
    if (/魔力|净化|生命|体力|理智|同步率/.test(label)) return 0
    if (/姿态|变身|好感|等级|威胁|强度|力量|年龄/.test(label)) return 1
    return 2
  }
  return items
    .map((item, index) => ({ ...item, order: index, score: scoreFor(item.label) }))
    .sort((left, right) => left.score - right.score || left.order - right.order)
    .slice(0, 3)
}

export function buildMvuDossier(mvu, characterName = '') {
  const state = isObject(mvu?.state_after) ? clean(mvu.state_after) : {}
  const actorKey = findActorKey(state)
  const actor = actorKey ? state[actorKey] : {}
  const basic = findGroup(actor, [/^基本信息$/, /^基本资料$/, /^核心人设$/, /^人设$/])
  const core = findGroup(actor, [/^核心状态$/, /^状态$/, /^人格状态$/])
  const world = isObject(state['世界']) ? state['世界'] : {}
  const processInfo = isObject(state['进程']) ? state['进程'] : {}
  const systemInfo = isObject(state['系统状态']) ? state['系统状态'] : {}

  const name = clip(firstDefined(
    basic['姓名'], basic['名字'], basic['名称'],
    actor['姓名'], actor['名字'],
    characterName,
    '角色',
  ), 30)
  const alias = clip(firstDefined(
    basic['魔法少女名'], basic['别名'], basic['称号'], basic['代号'], actor['魔法少女名'], actor['别名'],
  ), 26)
  const stage = clip(firstDefined(processInfo['阶段'], systemInfo['阶段'], state['阶段'], actor['核心状态']?.['阶段'], '状态已同步'), 24)

  const buckets = {
    profile: [],
    body: [],
    status: [],
    records: [],
    relations: [],
    world: [],
  }
  const addSection = (bucket, key, title, value, force = false) => {
    if (!force && !hasUsefulContent(value)) return
    buckets[bucket].push({ id: `${bucket}:${key}`, key, title, value })
  }

  for (const [key, rawValue] of safeEntries(actor)) {
    let value = clean(rawValue)
    if (/^(基本信息|基本资料|核心人设)$/.test(key)) {
      // 姓名已在面板摘要显示；其余字段保留，避免同一个名字出现两遍。
      value = clean(value, { dropKeys: [/^(姓名|名字)$/] })
    }
    const bucket = classifyActorKey(key)
    const forceShow = /^(性癖开发|遭遇名录|诞下子嗣|服装与部位|私密特征|社会影响|魔法契约|相貌与身材|生涯统计|改造与持有物|内部与体液)$/.test(key)
    addSection(bucket, key, sectionTitle(key), value, forceShow)
  }

  for (const [key, rawValue] of Object.entries(state)) {
    if (key === actorKey || HIDDEN_KEY.test(key)) continue
    if (key === '世界') {
      addSection('world', key, '世界情报档案', clean(rawValue))
      continue
    }
    if (key === '进程') {
      const value = clean(rawValue, { dropKeys: [/^阶段$/] })
      addSection('status', key, '当前进程', value)
      continue
    }
    if (key === '系统状态') {
      const value = clean(rawValue, { dropTechnical: true, dropKeys: [/^阶段$/] })
      addSection('status', key, '系统状态', value)
      continue
    }
    const bucket = classifyTopLevelKey(key)
    const forceShow = /^(性癖开发|遭遇名录|诞下子嗣)$/.test(key)
    addSection(bucket, key, key === '世界' ? '世界情报档案' : key, clean(rawValue, { dropTechnical: key === '系统状态' }), forceShow)
  }

  // 保持“档案 → 身体 → 状态 → 记录 → 羁绊 → 世界”的阅读顺序。
  const tabDefs = [
    { id: 'profile', label: '档案', icon: 'profile' },
    { id: 'body', label: '身体', icon: 'body' },
    { id: 'status', label: '状态', icon: 'status' },
    { id: 'records', label: '记录', icon: 'records' },
    { id: 'relations', label: '羁绊', icon: 'relations' },
    { id: 'world', label: '世界', icon: 'world' },
  ]
  const alwaysVisible = new Set(['profile', 'records', 'relations'])
  const tabs = tabDefs
    .filter((tab) => alwaysVisible.has(tab.id) || buckets[tab.id].length > 0)
    .map((tab) => ({ ...tab, sections: buckets[tab.id] }))

  return {
    state,
    actor,
    name,
    alias,
    stage,
    tabs,
    quickStats: quickStatsFrom(core, basic, world),
    patches: Array.isArray(mvu?.patches) ? mvu.patches : [],
    warnings: Array.isArray(mvu?.warnings) ? mvu.warnings.filter(Boolean) : [],
    display: isObject(mvu?.display) ? mvu.display : {},
    analysis: String(mvu?.analysis || '').trim(),
    patchesCount: Array.isArray(mvu?.patches) ? mvu.patches.length : 0,
  }
}
