import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../api/AuthProvider'
import { AuthGate, openLogin } from '../components/LoginSheet'
import { matchRoute, navigate, useLocation, isGuestRoute } from '../router'
import SillyTavernToolGate from '../modules/SillyTavernTool'
import ClientShell from './ClientShell'

/**
 * 应用外壳：负责登录态校验、游客访问守卫、登录后回跳与按路由选择布局壳。
 * - 前台路由 → ClientShell（客户端侧栏 / 顶栏 / 底部导航）
 * - 管理路由 → SillyTavernToolGate（独立管理工作台壳，仅管理员可见）
 */
export default function AppShell() {
  const location = useLocation()
  const route = useMemo(() => matchRoute(location.pathname), [location.pathname])
  const { isAuthenticated, loading: authLoading, token, user, refresh, logout, error: authError } = useAuth()
  // 游客点击受限入口时记住目标路径，登录成功后自动跳过去
  const [pendingTarget, setPendingTarget] = useState(null)

  const isGuestAllowed = isGuestRoute(route)

  // 登录成功后自动跳到游客点击前想去的地方
  useEffect(() => {
    if (!isAuthenticated || !pendingTarget) return
    setPendingTarget(null)
    navigate(pendingTarget)
  }, [isAuthenticated, pendingTarget])

  // 游客直接输入受限页面 URL 时：弹登录框并退回首页，保证「游客可以逛」的主路径。
  // 判断「是否游客」看有没有登录凭据（token），而不是 user 是否已就绪，
  // 否则已登录用户刷新管理台会被误判成游客。
  const hasCredential = Boolean(token)
  const lastRedirectRef = useRef('')
  useEffect(() => {
    if (isGuestAllowed || !hasCredential) lastRedirectRef.current = ''
    if (authLoading || hasCredential || isGuestAllowed) return
    const target = `${window.location.pathname}${window.location.search}`
    if (lastRedirectRef.current === target) return
    lastRedirectRef.current = target
    setPendingTarget(target)
    openLogin()
    navigate('/', { replace: true })
  }, [authLoading, hasCredential, isGuestAllowed, location.pathname, location.search])

  // 校验登录态期间显示门禁，不渲染任何业务数据
  if (authLoading && !user) return <AuthGate loading />
  // 有 token 但 /auth/me 失败（网络 / 5xx）：给出明确的重试或重新登录入口，避免白屏
  if (hasCredential && !user && !authLoading) {
    return (
      <div className="auth-gate">
        <div className="auth-gate-card">
          <span className="auth-gate-logo">药</span>
          <h1 className="auth-gate-title">登录状态校验失败</h1>
          <p className="auth-gate-desc">
            {authError?.message || '暂时无法连接服务器，无法确认登录状态。你的登录凭据仍然保留，可以重试。'}
          </p>
          <div className="auth-gate-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={() => refresh?.()}>
              重试连接
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={async () => {
                await logout?.()
                openLogin('login')
              }}
            >
              重新登录
            </button>
          </div>
        </div>
      </div>
    )
  }
  // 游客访问受限页面：上面的 effect 会在同一帧内退回首页并弹登录框
  if (!isAuthenticated && !isGuestAllowed) return null

  // 管理路由：不渲染前台侧栏 / 顶栏 / 底部 TabBar，改由管理工作台自己的菜单承载
  if (route.page === 'sttAdmin') {
    return <SillyTavernToolGate section={route.param} />
  }

  return <ClientShell route={route} onPendingTarget={setPendingTarget} />
}
