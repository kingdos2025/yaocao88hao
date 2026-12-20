import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Loader2,
  MoreHorizontal,
  Pause,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Undo2,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useRafStream } from '../stream/useRafStream'
import StreamingMarkdown from './StreamingMarkdown'
import ChatSettingsSheet from './ChatSettingsSheet'
import ChatToolsSheet from './ChatToolsSheet'
import { navigate } from '../router'
import { presetPrompts } from '../content/uiDefaults'
import { usePersistentState } from '../hooks/usePersistentState'
import { toast } from './kit'
import { API_URL } from '../config'
import { chatsApi, mediaApi } from '../api/endpoints'
import { queryKeys } from '../api/queryKeys'
import { mapSession } from '../api/mappers'
import {
  useChatMessages,
  useChatOptions,
  useChatSessions,
  useMediaOptions,
  usePreferences,
  useSendMessage,
  useUpdateChatSession,
  useUpdatePreferences,
  useWithdrawLast,
} from '../api/hooks'

const STATUS_META = {
  connected: { label: '已连接', cls: 'text-emerald-400', Icon: Wifi },
  connecting: { label: '连接中', cls: 'text-amber-400', Icon: RefreshCw },
  disconnected: { label: '未连接', cls: 'text-rose-400', Icon: WifiOff },
}

const makeId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `m-${Date.now()}-${Math.random().toString(36).slice(2)}`

const stripMarkdown = (value) =>
  String(value || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~\-\[\]()!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const initialSessionFromUrl = () => {
  if (typeof window === 'undefined') return ''
  return new URLSearchParams(window.location.search).get('session') || ''
}

export default function ChatView({ char, onBack }) {
  const characterId = char.backendId ?? char.id
  const queryClient = useQueryClient()

  /* ----------------------------- 会话列表与当前会话 ----------------------------- */
  const {
    data: sessions = [],
    isLoading: sessionsLoading,
    error: sessionsError,
    refetch: refetchSessions,
  } = useChatSessions()
  const [sessionId, setSessionId] = useState(initialSessionFromUrl)
  const [fallbackSession, setFallbackSession] = useState(null)
  const [ensureError, setEnsureError] = useState(null)
  const [creatingChat, setCreatingChat] = useState(false)
  const [retryTick, setRetryTick] = useState(0)
  const creatingRef = useRef(false)

  const session = useMemo(() => {
    const fromList = sessions.find((item) => String(item.id) === String(sessionId))
    if (fromList) return fromList
    if (fallbackSession && String(fallbackSession.id) === String(sessionId)) return fallbackSession
    return null
  }, [sessions, sessionId, fallbackSession])

  // 确保当前角色至少有一个会话；没有则自动创建（带角色开场白）
  useEffect(() => {
    if (session) return
    if (sessionsError) return
    if (sessionsLoading || creatingRef.current) return
    const existing = sessions.find((item) => String(item.characterId) === String(characterId))
    if (existing) {
      setSessionId(String(existing.id))
      return
    }

    creatingRef.current = true
    setEnsureError(null)
    const payload = {
      character_id: Number(characterId),
      title: char.title,
    }
    chatsApi
      .create(payload)
      .then(async (created) => {
        setFallbackSession(mapSession(created))
        setSessionId(String(created.id))
        window.history.replaceState(null, '', `/chat/${characterId}?session=${created.id}`)
        await queryClient.invalidateQueries({ queryKey: queryKeys.chats })
      })
      .catch((err) => setEnsureError(err))
      .finally(() => {
        creatingRef.current = false
      })
  }, [characterId, char.title, queryClient, session, sessions, sessionsError, sessionsLoading, retryTick])

  const {
    data: serverMessages,
    isLoading: messagesLoading,
    error: messagesError,
    refetch: refetchMessages,
  } = useChatMessages(sessionId, Boolean(session && sessionId))

  /* ----------------------------- 用户配置 / 设置 ----------------------------- */
  const { data: chatOptions } = useChatOptions()
  const { data: mediaOptions } = useMediaOptions()
  const { data: preferences } = usePreferences()
  const [model, setModel] = useState('')
  const [temperature, setTemperature] = useState(0.8)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const [localVoice, setLocalVoice] = usePersistentState('yc88.chat.voice', 'female-shaonv')
  const updateSession = useUpdateChatSession(sessionId)
  const updatePreferences = useUpdatePreferences()
  const withdrawTurn = useWithdrawLast(sessionId)

  useEffect(() => {
    if (!session) return
    const context = session.context || {}
    const defaultModel = chatOptions?.defaults?.model || chatOptions?.models?.[0]?.value || ''
    setModel(context.model || defaultModel)
    setTemperature(Number(context.temperature ?? chatOptions?.defaults?.temperature ?? 0.8))
  }, [session?.id, session?.context?.model, session?.context?.temperature, chatOptions, session])

  const sessionModelLabel = model || '未配置模型'

  /* ----------------------------- 流式发送 / 停止 / 重生成 / 撤回 ----------------------------- */
  const sendMessage = useSendMessage(sessionId)
  const stream = useRafStream('')
  const [input, setInput] = useState('')
  const [atBottom, setAtBottom] = useState(true)
  const [notesOpen, setNotesOpen] = useState(false)
  const [error, setError] = useState(null)
  const [optimistic, setOptimistic] = useState([])
  const [regeneratingId, setRegeneratingId] = useState(null)
  const [stopping, setStopping] = useState(false)
  // 是否正在等待 AI 回复（从点击发送 / 重新生成开始，到首个正文 token、报错或停止为止）
  // 不能只看 stream.isStreaming：思考模式下上游可能长时间只返回 reasoning_content、没有 content，
  // 若只靠 delta 驱动，用户会误以为消息没发出去或页面卡住。
  const [generating, setGenerating] = useState(false)
  const [thinkingPhase, setThinkingPhase] = useState('waiting')
  const [thinkingSeconds, setThinkingSeconds] = useState(0)
  const bodyRef = useRef(null)
  const textareaRef = useRef(null)
  const streamingRef = useRef(false)
  const abortRef = useRef(null)
  const partialRef = useRef('')
  const stoppedRef = useRef(false)
  const aliveRef = useRef(true)

  // —— 朗读（MiniMax TTS，从 SillyTavern 迁移的语音能力）——
  const [ttsId, setTtsId] = useState(null)
  const [ttsLoadingId, setTtsLoadingId] = useState(null)
  const ttsAudioRef = useRef(null)

  const addOptimistic = useCallback((message) => {
    setOptimistic((prev) => [...prev, message])
  }, [])

  useEffect(() => {
    setOptimistic([])
    setRegeneratingId(null)
    setError(null)
    setGenerating(false)
    setThinkingPhase('waiting')
    setThinkingSeconds(0)
    setStopping(false)
  }, [sessionId, char.id])

  const serverVisible = useMemo(
    () => (regeneratingId != null ? (serverMessages || []).filter((m) => m.id !== regeneratingId) : serverMessages || []),
    [serverMessages, regeneratingId],
  )
  const ordered = useMemo(
    () => [...serverVisible, ...optimistic].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)),
    [serverVisible, optimistic],
  )
  const isLoading = sessionsLoading || (Boolean(sessionId) && messagesLoading && !(serverMessages || []).length)

  useEffect(() => {
    const el = bodyRef.current
    if (!el || !atBottom) return
    el.scrollTop = el.scrollHeight
  }, [ordered.length, stream.text, atBottom, generating, thinkingSeconds])

  // 等待模型首次正文时的计时：即使长时间没有正文，也让用户看到“已等待 N 秒”，而不是以为卡死
  const waitingForFirstToken = generating && !stream.text
  useEffect(() => {
    if (!waitingForFirstToken) {
      setThinkingSeconds(0)
      return undefined
    }
    const startedAt = Date.now()
    setThinkingSeconds(0)
    const timer = setInterval(() => {
      setThinkingSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)))
    }, 500)
    return () => clearInterval(timer)
  }, [waitingForFirstToken])

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      if (streamingRef.current && sessionId) {
        chatsApi.stop(sessionId).catch(() => {})
      }
      abortRef.current?.abort()
      ttsAudioRef.current?.pause()
    }
  }, [sessionId])

  useEffect(() => {
    setInput('')
    setNotesOpen(false)
    setError(null)
    setAtBottom(true)
    ttsAudioRef.current?.pause()
    setTtsId(null)
    setTtsLoadingId(null)
  }, [char.id])

  const speak = async (message) => {
    const id = message.id
    if (ttsLoadingId === id) return
    const audio = ttsAudioRef.current
    if (ttsId === id && audio) {
      audio.pause()
      setTtsId(null)
      return
    }
    const plain = stripMarkdown(message.content).slice(0, 500)
    if (!plain) return

    const voices = Array.isArray(mediaOptions?.voices) ? mediaOptions.voices : []
    const voiceId = voices.some((v) => v.id === localVoice) ? localVoice : (voices[0]?.id || 'female-shaonv')
    const ttsModels = Array.isArray(mediaOptions?.tts_models) ? mediaOptions.tts_models : []
    const ttsModel = ttsModels.includes('speech-2.8-hd') ? 'speech-2.8-hd' : (ttsModels[0] || 'speech-2.8-hd')

    setTtsLoadingId(id)
    try {
      const res = await mediaApi.generateVoice({
        text: plain,
        voice_id: voiceId,
        model: ttsModel,
        speed: 1.0,
        volume: 1.0,
        pitch: 0,
        format: 'mp3',
      })
      if (!aliveRef.current) return
      if (!ttsAudioRef.current) {
        const el = new Audio()
        el.addEventListener('ended', () => setTtsId(null))
        ttsAudioRef.current = el
      }
      const el = ttsAudioRef.current
      el.src = res?.file ? `${API_URL}/media/voices/${res.file}` : (res?.url || '')
      setTtsId(id)
      await el.play().catch(() => {})
      toast(`正在朗读（${res?.voice_name || voices.find((v) => v.id === voiceId)?.name || '默认音色'}）`)
    } catch (err) {
      if (aliveRef.current) toast(err?.message || '语音生成失败，请稍后重试')
    } finally {
      if (aliveRef.current) setTtsLoadingId(null)
    }
  }

  const handleBodyScroll = () => {
    const el = bodyRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    setAtBottom((prev) => (prev === near ? prev : near))
  }

  const resize = () => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`
  }

  const stop = async () => {
    if (!streamingRef.current || stopping || !sessionId) return
    setStopping(true)
    try {
      await chatsApi.stop(sessionId)
    } catch (err) {
      setStopping(false)
      toast(err?.message || '停止生成失败，请稍后重试')
    }
  }

  const makeEventHandlers = (controller) => ({
    signal: controller.signal,
    onEvent: (event) => {
      if (!aliveRef.current) return
      if (event.type === 'delta' && typeof event.content === 'string') {
        partialRef.current += event.content
        stream.append(event.content)
      } else if (event.type === 'thinking' && event.phase === 'reasoning') {
        // 后端仅在检测到 reasoning_content（模型进入深度思考）时转发阶段状态，不下发推理正文
        setThinkingPhase('reasoning')
      } else if (event.type === 'error') {
        throw new Error(event.message || '模型返回错误')
      } else if (event.type === 'done' && event.stopped) {
        stoppedRef.current = true
      }
    },
  })

  const finishStreamCleanup = (controller) => {
    streamingRef.current = false
    if (abortRef.current === controller) abortRef.current = null
    setStopping(false)
    setGenerating(false)
  }

  const send = async () => {
    const text = input.trim()
    if (!text || streamingRef.current) return
    if (!sessionId) {
      setError(ensureError?.message || '会话尚未准备好，请稍后再试')
      return
    }

    setInput('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    setError(null)
    setAtBottom(true)
    addOptimistic({ id: makeId(), role: 'user', content: text, createdAt: Date.now() })

    streamingRef.current = true
    stoppedRef.current = false
    partialRef.current = ''
    stream.reset()
    setGenerating(true)
    setThinkingPhase('waiting')
    setThinkingSeconds(0)

    const controller = new AbortController()
    abortRef.current = controller
    try {
      await sendMessage.mutateAsync({
        content: text,
        model: model || undefined,
        temperature: Number(temperature),
        ...makeEventHandlers(controller),
      })
      if (!aliveRef.current) return
      await refetchMessages?.()
      if (!aliveRef.current) return
      if (stoppedRef.current) toast('已停止生成')
      stream.finish()
      setOptimistic([])
    } catch (err) {
      if (!aliveRef.current) return
      stream.finish()
      if (stoppedRef.current) {
        await refetchMessages?.().catch(() => {})
        setOptimistic([])
        toast('已停止生成')
      } else if (err?.name === 'AbortError' || controller.signal.aborted) {
        const partial = partialRef.current
        if (partial.trim()) {
          setOptimistic((prev) => [
            ...prev,
            { id: makeId(), role: 'assistant', content: partial, createdAt: Date.now(), stopped: true },
          ])
        }
        setError('已停止生成。')
      } else {
        setOptimistic([])
        setError(err?.message || '对话生成失败，请稍后重试。')
        await refetchMessages?.().catch(() => {})
      }
    } finally {
      finishStreamCleanup(controller)
    }
  }

  const regenerate = async () => {
    if (!sessionId || streamingRef.current) return
    const lastAssistant = [...(serverMessages || [])].reverse().find((m) => m.role === 'assistant')
    if (!(serverMessages || []).some((m) => m.role === 'user')) {
      toast('还没有可重新生成的消息，先发送一条消息吧')
      return
    }
    setError(null)
    setAtBottom(true)
    setRegeneratingId(lastAssistant?.id ?? null)
    streamingRef.current = true
    stoppedRef.current = false
    partialRef.current = ''
    stream.reset()
    setGenerating(true)
    setThinkingPhase('waiting')
    setThinkingSeconds(0)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await chatsApi.regenerate(
        sessionId,
        { model: model || undefined, temperature: Number(temperature) },
        makeEventHandlers(controller),
      )
      if (!aliveRef.current) return
      await refetchMessages?.()
      if (!aliveRef.current) return
      if (stoppedRef.current) toast('已停止重新生成')
      stream.finish()
      setOptimistic([])
    } catch (err) {
      if (!aliveRef.current) return
      stream.finish()
      if (!(err?.name === 'AbortError' || stoppedRef.current)) {
        setError(err?.message || '重新生成失败，请稍后重试')
        await refetchMessages?.().catch(() => {})
      }
    } finally {
      if (aliveRef.current) setRegeneratingId(null)
      finishStreamCleanup(controller)
    }
  }

  const withdrawLast = async () => {
    if (!sessionId || streamingRef.current || withdrawTurn.isPending) return
    if (!(serverMessages || []).some((m) => m.role === 'user')) {
      toast('还没有可撤回的对话')
      return
    }
    try {
      const res = await withdrawTurn.mutateAsync()
      if (res?.user_content) {
        setInput(res.user_content)
        requestAnimationFrame(() => {
          resize()
          textareaRef.current?.focus()
        })
      }
      setError(null)
      setOptimistic([])
      ttsAudioRef.current?.pause()
      setTtsId(null)
      toast('已撤回最后一轮，输入内容已放回输入框')
    } catch (err) {
      toast(err?.message || '撤回失败，请稍后重试')
    }
  }

  const newChat = async () => {
    if (streamingRef.current || creatingRef.current || creatingChat) return
    creatingRef.current = true
    setCreatingChat(true)
    try {
      const created = await chatsApi.create({
        character_id: Number(characterId),
        title: char.title,
        preset_id: session?.presetId ? Number(session.presetId) : null,
        api_connection_id: session?.connectionId ? Number(session.connectionId) : null,
        world_book_ids: Array.isArray(session?.worldBookIds) ? session.worldBookIds : [],
        model: model || null,
        temperature: Number(temperature),
        persona_id: session?.context?.persona_id || null,
      })
      setFallbackSession(mapSession(created))
      setSessionId(String(created.id))
      setOptimistic([])
      setRegeneratingId(null)
      setError(null)
      setStopping(false)
      stream.reset()
      window.history.replaceState(null, '', `/chat/${characterId}?session=${created.id}`)
      queryClient.invalidateQueries({ queryKey: queryKeys.chats })
      toast('已新建对话')
    } catch (err) {
      toast(err?.message || '新建对话失败，请稍后重试')
    } finally {
      creatingRef.current = false
      setCreatingChat(false)
    }
  }

  const switchSession = (item) => {
    if (!item?.id) return
    if (String(item.characterId) === String(characterId)) {
      if (String(item.id) !== String(sessionId)) {
        setSessionId(String(item.id))
        window.history.replaceState(null, '', `/chat/${characterId}?session=${item.id}`)
      }
      return
    }
    if (item.characterId != null) navigate(`/chat/${item.characterId}?session=${item.id}`)
  }

  const saveSettings = async (sessionPatch, personaPatch) => {
    if (!sessionId || savingSettings) return
    setSavingSettings(true)
    setSettingsError('')
    try {
      // 新人设必须先写入账号人设库，再保存会话的 persona_id（否则后端会拒绝不存在的人设 ID）
      if (personaPatch && Object.keys(personaPatch).length) {
        await updatePreferences.mutateAsync(personaPatch)
      }
      const updated = await updateSession.mutateAsync(sessionPatch)
      if (updated?.context) {
        setModel(updated.context.model || sessionPatch.model || '')
        setTemperature(Number(updated.context.temperature ?? sessionPatch.temperature ?? temperature))
      }
      setSettingsOpen(false)
      toast('对话设置已保存')
    } catch (err) {
      setSettingsError(err?.message || '保存设置失败，请稍后重试')
    } finally {
      setSavingSettings(false)
    }
  }

  /* ----------------------------- 派生 UI 数据 ----------------------------- */
  const status = sessionId && !ensureError && !sessionsError ? 'connected' : 'disconnected'
  const meta = STATUS_META[status] || STATUS_META.disconnected
  const { Icon: StatusIcon } = meta
  const displayError = error || (messagesError && !(serverMessages || []).length ? messagesError.message : null)
  const notesText = char.creatorNotes || char.description || ''
  const hasUserMessages = (serverMessages || []).some((m) => m.role === 'user')
  const hasAssistantMessages = (serverMessages || []).some((m) => m.role === 'assistant')
  const lastAssistant = [...(serverMessages || [])].reverse().find((m) => m.role === 'assistant')
  const toolsSeed = lastAssistant?.content || input || char.description || ''
  const streaming = generating || stream.isStreaming
  const personaOptions = Array.isArray(chatOptions?.personas) ? chatOptions.personas : []
  const sessionPersonaId = session?.context?.persona_id || null
  const currentPersona = personaOptions.find((item) => item.id === sessionPersonaId)
    || personaOptions.find((item) => item.id === chatOptions?.active_persona_id)
    || chatOptions?.persona
    || null
  const currentPersonaLabel = (currentPersona?.name || '').trim() || '账号昵称'

  const archive = useMemo(() => {
    const list = [...sessions]
    if (fallbackSession && !list.some((item) => String(item.id) === String(fallbackSession.id))) {
      list.unshift(fallbackSession)
    }
    return list
  }, [sessions, fallbackSession])

  return (
    <div className="chat-layout">
      {/* 桌面端聊天记录栏：显示真实会话（同一角色可保留多个会话） */}
      <aside className="chat-archive" aria-label="聊天记录">
        <div className="chat-archive-head">
          <h2>聊天记录</h2>
          <button type="button" className="chat-archive-new" onClick={newChat} disabled={creatingChat || streaming}>
            <Plus size={14} /> 新对话
          </button>
        </div>
        <div className="chat-archive-list">
          {archive.map((item) => {
            const isActive = String(item.id) === String(sessionId)
            return (
              <button
                type="button"
                key={item.id}
                className={`archive-item${isActive ? ' is-active' : ''}`}
                onClick={() => switchSession(item)}
              >
                <img src={item.image} alt="" className="archive-avatar" />
                <span className="archive-text">
                  <span className="archive-top">
                    <b>{item.characterName || item.title}</b>
                    <small>{item.time}</small>
                  </span>
                  <span className="archive-preview">{item.preview}</span>
                </span>
                <span className="archive-more" aria-hidden="true">
                  <MoreHorizontal size={16} />
                </span>
              </button>
            )
          })}
          {!archive.length ? <p className="chat-archive-empty">还没有对话记录</p> : null}
        </div>
      </aside>

      <div className="chat-shell">
        {/* 会话头 */}
        <header className="chat-head">
          <button type="button" className="chat-icon-btn" onClick={onBack} aria-label="返回">
            <ArrowLeft size={20} />
          </button>
          <img src={char.image} alt="" className="h-9 w-9 rounded-full object-cover" draggable="false" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-semibold leading-tight">{char.title}</h2>
            <p className="truncate text-[11px] text-[var(--app-text-tertiary)]">
              {sessionModelLabel} · 发散度 {Number(temperature).toFixed(2)} · {session ? `会话 #${session.id}` : '准备中…'}
            </p>
          </div>
          <span className={`status-pill ${meta.cls}`}>
            <StatusIcon size={13} />
            <span className="hidden sm:inline">{meta.label}</span>
          </span>
        </header>

        {/* 创作者备注（没有备注时回退角色简介） */}
        {notesText ? (
          <section className={`chat-notes${notesOpen ? ' is-open' : ''}`}>
            <div className="chat-notes-head">
              <span className="chat-notes-avatar">{(char.creator || '创').slice(0, 1)}</span>
              <b>{char.creator || '创作者'}</b>
              <span className="chat-notes-tag">{char.creatorNotes ? '创作者备注' : '角色简介'}</span>
            </div>
            <p className={`chat-notes-desc${notesOpen ? '' : ' is-clamped'}`}>{notesText}</p>
            <button
              type="button"
              className="chat-notes-toggle"
              onClick={() => setNotesOpen((value) => !value)}
              aria-expanded={notesOpen}
            >
              {notesOpen ? '收起' : '展开更多'}
            </button>
          </section>
        ) : null}

        {/* 消息列表 */}
        <div className="chat-body" ref={bodyRef} onScroll={handleBodyScroll}>
          <div className="chat-thread">
            {isLoading && (
              <p className="text-center text-[13px] text-[var(--app-text-tertiary)]">加载消息…</p>
            )}

            {!session && !isLoading && (ensureError || sessionsError) ? (
              <div className="chat-error" role="alert">
                <span>{(ensureError || sessionsError)?.message || '无法打开会话'}</span>
                <button
                  type="button"
                  onClick={() => {
                    setEnsureError(null)
                    setRetryTick((v) => v + 1)
                    refetchSessions?.()
                  }}
                >
                  重试
                </button>
              </div>
            ) : null}

            {!isLoading && !ordered.length && session ? (
              <div className="mx-auto w-full max-w-md rounded-2xl border border-[var(--app-divider)] bg-[var(--app-surface)] p-5 text-center">
                <Sparkles className="mx-auto mb-3 text-[var(--app-primary)]" size={24} />
                <p className="text-[14px] font-medium">和「{char.title}」开始对话</p>
                <p className="mt-2 text-[12px] leading-relaxed text-[var(--app-text-secondary)]">
                  发送第一条消息与角色互动；回复由后台配置的对话模型通过 SSE 流式返回。
                </p>
              </div>
            ) : null}

            {ordered.map((m) => (
              <div key={m.id} className={`msg${m.role === 'user' ? ' is-user' : ''}`}>
                <div className={`bubble ${m.role === 'user' ? 'is-user' : 'is-ai'}`}>
                  {m.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  ) : (
                    <>
                      <StreamingMarkdown content={m.content} final />
                      <div className="bubble-actions">
                        <button
                          type="button"
                          className={`tts-btn${ttsId === m.id ? ' is-playing' : ''}`}
                          onClick={() => speak(m)}
                          aria-label={ttsId === m.id ? '停止朗读' : '朗读这条回复'}
                          title="朗读（MiniMax 语音合成）"
                        >
                          {ttsLoadingId === m.id ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : ttsId === m.id ? (
                            <Pause size={13} />
                          ) : (
                            <Volume2 size={13} />
                          )}
                          <span>{ttsLoadingId === m.id ? '合成中…' : ttsId === m.id ? '停止' : '朗读'}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}

            {/* 正在流式生成的回复 */}
            {streaming && (
              <div className="msg">
                <div className="bubble is-ai">
                  {stream.text ? (
                    <StreamingMarkdown content={stream.text} final={false} />
                  ) : (
                    <span className="chat-thinking" role="status" aria-live="polite">
                      <span className="chat-thinking-orb" aria-hidden="true" />
                      <span className="chat-thinking-copy">
                        <b>
                          {regeneratingId != null ? 'AI 正在重新思考中' : 'AI 正在思考中'}
                          <span className="typing" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </span>
                        </b>
                        <small>
                          {thinkingPhase === 'reasoning'
                            ? thinkingSeconds >= 3
                              ? `模型正在深入思考，已用时 ${thinkingSeconds} 秒；可点击右下角停止`
                              : '模型已进入思考模式，正在推理，请稍候…'
                            : thinkingSeconds >= 3
                              ? `已等待 ${thinkingSeconds} 秒，模型响应可能较慢，可点击右下角停止`
                              : '已收到你的消息，正在等待模型首次响应…'}
                        </small>
                      </span>
                    </span>
                  )}
                  {stream.text ? (
                    <span className="ml-0.5 inline-block h-4 w-[2px] animate-pulse bg-[var(--app-primary)] align-middle" />
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 预设开场白（角色没有 first_mes 时展示快捷开场） */}
        {ordered.length === 0 && !streaming && !hasAssistantMessages && session ? (
          <div className="preset-row">
            {presetPrompts.map((prompt) => (
              <button
                type="button"
                key={prompt}
                className="preset-chip"
                onClick={() => {
                  setInput(prompt)
                  requestAnimationFrame(() => {
                    resize()
                    textareaRef.current?.focus()
                  })
                }}
              >
                {prompt}
              </button>
            ))}
          </div>
        ) : null}

        {/* 输入区 */}
        <div className="chat-input-wrap">
          {displayError ? (
            <div className="chat-error" role="alert">
              <span>{displayError}</span>
              <button type="button" onClick={() => setError(null)} aria-label="关闭提示">
                ×
              </button>
            </div>
          ) : null}

          <div className="chat-tools-row" aria-label="对话工具栏">
            <button type="button" className="model-btn is-primary-soft" onClick={() => setSettingsOpen(true)}>
              <RotateCcw size={13} /> 模型与设置
            </button>
            <button type="button" className="model-btn" onClick={() => setToolsOpen(true)}>
              <Sparkles size={13} /> AI 创作
            </button>
            <span className="chat-tools-spacer" />
            <button
              type="button"
              className="model-btn"
              onClick={regenerate}
              disabled={!hasUserMessages || streaming || !session}
              title="用最后一条用户消息重新生成助手回复"
            >
              <RefreshCw size={13} /> 重新生成
            </button>
            <button
              type="button"
              className="model-btn"
              onClick={withdrawLast}
              disabled={!hasUserMessages || streaming || withdrawTurn.isPending || !session}
              title="撤回最后一轮对话（删除最后一条用户消息及对应回复）"
            >
              {withdrawTurn.isPending ? <Loader2 size={13} className="animate-spin" /> : <Undo2 size={13} />}
              撤回最后一轮
            </button>
            <button type="button" className="model-btn" onClick={newChat} disabled={creatingChat || streaming}>
              {creatingChat ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
              新建对话
            </button>
          </div>

          <div className="chat-model-row">
            <span className="chat-model-label">当前模型</span>
            <span className="chat-model-name">
              {sessionModelLabel} · 发散度 {Number(temperature).toFixed(2)}
            </span>
            <span className="chat-persona-label" title="当前对话使用的我的人设（可在「模型与设置 → 我的人设」切换）">
              人设：{currentPersonaLabel}
            </span>
            {!chatOptions?.chat_configured && chatOptions ? (
              <span className="chat-model-warn">未配置可用对话模型连接</span>
            ) : null}
          </div>

          <div className="chat-input-inner">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => {
                setInput(event.target.value)
                resize()
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  send()
                }
              }}
              rows={1}
              placeholder={streaming ? '正在生成回复…' : '发送消息，和角色聊聊吧…'}
              className="chat-textarea"
              disabled={!session && !ensureError}
            />
            <button
              type="button"
              onClick={streaming ? stop : send}
              disabled={streaming ? false : (!input.trim() || !session)}
              className="chat-send"
              aria-label={streaming ? '停止生成' : '发送'}
            >
              {streaming ? (
                stopping ? <Loader2 size={14} className="animate-spin" /> : <Square size={14} fill="currentColor" />
              ) : (
                <Send size={17} />
              )}
            </button>
          </div>
          <p className="chat-hint">
            Enter 发送 · Shift+Enter 换行 · 消息写入后端数据库，回复经后端 SSE 流式返回；支持重新生成与撤回最后一轮。
          </p>
        </div>
      </div>

      <ChatSettingsSheet
        open={settingsOpen}
        onOpenChange={(next) => {
          setSettingsOpen(next)
          if (!next) setSettingsError('')
        }}
        options={chatOptions}
        preferences={preferences}
        session={session}
        saving={savingSettings}
        error={settingsError}
        onSave={saveSettings}
      />

      <ChatToolsSheet
        open={toolsOpen}
        onOpenChange={setToolsOpen}
        defaultText={toolsSeed}
        mediaOptions={mediaOptions}
        voiceId={localVoice}
        onVoiceChange={(next) => setLocalVoice(next)}
      />
    </div>
  )
}
