import { useEffect, useRef, useState } from 'react'
import { Image as ImageIcon, Loader2, RefreshCw, X } from 'lucide-react'
import { chatsApi } from '../api/endpoints'

const STYLE_OPTIONS = [
  { value: 'auto', label: '自动匹配场景' },
  { value: 'anime', label: '日系动画插画' },
  { value: 'cinematic', label: '电影感概念艺术' },
  { value: 'realistic', label: '写实摄影' },
  { value: 'watercolor', label: '水彩插画' },
  { value: 'ink', label: '中国水墨' },
  { value: 'illustration', label: '精致插画' },
]

const ASPECT_OPTIONS = ['1:1', '3:4', '4:3', '2:3', '3:2', '16:9', '9:16', '21:9']

/** MiniMax image-01 官方默认输出像素（仅用于让画幅选择更直观） */
const ASPECT_SIZE_LABELS = {
  '1:1': '1:1 · 1024×1024',
  '3:4': '3:4 · 864×1152（竖）',
  '4:3': '4:3 · 1152×864（横）',
  '2:3': '2:3 · 832×1248（竖）',
  '3:2': '3:2 · 1248×832（横）',
  '16:9': '16:9 · 1280×720（横）',
  '9:16': '9:16 · 720×1280（竖）',
  '21:9': '21:9 · 1344×576（宽幅）',
}

/**
 * 生图提示词编译弹窗：
 * 打开时根据当前回复 + 上下文 + 角色外观设定自动编译提示词；
 * 可切换画风 / 补充要求重新编译，确认或修改正向、负面提示词后再生成图片。
 * 已生成过图片时进入「重新生成」模式：沿用上次提示词与画幅，不再自动花钱编译；
 * 用户可以修改提示词、重新选择尺寸 / 画幅后再提交。
 * 提示词编译与生图是两次独立计费：编译按对话 token，生成按图片单价。
 */
export default function ImagePromptModal({
  open,
  sessionId,
  messageId,
  imageModel,
  aspectDefault = '1:1',
  aspectOptions,
  mode = 'create',
  initial = null,
  pending = false,
  error = '',
  onClose,
  onSubmit,
}) {
  const [style, setStyle] = useState('auto')
  const [hint, setHint] = useState('')
  const [aspect, setAspect] = useState(aspectDefault)
  const [prompt, setPrompt] = useState('')
  const [negative, setNegative] = useState('')
  const [summary, setSummary] = useState('')
  const [compilerModel, setCompilerModel] = useState('')
  const [billing, setBilling] = useState(null)
  const [compiled, setCompiled] = useState(false)
  const [compiling, setCompiling] = useState(false)
  const [compileError, setCompileError] = useState('')
  const requestSeq = useRef(0)
  const isRegenerate = mode === 'regenerate'

  const runCompile = async (nextStyle, nextHint) => {
    if (!sessionId || !messageId) return
    const seq = ++requestSeq.current
    setCompiling(true)
    setCompileError('')
    try {
      const result = await chatsApi.compileMessageImagePrompt(sessionId, messageId, {
        style: nextStyle || 'auto',
        ...(String(nextHint || '').trim() ? { hint: String(nextHint).trim() } : {}),
      })
      if (seq !== requestSeq.current) return
      setPrompt(result?.prompt || '')
      setNegative(result?.negative || '')
      setSummary(result?.summary || '')
      setCompilerModel(result?.compiler_model || '')
      setBilling(result?.billing || null)
      setCompiled(true)
      setStyle(result?.style || nextStyle || 'auto')
    } catch (err) {
      if (seq !== requestSeq.current) return
      setCompileError(err?.message || '提示词编译失败，请稍后重试')
    } finally {
      if (seq === requestSeq.current) setCompiling(false)
    }
  }

  useEffect(() => {
    if (!open) return undefined
    const seed = initial && typeof initial === 'object' ? initial : null
    const seedPrompt = String(seed?.prompt || '').trim()
    setStyle(seed?.style || 'auto')
    setHint('')
    setAspect(seed?.aspect || aspectDefault || '1:1')
    setPrompt(seedPrompt)
    setNegative(seedPrompt ? String(seed?.negative || '') : '')
    setSummary('')
    setCompilerModel('')
    setBilling(null)
    setCompiled(seedPrompt ? Boolean(seed?.compiled) : false)
    setCompileError('')
    setCompiling(false)
    // 重新生成复用已编译的提示词，不再自动调用计费编译；仅首次生成时自动编译。
    // 旧配图没有保存提示词时留空，由用户点击「重新编译」显式触发。
    if (!seedPrompt && mode !== 'regenerate') void runCompile(seed?.style || 'auto', '')
    return () => {
      // 关闭后忽略仍在进行的编译响应（服务端调用本身不会因关闭弹窗而取消计费）
      requestSeq.current += 1
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sessionId, messageId, mode])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !pending && !compiling) onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, pending, compiling, onClose])

  if (!open) return null

  const ratios = (Array.isArray(aspectOptions) && aspectOptions.length ? aspectOptions : ASPECT_OPTIONS)
    .filter((item) => typeof item === 'string' && item)
    .filter((item, index, list) => list.indexOf(item) === index)
  if (aspect && !ratios.includes(aspect)) ratios.push(aspect)

  const billingText = billing
    ? [
        billing.points ? `${billing.points} 点` : '',
        billing.coins ? `${billing.coins} 金币` : '',
        billing.diamonds ? `${billing.diamonds} 钻石` : '',
      ]
        .filter(Boolean)
        .join(' / ')
    : ''
  const canGenerate = Boolean(prompt.trim()) && !compiling && !pending

  const handleGenerate = async () => {
    if (!canGenerate) return
    const created = await onSubmit?.({
      model: imageModel || undefined,
      aspect_ratio: aspect,
      prompt: prompt.trim(),
      negative_prompt: negative.trim() || undefined,
      style,
      prompt_optimizer: false,
      prompt_compiled: Boolean(compiled),
      n: 1,
    })
    if (created) onClose?.()
  }

  return (
    <div
      className="usdt-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending && !compiling) onClose?.()
      }}
    >
      <div
        className="usdt-modal image-prompt-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="image-prompt-title"
      >
        <header className="usdt-modal-head">
          <div className="usdt-modal-title">
            <span className="usdt-modal-icon">
              <ImageIcon size={18} />
            </span>
            <div>
              <h2 id="image-prompt-title">
                {isRegenerate ? '调整并重新生成图片' : 'AI 编译生图提示词'}
              </h2>
              <p>
                {isRegenerate
                  ? '沿用上次提示词，可修改提示词、重新选择图片尺寸后再生成'
                  : '根据当前回复、最近对话与角色外观设定生成画面提示词，可预览修改后再出图'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="ip-close"
            onClick={() => !pending && !compiling && onClose?.()}
            disabled={pending || compiling}
            aria-label="关闭生图提示词弹窗"
          >
            <X size={16} />
          </button>
        </header>

        <div className="usdt-body ip-body">
          <div className="ip-grid">
            <label className="ip-field">
              <span>画面风格</span>
              <select
                className="ip-select"
                value={style}
                onChange={(event) => {
                  const next = event.target.value
                  setStyle(next)
                  void runCompile(next, hint)
                }}
                disabled={compiling || pending}
                aria-label="生图画风"
              >
                {STYLE_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="ip-field">
              <span>
                图片尺寸
                <small>画幅比例</small>
              </span>
              <select
                className="ip-select"
                value={aspect}
                onChange={(event) => setAspect(event.target.value)}
                disabled={compiling || pending}
                aria-label="生图图片尺寸与画幅比例"
              >
                {ratios.map((item) => (
                  <option key={item} value={item}>
                    {ASPECT_SIZE_LABELS[item] || item}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="ip-field">
            <span>生图模型</span>
            <div className="ip-static">{imageModel || '默认生图模型'}</div>
          </div>

          <div className="ip-field">
            <span>补充画面要求（可选）</span>
            <div className="ip-hint-row">
              <input
                className="ip-input"
                type="text"
                value={hint}
                onChange={(event) => setHint(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !compiling && !pending) {
                    event.preventDefault()
                    void runCompile(style, hint)
                  }
                }}
                maxLength={500}
                placeholder="例如：雨夜、逆光、回眸、暖色灯光…"
                disabled={compiling || pending}
                aria-label="补充画面要求"
              />
              <button
                type="button"
                className="btn btn-ghost ip-recompile"
                onClick={() => void runCompile(style, hint)}
                disabled={compiling || pending}
              >
                <RefreshCw size={13} className={compiling ? 'is-spin' : ''} />
                重新编译
              </button>
            </div>
          </div>

          {compiling && !prompt ? (
            <div className="ip-loading" role="status">
              <Loader2 size={16} className="is-spin" />
              正在分析剧情与角色外观，编译提示词…
            </div>
          ) : null}

          {summary ? <p className="ip-summary">画面概述：{summary}</p> : null}

          <label className="ip-field">
            <span>
              正向提示词
              <small>{prompt.length} / 1200</small>
            </span>
            <textarea
              className="ip-textarea ip-textarea-prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              rows={Math.min(18, Math.max(6, Math.ceil(prompt.length / 58)))}
              maxLength={1200}
              placeholder={
                compiling
                  ? '正在编译提示词…'
                  : isRegenerate
                    ? '这张旧配图没有保存提示词，点击上方「重新编译」生成提示词'
                    : '编译完成后可在这里直接修改提示词'
              }
              disabled={compiling || pending}
              aria-label="生图正向提示词"
            />
          </label>

          <label className="ip-field">
            <span>
              负面提示词
              <small>{negative.length} / 300</small>
            </span>
            <textarea
              className="ip-textarea ip-textarea-negative"
              value={negative}
              onChange={(event) => setNegative(event.target.value)}
              rows={Math.min(6, Math.max(2, Math.ceil(negative.length / 72)))}
              maxLength={300}
              placeholder="不希望出现的元素，例如：text, watermark, extra fingers"
              disabled={compiling || pending}
              aria-label="生图负面提示词"
            />
          </label>

          {compiling && prompt ? (
            <p className="ip-status" role="status">
              <Loader2 size={13} className="is-spin" /> 正在按新风格重新编译…
            </p>
          ) : null}
          {compileError ? (
            <p className="ip-error" role="alert">
              {compileError}
            </p>
          ) : null}
          {error ? (
            <p className="ip-error" role="alert">
              {error}
            </p>
          ) : null}
          {billing ? (
            <p className="ip-meta">
              提示词编译消耗 {billingText}
              {billing.usage_source === 'estimated' ? '（按估算用量）' : ''}
              {compilerModel ? ` · ${compilerModel}` : ''}；生成图片另按张计费
            </p>
          ) : null}
        </div>

        <footer className="usdt-modal-foot">
          <span className="ip-foot-note">
            {pending ? '正在生成图片，通常需要 15–35 秒…' : '提示词编译与生图分别计费；金币优先，不足再扣钻石'}
          </span>
          <div className="ip-foot-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => !pending && !compiling && onClose?.()}
              disabled={pending || compiling}
            >
              取消
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleGenerate}
              disabled={!canGenerate}
            >
              {pending ? <Loader2 size={14} className="is-spin" /> : <ImageIcon size={14} />}
              {pending ? '生成中…' : isRegenerate ? '重新生成' : '生成图片'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
