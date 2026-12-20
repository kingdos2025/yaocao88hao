/**
 * 通用表单数据转换：schema 字段定义 + 表单字符串值 ↔ 后端 JSON payload。
 * 纯函数、无 React 依赖，便于单独测试与复用。
 */

function emptyValue(field) {
  if (field.type === 'switch') return Boolean(field.default)
  if (field.type === 'json') {
    return field.default === undefined ? '' : JSON.stringify(field.default, null, 2)
  }
  if (field.default !== undefined && field.default !== null) return String(field.default)
  return ''
}

/** 新增模式：根据字段默认值生成空表单状态 */
export function emptyForm(fields) {
  const values = {}
  for (const field of fields) values[field.name] = emptyValue(field)
  return values
}

/** 编辑模式：把资源对象转成表单字符串状态（密码字段永远不回显） */
export function formFromItem(fields, item) {
  const values = {}
  for (const field of fields) {
    const value = item?.[field.name]
    if (field.type === 'password') {
      values[field.name] = ''
    } else if (field.type === 'json') {
      values[field.name] = value === null || value === undefined ? '' : JSON.stringify(value, null, 2)
    } else if (field.type === 'switch') {
      values[field.name] = Boolean(value)
    } else if (field.type === 'tags') {
      values[field.name] = Array.isArray(value) ? value.join(', ') : value || ''
    } else if (field.type === 'relation') {
      values[field.name] = value === null || value === undefined ? '' : String(value)
    } else {
      values[field.name] = value === null || value === undefined ? '' : String(value)
    }
  }
  return values
}

/**
 * 把表单里的字符串状态转成后端需要的类型。
 * - 密码 / keepOnEdit 的 JSON 在编辑时留空 → 整个字段不发送（保持原值）；
 * - JSON 字段在客户端先校验，错误随字段返回，不发起请求；
 * - 校验失败抛出带 errors 字段的 Error，供 FormModal 标红对应字段。
 */
export function buildPayload(fields, values, mode = 'create') {
  const payload = {}
  const errors = {}

  for (const field of fields) {
    if (field.send === false) continue
    const value = values[field.name]

    if (field.type === 'password') {
      const secret = typeof value === 'string' ? value.trim() : value
      if (secret) payload[field.name] = secret
      continue
    }

    if (field.type === 'switch') {
      payload[field.name] = Boolean(value)
      continue
    }

    if (field.type === 'number') {
      const raw = value === null || value === undefined ? '' : String(value).trim()
      if (!raw) {
        if (field.required) errors[field.name] = `请填写${field.label}`
        else payload[field.name] = null
      } else {
        const num = Number(raw)
        if (!Number.isFinite(num)) {
          errors[field.name] = '请输入有效的数字'
        } else if (field.min !== undefined && num < Number(field.min)) {
          errors[field.name] = `不能小于 ${field.min}`
        } else if (field.max !== undefined && num > Number(field.max)) {
          errors[field.name] = `不能大于 ${field.max}`
        } else {
          payload[field.name] = num
        }
      }
      continue
    }

    if (field.type === 'json') {
      const raw = value === null || value === undefined ? '' : String(value).trim()
      if (!raw) {
        if (field.keepOnEdit && mode === 'edit') continue
        if (field.required) errors[field.name] = `请填写${field.label}`
        else payload[field.name] = null
      } else {
        try {
          payload[field.name] = JSON.parse(raw)
        } catch {
          errors[field.name] = 'JSON 格式不正确，请检查括号、引号与逗号'
        }
      }
      continue
    }

    if (field.type === 'tags') {
      payload[field.name] = String(value || '')
        .split(/[,，\n]/)
        .map((part) => part.trim())
        .filter(Boolean)
      continue
    }

    const raw = value === null || value === undefined ? '' : String(value)
    if (field.type === 'textarea') {
      if (field.required && !raw.trim()) {
        errors[field.name] = `请填写${field.label}`
      } else {
        payload[field.name] = raw
      }
      continue
    }

    const trimmed = raw.trim()
    if (field.required && !trimmed) {
      errors[field.name] = `请填写${field.label}`
      continue
    }

    if (field.type === 'relation') {
      if (!trimmed) payload[field.name] = null
      else payload[field.name] = Number.isFinite(Number(trimmed)) ? Number(trimmed) : trimmed
      continue
    }

    payload[field.name] = trimmed === '' ? null : trimmed
  }

  if (Object.keys(errors).length) {
    const error = new Error('请检查表单中标红的字段')
    error.errors = errors
    throw error
  }

  return payload
}
