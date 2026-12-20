import { useEffect, useState } from 'react'

/** 管理工作台根路径（各板块挂在 /admin/sillytavern-tool/:section） */
export const ADMIN_BASE = '/admin/sillytavern-tool'

/** 极简 history 路由：只依赖 pushState / popstate，无第三方依赖 */
export function navigate(to, { replace = false } = {}) {
  if (!to) return
  if (replace) window.history.replaceState(null, '', to)
  else window.history.pushState(null, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function useLocation() {
  const [location, setLocation] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }))

  useEffect(() => {
    const onChange = () => {
      setLocation({ pathname: window.location.pathname, search: window.location.search })
    }
    window.addEventListener('popstate', onChange)
    return () => window.removeEventListener('popstate', onChange)
  }, [])

  return location
}

/**
 * 路由元数据：页面键 → 标题 / 侧栏高亮 / 游客权限。
 * 新增页面时先在这里登记，再在 matchRoute 与 PAGE_COMPONENTS 中挂载组件。
 */
export const ROUTE_META = {
  explore: { navKey: 'home', title: '药草88号', guest: true },
  search: { navKey: 'home', title: '搜索 · 药草88号', guest: true },
  chatHistory: { navKey: 'recent', title: '最近对话 · 药草88号' },
  chatRoom: { navKey: 'recent', title: '对话 · 药草88号' },
  studio: { navKey: 'roles', title: '工作室 · 药草88号' },
  studioEditor: { navKey: 'roles', title: '工作室 · 药草88号' },
  profile: { navKey: '', title: '我的 · 药草88号' },
  leaderboard: { navKey: 'rank', title: '排行榜 · 药草88号' },
  membership: { navKey: 'vip', title: '会员中心 · 药草88号' },
  tasks: { navKey: 'tasks', title: '任务中心 · 药草88号' },
  achievements: { navKey: 'achievements', title: '解锁成就 · 药草88号' },
  ambassador: { navKey: 'ambassador', title: '大使中心 · 药草88号' },
  settings: { navKey: 'settings', title: '设置 · 药草88号' },
  sttAdmin: { navKey: 'stt', title: 'SillyTavernTool · 工作台', admin: true },
  notFound: { navKey: '', title: '页面不存在 · 药草88号' },
}

/** 每个页面对应的侧栏高亮项（由 ROUTE_META 派生，保持向后兼容） */
export const routeNavKey = Object.fromEntries(
  Object.entries(ROUTE_META).map(([page, meta]) => [page, meta.navKey]),
)

const ADMIN_ROUTE_RE = /^\/admin\/sillytavern-tool(?:\/([^/]+))?$/

/** 路由表：path → { page, param? } */
export function matchRoute(pathname) {
  const path = String(pathname || '/').replace(/\/+$/, '') || '/'
  if (path === '/') return { page: 'explore' }
  if (path === '/search') return { page: 'search' }
  if (path === '/chat') return { page: 'chatHistory' }
  const chatMatch = path.match(/^\/chat\/([^/]+)$/)
  if (chatMatch) return { page: 'chatRoom', param: chatMatch[1] }
  if (path === '/studio/list') return { page: 'studio' }
  if (path === '/studio/create') return { page: 'studioEditor' }
  if (path === '/profile') return { page: 'profile' }
  if (path === '/profile/leaderboard') return { page: 'leaderboard' }
  if (path === '/profile/membership') return { page: 'membership' }
  if (path === '/profile/tasks') return { page: 'tasks' }
  if (path === '/achievements') return { page: 'achievements' }
  if (path === '/profile/ambassador') return { page: 'ambassador' }
  if (path === '/profile/settings') return { page: 'settings' }
  const adminMatch = path.match(ADMIN_ROUTE_RE)
  if (adminMatch) {
    // 板块合法性由管理工作台根据自身导航表校验，未知名将渲染 404。
    return { page: 'sttAdmin', param: adminMatch[1] ? decodeURIComponent(adminMatch[1]) : '' }
  }
  return { page: 'notFound' }
}

/** 是否为游客可访问的路由 */
export function isGuestRoute(route) {
  return Boolean(route && ROUTE_META[route.page]?.guest)
}

/** 生成管理工作台板块路径 */
export function adminSectionPath(section) {
  return section && section !== 'overview' ? `${ADMIN_BASE}/${section}` : ADMIN_BASE
}
