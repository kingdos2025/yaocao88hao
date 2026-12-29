import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Image as ImageIcon, Loader2, RefreshCw, X } from 'lucide-react'
import { chatsApi } from '../api/endpoints'
import { queryKeys } from '../api/queryKeys'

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
 * 生图参数编辑弹窗（图片生成完成后的手动微调入口）：
 * - 首次「生成图片」由后端静默编译提示词并直接出图，不经过本弹窗；
 * - 用户对配图不满意时点「编辑参数」，回填上次的提示词 / 画幅 / 画风；
 * - 可直接修改提示词或画幅，也可切换画风 / 补充要求后重新编译（按对话 token 计费）；
 * - 点击「重新生成」后按张计费，沿用当前表单参数出图。
 */
export default function ImagePromptModal({
  open,
  sessionId,
  messageId,
  imageModel,
  aspectDefault = '1:1',
  aspectOptions,
  initial = null,
  pending = false,
  error = '',
  onClose,
  onSubmit,
}) {
  const queryClient = useQueryClient()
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
      // 生图提示词编译本身按对话模型 token 计费，成功后也要立刻刷新钱包。
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet })
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks })
    }
  }

  // 打开时回填当前配图的提示词与参数；编辑参数不自动调用计费编译。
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
    requestSeq.current += 1
    return () => {
      // 关闭后忽略仍在进行的编译响应（服务端调用本身不会因关闭弹窗而取消计费）
      requestSeq.current += 1
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sessionId, messageId])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !pending && !compiling) onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, pending, compiling, onClose])

  // 弹窗打开期间锁定页面滚动，避免移动端穿透滚动背景
  useEffect(() => {
    if (!open) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [open])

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
      prompt_compiled: Boolean(compiled),
      n: 1,
    })
    if (created) onClose?.()
  }

  // 通过 Portal 挂载到 body：避免聊天气泡的 transform / overflow 使 fixed 弹窗错位或被裁切
  return createPortal(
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
              <h2 id="image-prompt-title">编辑生图参数</h2>
              <p>提示词、画幅可直接修改；切换画风或重新编译会更新提示词</p>
            </div>
          </div>
          <button
            type="button"
            className="ip-close"
            onClick={() => !pending && !compiling && onClose?.()}
            disabled={pending || compiling}
            aria-label="关闭生图参数弹窗"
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
            <span>
              补充画面要求（可选）
              <small>修改后在编译时生效</small>
            </span>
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
              <b>正向提示词</b>
              <small>{prompt.length} / 1200</small>
            </span>
            <textarea
              className="ip-textarea ip-textarea-prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              rows={Math.min(18, Math.max(5, Math.ceil(prompt.length / 58)))}
              maxLength={1200}
              placeholder={
                compiling
                  ? '正在编译提示词…'
                  : '这张配图没有保存提示词，点击上方「重新编译」生成提示词'
              }
              disabled={compiling || pending}
              aria-label="生图正向提示词"
            />
          </label>

          <label className="ip-field">
            <span>
              <b>负面提示词</b>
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
              本次重新编译消耗 {billingText}
              {billing.usage_source === 'estimated' ? '（按估算用量）' : ''}
              {compilerModel ? ` · ${compilerModel}` : ''}；重新生成图片另按张计费
            </p>
          ) : null}
        </div>

        <footer className="usdt-modal-foot">
          <span className="ip-foot-note">
            {pending
              ? '正在生成图片，通常需要 15–45 秒…'
              : '切换画风 / 重新编译按 token 另计费，重新生成按张计费'}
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
              {pending ? '生成中…' : '重新生成'}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
