import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Download,
  Inbox,
  LayoutGrid,
  ListChecks,
  ListTree,
  Loader2,
  Pencil,
  PlugZap,
  Plus,
  Power,
  RefreshCw,
  Search,
  Star,
  Table2,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react'
import { toast } from '../../../components/kit'
import { adminApi as sttApi } from '../../../api/admin'
import { invalidateAdmin } from '../../../api/queryKeys'
import { resolveApiAsset } from '../../../config'
import FormModal, { ConfirmDialog } from './FormModal'
import CharacterCardGrid from './CharacterCardGrid'
import PaginationBar from './PaginationBar'
import { useAdminPagedList } from '../hooks/useAdminPagedList'
import { fmtDateTime, optionLabel, toneFor } from '../schema'

/** 单次批量删除上限，与后端 ids 校验保持一致 */
const CHARACTER_BATCH_LIMIT = 100

function Badge({ tone = 'neutral', children, title }) {
  return (
    <span className={`stt-badge is-${tone}`} title={title}>
      {children}
    </span>
  )
}

function Cell({ column, item, ctx }) {
  if (column.render) {
    const rendered = column.render(item, ctx)
    return rendered === undefined || rendered === null || rendered === '' ? '—' : rendered
  }

  const raw = column.key.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), item)

  if (column.thumbnail) {
    const fallback = column.fallbackKey
      ? column.fallbackKey.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), item)
      : null
    const src = resolveApiAsset(raw || fallback || '')
    return src ? (
      <img
        className="stt-cover-thumb"
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
      />
    ) : (
      <span className="stt-cover-thumb is-empty" aria-hidden="true" />
    )
  }

  if (column.relation) {
    if (raw === null || raw === undefined || raw === '') return '—'
    const related = (ctx[column.relation] || []).find(
      (entry) => String(entry.id) === String(raw),
    )
    if (related) {
      return related[column.relationLabel || 'name'] || `#${raw}`
    }
    // 关联数据还没加载回来（React Query 异步拉取中）时，显示占位而不是 `#1`，
    // 避免先闪一下 ID 再跳成名称。
    return <span className="stt-muted-cell">加载中…</span>
  }

  if (column.options) {
    if (raw === null || raw === undefined || raw === '') return '—'
    const label = optionLabel(column.options, raw)
    return column.badge ? (
      <Badge tone={column.tone ? column.tone(raw, item) : toneFor(raw)}>{label}</Badge>
    ) : (
      label
    )
  }

  if (column.boolLabels || typeof raw === 'boolean') {
    if (raw === null || raw === undefined) return '—'
    const labels = column.boolLabels || ['否', '是']
    const label = raw ? labels[1] : labels[0]
    return column.badge ? (
      <Badge tone={raw ? 'success' : 'neutral'}>{label}</Badge>
    ) : (
      label
    )
  }

  if (column.date) return fmtDateTime(raw)
  if (Array.isArray(raw)) return raw.length ? raw.join('、') : '—'
  if (raw === null || raw === undefined || raw === '') return '—'
  if (column.badge) {
    return (
      <Badge tone={column.tone ? column.tone(raw, item) : toneFor(raw)}>{String(raw)}</Badge>
    )
  }
  return String(raw)
}

function itemLabel(resource, item) {
  if (!item) return ''
  return (
    item.name ||
    item.title ||
    item.comment ||
    item.email ||
    `${resource.singular || resource.label} #${item.id}`
  )
}

export default function ResourcePanel({
  resource,
  items,
  queryState,
  ctx,
  currentUserId,
  onOpenEntries,
  onImport,
  onExport,
  onOpenWallet,
  customEditor: CustomEditor = null,
}) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [page, setPage] = useState(1)
  const canSwitchView = resource.key === 'characters'
  const [viewMode, setViewMode] = useState('card')
  const showCharacterCards = canSwitchView && viewMode === 'card'
  const perPage = showCharacterCards ? 24 : 50
  const [editor, setEditor] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState({})
  const [batchMode, setBatchMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false)
  const [batchDeleting, setBatchDeleting] = useState(false)
  const selectPageRef = useRef(null)

  const paged = useAdminPagedList(resource.key, { page, perPage, search: deferredSearch })
  const listQuery = paged.query
  const list = paged.items
  const total = paged.total
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const pageIds = useMemo(() => list.map((item) => item.id), [list])
  const pageIdSet = useMemo(() => new Set(pageIds), [pageIds])
  const selectedOnPage = pageIds.filter((id) => selectedSet.has(id)).length
  const allPageSelected = pageIds.length > 0 && selectedOnPage === pageIds.length
  const somePageSelected = selectedOnPage > 0 && !allPageSelected

  useEffect(() => {
    setSearch('')
    setPage(1)
    setEditor(null)
    setPendingDelete(null)
    setViewMode('card')
    setBatchMode(false)
    setSelectedIds([])
    setBatchConfirmOpen(false)
  }, [resource.key])

  useEffect(() => {
    if (selectPageRef.current) {
      selectPageRef.current.indeterminate = somePageSelected
    }
  }, [somePageSelected, batchMode, list.length])

  useEffect(() => {
    if (!listQuery.isFetching && listQuery.data && page > paged.lastPage) {
      setPage(paged.lastPage)
    }
  }, [page, paged.lastPage, listQuery.isFetching, listQuery.data])

  const invalidate = () => invalidateAdmin(queryClient, resource.key)
  const canCreate = resource.canCreate !== false
  const loading = Boolean(listQuery.isLoading)
  const error = listQuery.error
  const Icon = resource.icon

  const openCreate = () => setEditor({ mode: 'create', item: null })
  const changeViewMode = (nextMode) => {
    if (nextMode === viewMode) return
    setViewMode(nextMode)
    setPage(1)
  }
  const changeSearch = (nextSearch) => {
    setSearch(nextSearch)
    setPage(1)
    // 搜索结果变化后清空已选，避免误删当前不可见的角色卡
    if (batchMode) setSelectedIds([])
  }
  const toggleBatchMode = () => {
    if (batchDeleting) return
    setBatchConfirmOpen(false)
    setSelectedIds([])
    setBatchMode((prev) => !prev)
  }
  const toggleSelectItem = (id) => {
    if (selectedSet.has(id)) {
      setSelectedIds(selectedIds.filter((selectedId) => selectedId !== id))
      return
    }
    if (selectedIds.length >= CHARACTER_BATCH_LIMIT) {
      toast(`单次最多选择 ${CHARACTER_BATCH_LIMIT} 张角色卡`)
      return
    }
    setSelectedIds([...selectedIds, id])
  }
  const toggleSelectPage = () => {
    if (!pageIds.length) return
    if (allPageSelected) {
      setSelectedIds(selectedIds.filter((id) => !pageIdSet.has(id)))
      return
    }
    const remaining = CHARACTER_BATCH_LIMIT - selectedIds.length
    if (remaining <= 0) {
      toast(`单次最多选择 ${CHARACTER_BATCH_LIMIT} 张角色卡`)
      return
    }
    const additions = pageIds.filter((id) => !selectedSet.has(id))
    if (additions.length > remaining) {
      toast(`单次最多选择 ${CHARACTER_BATCH_LIMIT} 张，已选择本页前 ${remaining} 张`)
    }
    setSelectedIds([...selectedIds, ...additions.slice(0, remaining)])
  }
  const clearSelection = () => setSelectedIds([])

  const runTask = async (key, task, message) => {
    if (busy[key]) return
    setBusy((prev) => ({ ...prev, [key]: true }))
    try {
      const result = await task()
      await invalidate()
      toast(typeof message === 'function' ? message(result) : message)
    } catch (err) {
      toast(err?.message || '操作失败，请稍后重试')
      // 例如「测试连接」失败时，后端会把连接状态改为 error，失败后也要刷新列表。
      await invalidate().catch(() => {})
    } finally {
      setBusy((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return
    setDeleting(true)
    try {
      await sttApi.remove(resource.key, pendingDelete.id)
      await invalidate()
      toast('已删除')
      setPendingDelete(null)
    } catch (err) {
      toast(err?.message || '删除失败，请稍后重试')
    } finally {
      setDeleting(false)
    }
  }

  const confirmBatchDelete = async () => {
    if (!selectedIds.length || batchDeleting) return
    setBatchDeleting(true)
    try {
      const ids = [...selectedIds]
      const result = await sttApi.batchRemoveCharacters(ids)
      await invalidate()
      const failed = Array.isArray(result?.failed) ? result.failed : []
      const deletedCount = Number(result?.deleted_count ?? ids.length - failed.length)
      if (failed.length) {
        // 旧后端降级为逐条删除时可能部分成功：刷新列表并只保留仍可重试的已选项
        toast(
          `已删除 ${deletedCount} 张，${failed.length} 张删除失败：${
            failed[0]?.message || '请稍后重试'
          }`,
        )
        setSelectedIds(
          failed
            .filter((item) => item.status !== 404 && ids.includes(item.id))
            .map((item) => item.id),
        )
      } else {
        toast(`已删除 ${deletedCount} 张角色卡`)
        setSelectedIds([])
      }
      setBatchConfirmOpen(false)
    } catch (err) {
      toast(err?.message || '批量删除失败，请稍后重试')
      if (err?.status === 404) {
        setSelectedIds([])
        await invalidate().catch(() => {})
      }
    } finally {
      setBatchDeleting(false)
    }
  }

  const handleExport = async (item) => {
    if (!onExport) return
    const key = `export:${item.id}`
    if (busy[key]) return
    setBusy((prev) => ({ ...prev, [key]: true }))
    try {
      await onExport(item)
    } catch (err) {
      toast(err?.message || '导出失败，请稍后重试')
    } finally {
      setBusy((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  return (
    <section className="stt-panel">
      <div className="stt-panel-head">
        <div className="stt-panel-title-wrap">
          <span className="stt-panel-icon">
            <Icon size={18} strokeWidth={1.8} />
          </span>
          <div className="stt-panel-title-text">
            <h2 className="stt-panel-title">
              {resource.label}
              <span className="stt-count-chip">{listQuery.isLoading && !listQuery.data ? '…' : total}</span>
            </h2>
            <p className="stt-panel-desc">{resource.description}</p>
          </div>
        </div>
        <div className="stt-head-actions">
          {canSwitchView && resource.canDelete !== false ? (
            <button
              type="button"
              className={`btn btn-ghost btn-sm stt-batch-mode-btn${batchMode ? ' is-active' : ''}`}
              aria-pressed={batchMode}
              title={batchMode ? '退出批量管理' : '进入批量管理，可一次删除多张角色卡'}
              disabled={batchDeleting}
              onClick={toggleBatchMode}
            >
              <ListChecks size={14} />
              {batchMode ? '完成批量' : '批量管理'}
            </button>
          ) : null}
          {onImport ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              title={`从文件导入${resource.singular}`}
              onClick={onImport}
            >
              <Upload size={14} />
              导入文件
            </button>
          ) : null}
          {canCreate ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
              <Plus size={15} />
              新增
            </button>
          ) : null}
        </div>
      </div>

      <div className="stt-toolbar">
        <div className="stt-search">
          <Search size={15} />
          <input
            value={search}
            onChange={(event) => changeSearch(event.target.value)}
            placeholder={`搜索${resource.label}…`}
            aria-label={`搜索${resource.label}`}
          />
          {search ? (
            <button
              type="button"
              className="stt-search-clear"
              aria-label="清空搜索"
              onClick={() => changeSearch('')}
            >
              <X size={14} />
            </button>
          ) : null}
        </div>
        <span className="stt-count">{search.trim() ? `${total} 条匹配` : `${total} 条`}</span>
        {canSwitchView ? (
          <div className="stt-view-switch" role="group" aria-label="角色卡视图模式">
            <button
              type="button"
              className={`stt-view-switch-btn${viewMode === 'card' ? ' is-active' : ''}`}
              aria-pressed={viewMode === 'card'}
              title="卡片视图"
              onClick={() => changeViewMode('card')}
            >
              <LayoutGrid size={14} />
              卡片
            </button>
            <button
              type="button"
              className={`stt-view-switch-btn${viewMode === 'table' ? ' is-active' : ''}`}
              aria-pressed={viewMode === 'table'}
              title="表格视图"
              onClick={() => changeViewMode('table')}
            >
              <Table2 size={14} />
              表格
            </button>
          </div>
        ) : null}
        <button
          type="button"
          className="icon-btn stt-refresh-btn"
          aria-label="刷新列表"
          title="刷新列表"
          onClick={() => listQuery.refetch()}
        >
          <RefreshCw size={15} className={listQuery.isFetching ? 'stt-spin' : ''} />
        </button>
      </div>

      {batchMode ? (
        <div className="stt-batch-bar" role="region" aria-label="角色卡批量管理">
          <div className="stt-batch-bar-info">
            <span className="stt-batch-bar-icon" aria-hidden="true">
              <ListChecks size={15} />
            </span>
            <span className="stt-batch-bar-title">批量管理</span>
            <span className="stt-batch-bar-count">
              已选 {selectedIds.length} / {CHARACTER_BATCH_LIMIT} 张
            </span>
            <span className="stt-batch-bar-hint">
              {selectedIds.some((id) => !pageIdSet.has(id))
                ? '可跨页选择，批量删除会同时处理其他页已选项目'
                : '点击卡片或表格行进行选择'}
            </span>
          </div>
          <div className="stt-batch-bar-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={!pageIds.length}
              onClick={toggleSelectPage}
            >
              {allPageSelected ? '取消本页' : '选择本页'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={!selectedIds.length}
              onClick={clearSelection}
            >
              清空选择
            </button>
            <button
              type="button"
              className="btn stt-btn-danger-solid btn-sm"
              disabled={!selectedIds.length || batchDeleting}
              onClick={() => setBatchConfirmOpen(true)}
            >
              <Trash2 size={14} />
              删除所选{selectedIds.length ? ` (${selectedIds.length})` : ''}
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="stt-alert is-danger" role="alert">
          <AlertTriangle size={16} />
          <span>加载失败：{error?.message || '请检查后端服务是否正常'}</span>
          <button
            type="button"
            className="stt-alert-action"
            onClick={() => listQuery.refetch()}
          >
            重试
          </button>
        </div>
      ) : null}

      {loading && list.length === 0 ? (
        <div className="stt-loading">
          <Loader2 size={20} className="stt-spin" />
          <span>正在读取{resource.label}…</span>
        </div>
      ) : list.length === 0 ? (
        <div className="stt-empty">
          <span className="stt-empty-icon">
            <Inbox size={26} strokeWidth={1.5} />
          </span>
          <p className="stt-empty-title">
            {search.trim() ? '没有找到匹配的结果' : `还没有${resource.label}`}
          </p>
          <p className="stt-empty-desc">
            {search.trim()
              ? '试试别的关键词，或者清空搜索查看全部。'
              : resource.formHint || '点击「新增」创建第一条记录。'}
          </p>
          {search.trim() ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => changeSearch('')}
            >
              清空搜索
            </button>
          ) : canCreate ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
              <Plus size={15} />
              新增{resource.singular}
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {showCharacterCards ? (
            <CharacterCardGrid
              items={list}
              busy={busy}
              canEdit={resource.canEdit !== false}
              canDelete={resource.canDelete !== false}
              selectable={batchMode}
              selectedIdSet={selectedSet}
              onToggleSelect={toggleSelectItem}
              onEdit={(item) => setEditor({ mode: 'edit', item })}
              onDelete={setPendingDelete}
              onExport={onExport ? handleExport : undefined}
            />
          ) : (
          <div className="stt-table-wrap">
          <table className={`stt-table stt-table-${resource.key}${batchMode ? ' is-batch' : ''}`}>
            <thead>
              <tr>
                {batchMode ? (
                  <th scope="col" className="stt-batch-col">
                    <input
                      ref={selectPageRef}
                      type="checkbox"
                      className="stt-batch-checkbox"
                      checked={allPageSelected}
                      aria-label={allPageSelected ? '取消选择本页角色卡' : '选择本页角色卡'}
                      title={allPageSelected ? '取消选择本页' : '选择本页'}
                      onChange={toggleSelectPage}
                    />
                  </th>
                ) : null}
                {resource.columns.map((column) => (
                  <th key={column.key} scope="col">
                    {column.label}
                  </th>
                ))}
                {batchMode ? null : (
                  <th scope="col" className="stt-actions-col">
                    操作
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {list.map((item) => {
                const isSelf = resource.key === 'users' && item.id === currentUserId
                const testBusy = busy[`test:${item.id}`]
                const toggleBusy = busy[`toggle:${item.id}`]
                const exportBusy = busy[`export:${item.id}`]
                const subValue = resource.columns.find((column) => column.primary)?.sub
                  ? String(
                      resource.columns.find((column) => column.primary).sub
                        .split('.')
                        .reduce((acc, key) => (acc == null ? acc : acc[key]), item) ?? '',
                    )
                  : ''

                return (
                  <tr
                    key={item.id}
                    className={
                      batchMode
                        ? `is-batch-row${selectedSet.has(item.id) ? ' is-selected' : ''}`
                        : undefined
                    }
                    onClick={batchMode ? () => toggleSelectItem(item.id) : undefined}
                  >
                    {batchMode ? (
                      <td className="stt-batch-col" onClick={(event) => event.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="stt-batch-checkbox"
                          checked={selectedSet.has(item.id)}
                          aria-label={`${selectedSet.has(item.id) ? '取消选择' : '选择'}${itemLabel(resource, item)}`}
                          onChange={() => toggleSelectItem(item.id)}
                        />
                      </td>
                    ) : null}
                    {resource.columns.map((column) => (
                      <td
                        key={column.key}
                        className={
                          [column.primary ? 'stt-cell-primary' : '', column.nowrap ? 'stt-nowrap' : '']
                            .filter(Boolean)
                            .join(' ') || undefined
                        }
                      >
                        {column.primary ? (
                          <div className="stt-primary-cell">
                            <span className="stt-primary-title">
                              <Cell column={column} item={item} ctx={ctx} />
                            </span>
                            {subValue ? (
                              <span className="stt-primary-sub" title={subValue}>
                                {subValue}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <Cell column={column} item={item} ctx={ctx} />
                        )}
                      </td>
                    ))}
                    {batchMode ? null : (
                    <td className="stt-row-actions">
                      <div className="stt-row-actions-inner">
                        {resource.testable ? (
                          <button
                            type="button"
                            className="stt-row-btn"
                            disabled={Boolean(testBusy)}
                            title="向上游发送一次最小请求验证连接"
                            onClick={() =>
                              runTask(
                                `test:${item.id}`,
                                () => sttApi.testConnection(item.id, resource.key),
                                '连接正常',
                              )
                            }
                          >
                            {testBusy ? (
                              <Loader2 size={13} className="stt-spin" />
                            ) : (
                              <PlugZap size={13} />
                            )}
                            <span className="stt-row-btn-text">
                              {testBusy ? '测试中' : '测试'}
                            </span>
                          </button>
                        ) : null}

                        {resource.key === 'plugins' ? (
                          <button
                            type="button"
                            className="stt-row-btn"
                            disabled={Boolean(toggleBusy)}
                            title={item.enabled ? '停用插件' : '启用插件'}
                            onClick={() =>
                              runTask(
                                `toggle:${item.id}`,
                                () => sttApi.togglePlugin(item.id),
                                (result) =>
                                  result?.enabled ? '插件已启用' : '插件已停用',
                              )
                            }
                          >
                            {toggleBusy ? (
                              <Loader2 size={13} className="stt-spin" />
                            ) : (
                              <Power size={13} />
                            )}
                            <span className="stt-row-btn-text">
                              {toggleBusy ? '处理中' : item.enabled ? '停用' : '启用'}
                            </span>
                          </button>
                        ) : null}

                        {resource.key === 'worldbooks' && onOpenEntries ? (
                          <button
                            type="button"
                            className="stt-row-btn is-accent"
                            title="管理世界书条目"
                            onClick={() => onOpenEntries(item)}
                          >
                            <ListTree size={13} />
                            <span className="stt-row-btn-text">条目</span>
                          </button>
                        ) : null}

                        {resource.key === 'users' && onOpenWallet ? (
                          <button
                            type="button"
                            className="stt-row-btn is-accent"
                            title="钱包余额与消费记录"
                            aria-label={`管理${itemLabel(resource, item)}的钱包与消费记录`}
                            onClick={() => onOpenWallet(item)}
                          >
                            <Wallet size={13} />
                            <span className="stt-row-btn-text">钱包</span>
                          </button>
                        ) : null}

                        {resource.key === 'presets' ? (
                          <button
                            type="button"
                            className={`stt-row-btn${item.is_default ? ' is-accent' : ''}`}
                            title={
                              item.is_default
                                ? '取消默认预设（新对话未指定预设时将不再优先使用它）'
                                : '设为默认预设（同租户只保留一个默认预设）'
                            }
                            aria-label={`${item.is_default ? '取消默认' : '设为默认'} ${itemLabel(resource, item)}`}
                            disabled={Boolean(busy[`default:${item.id}`])}
                            onClick={() =>
                              runTask(
                                `default:${item.id}`,
                                () =>
                                  sttApi.update('presets', item.id, {
                                    is_default: !item.is_default,
                                  }),
                                item.is_default
                                  ? `已取消默认预设「${itemLabel(resource, item)}」`
                                  : `已将「${itemLabel(resource, item)}」设为默认预设`,
                              )
                            }
                          >
                            {busy[`default:${item.id}`] ? (
                              <Loader2 size={13} className="stt-spin" />
                            ) : (
                              <Star
                                size={13}
                                fill={item.is_default ? 'currentColor' : 'none'}
                              />
                            )}
                            <span className="stt-row-btn-text">
                              {item.is_default ? '取消默认' : '设为默认'}
                            </span>
                          </button>
                        ) : null}

                        {onExport ? (
                          <button
                            type="button"
                            className="stt-row-btn"
                            title={`导出${resource.singular}为文件`}
                            aria-label={`导出${itemLabel(resource, item)}`}
                            disabled={Boolean(exportBusy)}
                            onClick={() => handleExport(item)}
                          >
                            {exportBusy ? (
                              <Loader2 size={13} className="stt-spin" />
                            ) : (
                              <Download size={13} />
                            )}
                            <span className="stt-row-btn-text">
                              {exportBusy ? '导出中' : '导出'}
                            </span>
                          </button>
                        ) : null}

                        {resource.canEdit !== false ? (
                          <button
                            type="button"
                            className="stt-row-btn"
                            title={`编辑${resource.singular}`}
                            aria-label={`编辑${itemLabel(resource, item)}`}
                            onClick={() => setEditor({ mode: 'edit', item })}
                          >
                            <Pencil size={13} />
                            <span className="stt-row-btn-text">编辑</span>
                          </button>
                        ) : null}

                        {resource.canDelete !== false ? (
                          <button
                            type="button"
                            className="stt-row-btn is-danger"
                            title={isSelf ? '不能删除当前登录账号' : `删除${resource.singular}`}
                            aria-label={`删除${itemLabel(resource, item)}`}
                            disabled={isSelf}
                            onClick={() => setPendingDelete(item)}
                          >
                            <Trash2 size={13} />
                            <span className="stt-row-btn-text">删除</span>
                          </button>
                        ) : null}

                        {resource.canEdit === false && resource.canDelete === false ? (
                          <span className="stt-muted-cell stt-nowrap">只读</span>
                        ) : null}
                      </div>
                    </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
          )}
          <PaginationBar
            page={page}
            lastPage={paged.lastPage}
            total={total}
            perPage={perPage}
            isFetching={listQuery.isFetching}
            onPageChange={setPage}
          />
        </>
      )}

      {editor ? (
        CustomEditor ? (
          <CustomEditor
            key={`${resource.key}-${editor.mode}-${editor.item?.id ?? 'new'}`}
            mode={editor.mode}
            item={editor.item}
            ctx={ctx}
            onClose={() => setEditor(null)}
            onSave={async (payload) => {
              if (editor.mode === 'create') {
                await sttApi.create(resource.key, payload)
              } else {
                await sttApi.update(resource.key, editor.item.id, payload)
              }
              await invalidate()
              toast(editor.mode === 'create' ? '预设已创建' : '预设已保存')
              setEditor(null)
            }}
          />
        ) : (
          <FormModal
            key={`${resource.key}-${editor.mode}-${editor.item?.id ?? 'new'}`}
            title={`${editor.mode === 'create' ? '新增' : '编辑'}${resource.singular}`}
            subtitle={resource.formHint || ''}
            icon={Icon}
            fields={resource.fields}
            mode={editor.mode}
            item={editor.item}
            ctx={ctx}
            wide={Boolean(resource.wideForm)}
            onClose={() => setEditor(null)}
            onSubmit={async (payload) => {
              if (editor.mode === 'create') {
                await sttApi.create(resource.key, payload)
              } else {
                await sttApi.update(resource.key, editor.item.id, payload)
              }
              await invalidate()
              toast(editor.mode === 'create' ? '创建成功' : '保存成功')
              setEditor(null)
            }}
          />
        )
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title={`删除${resource.singular}`}
          message={`确定删除「${itemLabel(resource, pendingDelete)}」吗？删除后将不再出现在管理台中。`}
          busy={deleting}
          onCancel={() => !deleting && setPendingDelete(null)}
          onConfirm={confirmDelete}
        />
      ) : null}

      {batchConfirmOpen ? (
        <ConfirmDialog
          title="批量删除角色卡"
          message={`确定删除选中的 ${selectedIds.length} 张角色卡吗？删除后将不再出现在管理台中。`}
          confirmLabel={`删除 ${selectedIds.length} 张`}
          busy={batchDeleting}
          onCancel={() => !batchDeleting && setBatchConfirmOpen(false)}
          onConfirm={confirmBatchDelete}
        />
      ) : null}
    </section>
  )
}
