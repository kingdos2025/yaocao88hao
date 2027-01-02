/**
 * 前端 MVU 显示层。
 *
 * - 历史消息来自旧后端时，正文里可能仍带 <UpdateVariable>，这里负责在显示前拆出；
 * - 流式输出时，变量更新块还没闭合也要立即隐藏，避免长段 JSON 闪现在故事气泡里；
 * - 后端新消息已自带 mvu（含 state_after 快照）时直接使用服务端状态，保证前后端一致。
 */

const BLOCK_SOURCE = '<UpdateVariable\\b[^>]*>([\\s\\S]*?)<\\/UpdateVariable\\s*>'
const ANALYSIS_SOURCE = '<Analysis\\b[^>]*>([\\s\\S]*?)<\\/Analysis\\s*>'
const PATCH_SOURCE = '<(json_?patch)\\b[^>]*>([\\s\\S]*?)<\\/\\1\\s*>'

const blockRegex = () => new RegExp(BLOCK_SOURCE, 'gi')
const analysisRegex = () => new RegExp(ANALYSIS_SOURCE, 'i')
const patchRegex = () => new RegExp(PATCH_SOURCE, 'i')

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function decodePatches(payload) {
  const trimmed = String(payload ?? '').trim()
  if (!trimmed) throw new Error('JSONPatch 块为空')
  const unfenced = trimmed
    .replace(/^```(?:json5?|jsonc)?[ \t]*\r?\n/i, '')
    .replace(/\r?\n?```[ \t]*$/i, '')
    .trim()

  const candidates = [unfenced]
  const first = unfenced.indexOf('[')
  const last = unfenced.lastIndexOf(']')
  if (first >= 0 && last > first) candidates.push(unfenced.slice(first, last + 1))

  let lastError = 'JSONPatch 必须是 JSON 数组'
  for (const candidate of candidates) {
    if (!candidate.trimStart().startsWith('[')) continue
    let decoded
    try {
      decoded = JSON.parse(candidate)
    } catch (error) {
      lastError = `JSON 解析失败：${error.message}`
      continue
    }
    if (!Array.isArray(decoded)) continue

    return decoded.map((operation, index) => {
      if (!isObject(operation)) throw new Error(`第 ${index + 1} 条操作不是对象`)
      if (typeof operation.op !== 'string' || !operation.op.trim()) {
        throw new Error(`第 ${index + 1} 条操作缺少 op`)
      }
      const op = operation.op.toLowerCase()
      const normalized = { ...operation, op }
      if (!normalized.path && ['move', 'copy'].includes(op) && typeof normalized.to === 'string') {
        normalized.path = normalized.to
      }
      if (typeof normalized.path !== 'string') throw new Error(`第 ${index + 1} 条操作缺少 path`)
      if (op === 'delta' && (typeof normalized.value !== 'number' || !Number.isFinite(normalized.value))) {
        throw new Error(`第 ${index + 1} 条 delta 的 value 必须是数值`)
      }
      if (['move', 'copy'].includes(op) && typeof normalized.from !== 'string') {
        throw new Error(`第 ${index + 1} 条 ${op} 缺少 from`)
      }
      return normalized
    })
  }

  throw new Error(lastError)
}

export function parseMvuContent(raw) {
  const text = String(raw ?? '')
  const blocks = []
  const errors = []

  for (const match of text.matchAll(blockRegex())) {
    const inner = match[1]
    const analysis = analysisRegex().exec(inner)?.[1]?.trim() || ''
    const patchMatch = patchRegex().exec(inner)
    let patches = []
    let error = null
    if (!patchMatch) {
      error = '变量块缺少 <JSONPatch>'
    } else {
      try {
        patches = decodePatches(patchMatch[2])
      } catch (parseError) {
        error = parseError.message
      }
    }
    if (error) errors.push(error)
    blocks.push({ analysis, patches, error })
  }

  let body = text.replace(blockRegex(), '')
  let unclosed = false
  const open = /<UpdateVariable\b/i.exec(body)
  if (open) {
    unclosed = true
    body = body.slice(0, open.index)
    errors.push('存在未闭合的 <UpdateVariable> 块，尾段已隐藏')
  }

  body = body.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()

  return {
    body,
    blocks,
    analysis: blocks.map((block) => block.analysis).filter(Boolean).join('\n\n'),
    patches: blocks.flatMap((block) => block.patches),
    hasUpdate: blocks.length > 0 || unclosed,
    unclosed,
    errors: [...new Set(errors)],
    parseError: errors.length ? errors.join('；') : null,
  }
}

/* ----------------------------- JSON Patch ----------------------------- */

function parsePointer(path) {
  if (typeof path !== 'string') throw new Error('JSON Pointer 必须是字符串')
  if (path === '') return []
  const pointer = path.startsWith('/') ? path : `/${path}`
  return pointer
    .slice(1)
    .split('/')
    .map((segment) => {
      if (/~(?![01])/.test(segment)) throw new Error(`无效的 ~ 转义：${path}`)
      return segment.replace(/~1/g, '/').replace(/~0/g, '~')
    })
}

const pointerKey = (segments) => (segments.length ? segments.join('.') : '根节点')

function getAt(root, segments) {
  let current = root
  for (const segment of segments) {
    if (current === null || typeof current !== 'object' || !(segment in current)) {
      return { exists: false, value: undefined }
    }
    current = current[segment]
  }
  return { exists: true, value: current }
}

function setAt(root, segments, value, { insert = false, lenient = true } = {}) {
  if (!segments.length) {
    if (!isObject(value) && !Array.isArray(value)) throw new Error('根状态必须是对象或数组')
    return value
  }

  let parent = root
  for (let index = 0; index < segments.length - 1; index += 1) {
    const segment = segments[index]
    if (parent === null || typeof parent !== 'object') {
      if (!lenient) throw new Error(`父路径不是对象：${pointerKey(segments.slice(0, index + 1))}`)
      throw new Error(`父路径不是对象：${pointerKey(segments.slice(0, index + 1))}`)
    }
    if (!(segment in parent) || parent[segment] === null || typeof parent[segment] !== 'object') {
      parent[segment] = {}
    }
    parent = parent[segment]
  }

  const key = segments[segments.length - 1]
  if (Array.isArray(parent)) {
    if (key === '-') {
      parent.push(value)
      return root
    }
    const position = Number(key)
    if (!Number.isInteger(position) || position < 0) throw new Error(`数组索引不合法：${pointerKey(segments)}`)
    if (insert) {
      parent.splice(Math.min(position, parent.length), 0, value)
    } else {
      if (position >= parent.length && !lenient) throw new Error(`替换目标不存在：${pointerKey(segments)}`)
      parent[position] = value
    }
    return root
  }

  if (parent === null || typeof parent !== 'object') throw new Error(`父路径不是对象：${pointerKey(segments)}`)
  parent[key] = value
  return root
}

function removeAt(root, segments) {
  if (!segments.length) return { exists: false, value: undefined }
  let parent = root
  for (let index = 0; index < segments.length - 1; index += 1) {
    const segment = segments[index]
    if (parent === null || typeof parent !== 'object' || !(segment in parent)) {
      return { exists: false, value: undefined }
    }
    parent = parent[segment]
  }
  if (parent === null || typeof parent !== 'object') return { exists: false, value: undefined }
  const key = segments[segments.length - 1]
  if (!(key in parent)) return { exists: false, value: undefined }
  const value = parent[key]
  if (Array.isArray(parent) && /^(?:0|[1-9]\d*)$/.test(key)) parent.splice(Number(key), 1)
  else delete parent[key]
  return { exists: true, value }
}

function equalValues(left, right) {
  if (left === right) return true
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false
  try {
    return JSON.stringify(left) === JSON.stringify(right)
  } catch {
    return false
  }
}

function formatValue(value) {
  if (value === null) return 'null'
  if (value === undefined) return 'undefined'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') {
    const clean = value.replace(/\s+/g, ' ')
    return clean.length > 160 ? `${clean.slice(0, 158)}…` : clean
  }
  try {
    const json = JSON.stringify(value)
    return json.length > 160 ? `${json.slice(0, 158)}…` : json
  } catch {
    return String(value)
  }
}

function cloneJson(value) {
  try {
    return JSON.parse(JSON.stringify(value ?? {}))
  } catch {
    return {}
  }
}

function isKinkExperiencePath(segments) {
  return (
    segments.length === 5 &&
    segments[0] === '主角' &&
    segments[1] === '快感状态' &&
    segments[2] === '性癖' &&
    segments[3] !== '' &&
    segments[4] === '经验'
  )
}

function seedKinkNode(root, segments) {
  const parentSegments = segments.slice(0, -1)
  const parent = getAt(root, parentSegments)
  const node = isObject(parent.value) ? structuredCloneValue(parent.value) : {}
  if (!('经验' in node)) node['经验'] = 0
  if (!('等级' in node)) node['等级'] = 0
  return setAt(root, parentSegments, node, { lenient: true })
}

/**
 * 与后端一致的宽松补丁应用：replace 允许首次创建路径；角色卡 schema 预置但快照缺失的
 * 性癖经验节点首次 delta 时按 0 自动创建；其余缺失/非数字 delta 目标跳过并记录警告。
 */
export function applyMvuPatches(state, patches, { lenient = true } = {}) {
  let working = cloneJson(state)
  const display = {}
  const warnings = []
  let applied = 0

  const record = (segments, oldValue, hadOld, nextValue, delta = null) => {
    if (hadOld && equalValues(oldValue, nextValue) && delta === null) return
    const key = pointerKey(segments)
    const oldText = hadOld ? formatValue(oldValue) : '∅'
    const suffix = delta === null ? '' : `（${Number(delta) >= 0 ? '+' : ''}${delta}）`
    display[key] = `${oldText} → ${formatValue(nextValue)}${suffix}`
  }

  ;(Array.isArray(patches) ? patches : []).forEach((operation, index) => {
    if (!isObject(operation)) {
      warnings.push(`第 ${index + 1} 条补丁不是对象`)
      return
    }
    const op = String(operation.op || '').toLowerCase()
    const path = String(operation.path ?? operation.to ?? '')

    try {
      const segments = parsePointer(path)
      if (segments.some((segment) => segment.startsWith('_') || segment.startsWith('$'))) {
        warnings.push(`第 ${index + 1} 条补丁试图修改只读变量：${path}`)
        return
      }
      const key = pointerKey(segments)

      switch (op) {
        case 'replace': {
          const old = getAt(working, segments)
          const next = structuredCloneValue(operation.value ?? null)
          if (!old.exists && !lenient) throw new Error(`替换目标不存在：${path}`)
          working = setAt(working, segments, next, { lenient })
          record(segments, old.value, old.exists, next)
          break
        }
        case 'delta': {
          const old = getAt(working, segments)
          let baseline = old.value
          let bootstrapped = false
          if (!old.exists && lenient && isKinkExperiencePath(segments)) {
            working = seedKinkNode(working, segments)
            baseline = 0
            bootstrapped = true
          }
          if (
            (!old.exists && !bootstrapped) ||
            typeof baseline !== 'number' ||
            !Number.isFinite(baseline)
          ) {
            warnings.push(`第 ${index + 1} 条 delta 目标不存在或不是数值：${path}`)
            return
          }
          const next = baseline + operation.value
          working = setAt(working, segments, next, { lenient })
          record(segments, baseline, old.exists, next, operation.value)
          break
        }
        case 'add':
        case 'insert': {
          const old = getAt(working, segments)
          const next = structuredCloneValue(operation.value ?? null)
          const last = segments[segments.length - 1] || ''
          const insert = segments.length > 0 && (last === '-' || /^(?:0|[1-9]\d*)$/.test(last))
          working = setAt(working, segments, next, { insert, lenient })
          record(segments, old.value, old.exists, next)
          break
        }
        case 'remove': {
          const removed = removeAt(working, segments)
          if (!removed.exists) {
            if (!lenient) throw new Error(`删除目标不存在：${path}`)
            warnings.push(`第 ${index + 1} 条 remove 目标不存在：${path}`)
            return
          }
          display[key] = `${formatValue(removed.value)} → （已删除）`
          break
        }
        case 'move':
        case 'copy': {
          const fromSegments = parsePointer(String(operation.from ?? ''))
          if (fromSegments.some((segment) => segment.startsWith('_') || segment.startsWith('$'))) {
            warnings.push(`第 ${index + 1} 条补丁读取了只读变量：${operation.from}`)
            return
          }
          const source = getAt(working, fromSegments)
          if (!source.exists) throw new Error(`来源路径不存在：${operation.from}`)
          if (pointerKey(fromSegments) === key) {
            display[key] = `保持：${formatValue(source.value)}`
            break
          }
          if (op === 'move') {
            removeAt(working, fromSegments)
          }
          const last = segments[segments.length - 1] || ''
          const insert = segments.length > 0 && (last === '-' || /^(?:0|[1-9]\d*)$/.test(last))
          working = setAt(working, segments, structuredCloneValue(source.value), { insert, lenient })
          display[key] = `${op === 'move' ? '移入' : '复制'}：${formatValue(source.value)}`
          break
        }
        case 'test': {
          const current = getAt(working, segments)
          if (!current.exists || !equalValues(current.value, operation.value ?? null)) {
            throw new Error(`test 断言失败：${path}`)
          }
          break
        }
        default:
          throw new Error(`不支持的 JSONPatch 操作：${op}`)
      }
      applied += 1
    } catch (error) {
      if (!lenient) throw error
      warnings.push(`第 ${index + 1} 条补丁失败（${path || '根节点'}）：${error.message}`)
    }
  })

  return { state: working, display, warnings, applied }
}

function structuredCloneValue(value) {
  if (value === null || typeof value !== 'object') return value
  try {
    return JSON.parse(JSON.stringify(value))
  } catch {
    return value
  }
}

/* ----------------------------- 流式与消息装饰 ----------------------------- */

function findPartialOpener(text) {
  const last = text.lastIndexOf('<')
  if (last < 0) return -1
  const tail = text.slice(last + 1)
  if (tail.length > 200) return -1
  const lower = tail.toLowerCase()
  if (/^[a-z]*$/i.test(lower) && 'updatevariable'.startsWith(lower)) return last
  if (lower.startsWith('updatevariable')) return last
  return -1
}

export function getStreamingMvuView(raw) {
  const text = String(raw ?? '')
  let body = text.replace(blockRegex(), '')
  let updating = false
  const open = /<UpdateVariable\b/i.exec(body)
  if (open) {
    updating = true
    body = body.slice(0, open.index)
  } else {
    const partial = findPartialOpener(body)
    if (partial >= 0) {
      updating = true
      body = body.slice(0, partial)
    }
  }

  return {
    body: body.replace(/[ \t]+$/gm, '').trimEnd(),
    updating,
    hadBlock: /<UpdateVariable\b/i.test(text),
    hasUpdate: /<UpdateVariable\b/i.test(text),
  }
}

function mergeWarnings(...groups) {
  return [...new Set(groups.flat().filter((item) => typeof item === 'string' && item))]
}

/**
 * 把消息数组映射成“可显示正文 + mvu 状态快照”。
 * 后端已返回 state_after 时优先采用；旧后端只返回原始正文时在前端按顺序重放。
 */
export function decorateMvuMessages(messages) {
  let state = {}
  const items = []
  let lastAssistantId = null

  for (const message of Array.isArray(messages) ? messages : []) {
    if (message?.role !== 'assistant') {
      items.push(message)
      continue
    }

    const raw = String(message.content || '')
    const backendMvu = isObject(message.mvu) ? message.mvu : (isObject(message.meta?.mvu) ? message.meta.mvu : null)

    if (backendMvu) {
      const parsed = parseMvuContent(raw)
      let snapshot = isObject(backendMvu.state_after) ? backendMvu.state_after : null
      let applied = null
      const patches = Array.isArray(backendMvu.patches) ? backendMvu.patches : parsed.patches
      if (snapshot) {
        state = cloneJson(snapshot)
      } else if (Array.isArray(patches) && patches.length) {
        applied = applyMvuPatches(state, patches)
        state = applied.state
      }
      const body = (parsed.hasUpdate && (backendMvu.body == null || /<UpdateVariable\b/i.test(String(backendMvu.body))))
        ? parsed.body
        : (backendMvu.body ?? parsed.body ?? raw)

      let display = isObject(backendMvu.display) ? backendMvu.display : (applied?.display || {})
      if (snapshot && isObject(backendMvu.display)) display = backendMvu.display
      if (!snapshot && applied && !isObject(backendMvu.display)) display = applied.display

      items.push({
        ...message,
        content: body,
        mvu: {
          ...backendMvu,
          has_update: backendMvu.has_update !== false,
          patches,
          analysis: backendMvu.analysis ?? parsed.analysis ?? '',
          warnings: mergeWarnings(backendMvu.warnings || [], applied?.warnings || [], parsed.errors || []),
          display,
          state_after: snapshot || state,
          parse_error: backendMvu.parse_error ?? parsed.parseError ?? null,
        },
      })
      lastAssistantId = String(message.id)
      continue
    }

    const parsed = parseMvuContent(raw)
    if (!parsed.hasUpdate) {
      if (Object.keys(state).length) {
        // 本轮没有变量块时沿用上一轮状态，角色档案不能因为模型漏输出就整块消失。
        items.push({
          ...message,
          mvu: {
            has_update: false,
            analysis: '',
            patches: [],
            warnings: [],
            applied: 0,
            display: {},
            state_after: cloneJson(state),
            carried_forward: true,
            local_only: true,
          },
        })
        lastAssistantId = String(message.id)
      } else {
        items.push(message)
      }
      continue
    }

    const applied = applyMvuPatches(state, parsed.patches)
    state = applied.state
    items.push({
      ...message,
      content: parsed.body,
      mvu: {
        has_update: true,
        analysis: parsed.analysis,
        patches: parsed.patches,
        warnings: mergeWarnings(applied.warnings, parsed.errors),
        applied: applied.applied,
        display: applied.display,
        state_after: state,
        parse_error: parsed.parseError,
        local_only: true,
      },
    })
    lastAssistantId = String(message.id)
  }

  return { items, lastAssistantId }
}
