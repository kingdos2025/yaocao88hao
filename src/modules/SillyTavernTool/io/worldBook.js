import { downloadJson, fileBaseName, safeFileName } from './download'

export const WORLDBOOK_FILE_ACCEPT = '.json,application/json'

const MAX_ENTRIES = 2000

export const WORLDBOOK_FORMAT_LABELS = {
  world_info: 'SillyTavern 世界书（World Info）',
  character_book: '角色卡内嵌世界书（character_book）',
  risu: 'Risu Lorebook',
  novel: 'NovelAI Lorebook',
  agnai: 'Agnai Memory Book',
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

export function detectWorldBookFormat(decoded) {
  if (decoded?.kind === 'memory' && decoded.entries) return 'agnai'
  if (decoded?.type === 'risu' && Array.isArray(decoded.data)) return 'risu'
  if (decoded && typeof decoded === 'object' && 'lorebookVersion' in decoded) return 'novel'

  const entries = decoded?.entries
  if (!entries || typeof entries !== 'object') return 'world_info'

  let sample = null
  if (Array.isArray(entries)) {
    sample = entries.find((entry) => isObject(entry)) || null
  } else {
    const firstKey = Object.keys(entries)[0]
    sample = firstKey !== undefined && isObject(entries[firstKey]) ? entries[firstKey] : null
  }
  if (!sample) return 'world_info'
  if ('key' in sample || 'keysecondary' in sample) return 'world_info'
  if ('keys' in sample || 'secondary_keys' in sample) return 'character_book'
  if (sample.position === 'before_char' || sample.position === 'after_char') return 'character_book'
  return 'world_info'
}

/* ----------------------------- 规范化（镜像后端映射） ----------------------------- */

function stringList(value) {
  if (typeof value === 'string') return splitLegacyKeys(value)
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    if (typeof item === 'string' || typeof item === 'number') {
      const text = String(item).trim()
      if (text) out.push(text)
    }
  }
  return [...new Set(out)]
}

function splitLegacyKeys(value) {
  if (typeof value !== 'string') return []
  return [...new Set(value.split(/\s*[,，]\s*/).map((s) => s.trim()).filter(Boolean))]
}

function toBool(value) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase())
  return Boolean(value)
}

function toInt(value, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(num)))
}

function roleString(role) {
  if (role === null || role === undefined || role === '') return null
  if (typeof role === 'number' || /^\d+$/.test(String(role))) {
    return { 0: 'system', 1: 'user', 2: 'assistant' }[Number(role)] || 'system'
  }
  const normalized = String(role).trim().toLowerCase()
  return ['system', 'user', 'assistant'].includes(normalized) ? normalized : null
}

function mapPosition(position, extensions) {
  let value = position
  if (typeof value === 'string') {
    const lower = value.toLowerCase()
    if (lower === 'before_char' || lower === 'before') value = 0
    else if (lower === 'after_char' || lower === 'after') value = 1
    else value = Number.isFinite(Number(value)) ? Number(value) : 0
  }
  if (extensions && Number.isFinite(Number(extensions.position))) value = Number(extensions.position)
  return toInt(value, 0, 0, 7)
}

function normalizeEntry(entry, format, fallbackUid, keyUid = null) {
  const ext = isObject(entry.extensions) ? entry.extensions : {}
  const pick = (names, fallback = undefined) => {
    for (const name of names) {
      if (Object.prototype.hasOwnProperty.call(entry, name) && entry[name] !== null && entry[name] !== undefined) {
        return entry[name]
      }
    }
    for (const name of names) {
      if (Object.prototype.hasOwnProperty.call(ext, name) && ext[name] !== null && ext[name] !== undefined) {
        return ext[name]
      }
    }
    return fallback
  }
  const nullableInt = (value) => {
    if (value === null || value === undefined || value === '') return null
    const num = Number(value)
    return Number.isFinite(num) ? Math.max(0, Math.trunc(num)) : null
  }
  const nullableBool = (value) => {
    if (value === null || value === undefined || value === '') return null
    return toBool(value)
  }

  const uidRaw = pick(['uid'], keyUid ?? fallbackUid)
  const uid = Number.isFinite(Number(uidRaw)) ? Math.max(0, Math.trunc(Number(uidRaw))) : fallbackUid
  const comment = String(pick(['comment', 'name', 'memo'], '') ?? '').trim()
  const enabled = pick(['enabled'], null)
  const disableRaw = pick(['disable'], null)
  const delayRaw = pick(['delayUntilRecursion', 'delay_until_recursion'], false)
  const group = pick(['group', 'group_name'], '')

  return {
    uid,
    content: String(entry.content ?? ''),
    comment: comment.slice(0, 191),
    keys: stringList(pick(['key', 'keys'], [])),
    keysecondary: stringList(pick(['keysecondary', 'secondary_keys', 'secondaryKeys'], [])),
    constant: toBool(pick(['constant'], false)),
    selective: toBool(pick(['selective'], format === 'character_book' ? false : true)),
    sort_order: toInt(pick(['order', 'insertion_order', 'sort_order'], 100), 100, 0, 4294967295),
    position: mapPosition(pick(['position'], 0), format === 'character_book' ? ext : null),
    disable: disableRaw !== null && disableRaw !== undefined ? toBool(disableRaw) : enabled !== null && enabled !== undefined ? !toBool(enabled) : false,
    display_index: toInt(pick(['displayIndex', 'display_index'], fallbackUid), fallbackUid, 0, 4294967295),
    add_memo: toBool(pick(['addMemo', 'add_memo'], comment !== '')),
    group_name: String(group ?? '').trim() ? String(group).trim().slice(0, 191) : null,
    group_override: toBool(pick(['groupOverride', 'group_override'], false)),
    group_weight: toInt(pick(['groupWeight', 'group_weight'], 100), 100, 0, 4294967295),
    sticky: toInt(pick(['sticky'], 0), 0, 0, 4294967295),
    cooldown: toInt(pick(['cooldown'], 0), 0, 0, 4294967295),
    delay: toInt(pick(['delay'], 0), 0, 0, 4294967295),
    probability: toInt(pick(['probability'], 100), 100, 0, 10000),
    use_probability: toBool(pick(['useProbability', 'use_probability'], true)),
    depth: toInt(pick(['depth'], 4), 4, 0, 10000),
    role: roleString(pick(['role'], null)),
    vectorized: toBool(pick(['vectorized'], false)),
    exclude_recursion: toBool(pick(['excludeRecursion', 'exclude_recursion'], false)),
    prevent_recursion: toBool(pick(['preventRecursion', 'prevent_recursion'], false)),
    delay_until_recursion: typeof delayRaw === 'number' || /^\d+$/.test(String(delayRaw)) ? Number(delayRaw) > 0 : toBool(delayRaw),
    scan_depth: nullableInt(pick(['scanDepth', 'scan_depth'], null)),
    case_sensitive: nullableBool(pick(['caseSensitive', 'case_sensitive'], null)),
    match_whole_words: nullableBool(pick(['matchWholeWords', 'match_whole_words'], null)),
    use_group_scoring: nullableBool(pick(['useGroupScoring', 'use_group_scoring'], null)),
    automation_id: String(pick(['automationId', 'automation_id'], '') ?? '').trim().slice(0, 191) || null,
  }
}

function convertRisuEntry(entry, fallbackUid, index) {
  const probability = Number(entry.activationPercent)
  return normalizeEntry(
    {
      uid: fallbackUid,
      key: splitLegacyKeys(String(entry.key ?? '')),
      keysecondary: splitLegacyKeys(String(entry.secondkey ?? '')),
      comment: entry.comment ?? '',
      content: entry.content ?? '',
      constant: toBool(entry.alwaysActive),
      selective: toBool(entry.selective),
      order: entry.insertorder ?? 100,
      position: 0,
      disable: false,
      addMemo: true,
      displayIndex: index,
      probability: Number.isFinite(probability) ? probability : 100,
      useProbability: true,
    },
    'world_info',
    fallbackUid,
  )
}

function convertNovelEntry(entry, fallbackUid, index) {
  const displayName = String(entry.displayName ?? '').trim()
  return normalizeEntry(
    {
      uid: fallbackUid,
      keys: stringList(entry.keys ?? []),
      keysecondary: [],
      comment: displayName,
      content: entry.text ?? '',
      constant: false,
      selective: false,
      order: entry.contextConfig?.budgetPriority ?? 0,
      position: 0,
      disable: !toBool(entry.enabled ?? true),
      addMemo: displayName !== '',
      displayIndex: index,
      probability: 100,
      useProbability: true,
    },
    'world_info',
    fallbackUid,
  )
}

function convertAgnaiEntry(entry, fallbackUid, index) {
  const name = String(entry.name ?? '').trim()
  return normalizeEntry(
    {
      uid: fallbackUid,
      keys: stringList(entry.keywords ?? []),
      keysecondary: [],
      comment: name,
      content: entry.entry ?? '',
      constant: false,
      selective: false,
      order: entry.weight ?? 100,
      position: 0,
      disable: !toBool(entry.enabled ?? true),
      addMemo: name !== '',
      displayIndex: index,
      probability: 100,
      useProbability: true,
    },
    'world_info',
    fallbackUid,
  )
}

function uniqueUids(entries) {
  const used = new Set()
  let next = 0
  return entries.map((entry) => {
    let uid = entry.uid
    if (uid < 0 || used.has(uid)) {
      while (used.has(next)) next += 1
      uid = next
    }
    used.add(uid)
    return { ...entry, uid }
  })
}

/**
 * 解析世界书结构（镜像后端 WorldBookImportService::parse 的字段映射），用于预览与统计。
 */
export function parseWorldBookData(input, fallbackName = '') {
  let decoded = input
  if (isObject(decoded?.character_book)) decoded = decoded.character_book
  else if (isObject(decoded?.data?.character_book)) decoded = decoded.data.character_book

  if (!isObject(decoded)) {
    throw new Error('世界书文件内容不是有效的 JSON 对象')
  }

  const format = detectWorldBookFormat(decoded)
  if (format !== 'risu' && !isObject(decoded.entries) && !Array.isArray(decoded.entries)) {
    throw new Error('未找到世界书条目（entries），请确认是 SillyTavern 导出的世界书 JSON')
  }

  let entries = []
  if (format === 'world_info') {
    const raw = decoded.entries
    for (const [key, entry] of Object.entries(raw)) {
      if (!isObject(entry)) continue
      const keyUid = /^\d+$/.test(key) ? Number(key) : null
      entries.push(normalizeEntry(entry, format, entries.length, keyUid))
    }
  } else if (format === 'character_book') {
    const raw = Array.isArray(decoded.entries) ? decoded.entries : Object.values(decoded.entries)
    for (const entry of raw.filter(isObject)) {
      entries.push(normalizeEntry(entry, format, entries.length, null))
    }
  } else if (format === 'risu') {
    for (const [index, entry] of (decoded.data || []).filter(isObject).entries()) {
      entries.push(convertRisuEntry(entry, entries.length, index))
    }
  } else if (format === 'novel') {
    const raw = Array.isArray(decoded.entries) ? decoded.entries : Object.values(decoded.entries)
    for (const [index, entry] of raw.filter(isObject).entries()) {
      entries.push(convertNovelEntry(entry, entries.length, index))
    }
  } else if (format === 'agnai') {
    const raw = Array.isArray(decoded.entries) ? decoded.entries : Object.values(decoded.entries)
    for (const [index, entry] of raw.filter(isObject).entries()) {
      entries.push(convertAgnaiEntry(entry, entries.length, index))
    }
  }

  if (entries.length > MAX_ENTRIES) {
    throw new Error(`世界书条目过多（${entries.length} 条，最多 ${MAX_ENTRIES} 条），请拆分后分批导入`)
  }
  entries = uniqueUids(entries)

  const rawName = typeof decoded.name === 'string' ? decoded.name.trim() : ''
  const name = (rawName || String(fallbackName || '').trim() || '导入的世界书').slice(0, 191)
  const description = typeof decoded.description === 'string' && decoded.description.trim() ? decoded.description.trim() : null

  const settings = { ...decoded }
  delete settings.entries
  delete settings.name
  delete settings.description
  delete settings.originalData

  return {
    format,
    formatLabel: WORLDBOOK_FORMAT_LABELS[format] || format,
    name,
    description,
    settings,
    entries,
  }
}

export async function parseWorldBookFile(file) {
  if (!file) throw new Error('请选择世界书文件')
  if (file.size > 20 * 1024 * 1024) throw new Error('文件过大（最大 20 MB）')
  let text = await file.text()
  text = text.replace(/^\uFEFF/, '')
  let decoded
  try {
    decoded = JSON.parse(text)
  } catch {
    throw new Error('无法解析世界书 JSON，请确认文件是有效的 SillyTavern 世界书导出文件')
  }

  const parsed = parseWorldBookData(decoded, fileBaseName(file.name))
  const disabled = parsed.entries.filter((entry) => entry.disable).length
  const constant = parsed.entries.filter((entry) => entry.constant && !entry.disable).length
  const totalKeys = parsed.entries.reduce((sum, entry) => sum + entry.keys.length, 0)
  const samples = parsed.entries.slice(0, 6).map((entry) => {
    const flat = entry.content.replace(/\s+/g, ' ').trim()
    return {
      uid: entry.uid,
      title: entry.comment || entry.keys[0] || `条目 #${entry.uid}`,
      keys: entry.keys,
      preview: flat.slice(0, 80) + (flat.length > 80 ? '…' : ''),
      disabled: entry.disable,
      constant: entry.constant,
    }
  })

  return {
    kind: 'worldbook',
    file,
    raw: decoded,
    rawText: text,
    parsed,
    summary: {
      name: parsed.name,
      description: parsed.description,
      format: parsed.format,
      formatLabel: parsed.formatLabel,
      entryCount: parsed.entries.length,
      disabledCount: disabled,
      constantCount: constant,
      keywordCount: parsed.entries.filter((entry) => !entry.constant && entry.keys.length > 0).length,
      totalKeys,
      samples,
      warnings:
        disabled > 0
          ? [`包含 ${disabled} 条已停用条目（disable）——导入后会保留停用状态，可在条目中重新启用。`]
          : [],
    },
  }
}

/* ----------------------------- 导出 ----------------------------- */

function roleToNumber(role) {
  if (typeof role === 'number') return role
  return { system: 0, user: 1, assistant: 2 }[String(role || '').toLowerCase()] ?? 0
}

function numberOr(value, fallback) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

/** 后端世界书 + 条目 → SillyTavern World Info 导出 JSON */
export function buildSillyTavernWorldBook(book, entries = []) {
  const settings = isObject(book?.settings) ? book.settings : {}
  const out = {
    ...settings,
    name: book?.name || '',
    description: book?.description || '',
    entries: {},
  }

  entries.forEach((entry, index) => {
    const uid = Number.isFinite(Number(entry.uid)) ? Number(entry.uid) : index
    out.entries[String(uid)] = {
      uid,
      key: Array.isArray(entry.keys) ? entry.keys : [],
      keysecondary: Array.isArray(entry.keysecondary) ? entry.keysecondary : [],
      comment: entry.comment || '',
      content: entry.content || '',
      constant: Boolean(entry.constant),
      vectorized: Boolean(entry.vectorized),
      selective: Boolean(entry.selective),
      selectiveLogic: 0,
      addMemo: Boolean(entry.add_memo),
      order: numberOr(entry.sort_order, 100),
      position: numberOr(entry.position, 0),
      disable: Boolean(entry.disable),
      excludeRecursion: Boolean(entry.exclude_recursion),
      preventRecursion: Boolean(entry.prevent_recursion),
      delayUntilRecursion: Boolean(entry.delay_until_recursion),
      probability: numberOr(entry.probability, 100),
      useProbability: entry.use_probability === undefined ? true : Boolean(entry.use_probability),
      depth: numberOr(entry.depth, 4),
      group: entry.group_name || '',
      groupOverride: Boolean(entry.group_override),
      groupWeight: numberOr(entry.group_weight, 100),
      scanDepth: entry.scan_depth ?? null,
      caseSensitive: entry.case_sensitive ?? null,
      matchWholeWords: entry.match_whole_words ?? null,
      useGroupScoring: entry.use_group_scoring ?? null,
      automationId: entry.automation_id || '',
      role: roleToNumber(entry.role),
      sticky: entry.sticky ?? null,
      cooldown: entry.cooldown ?? null,
      delay: entry.delay ?? null,
      displayIndex: numberOr(entry.display_index, uid),
    }
  })

  return out
}

/** 后端世界书 + 条目 → Chara Card 的 character_book 结构（导出角色卡时内嵌） */
export function buildCharacterBook(book, entries = []) {
  const settings = isObject(book?.settings) ? book.settings : {}
  const bookExtensions = isObject(settings.extensions) ? settings.extensions : {}

  const out = {
    name: book?.name || '',
    description: book?.description || '',
    extensions: bookExtensions,
    entries: entries.map((entry, index) => {
      const uid = Number.isFinite(Number(entry.uid)) ? Number(entry.uid) : index
      const position = numberOr(entry.position, 0)
      return {
        id: uid,
        keys: Array.isArray(entry.keys) ? entry.keys : [],
        secondary_keys: Array.isArray(entry.keysecondary) ? entry.keysecondary : [],
        comment: entry.comment || '',
        content: entry.content || '',
        constant: Boolean(entry.constant),
        selective: Boolean(entry.selective),
        insertion_order: numberOr(entry.sort_order, 100),
        enabled: !entry.disable,
        position: position <= 1 ? (position === 0 ? 'before_char' : 'after_char') : 'after_char',
        use_regex: true,
        extensions: {
          position,
          exclude_recursion: Boolean(entry.exclude_recursion),
          prevent_recursion: Boolean(entry.prevent_recursion),
          delay_until_recursion: Boolean(entry.delay_until_recursion),
          probability: numberOr(entry.probability, 100),
          useProbability: entry.use_probability === undefined ? true : Boolean(entry.use_probability),
          depth: numberOr(entry.depth, 4),
          selectiveLogic: 0,
          group: entry.group_name || '',
          group_override: Boolean(entry.group_override),
          group_weight: numberOr(entry.group_weight, 100),
          scan_depth: entry.scan_depth ?? null,
          case_sensitive: entry.case_sensitive ?? null,
          match_whole_words: entry.match_whole_words ?? null,
          use_group_scoring: entry.use_group_scoring ?? null,
          automation_id: entry.automation_id || '',
          role: roleToNumber(entry.role),
          vectorized: Boolean(entry.vectorized),
          sticky: entry.sticky ?? null,
          cooldown: entry.cooldown ?? null,
          delay: entry.delay ?? null,
          display_index: numberOr(entry.display_index, uid),
        },
      }
    }),
  }

  if (settings.scan_depth !== undefined) out.scan_depth = settings.scan_depth
  if (settings.token_budget !== undefined) out.token_budget = settings.token_budget
  if (settings.recursive_scanning !== undefined) out.recursive_scanning = settings.recursive_scanning

  return out
}

/** 导出世界书为 SillyTavern 兼容的 World Info JSON 文件 */
export function exportWorldBook(book, entries = []) {
  const data = buildSillyTavernWorldBook(book, entries)
  const filename = `${safeFileName(book?.name, `worldbook-${book?.id ?? 'export'}`)}.json`
  downloadJson(filename, data)
  return { filename, entries: entries.length }
}
