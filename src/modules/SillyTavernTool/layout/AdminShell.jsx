import { useEffect, useState } from 'react'
import { usePersistentState } from '../../../hooks/usePersistentState'
import AdminSidebar from './AdminSidebar'
import AdminTopbar from './AdminTopbar'

/**
 * 管理工作台布局壳：
 * - 桌面端：左侧固定工作台菜单 + 右侧顶栏与内容区；
 * - 移动端（≤960px）：侧栏收纳为抽屉，由顶栏菜单按钮打开，遮罩 / Esc 关闭；
 * - 与前台 ClientShell 完全独立：前台侧栏 / 顶栏 / 底部 TabBar 不会出现在管理台。
 */
export default function AdminShell({
  section,
  counts = {},
  user,
  isFetching = false,
  onRefresh,
  onNavigate,
  onExit,
  children,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = usePersistentState(
    'yc88.admin.sidebar.collapsed',
    false,
  )

  // 切换板块时自动收起移动端抽屉
  useEffect(() => {
    setDrawerOpen(false)
  }, [section])

  useEffect(() => {
    if (!drawerOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

  // 桌面端：Ctrl/Cmd+B 展开 / 收起侧栏，与前台侧栏保持一致
  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        setSidebarCollapsed((value) => !value)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setSidebarCollapsed])

  return (
    <div className="adm-shell" data-drawer={drawerOpen ? 'open' : 'closed'}>
      <a className="adm-skip-link" href="#adm-content">
        跳到主要内容
      </a>

      <AdminSidebar
        section={section}
        counts={counts}
        user={user}
        onNavigate={onNavigate}
        onClose={() => setDrawerOpen(false)}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((value) => !value)}
      />

      <button
        type="button"
        className="adm-scrim"
        aria-label="关闭工作台菜单"
        tabIndex={drawerOpen ? 0 : -1}
        onClick={() => setDrawerOpen(false)}
      />

      <div className="adm-main">
        <AdminTopbar
          section={section}
          isFetching={isFetching}
          onRefresh={onRefresh}
          onOpenDrawer={() => setDrawerOpen(true)}
          onExit={onExit}
        />
        <main id="adm-content" className="adm-content" tabIndex={-1}>
          <div className="adm-content-inner">{children}</div>
        </main>
      </div>
    </div>
  )
}
