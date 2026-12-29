import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  BookOpenText,
  Check,
  Clock,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Shirt,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react'
import { streamSseGet } from '../api/client'
import { creativeApi } from '../api/endpoints'
import { queryKeys } from '../api/queryKeys'
import { resolveApiAsset } from '../config'
import OutfitLibrary from './OutfitLibrary'

const ACTIVE_STATUSES = new Set(['queued', 'planning', 'generating'])
const TERMINAL_STATUSES = new Set(['completed', 'partial', 'failed', 'cancelled'])
const STATUS_LABELS = {
  queued: '排队中',
  planning: '解析中',
  planned: '待生成',
  generating: '生成中',
  pending: '待生成',
  running: '生成中',
  completed: '已完成',
  partial: '部分完成',
  failed: '失败',
  cancelled: '已取消',
}
const TABS = [
  { key: 'storyboard', label: 'AI 分镜', icon: ImageIcon },
  { key: 'manga', label: 'AI 漫画', icon: BookOpenText },
  { key: 'voice', label: '角色配音', icon: Volume2 },
  { key: 'outfits', label: '服装库', icon: Shirt },
]
const ASPECT_OPTIONS = ['1:1', '16:9', '4:3', '3:2', '2:3', '3:4', '9:16', '21:9']

function StatusPill({ status }) {
  return (
    <span className={`creative-pill is-status status-${status}`}>
      {ACTIVE_STATUSES.has(status) || status === 'running' ? <Loader2 size={11} className="is-spin" /> : null}
      {STATUS_LABELS[status] || status}
    </span>
  )
}

function RunHeader({ run, busy, onCancel, onGenerateAll }) {
  const done = Number(run.completed_items || 0) + Number(run.failed_items || 0)
  const total = Number(run.total_items || 0)
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
  return (
    <div className="creative-run-head">
      <div className="creative-run-meta">
        <StatusPill status={run.status} />
        {total > 0 ? <small>已完成 {run.completed_items}/{total}{run.failed_items ? ` · 失败 ${run.failed_items}` : ''}</small> : null}
        {run.model ? <small>{run.model}</small> : null}
      </div>
      {total > 0 ? (
        <div className="creative-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <i style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      <div className="creative-run-actions">
        {!TERMINAL_STATUSES.has(run.status) && !ACTIVE_STATUSES.has(run.status) && total > 0 ? (
          <button type="button" className="creative-btn primary" onClick={onGenerateAll} disabled={Boolean(busy)}>
            {busy ? <Loader2 size={14} className="is-spin" /> : <Sparkles size={14} />}
            {run.completed_items ? '生成剩余项' : '全部生成'}
          </button>
        ) : null}
        {['queued', 'planning', 'generating', 'planned'].includes(run.status) ? (
          <button type="button" className="creative-btn" onClick={onCancel} disabled={Boolean(busy)}>
            <Square size={13} /> 取消任务
          </button>
        ) : null}
      </div>
      {run.error ? <p className="creative-error" role="alert">{run.error}</p> : null}
    </div>
  )
}

function ItemStatusButton({ item, busy, onClick, onRegenerate = null, regenerateLabel = '重做' }) {
  const working = ['queued', 'running'].includes(item.status)
  if (item.status === 'completed') {
    return (
      <span className="creative-item-done-wrap">
        <span className="creative-item-done"><Check size={13} /> 已完成</span>
        {onRegenerate ? (
          <button type="button" className="creative-btn creative-btn-sm" onClick={onRegenerate} disabled={Boolean(busy)}>
            {busy ? <Loader2 size={13} className="is-spin" /> : <RefreshCw size={13} />}
            {regenerateLabel}
          </button>
        ) : null}
      </span>
    )
  }
  return (
    <button type="button" className="creative-btn creative-btn-sm" onClick={onClick} disabled={working || Boolean(busy)}>
      {working ? <Loader2 size={13} className="is-spin" /> : item.status === 'failed' ? <RefreshCw size={13} /> : <Play size={13} />}
      {working ? '生成中…' : item.status === 'failed' ? '重试本项' : '生成'}
    </button>
  )
}

function ItemEditor({ item, busy, onSave }) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState(item.title || '')
  const [prompt, setPrompt] = useState(item.prompt || '')
  const [negative, setNegative] = useState(item.negative || '')
  const [caption, setCaption] = useState(item.spec?.caption || '')
  const [script, setScript] = useState(item.spec?.script || '')
  const [speaker, setSpeaker] = useState(item.spec?.speaker || '')
  const [dialogue, setDialogue] = useState(Array.isArray(item.spec?.dialogue) ? item.spec.dialogue : [])

  const reset = () => {
    setTitle(item.title || '')
    setPrompt(item.prompt || '')
    setNegative(item.negative || '')
    setCaption(item.spec?.caption || '')
    setScript(item.spec?.script || '')
    setSpeaker(item.spec?.speaker || '')
    setDialogue(Array.isArray(item.spec?.dialogue) ? item.spec.dialogue.map((line) => ({ ...line })) : [])
  }

  const submit = async () => {
    if (saving) return
    setSaving(true)
    let payload
    if (item.type === 'clip') {
      payload = { title, speaker, script }
    } else {
      payload = { title, prompt, negative }
      if (item.type === 'shot') payload.caption = caption
      if (item.type === 'panel') {
        payload.dialogue = dialogue
          .filter((line) => String(line.text || '').trim())
          .map((line) => ({
            speaker: String(line.speaker || '').trim(),
            text: String(line.text || '').trim(),
            kind: line.kind || 'speech',
          }))
      }
    }
    const saved = await onSave(payload)
    setSaving(false)
    if (saved) setOpen(false)
  }

  if (!open) {
    return (
      <button
        type="button"
        className="creative-edit-toggle"
        onClick={() => {
          reset()
          setOpen(true)
        }}
        disabled={busy || ['queued', 'running'].includes(item.status)}
      >
        <Pencil size={12} /> {item.type === 'clip' ? '修改台词' : item.type === 'panel' ? '修改提示词 / 气泡' : '修改提示词'}
      </button>
    )
  }

  return (
    <div className="creative-editor">
      <label className="creative-field">
        <span>标题</span>
        <input className="creative-input" value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} />
      </label>
      {item.type === 'clip' ? (
        <>
          <label className="creative-field">
            <span>说话人（旁白留空）</span>
            <input className="creative-input" value={speaker} maxLength={60} onChange={(event) => setSpeaker(event.target.value)} />
          </label>
          <label className="creative-field">
            <span>朗读台词</span>
            <textarea className="creative-textarea" rows={3} value={script} maxLength={500} onChange={(event) => setScript(event.target.value)} />
          </label>
        </>
      ) : (
        <>
          {item.type === 'shot' ? (
            <label className="creative-field">
              <span>镜头说明</span>
              <input className="creative-input" value={caption} maxLength={300} onChange={(event) => setCaption(event.target.value)} />
            </label>
          ) : null}
          <label className="creative-field">
            <span>画面提示词（英文自然语言）</span>
            <textarea className="creative-textarea" rows={4} value={prompt} maxLength={1500} onChange={(event) => setPrompt(event.target.value)} />
          </label>
          <label className="creative-field">
            <span>负面提示词</span>
            <textarea className="creative-textarea" rows={2} value={negative} maxLength={600} onChange={(event) => setNegative(event.target.value)} />
          </label>
          {item.type === 'panel' ? (
            <div className="creative-field">
              <span>叠加气泡文案（最多 4 条）</span>
              {dialogue.map((line, index) => (
                <div key={`${index}-${line.kind || 'speech'}`} className="creative-dialogue-edit-row">
                  <input
                    className="creative-input"
                    value={line.speaker || ''}
                    maxLength={60}
                    placeholder="说话人"
                    aria-label={`第 ${index + 1} 条说话人`}
                    onChange={(event) => setDialogue((prev) => prev.map((itemLine, i) => i === index ? { ...itemLine, speaker: event.target.value } : itemLine))}
                  />
                  <input
                    className="creative-input"
                    value={line.text || ''}
                    maxLength={100}
                    placeholder={line.kind === 'narration' ? '旁白文字' : '对白文字'}
                    aria-label={`第 ${index + 1} 条气泡文字`}
                    onChange={(event) => setDialogue((prev) => prev.map((itemLine, i) => i === index ? { ...itemLine, text: event.target.value } : itemLine))}
                  />
                  <button
                    type="button"
                    className="creative-icon-btn creative-dialogue-remove"
                    aria-label={`删除第 ${index + 1} 条气泡`}
                    onClick={() => setDialogue((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
              {dialogue.length < 4 ? (
                <button
                  type="button"
                  className="creative-btn creative-btn-sm"
                  onClick={() => setDialogue((prev) => [...prev, { speaker: '', text: '', kind: 'speech' }])}
                >
                  <Plus size={12} /> 添加气泡
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      )}
      <div className="creative-box-actions">
        <button type="button" className="creative-btn primary" onClick={submit} disabled={saving || Boolean(busy)}>
          {saving ? <Loader2 size={13} className="is-spin" /> : <Check size={13} />} 保存修改
        </button>
        <button type="button" className="creative-btn" onClick={() => setOpen(false)} disabled={saving}>
          <X size={13} /> 取消
        </button>
        {item.status === 'completed' && item.type !== 'clip' ? <small>修改提示词后旧图会失效，需要重新生成。</small> : null}
      </div>
    </div>
  )
}

function DialogueBubbles({ lines }) {
  if (!Array.isArray(lines) || !lines.length) return null
  return (
    <div className="creative-bubbles" aria-label="叠加的漫画对白">
      {lines.map((line, index) => (
        <span key={`${line.text}-${index}`} className={`creative-bubble kind-${line.kind || 'speech'}`}>
          {line.kind === 'narration' ? null : <b>{line.speaker || '旁白'}</b>}
          {line.text}
        </span>
      ))}
    </div>
  )
}

export default function CreativeStudio({
  open,
  onClose,
  sessionId,
  messageId,
  characterId,
  characterName,
  mediaOptions,
  imageModel,
  ttsModel,
}) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('storyboard')
  const [runs, setRuns] = useState({})
  const runsRef = useRef(runs)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [storyParams, setStoryParams] = useState({ shot_count: 2, style: 'anime', aspect_ratio: '1:1' })
  const [mangaParams, setMangaParams] = useState({ page_count: 1, panels_per_page: 4, style: 'manga' })
  const [voiceParams, setVoiceParams] = useState({ language: 'auto', max_clips: 6 })
  const [voiceOptions, setVoiceOptions] = useState(Array.isArray(mediaOptions?.voices) ? mediaOptions.voices : [])
  const [voiceBinding, setVoiceBinding] = useState({ voice_id: '', narrator_voice_id: '' })
  const [voiceDirty, setVoiceDirty] = useState(false)

  const applyRun = useCallback((run) => {
    setRuns((prev) => {
      const current = prev[run.type]
      if (current && Number(current.id) > Number(run.id)) return prev
      const next = { ...prev, [run.type]: run }
      runsRef.current = next
      return next
    })
  }, [])

  const refreshRun = useCallback(async (runId) => {
    const fresh = await creativeApi.show(runId)
    applyRun(fresh)
    return fresh
  }, [applyRun])

  useEffect(() => {
    if (!open) return undefined
    setTab('storyboard')
    setError('')
    setLoading(true)
    let alive = true
    const init = async () => {
      try {
        const [list, binding] = await Promise.all([
          creativeApi.listByMessage(messageId),
          characterId ? creativeApi.voiceBinding(characterId).catch(() => null) : Promise.resolve(null),
        ])
        if (!alive) return
        const map = {}
        for (const run of Array.isArray(list) ? list : []) {
          if (!map[run.type] || Number(map[run.type].id) < Number(run.id)) map[run.type] = run
        }
        runsRef.current = map
        setRuns(map)
        const availableVoices = Array.isArray(binding?.voices) && binding.voices.length
          ? binding.voices
          : (Array.isArray(mediaOptions?.voices) ? mediaOptions.voices : [])
        setVoiceOptions(availableVoices)
        setVoiceBinding({
          voice_id: binding?.voice_id || availableVoices[0]?.id || '',
          narrator_voice_id: binding?.narrator_voice_id || '',
        })
        setVoiceDirty(false)
      } catch (err) {
        if (alive) setError(err?.message || '读取 AI 创作记录失败')
      } finally {
        if (alive) setLoading(false)
      }
    }
    void init()
    return () => {
      alive = false
    }
  }, [open, messageId, characterId, mediaOptions])

  useEffect(() => {
    if (!open) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const activeKey = useMemo(
    () => Object.values(runs)
      .filter((run) => ACTIVE_STATUSES.has(run.status))
      .map((run) => `${run.id}:${run.status}`)
      .sort()
      .join(','),
    [runs],
  )

  useEffect(() => {
    if (!open || !activeKey) return undefined
    const active = Object.values(runsRef.current).filter((run) => ACTIVE_STATUSES.has(run.status))
    const cleanups = active.map((run) => {
      const controller = new AbortController()
      let stopped = false
      let timer = null
      let cursor = Number(run.last_event_seq || 0)
      const connect = async () => {
        try {
          await streamSseGet(`/creative-runs/${run.id}/events`, {
            query: { after: cursor },
            signal: controller.signal,
            onEvent: (event) => {
              cursor = Math.max(cursor, Number(event.seq) || 0)
              void refreshRun(run.id).catch(() => {})
              // 导演规划、分镜出图和配音在后台完成后会按 token / 张 / 秒扣费。
              if (['run.planned', 'run.failed', 'item.completed', 'item.failed'].includes(event.type)) {
                queryClient.invalidateQueries({ queryKey: queryKeys.wallet })
                queryClient.invalidateQueries({ queryKey: queryKeys.tasks })
              }
            },
          })
        } catch {
          if (controller.signal.aborted || stopped) return
        }
        if (stopped) return
        const latest = await refreshRun(run.id).catch(() => null)
        if (latest && ACTIVE_STATUSES.has(latest.status)) {
          cursor = Math.max(cursor, Number(latest.last_event_seq) || 0)
          timer = window.setTimeout(connect, 900)
        }
      }
      void connect()
      return () => {
        stopped = true
        if (timer) window.clearTimeout(timer)
        controller.abort()
      }
    })
    return () => cleanups.forEach((cleanup) => cleanup())
  }, [open, activeKey, refreshRun])

  const runAction = async (key, action) => {
    if (busy) return null
    setBusy(key)
    setError('')
    try {
      return await action()
    } catch (err) {
      setError(err?.message || '操作失败，请稍后重试')
      return null
    } finally {
      setBusy('')
      // 创建任务会启动导演规划，生成任务会排队出图/配音，都可能已经产生 AI 用量。
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet })
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks })
    }
  }

  const createPayload = (type) => {
    if (type === 'storyboard') {
      return { type, ...storyParams, image_model: imageModel || undefined }
    }
    if (type === 'manga') {
      return { type, ...mangaParams, image_model: imageModel || undefined }
    }
    return { type, ...voiceParams, tts_model: ttsModel || undefined }
  }

  const startRun = (type) => runAction(`start:${type}`, async () => {
    const run = await creativeApi.create(sessionId, messageId, createPayload(type))
    applyRun(run)
    return run
  })

  const generate = (type, itemIds = null) => runAction(`generate:${type}:${itemIds?.join(',') || 'all'}`, async () => {
    const current = runsRef.current[type]
    if (!current) return null
    const updated = await creativeApi.generate(current.id, itemIds)
    applyRun(updated)
    return updated
  })

  const cancel = (type) => runAction(`cancel:${type}`, async () => {
    const current = runsRef.current[type]
    if (!current) return null
    const updated = await creativeApi.cancel(current.id)
    applyRun(updated)
    return updated
  })

  const saveItem = (itemId, payload) => runAction(`edit:${itemId}`, async () => {
    const fresh = await creativeApi.updateItem(itemId, payload)
    applyRun(fresh)
    return fresh
  })

  const saveVoiceBinding = () => runAction('voice:binding', async () => {
    if (!characterId) throw new Error('当前消息没有可绑定的角色')
    const saved = await creativeApi.updateVoiceBinding(characterId, {
      voice_id: voiceBinding.voice_id,
      narrator_voice_id: voiceBinding.narrator_voice_id || null,
    })
    setVoiceBinding({ voice_id: saved.voice_id, narrator_voice_id: saved.narrator_voice_id || '' })
    setVoiceDirty(false)
    return saved
  })

  if (!open) return null

  const renderImageItem = (item, run, type) => {
    const working = busy === `generate:${type}:${item.id}`
    return (
      <article key={item.id} className={`creative-item${item.status === 'completed' ? ' is-done' : ''}`}>
        <header className="creative-item-head">
          <div>
            <span className="creative-item-no">{String(item.position + 1).padStart(2, '0')}</span>
            <b>{item.title || `镜头 ${item.position + 1}`}</b>
          </div>
          <StatusPill status={item.status} />
        </header>
        <ItemEditor item={item} busy={Boolean(busy)} onSave={(payload) => saveItem(item.id, payload)} />
        {item.status === 'completed' && item.url ? (
          <figure className="creative-item-image">
            <img src={resolveApiAsset(item.url)} alt={item.title || 'AI 生成画面'} loading="lazy" />
          </figure>
        ) : (
          <div className="creative-item-placeholder">
            {item.status === 'failed' ? <AlertTriangle size={20} /> : <ImageIcon size={20} />}
            <span>{item.status === 'running' || item.status === 'queued' ? '画面正在生成…' : item.status === 'failed' ? '这一项生成失败，可以单独重试' : '计划已就绪，点击生成画面'}</span>
          </div>
        )}
        {item.status === 'failed' && item.error ? <p className="creative-item-error">{item.error}</p> : null}
        {type === 'storyboard' && item.spec?.caption ? <p className="creative-item-caption">{item.spec.caption}</p> : null}
        {type === 'storyboard' && item.spec?.dialogue ? <p className="creative-item-dialogue">“{item.spec.dialogue}”</p> : null}
        {item.prompt ? <p className="creative-item-prompt">{item.prompt}</p> : null}
        <footer className="creative-item-foot">
          <small>{item.billed_points ? `${item.billed_points} 积分` : item.aspect_ratio}</small>
          <ItemStatusButton
            item={item}
            busy={working || (busy && busy.startsWith(`generate:${type}`))}
            onClick={() => generate(type, [item.id])}
            onRegenerate={() => generate(type, [item.id])}
            regenerateLabel="重画"
          />
        </footer>
      </article>
    )
  }

  const renderStoryboard = () => {
    const run = runs.storyboard
    const startBusy = busy === 'start:storyboard'
    return (
      <>
        <section className="creative-box">
          <div className="creative-box-head">
            <div>
              <b>把这段回复拆成插画镜头</b>
              <small>先生成可审核的计划，不产生生图费用；确认后再逐镜头或全部生成。</small>
            </div>
          </div>
          <div className="creative-config-grid">
            <label className="creative-field">
              <span>镜头数量</span>
              <select className="select creative-select" value={storyParams.shot_count} onChange={(event) => setStoryParams((prev) => ({ ...prev, shot_count: Number(event.target.value) }))}>
                {[1, 2, 3, 4].map((num) => <option key={num} value={num}>{num} 个镜头</option>)}
              </select>
            </label>
            <label className="creative-field">
              <span>画风</span>
              <select className="select creative-select" value={storyParams.style} onChange={(event) => setStoryParams((prev) => ({ ...prev, style: event.target.value }))}>
                <option value="anime">日系动画插画</option>
                <option value="cinematic">电影感概念艺术</option>
                <option value="illustration">精致商业插画</option>
                <option value="watercolor">柔和的水彩插画</option>
              </select>
            </label>
            <label className="creative-field">
              <span>默认画幅</span>
              <select className="select creative-select" value={storyParams.aspect_ratio} onChange={(event) => setStoryParams((prev) => ({ ...prev, aspect_ratio: event.target.value }))}>
                {ASPECT_OPTIONS.map((ratio) => <option key={ratio} value={ratio}>{ratio}</option>)}
              </select>
            </label>
          </div>
          <div className="creative-box-actions">
            <button type="button" className="creative-btn primary" onClick={() => startRun('storyboard')} disabled={Boolean(busy)}>
              {startBusy ? <Loader2 size={14} className="is-spin" /> : run ? <RefreshCw size={14} /> : <Sparkles size={14} />}
              {startBusy ? '导演模型正在拆分镜头…' : run ? '重新规划分镜' : '生成分镜计划'}
            </button>
            {run ? <small>重新规划会新建一组计划；旧结果仍保留。</small> : null}
          </div>
        </section>
        {run ? (
          <section className="creative-box">
            <RunHeader run={run} busy={busy} onGenerateAll={() => generate('storyboard')} onCancel={() => cancel('storyboard')} />
            {run.status === 'queued' || run.status === 'planning' ? (
              <div className="creative-empty"><Loader2 size={16} className="is-spin" /> 导演模型正在阅读回复并选择镜头…</div>
            ) : run.items?.length ? (
              <div className="creative-shot-grid">{run.items.map((item) => renderImageItem(item, run, 'storyboard'))}</div>
            ) : run.status === 'failed' ? <div className="creative-empty">这次规划没有成功，可以调整镜头上限后重试。</div> : null}
          </section>
        ) : null}
      </>
    )
  }

  const renderManga = () => {
    const run = runs.manga
    const startBusy = busy === 'start:manga'
    const pages = []
    const pageMap = new Map()
    for (const item of run?.items || []) {
      const key = item.page_index ?? 0
      if (!pageMap.has(key)) {
        pageMap.set(key, [])
        pages.push(key)
      }
      pageMap.get(key).push(item)
    }
    return (
      <>
        <section className="creative-box">
          <div className="creative-box-head">
            <div>
              <b>AI 正文漫画</b>
              <small>导演模型先分页分格；每一格独立生成，气泡对白由本页面叠加，不让生图模型画字。</small>
            </div>
          </div>
          <div className="creative-config-grid">
            <label className="creative-field">
              <span>页数</span>
              <select className="select creative-select" value={mangaParams.page_count} onChange={(event) => setMangaParams((prev) => ({ ...prev, page_count: Number(event.target.value) }))}>
                {[1, 2, 3].map((num) => <option key={num} value={num}>{num} 页</option>)}
              </select>
            </label>
            <label className="creative-field">
              <span>每页格数</span>
              <select className="select creative-select" value={mangaParams.panels_per_page} onChange={(event) => setMangaParams((prev) => ({ ...prev, panels_per_page: Number(event.target.value) }))}>
                {[2, 3, 4, 6].map((num) => <option key={num} value={num}>{num} 格</option>)}
              </select>
            </label>
            <label className="creative-field">
              <span>漫画画风</span>
              <select className="select creative-select" value={mangaParams.style} onChange={(event) => setMangaParams((prev) => ({ ...prev, style: event.target.value }))}>
                <option value="manga">黑白日漫墨线</option>
                <option value="color">彩色漫画</option>
              </select>
            </label>
          </div>
          <div className="creative-box-actions">
            <button type="button" className="creative-btn primary" onClick={() => startRun('manga')} disabled={Boolean(busy)}>
              {startBusy ? <Loader2 size={14} className="is-spin" /> : run ? <RefreshCw size={14} /> : <BookOpenText size={14} />}
              {startBusy ? '导演模型正在安排分页…' : run ? '重新规划漫画' : '生成漫画计划'}
            </button>
            {run ? <small>实际页数取决于剧情长度；最多生成 {mangaParams.page_count * mangaParams.panels_per_page} 格。</small> : null}
          </div>
        </section>
        {run ? (
          <section className="creative-box">
            <RunHeader run={run} busy={busy} onGenerateAll={() => generate('manga')} onCancel={() => cancel('manga')} />
            {run.status === 'queued' || run.status === 'planning' ? (
              <div className="creative-empty"><Loader2 size={16} className="is-spin" /> 导演模型正在分页、分格并绑定对白…</div>
            ) : run.items?.length ? (
              <div className="creative-manga-pages">
                {pages.map((pageIndex) => (
                  <section key={pageIndex} className="creative-manga-page">
                    <header>
                      <b>第 {pageIndex + 1} 页</b>
                      {pageMap.get(pageIndex)[0]?.spec?.page_title ? <span>{pageMap.get(pageIndex)[0].spec.page_title}</span> : null}
                    </header>
                    <div className="creative-manga-grid">
                      {pageMap.get(pageIndex).map((item) => (
                        <article key={item.id} className={`creative-panel${item.status === 'completed' ? ' is-done' : ''}`}>
                          {item.status === 'completed' && item.url ? (
                            <div className="creative-panel-frame">
                              <img src={resolveApiAsset(item.url)} alt={item.title || `第${pageIndex + 1}页画格`} loading="lazy" />
                              <DialogueBubbles lines={item.spec?.dialogue} />
                            </div>
                          ) : (
                            <div className="creative-panel-placeholder">
                              {item.status === 'failed' ? <AlertTriangle size={18} /> : <ImageIcon size={18} />}
                              <span>{item.status === 'running' || item.status === 'queued' ? '画格生成中…' : item.status === 'failed' ? '生成失败' : '等待生成本格'}</span>
                              {item.spec?.dialogue?.length ? <DialogueBubbles lines={item.spec.dialogue} /> : null}
                            </div>
                          )}
                          <ItemEditor item={item} busy={Boolean(busy)} onSave={(payload) => saveItem(item.id, payload)} />
                          <footer className="creative-panel-foot">
                            <div>
                              <b>{item.title || '画格'}</b>
                              {item.status === 'failed' && item.error ? <p className="creative-item-error">{item.error}</p> : null}
                              {item.prompt ? <p className="creative-item-prompt">{item.prompt}</p> : null}
                            </div>
                            <ItemStatusButton
                              item={item}
                              busy={busy === `generate:manga:${item.id}` || (busy && busy.startsWith('generate:manga'))}
                              onClick={() => generate('manga', [item.id])}
                              onRegenerate={() => generate('manga', [item.id])}
                              regenerateLabel="重画"
                            />
                          </footer>
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : run.status === 'failed' ? <div className="creative-empty">这次漫画规划没有成功，可以调整页数或画风后重试。</div> : null}
          </section>
        ) : null}
      </>
    )
  }

  const renderVoice = () => {
    const run = runs.voice
    const startBusy = busy === 'start:voice'
    return (
      <>
        <section className="creative-box">
          <div className="creative-box-head">
            <div>
              <b>角色专属声线</b>
              <small>绑定后，角色自己的台词使用这个音色；旁白可单独选择。</small>
            </div>
            {voiceDirty ? <span className="creative-pill is-on">待保存</span> : null}
          </div>
          {voiceOptions.length ? (
            <div className="creative-config-grid">
              <label className="creative-field">
                <span>角色音色</span>
                <select
                  className="select creative-select"
                  value={voiceBinding.voice_id || ''}
                  onChange={(event) => {
                    setVoiceBinding((prev) => ({ ...prev, voice_id: event.target.value }))
                    setVoiceDirty(true)
                  }}
                >
                  {voiceOptions.map((voice) => <option key={voice.id} value={voice.id}>{voice.name}{voice.lang ? ` · ${voice.lang}` : ''}</option>)}
                </select>
              </label>
              <label className="creative-field">
                <span>旁白音色</span>
                <select
                  className="select creative-select"
                  value={voiceBinding.narrator_voice_id || ''}
                  onChange={(event) => {
                    setVoiceBinding((prev) => ({ ...prev, narrator_voice_id: event.target.value }))
                    setVoiceDirty(true)
                  }}
                >
                  <option value="">沿用角色音色</option>
                  {voiceOptions.map((voice) => <option key={voice.id} value={voice.id}>{voice.name}</option>)}
                </select>
              </label>
              <div className="creative-field creative-field-action">
                <button type="button" className="creative-btn" onClick={saveVoiceBinding} disabled={Boolean(busy) || !characterId}>
                  {busy === 'voice:binding' ? <Loader2 size={14} className="is-spin" /> : <Check size={14} />}
                  保存音色
                </button>
              </div>
            </div>
          ) : <div className="creative-empty">当前没有可用的 TTS 音色配置。</div>}
        </section>
        <section className="creative-box">
          <div className="creative-box-head">
            <div>
              <b>把回复改编成配音脚本</b>
              <small>先拆成多个角色的台词段，再逐段合成；每段完成即可播放。</small>
            </div>
          </div>
          <div className="creative-config-grid">
            <label className="creative-field">
              <span>配音语言</span>
              <select className="select creative-select" value={voiceParams.language} onChange={(event) => setVoiceParams((prev) => ({ ...prev, language: event.target.value }))}>
                <option value="auto">跟随原文</option>
                <option value="zh">简体中文</option>
                <option value="en">English</option>
                <option value="ja">日本語</option>
              </select>
            </label>
            <label className="creative-field">
              <span>最多段数</span>
              <select className="select creative-select" value={voiceParams.max_clips} onChange={(event) => setVoiceParams((prev) => ({ ...prev, max_clips: Number(event.target.value) }))}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((num) => <option key={num} value={num}>{num} 段</option>)}
              </select>
            </label>
          </div>
          <div className="creative-box-actions">
            <button type="button" className="creative-btn primary" onClick={() => startRun('voice')} disabled={Boolean(busy)}>
              {startBusy ? <Loader2 size={14} className="is-spin" /> : run ? <RefreshCw size={14} /> : <Volume2 size={14} />}
              {startBusy ? '配音导演正在拆分台词…' : run ? '重新规划配音脚本' : '生成配音脚本'}
            </button>
            {run ? <small>若刚修改了音色，请先点击上方「保存音色」再合成。</small> : null}
          </div>
        </section>
        {run ? (
          <section className="creative-box">
            <RunHeader run={run} busy={busy} onGenerateAll={() => generate('voice')} onCancel={() => cancel('voice')} />
            {run.status === 'queued' || run.status === 'planning' ? (
              <div className="creative-empty"><Loader2 size={16} className="is-spin" /> 配音导演正在编排台词与语气…</div>
            ) : run.items?.length ? (
              <div className="creative-clip-list">
                {run.items.map((item) => (
                  <article key={item.id} className={`creative-clip${item.status === 'completed' ? ' is-done' : ''}`}>
                    <header>
                      <div>
                        <span className="creative-item-no">{String(item.position + 1).padStart(2, '0')}</span>
                        <b>{item.spec?.speaker || item.title || '旁白'}</b>
                        {item.spec?.voice_name ? <span className="creative-pill">{item.spec.voice_name}</span> : null}
                        {item.spec?.tone ? <span className="creative-pill">{item.spec.tone}</span> : null}
                      </div>
                      <StatusPill status={item.status} />
                    </header>
                    <p className="creative-clip-script">{item.spec?.script || ''}</p>
                    {item.status === 'failed' && item.error ? <p className="creative-item-error">{item.error}</p> : null}
                    <ItemEditor item={item} busy={Boolean(busy)} onSave={(payload) => saveItem(item.id, payload)} />
                    {item.status === 'completed' && item.url ? (
                      <audio className="creative-audio" controls preload="metadata" src={resolveApiAsset(item.url)} />
                    ) : null}
                    <footer className="creative-item-foot">
                      <small>{item.billed_points ? `${item.billed_points} 积分` : item.status === 'pending' ? '尚未合成' : ''}</small>
                      <ItemStatusButton
                        item={item}
                        busy={busy === `generate:voice:${item.id}` || (busy && busy.startsWith('generate:voice'))}
                        onClick={() => generate('voice', [item.id])}
                        onRegenerate={() => generate('voice', [item.id])}
                        regenerateLabel="重录"
                      />
                    </footer>
                  </article>
                ))}
              </div>
            ) : run.status === 'failed' ? <div className="creative-empty">这次配音脚本没有成功，可以调整段数或语言后重试。</div> : null}
          </section>
        ) : null}
      </>
    )
  }

  return createPortal(
    <div className="creative-studio-layer" role="dialog" aria-modal="true" aria-label="AI 创作工作台">
      <button type="button" className="creative-studio-backdrop" aria-label="关闭 AI 创作工作台" onClick={onClose} />
      <section className="creative-studio-panel">
        <header className="creative-studio-head">
          <div>
            <span className="creative-studio-kicker"><Sparkles size={14} /> AI 创作工作台</span>
            <h2>{characterName ? `为「${characterName}」的这条回复创作` : '为这条回复创作'}</h2>
            <p>分镜、漫画和配音共享同一套角色设定、服装与运行进度；只有点击生成时才消耗图片或语音积分。</p>
          </div>
          <button type="button" className="creative-icon-btn creative-close" onClick={onClose} aria-label="关闭 AI 创作工作台">
            <X size={18} />
          </button>
        </header>
        <nav className="creative-tabs" role="tablist" aria-label="AI 创作类型">
          {TABS.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                className={`creative-tab${tab === item.key ? ' is-active' : ''}`}
                onClick={() => setTab(item.key)}
              >
                <Icon size={15} /> {item.label}
              </button>
            )
          })}
        </nav>
        <div className="creative-studio-body">
          {error ? <div className="creative-error-bar" role="alert"><AlertTriangle size={15} /><span>{error}</span></div> : null}
          {loading ? (
            <div className="creative-empty" role="status"><Loader2 size={18} className="is-spin" /> 正在读取已有创作记录…</div>
          ) : tab === 'outfits' ? (
            <OutfitLibrary sessionId={sessionId} characterId={characterId} characterName={characterName} />
          ) : tab === 'storyboard' ? renderStoryboard() : tab === 'manga' ? renderManga() : renderVoice()}
        </div>
        <footer className="creative-studio-foot">
          <Clock size={13} /> 进度由服务端事件流推送；关闭窗口或刷新页面不会中断已提交的任务。
        </footer>
      </section>
    </div>,
    document.body,
  )
}
