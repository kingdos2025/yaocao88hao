import { useDeferredValue, useState } from 'react'
import {
  AlertTriangle,
  Inbox,
  Loader2,
  RefreshCw,
  ScrollText,
  Search,
  X,
} from 'lucide-react'
import { actionLabel, actionTone, fmtDateTime } from '../schema'
import PaginationBar from '../components/PaginationBar'
import { useAdminPagedList } from '../hooks/useAdminPagedList'

export default function AuditPanel() {
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [page, setPage] = useState(1)
  const perPage = 50
  const paged = useAdminPagedList('audits', { page, perPage, search: deferredSearch })
  const list = paged.items
  const total = paged.total
  const queryState = paged.query

  const Icon = ScrollText
  const error = queryState?.error
  const loading = Boolean(queryState?.isLoading)

  return (
    <section className="stt-panel">
      <div className="stt-panel-head">
        <div className="stt-panel-title-wrap">
          <span className="stt-panel-icon">
            <Icon size={18} strokeWidth={1.8} />
          </span>
          <div className="stt-panel-title-text">
            <h2 className="stt-panel-title">
              审计日志
              <span className="stt-count-chip">{queryState.isLoading && !queryState.data ? '…' : total}</span>
            </h2>
            <p className="stt-panel-desc">
              管理员写操作留痕：操作人、目标、请求数据与来源 IP。
            </p>
          </div>
        </div>
      </div>

      <div className="stt-toolbar">
        <div className="stt-search">
          <Search size={15} />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="搜索操作、对象、管理员或数据…"
            aria-label="搜索审计日志"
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
        <span className="stt-count">{search.trim() ? `${total} 条匹配` : `${total} 条`}</span>
        <button
          type="button"
          className="icon-btn stt-refresh-btn"
          aria-label="刷新审计日志"
          title="刷新审计日志"
          onClick={() => queryState?.refetch?.()}
        >
          <RefreshCw size={15} className={queryState?.isFetching ? 'stt-spin' : ''} />
        </button>
      </div>

      {error ? (
        <div className="stt-alert is-danger" role="alert">
          <AlertTriangle size={16} />
          <span>加载失败：{error?.message || '请检查后端服务是否正常'}</span>
          <button
            type="button"
            className="stt-alert-action"
            onClick={() => queryState?.refetch?.()}
          >
            重试
          </button>
        </div>
      ) : null}

      {loading && list.length === 0 ? (
        <div className="stt-loading">
          <Loader2 size={20} className="stt-spin" />
          <span>正在读取审计日志…</span>
        </div>
      ) : list.length === 0 ? (
        <div className="stt-empty">
          <span className="stt-empty-icon">
            <Inbox size={26} strokeWidth={1.5} />
          </span>
          <p className="stt-empty-title">
            {search.trim() ? '没有找到匹配的日志' : '暂无审计记录'}
          </p>
          <p className="stt-empty-desc">
            {search.trim()
              ? '试试别的关键词，或者清空搜索查看全部。'
              : '在管理台保存改动后，操作会记录在这里。'}
          </p>
          {search.trim() ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setSearch('')
                setPage(1)
              }}
            >
              清空搜索
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="stt-table-wrap">
          <table className="stt-table stt-audit-table">
            <thead>
              <tr>
                <th scope="col">时间</th>
                <th scope="col">操作人</th>
                <th scope="col">操作</th>
                <th scope="col">对象</th>
                <th scope="col">数据摘要</th>
                <th scope="col">IP</th>
              </tr>
            </thead>
            <tbody>
              {list.map((entry) => {
                const payload = entry.payload ? JSON.stringify(entry.payload) : ''
                return (
                  <tr key={entry.id}>
                    <td className="stt-nowrap">{fmtDateTime(entry.created_at)}</td>
                    <td>
                      <div className="stt-primary-cell">
                        <span className="stt-primary-title">
                          {entry.admin?.name || (entry.admin ? `#${entry.admin.id}` : '系统')}
                        </span>
                        {entry.admin?.email ? (
                          <span className="stt-primary-sub">{entry.admin.email}</span>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <span className={`stt-badge is-${actionTone(entry.action)}`}>
                        {actionLabel(entry.action)}
                      </span>
                    </td>
                    <td className="stt-nowrap">
                      <span className="stt-mono">{entry.target_type || '—'}</span>
                      {entry.target_id ? (
                        <span className="stt-target-id">#{entry.target_id}</span>
                      ) : null}
                    </td>
                    <td>
                      {payload ? (
                        <code className="stt-payload" title={payload}>
                          {payload}
                        </code>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="stt-nowrap stt-muted-cell">{entry.ip || '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
          <PaginationBar
            page={page}
            lastPage={paged.lastPage}
            total={total}
            perPage={perPage}
            isFetching={queryState.isFetching}
            onPageChange={setPage}
          />
        </>
      )}
    </section>
  )
}
