import { memo } from 'react'
import { Icon } from '../icons'
import { sidebarGroups } from '../data'
import { useCurrentUser } from '../api/hooks'
import { useAuth } from '../api/AuthProvider'
import { openLogin } from './LoginSheet'
import { navigate } from '../router'
import { isAdminUser } from '../modules/SillyTavernTool/access'

function Sidebar({ collapsed, onToggle, active, onSelect }) {
  const currentUser = useCurrentUser() || { initial: '?', name: '未登录' }
  const { isAuthenticated, user } = useAuth()
  const groups = isAdminUser(user)
    ? [
        ...sidebarGroups,
        {
          label: '管理',
          items: [
            {
              key: 'stt',
              label: 'SillyTavernTool',
              icon: 'shield',
              href: '/admin/sillytavern-tool',
            },
          ],
        },
      ]
    : sidebarGroups
  return (
    <aside
      className="app-sidebar"
      data-collapsed={collapsed ? 'true' : 'false'}
      aria-label="主导航"
    >
      <button
        type="button"
        className="sb-toggle"
        onClick={onToggle}
        aria-label={collapsed ? '展开侧栏' : '折叠侧栏'}
        aria-expanded={!collapsed}
        title={collapsed ? '展开侧栏 (Ctrl+B)' : '折叠侧栏 (Ctrl+B)'}
      >
        <Icon name={collapsed ? 'expand' : 'collapse'} size={16} strokeWidth={1.9} />
      </button>

      <div className="sb-scroll">
        <div className="sb-user">
          <button
            type="button"
            className={`sb-user-btn${active === 'me' ? ' is-active' : ''}`}
            title={isAuthenticated ? '我的' : '登录后端账号'}
            onClick={() => (isAuthenticated ? navigate('/profile') : openLogin())}
          >
            <span className="sb-avatar">{currentUser.initial}</span>
            <span className="sb-username">{currentUser.name}</span>
            {!isAuthenticated && <span className="sb-login-hint">登录</span>}
          </button>
        </div>

        <div className="sb-divider" />

        {groups.map((group) => (
          <div className="nav-group" key={group.label}>
            {group.label === '管理' && <div className="sb-divider" />}
            <p className="nav-group-title">{group.label}</p>
            <nav className="nav-menu">
              {group.items.map((item) => {
                const isActive = active === item.key
                return (
                  <button
                    type="button"
                    key={item.key}
                    onClick={() => onSelect(item)}
                    className={`nav-item${isActive ? ' is-active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon name={item.icon} className="nav-icon" size={20} strokeWidth={1.8} />
                    <span className="nav-label">{item.label}</span>
                  </button>
                )
              })}
            </nav>
            {group.label !== '账户' && group.label !== '管理' && <div className="sb-divider" />}
          </div>
        ))}

        <div className="sb-slogan">
          — Made with <em>♥</em> —
          <br />
          药草88号
        </div>
      </div>
    </aside>
  )
}

export default memo(Sidebar)
