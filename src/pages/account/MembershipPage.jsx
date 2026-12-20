/* MembershipPage —— 会员 / 钻石 / USDT 充值中心 */
import { useEffect, useState } from 'react'
import { Check, Clock, ReceiptText, ShieldCheck, Wallet } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { PageHeader, PillTabs, toast } from '../../components/kit'
import UsdtPaymentModal from '../../components/UsdtPaymentModal'
import { navigate } from '../../router'
import { useAuth } from '../../api/AuthProvider'
import { ordersApi } from '../../api/endpoints'
import { queryKeys } from '../../api/queryKeys'
import {
  useCurrentUser,
  useOrders,
  usePaymentOptions,
  usePlans,
  useWallet,
} from '../../api/hooks'
import { fmt } from './shared'

const ORDER_STATUS_TONE = {
  pending: 'is-pending',
  paid: 'is-paid',
  failed: 'is-failed',
  cancelled: 'is-cancelled',
  refunded: 'is-cancelled',
}

const fmtTime = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
}

export function MembershipPage() {
  const [tab, setTab] = useState('membership')
  const [selected, setSelected] = useState('month')
  const [channelId, setChannelId] = useState('')
  const [activeOrder, setActiveOrder] = useState(null)
  const [buying, setBuying] = useState(false)

  const queryClient = useQueryClient()
  const { refresh } = useAuth()
  const u = useCurrentUser() || {
    level: 0, levelName: '—', progress: 0, spent: 0, nextAt: 49.99, toNext: 49.99,
    vipDaysLeft: 0, diamonds: 0, coins: 0,
  }
  const { data: membershipPlans = [], isLoading: plansLoading } = usePlans()
  const { data: wallet } = useWallet()
  const { data: orders = [], isLoading: ordersLoading, error: ordersError, refetch: refetchOrders } = useOrders()
  const { data: payOptions, isLoading: optionsLoading } = usePaymentOptions()
  const diamonds = wallet?.diamonds ?? u.diamonds ?? 0
  const coins = wallet?.coins ?? u.coins ?? 0
  const selectedPlan = membershipPlans.find((p) => p.key === selected) || membershipPlans[0]
  const channels = Array.isArray(payOptions?.channels) ? payOptions.channels : []
  const usdtAvailable = Boolean(payOptions?.usdt_available && channels.length)
  const channel = channels.find((c) => String(c.id) === String(channelId)) || channels[0] || null

  useEffect(() => {
    if (channel && String(channelId) !== String(channel.id) && !channels.some((c) => String(c.id) === String(channelId))) {
      setChannelId(String(channel.id))
    }
  }, [channel, channelId, channels])

  const invalidateBilling = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.wallet })
    queryClient.invalidateQueries({ queryKey: queryKeys.orders })
    queryClient.invalidateQueries({ queryKey: queryKeys.plans })
    refresh?.()
  }

  const buy = async () => {
    if (buying) return
    if (!selectedPlan) {
      toast('套餐尚未加载完成')
      return
    }
    if (!usdtAvailable) {
      toast('USDT 充值渠道尚未开通，请联系管理员配置收款地址')
      return
    }
    setBuying(true)
    try {
      const created = await ordersApi.create(selectedPlan.id, channel?.id)
      setActiveOrder(created)
      queryClient.invalidateQueries({ queryKey: queryKeys.orders })
    } catch (err) {
      toast(err?.message || '创建订单失败，请稍后重试')
    } finally {
      setBuying(false)
    }
  }

  const continuePay = (order) => {
    if (order?.raw) setActiveOrder(order.raw)
  }

  return (
    <div className="page">
      <PageHeader title="会员中心" back="/profile" />

      <section className="panel member-hero">
        <div className="member-top">
          <span className="tier-pill">
            会员 · LV <b>{u.level}</b>
          </span>
          <span className="member-level-name">{u.levelName}</span>
        </div>
        <div className="progress" role="progressbar" aria-valuenow={u.progress} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${u.progress}%` }} />
        </div>
        <div className="progress-meta">
          <span>{u.progress}%</span>
          <span>
            ${Number(u.spent || 0).toFixed(2)} / ${Number(u.nextAt || 49.99).toFixed(2)}
          </span>
        </div>
        <p className="member-hint">
          {u.vipDaysLeft > 0 ? `会员有效期剩余 ${u.vipDaysLeft} 天` : '当前未开通会员'}
          {' · '}
          钻石 {fmt(diamonds)} · 金币 {fmt(coins)}
        </p>
      </section>

      <div className="center-row">
        <PillTabs
          tabs={[
            { key: 'membership', label: '会员' },
            { key: 'diamond', label: '钻石' },
            { key: 'orders', label: '我的订单' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'membership' ? (
        <>
          <div className="plan-list">
            {membershipPlans.length === 0 ? (
              <div className="panel">{plansLoading ? '正在加载套餐…' : '暂无可用套餐'}</div>
            ) : null}
            {membershipPlans.map((plan, index) => {
              const active = selected === plan.key
              return (
                <button
                  type="button"
                  key={plan.key}
                  className={`panel plan-card${active ? ' is-active' : ''}`}
                  onClick={() => setSelected(plan.key)}
                  aria-pressed={active}
                >
                  <span className="plan-bonus">{plan.bonus}</span>
                  <span className="plan-main">
                    <span className="plan-title">
                      {plan.name}
                      {plan.hot ? <em className="plan-hot">热门</em> : null}
                    </span>
                    <span className="plan-price">
                      <b>${plan.price}</b>
                      <span>/ {plan.days} 天</span>
                      <small>≈ {plan.perDay}</small>
                    </span>
                    <span className="plan-lines">
                      {plan.lines.map((line) => (
                        <span key={line}>
                          <Check size={13} /> {line}
                        </span>
                      ))}
                    </span>
                    <span className="plan-note">{plan.note}</span>
                  </span>
                  <span className="plan-cta">
                    {active ? '已选择' : `选择套餐 ${index + 1}`}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="panel pay-method-panel">
            <div className="pay-method-head">
              <div>
                <b>支付方式</b>
                <small>当前仅接入 USDT 链上充值；支付成功后由后端向 TRON 链核验并自动入账。</small>
              </div>
              <ShieldCheck size={18} />
            </div>
            {optionsLoading ? (
              <p className="pay-method-empty">正在检查可用支付渠道…</p>
            ) : usdtAvailable ? (
              <>
                <div className="pay-method-option is-selected">
                  <span className="pay-method-logo">₮</span>
                  <span className="pay-method-text">
                    <b>USDT · TRC-20</b>
                    <small>
                      TRON 网络转账
                      {channel?.confirmations ? ` · 需 ${channel.confirmations} 个区块确认` : ''}
                      {selectedPlan
                        ? ` · 应付约 ${Math.ceil((Number(selectedPlan.price) / Number(channel?.rate || 1)) * 100) / 100} USDT`
                        : ''}
                    </small>
                  </span>
                  <span className="pay-method-check"><Check size={15} /></span>
                </div>
                {channels.length > 1 ? (
                  <label className="pay-channel-select">
                    <span>选择收款渠道</span>
                    <select className="select" value={channel ? String(channel.id) : ''} onChange={(e) => setChannelId(e.target.value)}>
                      {channels.map((item) => (
                        <option key={item.id} value={item.id}>{item.name} · {item.network}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </>
            ) : (
              <p className="pay-method-empty is-warn">
                USDT 充值渠道尚未开通。管理员可在后台「支付渠道」新增驱动为 <b>USDT (TRC-20)</b> 的渠道，
                填写收款地址并启用后，这里会自动出现 USDT 支付选项。
              </p>
            )}
          </div>
        </>
      ) : null}

      {tab === 'diamond' ? (
        <div className="panel diamond-panel">
          <p className="page-note">钻石是药草88号的通用点数；开通会员套餐会按套餐立即赠送钻石，并累计每日金币。</p>
          <div className="diamond-balance">
            <span>当前余额</span>
            <b>{fmt(diamonds)}</b>
          </div>
          <div className="diamond-info-list">
            <div><b>获取方式</b><span>选择任意会员套餐并使用 USDT 支付，赠送钻石即时到账</span></div>
            <div><b>金币余额</b><span>{fmt(coins)} 金币（每日签到与任务可继续领取）</span></div>
            <div><b>消费记录</b><span>所有奖励与充值入账都写入钱包流水，可在管理后台 / 个人页查看余额</span></div>
          </div>
          <button type="button" className="btn btn-primary btn-block" onClick={() => setTab('membership')}>
            <Wallet size={15} /> 去选择会员套餐并用 USDT 支付
          </button>
        </div>
      ) : null}

      {tab === 'orders' ? (
        <div className="panel orders-panel">
          <div className="orders-head">
            <div>
              <b>我的订单</b>
              <small>USDT 订单 30 分钟内有效；转账后请提交 TxID 完成链上核验。</small>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => refetchOrders?.()}
            >
              刷新
            </button>
          </div>
          {ordersError ? (
            <p className="orders-error">订单加载失败：{ordersError.message || '请稍后重试'}</p>
          ) : null}
          {ordersLoading && !orders.length ? <p className="pay-method-empty">正在加载订单…</p> : null}
          {!ordersLoading && !ordersError && orders.length === 0 ? (
            <div className="orders-empty">
              <ReceiptText size={24} />
              <b>还没有订单</b>
              <span>在「会员」页选择套餐并完成 USDT 支付后，订单会出现在这里。</span>
            </div>
          ) : null}
          <div className="orders-list">
            {orders.map((order) => {
              const expired = order.expiredAt > 0 && order.expiredAt <= Date.now()
              const canPay = order.status === 'pending' && !expired && order.payAddress
              return (
                <div className="order-row" key={order.id}>
                  <div className="order-main">
                    <b>{order.planName}</b>
                    <small>订单号 {order.orderNo} · {fmtTime(order.createdAtIso)}</small>
                    <small>
                      ${order.amount.toFixed(2)} {order.currency}
                      {order.payAmount ? ` · 应付 ${order.payAmount} USDT (${order.payNetwork || 'TRC20'})` : ''}
                    </small>
                  </div>
                  <div className="order-side">
                    <span className={`order-status ${ORDER_STATUS_TONE[order.status] || ''}`}>
                      {order.statusLabel}
                    </span>
                    {canPay ? (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => continuePay(order)}>
                        <Clock size={13} /> 继续支付
                      </button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}

      <div className="panel member-footer">
        <button type="button" className="link-btn" onClick={() => navigate('/profile/tasks')}>
          任务中心
        </button>
        <button type="button" className="link-btn" onClick={() => setTab('orders')}>
          我的订单
        </button>
        <button type="button" className="link-btn" onClick={() => navigate('/profile/settings')}>
          账户设置
        </button>
      </div>

      {tab !== 'orders' ? (
        <button
          type="button"
          className="btn btn-primary btn-block member-buy"
          onClick={buy}
          disabled={buying || plansLoading || !selectedPlan || optionsLoading || !usdtAvailable}
        >
          {buying
            ? '正在创建订单…'
            : !optionsLoading && !usdtAvailable
              ? 'USDT 充值渠道尚未开通'
              : `立即支付 USDT${selectedPlan ? ` · ${selectedPlan.name}` : ''}`}
        </button>
      ) : null}

      {activeOrder ? (
        <UsdtPaymentModal
          order={activeOrder}
          onClose={() => {
            setActiveOrder(null)
            refetchOrders?.()
          }}
          onPaid={() => {
            invalidateBilling()
            refetchOrders?.()
          }}
          onCancelled={() => {
            queryClient.invalidateQueries({ queryKey: queryKeys.orders })
          }}
        />
      ) : null}
    </div>
  )
}
