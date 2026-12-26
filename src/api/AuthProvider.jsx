import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authApi } from './endpoints'
import { clearToken, getToken, setToken } from './client'
import { mapUser } from './mappers'

const AuthContext = createContext(null)

/**
 * 登录态：从 localStorage token 恢复 → 调 /auth/me 校验。
 * 未登录时不影响浏览（角色展示等公开数据仍使用本地兜底）。
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setTokenState] = useState(() => getToken())
  const [loading, setLoading] = useState(Boolean(getToken()))
  const [error, setError] = useState(null)

  const refresh = useCallback(async (signal) => {
    if (!getToken()) {
      setUser(null)
      setLoading(false)
      return null
    }
    setLoading(true)
    try {
      const data = await authApi.me(signal ? { signal } : undefined)
      const mapped = mapUser(data)
      setUser(mapped)
      setError(null)
      return mapped
    } catch (err) {
      if (err?.name === 'AbortError') return null
      if (err?.status === 401) {
        clearToken()
        setTokenState('')
        setUser(null)
      }
      setError(err)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    refresh(controller.signal)
    const onAuth = (event) => {
      const next = event.detail?.token || ''
      setTokenState(next)
      if (next) refresh()
      else setUser(null)
    }
    window.addEventListener('yc88:auth', onAuth)
    return () => {
      controller.abort()
      window.removeEventListener('yc88:auth', onAuth)
    }
  }, [refresh])

  const login = useCallback(async (email, password) => {
    setError(null)
    const data = await authApi.login(email, password)
    if (data?.token) {
      setToken(data.token)
      setTokenState(data.token)
    }
    const mapped = mapUser(data?.user)
    setUser(mapped)
    return mapped
  }, [])

  const register = useCallback(async (payload) => {
    setError(null)
    const data = await authApi.register(payload)
    if (data?.token) {
      setToken(data.token)
      setTokenState(data.token)
    }
    const mapped = mapUser(data?.user)
    setUser(mapped)
    return mapped
  }, [])

  const sendRegisterCode = useCallback(async (email) => {
    setError(null)
    return authApi.sendRegisterCode(email)
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      /* 无网络也要让前端退出 */
    }
    clearToken()
    setTokenState('')
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      loading,
      error,
      login,
      register,
      sendRegisterCode,
      logout,
      refresh,
    }),
    [user, token, loading, error, login, register, sendRegisterCode, logout, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 必须在 <AuthProvider> 内使用')
  return ctx
}
