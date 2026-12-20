import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { shouldRetry } from '../api/client'

/**
 * 全局数据层 Provider：提供统一的 QueryClient（缓存 / 重试 / 重新聚焦刷新策略）。
 *
 * 重试策略：只对网络中断 / 超时 / 5xx / 429 最多重试一次；
 * 4xx（无权限、参数错误等）立即失败，避免无效请求与等待。
 */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: shouldRetry,
      },
      mutations: { retry: 0 },
    },
  })
}

export default function QueryProvider({ children }) {
  const [queryClient] = useState(createQueryClient)
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
