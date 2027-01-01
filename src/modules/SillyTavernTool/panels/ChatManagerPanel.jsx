import { useDeferredValue, useEffect, useId, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Bug,
  Eye,
  Inbox,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from '../../../components/kit'
import { adminApi } from '../../../api/admin'
import { queryKeys } from '../../../api/queryKeys'
import { resolveApiAsset } from '../../../config'
import { adminSectionPath, navigate } from '../../../router'
import { fmtDateTime } from '../schema'
import { ConfirmDialog } from '../components/FormModal'
import PaginationBar from '../components/PaginationBar'

const TABS = [
  { key: 'all', label: '全部对话', trashed: 'with' },
  { key: 'normal', label: '正常对话', trashed: 'without' },
  { key: 'trashed', label: '已删除', trashed: 'only' },
]

const ROLE_LABELS = {
  user: '用户',
  assistant: '角色',
  system: '系统',
  tool: '工具',
}

const STATUS_LABELS = {
  active: '正常',
  archived: '已归档',
}

function displayTitle(session) {
  const title = typeof session?.title === 'string' ? session.title.trim() : ''
  return title || `未命名对话 #${session?.id ?? ''}`
}

function characterImage(character) {
  return resolveApiAsset(character?.cover_url || character?.avatar_url || '')
}

function messageText(content) {
  if (content === null || content === undefined) return '（空消息）'
  const text = String(content)
  return text || '（空消息）'
}

function ChatDetailModal({ detail, pendingDelete, onClose, onAskDelete, canViewDebugger }) {
  const titleId = `stt-chat-detail-${useId().replace(/:/g, '')}`
  const detailQuery = useQuery({
    queryKey: queryKeys.admin.chatDetail(detail.id),
    queryFn: () => adminApi.adminChat(detail.id),
    enabled: Boolean(detail?.id),
    staleTime: 5_000,
  })

  useEffect(() => {
    if (pendingDelete) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, pendingDelete])

  const session = detailQuery.data?.session || detail
  const messages = Array.isArray(detailQuery.data?.messages) ? detailQuery.data.messages : []
  const totalMessages = Number(
    detailQuery.data?.messages_total ?? session?.message_count ?? messages.length ?? 0,
  )
  const user = session?.user || null
  const character = session?.character || null
  const status = session?.trashed
    ? { label: '已删除（软删除）', tone: 'danger' }
    : session?.status === 'archived'
      ? { label: '已归档', tone: 'warning' }
      : { label: '正常', tone: 'success' }

  const handleBackdrop = (event) => {
    if (event.target === event.currentTarget && !pendingDelete) onClose?.()
  }

  return (
    <div className="stt-modal-backdrop" role="presentation" onMouseDown={handleBackdrop}>
      <div
        className="stt-modal is-wide stt-chat-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="stt-modal-head">
          <div className="stt-modal-heading">
            <span className="stt-modal-icon">
              <MessageSquareText size={18} strokeWidth={1.8} />
            </span>
            <div className="stt-modal-titles">
              <h2 id={titleId}>{displayTitle(session)}</h2>
              <p>
                会话 #{session?.id}
                {user ? ` · ${user.name || user.email || '未命名用户'}` : ''}
                {character ? ` · ${character.name}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="关闭对话详情"
            onClick={onClose}
            disabled={Boolean(pendingDelete)}
          >
            <X size={18} />
          </button>
        </header>

        <div className="stt-modal-body">
          {session?.trashed ? (
            <div className="stt-alert is-danger">
              <AlertTriangle size={16} />
              <span>
                该对话已被用户软删除
                {session.deleted_at ? `（${fmtDateTime(session.deleted_at)}）` : ''}
                ，记录仍保存在数据库中；彻底删除后将无法恢复。
              </span>
            </div>
          ) : null}

          <div className="stt-chat-detail-grid">
            <div className="stt-chat-detail-item">
              <span className="stt-chat-detail-label">用户</span>
              <strong>
                {user
                  ? user.name || user.email || `用户 #${session.user_id}`
                  : `用户 #${session?.user_id ?? '—'}（记录不存在）`}
              </strong>
              {user?.email ? <small>{user.email}</small> : null}
              {user?.deleted_at ? <small>该用户已被删除</small> : null}
            </div>
            <div className="stt-chat-detail-item">
              <span className="stt-chat-detail-label">角色</span>
              <strong>
                {character
                  ? character.name
                  : session?.character_id
                    ? `角色 #${session.character_id}（记录不存在）`
                    : '无绑定角色'}
              </strong>
              {character?.deleted_at ? <small>该角色已被删除</small> : null}
            </div>
            <div className="stt-chat-detail-item">
              <span className="stt-chat-detail-label">状态</span>
              <strong>
                <span className={`stt-badge is-${status.tone}`}>{status.label}</span>
              </strong>
              <small>会话状态：{STATUS_LABELS[session?.status] || session?.status || '—'}</small>
            </div>
            <div className="stt-chat-detail-item">
              <span className="stt-chat-detail-label">时间</span>
              <strong>{fmtDateTime(session?.last_message_at || session?.updated_at || session?.created_at)}</strong>
              <small>创建于 {fmtDateTime(session?.created_at)}</small>
            </div>
          </div>

          {detailQuery.isError ? (
            <div className="stt-alert is-danger" role="alert">
              <AlertTriangle size={16} />
              <span>加载对话详情失败：{detailQuery.error?.message || '请稍后重试'}</span>
              <button
                type="button"
                className="stt-alert-action"
                onClick={() => detailQuery.refetch()}
              >
                重试
              </button>
            </div>
          ) : null}

          <div className="stt-chat-messages-head">
            <span>消息记录 · {totalMessages} 条</span>
            <span>{detailQuery.isFetching ? '读取中…' : `展示 ${messages.length} 条`}</span>
          </div>

          {detailQuery.isLoading ? (
            <div className="stt-loading">
              <Loader2 size={19} className="stt-spin" />
              <span>正在读取对话消息…</span>
            </div>
          ) : messages.length > 0 ? (
            <>
              {detailQuery.data?.messages_truncated ? (
                <p className="stt-chat-detail-note">
                  消息数量较多，仅显示最近 {messages.length} 条，共 {totalMessages} 条。
                </p>
              ) : null}
              <div className="stt-chat-messages" aria-label="对话消息">
                {messages.map((message) => {
                  const role = ['user', 'assistant', 'system', 'tool'].includes(message.role)
                    ? message.role
                    : 'system'
                  const meta = [
                    message.model,
                    message.tokens ? `${message.tokens} tokens` : null,
                    fmtDateTime(message.created_at),
                  ]
                    .filter(Boolean)
                    .join(' · ')
                  return (
                    <article key={message.id} className={`stt-chat-msg is-${role}`}>
                      <div className="stt-chat-msg-head">
                        <span className="stt-chat-msg-role">
                          {ROLE_LABELS[message.role] || message.role || '消息'}
                        </span>
                        <span className="stt-chat-msg-meta">{meta}</span>
                      </div>
                      <p className="stt-chat-msg-content">{messageText(message.content)}</p>
                      {message.reasoning_content ? (
                        <details className="stt-chat-msg-reasoning">
                          <summary>思考过程</summary>
                          <p>{messageText(message.reasoning_content)}</p>
                        </details>
                      ) : null}
                      {message.status && message.status !== 'completed' ? (
                        <span className="stt-chat-msg-status">状态：{message.status}</span>
                      ) : null}
                    </article>
                  )
                })}
              </div>
            </>
          ) : detailQuery.isError ? null : (
            <div className="stt-chat-detail-empty">这段对话暂无消息记录。</div>
          )}
        </div>

        <footer className="stt-modal-foot">
          <span className="stt-foot-note">
            彻底删除会物理清除会话及其全部消息，无法恢复，并写入审计日志。
          </span>
          <div className="stt-foot-actions">
            {canViewDebugger ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => navigate(`${adminSectionPath('debugger')}?session=${session?.id}`)}
                disabled={Boolean(pendingDelete)}
                title="查看该会话每次调用 AI 模型的最终提示词"
              >
                <Bug size={14} />
                提示词调试
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              disabled={Boolean(pendingDelete)}
            >
              关闭
            </button>
            <button
              type="button"
              className="btn stt-btn-danger-solid"
              onClick={() => onAskDelete(session)}
              disabled={Boolean(pendingDelete)}
            >
              <Trash2 size={14} />
              彻底删除
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}

export default function ChatManagerPanel({ canViewDebugger = false }) {
  const queryClient = useQueryClient()
  const [tabKey, setTabKey] = useState('all')
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const tab = TABS.find((entry) => entry.key === tabKey) || TABS[0]
  const keyword = deferredSearch.trim()
  const params = {
    trashed: tab.trashed,
    page,
    per_page: 50,
    ...(keyword ? { search: keyword } : {}),
  }

  const listQuery = useQuery({
    queryKey: queryKeys.admin.chatList(params),
    queryFn: () => adminApi.adminChats(params),
    staleTime: 10_000,
    placeholderData: keepPreviousData,
  })

  const items = Array.isArray(listQuery.data?.items) ? listQuery.data.items : []
  const total = Number(listQuery.data?.total ?? items.length ?? 0)
  const lastPage = Math.max(1, Number(listQuery.data?.last_page ?? 1))
  const loading = Boolean(listQuery.isLoading)
  const error = listQuery.error
  const searching = Boolean(keyword)

  const changeTab = (next) => {
    if (next === tabKey) return
    setTabKey(next)
    setPage(1)
  }

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deleting) return
    const target = pendingDelete
    setDeleting(true)
    try {
      const result = await adminApi.forceDeleteChat(target.id)
      const count = Number(result?.messages_deleted ?? target.message_count ?? 0)
      toast(`对话 #${target.id} 已彻底删除（清除 ${count} 条消息）`)
      setPendingDelete(null)
      if (detail && String(detail.id) === String(target.id)) setDetail(null)
      if (page > 1 && items.length <= 1) setPage((current) => Math.max(1, current - 1))
      // 只刷新列表与审计日志，避免仍在关闭过程中的详情查询对已删除会话再次请求而得到 404。
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'chats'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.admin.resource('audits') }),
      ])
    } catch (err) {
      toast(err?.message || '彻底删除失败，请稍后重试')
    } finally {
      setDeleting(false)
    }
  }

  const confirmMessage = pendingDelete
    ? `确定要彻底删除会话「${displayTitle(pendingDelete)}」吗？该会话属于 ${
        pendingDelete.user?.name || pendingDelete.user?.email || `用户 #${pendingDelete.user_id}`
      }${
        pendingDelete.trashed ? '，当前处于用户软删除回收站中' : '，当前仍是正常对话'
      }。此操作会从数据库中物理清除该会话以及全部 ${Number(
        pendingDelete.message_count ?? 0,
      )} 条消息，不可恢复。`
    : ''

  return (
    <section className="stt-panel">
      <div className="stt-panel-head">
        <div className="stt-panel-title-wrap">
          <span className="stt-panel-icon">
            <MessageSquareText size={18} strokeWidth={1.8} />
          </span>
          <div className="stt-panel-title-text">
            <h2 className="stt-panel-title">
              对话管理
              <span className="stt-count-chip">{total}</span>
            </h2>
            <p className="stt-panel-desc">
              查看用户的角色对话与消息内容。用户删除对话时只做软删除，这里可将其彻底删除（物理清除会话与消息）。
            </p>
          </div>
        </div>
      </div>

      <div className="stt-toolbar stt-chat-toolbar">
        <div className="stt-chat-tabs" role="tablist" aria-label="按删除状态筛选对话">
          {TABS.map((entry) => (
            <button
              key={entry.key}
              type="button"
              role="tab"
              aria-selected={tabKey === entry.key}
              className={`stt-tab${tabKey === entry.key ? ' is-active' : ''}`}
              onClick={() => changeTab(entry.key)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <div className="stt-search">
          <Search size={15} />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="搜索标题、用户昵称 / 邮箱、角色或会话 ID…"
            aria-label="搜索对话"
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
        <span className="stt-count">
          {loading ? '读取中…' : `${total} 条`}
          {searching ? '（已按关键词筛选）' : ''}
        </span>
        <button
          type="button"
          className="icon-btn stt-refresh-btn"
          aria-label="刷新对话列表"
          title="刷新对话列表"
          onClick={() => listQuery.refetch()}
        >
          <RefreshCw size={15} className={listQuery.isFetching ? 'stt-spin' : ''} />
        </button>
      </div>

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
          <span>正在读取用户对话…</span>
        </div>
      ) : items.length === 0 ? (
        !error ? (
          <div className="stt-empty">
            <span className="stt-empty-icon">
              <Inbox size={24} strokeWidth={1.6} />
            </span>
            <h3 className="stt-empty-title">{searching ? '没有匹配的对话' : '暂无对话'}</h3>
            <p className="stt-empty-desc">
              {searching
                ? '换个关键词，或切换上方筛选标签试试。'
                : '用户开始与角色聊天后，会话会出现在这里。'}
            </p>
          </div>
        ) : null
      ) : (
        <>
          <div className="stt-table-wrap">
            <table className="stt-table stt-chat-table">
              <thead>
                <tr>
                  <th>对话</th>
                  <th>用户</th>
                  <th>角色</th>
                  <th>消息</th>
                  <th>最近活动</th>
                  <th>状态</th>
                  <th className="stt-row-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((session) => {
                  const user = session.user
                  const character = session.character
                  const image = characterImage(character)
                  const status = session.trashed
                    ? { label: '已删除', tone: 'danger' }
                    : session.status === 'archived'
                      ? { label: '已归档', tone: 'warning' }
                      : { label: '正常', tone: 'success' }
                  return (
                    <tr key={session.id} data-session-id={session.id}>
                      <td>
                        <div className="stt-chat-title-cell">
                          <strong title={displayTitle(session)}>{displayTitle(session)}</strong>
                          <small>
                            会话 #{session.id} · 创建于 {fmtDateTime(session.created_at)}
                          </small>
                        </div>
                      </td>
                      <td>
                        {user ? (
                          <div className="stt-chat-user-cell">
                            <strong title={user.email || user.name || ''}>
                              {user.name || user.email || `用户 #${session.user_id}`}
                            </strong>
                            <small>{user.email || '—'}</small>
                          </div>
                        ) : (
                          <div className="stt-chat-user-cell">
                            <strong>用户 #{session.user_id}</strong>
                            <small>用户记录不存在</small>
                          </div>
                        )}
                      </td>
                      <td>
                        {character ? (
                          <span className="stt-chat-character" title={character.name}>
                            <span className="stt-chat-avatar">
                              {image ? (
                                <img src={image} alt="" loading="lazy" decoding="async" />
                              ) : (
                                <MessageSquareText size={14} strokeWidth={1.7} />
                              )}
                            </span>
                            <span>{character.name}</span>
                          </span>
                        ) : (
                          <span className="stt-chat-character is-empty">
                            {session.character_id
                              ? `角色 #${session.character_id}（不存在）`
                              : '无绑定角色'}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="stt-chat-message-count" title="消息条数">
                          {Number(session.message_count ?? 0)}
                        </span>
                      </td>
                      <td>
                        <div className="stt-chat-time">
                          <span>
                            {fmtDateTime(
                              session.last_message_at || session.updated_at || session.created_at,
                            )}
                          </span>
                          {session.trashed ? (
                            <small>删除于 {fmtDateTime(session.deleted_at)}</small>
                          ) : (
                            <small>最后消息</small>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="stt-chat-status">
                          <span className={`stt-badge is-${status.tone}`}>{status.label}</span>
                          {session.trashed ? <small>软删除记录</small> : null}
                        </div>
                      </td>
                      <td className="stt-row-actions">
                        <div className="stt-row-actions-inner">
                          <button
                            type="button"
                            className="stt-row-btn"
                            onClick={() => setDetail(session)}
                            title="查看对话消息"
                          >
                            <Eye size={13} />
                            查看
                          </button>
                          <button
                            type="button"
                            className="stt-row-btn is-danger"
                            onClick={() => setPendingDelete(session)}
                            title="物理清除会话与全部消息"
                          >
                            <Trash2 size={13} />
                            彻底删除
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
            perPage={50}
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

      {detail ? (
        <ChatDetailModal
          detail={detail}
          pendingDelete={pendingDelete}
          canViewDebugger={canViewDebugger}
          onClose={() => !pendingDelete && setDetail(null)}
          onAskDelete={setPendingDelete}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="彻底删除对话"
          message={confirmMessage}
          confirmLabel="彻底删除"
          busy={deleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            if (!deleting) setPendingDelete(null)
          }}
        />
      ) : null}
    </section>
  )
}
