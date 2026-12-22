/* ProfilePage —— 由 AccountPages.jsx 拆分，职责单一。 */
import { Settings, ChevronRight, PenLine, Trophy, Users, Award, Bookmark, MessageCircle, Bell, Sparkles, Crown, Shield } from 'lucide-react'
import { navigate } from '../../router'
import { PageHeader, toast } from '../../components/kit'
import { openLogin } from '../../components/LoginSheet'
import { useAuth } from '../../api/AuthProvider'
import { useCurrentUser, useWallet } from '../../api/hooks'
import { isAdminUser } from '../../modules/SillyTavernTool/access'
import { fmt } from './shared'

function MenuRow({ icon: Icon, title, desc, onClick, tone }) {
  return (
    <button type="button" className="menu-row" onClick={onClick}>
      <span className={`menu-icon${tone ? ` is-${tone}` : ''}`}>
        {Icon ? <Icon size={18} strokeWidth={1.8} /> : null}
      </span>
      <span className="menu-text">
        <b>{title}</b>
        {desc ? <small>{desc}</small> : null}
      </span>
      <ChevronRight size={16} className="menu-arrow" />
    </button>
  )
}

export function ProfilePage() {
  const u = useCurrentUser() || {
    initial: '?', name: '未登录', levelName: '—', level: 0, works: 0, following: 0,
    followers: 0, vipDaysLeft: 0, diamonds: 0, coins: 0,
  }
  const { isAuthenticated, user } = useAuth()
  const { data: wallet } = useWallet()
  const diamonds = wallet?.diamonds ?? u.diamonds ?? 0
  const coins = wallet?.coins ?? u.coins ?? 0
  const billingDebt = Number(wallet?.billing_debt || 0)
  const availablePoints =
    wallet?.available_points != null
      ? Number(wallet.available_points)
      : Math.max(0, Number(diamonds) + Number(coins) - billingDebt)
  return (
    <div className="page">
      <PageHeader
        title="我的"
        back="/"
        right={
          <button
            type="button"
            className="icon-btn"
            aria-label="设置"
            onClick={() => navigate('/profile/settings')}
          >
            <Settings size={19} />
          </button>
        }
      />

      <section className="panel profile-hero">
        <div className="avatar-xl">{u.initial}</div>
        <h2 className="profile-name">{u.name}</h2>
        <span className="tier-pill">
          {u.levelName} <b>{u.level}</b>
        </span>
        <div className="profile-stats">
          <div>
            <b>{u.works}</b>
            <span>作品</span>
          </div>
          <div>
            <b>{u.following}</b>
            <span>关注</span>
          </div>
          <div>
            <b>{u.followers}</b>
            <span>粉丝</span>
          </div>
        </div>
        <div className="profile-actions">
          <button type="button" className="btn btn-ghost" onClick={() => (isAuthenticated ? toast('资料编辑未开放') : openLogin())}>
            {isAuthenticated ? '编辑个人资料' : '登录后端账号'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => toast('主页展示未开放')}>
            查看主页
          </button>
        </div>
      </section>

      <section className="wallet-grid">
        <button type="button" className="panel wallet-card" onClick={() => navigate('/profile/membership')}>
          <span className="wallet-label">
            可用积分 <em>{billingDebt > 0 ? `欠款 ${fmt(billingDebt)} · 去抵扣` : '明细 / 充值'}</em>
          </span>
          <b className="wallet-value">{fmt(availablePoints)}</b>
        </button>
        <button type="button" className="panel wallet-card" onClick={() => navigate('/profile/tasks')}>
          <span className="wallet-label">限时积分（金币）</span>
          <b className="wallet-value">{fmt(coins)}</b>
        </button>
      </section>

      <section className="panel menu-panel">
        <MenuRow icon={Crown} title={`会员剩余 ${u.vipDaysLeft} 天`} desc="开通 / 续费会员，享更多权益" onClick={() => navigate('/profile/membership')} tone="gold" />
        <MenuRow icon={Sparkles} title="任务中心" desc="完成任务领取免费金币" onClick={() => navigate('/profile/tasks')} />
        <MenuRow icon={PenLine} title="我的角色" desc="创建和管理你的角色" onClick={() => navigate('/studio/list')} />
        <MenuRow icon={Bookmark} title="我的收藏" desc="查看你点赞和收藏的角色" onClick={() => toast('收藏页未开放')} />
        <MenuRow icon={Award} title="解锁成就" desc="查看生成过的全部图片与语音" onClick={() => navigate('/achievements')} />
        <MenuRow icon={Trophy} title="排行榜" desc="查看金主榜与作者榜" onClick={() => navigate('/profile/leaderboard')} />
        <MenuRow icon={Users} title="大使中心" desc="查看邀请码与邀请记录" onClick={() => navigate('/profile/ambassador')} />
      </section>

      <section className="panel menu-panel">
        <MenuRow icon={MessageCircle} title="聊天群" desc="和其他用户一起交流" onClick={() => navigate('/chat')} />
        <MenuRow icon={Bell} title="官方通知" desc="第一时间收到站点公告" onClick={() => toast('通知中心未开放')} />
        <MenuRow icon={Shield} title="VIP客服" desc="专属客服，优先响应" onClick={() => toast('客服入口未开放')} />
      </section>

      {isAdminUser(user) ? (
        <section className="panel menu-panel stt-profile-admin">
          <p className="stt-profile-admin-label">管理员</p>
          <MenuRow
            icon={Shield}
            title="SillyTavernTool"
            desc="内部管理控制台 · 仅管理员可见"
            onClick={() => navigate('/admin/sillytavern-tool')}
          />
        </section>
      ) : null}
    </div>
  )
}
