import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  ContactRound,
  FileJson,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react'
import { toast } from '../../../components/kit'
import { adminApi } from '../../../api/admin'
import { invalidateAdmin } from '../../../api/queryKeys'
import {
  CHARACTER_FILE_ACCEPT,
  PRESET_FILE_ACCEPT,
  WORLDBOOK_FILE_ACCEPT,
  buildCompactCharacterForm,
  formatFileSize,
  parseCharacterFile,
  parsePresetFile,
  parseWorldBookFile,
  shouldUseCompactUpload,
} from '../io'

const KIND_CONFIG = {
  character: {
    title: '导入角色卡',
    subtitle: '支持 SillyTavern 角色卡 .png（内嵌 V2 / V3 数据）或 Chara Card .json',
    icon: ContactRound,
    accept: CHARACTER_FILE_ACCEPT,
    parse: parseCharacterFile,
    submitLabel: '导入角色卡',
    hint: '支持 Chara Card V1 / V2 / V3；内嵌 character_book 会自动创建世界书并绑定为角色默认世界书。',
  },
  worldbook: {
    title: '导入世界书',
    subtitle: '支持 SillyTavern 世界书导出的 .json（World Info / Lorebook）',
    icon: BookOpenText,
    accept: WORLDBOOK_FILE_ACCEPT,
    parse: parseWorldBookFile,
    submitLabel: '导入世界书',
    hint: '兼容 SillyTavern World Info、character_book，以及 Risu / NovelAI / Agnai 常见格式；书与条目一次性事务写入。',
  },
  preset: {
    title: '导入预设',
    subtitle: '支持 SillyTavern Chat Completion 预设与 Prompt Manager 导出的 .json',
    icon: SlidersHorizontal,
    accept: PRESET_FILE_ACCEPT,
    parse: parsePresetFile,
    submitLabel: '导入预设',
    hint: '采样参数 / prompts / prompt_order 等会按字段保存；代理、自定义端点、密钥等敏感字段会自动剔除。',
  },
}

function formatNumber(value) {
  if (value === null || value === undefined || value === '') return '—'
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  return Number.isInteger(num) ? String(num) : String(Math.round(num * 100) / 100)
}

function FileMeta({ file, preview, onReplace }) {
  const Icon = preview.isPng ? ImageIcon : FileJson
  return (
    <div className="adm-import-file">
      <span className="adm-import-file-icon">
        <Icon size={18} />
      </span>
      <div className="adm-import-file-text">
        <strong title={file.name}>{file.name}</strong>
        <small>
          {formatFileSize(file.size)} · {preview.summary.formatLabel || preview.summary.sourceLabel}
        </small>
      </div>
      <button type="button" className="adm-import-replace" onClick={onReplace}>
        <RefreshCw size={13} />
        重新选择
      </button>
    </div>
  )
}

function CharacterPreview({ preview }) {
  const { summary, previewImageUrl } = preview
  return (
    <div className="adm-import-preview">
      <div className="adm-import-card">
        <div className="adm-import-portrait">
          {previewImageUrl ? (
            <img src={previewImageUrl} alt={`${summary.name} 角色卡预览`} />
          ) : (
            <span className="adm-import-portrait-fallback">
              <ContactRound size={32} />
            </span>
          )}
        </div>
        <div className="adm-import-card-main">
          <div className="adm-import-card-title">
            <h3>{summary.name}</h3>
            <span className="adm-import-chip is-violet">{summary.sourceLabel}</span>
          </div>
          <p className="adm-import-card-sub">
            创作者 {summary.creator} · 版本 {summary.version} · {summary.spec} {summary.specVersion}
          </p>
          {summary.tags.length ? (
            <div className="adm-import-tags">
              {summary.tags.slice(0, 12).map((tag) => (
                <span key={tag} className="adm-import-tag">
                  {tag}
                </span>
              ))}
              {summary.tags.length > 12 ? <span className="adm-import-tag">+{summary.tags.length - 12}</span> : null}
            </div>
          ) : null}
          {summary.descriptionPreview ? <p className="adm-import-desc">{summary.descriptionPreview}</p> : null}
        </div>
      </div>

      <div className="adm-import-stats">
        <div>
          <span>开场白</span>
          <b>{summary.greetingCount} 条</b>
        </div>
        <div>
          <span>首条消息</span>
          <b>{summary.hasFirstMessage ? '已包含' : '无'}</b>
        </div>
        <div>
          <span>角色专属提示词</span>
          <b>{summary.hasSystemPrompt ? '已包含' : '无'}</b>
        </div>
        <div>
          <span>内嵌世界书</span>
          <b>{summary.bookEntriesCount ? `${summary.bookEntriesCount} 条` : '无'}</b>
        </div>
      </div>

      {summary.bookEntriesCount > 0 ? (
        <p className="adm-import-note is-ok">
          <CheckCircle2 size={15} />
          检测到内嵌世界书「{summary.bookName}」（{summary.bookEntriesCount} 条）——导入角色卡时会自动创建并绑定为默认世界书。
        </p>
      ) : null}
    </div>
  )
}

function WorldBookPreview({ preview }) {
  const { summary } = preview
  return (
    <div className="adm-import-preview">
      <div className="adm-import-title-row">
        <div>
          <h3>{summary.name}</h3>
          {summary.description ? <p className="adm-import-card-sub">{summary.description}</p> : null}
        </div>
        <span className="adm-import-chip is-amber">{summary.formatLabel}</span>
      </div>

      <div className="adm-import-stats is-five">
        <div>
          <span>条目总数</span>
          <b>{summary.entryCount} 条</b>
        </div>
        <div>
          <span>常驻注入</span>
          <b>{summary.constantCount} 条</b>
        </div>
        <div>
          <span>关键词触发</span>
          <b>{summary.keywordCount} 条</b>
        </div>
        <div>
          <span>已停用</span>
          <b>{summary.disabledCount} 条</b>
        </div>
        <div>
          <span>关键词总数</span>
          <b>{summary.totalKeys} 个</b>
        </div>
      </div>

      {summary.warnings.map((warning) => (
        <p key={warning} className="adm-import-note is-warn">
          <AlertTriangle size={15} />
          {warning}
        </p>
      ))}

      {summary.samples.length ? (
        <div className="adm-import-samples">
          <p className="adm-import-samples-title">条目预览（前 {summary.samples.length} 条）</p>
          <ul>
            {summary.samples.map((entry) => (
              <li key={entry.uid}>
                <div className="adm-import-sample-head">
                  <b>{entry.title}</b>
                  <span>uid #{entry.uid}</span>
                  {entry.disabled ? <em className="is-off">已停用</em> : null}
                  {entry.constant ? <em className="is-on">常驻</em> : null}
                </div>
                {entry.keys.length ? (
                  <div className="adm-import-sample-keys">
                    {entry.keys.slice(0, 8).map((key) => (
                      <span key={key}>{key}</span>
                    ))}
                    {entry.keys.length > 8 ? <span>+{entry.keys.length - 8}</span> : null}
                  </div>
                ) : null}
                {entry.preview ? <p>{entry.preview}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function PresetPreview({ preview }) {
  const { summary } = preview
  const statItems = [
    ['Temperature', summary.temperature],
    ['Top P', summary.topP],
    ['Max Tokens', summary.maxTokens],
  ]
  return (
    <div className="adm-import-preview">
      <div className="adm-import-title-row">
        <div>
          <h3>{summary.name}</h3>
          <p className="adm-import-card-sub">将创建为新的模型预设（草稿，不默认公开）</p>
        </div>
        <span className="adm-import-chip is-cyan">{summary.formatLabel}</span>
      </div>

      <div className="adm-import-stats">
        {statItems.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <b>{formatNumber(value)}</b>
          </div>
        ))}
      </div>
      <div className="adm-import-stats is-three">
        <div>
          <span>提示词块</span>
          <b>{summary.promptCount} 个</b>
        </div>
        <div>
          <span>排序分组</span>
          <b>{summary.orderGroups} 组</b>
        </div>
        <div>
          <span>扩展参数</span>
          <b>{summary.parameterCount} 项</b>
        </div>
      </div>

      {summary.warnings.map((warning) => (
        <p key={warning} className="adm-import-note is-warn">
          <AlertTriangle size={15} />
          {warning}
        </p>
      ))}
      <p className="adm-import-note">
        <CheckCircle2 size={15} />
        导入后可在预设列表点击「编辑」继续调整名称、绑定 API 连接或修改 JSON 参数；采样参数等其余字段保存在「生成参数」中。
      </p>
    </div>
  )
}

/**
 * 通用文件导入弹窗：拖拽 / 选择文件 → 本地解析校验 → 预览摘要 → 导入到后端。
 * kind: 'character' | 'worldbook' | 'preset'
 */
export default function FileImportModal({ kind = 'character', onClose }) {
  const config = KIND_CONFIG[kind] || KIND_CONFIG.character
  const Icon = config.icon
  const queryClient = useQueryClient()
  const inputRef = useRef(null)
  const previewUrlRef = useRef(null)
  const titleId = `adm-import-title-${kind}`

  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [preview, setPreview] = useState(null)
  const [parseError, setParseError] = useState('')
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState('')
  const busy = parsing || importing

  const revokePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
  }

  useEffect(() => {
    const previous = document.activeElement
    const first = document.querySelector('.adm-import-drop[data-autofocus], .adm-import-replace')
    if (first instanceof HTMLElement) first.focus({ preventScroll: true })
    return () => {
      revokePreview()
      if (previous instanceof HTMLElement && document.contains(previous)) {
        previous.focus?.({ preventScroll: true })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !importing) onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [importing, onClose])

  const acceptFile = async (file) => {
    if (!file || parsing || importing) return
    setParseError('')
    setImportError('')
    setPreview(null)
    revokePreview()
    setParsing(true)
    try {
      const parsed = await config.parse(file)
      if (parsed.previewImageUrl) previewUrlRef.current = parsed.previewImageUrl
      setPreview(parsed)
    } catch (err) {
      setParseError(err?.message || '文件解析失败，请确认文件格式')
    } finally {
      setParsing(false)
    }
  }

  const handleInputChange = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    acceptFile(file)
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    if (busy) return
    const files = event.dataTransfer?.files
    if (files?.length) acceptFile(files[0])
  }

  const resetFile = () => {
    if (importing) return
    revokePreview()
    setPreview(null)
    setParseError('')
    setImportError('')
    window.requestAnimationFrame(() => inputRef.current?.click())
  }

  const handleSubmit = async () => {
    if (!preview || importing) return
    setImporting(true)
    setImportError('')
    try {
      if (kind === 'character') {
        // 大文件先压缩卡数据、重编码头像再上传；小文件保持原样上传。
        const compactForm = shouldUseCompactUpload(preview.file)
          ? await buildCompactCharacterForm(preview)
          : null
        if (compactForm) {
          await adminApi.importCharacterCompact(compactForm)
        } else {
          await adminApi.importCharacterFile(preview.file)
        }
        toast(`角色卡「${preview.summary.name}」已导入`)
      } else if (kind === 'worldbook') {
        await adminApi.importWorldBook({ content: preview.rawText, name: preview.parsed.name })
        toast(`世界书「${preview.summary.name}」已导入（${preview.summary.entryCount} 条）`)
      } else {
        await adminApi.create('presets', preview.payload)
        toast(`预设「${preview.summary.name}」已导入`)
      }
      await invalidateAdmin(queryClient)
      onClose?.()
    } catch (err) {
      const message =
        err?.code === 'TIMEOUT'
          ? '上传超时：文件较大或当前网络较慢，请稍后重试'
          : err?.message || '导入失败，请稍后重试'
      setImportError(message)
    } finally {
      setImporting(false)
    }
  }

  return (
    <div
      className="stt-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !importing) onClose?.()
      }}
    >
      <div
        className="stt-modal is-wide adm-import-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="stt-modal-head">
          <div className="stt-modal-heading">
            <span className="stt-modal-icon">
              <Icon size={18} strokeWidth={1.8} />
            </span>
            <div className="stt-modal-titles">
              <h2 id={titleId}>{config.title}</h2>
              <p>{config.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="关闭"
            disabled={importing}
            onClick={() => !importing && onClose?.()}
          >
            <X size={18} />
          </button>
        </header>

        <div className="stt-modal-body adm-import-body">
          <input
            ref={inputRef}
            type="file"
            className="adm-import-input"
            accept={config.accept}
            onChange={handleInputChange}
            tabIndex={-1}
            aria-hidden="true"
          />

          {importError ? (
            <div className="stt-alert is-danger" role="alert">
              <AlertTriangle size={16} />
              <span>{importError}</span>
            </div>
          ) : null}

          {!preview ? (
            <>
              <button
                type="button"
                className={`adm-import-drop${dragging ? ' is-dragging' : ''}${parsing ? ' is-parsing' : ''}`}
                data-autofocus
                disabled={parsing}
                onClick={() => !parsing && inputRef.current?.click()}
                onDragEnter={(event) => {
                  event.preventDefault()
                  if (!busy) setDragging(true)
                }}
                onDragOver={(event) => {
                  event.preventDefault()
                  if (!busy) setDragging(true)
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false)
                }}
                onDrop={handleDrop}
              >
                <span className="adm-import-drop-icon">
                  {parsing ? <Loader2 size={24} className="stt-spin" /> : <Upload size={24} />}
                </span>
                <span className="adm-import-drop-title">
                  {parsing ? '正在解析文件…' : dragging ? '松开鼠标即可选择文件' : '拖拽文件到这里，或点击选择文件'}
                </span>
                <span className="adm-import-drop-sub">
                  {kind === 'character' ? 'PNG（内嵌角色卡数据）或 JSON · 最大 20 MB' : 'JSON 文件 · 最大 20 MB'}
                </span>
                <span className="adm-import-drop-formats">
                  {kind === 'character'
                    ? ['.png', '.json']
                    : kind === 'worldbook'
                      ? ['.json · World Info', 'character_book', 'Risu / NovelAI / Agnai']
                      : ['.json · Chat Completion', 'Prompt Manager 导出']}
                </span>
              </button>
              {parseError ? (
                <div className="stt-alert is-danger adm-import-parse-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>{parseError}</span>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <FileMeta file={preview.file} preview={preview} onReplace={resetFile} />
              {kind === 'character' ? <CharacterPreview preview={preview} /> : null}
              {kind === 'worldbook' ? <WorldBookPreview preview={preview} /> : null}
              {kind === 'preset' ? <PresetPreview preview={preview} /> : null}
              {parseError ? (
                <div className="stt-alert is-danger adm-import-parse-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>{parseError}</span>
                </div>
              ) : null}
            </>
          )}
        </div>

        <footer className="stt-modal-foot">
          <span className="stt-foot-note">{config.hint}</span>
          <div className="stt-foot-actions">
            <button type="button" className="btn btn-ghost" disabled={importing} onClick={() => !importing && onClose?.()}>
              取消
            </button>
            <button
              type="button"
              className="btn btn-primary adm-import-submit"
              disabled={!preview || busy}
              onClick={handleSubmit}
            >
              {importing ? <Loader2 size={15} className="stt-spin" /> : <Upload size={15} />}
              {importing ? '正在导入…' : config.submitLabel}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
