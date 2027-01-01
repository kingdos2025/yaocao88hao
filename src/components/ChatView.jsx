import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useRafStream } from '../stream/useRafStream'
import StreamingMarkdown from './StreamingMarkdown'
import ChatSettingsSheet from './ChatSettingsSheet'
import MessageActions from './MessageActions'
import ChatSessionActions from './ChatSessionActions'
import ChatActionMenu from './ChatActionMenu'
import { navigate } from '../router'
import { usePersistentState } from '../hooks/usePersistentState'
import { toast } from './kit'
import { chatsApi } from '../api/endpoints'
import { queryKeys } from '../api/queryKeys'
import { mapSession } from '../api/mappers'
import { resolveApiAsset } from '../config'
import CharacterStatusPanel from '../modules/mvu/CharacterStatusPanel'
import { decorateMvuMessages, getStreamingMvuView, parseMvuContent } from '../modules/mvu/mvu'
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

const initialSessionFromUrl = () => {
  if (typeof window === 'undefined') return ''
  return new URLSearchParams(window.location.search).get('session') || ''
}

/** 单条角色回复最新一张已完成的配图 → 该对话楼层的壁纸 URL */
const wallpaperFromMessage = (message) => {
  if (!message || message.role !== 'assistant') return ''
  const completed = (Array.isArray(message.creations) ? message.creations : [])
    .filter((creation) => creation?.type === 'image' && creation?.status === 'completed')
    .sort((a, b) => Number(a.id) - Number(b.id))
  for (let index = completed.length - 1; index >= 0; index -= 1) {
    const result = completed[index].result || {}
    const raw = (Array.isArray(result.urls) && result.urls[0])
      || result.url
      || (Array.isArray(result.files) && result.files[0] ? `/api/v1/media/images/${result.files[0]}` : '')
    const resolved = raw ? resolveApiAsset(raw) : ''
    if (resolved) return resolved
  }
  return ''
}

/** 楼层定位条悬浮提示用的纯文本摘要 */
const floorPreviewText = (content) => {
  const text = String(content || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~|\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return '角色回复'
  return text.length > 20 ? `${text.slice(0, 20)}…` : text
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
  const suppressEnsureRef = useRef(null)

  const session = useMemo(() => {
    const fromList = sessions.find((item) => String(item.id) === String(sessionId))
    if (fromList) return fromList
    if (fallbackSession && String(fallbackSession.id) === String(sessionId)) return fallbackSession
    return null
  }, [sessions, sessionId, fallbackSession])

  useEffect(() => {
    const suppressed = suppressEnsureRef.current
    if (suppressed && session && String(session.id) !== String(suppressed.deletedId)) {
      suppressEnsureRef.current = null
    }
  }, [session])

  // 确保当前角色至少有一个会话；没有则自动创建（带角色开场白）
  useEffect(() => {
    if (session) return
    if (sessionsError) return
    if (suppressEnsureRef.current?.characterId === String(characterId)) return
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
  // 本轮回复完成后需要自动生成的媒体类型（仅作用于新完成的这条助手消息）
  const [autoTarget, setAutoTarget] = useState(null)
  const [activeFloorId, setActiveFloorId] = useState(null)
  const bodyRef = useRef(null)
  const textareaRef = useRef(null)
  const streamingRef = useRef(false)
  const abortRef = useRef(null)
  const partialRef = useRef('')
  const stoppedRef = useRef(false)
  const doneMessageIdRef = useRef(null)
  const aliveRef = useRef(true)
  const floorJumpPinRef = useRef({ id: null, until: 0 })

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
    setAutoTarget(null)
    setActiveFloorId(null)
    floorJumpPinRef.current = { id: null, targetTop: 0, until: 0 }
  }, [sessionId, char.id])

  const serverVisible = useMemo(
    () => (regeneratingId != null ? (serverMessages || []).filter((m) => m.id !== regeneratingId) : serverMessages || []),
    [serverMessages, regeneratingId],
  )
  const ordered = useMemo(
    () => [...serverVisible, ...optimistic].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)),
    [serverVisible, optimistic],
  )
  const {
    items: displayMessages,
    lastAssistantId: latestAssistantId,
  } = useMemo(() => decorateMvuMessages(ordered), [ordered])
  const streamView = useMemo(() => getStreamingMvuView(stream.text), [stream.text])
  // 每条助手回复是一个可定位的对话楼层（含初始欢迎语）；用户消息不单独占刻度
  const floorMarkers = useMemo(
    () => displayMessages
      .filter((message) => message?.role === 'assistant')
      .map((message, index) => ({
        id: String(message.id),
        index: index + 1,
        preview: floorPreviewText(message.content || message.error || ''),
      })),
    [displayMessages],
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
    }
  }, [sessionId])

  useEffect(() => {
    setInput('')
    setNotesOpen(false)
    setError(null)
    setAtBottom(true)
  }, [char.id])

  /** 根据阅读线（滚动视口上方约 38% 处）更新当前楼层；滚动到底时高亮最后一层 */
  const updateActiveFloor = useCallback(() => {
    const el = bodyRef.current
    if (!el) return
    const nodes = Array.from(el.querySelectorAll('[data-floor-id]'))
    if (!nodes.length) {
      setActiveFloorId(null)
      return
    }
    const now = Date.now()
    const pinned = floorJumpPinRef.current
    if (pinned.id) {
      const pinnedNode = nodes.some((node) => node.dataset.floorId === pinned.id)
      // 点击跳转期间（平滑滚动中）或停在点击的目标位置未再手动滚动时，保留用户选中的楼层高亮。
      // 若目标楼层在底部无法对齐到上方、滚动被夹在最后一段，也仍然高亮用户点击的那一层。
      if (pinnedNode && (pinned.until > now || Math.abs(el.scrollTop - (pinned.targetTop || 0)) < 2)) {
        setActiveFloorId(pinned.id)
        return
      }
      floorJumpPinRef.current = { id: null, targetTop: 0, until: 0 }
    }
    const bodyRect = el.getBoundingClientRect()
    const readingLine = bodyRect.top + el.clientHeight * 0.38
    let current = nodes[0].dataset.floorId
    for (const node of nodes) {
      if (node.getBoundingClientRect().top <= readingLine) current = node.dataset.floorId
      else break
    }
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 4) {
      current = nodes[nodes.length - 1].dataset.floorId
    }
    setActiveFloorId((prev) => (prev === current ? prev : current))
  }, [])

  const handleBodyScroll = () => {
    const el = bodyRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    setAtBottom((prev) => (prev === near ? prev : near))
    updateActiveFloor()
  }

  // 消息增删 / 换会话 / 布局变化（如展开攻略、加载壁纸）后刷新当前楼层
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const frame = requestAnimationFrame(updateActiveFloor)
    const observer = typeof ResizeObserver !== 'undefined' && bodyRef.current
      ? new ResizeObserver(updateActiveFloor)
      : null
    if (observer) observer.observe(bodyRef.current)
    window.addEventListener('resize', updateActiveFloor)
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', updateActiveFloor)
    }
  }, [ordered, sessionId, isLoading, updateActiveFloor])

  /** 点击定位条刻度：平滑滚动把目标楼层带到对话区上方；未再滚动前固定高亮用户点击的楼层 */
  const jumpToFloor = (floorId) => {
    const el = bodyRef.current
    if (!el) return
    const target = Array.from(el.querySelectorAll('[data-floor-id]')).find((node) => node.dataset.floorId === floorId)
    if (!target) return
    setActiveFloorId(floorId)
    const bodyRect = el.getBoundingClientRect()
    const targetRect = target.getBoundingClientRect()
    const offset = Math.min(88, Math.max(20, el.clientHeight * 0.16))
    const targetTop = Math.max(0, Math.min(
      el.scrollTop + targetRect.top - bodyRect.top - offset,
      Math.max(0, el.scrollHeight - el.clientHeight),
    ))
    floorJumpPinRef.current = { id: floorId, targetTop, until: Date.now() + 950 }
    el.scrollTo({
      top: targetTop,
      behavior: 'smooth',
    })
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
      } else if (event.type === 'done') {
        if (event.stopped) stoppedRef.current = true
        if (event.message_id != null) doneMessageIdRef.current = event.message_id
      }
    },
  })

  const finishStreamCleanup = (controller) => {
    streamingRef.current = false
    if (abortRef.current === controller) abortRef.current = null
    setStopping(false)
    setGenerating(false)
  }

  /**
   * 角色回复成功落库后，按当前会话设置触发自动配图 / 自动语音。
   * 只把本轮消息 id 交给 MessageActions，由其已有的生成流程负责 pending 面板、错误提示与结果缓存；
   * 不阻塞发送结束，也不把媒体生成耗时算进“思考中”。
   */
  const scheduleAutoCreations = (messageId) => {
    if (!messageId || stoppedRef.current) return
    const context = session?.context || {}
    if (!context.auto_image && !context.auto_voice) return
    const imageModels = Array.isArray(mediaOptions?.image_models) ? mediaOptions.image_models : []
    const ttsModels = Array.isArray(mediaOptions?.tts_models) ? mediaOptions.tts_models : []
    const wantImage = Boolean(context.auto_image) && Boolean(mediaOptions?.image_configured) && imageModels.length > 0
    const wantVoice = Boolean(context.auto_voice) && Boolean(mediaOptions?.tts_configured) && ttsModels.length > 0
    if (!wantImage && !wantVoice) return
    setAutoTarget({
      messageId: String(messageId),
      image: wantImage,
      voice: wantVoice,
      imageModel: imageModels.includes(context.image_model) ? context.image_model : (imageModels[0] || ''),
      ttsModel: ttsModels.includes(context.tts_model) ? context.tts_model : (ttsModels[0] || ''),
    })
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
    doneMessageIdRef.current = null
    partialRef.current = ''
    stream.reset()
    setGenerating(true)
    setThinkingPhase('waiting')
    setThinkingSeconds(0)
    setAutoTarget(null)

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
      const doneId = doneMessageIdRef.current
      if (stoppedRef.current) toast('已停止生成')
      stream.finish()
      setOptimistic([])
      if (!stoppedRef.current) scheduleAutoCreations(doneId)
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
          const partialBody = parseMvuContent(partial).body
          if (partialBody.trim()) {
            setOptimistic((prev) => [
              ...prev,
              { id: makeId(), role: 'assistant', content: partialBody, createdAt: Date.now(), stopped: true },
            ])
          }
        }
        setError('已停止生成。')
      } else {
        setOptimistic([])
        setError(err?.message || '对话生成失败，请稍后重试。')
        await refetchMessages?.().catch(() => {})
      }
    } finally {
      finishStreamCleanup(controller)
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet })
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks })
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
    doneMessageIdRef.current = null
    partialRef.current = ''
    stream.reset()
    setGenerating(true)
    setThinkingPhase('waiting')
    setThinkingSeconds(0)
    setAutoTarget(null)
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
      const doneId = doneMessageIdRef.current
      if (stoppedRef.current) toast('已停止重新生成')
      stream.finish()
      setOptimistic([])
      if (!stoppedRef.current) scheduleAutoCreations(doneId)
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
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet })
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks })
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
      const sourceContext = session?.context || {}
      const created = await chatsApi.create({
        character_id: Number(characterId),
        title: char.title,
        preset_id: session?.presetId ? Number(session.presetId) : null,
        api_connection_id: session?.connectionId ? Number(session.connectionId) : null,
        world_book_ids: Array.isArray(session?.worldBookIds) ? session.worldBookIds : [],
        model: model || null,
        temperature: Number(temperature),
        persona_id: session?.context?.persona_id || null,
        context: {
          image_model: sourceContext.image_model || null,
          tts_model: sourceContext.tts_model || null,
          auto_image: Boolean(sourceContext.auto_image),
          auto_voice: Boolean(sourceContext.auto_voice),
          max_output_tokens: sourceContext.max_output_tokens ?? null,
        },
      })
      setFallbackSession(mapSession(created))
      setSessionId(String(created.id))
      setOptimistic([])
      setRegeneratingId(null)
      setError(null)
      setStopping(false)
      setAutoTarget(null)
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

  const handleSessionDeleted = (deleted) => {
    if (!deleted?.id) return
    if (fallbackSession && String(fallbackSession.id) === String(deleted.id)) {
      setFallbackSession(null)
    }
    if (String(deleted.id) !== String(sessionId)) return

    // 当前正在查看的会话被删除：阻止自动补建空会话，优先切到同角色的其他会话，
    // 其次切到任意其他会话，没有任何会话时回到聊天记录列表。
    suppressEnsureRef.current = {
      characterId: String(characterId),
      deletedId: String(deleted.id),
    }
    // 使用查询缓存中的最新会话列表，避免闭包里包含本次之前已删除的会话。
    const cachedSessions = queryClient.getQueryData(queryKeys.chats)
    const latestSessions = Array.isArray(cachedSessions) ? cachedSessions : sessions
    const remaining = latestSessions.filter((item) => String(item.id) !== String(deleted.id))
    const sameCharacter = remaining.find(
      (item) => String(item.characterId) === String(characterId),
    )
    if (sameCharacter) {
      setSessionId(String(sameCharacter.id))
      window.history.replaceState(
        null,
        '',
        `/chat/${characterId}?session=${sameCharacter.id}`,
      )
      return
    }
    const next = remaining[0]
    if (next?.characterId != null) {
      navigate(`/chat/${next.characterId}?session=${next.id}`)
      return
    }
    navigate('/chat')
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
  // 用户端只展示独立的游玩攻略字段，不读取角色卡提示词（description / creator_notes 等）。
  const notesText = char.playGuide || ''
  const hasUserMessages = (serverMessages || []).some((m) => m.role === 'user')
  const hasAssistantMessages = (serverMessages || []).some((m) => m.role === 'assistant')
  const lastAssistant = [...(serverMessages || [])].reverse().find((m) => m.role === 'assistant')
  const streaming = generating || stream.isStreaming
  const imageModels = Array.isArray(mediaOptions?.image_models) ? mediaOptions.image_models : []
  const ttsModels = Array.isArray(mediaOptions?.tts_models) ? mediaOptions.tts_models : []
  const sessionImageModel = imageModels.includes(session?.context?.image_model) ? session.context.image_model : ''
  const sessionTtsModel = ttsModels.includes(session?.context?.tts_model) ? session.context.tts_model : ''
  const showFloorNav = floorMarkers.length >= 2
  const floorTickStep = Math.max(9, Math.min(18, Math.floor(300 / Math.max(floorMarkers.length, 1))))
  const currentFloorId = floorMarkers.some((floor) => floor.id === activeFloorId)
    ? activeFloorId
    : (floorMarkers[floorMarkers.length - 1]?.id || null)
  const archive = useMemo(() => {
    const list = [...sessions]
    if (fallbackSession && !list.some((item) => String(item.id) === String(fallbackSession.id))) {
      list.unshift(fallbackSession)
    }
    return list
  }, [sessions, fallbackSession])

  /**
   * 对话楼层壁纸继承链：
   * - 初始楼层（第一个助手回复 / 欢迎语）使用角色卡封面图；
   * - 某条助手回复若已有完成的配图（自动或手动生成），该楼层壁纸切换为该配图；
   * - 某条助手回复尚未生成配图（关闭自动、生成中或失败）则继续沿用上一层已生效的壁纸。
   * 只遍历已落库的助手楼层；流式回复占位沿用链尾（上一层）壁纸。
   */
  const floorWallpapers = useMemo(() => {
    const cover = char.image || ''
    const map = new Map()
    let inherited = cover
    let fromGenerated = false
    for (const message of displayMessages) {
      if (message.role !== 'assistant') continue
      const own = wallpaperFromMessage(message)
      const url = own || inherited || cover
      map.set(String(message.id), {
        url,
        source: own ? 'generated' : (fromGenerated ? 'inherited' : 'cover'),
      })
      if (own) {
        inherited = own
        fromGenerated = true
      }
    }
    return {
      map,
      tail: {
        url: inherited || cover,
        source: fromGenerated ? 'inherited' : 'cover',
      },
    }
  }, [displayMessages, char.image])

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
              <div
                key={item.id}
                className={`archive-item${isActive ? ' is-active' : ''}`}
              >
                <button
                  type="button"
                  className="archive-item-main"
                  onClick={() => switchSession(item)}
                  aria-current={isActive ? 'true' : undefined}
                >
                  <img src={item.image} alt="" className="archive-avatar" />
                  <span className="archive-text">
                    <span className="archive-top">
                      <b>{item.characterName || item.title}</b>
                      <small>{item.time}</small>
                    </span>
                    <span className="archive-preview">{item.preview}</span>
                  </span>
                </button>
                <ChatSessionActions
                  session={item}
                  onDeleted={handleSessionDeleted}
                  displayName={item.characterName || item.title || `会话 #${item.id}`}
                  menuLabel={`更多操作：${item.characterName || item.title || `会话 #${item.id}`}`}
                />
              </div>
            )
          })}
          {!archive.length ? <p className="chat-archive-empty">还没有对话记录</p> : null}
        </div>
      </aside>

      <div className={`chat-shell${showFloorNav ? ' has-floor-nav' : ''}`}>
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

        {/* 游玩攻略（来自 characters.play_guide，仅用户可见的安全字段） */}
        {notesText ? (
          <section className={`chat-notes${notesOpen ? ' is-open' : ''}`}>
            <div className="chat-notes-head">
              <span className="chat-notes-avatar">{(char.creator || '创').slice(0, 1)}</span>
              <b>{char.creator || '创作者'}</b>
              <button
                type="button"
                className="chat-notes-toggle"
                onClick={() => setNotesOpen((value) => !value)}
                aria-expanded={notesOpen}
                aria-controls="chat-notes-desc"
                aria-label={notesOpen ? '收起游玩攻略' : '展开游玩攻略'}
                title={notesOpen ? '收起游玩攻略' : '展开游玩攻略'}
              >
                {notesOpen ? (
                  <ChevronUp size={15} aria-hidden="true" />
                ) : (
                  <ChevronDown size={15} aria-hidden="true" />
                )}
              </button>
              <span className="chat-notes-tag">游玩攻略</span>
            </div>
            <p
              id="chat-notes-desc"
              className={`chat-notes-desc${notesOpen ? '' : ' is-clamped'}`}
            >
              {notesText}
            </p>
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

            {displayMessages.map((m) => {
              const wallpaper = m.role === 'assistant' ? floorWallpapers.map.get(String(m.id)) : null
              return (
              <div
                key={m.id}
                className={`msg${m.role === 'user' ? ' is-user' : ''}${m.mvu ? ' has-status' : ''}`}
                data-floor-id={m.role === 'assistant' ? String(m.id) : undefined}
              >
                <div
                  className={`bubble ${m.role === 'user' ? 'is-user' : 'is-ai'}${wallpaper?.url ? ' has-floor-wallpaper' : ''}`}
                  data-wallpaper-source={wallpaper?.source || undefined}
                  style={wallpaper?.url ? { '--floor-wallpaper': `url(${JSON.stringify(wallpaper.url)})` } : undefined}
                >
                  {m.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  ) : String(m.content || '').trim() ? (
                    <>
                      <StreamingMarkdown content={m.content} final />
                      {/^\d+$/.test(String(m.id)) ? (
                        <MessageActions
                          sessionId={sessionId}
                          message={m}
                          mediaOptions={mediaOptions}
                          defaultVoiceId={localVoice}
                          onVoiceChange={setLocalVoice}
                          imageModel={sessionImageModel}
                          ttsModel={sessionTtsModel}
                          characterId={char.id}
                          characterName={char.title}
                          autoGenerate={autoTarget && autoTarget.messageId === String(m.id) ? autoTarget : null}
                        />
                      ) : null}
                    </>
                  ) : (
                    <p className="chat-empty-reply" role="note">
                      {m.mvu
                        ? '本回合没有返回故事正文，角色状态已单独整理在下方。'
                        : (m.error ||
                          '模型这次没有返回正文内容（可能只输出了思考过程）。请重新生成或更换模型后重试。')}
                    </p>
                  )}
                </div>
                {m.role === 'assistant' && m.mvu ? (
                  <CharacterStatusPanel
                    mvu={m.mvu}
                    characterName={char.title}
                    defaultOpen={String(m.id) === String(latestAssistantId)}
                  />
                ) : null}
              </div>
              )
            })}

            {/* 正在流式生成的回复 */}
            {streaming && (
              <div className="msg">
                <div
                  className={`bubble is-ai${floorWallpapers.tail.url ? ' has-floor-wallpaper' : ''}`}
                  data-wallpaper-source={floorWallpapers.tail.source}
                  style={floorWallpapers.tail.url ? { '--floor-wallpaper': `url(${JSON.stringify(floorWallpapers.tail.url)})` } : undefined}
                >
                  {streamView.body ? (
                    <StreamingMarkdown content={streamView.body} final={false} />
                  ) : streamView.updating || streamView.hasUpdate ? (
                    <span className="mvu-stream-note" role="status" aria-live="polite">
                      <Sparkles size={13} aria-hidden="true" />
                      正在整理角色状态与故事正文…
                    </span>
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
                  {streamView.body && (streamView.updating || streamView.hasUpdate) ? (
                    <span className="mvu-stream-status" role="status">
                      <i aria-hidden="true" />
                      {streamView.updating ? '角色状态更新中，正文与状态已分开显示' : '角色状态已分离，正在生成独立面板'}
                    </span>
                  ) : null}
                  {streamView.body ? (
                    <span className="ml-0.5 inline-block h-4 w-[2px] animate-pulse bg-[var(--app-primary)] align-middle" />
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </div>

        {showFloorNav ? (
          <nav
            className="chat-floor-nav"
            aria-label="对话楼层定位"
            data-active-floor={currentFloorId || undefined}
          >
            <div
              className="chat-floor-nav-list"
              style={{ '--floor-tick-step': `${floorTickStep}px` }}
            >
              {floorMarkers.map((floor) => {
                const active = floor.id === currentFloorId
                return (
                  <button
                    key={floor.id}
                    type="button"
                    className={`chat-floor-tick${active ? ' is-active' : ''}`}
                    aria-label={`跳到第 ${floor.index} 层：${floor.preview}`}
                    aria-current={active ? 'true' : undefined}
                    title={`第 ${floor.index} 层 · ${floor.preview}`}
                    onClick={() => jumpToFloor(floor.id)}
                  />
                )
              })}
            </div>
          </nav>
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
            <span className="chat-tools-spacer" />
            <ChatActionMenu
              canRegenerate={hasUserMessages && !streaming && Boolean(session)}
              canWithdraw={hasUserMessages && !streaming && Boolean(session) && !withdrawTurn.isPending}
              canCreate={!streaming}
              regenerating={regeneratingId != null}
              withdrawing={withdrawTurn.isPending}
              creating={creatingChat}
              onRegenerate={regenerate}
              onWithdraw={withdrawLast}
              onNewChat={newChat}
            />
          </div>

          {!chatOptions?.chat_configured && chatOptions ? (
            <div className="chat-model-row">
              <span className="chat-model-warn">未配置可用对话模型连接</span>
            </div>
          ) : null}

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
        mediaOptions={mediaOptions}
        saving={savingSettings}
        error={settingsError}
        onSave={saveSettings}
      />

    </div>
  )
}
