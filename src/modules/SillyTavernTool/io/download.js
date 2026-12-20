import { resolveApiAsset } from '../../../config'

/** 去掉扩展名，得到预设 / 世界书的默认名称 */
export function fileBaseName(fileName = '') {
  const name = String(fileName || '')
  const idx = name.lastIndexOf('.')
  return (idx > 0 ? name.slice(0, idx) : name).trim()
}

/** 文件名安全化（移除 Windows / POSIX 不允许的字符） */
export function safeFileName(name, fallback = 'file') {
  const value = String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
  return value || fallback
}

export function formatFileSize(bytes) {
  const value = Number(bytes) || 0
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / 1024 / 1024).toFixed(2)} MB`
}

/** 触发浏览器下载 */
export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadBytes(filename, bytes, mime = 'application/octet-stream') {
  downloadBlob(filename, new Blob([bytes], { type: mime }))
}

export function downloadJson(filename, data) {
  const text = JSON.stringify(data, null, 2)
  downloadBlob(filename, new Blob([text], { type: 'application/json;charset=utf-8' }))
}

/** 读取 URL / data URL 对应的图片字节（用于导出 PNG 角色卡时嵌入原图） */
export async function fetchImageBytes(url) {
  if (!url) throw new Error('没有可用图片')
  const resolved = resolveApiAsset(url)
  const response = await fetch(resolved, { mode: 'cors', credentials: 'omit' })
  if (!response.ok) throw new Error(`图片加载失败（${response.status}）`)
  const buffer = await response.arrayBuffer()
  return new Uint8Array(buffer)
}

/** 把 SVG data URL 渲染成 PNG 字节（角色卡没有头像时用于生成占位图） */
export async function svgDataUrlToPngBytes(dataUrl, width = 360, height = 540) {
  const image = new Image()
  image.decoding = 'async'
  image.src = dataUrl
  if (typeof image.decode === 'function') {
    await image.decode()
  } else {
    await new Promise((resolve, reject) => {
      image.onload = resolve
      image.onerror = () => reject(new Error('占位图生成失败'))
    })
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持 Canvas')
  context.drawImage(image, 0, 0, width, height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('占位图生成失败')
  return new Uint8Array(await blob.arrayBuffer())
}
