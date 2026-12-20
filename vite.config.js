import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * 后端域名全部走环境变量：
 *   VITE_API_BASE_URL  前端 API 根地址（绝对域名或 /api 相对路径）
 *   VITE_PROXY_TARGET  开发服务器反代目标（默认 http://127.0.0.1:8000）
 *
 * 相对路径模式（VITE_API_BASE_URL=/api）走 Vite 同源反代，避免跨域 Cookie/CSRF 问题。
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiBase = (env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')
  const proxyTarget = (env.VITE_PROXY_TARGET || 'http://127.0.0.1:8000').replace(/\/+$/, '')

  const proxy = apiBase.startsWith('/')
    ? {
        '/api': { target: proxyTarget, changeOrigin: true },
        '/sanctum': { target: proxyTarget, changeOrigin: true },
      }
    : undefined

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      ...(proxy ? { proxy } : {}),
    },
    preview: {
      ...(proxy ? { proxy } : {}),
    },
    build: {
      chunkSizeWarningLimit: 1500,
    },
  }
})
