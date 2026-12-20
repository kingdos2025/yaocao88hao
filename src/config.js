/**
 * 前端运行时配置 —— 后端域名全部可配置，线上/本地不同域名无需改代码。
 *
 * 优先级（高 → 低）：
 *   1. window.__APP_CONFIG__  —— 部署后在 index.html 注入，可覆盖构建值
 *   2. VITE_API_BASE_URL 等构建时环境变量（.env.local / .env.production）
 *   3. 默认值（线上 Laravel 后端，见 DEFAULT_API_BASE）
 *
 * VITE_API_BASE_URL 支持两种写法：
 *   - 绝对域名：https://api.example.com
 *   - 相对路径：/api（同源部署，由 nginx / Vite 反代到后端）
 * 不要再重复拼 /api/v1，前缀由 VITE_API_PREFIX 单独配置。
 */

const DEFAULT_API_BASE = 'https://able-lightslategray-grasshopper-79.hostingersite.com'
const DEFAULT_API_PREFIX = '/api/v1'

const pick = (...values) => {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== '') return value
  }
  return undefined
}

/** 去掉末尾斜杠，保留相对路径 /api 与空串（同源） */
const trimSlash = (value) => (typeof value === 'string' ? value.replace(/\/+$/, '') : value)

function readRuntime() {
  if (typeof window === 'undefined') return {}
  return window.__APP_CONFIG__ && typeof window.__APP_CONFIG__ === 'object'
    ? window.__APP_CONFIG__
    : {}
}

const runtime = readRuntime()
const env = import.meta.env || {}

const apiBase = trimSlash(pick(runtime.apiBaseUrl, env.VITE_API_BASE_URL, DEFAULT_API_BASE))
const apiPrefixRaw = trimSlash(pick(runtime.apiPrefix, env.VITE_API_PREFIX, DEFAULT_API_PREFIX))

/** 后端根地址（不含 /api/v1） */
export const API_BASE_URL = apiBase
/** REST 前缀，例如 /api/v1 */
export const API_PREFIX = apiPrefixRaw
/** 完整 REST 根地址，例如 https://host/api/v1 */
export const API_URL = `${apiBase}${apiPrefixRaw}`

/**
 * API 是否为跨源绝对地址（前端与后端不同域名）。
 * 跨源场景（线上 CORS 允许 `*` 但不允许凭据）只走 Bearer Token：不带 Cookie、不请求 Sanctum CSRF cookie。
 */
function isCrossOrigin(base) {
  if (typeof window === 'undefined' || !/^https?:\/\//i.test(base || '')) return false
  try {
    return new URL(base).origin !== window.location.origin
  } catch {
    return false
  }
}
export const API_IS_CROSS_ORIGIN = isCrossOrigin(apiBase)

export const TOKEN_KEY = 'yc88.auth.token'

/** 调试开关：控制台打印 API 请求 */
export const API_DEBUG = String(pick(runtime.apiDebug, env.VITE_API_DEBUG, 'false')) === 'true'

/**
 * 拼接 API 路径：
 *   apiPath('/characters')       -> {base}/api/v1/characters
 *   apiPath('/chats/1/messages') -> {base}/api/v1/chats/1/messages
 */
export function apiPath(path = '') {
  if (/^https?:\/\//i.test(path)) return path
  if (!path) return API_URL
  return `${API_URL}/${String(path).replace(/^\/+/, '')}`
}

/**
 * 拼非 API 路径（如 /sanctum/csrf-cookie）。
 * 相对 API 前缀模式（/api）下，sanctum 在同源根路径，需要剥离前缀。
 */
export function appPath(path = '') {
  const clean = String(path).replace(/^\/+/, '')
  if (apiBase.startsWith('/')) {
    const prefix = apiBase === '/' ? '' : apiBase
    return `/${clean}`.replace(new RegExp(`^${prefix}/`), '/')
  }
  return `${apiBase}/${clean}`
}

/**
 * 解析后端返回的资源地址：
 * - 已是绝对 URL / data URL 原样返回；
 * - 后端返回的站内绝对路径（如 /api/v1/media/characters/xxx.png）在跨源 API 部署下补全后端域名；
 * - 本地同源代理（VITE_API_BASE_URL=/api）直接使用相对路径。
 */
export function resolveApiAsset(url) {
  if (!url || typeof url !== 'string') return url
  if (/^(https?:|data:|blob:)/i.test(url)) return url
  if (url.startsWith('/') && /^https?:\/\//i.test(apiBase)) {
    try {
      return new URL(url, apiBase).toString()
    } catch {
      return url
    }
  }
  return url
}

export default {
  API_BASE_URL,
  API_PREFIX,
  API_URL,
  API_IS_CROSS_ORIGIN,
  TOKEN_KEY,
  API_DEBUG,
  apiPath,
  appPath,
  resolveApiAsset,
}
