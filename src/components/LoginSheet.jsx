import { useEffect, useState } from 'react'
import { X, LogIn, UserPlus, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../api/AuthProvider'
import { toast } from './kit'
import { API_BASE_URL } from '../config'

/**
 * 全局打开登录面板：openLogin() 或 openLogin('register')。
 *
 * 登录面板与业务页面是兄弟组件，首次渲染时 AppShell 的 effect 可能早于
 * LoginSheet 的监听挂载。这里用一个 pending 标记兜底：事件发出时若还没有
 * 任何监听者，就把请求记下来，等 LoginSheet 挂载后补上。
 */
const NO_PENDING = Symbol('no-pending-login')
let pendingLoginMode = NO_PENDING

export function openLogin(mode) {
  const event = new CustomEvent('yc88:login', { detail: { mode } })
  if ((window.__yc88LoginListenerCount || 0) > 0) {
    window.dispatchEvent(event)
    return
  }
  // 还没有监听者（LoginSheet 未挂载）：记下来等挂载后补发
  pendingLoginMode = mode ?? 'login'
  window.dispatchEvent(event)
}

/** LoginSheet 挂载时调用：若有挂载前积压的打开请求，立刻补上 */
export function flushPendingLogin() {
  if (pendingLoginMode === NO_PENDING) return
  const mode = pendingLoginMode
  pendingLoginMode = NO_PENDING
  window.dispatchEvent(new CustomEvent('yc88:login', { detail: { mode } }))
}

/**
 * 未登录门禁：所有业务数据都来自后端，未登录时不展示任何本地占位内容。
 */
export function AuthGate({ loading = false }) {
  if (loading) {
    return (
      <div className="auth-gate" role="status" aria-live="polite">
        <div className="auth-gate-card">
          <span className="auth-gate-logo">药</span>
          <p className="auth-gate-title">正在连接服务器…</p>
          <p className="auth-gate-desc">正在校验登录状态</p>
        </div>
      </div>
    )
  }
  return (
    <div className="auth-gate">
      <div className="auth-gate-card">
        <span className="auth-gate-logo">药</span>
        <h1 className="auth-gate-title">登录药草88号</h1>
        <p className="auth-gate-desc">
          角色、对话、任务与钱包数据全部来自后端数据库，请先登录账号。
        </p>
        <div className="auth-gate-actions">
          <button type="button" className="btn btn-primary btn-block" onClick={() => openLogin('login')}>
            <LogIn size={15} /> 登录
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => openLogin('register')}>
            <UserPlus size={15} /> 注册新账号
          </button>
        </div>
      </div>
    </div>
  )
}

export default function LoginSheet() {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [code, setCode] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [busy, setBusy] = useState(false)
  const [codeBusy, setCodeBusy] = useState(false)
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [cooldownEmail, setCooldownEmail] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [error, setError] = useState('')
  const { login, register, sendRegisterCode, isAuthenticated, user } = useAuth()

  const normalizedEmail = email.trim().toLowerCase()
  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  const cooldownRemaining =
    cooldownEmail === normalizedEmail && cooldownUntil > nowMs
      ? Math.ceil((cooldownUntil - nowMs) / 1000)
      : 0

  useEffect(() => {
    const show = (event) => {
      if (event?.detail?.mode) setMode(event.detail.mode)
      setError('')
      setOpen(true)
    }
    window.__yc88LoginListenerCount = (window.__yc88LoginListenerCount || 0) + 1
    window.addEventListener('yc88:login', show)
    // 挂载前积压的打开请求（首次渲染时业务页已发起 openLogin）
    flushPendingLogin()
    return () => {
      window.__yc88LoginListenerCount = Math.max(0, (window.__yc88LoginListenerCount || 1) - 1)
      window.removeEventListener('yc88:login', show)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // 重发倒计时：以绝对时间计算，切换标签页回来也不会漂移
  useEffect(() => {
    if (!cooldownUntil) return undefined
    const tick = () => {
      const now = Date.now()
      setNowMs(now)
      if (now >= cooldownUntil) clearInterval(timer)
    }
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [cooldownUntil])

  const sendCode = async () => {
    if (codeBusy || busy || cooldownRemaining > 0) return
    const target = normalizedEmail
    if (!emailLooksValid) {
      setError('请输入正确的邮箱地址')
      return
    }
    setError('')
    setCodeBusy(true)
    try {
      const result = await sendRegisterCode(target)
      const resendAfter = Math.max(1, Number(result?.resend_after) || 60)
      const now = Date.now()
      setNowMs(now)
      setCooldownEmail(target)
      setCooldownUntil(now + resendAfter * 1000)
      setSentTo(target)
      toast('验证码已发送，请查收邮箱')
    } catch (err) {
      setError(err?.message || '验证码发送失败，请稍后重试')
      const retryAfter = Number(err?.data?.retry_after)
      if (err?.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0) {
        const now = Date.now()
        setNowMs(now)
        setCooldownEmail(target)
        setCooldownUntil(now + Math.ceil(retryAfter) * 1000)
      }
    } finally {
      setCodeBusy(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setError('')
    if (mode === 'register' && !/^\d{6}$/.test(code)) {
      setError('请输入 6 位邮箱验证码')
      return
    }
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(email.trim(), password)
        toast('登录成功，已连接后端')
      } else {
        await register({
          name: name.trim(),
          email: email.trim(),
          password,
          password_confirmation: password,
          code,
          ...(inviteCode.trim() ? { invite_code: inviteCode.trim() } : {}),
        })
        toast('注册成功，已连接后端')
      }
      setOpen(false)
      setPassword('')
      setCode('')
      setSentTo('')
      setCooldownUntil(0)
      setCooldownEmail('')
    } catch (err) {
      setError(err?.message || '操作失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  return (
    <div className="login-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="login-card" role="dialog" aria-modal="true" aria-label="登录">
        <button type="button" className="login-close" onClick={() => setOpen(false)} aria-label="关闭">
          <X size={18} />
        </button>

        <div className="login-brand">
          <span className="login-logo">药</span>
          <div>
            <h2>{mode === 'login' ? '连接账号' : '创建账号'}</h2>
            <p>登录后可同步会话、任务与会员数据</p>
          </div>
        </div>

        <div className="seg login-mode">
          <button type="button" className={`seg-btn${mode === 'login' ? ' is-active' : ''}`} onClick={() => { setMode('login'); setError('') }}>
            <LogIn size={13} /> 登录
          </button>
          <button type="button" className={`seg-btn${mode === 'register' ? ' is-active' : ''}`} onClick={() => { setMode('register'); setError('') }}>
            <UserPlus size={13} /> 注册
          </button>
        </div>

        <form onSubmit={submit} className="login-form">
          {mode === 'register' && (
            <label>
              <span>昵称</span>
              <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="你的昵称" />
            </label>
          )}
          <label>
            <span>邮箱</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="name@example.com" autoComplete="email" />
          </label>
          {mode === 'register' && (
            <div className="login-code-field">
              <label htmlFor="yc88-register-code">邮箱验证码</label>
              <div className="login-code-row">
                <input
                  id="yc88-register-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  placeholder="6 位数字验证码"
                  autoComplete="one-time-code"
                />
                <button
                  type="button"
                  className="login-code-btn"
                  onClick={sendCode}
                  disabled={codeBusy || busy || cooldownRemaining > 0}
                >
                  {codeBusy
                    ? '发送中…'
                    : cooldownRemaining > 0
                      ? `${cooldownRemaining}s 后重发`
                      : normalizedEmail && sentTo === normalizedEmail
                        ? '重新获取'
                        : '获取验证码'}
                </button>
              </div>
              {sentTo === normalizedEmail && normalizedEmail ? (
                <p className="login-code-hint is-sent" role="status">验证码已发送至 {normalizedEmail}，10 分钟内有效</p>
              ) : (
                <p className="login-code-hint">需先获取邮箱验证码，6 位数字，10 分钟内有效</p>
              )}
            </div>
          )}
          <label>
            <span>密码</span>
            <span className="login-pwd">
              <input type={showPwd ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder="至少 8 位" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
              <button type="button" onClick={() => setShowPwd((v) => !v)} aria-label={showPwd ? '隐藏密码' : '显示密码'}>
                {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </span>
          </label>
          {mode === 'register' && (
            <label>
              <span>邀请码（可选）</span>
              <input value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} placeholder="有邀请码可填写" />
            </label>
          )}

          {error ? <p className="login-error" role="alert">{error}</p> : null}

          <button type="submit" className="btn btn-primary btn-block login-submit" disabled={busy}>
            {busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并登录'}
          </button>
        </form>

        {isAuthenticated && user ? (
          <p className="login-foot">当前已登录：{user.name}</p>
        ) : (
          <p className="login-foot" title={API_BASE_URL}>
            使用邮箱密码登录；注册需填写邮箱验证码，验证通过后即可创建账号。
          </p>
        )}
      </div>
    </div>
  )
}
