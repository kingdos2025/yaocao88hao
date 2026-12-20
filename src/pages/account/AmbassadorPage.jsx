/* AmbassadorPage —— 由 AccountPages.jsx 拆分，职责单一。 */
import { Copy } from 'lucide-react'
import { PageHeader, toast } from '../../components/kit'
import { useAmbassadorStats } from '../../api/hooks'

const fmtMoney = (value) => `$${Number(value || 0).toFixed(2)}`

const fmtRecordTime = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
}

export function AmbassadorPage() {
  const { data, isLoading } = useAmbassadorStats()
  const stats = data?.stats
  const rates = data?.rates || { cashback: 25, diamond: 50 }
  const inviteRecords = data?.invite_records || []
  const commissionRecords = data?.commission_records || []
  const appLink = `药草88号，免费开玩 ${data?.links?.mini_app || ''}`
  const webLink = `药草88号，免费开玩 ${data?.links?.web || ''}`

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(`已复制${label}`)
    } catch {
      toast('复制失败，请手动选择文本')
    }
  }

  const withdraw = () => {
    const amount = Number(stats?.withdrawable || 0)
    toast(amount > 0 ? `可提现 ${fmtMoney(amount)} · 提现渠道暂未开放` : '暂无可提现金额，邀请好友首充后即可获得返现')
  }

  const exchange = () => {
    const amount = Number(stats?.diamond_rebate || 0)
    toast(amount > 0 ? `累计返钻 ${fmtMoney(amount)} · 兑换暂未开放` : '暂无返钻可兑换')
  }

  return (
    <div className="page">
      <PageHeader title="大使中心" back="/profile" />

      <section className="amb-banner">
        <h2>
          好友首充，{rates.diamond}% 返钻立即到账！
        </h2>
        <p>也可提现 USDT 落袋（返现率 {rates.cashback}%）</p>
        <button
          type="button"
          className="link-btn"
          onClick={() =>
            toast(`返现规则：被邀请人支付成功后返现 ${rates.cashback}%、返钻 ${rates.diamond}%；数据实时来自订单表`)
          }
        >
          返现规则
        </button>
      </section>

      <section className="amb-stats">
        <div className="panel amb-stat">
          <span>可提现佣金</span>
          <b>{isLoading ? '…' : fmtMoney(stats?.withdrawable)}</b>
          <div className="amb-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={withdraw}>
              提现
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={exchange}>
              兑换
            </button>
          </div>
        </div>
        <div className="panel amb-stat">
          <span>累计收益</span>
          <b>{isLoading ? '…' : fmtMoney(stats?.cumulative_income)}</b>
        </div>
        <div className="panel amb-stat">
          <span>返现率</span>
          <b>{rates.cashback}%</b>
        </div>
        <div className="panel amb-stat">
          <span>返钻率</span>
          <b>{rates.diamond}%</b>
        </div>
      </section>

      <section className="panel amb-summary">
        <div>
          <span>我的邀请码</span>
          <b>{data?.invite_code || '—'}</b>
        </div>
        <div>
          <span>邀请注册</span>
          <b>{isLoading ? '…' : `${stats?.invited_count ?? 0} 人`}</b>
        </div>
        <div>
          <span>有效邀请</span>
          <b>{isLoading ? '…' : `${stats?.valid_invited_count ?? 0} 人`}</b>
        </div>
        <div>
          <span>好友累计付费</span>
          <b>{isLoading ? '…' : fmtMoney(stats?.total_paid)}</b>
        </div>
        <div>
          <span>累计返钻</span>
          <b>{isLoading ? '…' : fmtMoney(stats?.diamond_rebate)}</b>
        </div>
        <div>
          <span>返现订单</span>
          <b>{isLoading ? '…' : `${stats?.paid_order_count ?? 0} 笔`}</b>
        </div>
      </section>

      <section className="panel link-card">
        <span className="link-label">小程序邀请链接</span>
        <p className="link-text">{data ? appLink : '加载中…'}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(appLink, '小程序邀请链接')} disabled={!data}>
          <Copy size={14} /> 复制
        </button>
      </section>
      <section className="panel link-card">
        <span className="link-label">网页版邀请链接</span>
        <p className="link-text">{data ? webLink : '加载中…'}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(webLink, '网页版邀请链接')} disabled={!data}>
          <Copy size={14} /> 复制
        </button>
      </section>

      <div className="section-head">
        <h2>邀请记录</h2>
        <span className="section-count">{inviteRecords.length} 人</span>
      </div>
      <section className="panel record-panel">
        {inviteRecords.length === 0 ? (
          <p className="record-empty">{isLoading ? '正在加载…' : '还没有邀请记录，复制邀请链接分享给好友吧'}</p>
        ) : (
          inviteRecords.map((record) => (
            <div className="record-row" key={record.id}>
              <span className="avatar-sm">{record.name.slice(0, 1)}</span>
              <div className="record-main">
                <b>{record.name}</b>
                <small>
                  {fmtRecordTime(record.joined_at)} 加入 · {record.status === 'valid' ? '已完成首充' : '已注册，未付费'}
                </small>
              </div>
              <div className="record-amount">
                <b>{fmtMoney(record.paid_amount)}</b>
                <small>{record.status === 'valid' ? '有效邀请' : '待付费'}</small>
              </div>
            </div>
          ))
        )}
      </section>

      <div className="section-head">
        <h2>返现明细</h2>
        <span className="section-count">{commissionRecords.length} 笔</span>
      </div>
      <section className="panel record-panel">
        {commissionRecords.length === 0 ? (
          <p className="record-empty">{isLoading ? '正在加载…' : '暂无返现记录，好友首次充值后会在这里出现'}</p>
        ) : (
          commissionRecords.map((record) => (
            <div className="record-row" key={record.order_no}>
              <span className="avatar-sm">返</span>
              <div className="record-main">
                <b>
                  {record.user_name} · {record.plan_name}
                </b>
                <small>
                  {record.order_no} · {fmtRecordTime(record.paid_at)} · 订单 {fmtMoney(record.amount)}
                </small>
              </div>
              <div className="record-amount">
                <b>+{fmtMoney(record.commission)}</b>
                <small>返钻 {fmtMoney(record.diamond_rebate)}</small>
              </div>
            </div>
          ))
        )}
      </section>

      <p className="amb-coop">
        商务合作 · 大频道 / 矩阵 / 定制返点 <span>@CnAdBot</span>
      </p>
    </div>
  )
}
