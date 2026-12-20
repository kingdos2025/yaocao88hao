/**
 * 轻量 PNG 文本块读写（无第三方依赖）。
 *
 * SillyTavern 角色卡把 Chara Card JSON 以 base64 写入 PNG 的 tEXt 块：
 * - ccv3：V3 卡片（优先读取）
 * - chara：V2 卡片
 * 这里只处理 metadata 所需的 tEXt / iTXt 块，并能在不重新编码图片的情况下
 * 替换已有角色卡块、写入新的块，生成可被 SillyTavern 识别的角色卡 PNG。
 */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const CARD_KEYWORDS = new Set(['ccv3', 'chara', 'character'])
const textEncoder = new TextEncoder()
const utf8Decoder = new TextDecoder('utf-8')

export function isPngBytes(bytes) {
  if (!bytes || bytes.length < 8) return false
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false
  }
  return true
}

function asciiBytes(text) {
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) {
    bytes[i] = text.charCodeAt(i) & 0xff
  }
  return bytes
}

function binaryString(bytes) {
  let result = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) {
    result += String.fromCharCode(...bytes.subarray(i, i + step))
  }
  return result
}

function asciiString(bytes) {
  let result = ''
  for (let i = 0; i < bytes.length; i += 1) result += String.fromCharCode(bytes[i])
  return result
}

export function encodeBase64Utf8(text) {
  return btoa(binaryString(textEncoder.encode(text)))
}

export function decodeBase64Utf8(text) {
  const clean = String(text || '').replace(/\s+/g, '')
  if (!clean) return ''
  const binary = atob(clean)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return utf8Decoder.decode(bytes)
}

/** 读取 PNG 的所有块： [{ type, data }] */
export function readPngChunks(bytes) {
  if (!isPngBytes(bytes)) throw new Error('不是有效的 PNG 文件（缺少 PNG 文件头）')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const chunks = []
  let offset = 8
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset, false)
    const type = asciiString(bytes.subarray(offset + 4, offset + 8))
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > bytes.length) break
    chunks.push({ type, data: bytes.subarray(dataStart, dataEnd) })
    offset = dataEnd + 4
    if (type === 'IEND') break
  }
  return chunks
}

function parseTextChunk(type, data) {
  const zero = data.indexOf(0)
  if (zero < 0) return null
  const keyword = asciiString(data.subarray(0, zero))

  if (type === 'tEXt') {
    return { keyword, text: asciiString(data.subarray(zero + 1)) }
  }

  // iTXt: keyword \0 compressionFlag(1) compressionMethod(1) languageTag \0 translatedKeyword \0 text
  let cursor = zero + 1
  if (cursor + 2 > data.length) return null
  const compressionFlag = data[cursor]
  cursor += 2
  const langEnd = data.indexOf(0, cursor)
  if (langEnd < 0) return null
  cursor = langEnd + 1
  const translatedEnd = data.indexOf(0, cursor)
  if (translatedEnd < 0) return null
  cursor = translatedEnd + 1
  if (compressionFlag === 1) {
    // 压缩的 iTXt 极少见；交由后端或专业工具处理
    return null
  }
  let text = utf8Decoder.decode(data.subarray(cursor))
  return { keyword, text }
}

function decodeCardText(text) {
  const value = String(text || '').trim()
  if (!value) return null
  if (value.startsWith('{')) {
    try {
      return JSON.parse(value)
    } catch {
      return null
    }
  }
  try {
    const decoded = decodeBase64Utf8(value).replace(/^\uFEFF/, '')
    const parsed = JSON.parse(decoded)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

/**
 * 从 PNG 字节中提取角色卡 JSON（ccv3 优先，其次 chara / character）。
 * @returns {{ card: object, keyword: string } | null}
 */
export function extractCardFromPng(bytes) {
  let chunks
  try {
    chunks = readPngChunks(bytes)
  } catch {
    return null
  }

  const textChunks = []
  for (const chunk of chunks) {
    if (chunk.type !== 'tEXt' && chunk.type !== 'iTXt') continue
    const parsed = parseTextChunk(chunk.type, chunk.data)
    if (parsed) textChunks.push(parsed)
  }

  for (const keyword of ['ccv3', 'chara', 'character']) {
    for (const chunk of textChunks) {
      if (chunk.keyword.toLowerCase() !== keyword) continue
      const card = decodeCardText(chunk.text)
      if (card) return { card, keyword: chunk.keyword }
    }
  }
  return null
}

/* ----------------------------- 写入 ----------------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes) {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function encodeChunk(type, data) {
  const typeBytes = asciiBytes(type)
  const payload = new Uint8Array(typeBytes.length + data.length)
  payload.set(typeBytes, 0)
  payload.set(data, typeBytes.length)
  const chunk = new Uint8Array(12 + data.length)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, data.length, false)
  chunk.set(typeBytes, 4)
  chunk.set(data, 8)
  view.setUint32(8 + data.length, crc32(payload), false)
  return chunk
}

function encodeTextChunk(keyword, text) {
  const keywordBytes = asciiBytes(keyword)
  const textBytes = asciiBytes(text)
  const data = new Uint8Array(keywordBytes.length + 1 + textBytes.length)
  data.set(keywordBytes, 0)
  data[keywordBytes.length] = 0
  data.set(textBytes, keywordBytes.length + 1)
  return encodeChunk('tEXt', data)
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const output = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    output.set(part, offset)
    offset += part.length
  }
  return output
}

/**
 * 在 PNG 中写入角色卡元数据（同时写 chara 与 ccv3，并移除旧的同名块）。
 *
 * @param {Uint8Array} pngBytes 原始 PNG 图片
 * @param {object} cardV2 写入 chara 的卡片 JSON
 * @param {object} cardV3 写入 ccv3 的卡片 JSON
 * @returns {Uint8Array} 新的 PNG 字节
 */
export function writeCardToPng(pngBytes, cardV2, cardV3) {
  const chunks = readPngChunks(pngBytes)
  const kept = []
  for (const chunk of chunks) {
    if (chunk.type === 'tEXt') {
      const zero = chunk.data.indexOf(0)
      if (zero > 0) {
        const keyword = asciiString(chunk.data.subarray(0, zero)).toLowerCase()
        if (CARD_KEYWORDS.has(keyword)) continue
      }
    }
    kept.push(chunk)
  }

  const v2Chunk = encodeTextChunk('chara', encodeBase64Utf8(JSON.stringify(cardV2)))
  const v3Chunk = encodeTextChunk('ccv3', encodeBase64Utf8(JSON.stringify(cardV3)))

  const parts = [new Uint8Array(PNG_SIGNATURE)]
  let inserted = false
  for (const chunk of kept) {
    if (chunk.type === 'IEND' && !inserted) {
      parts.push(v2Chunk, v3Chunk)
      inserted = true
    }
    parts.push(encodeChunk(chunk.type, chunk.data))
  }
  if (!inserted) {
    // 理论上有效 PNG 都有 IEND；兜底补齐
    parts.push(v2Chunk, v3Chunk)
  }
  return concatBytes(parts)
}
