import { memo } from 'react'
import { Icon } from '../icons'
import { bottomTabs } from '../data'

function MobileTabBar({ active, onSelect }) {
  return (
    <nav className="m-tabbar" aria-label="底部导航">
      {bottomTabs.map((item) => {
        const isMe = item.key === 'me'
        const isActive = isMe
          ? !['home', 'recent', 'achievements'].includes(active)
          : active === item.key
        return (
          <button
            type="button"
            key={item.key}
            className={`m-tab${isActive ? ' is-active' : ''}`}
            onClick={() => onSelect(item)}
            aria-current={isActive ? 'page' : undefined}
          >
            <span className="m-tab-icon">
              <Icon name={item.icon} size={22} strokeWidth={1.9} />
            </span>
            <span className="m-tab-label">{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

export default memo(MobileTabBar)
