import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { shouldRetry } from '../../../api/client'
import { pagedAdminApi } from '../apiPaged'

/**
 * 左侧菜单真实总数：对每个资源用 per_page=1 的分页查询读取 meta.total，
 * 不再受列表每页 50 条 / 旧接口 limit 100 的影响。
 */
export function useAdminCounts(resourceKeys, { enabled = true } = {}) {
  const keys = useMemo(() => [...new Set(resourceKeys)], [resourceKeys])
  const queries = useQueries({
    queries: keys.map((key) => ({
      queryKey: ['admin', key, 'count'],
      queryFn: async () => {
        if (key === 'chats') return pagedAdminApi.chatsTotal()
        const page = await pagedAdminApi.listPage(key, { page: 1, per_page: 1 })
        return page.total
      },
      enabled,
      staleTime: 20_000,
      retry: shouldRetry,
    })),
  })
  const counts = {}
  keys.forEach((key, index) => {
    if (queries[index]?.data !== undefined) counts[key] = queries[index].data
  })
  return {
    counts,
    isFetching: queries.some((query) => query.isFetching),
    states: Object.fromEntries(keys.map((key, index) => [key, queries[index]])),
  }
}
