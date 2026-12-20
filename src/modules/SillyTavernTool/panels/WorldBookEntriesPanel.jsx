import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenText,
  Download,
  Inbox,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from '../../../components/kit'
import { adminApi as sttApi } from '../../../api/admin'
import { queryKeys } from '../../../api/queryKeys'
import FormModal, { ConfirmDialog } from '../components/FormModal'
import { exportWorldBook } from '../io'
import { WORLD_BOOK_ENTRY_FIELDS, fmtDateTime, optionLabel, toneFor } from '../schema'

const STATUS_OPTIONS = [
  { value: 'draft', label: '草稿' },
  { value: 'published', label: '已发布' },
  { value: 'archived', label: '已归档' },
]

const truncate = (text, length) => {
  const value = String(text || '')
  return value.length > length ? `${value.slice(0, length)}…` : value
}

function Pill({ tone = 'neutral', children }) {
  return <span className={`stt-badge is-${tone}`}>{children}</span>
}

export default function WorldBookEntriesPanel({ book, onBack }) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [editor, setEditor] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const entriesQuery = useQuery({
    queryKey: queryKeys.admin.worldBookEntries(book.id),
    queryFn: () => sttApi.worldBookEntries(book.id),
    staleTime: 10_000,
  })

  const entries = Array.isArray(entriesQuery.data) ? entriesQuery.data : []
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    if (!keyword) return entries
    return entries.filter((entry) => JSON.stringify(entry).toLowerCase().includes(keyword))
  }, [entries, search])

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.worldBookEntries(book.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.resource('worldbooks') }),
    ])
  }

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return
    setDeleting(true)
    try {
      await sttApi.removeWorldBookEntry(book.id, pendingDelete.id)
      await invalidate()
      toast('条目已删除')
      setPendingDelete(null)
    } catch (err) {
      toast(err?.message || '删除失败，请稍后重试')
    } finally {
      setDeleting(false)
    }
  }

  const handleExport = () => {
    const result = exportWorldBook(book, entries)
    toast(`已导出 ${result.filename}（${result.entries} 条条目）`)
  }

  return (
    <section className="stt-panel">
      <div className="stt-book-head">
        <div className="stt-book-head-main">
          <button type="button" className="btn btn-ghost btn-sm stt-back-btn" onClick={onBack}>
            <ArrowLeft size={14} />
            世界书列表
          </button>
          <div className="stt-book-title-row">
            <span className="stt-panel-icon">
              <BookOpenText size={18} strokeWidth={1.8} />
            </span>
            <div className="stt-panel-title-text">
              <h2 className="stt-panel-title">
                {book.name}
                <span className="stt-count-chip">{entries.length} 条</span>
              </h2>
              <div className="stt-book-meta">
                <Pill tone={toneFor(book.status)}>{optionLabel(STATUS_OPTIONS, book.status)}</Pill>
                <Pill tone={book.is_public ? 'success' : 'neutral'}>
                  {book.is_public ? '公开' : '私有'}
                </Pill>
                <span className="stt-muted-cell">
                  创建于 {fmtDateTime(book.created_at)}
                </span>
              </div>
              {book.description ? <p className="stt-panel-desc">{book.description}</p> : null}
            </div>
          </div>
        </div>
        <div className="stt-head-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="导出为 SillyTavern 世界书 JSON"
            onClick={handleExport}
          >
            <Download size={14} />
            导出
          </button>
          <button
            type="button"
            className="icon-btn stt-refresh-btn"
            aria-label="刷新条目"
            title="刷新条目"
            onClick={() => entriesQuery.refetch()}
          >
            <RefreshCw
              size={15}
              className={entriesQuery.isFetching ? 'stt-spin' : ''}
            />
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setEditor({ mode: 'create', item: null })}
          >
            <Plus size={15} />
            新增条目
          </button>
        </div>
      </div>

      <div className="stt-toolbar">
        <div className="stt-search">
          <Search size={15} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索备注、关键词或内容…"
            aria-label="搜索世界书条目"
          />
          {search ? (
            <button
              type="button"
              className="stt-search-clear"
              aria-label="清空搜索"
              onClick={() => setSearch('')}
            >
              <X size={14} />
            </button>
          ) : null}
        </div>
        <span className="stt-count">
          {search.trim() ? `${filtered.length} / ${entries.length} 条` : `${entries.length} 条`}
        </span>
      </div>

      {entriesQuery.error ? (
        <div className="stt-alert is-danger" role="alert">
          <AlertTriangle size={16} />
          <span>条目加载失败：{entriesQuery.error?.message || '请稍后重试'}</span>
          <button
            type="button"
            className="stt-alert-action"
            onClick={() => entriesQuery.refetch()}
          >
            重试
          </button>
        </div>
      ) : null}

      {entriesQuery.isLoading && entries.length === 0 ? (
        <div className="stt-loading">
          <Loader2 size={20} className="stt-spin" />
          <span>正在读取条目…</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="stt-empty">
          <span className="stt-empty-icon">
            <Inbox size={26} strokeWidth={1.5} />
          </span>
          <p className="stt-empty-title">
            {search.trim() ? '没有找到匹配的条目' : '还没有条目'}
          </p>
          <p className="stt-empty-desc">
            {search.trim()
              ? '试试别的关键词，或清空搜索。'
              : '新增关键词条目，让世界书在对话中按需注入。'}
          </p>
          {search.trim() ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSearch('')}>
              清空搜索
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setEditor({ mode: 'create', item: null })}
            >
              <Plus size={15} />
              新增条目
            </button>
          )}
        </div>
      ) : (
        <div className="stt-table-wrap">
          <table className="stt-table stt-entry-table">
            <thead>
              <tr>
                <th scope="col">条目</th>
                <th scope="col">关键词</th>
                <th scope="col">内容</th>
                <th scope="col">触发方式</th>
                <th scope="col">深度 / 概率</th>
                <th scope="col" className="stt-actions-col">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => {
                const keys = Array.isArray(entry.keys) ? entry.keys.filter(Boolean) : []
                const secondary = Array.isArray(entry.keysecondary)
                  ? entry.keysecondary.filter(Boolean)
                  : []
                return (
                  <tr key={entry.id}>
                    <td>
                      <div className="stt-primary-cell">
                        <span className="stt-primary-title">
                          {entry.comment || `条目 #${entry.uid}`}
                        </span>
                        <span className="stt-primary-sub">
                          uid #{entry.uid} · 排序 {entry.sort_order ?? 0}
                        </span>
                      </div>
                    </td>
                    <td>
                      {keys.length || secondary.length ? (
                        <div className="stt-key-chips">
                          {keys.map((key) => (
                            <span className="stt-chip" key={`k-${key}`}>
                              {key}
                            </span>
                          ))}
                          {secondary.map((key) => (
                            <span className="stt-chip is-secondary" key={`s-${key}`}>
                              {key}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="stt-muted-cell">未设关键词</span>
                      )}
                    </td>
                    <td>
                      <p className="stt-entry-content" title={entry.content}>
                        {truncate(entry.content, 96) || '—'}
                      </p>
                    </td>
                    <td>
                      <div className="stt-badge-row">
                        {entry.disable ? <Pill tone="danger">已停用</Pill> : null}
                        <Pill tone={entry.constant ? 'violet' : 'neutral'}>
                          {entry.constant ? '常驻注入' : '关键词触发'}
                        </Pill>
                        {entry.selective ? <Pill tone="blue">选择性</Pill> : null}
                      </div>
                    </td>
                    <td className="stt-nowrap">
                      <span className="stt-depth-value">{entry.depth ?? '—'}</span>
                      <span className="stt-muted-cell">
                        {' '}
                        / {entry.probability ?? 100}%
                      </span>
                    </td>
                    <td className="stt-row-actions">
                      <div className="stt-row-actions-inner">
                        <button
                          type="button"
                          className="stt-row-btn"
                          title="编辑条目"
                          aria-label={`编辑条目 ${entry.comment || entry.uid}`}
                          onClick={() => setEditor({ mode: 'edit', item: entry })}
                        >
                          <Pencil size={13} />
                          <span className="stt-row-btn-text">编辑</span>
                        </button>
                        <button
                          type="button"
                          className="stt-row-btn is-danger"
                          title="删除条目"
                          aria-label={`删除条目 ${entry.comment || entry.uid}`}
                          onClick={() => setPendingDelete(entry)}
                        >
                          <Trash2 size={13} />
                          <span className="stt-row-btn-text">删除</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {editor ? (
        <FormModal
          key={`entry-${editor.mode}-${editor.item?.id ?? 'new'}`}
          title={editor.mode === 'create' ? '新增世界书条目' : '编辑世界书条目'}
          subtitle={`${book.name} · 关键词命中后按深度注入上下文`}
          icon={BookOpenText}
          fields={WORLD_BOOK_ENTRY_FIELDS}
          mode={editor.mode}
          item={editor.item}
          wide
          onClose={() => setEditor(null)}
          onSubmit={async (payload) => {
            if (editor.mode === 'create') {
              await sttApi.createWorldBookEntry(book.id, payload)
            } else {
              await sttApi.updateWorldBookEntry(book.id, editor.item.id, payload)
            }
            await invalidate()
            toast(editor.mode === 'create' ? '条目已创建' : '条目已保存')
            setEditor(null)
          }}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="删除世界书条目"
          message={`确定删除「${pendingDelete.comment || `条目 #${pendingDelete.uid}`}」吗？该条目将从世界书上下文中移除。`}
          busy={deleting}
          onCancel={() => !deleting && setPendingDelete(null)}
          onConfirm={confirmDelete}
        />
      ) : null}
    </section>
  )
}
