import { useDeferredValue, useEffect, useId, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Bug,
  Check,
  Copy,
  Eye,
  FileText,
  Inbox,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import { toast } from '../../../components/kit'
import { adminApi } from '../../../api/admin'
import { queryKeys } from '../../../api/queryKeys'
import { adminSectionPath, navigate, useLocation } from '../../../router'
import { fmtDateTime } from '../schema'
import PaginationBar from '../components/PaginationBar'

const STATUS_META = {
  pending: { label: '进行中', tone: 'blue' },
  completed: { label: '已完成', tone: 'success' },
  failed: { label: '失败', tone: 'danger' },
  stopped: { label: '已停止', tone: 'warning' },
}

const TYPE_LABELS = {
  send: '发送消息',
  regenerate: '重新生成',
  image_prompt: '生图提示词编译',
}

const ROLE_LABELS = {
  system: '系统提示词',
  user: '用户',
  assistant: '助手（历史回复）',
  tool: '工具',
}

const PER_PAGE = 30

function formatNumber(value) {
  return Number(value || 0).toLocaleString('zh-CN')
}

function formatLatency(value) {
  if (value === null || value === undefined) return '—'
  const ms = Number(value)
  if (!Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${ms} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

function formatCallTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

function textValue(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function promptMessageText(message) {
  return textValue(message?.content)
}

function parameterSummary(call) {
  const options = call?.request_options || {}
  const parts = []
  if (call?.temperature !== null && call?.temperature !== undefined) {
    parts.push(`温度 ${call.temperature}`)
  } else if (typeof options.temperature === 'number') {
    parts.push(`温度 ${options.temperature}`)
  }
  if (call?.max_tokens !== null && call?.max_tokens !== undefined) {
    parts.push(`最大输出 ${call.max_tokens}`)
  }
  for (const [key, label] of [
    ['top_p', 'top_p'],
    ['frequency_penalty', '频率惩罚'],
    ['presence_penalty', '存在惩罚'],
  ]) {
    if (typeof options[key] === 'number') parts.push(`${label} ${options[key]}`)
  }
  return parts.join(' · ') || '—'
}

async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      /* 非安全上下文 / 权限被拒时回退 */
    }
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || { label: status || '未知', tone: 'neutral' }
  return <span className={`stt-badge is-${meta.tone}`}>{meta.label}</span>
}

function CallDetailModal({ callId, onClose }) {
  const titleId = `stt-debug-detail-${useId().replace(/:/g, '')}`
  const [tab, setTab] = useState('messages')
  const [copiedKey, setCopiedKey] = useState('')
  const detailQuery = useQuery({
    queryKey: queryKeys.admin.modelCallDetail(callId),
    queryFn: () => adminApi.modelCall(callId),
    enabled: Boolean(callId),
    staleTime: 15_000,
  })

  const call = detailQuery.data
  const messages = Array.isArray(call?.request?.messages) ? call.request.messages : []
  const rawJson = JSON.stringify(call?.request || {}, null, 2)
  const messagesText = messages
    .map((message, index) => {
      const role = message?.role || 'message'
      return `[${index + 1}] ${role}\n${promptMessageText(message)}`
    })
    .join('\n\n')
  const response = call?.response || {}
  const outputContent = typeof response.content === 'string' ? response.content : ''
  const outputReasoning =
    typeof response.reasoning_content === 'string' ? response.reasoning_content : ''
  const hasOutput = Boolean(outputContent || outputReasoning)
  const outputChars = outputContent.length + outputReasoning.length

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const handleBackdrop = (event) => {
    if (event.target === event.currentTarget) onClose?.()
  }

  const handleCopy = async (key, text, label) => {
    const ok = await copyToClipboard(String(text ?? ''))
    if (!ok) {
      toast('复制失败，请检查浏览器剪贴板权限')
      return
    }
    setCopiedKey(key)
    toast(`已复制${label}`)
    window.setTimeout(() => {
      setCopiedKey((current) => (current === key ? '' : current))
    }, 1800)
  }

  const errorMessage = call?.error_message
  const responseSummary = call
    ? `${formatLatency(call.latency_ms)} · ${formatNumber(call.total_tokens)} tokens · 输出 ${formatNumber(call.output_chars)} 字符`
    : '—'

  return (
    <div className="stt-modal-backdrop" role="presentation" onMouseDown={handleBackdrop}>
      <div
        className="stt-modal is-wide stt-debug-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="stt-modal-head">
          <div className="stt-modal-heading">
            <span className="stt-modal-icon">
              <Bug size={18} strokeWidth={1.8} />
            </span>
            <div className="stt-modal-titles">
              <h2 id={titleId}>{call ? `模型调用 #${call.id}` : `模型调用 #${callId}`}</h2>
              <p>
                {call
                  ? `${call.model || '未知模型'} · ${formatCallTime(call.created_at)}`
                  : '正在读取本次调用的提示词与输出…'}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="关闭模型调用详情" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className="stt-modal-body">
          {detailQuery.isLoading ? (
            <div className="stt-loading">
              <Loader2 size={19} className="stt-spin" />
              <span>正在读取最终提示词、请求参数与完整输出…</span>
            </div>
          ) : detailQuery.isError ? (
            <div className="stt-alert is-danger" role="alert">
              <AlertTriangle size={16} />
              <span>加载调用详情失败：{detailQuery.error?.message || '请稍后重试'}</span>
              <button type="button" className="stt-alert-action" onClick={() => detailQuery.refetch()}>
                重试
              </button>
            </div>
          ) : call ? (
            <>
              <div className="stt-debug-detail-note">
                <ShieldCheck size={14} />
                <span>
                  {call.call_type === 'image_prompt'
                    ? '以下为生图提示词编译实际发往上游模型的请求快照与本次返回的完整输出：提示词包含固定的导演规则、角色外观锚点、当前角色档案、目标回复与最近对话；输出可能为空或解析失败，因此本次编译仍可能报错。'
                    : '以下为实际发往上游模型的请求快照与本次返回的完整输出：提示词已包含角色卡、世界书、预设与历史消息组装后的最终结果；输出可能为部分内容（例如失败或手动停止）。'}
                </span>
              </div>

              {errorMessage ? (
                <div className="stt-alert is-danger" role="alert">
                  <AlertTriangle size={16} />
                  <span>
                    <strong>调用失败：</strong>
                    {errorMessage}
                  </span>
                </div>
              ) : null}

              <div className="stt-chat-detail-grid stt-debug-meta-grid">
                <div className="stt-chat-detail-item">
                  <span className="stt-chat-detail-label">状态</span>
                  <strong>
                    <StatusBadge status={call.status} />
                  </strong>
                  <small>{call.finish_reason ? `finish_reason: ${call.finish_reason}` : '暂无 finish_reason'}</small>
                </div>
                <div className="stt-chat-detail-item">
                  <span className="stt-chat-detail-label">调用类型</span>
                  <strong>{TYPE_LABELS[call.call_type] || call.call_type || '—'}</strong>
                  <small>调用记录 #{call.id}</small>
                </div>
                <div className="stt-chat-detail-item">
                  <span className="stt-chat-detail-label">对话 / 角色</span>
                  <strong>{call.session_title || `会话 #${call.chat_session_id ?? '—'}`}</strong>
                  <small>
                    会话 #{call.chat_session_id ?? '—'}
                    {call.character_name ? ` · 角色：${call.character_name}` : ' · 无绑定角色'}
                  </small>
                </div>
                <div className="stt-chat-detail-item">
                  <span className="stt-chat-detail-label">调用者</span>
                  <strong>{call.user_name || call.user_email || `用户 #${call.user_id ?? '—'}`}</strong>
                  <small>{call.user_email || '未记录邮箱'}</small>
                </div>
                <div className="stt-chat-detail-item">
                  <span className="stt-chat-detail-label">模型 / 服务商</span>
                  <strong>{call.model || '—'}</strong>
                  <small>
                    {call.provider || '—'}
                    {call.api_connection_id ? ` · 连接 #${call.api_connection_id}` : ''}
                  </small>
                </div>
                <div className="stt-chat-detail-item">
                  <span className="stt-chat-detail-label">预设</span>
                  <strong>{call.preset_name || '未绑定预设'}</strong>
                  <small>{call.preset_id ? `预设 #${call.preset_id}` : '使用内置或默认提示词顺序'}</small>
                </div>
                <div className="stt-chat-detail-item">
                  <span className="stt-chat-detail-label">采样参数</span>
                  <strong>{parameterSummary(call)}</strong>
                  <small>{formatNumber(call.message_count)} 条消息 · {formatNumber(call.prompt_chars)} 字符</small>
                </div>
                <div className="stt-chat-detail-item">
                  <span className="stt-chat-detail-label">耗时 / 用量</span>
                  <strong>{responseSummary}</strong>
                  <small>{call.finished_at ? `完成于 ${formatCallTime(call.finished_at)}` : '尚未收到完成回调'}</small>
                </div>
              </div>

              <div className="stt-debug-detail-bar">
                <div className="stt-chat-tabs" role="tablist" aria-label="查看调用内容">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'messages'}
                    className={`stt-tab${tab === 'messages' ? ' is-active' : ''}`}
                    onClick={() => setTab('messages')}
                  >
                    提示词消息
                    <span className="stt-tab-count">{messages.length}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'output'}
                    className={`stt-tab${tab === 'output' ? ' is-active' : ''}`}
                    onClick={() => setTab('output')}
                  >
                    <MessageSquareText size={13} />
                    完整输出
                    {hasOutput ? (
                      <span className="stt-tab-count">{formatNumber(outputChars)}</span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'json'}
                    className={`stt-tab${tab === 'json' ? ' is-active' : ''}`}
                    onClick={() => setTab('json')}
                  >
                    <FileText size={13} />
                    完整请求 JSON
                  </button>
                </div>
                {tab === 'messages' ? (
                  <button
                    type="button"
                    className="stt-debug-copy-btn"
                    disabled={messages.length === 0}
                    onClick={() => handleCopy('all-messages', messagesText, '全部提示词')}
                  >
                    {copiedKey === 'all-messages' ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === 'all-messages' ? '已复制' : '复制全部提示词'}
                  </button>
                ) : tab === 'output' ? (
                  <button
                    type="button"
                    className="stt-debug-copy-btn"
                    disabled={!outputContent}
                    onClick={() => handleCopy('output-content', outputContent, '输出正文')}
                  >
                    {copiedKey === 'output-content' ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === 'output-content' ? '已复制' : '复制正文'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="stt-debug-copy-btn"
                    onClick={() => handleCopy('raw-json', rawJson, '完整请求 JSON')}
                  >
                    {copiedKey === 'raw-json' ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === 'raw-json' ? '已复制' : '复制 JSON'}
                  </button>
                )}
              </div>

              {tab === 'messages' ? (
                messages.length > 0 ? (
                  <div className="stt-debug-messages" role="tabpanel" aria-label="最终提示词消息">
                    {messages.map((message, index) => {
                      const role = ['system', 'user', 'assistant', 'tool'].includes(message?.role)
                        ? message.role
                        : 'system'
                      const content = promptMessageText(message)
                      const messageKey = `message-${index}`
                      return (
                        <article key={messageKey} className={`stt-debug-msg is-${role}`}>
                          <header className="stt-debug-msg-head">
                            <span className="stt-debug-msg-index">#{index + 1}</span>
                            <span className="stt-debug-msg-role">{ROLE_LABELS[role] || role}</span>
                            <span className="stt-debug-msg-size">{formatNumber(content.length)} 字符</span>
                            <button
                              type="button"
                              className="stt-debug-msg-copy"
                              onClick={() => handleCopy(messageKey, content, `第 ${index + 1} 条消息`)}
                              title="复制这条消息"
                            >
                              {copiedKey === messageKey ? <Check size={12} /> : <Copy size={12} />}
                              {copiedKey === messageKey ? '已复制' : '复制'}
                            </button>
                          </header>
                          <pre className="stt-debug-msg-content">{content || '（空内容）'}</pre>
                        </article>
                      )
                    })}
                  </div>
                ) : (
                  <div className="stt-debug-detail-empty">这次调用没有记录到提示词消息。</div>
                )
              ) : tab === 'output' ? (
                hasOutput ? (
                  <div className="stt-debug-output" role="tabpanel" aria-label="完整模型输出">
                    {outputContent ? (
                      <section className="stt-debug-output-block is-content">
                        <header className="stt-debug-output-head">
                          <div className="stt-debug-output-title-wrap">
                            <span className="stt-debug-output-title">正文输出</span>
                            <span className="stt-debug-output-size">
                              {formatNumber(outputContent.length)} 字符
                            </span>
                          </div>
                          <button
                            type="button"
                            className="stt-debug-msg-copy"
                            onClick={() => handleCopy('output-content', outputContent, '输出正文')}
                            title="复制完整正文"
                          >
                            {copiedKey === 'output-content' ? (
                              <Check size={12} />
                            ) : (
                              <Copy size={12} />
                            )}
                            {copiedKey === 'output-content' ? '已复制' : '复制正文'}
                          </button>
                        </header>
                        <pre className="stt-debug-output-content">{outputContent}</pre>
                      </section>
                    ) : null}
                    {outputReasoning ? (
                      <section className="stt-debug-output-block is-reasoning">
                        <header className="stt-debug-output-head">
                          <div className="stt-debug-output-title-wrap">
                            <span className="stt-debug-output-title">思考过程</span>
                            <span className="stt-debug-output-size">
                              reasoning_content · {formatNumber(outputReasoning.length)} 字符
                            </span>
                          </div>
                          <button
                            type="button"
                            className="stt-debug-msg-copy"
                            onClick={() =>
                              handleCopy('output-reasoning', outputReasoning, '思考过程')
                            }
                            title="复制完整思考过程"
                          >
                            {copiedKey === 'output-reasoning' ? (
                              <Check size={12} />
                            ) : (
                              <Copy size={12} />
                            )}
                            {copiedKey === 'output-reasoning' ? '已复制' : '复制思考过程'}
                          </button>
                        </header>
                        <pre className="stt-debug-output-content">{outputReasoning}</pre>
                      </section>
                    ) : null}
                  </div>
                ) : (
                  <div
                    className="stt-debug-detail-empty"
                    role="tabpanel"
                    aria-label="完整模型输出"
                  >
                    {call.status === 'pending'
                      ? '模型尚未返回输出，请稍后刷新查看。'
                      : '本次调用没有记录到完整的输出结果（可能是旧记录，或上游未返回正文 / 思考内容）。'}
                  </div>
                )
              ) : (
                <pre className="stt-debug-json" role="tabpanel" aria-label="完整请求 JSON">
                  {rawJson}
                </pre>
              )}
            </>
          ) : null}
        </div>

        <footer className="stt-modal-foot">
          <span className="stt-foot-note">
            仅超级管理员可见 · 不记录 API Key、请求头与上游地址
          </span>
          <div className="stt-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              关闭
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}

export default function ChatDebuggerPanel() {
  const location = useLocation()
  const querySession = new URLSearchParams(location.search).get('session') || ''
  const [sessionId, setSessionId] = useState(querySession)
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [status, setStatus] = useState('')
  const [callType, setCallType] = useState('')
  const [page, setPage] = useState(1)
  const [detailId, setDetailId] = useState(null)

  useEffect(() => {
    setSessionId(querySession)
    setPage(1)
  }, [querySession])

  const keyword = deferredSearch.trim()
  const params = {
    page,
    per_page: PER_PAGE,
    ...(sessionId ? { session_id: sessionId } : {}),
    ...(status ? { status } : {}),
    ...(callType ? { call_type: callType } : {}),
    ...(keyword ? { search: keyword } : {}),
  }

  const listQuery = useQuery({
    queryKey: queryKeys.admin.modelCallList(params),
    queryFn: () => adminApi.modelCalls(params),
    staleTime: 10_000,
    placeholderData: keepPreviousData,
  })

  const items = Array.isArray(listQuery.data?.items) ? listQuery.data.items : []
  const total = Number(listQuery.data?.total ?? items.length ?? 0)
  const lastPage = Math.max(1, Number(listQuery.data?.last_page ?? 1))
  const loading = Boolean(listQuery.isLoading)
  const error = listQuery.error
  const activeFilters = Boolean(sessionId || keyword || status || callType)

  const updateFilter = (setter) => (event) => {
    setter(event.target.value)
    setPage(1)
  }

  const clearSessionFilter = () => {
    setSessionId('')
    setPage(1)
    navigate(adminSectionPath('debugger'), { replace: true })
  }

  return (
    <section className="stt-panel">
      <div className="stt-panel-head">
        <div className="stt-panel-title-wrap">
          <span className="stt-panel-icon">
            <Bug size={18} strokeWidth={1.8} />
          </span>
          <div className="stt-panel-title-text">
            <h2 className="stt-panel-title">
              对话调试器
              <span className="stt-count-chip">{total}</span>
              <span className="stt-debug-only-badge">
                <ShieldCheck size={12} />
                超管专属
              </span>
            </h2>
            <p className="stt-panel-desc">
              记录对话发送、重新生成与生图提示词编译每一次真实调用 AI 模型的最终提示词、请求参数、完整输出与结果摘要；便于排查预设、世界书、历史消息与生图标签的组装问题，也能对照查看模型实际返回了什么。
            </p>
          </div>
        </div>
      </div>

      <div className="stt-debug-privacy-note">
        <ShieldCheck size={15} />
        <span>
          调试记录包含完整角色卡、世界书、对话历史与模型输出，仅超级管理员可使用和查看；普通管理员既不会看到菜单，也无法访问对应接口。
        </span>
      </div>

      <div className="stt-toolbar stt-debug-toolbar">
        <div className="stt-search">
          <Search size={15} />
          <input
            value={search}
            onChange={updateFilter(setSearch)}
            placeholder="搜索对话标题、用户、角色、预设、模型或调用 / 会话 ID…"
            aria-label="搜索模型调用记录"
          />
          {search ? (
            <button
              type="button"
              className="stt-search-clear"
              aria-label="清空搜索"
              onClick={() => {
                setSearch('')
                setPage(1)
              }}
            >
              <X size={14} />
            </button>
          ) : null}
        </div>
        <select
          className="stt-input stt-debug-select"
          value={status}
          onChange={updateFilter(setStatus)}
          aria-label="按调用状态筛选"
        >
          <option value="">全部状态</option>
          {Object.entries(STATUS_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
        <select
          className="stt-input stt-debug-select"
          value={callType}
          onChange={updateFilter(setCallType)}
          aria-label="按调用类型筛选"
        >
          <option value="">全部类型</option>
          {Object.entries(TYPE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <span className="stt-count">
          {loading ? '读取中…' : `${total} 条`}
          {activeFilters ? '（已筛选）' : ''}
        </span>
        <button
          type="button"
          className="icon-btn stt-refresh-btn"
          aria-label="刷新模型调用记录"
          title="刷新模型调用记录"
          onClick={() => listQuery.refetch()}
        >
          <RefreshCw size={15} className={listQuery.isFetching ? 'stt-spin' : ''} />
        </button>
      </div>

      {sessionId ? (
        <div className="stt-debug-session-filter">
          <span>
            <MessageSquareText size={14} />
            仅显示会话 #{sessionId} 的模型调用
          </span>
          <button type="button" className="stt-debug-link-btn" onClick={clearSessionFilter}>
            查看全部调用
            <X size={12} />
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="stt-alert is-danger" role="alert">
          <AlertTriangle size={16} />
          <span>加载失败：{error?.message || '请检查后端服务是否正常'}</span>
          <button type="button" className="stt-alert-action" onClick={() => listQuery.refetch()}>
            重试
          </button>
        </div>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="stt-loading">
          <Loader2 size={20} className="stt-spin" />
          <span>正在读取模型调用记录…</span>
        </div>
      ) : items.length === 0 ? (
        !error ? (
          <div className="stt-empty">
            <span className="stt-empty-icon">
              <Inbox size={24} strokeWidth={1.6} />
            </span>
            <h3 className="stt-empty-title">{activeFilters ? '没有匹配的模型调用' : '暂无模型调用记录'}</h3>
            <p className="stt-empty-desc">
              {activeFilters
                ? '换个关键词或筛选条件试试。新记录会在下一次发送消息、重新生成或编译生图提示词时产生。'
                : '用户发送消息、重新生成回复或编译生图提示词后，这里会记录实际发往 AI 模型的最终提示词、请求参数和完整输出。'}
            </p>
          </div>
        ) : null
      ) : (
        <>
          <p className="stt-debug-scroll-hint">左右滑动表格可查看模型、提示词与结果，操作列已固定在右侧。</p>
          <div className="stt-table-wrap">
            <table className="stt-table stt-chat-table stt-debug-table">
              <thead>
                <tr>
                  <th>时间 / 类型</th>
                  <th>对话 / 调用者</th>
                  <th>模型 / 预设</th>
                  <th>提示词 / 结果</th>
                  <th className="stt-row-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((call) => {
                  const statusMeta = STATUS_META[call.status] || {
                    label: call.status || '未知',
                    tone: 'neutral',
                  }
                  return (
                    <tr key={call.id} data-call-id={call.id}>
                      <td>
                        <div className="stt-debug-time">
                          <strong>{fmtDateTime(call.created_at)}</strong>
                          <small>
                            调用 #{call.id} · {TYPE_LABELS[call.call_type] || call.call_type || '—'}
                          </small>
                        </div>
                      </td>
                      <td>
                        <div className="stt-debug-conversation">
                          <strong title={call.session_title || ''}>
                            {call.session_title || `会话 #${call.chat_session_id ?? '—'}`}
                          </strong>
                          <small>
                            会话 #{call.chat_session_id ?? '—'}
                            {call.character_name ? ` · ${call.character_name}` : ' · 无绑定角色'}
                          </small>
                          <small title={call.user_email || ''}>
                            调用者：
                            {call.user_name || call.user_email || `用户 #${call.user_id ?? '—'}`}
                            {call.user_email ? ` · ${call.user_email}` : ''}
                          </small>
                        </div>
                      </td>
                      <td>
                        <div className="stt-debug-model">
                          <strong>{call.model || '—'}</strong>
                          <small title={call.preset_name || ''}>
                            {call.preset_name || '未绑定预设'}
                            {call.provider ? ` · ${call.provider}` : ''}
                          </small>
                        </div>
                      </td>
                      <td>
                        <div className="stt-debug-prompt-result">
                          <div className="stt-debug-prompt-line">
                            <strong>{formatNumber(call.message_count)} 条消息</strong>
                            <span className={`stt-badge is-${statusMeta.tone}`}>{statusMeta.label}</span>
                          </div>
                          <small>
                            {formatNumber(call.prompt_chars)} 字符 · {formatNumber(call.total_tokens)} tokens
                          </small>
                          <small>
                            {formatLatency(call.latency_ms)}
                            {call.max_tokens ? ` · 最大输出 ${call.max_tokens}` : ''}
                          </small>
                          {call.error_message ? (
                            <small className="stt-debug-result-error" title={call.error_message}>
                              {call.error_message}
                            </small>
                          ) : null}
                        </div>
                      </td>
                      <td className="stt-row-actions">
                        <div className="stt-row-actions-inner">
                          <button
                            type="button"
                            className="stt-row-btn"
                            onClick={() => setDetailId(call.id)}
                            title="查看本次调用实际使用的最终提示词与请求参数"
                          >
                            <Eye size={13} />
                            查看提示词
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <PaginationBar
            page={page}
            lastPage={lastPage}
            total={total}
            perPage={PER_PAGE}
            isFetching={listQuery.isFetching}
            onPageChange={setPage}
          />

          {listQuery.isError ? (
            <div className="stt-alert is-danger" role="alert">
              <AlertTriangle size={16} />
              <span>刷新失败：{error?.message || '请稍后重试'}</span>
              <button type="button" className="stt-alert-action" onClick={() => listQuery.refetch()}>
                重试
              </button>
            </div>
          ) : null}
        </>
      )}

      {detailId ? (
        <CallDetailModal
          key={String(detailId)}
          callId={detailId}
          onClose={() => setDetailId(null)}
        />
      ) : null}
    </section>
  )
}
