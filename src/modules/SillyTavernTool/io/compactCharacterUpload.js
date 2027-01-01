/**
 * 大体积角色卡的紧凑上传。
 *
 * SillyTavern PNG 会把同一份卡 JSON 以 chara / ccv3 写入两个 tEXt 块，体积动辄数 MB。
 * 慢网络（尤其经 CDN 上传）下整包上传很容易超时，因此大文件改为：
 * - 卡 JSON 用 gzip 压缩后作为 content_compressed 上传（后端解压）；
 * - PNG 头像重新编码为 JPEG，不再把内嵌卡数据的原始 PNG 整包上传。
 * 小文件仍走原始文件上传，保留原图与全部内嵌元数据。
 */

const COMPACT_UPLOAD_THRESHOLD = 512 * 1024
const AVATAR_MAX_SIDE = 768
const AVATAR_JPEG_QUALITY = 0.85

export function shouldUseCompactUpload(file) {
  return Boolean(file && file.size > COMPACT_UPLOAD_THRESHOLD)
}

async function gzipText(text) {
  if (typeof CompressionStream === 'undefined') return null
  try {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  } catch {
    return null
  }
}

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file)
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片解码失败'))
    }
    image.src = url
  })
}

async function renderAvatarJpeg(file) {
  try {
    const bitmap = await loadBitmap(file)
    const sourceWidth = bitmap.width || bitmap.naturalWidth
    const sourceHeight = bitmap.height || bitmap.naturalHeight
    if (!sourceWidth || !sourceHeight) return null

    const scale = Math.min(1, AVATAR_MAX_SIDE / Math.max(sourceWidth, sourceHeight))
    const width = Math.max(1, Math.round(sourceWidth * scale))
    const height = Math.max(1, Math.round(sourceHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return null
    // JPEG 不支持透明通道，先铺白底，避免透明区域变成黑色。
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()

    return await new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob || null), 'image/jpeg', AVATAR_JPEG_QUALITY)
    })
  } catch {
    return null
  }
}

/**
 * 构建紧凑上传表单。
 * 浏览器不支持 CompressionStream 或头像编码失败时返回 null，由调用方回退到原始文件上传。
 *
 * @param {object} preview parseCharacterFile 的返回值
 * @returns {Promise<FormData|null>}
 */
export async function buildCompactCharacterForm(preview) {
  if (!preview?.card) return null

  const compressed = await gzipText(JSON.stringify(preview.card))
  if (!compressed) return null

  let avatar = null
  if (preview.isPng) {
    avatar = await renderAvatarJpeg(preview.file)
    if (!avatar) return null
  }

  const form = new FormData()
  form.append('content_compressed', new Blob([compressed], { type: 'application/gzip' }), 'card.json.gz')
  if (avatar) form.append('avatar', avatar, 'avatar.jpg')
  const fallbackName = preview.summary?.name
  if (fallbackName) form.append('name', String(fallbackName).slice(0, 191))
  return form
}
