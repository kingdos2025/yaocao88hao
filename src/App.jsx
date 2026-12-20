import QueryProvider from './app/QueryProvider'
import { AuthProvider } from './api/AuthProvider'
import AppShell from './app/AppShell'
import ErrorBoundary from './app/ErrorBoundary'
import LoginSheet from './components/LoginSheet'
import { ToastHost } from './components/kit'

/**
 * 应用根组件：只组合全局 Provider 与全局浮层。
 * 布局与路由在 app/AppShell.jsx，具体页面在 pages/ 与 modules/。
 */
export default function App() {
  return (
    <ErrorBoundary debug={import.meta.env.DEV}>
      <QueryProvider>
        <AuthProvider>
          <AppShell />
          <LoginSheet />
          <ToastHost />
        </AuthProvider>
      </QueryProvider>
    </ErrorBoundary>
  )
}
