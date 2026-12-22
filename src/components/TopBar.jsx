import { useRef } from 'react'
import { Icon } from '../icons'
import { sortTabs } from '../data'
import { useCurrentUser, useWallet } from '../api/hooks'

const shortNumber = (value) =>
  value >= 1000 ? `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(value ?? 0)

export default function TopBar({ tab, onTabChange, onSearch, onDemo, onWallet, scrolled }) {
  const tabRefs = useRef([])
  const currentUser = useCurrentUser()
  const { data: wallet } = useWallet()
  const diamonds = wallet?.diamonds ?? currentUser?.diamonds ?? 0
  const coins = wallet?.coins ?? currentUser?.coins ?? 0
  const billingDebt = Number(wallet?.billing_debt || 0)
  const availablePoints =
    wallet?.available_points != null
      ? Number(wallet.available_points)
      : Math.max(0, Number(diamonds) + Number(coins) - billingDebt)

  const handleTabKeyDown = (event, index) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const dir = event.key === 'ArrowRight' ? 1 : -1
    const next = (index + dir + sortTabs.length) % sortTabs.length
    onTabChange(sortTabs[next].key)
    tabRefs.current[next]?.focus()
  }

  return (
    <header className="app-topbar" data-scrolled={scrolled ? 'true' : 'false'}>
      <div className="tb-center" role="tablist" aria-label="角色分类">
        {sortTabs.map((item, index) => {
          const isActive = tab === item.key
          return (
            <button
              type="button"
              key={item.key}
              ref={(el) => {
                tabRefs.current[index] = el
              }}
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onTabChange(item.key)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={`tb-tab${isActive ? ' is-active' : ''}`}
            >
              <Icon name={item.icon} size={15} strokeWidth={1.9} />
              {item.label}
            </button>
          )
        })}
      </div>

      <div className="tb-right">
        <button
          type="button"
          className="tb-wallet"
          onClick={onWallet}
          title={`可用积分 ${availablePoints.toLocaleString('zh-CN')}（永久积分 + 限时积分${billingDebt > 0 ? ` - 透支欠款 ${billingDebt}` : ''}）· 前往会员中心`}
        >
          {shortNumber(availablePoints)}
        </button>

        <button
          type="button"
          className="tb-icon-btn tb-demo"
          onClick={onDemo}
          title="开始新对话"
          aria-label="开始新对话"
        >
          <Icon name="sparkles" size={19} strokeWidth={1.9} />
        </button>

        <button
          type="button"
          className="tb-icon-btn"
          onClick={onSearch}
          aria-label="搜索角色"
          title="搜索角色 (Ctrl+K)"
        >
          <Icon name="search" size={19} strokeWidth={1.9} />
        </button>
      </div>
    </header>
  )
}
