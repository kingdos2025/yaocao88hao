import { useEffect } from 'react'
import { Loader2, ShieldAlert } from 'lucide-react'
import { useAuth } from '../../api/AuthProvider'
import { adminSectionPath, navigate, useLocation } from '../../router'
import { isAdminUser, isSuperAdminUser } from './access'
import {
  ADMIN_SECTION_MAP,
  resolveAdminSection,
  shouldCanonicalizeLegacyTab,
} from './schema'
import SillyTavernToolPage from './SillyTavernToolPage'
import './sillytavern-tool.css'
import './admin-workbench.css'

/**
 * 管理工作台入口 Gate：
 * - 未登录 / 非管理员：渲染 404，不暴露任何管理功能（真正的数据隔离由后端 EnsureAdmin 保证）；
 * - 管理员：解析 /admin/sillytavern-tool/:section，旧版 ?tab= 链接自动规范化并跳转；
 * - 工作台拥有独立布局壳（AdminShell），不渲染前台客户端的侧栏 / 顶栏 / 底部导航。
 */
export default function SillyTavernToolGate({ section: sectionParam = '' }) {
  const { user, loading, isAuthenticated } = useAuth()
  const location = useLocation()

  const isAdmin = isAuthenticated && isAdminUser(user)
  const resolvedSection = isAdmin ? resolveAdminSection(sectionParam, location.search) : null
  // 超管专属板块：普通管理员直接访问也按 404 处理，不暴露任何入口（后端另有 super_admin 鉴权）。
  const section =
    resolvedSection &&
    (!ADMIN_SECTION_MAP[resolvedSection]?.superAdminOnly || isSuperAdminUser(user))
      ? resolvedSection
      : null
  const legacyTabLink = shouldCanonicalizeLegacyTab(sectionParam, location.search)

  // 旧版 /admin/sillytavern-tool?tab=xxx → /admin/sillytavern-tool/xxx
  useEffect(() => {
    if (loading || !isAdmin || !legacyTabLink || !section) return
    navigate(adminSectionPath(section), { replace: true })
  }, [loading, isAdmin, legacyTabLink, section])

  // 页面标题随板块变化；无权限 / 未知板块统一显示 404 标题
  useEffect(() => {
    if (loading) return
    const meta = isAdmin && section ? ADMIN_SECTION_MAP[section] : null
    document.title = meta ? `${meta.label} · SillyTavernTool` : '页面不存在 · 药草88号'
  }, [loading, isAdmin, section])

  if (loading) {
    return (
      <div className="stt-gate" role="status">
        <Loader2 size={22} className="stt-spin" />
        <p>正在验证管理员身份…</p>
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="stt-notfound">
        <div className="stt-notfound-card">
          <span className="stt-notfound-code">404</span>
          <h1>页面不存在</h1>
          <p>你访问的页面不存在，或已经被移除。</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
            回到首页
          </button>
        </div>
      </div>
    )
  }

  if (!section) {
    return (
      <div className="stt-notfound">
        <div className="stt-notfound-card">
          <span className="stt-notfound-badge">
            <ShieldAlert size={14} />
            管理工作台
          </span>
          <span className="stt-notfound-code">404</span>
          <h1>板块不存在</h1>
          <p>这个管理板块不存在或已被移除，请从工作台菜单重新进入。</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate(adminSectionPath('overview'))}
          >
            回到工作台总览
          </button>
        </div>
      </div>
    )
  }

  return <SillyTavernToolPage key={section} user={user} section={section} />
}
