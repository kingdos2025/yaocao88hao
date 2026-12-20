import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react'
import { ordersApi } from '../api/endpoints'
import { toast } from './kit'

const short = (value, left = 10, right = 8) => {
  const text = String(value || '')
  if (text.length <= left + right + 3) return text
  return `${text.slice(0, left)}…${text.slice(-right)}`
}

const formatCountdown = (seconds) => {
  const s = Math.max(0, Math.floor(seconds))
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

/**
 * USDT (TRC-20) 收款弹窗：
 * 展示应付金额 / TRC-20 地址 / 有效期，用户转账后提交 TxID，由后端向 TRON 链上查证。
 */
export default function UsdtPaymentModal({ order, onClose, onPaid, onCancelled }) {
  const meta = order?.meta || {}
  const address = meta.pay_address || ''
  const contract = meta.pay_contract || ''
  const network = meta.pay_network || 'TRC20'
  const payAmount = meta.pay_amount || ''
  const planName = meta.plan_name || order?.plan?.name || order?.planName || '会员套餐'
  const expiredAt = order?.expired_at ? Date.parse(order.expired_at) : Date.parse(order?.expiredAt || '') || 0
  const [now, setNow] = useState(() => Date.now())
  const [txid, setTxid] = useState(meta.txid || '')
  const [busy, setBusy] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [paid, setPaid] = useState(order?.status === 'paid')
  const [statusText, setStatusText] = useState('')
  const [confirmInfo, setConfirmInfo] = useState(null)
  const [error, setError] = useState('')
  const pollLock = useRef(false)
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    return () => { aliveRef.current = false }
  }, [])

  useEffect(() => {
    if (!expiredAt || paid) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [expiredAt, paid])

  const isExpired = !paid && expiredAt > 0 && expiredAt - now <= 0
  const remaining = expiredAt > 0 ? Math.max(0, Math.floor((expiredAt - now) / 1000)) : 0

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(String(text))
      toast(`${label}已复制`)
    } catch {
      toast('复制失败，请长按或手动选择文本复制')
    }
  }

  const verify = useCallback(
    async (rawValue, silent = false) => {
      if (busy || paid || pollLock.current) return
      const clean = String(rawValue || '').trim().replace(/^0x/i, '')
      if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
        if (!silent) setError('交易哈希格式不正确：应为 64 位十六进制 TRON 交易哈希（Tronscan 的 TxID）')
        return
      }
      setError('')
      pollLock.current = true
      if (!silent) setBusy(true)
      try {
        const res = await ordersApi.submitTx(order.id, clean)
        if (!aliveRef.current) return
        setTxid(clean)
        if (res?.paid) {
          setPaid(true)
          setStatusText(res.message || '支付成功，权益已到账')
          setConfirmInfo({
            current: res.confirmations ?? 0,
            required: res.required_confirmations ?? 0,
          })
          toast('USDT 支付成功，会员与钻石已到账')
          onPaid?.(res)
        } else {
          setStatusText(res?.message || '交易已上链，等待区块确认…')
          setConfirmInfo({
            current: res?.confirmations ?? 0,
            required: res?.required_confirmations ?? 0,
          })
        }
      } catch (err) {
        if (aliveRef.current) {
          if (!silent) setError(err?.message || '验证交易失败，请稍后重试')
          // 已提交过且正在等待确认时，轮询产生的临时网络错误不打断界面
        }
      } finally {
        pollLock.current = false
        if (!silent && aliveRef.current) setBusy(false)
      }
    },
    [busy, onPaid, order?.id, paid],
  )

  // 交易已上链但确认数不足时，每 8 秒自动复查一次，直到确认完成或弹窗关闭
  useEffect(() => {
    if (paid || !confirmInfo?.required || error) return undefined
    const submitted = txid.trim()
    if (!/^[0-9a-fA-F]{64}$/.test(submitted)) return undefined
    const timer = setInterval(() => { verify(submitted, true) }, 8000)
    return () => clearInterval(timer)
  }, [confirmInfo?.required, error, paid, txid, verify])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy && !cancelling) onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, cancelling, onClose])

  const cancelOrder = async () => {
    if (busy || cancelling || paid) return
    setCancelling(true)
    try {
      await ordersApi.cancel(order.id)
      toast('订单已取消')
      onCancelled?.(order.id)
      onClose?.()
    } catch (err) {
      toast(err?.message || '取消订单失败')
    } finally {
      setCancelling(false)
    }
  }

  if (!order) return null

  return (
    <div
      className="usdt-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy && !cancelling) onClose?.()
      }}
    >
      <div className="usdt-modal" role="dialog" aria-modal="true" aria-labelledby="usdt-pay-title">
        <header className="usdt-modal-head">
          <div className="usdt-modal-title">
            <span className="usdt-modal-icon"><Wallet size={19} /></span>
            <div>
              <h2 id="usdt-pay-title">{paid ? '支付成功' : 'USDT 支付'}</h2>
              <p>{planName} · 订单号 {order.order_no}</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="关闭支付弹窗"
            disabled={busy || cancelling}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>

        {paid ? (
          <div className="usdt-success">
            <span className="usdt-success-icon"><CheckCircle2 size={34} /></span>
            <h3>支付成功，权益已到账</h3>
            <p>{statusText || '会员有效期与赠送钻石已发放到你的账号。'}</p>
            <div className="usdt-success-meta">
              <span>支付网络</span><b>USDT · {network}</b>
              {order.txid || txid ? (
                <><span>交易哈希</span><b className="is-mono" title={order.txid || txid}>{short(order.txid || txid, 12, 10)}</b></>
              ) : null}
            </div>
            <button type="button" className="btn btn-primary btn-block" onClick={onClose}>完成</button>
          </div>
        ) : !address ? (
          <div className="usdt-body">
            <div className="usdt-error" role="alert">
              <AlertTriangle size={16} />
              <span>该订单缺少 USDT 收款信息（可能是旧版订单），请取消后重新下单。</span>
            </div>
            <button type="button" className="btn btn-ghost btn-block" disabled={cancelling} onClick={cancelOrder}>
              {cancelling ? '取消中…' : '取消订单'}
            </button>
          </div>
        ) : (
          <>
            <div className="usdt-body">
              <div className="usdt-amount-card">
                <div className="usdt-amount-main">
                  <span>应付金额</span>
                  <div className="usdt-amount-line">
                    <b>{payAmount}</b>
                    <span>USDT</span>
                    <button type="button" className="usdt-copy-inline" onClick={() => copy(payAmount, '金额')} aria-label="复制应付金额">
                      <Copy size={13} />
                    </button>
                  </div>
                  <small>订单原价 ${Number(order.amount || 0).toFixed(2)} {order.currency || 'USD'}{meta.pay_rate ? ` · 按 1 USDT ≈ $${meta.pay_rate} 折算` : ''}</small>
                </div>
                <div className={`usdt-countdown${isExpired ? ' is-expired' : ''}`}>
                  {isExpired ? (
                    <><AlertTriangle size={15} /><span>订单已超时</span></>
                  ) : (
                    <><Clock size={15} /><span>剩余 <b>{formatCountdown(remaining)}</b></span></>
                  )}
                </div>
              </div>

              <div className="usdt-network-row">
                <span className="usdt-network-badge">USDT · {network === 'TRC20' ? 'TRC-20' : network}</span>
                <span className="usdt-contract">合约 {short(contract, 8, 8)}</span>
              </div>

              <div className="usdt-address-block">
                <div className="usdt-block-label">
                  <span>收款地址</span>
                  <button type="button" className="usdt-copy-btn" onClick={() => copy(address, '收款地址')}>
                    <Copy size={13} /> 复制地址
                  </button>
                </div>
                <code className="usdt-address">{address}</code>
                <div className="usdt-address-foot">
                  <span className="usdt-warn"><AlertTriangle size={12} /> 仅向该地址转入 TRC-20 网络的 USDT，金额必须与上方一致</span>
                  <a
                    className="usdt-link"
                    href={`https://tronscan.org/#/address/${address}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    在 Tronscan 查看 <ExternalLink size={12} />
                  </a>
                </div>
              </div>

              {isExpired && !statusText ? (
                <div className="usdt-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>订单已超过 30 分钟有效期，请取消后重新下单（已转入的资金不会自动入账）。</span>
                </div>
              ) : null}

              <ol className="usdt-steps">
                <li><b>转账</b><span>在支持 TRC-20 的钱包 / 交易所向收款地址转入 <b>{payAmount} USDT</b>（不要使用 ERC-20 或 BEP-20 网络）。</span></li>
                <li><b>复制交易哈希</b><span>转账成功后复制该笔交易的 TxID（64 位十六进制哈希）。</span></li>
                <li><b>提交验证</b><span>粘贴 TxID 并点击验证，后端会直接向 TRON 链上核对收款地址、金额与区块确认数；确认到账后自动开通权益。</span></li>
              </ol>

              <label className="usdt-tx-field">
                <span>交易哈希（TxID）</span>
                <textarea
                  value={txid}
                  onChange={(event) => { setTxid(event.target.value); if (error) setError('') }}
                  rows={2}
                  spellCheck={false}
                  placeholder="粘贴 64 位十六进制交易哈希，例如 489941ed…"
                  aria-label="USDT 交易哈希"
                  disabled={busy}
                />
              </label>

              {error ? (
                <div className="usdt-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>{error}</span>
                </div>
              ) : null}

              {statusText && !error ? (
                <div className="usdt-pending" role="status">
                  <Loader2 size={16} className="animate-spin" />
                  <div>
                    <b>{statusText}</b>
                    {confirmInfo ? (
                      <small>区块确认 {confirmInfo.current} / {confirmInfo.required}，满足确认数后会自动刷新；也可以稍后点击「重新检查」。</small>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div className="usdt-safety">
                <ShieldCheck size={14} />
                <span>本页面不会索要私钥或助记词；请只在本站订单弹窗中提交公开的交易哈希。</span>
              </div>
            </div>

            <footer className="usdt-modal-foot">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy || cancelling}
                onClick={cancelOrder}
              >
                {cancelling ? '取消中…' : '取消订单'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm usdt-verify-btn"
                disabled={busy || isExpired || !txid.trim()}
                onClick={() => verify(txid)}
              >
                {busy ? <><Loader2 size={15} className="animate-spin" /> 链上核验中…</> : statusText ? '重新检查' : '我已转账，验证交易'}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
