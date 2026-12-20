import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { adminApi } from '../../../api/admin'
import { shouldRetry } from '../../../api/client'
import { queryKeys } from '../../../api/queryKeys'

/**
 * 按需加载管理资源列表。
 *
 * @param {string[]} resourceKeys 需要加载的资源 key（应保持引用稳定，例如来自 useMemo 或模块常量）
 * @param {{ enabled?: boolean }} options
 * @returns {{ lists: Record<string, any[]>, states: Record<string, object>, isFetching: boolean }}
 *
 * 每个资源一条独立 query：某个接口失败不会影响其他资源；
 * 同一资源在总览 / 侧栏计数 / 表单关联之间共享 TanStack Query 缓存。
 */
export function useAdminResources(resourceKeys, { enabled = true } = {}) {
  const keys = useMemo(() => [...new Set(resourceKeys)], [resourceKeys])
  const queries = useQueries({
    queries: keys.map((key) => ({
      queryKey: queryKeys.admin.resource(key),
      queryFn: () => adminApi.list(key),
      enabled,
      staleTime: 20_000,
      retry: shouldRetry,
    })),
  })

  const lists = {}
  const states = {}
  keys.forEach((key, index) => {
    states[key] = queries[index]
    lists[key] = Array.isArray(queries[index].data) ? queries[index].data : []
  })

  return {
    lists,
    states,
    keys,
    isFetching: queries.some((query) => query.isFetching),
  }
}
