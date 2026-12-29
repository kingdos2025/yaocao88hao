import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  Coins,
  Gem,
  Inbox,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
  X,
} from 'lucide-react'
import { toast } from '../../../components/kit'
import { adminApi as sttApi } from '../../../api/admin'
import { invalidateAdmin, queryKeys } from '../../../api/queryKeys'
import FormModal, { ConfirmDialog } from '../components/FormModal'
import PaginationBar from '../components/PaginationBar'
import { pagedAdminApi } from '../apiPaged'
import {
  ROLES,
  USER_STATUS,
  WALLET_ADJUST_FIELDS,
  WALLET_ASSETS,
  WALLET_REASONS,
  WALLET_TYPES,
  fmtAmount,
  fmtDateTime,
  optionLabel,
  toneFor,
} from '../schema'

function Pill({ tone = 'neutral', children }) {
  return <span className={`stt-badge is-${tone}`}>{children}</span>
}

const assetLabel = (asset) => optionLabel(WALLET_ASSETS, asset)
const typeLabel = (type) => optionLabel(WALLET_TYPES, type)

export default function UserWalletPanel({ user, users = [], onBack }) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [page, setPage] = useState(1)
  const perPage = 50
  const [typeFilter, setTypeFilter] = useState('')
  const [assetFilter, setAssetFilter] = useState('')
  const [reasonFilter, setReasonFilter] = useState('')
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [pendingReverse, setPendingReverse] = useState(null)
  const [reversing, setReversing] = useState(false)

  const params = {
    user_id: user.id,
    page,
    per_page: perPage,
    ...(deferredSearch.trim() ? { search: deferredSearch.trim() } : {}),
    ...(typeFilter ? { type: typeFilter } : {}),
    ...(assetFilter ? { asset: assetFilter } : {}),
    ...(reasonFilter ? { reason: reasonFilter } : {}),
  }
  const txQuery = useQuery({
    queryKey: ['admin', 'wallet-transactions', String(user.id), 'page', params],
    queryFn: () => pagedAdminApi.walletTransactionsPage(params),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  })

  const records = Array.isArray(txQuery.data?.items) ? txQuery.data.items : []
  const total = Number(txQuery.data?.total ?? 0)
  const lastPage = Math.max(1, Number(txQuery.data?.lastPage ?? 1))

  useEffect(() => {
    setPage(1)
  }, [user.id, deferredSearch, typeFilter, assetFilter, reasonFilter])

  useEffect(() => {
    if (!txQuery.isFetching && txQuery.data && page > lastPage) setPage(lastPage)
  }, [page, lastPage, txQuery.isFetching, txQuery.data])
  const diamonds = Number(user.wallet?.diamonds ?? user.diamonds ?? 0)
  const coins = Number(user.wallet?.coins ?? user.coins ?? 0)

  const userMap = useMemo(
    () => new Map((Array.isArray(users) ? users : []).map((entry) => [String(entry.id), entry])),
    [users],
  )

  const reversedIds = useMemo(
    () =>
      new Set(
        records
          .filter(
            (record) =>
              record.reference_type === 'wallet_reversal' &&
              record.reference_id !== null &&
              record.reference_id !== undefined,
          )
          .map((record) => String(record.reference_id)),
      ),
    [records],
  )

  const filtersActive = Boolean(
    search.trim() || typeFilter || assetFilter || reasonFilter,
  )

  const invalidate = () => {
    const adminRefresh = invalidateAdmin(queryClient)
    // 后台给用户加减积分后，同一个前端里的顶栏钱包和任务进度也要立即同步。
    queryClient.invalidateQueries({ queryKey: queryKeys.wallet })
    queryClient.invalidateQueries({ queryKey: queryKeys.tasks })
    return adminRefresh
  }

  const clearFilters = () => {
    setSearch('')
    setTypeFilter('')
    setAssetFilter('')
    setReasonFilter('')
    setPage(1)
  }

  const operatorName = (record) => {
    if (record.created_by === null || record.created_by === undefined) return '系统'
    const creator = userMap.get(String(record.created_by))
    return creator?.name || `#${record.created_by}`
  }

  const reasonText = (record) => {
    if (record.reference_type === 'wallet_reversal') return '流水冲正'
    return optionLabel(WALLET_REASONS, record.reason)
  }

  const referenceText = (record) => {
    if (!record.reference_type) return ''
    return `${record.reference_type}${record.reference_id ? ` #${record.reference_id}` : ''}`
  }

  const confirmReverse = async () => {
    if (!pendingReverse || reversing) return
    setReversing(true)
    try {
      await sttApi.reverseWalletTransaction(pendingReverse.id)
      await invalidate()
      toast('流水已冲正，余额已同步')
      setPendingReverse(null)
    } catch (err) {
      toast(err?.message || '冲正失败，请稍后重试')
    } finally {
      setReversing(false)
    }
  }

  const handleAdjust = async (payload) => {
    const amount = Number(payload.amount)
    if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0 || amount % 100 !== 0) {
      const error = new Error('请输入 100 的正整数倍数量')
      error.errors = { amount: '资产最小单位为 100，请输入 100 的正整数倍' }
      throw error
    }
    const balance = payload.asset === 'coins' ? coins : diamonds
    if (payload.direction === 'deduct' && amount > balance) {
      const error = new Error('扣减数量不能超过当前余额')
      error.errors = {
        amount: `当前可用${assetLabel(payload.asset)} ${fmtAmount(balance)}，扣减数量过大`,
      }
      throw error
    }

    await sttApi.adjustWallet({
      user_id: user.id,
      asset: payload.asset,
      amount: payload.direction === 'deduct' ? -amount : amount,
      reason: payload.reason || 'admin_adjust',
      description: (payload.description || '').trim() || null,
    })
    await invalidate()
    toast(`已${payload.direction === 'deduct' ? '扣减' : '增加'} ${fmtAmount(amount)} ${assetLabel(payload.asset)}`)
    setAdjustOpen(false)
  }

  return (
    <section className="stt-panel stt-wallet-panel">
      <div className="stt-book-head">
        <div className="stt-book-head-main">
          <button type="button" className="btn btn-ghost btn-sm stt-back-btn" onClick={onBack}>
            <ArrowLeft size={14} />
            用户列表
          </button>
          <div className="stt-book-title-row">
            <span className="stt-panel-icon">
              <Wallet size={18} strokeWidth={1.8} />
            </span>
            <div className="stt-panel-title-text">
              <h2 className="stt-panel-title">
                {user.name || `用户 #${user.id}`}
                <span className="stt-count-chip">{total}</span>
              </h2>
              <div className="stt-book-meta">
                <Pill tone={toneFor(user.role)}>{optionLabel(ROLES, user.role)}</Pill>
                <Pill tone={toneFor(user.status)}>{optionLabel(USER_STATUS, user.status)}</Pill>
                <span className="stt-muted-cell">{user.email || '—'}</span>
                <span className="stt-muted-cell">用户 ID #{user.id}</span>
              </div>
              <p className="stt-panel-desc">
                当前钻石 / 金币余额与消费、入账流水管理；调整余额会同步写入钱包流水与审计日志。
              </p>
            </div>
          </div>
        </div>
        <div className="stt-head-actions">
          <button
            type="button"
            className="icon-btn stt-refresh-btn"
            aria-label="刷新钱包流水"
            title="刷新钱包流水"
            onClick={() => txQuery.refetch()}
          >
            <RefreshCw size={15} className={txQuery.isFetching ? 'stt-spin' : ''} />
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setAdjustOpen(true)}
          >
            <Plus size={15} />
            调整余额
          </button>
        </div>
      </div>

      <div className="stt-wallet-cards" aria-label="当前钱包余额">
        <article className="stt-wallet-card is-diamonds">
          <span className="stt-wallet-card-icon">
            <Gem size={20} strokeWidth={1.8} />
          </span>
          <div className="stt-wallet-card-info">
            <span className="stt-wallet-card-label">当前钻石</span>
            <strong className="stt-wallet-card-value">{fmtAmount(diamonds)}</strong>
            <small>可用钻石余额</small>
          </div>
        </article>
        <article className="stt-wallet-card is-coins">
          <span className="stt-wallet-card-icon">
            <Coins size={20} strokeWidth={1.8} />
          </span>
          <div className="stt-wallet-card-info">
            <span className="stt-wallet-card-label">当前金币</span>
            <strong className="stt-wallet-card-value">{fmtAmount(coins)}</strong>
            <small>可用金币余额</small>
          </div>
        </article>
      </div>

      <div className="stt-wallet-tip">
        <Info size={14} />
        <span>
          系统流水（购买、奖励、任务、会员）为只读记录；管理员手动调整的流水可以「冲正」——
          会追加一笔方向相反的流水并同步余额，原始记录保留；若余额不足以冲正会被拒绝。
        </span>
      </div>

      <div className="stt-toolbar stt-wallet-toolbar">
        <div className="stt-search">
          <Search size={15} />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="搜索说明、关联对象、操作人…"
            aria-label="搜索钱包流水"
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
        <div className="stt-wallet-filters">
          <select
            className="stt-input stt-select stt-wallet-filter"
            value={typeFilter}
            onChange={(event) => {
              setTypeFilter(event.target.value)
              setPage(1)
            }}
            aria-label="按收支类型筛选"
          >
            <option value="">全部收支</option>
            {WALLET_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            className="stt-input stt-select stt-wallet-filter"
            value={assetFilter}
            onChange={(event) => {
              setAssetFilter(event.target.value)
              setPage(1)
            }}
            aria-label="按资产类型筛选"
          >
            <option value="">全部资产</option>
            {WALLET_ASSETS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            className="stt-input stt-select stt-wallet-filter"
            value={reasonFilter}
            onChange={(event) => {
              setReasonFilter(event.target.value)
              setPage(1)
            }}
            aria-label="按原因筛选"
          >
            <option value="">全部原因</option>
            {WALLET_REASONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <span className="stt-count">{filtersActive ? `${total} 条匹配` : `${total} 条`}</span>
      </div>

      {txQuery.error ? (
        <div className="stt-alert is-danger" role="alert">
          <AlertTriangle size={16} />
          <span>流水加载失败：{txQuery.error?.message || '请稍后重试'}</span>
          <button type="button" className="stt-alert-action" onClick={() => txQuery.refetch()}>
            重试
          </button>
        </div>
      ) : null}

      {txQuery.isLoading && records.length === 0 ? (
        <div className="stt-loading">
          <Loader2 size={20} className="stt-spin" />
          <span>正在读取钱包流水…</span>
        </div>
      ) : records.length === 0 ? (
        <div className="stt-empty">
          <span className="stt-empty-icon">
            <Inbox size={26} strokeWidth={1.5} />
          </span>
          <p className="stt-empty-title">
            {filtersActive ? '没有找到匹配的流水' : '还没有钱包流水'}
          </p>
          <p className="stt-empty-desc">
            {filtersActive
              ? '试试别的筛选条件，或者清空筛选查看全部记录。'
              : '点击「调整余额」新增钻石 / 金币的入账或消费扣减记录。'}
          </p>
          {filtersActive ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
              清空筛选
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setAdjustOpen(true)}
            >
              <Plus size={15} />
              调整余额
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="stt-table-wrap">
          <table className="stt-table stt-wallet-table">
            <thead>
              <tr>
                <th scope="col">时间</th>
                <th scope="col">类型 / 原因</th>
                <th scope="col">资产</th>
                <th scope="col">变动</th>
                <th scope="col">变动后余额</th>
                <th scope="col">说明</th>
                <th scope="col">操作人</th>
                <th scope="col" className="stt-actions-col">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => {
                const isReversal = record.reference_type === 'wallet_reversal'
                const isManual = record.reference_type === 'admin'
                const isReversed = isManual && reversedIds.has(String(record.id))
                const numericAmount = Number(record.amount) || 0
                return (
                  <tr key={record.id}>
                    <td className="stt-nowrap">{fmtDateTime(record.created_at)}</td>
                    <td>
                      <div className="stt-badge-row">
                        <Pill tone={record.type === 'credit' ? 'success' : 'danger'}>
                          {typeLabel(record.type)}
                        </Pill>
                        <span className="stt-wallet-reason">{reasonText(record)}</span>
                      </div>
                    </td>
                    <td className="stt-nowrap">{assetLabel(record.asset)}</td>
                    <td
                      className={`stt-nowrap stt-wallet-amount${
                        numericAmount < 0 ? ' is-minus' : ' is-plus'
                      }`}
                    >
                      {numericAmount > 0 ? '+' : ''}
                      {fmtAmount(numericAmount)}
                    </td>
                    <td className="stt-nowrap">
                      {record.balance_after === null || record.balance_after === undefined
                        ? '—'
                        : fmtAmount(record.balance_after)}
                    </td>
                    <td>
                      <div className="stt-primary-cell">
                        <span
                          className="stt-primary-title stt-wallet-desc"
                          title={record.description || ''}
                        >
                          {record.description || '—'}
                        </span>
                        {referenceText(record) ? (
                          <span className="stt-primary-sub">{referenceText(record)}</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="stt-nowrap">{operatorName(record)}</td>
                    <td className="stt-row-actions">
                      <div className="stt-row-actions-inner">
                        {isManual && !isReversed ? (
                          <button
                            type="button"
                            className="stt-row-btn is-danger"
                            title="冲正这条管理员调整流水"
                            aria-label={`冲正流水 #${record.id}`}
                            onClick={() => setPendingReverse(record)}
                          >
                            <RotateCcw size={13} />
                            <span className="stt-row-btn-text">冲正</span>
                          </button>
                        ) : isManual && isReversed ? (
                          <Pill tone="neutral">已冲正</Pill>
                        ) : (
                          <span className="stt-muted-cell stt-nowrap">
                            {isReversal ? '冲正记录' : '系统流水'}
                          </span>
                        )}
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
            perPage={perPage}
            isFetching={txQuery.isFetching}
            onPageChange={setPage}
          />
        </>
      )}

      {adjustOpen ? (
        <FormModal
          key={`wallet-adjust-${user.id}`}
          title="调整钱包余额"
          subtitle={`${user.name || `用户 #${user.id}`} · 当前钻石 ${fmtAmount(diamonds)} · 当前金币 ${fmtAmount(coins)}`}
          icon={Wallet}
          fields={WALLET_ADJUST_FIELDS}
          wide
          submitLabel="确认调整"
          footnote="调整会同步更新钱包余额与用户余额冗余字段，并写入钱包流水和审计日志"
          onClose={() => setAdjustOpen(false)}
          onSubmit={handleAdjust}
        />
      ) : null}

      {pendingReverse ? (
        <ConfirmDialog
          title="冲正钱包流水"
          confirmLabel="确认冲正"
          busy={reversing}
          message={`确定冲正这笔${assetLabel(pendingReverse.asset)}${typeLabel(pendingReverse.type)} ${fmtAmount(
            Math.abs(Number(pendingReverse.amount) || 0),
          )} 的记录吗？将追加一笔方向相反的流水并同步用户余额，原始记录会保留。`}
          onCancel={() => !reversing && setPendingReverse(null)}
          onConfirm={confirmReverse}
        />
      ) : null}
    </section>
  )
}
