import {
  API_BASE_URL,
  API_DEBUG,
  API_IS_CROSS_ORIGIN,
  API_URL,
  TOKEN_KEY,
  apiPath,
  appPath,
} from '../config'

/**
 * 跨源线上后端（CORS `Access-Control-Allow-Origin: *`）只使用 Bearer Token，
 * fetch 不能带 credentials（`*` 与 include 冲突）；同源/本地代理仍保留 Cookie 会话。
 */
const REQUEST_CREDENTIALS = API_IS_CROSS_ORIGIN ? 'omit' : 'include'

/** 统一错误类型：携带后端 status / message / errors */
export class ApiError extends Error {
  constructor(message, { status = 0, data = null, errors = null, code = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
    this.errors = errors
    this.code = code
  }
}

/**
 * 可重试错误：网络中断 / 超时 / 5xx / 429。
 * 4xx（401、403、404、422 校验失败等）重试没有意义，只会放大请求。
 */
export function isRetryableError(error) {
  if (!error) return false
  if (error.name === 'AbortError') return false
  const status = Number(error.status) || 0
  return status === 0 || status === 408 || status === 429 || status >= 500
}

/** TanStack Query retry 回调：最多重试一次，且只针对临时性错误 */
export function shouldRetry(failureCount, error) {
  return failureCount < 1 && isRetryableError(error)
}

/* ------------------------- Token 管理 ------------------------- */

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 隐私模式忽略 */
  }
  window.dispatchEvent(new CustomEvent('yc88:auth', { detail: { token: token || '' } }))
}

export function clearToken() {
  setToken('')
}

/* ------------------------- CSRF（Sanctum SPA） ------------------------- */

let csrfPromise = null

function readXsrfToken() {
  try {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/)
    return match ? decodeURIComponent(match[1]) : ''
  } catch {
    return ''
  }
}

/**
 * 后端 Sanctum 将本前端域名列为 stateful，写操作需要 CSRF cookie。
 * 首次写请求前拉一次 /sanctum/csrf-cookie；失败不阻塞（纯 Bearer 场景可正常工作）。
 */
export function ensureCsrf() {
  // 跨源 + Bearer Token 场景无需 Sanctum CSRF cookie（也无法读取跨域 XSRF cookie）
  if (API_IS_CROSS_ORIGIN) return Promise.resolve(null)
  if (csrfPromise) return csrfPromise
  csrfPromise = fetch(appPath('/sanctum/csrf-cookie'), {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
    .catch(() => null)
    .finally(() => {
      // 每次会话只拉一次；失败也允许后续重试
      setTimeout(() => {
        csrfPromise = null
      }, 30_000)
    })
  return csrfPromise
}

/* ------------------------- 核心请求 ------------------------- */

/** 默认请求超时：避免网络异常时请求永久挂起（流式请求不受此限制） */
const DEFAULT_TIMEOUT_MS = 25_000

/**
 * 请求后端并解包统一响应 {success, message, data}。
 * @param {string} path 以 / 开头的 API 路径，或完整 URL
 * @param {object} options { method, body, query, signal, auth, headers, timeout }
 * @returns {Promise<any>} 解包后的 data
 */
export async function request(path, options = {}) {
  const {
    method = 'GET',
    body,
    query,
    signal,
    auth = true,
    headers: extraHeaders = {},
    timeout = DEFAULT_TIMEOUT_MS,
    withMeta = false,
  } = options

  let url = apiPath(path)
  if (query && typeof query === 'object') {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      params.append(key, String(value))
    }
    const qs = params.toString()
    if (qs) url += `${url.includes('?') ? '&' : '?'}${qs}`
  }

  const headers = {
    Accept: 'application/json',
    ...extraHeaders,
  }
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  // 所有带写语义的请求都声明 JSON，避免 Laravel 收不到空 body 的 POST
  // 上传 FormData 时不能手动设置 Content-Type，交由浏览器生成 multipart boundary。
  if (!isFormData && (body !== undefined || (method !== 'GET' && method !== 'HEAD'))) {
    if (!headers['Content-Type']) headers['Content-Type'] = 'application/json'
  }
  const token = getToken()
  if (auth && token) headers.Authorization = `Bearer ${token}`

  const isWrite = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS'
  if (isWrite && !API_IS_CROSS_ORIGIN) {
    await ensureCsrf()
    const xsrf = readXsrfToken()
    if (xsrf) headers['X-XSRF-TOKEN'] = xsrf
  }

  let payload
  let response
  // 组合调用方 signal 与超时控制：超时 → TIMEOUT；调用方主动取消 → 原样抛出 AbortError
  const controller = new AbortController()
  let timedOut = false
  const onExternalAbort = () => controller.abort(signal?.reason)
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason)
    else signal.addEventListener('abort', onExternalAbort, { once: true })
  }
  const timer =
    timeout > 0
      ? setTimeout(() => {
          timedOut = true
          controller.abort()
        }, timeout)
      : null

  try {
    if (API_DEBUG) console.info('[api]', method, url)
    response = await fetch(url, {
      method,
      headers,
      body: isFormData ? body : body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      credentials: REQUEST_CREDENTIALS,
    })
  } catch (err) {
    if (err?.name === 'AbortError') {
      if (timedOut) {
        throw new ApiError('请求超时，请检查网络后重试', { status: 0, code: 'TIMEOUT' })
      }
      throw err
    }
    throw new ApiError('无法连接服务器，请检查网络或后端域名配置', { status: 0 })
  } finally {
    if (timer) clearTimeout(timer)
    signal?.removeEventListener('abort', onExternalAbort)
  }

  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json()
    } catch {
      payload = null
    }
  } else {
    payload = null
  }

  if (!response.ok) {
    const message =
      payload?.message || `请求失败 (${response.status})`
    // 登录凭据失效：清掉本地 token，AuthProvider 监听 yc88:auth 后回到未登录态
    if (response.status === 401 && auth && token) {
      clearToken()
    }
    throw new ApiError(message, {
      status: response.status,
      data: payload?.data ?? null,
      errors: payload?.errors ?? null,
      code: response.status === 401 ? 'UNAUTHORIZED' : 'HTTP_ERROR',
    })
  }

  // Laravel 校验错误 / 业务失败也可能以 200 返回 success=false
  if (payload && typeof payload === 'object' && 'success' in payload && !payload.success) {
    throw new ApiError(payload.message || '请求失败', {
      status: response.status,
      data: payload.data ?? null,
      errors: payload.errors ?? null,
    })
  }

  // 统一解包；非标准响应（如流式）原样返回
  if (payload && typeof payload === 'object' && 'data' in payload) {
    if (withMeta) {
      return {
        data: payload.data,
        meta: payload.meta ?? null,
        message: payload.message ?? '',
        success: payload.success ?? true,
      }
    }
    return payload.data
  }
  return payload
}

export const get = (path, options = {}) => request(path, { ...options, method: 'GET' })
/** 与 get 相同，但保留后端顶层 meta（分页信息）；返回 { data, meta, message, success } */
export const getWithMeta = (path, options = {}) =>
  request(path, { ...options, method: 'GET', withMeta: true })
export const post = (path, body, options = {}) =>
  request(path, { ...options, method: 'POST', body })
export const put = (path, body, options = {}) =>
  request(path, { ...options, method: 'PUT', body })
export const patch = (path, body, options = {}) =>
  request(path, { ...options, method: 'PATCH', body })
export const del = (path, options = {}) => request(path, { ...options, method: 'DELETE' })

/** Laravel paginator 取 items */
export function itemsOf(result) {
  if (Array.isArray(result)) return result
  if (result && Array.isArray(result.data)) return result.data
  return []
}

/* ------------------------- SSE 流式请求 ------------------------- */

/**
 * 调用后端 SSE 接口并消费事件。
 * 后端事件：meta → delta(content) → done | error
 */
export async function streamRequest(path, body, { signal, onEvent } = {}) {
  const headers = {
    Accept: 'text/event-stream',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache',
  }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  if (!API_IS_CROSS_ORIGIN) {
    await ensureCsrf()
    const xsrf = readXsrfToken()
    if (xsrf) headers['X-XSRF-TOKEN'] = xsrf
  }

  const response = await fetch(apiPath(path), {
    method: 'POST',
    headers,
    body: JSON.stringify(body || {}),
    signal,
    credentials: REQUEST_CREDENTIALS,
  })

  if (!response.ok) {
    if (response.status === 401 && token) clearToken()
    let message = `请求失败 (${response.status})`
    try {
      const data = await response.json()
      message = data.message || message
    } catch {
      /* 非 JSON */
    }
    throw new ApiError(message, { status: response.status })
  }
  if (!response.body) throw new ApiError('当前浏览器不支持流式响应')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const events = []

  const dispatch = (block) => {
    let raw = ''
    for (const line of block.split('\n')) {
      if (line.startsWith('data:')) raw += line.slice(5).trim()
    }
    if (!raw) return
    let event
    try {
      event = JSON.parse(raw)
    } catch {
      return
    }
    events.push(event)
    onEvent?.(event)
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let idx
      while ((idx = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 2)
        dispatch(block)
      }
    }
    if (buffer.trim()) dispatch(buffer)
  } finally {
    try {
      reader.releaseLock()
    } catch {
      /* noop */
    }
  }
  return events
}

/**
 * GET 版本的 SSE：用于订阅已经创建的创作任务事件。
 * cursor 使用事件 seq；断线后用同一 cursor 重连即可从断点续收。
 */
export async function streamSseGet(path, { query, signal, onEvent } = {}) {
  let url = apiPath(path)
  if (query && typeof query === 'object') {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      params.append(key, String(value))
    }
    const qs = params.toString()
    if (qs) url += `${url.includes('?') ? '&' : '?'}${qs}`
  }
  const headers = {
    Accept: 'text/event-stream',
    'Cache-Control': 'no-cache',
  }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(url, {
    method: 'GET',
    headers,
    signal,
    credentials: REQUEST_CREDENTIALS,
  })
  if (!response.ok) {
    if (response.status === 401 && token) clearToken()
    let message = `请求失败 (${response.status})`
    try {
      const data = await response.json()
      message = data.message || message
    } catch {
      /* 非 JSON */
    }
    throw new ApiError(message, { status: response.status })
  }
  if (!response.body) throw new ApiError('当前浏览器不支持流式响应')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const events = []
  const dispatch = (block) => {
    let raw = ''
    let eventName = ''
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('data:')) raw += `${line.slice(5).trim()}\n`
      else if (line.startsWith('event:')) eventName = line.slice(6).trim()
    }
    if (!raw.trim()) return
    let event
    try {
      event = JSON.parse(raw.trim())
    } catch {
      return
    }
    if (eventName && !event.type) event.type = eventName
    events.push(event)
    onEvent?.(event)
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let match
      while ((match = buffer.match(/\r?\n\r?\n/))) {
        const index = match.index || 0
        const block = buffer.slice(0, index)
        buffer = buffer.slice(index + match[0].length)
        dispatch(block)
      }
    }
    if (buffer.trim()) dispatch(buffer)
  } finally {
    try {
      reader.releaseLock()
    } catch {
      /* noop */
    }
  }
  return events
}

export default {
  request,
  get,
  post,
  put,
  patch,
  del,
  itemsOf,
  streamRequest,
  streamSseGet,
  getToken,
  setToken,
  clearToken,
  ApiError,
  API_URL,
}
