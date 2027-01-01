import { avatarSvg } from '../../../data'
import {
  downloadBlob,
  downloadJson,
  fetchImageBytes,
  fileBaseName,
  imageBytesToPngBytes,
  safeFileName,
  svgDataUrlToPngBytes,
} from './download'
import { extractCardFromPng, isPngBytes, writeCardToPng } from './png'
import { buildCharacterBook } from './worldBook'

export const CHARACTER_FILE_ACCEPT = '.png,.json,image/png,application/json'

const textDecoder = new TextDecoder('utf-8')

function scalarText(value) {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  return null
}

function normalizeTags(raw) {
  if (typeof raw === 'string') {
    return raw
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean)
  }
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.map((t) => String(t).trim()).filter(Boolean))]
}

function countBookEntries(book) {
  if (!book || typeof book !== 'object') return 0
  const entries = book.entries
  if (Array.isArray(entries)) return entries.length
  if (entries && typeof entries === 'object') return Object.keys(entries).length
  return 0
}

/**
 * 解析角色卡文件（PNG 内嵌元数据 / JSON），返回导入预览所需信息。
 * 不发起网络请求；确认导入时由页面把原始 File 上传给后端。
 */
export async function parseCharacterFile(file) {
  if (!file) throw new Error('请选择角色卡文件')
  if (file.size > 20 * 1024 * 1024) throw new Error('文件过大（最大 20 MB）')

  const bytes = new Uint8Array(await file.arrayBuffer())
  const png = isPngBytes(bytes)
  let card = null
  let sourceKeyword = ''

  if (png) {
    const extracted = extractCardFromPng(bytes)
    if (!extracted) {
      throw new Error('这个 PNG 里没有找到 SillyTavern 角色卡元数据（chara / ccv3）。普通图片无法作为角色卡导入。')
    }
    card = extracted.card
    sourceKeyword = extracted.keyword
  } else {
    let text = textDecoder.decode(bytes).replace(/^\uFEFF/, '')
    try {
      card = JSON.parse(text)
    } catch {
      throw new Error('无法解析角色卡 JSON，请确认文件是有效的 Chara Card V1 / V2 / V3 文件')
    }
  }

  if (!card || typeof card !== 'object' || Array.isArray(card)) {
    throw new Error('无法识别角色卡数据：内容不是有效的 JSON 对象')
  }

  const hasData = card.data && typeof card.data === 'object' && !Array.isArray(card.data)
  const payload = hasData ? card.data : card
  const knownFields = [
    'name', 'description', 'personality', 'scenario', 'first_mes', 'mes_example',
    'creator_notes', 'system_prompt', 'post_history_instructions', 'alternate_greetings', 'tags',
  ]
  if (!knownFields.some((key) => typeof payload[key] === 'string' && payload[key].trim() !== '')) {
    throw new Error('不是有效的角色卡文件：缺少 name / description 等字段')
  }

  const name = (scalarText(payload.name) || '').trim() || fileBaseName(file.name) || '未命名角色'
  const spec = scalarText(card.spec) || (hasData ? 'chara_card_v2' : 'chara_card_v1')
  const specVersion = scalarText(card.spec_version) || (hasData ? '2.0' : '1.0')
  const tags = normalizeTags(payload.tags)
  const description = scalarText(payload.description) || ''
  const characterBook = payload.character_book && typeof payload.character_book === 'object' ? payload.character_book : null
  const previewImageUrl = png ? URL.createObjectURL(file) : null
  const flatDescription = description.replace(/\s+/g, ' ').trim()

  return {
    kind: 'character',
    file,
    isPng: png,
    card,
    payload,
    previewImageUrl,
    summary: {
      name,
      creator: scalarText(payload.creator) || scalarText(payload.author) || '未知创作者',
      version: scalarText(payload.character_version) || '—',
      spec,
      specVersion,
      sourceLabel: png ? `PNG · ${sourceKeyword || 'chara'} 元数据` : 'JSON 文件',
      tags,
      descriptionPreview:
        flatDescription.slice(0, 140) + (flatDescription.length > 140 ? '…' : ''),
      greetingCount: Array.isArray(payload.alternate_greetings)
        ? 1 + payload.alternate_greetings.filter((g) => typeof g === 'string' && g.trim() !== '').length
        : 1,
      hasFirstMessage: Boolean(scalarText(payload.first_mes)?.trim()),
      hasSystemPrompt: Boolean(scalarText(payload.system_prompt)?.trim()),
      bookEntriesCount: countBookEntries(characterBook),
      bookName: characterBook?.name || (countBookEntries(characterBook) ? `${name} 的世界书` : ''),
    },
  }
}

function toCardData(character) {
  const text = (value) => (typeof value === 'string' ? value : '')
  const tags =
    Array.isArray(character?.tags_raw) && character.tags_raw.length
      ? character.tags_raw.map(String)
      : Array.isArray(character?.tags)
        ? character.tags.map((tag) => (typeof tag === 'string' ? tag : tag?.name)).filter(Boolean)
        : []
  return {
    name: text(character?.name) || '未命名角色',
    description: text(character?.description),
    personality: text(character?.personality),
    scenario: text(character?.scenario),
    first_mes: text(character?.first_mes),
    mes_example: text(character?.mes_example),
    creator_notes: text(character?.creator_notes),
    system_prompt: text(character?.system_prompt),
    post_history_instructions: text(character?.post_history_instructions),
    alternate_greetings: Array.isArray(character?.alternate_greetings)
      ? character.alternate_greetings.filter((item) => typeof item === 'string')
      : [],
    tags,
    creator: text(character?.creator_name) || 'SillyTavernTool',
    character_version: text(character?.character_version),
    extensions: {},
  }
}

/**
 * 由后端角色卡记录构建 Chara Card V3 JSON。
 * @param {object} character 后端 CharacterResource
 * @param {{ worldBook?: object, entries?: object[] } | null} linkedBook 可选：把绑定的世界书内嵌进角色卡
 */
export function buildCharacterCardJson(character, linkedBook = null) {
  const data = toCardData(character)
  if (linkedBook?.worldBook && Array.isArray(linkedBook.entries) && linkedBook.entries.length) {
    data.character_book = buildCharacterBook(linkedBook.worldBook, linkedBook.entries)
  }
  return {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    data,
  }
}

/**
 * 导出角色卡（默认 PNG：图片 + 内嵌 chara / ccv3 元数据，与 SillyTavern 导出一致）。
 * @param {object} character
 * @param {{ worldBook?: object, entries?: object[], format?: 'png' | 'json' }} options
 * @returns {Promise<{ filename: string, format: 'png' | 'json', embeddedBook: boolean }>}
 */
export async function exportCharacterCard(character, { worldBook = null, entries = [], format = 'png' } = {}) {
  const card = buildCharacterCardJson(character, { worldBook, entries })
  const embeddedBook = Boolean(card.data.character_book)
  const filename = safeFileName(card.data.name, `character-${character?.id ?? 'card'}`)

  if (format === 'json') {
    downloadJson(`${filename}.json`, card)
    return { filename: `${filename}.json`, format: 'json', embeddedBook }
  }

  let basePng = null
  const imageUrl = character?.cover_url || character?.avatar_url
  if (imageUrl) {
    try {
      const fetched = await fetchImageBytes(imageUrl)
      if (isPngBytes(fetched)) {
        basePng = fetched
      } else {
        // 紧凑上传后的头像可能是 JPEG / WebP，导出 PNG 角色卡前先转成 PNG 底图。
        basePng = await imageBytesToPngBytes(fetched)
      }
    } catch {
      // 图片加载失败（例如外链失效 / CORS），回退到占位图
      basePng = null
    }
  }
  if (!basePng) {
    const seed = Number(character?.id) || 1
    const label = (card.data.name || '?').slice(0, 2)
    const svg = avatarSvg(seed, label)
    basePng = await svgDataUrlToPngBytes(svg)
  }

  const cardV2 = { ...card, spec: 'chara_card_v2', spec_version: '2.0' }
  const cardV3 = { ...card, spec: 'chara_card_v3', spec_version: '3.0' }
  const pngBytes = writeCardToPng(basePng, cardV2, cardV3)
  downloadBlob(`${filename}.png`, new Blob([pngBytes], { type: 'image/png' }))
  return { filename: `${filename}.png`, format: 'png', embeddedBook }
}
