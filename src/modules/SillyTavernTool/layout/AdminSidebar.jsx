import { ExternalLink, PanelLeftClose, PanelLeftOpen, ShieldCheck, X } from 'lucide-react'
import { adminSectionPath, navigate } from '../../../router'
import { isSuperAdminUser } from '../access'
import { optionLabel, ROLES, WORKBENCH_GROUPS } from '../schema'

/**
 * 管理工作台专用侧边菜单。
 * 登录到管理员工作台后左侧只展示工作台菜单（核心配置优先），不出现前台客户端的游玩 / 社区 / 账户导航。
 */
export default function AdminSidebar({
  section,
  counts = {},
  user,
  onNavigate,
  onClose,
  collapsed = false,
  onToggle,
}) {
  const displayName = user?.name || '管理员'
  const initial = displayName.slice(0, 1).toUpperCase()

  // 允许鼠标中键 / Ctrl 点击在新标签页打开真实链接
  const isModifiedClick = (event) =>
    Boolean(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) ||
    (typeof event.button === 'number' && event.button > 0)

  const handleItemClick = (event, key) => {
    if (isModifiedClick(event)) return
    event.preventDefault()
    onNavigate(key)
  }

  const handleExitClick = (event) => {
    if (isModifiedClick(event)) return
    event.preventDefault()
    navigate('/')
  }

  return (
    <aside
      id="adm-sidebar"
      className="adm-sidebar"
      data-collapsed={collapsed ? 'true' : 'false'}
      aria-label="管理工作台导航"
    >
      <button
        type="button"
        className="adm-sidebar-toggle"
        onClick={onToggle}
        aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
        aria-expanded={!collapsed}
        aria-controls="adm-sidebar"
        title={collapsed ? '展开侧栏 (Ctrl+B)' : '收起侧栏 (Ctrl+B)'}
      >
        {collapsed ? (
          <PanelLeftOpen size={16} strokeWidth={1.9} />
        ) : (
          <PanelLeftClose size={16} strokeWidth={1.9} />
        )}
      </button>

      <div className="adm-brand">
        <span
          className="adm-brand-mark"
          aria-hidden="true"
          title={collapsed ? 'SillyTavernTool' : undefined}
        >
          <ShieldCheck size={19} strokeWidth={2} />
        </span>
        <div className="adm-brand-text">
          <strong>
            SillyTavern<span>Tool</span>
          </strong>
          <small>管理工作台 · 药草88号</small>
        </div>
        <button
          type="button"
          className="adm-sidebar-close"
          onClick={onClose}
          aria-label="关闭工作台菜单"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="adm-nav" aria-label="工作台菜单">
        {WORKBENCH_GROUPS.map((group, groupIndex) => (
          <div className="adm-nav-group" key={group.label || `group-${groupIndex}`}>
            {group.label ? <p className="adm-nav-title">{group.label}</p> : null}
            {group.items
              .filter((item) => !item.superAdminOnly || isSuperAdminUser(user))
              .map((item) => {
                const Icon = item.icon
                const active = section === item.key
                const count =
                  item.countKey && counts[item.countKey] !== undefined
                    ? counts[item.countKey]
                    : null
                const to = adminSectionPath(item.key)
                const tooltip = count !== null ? `${item.label}（${count}）` : item.label
                return (
                  <a
                    key={item.key}
                    href={to}
                    className={`adm-nav-item${active ? ' is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    title={collapsed ? tooltip : undefined}
                    onClick={(event) => handleItemClick(event, item.key)}
                  >
                    <span className="adm-nav-icon" aria-hidden="true">
                      <Icon size={17} strokeWidth={1.85} />
                    </span>
                    <span className="adm-nav-label">{item.label}</span>
                    {count !== null ? (
                      <span className="adm-nav-count" aria-label={`${count} 条`}>
                        {count}
                      </span>
                    ) : null}
                  </a>
                )
              })}
          </div>
        ))}
      </nav>

      <div className="adm-sidebar-foot">
        <div className="adm-user-card" title={collapsed ? displayName : undefined}>
          <span className="adm-avatar" aria-hidden="true">
            {initial}
          </span>
          <div className="adm-user-info">
            <strong title={displayName}>{displayName}</strong>
            <small>{optionLabel(ROLES, user?.role)} · 管理员</small>
          </div>
        </div>
        <a
          className="adm-site-link"
          href="/"
          onClick={handleExitClick}
          title="返回药草88号前台站点"
        >
          <ExternalLink size={14} />
          <span className="adm-site-link-text">返回前台站点</span>
        </a>
      </div>
    </aside>
  )
}
