import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { shouldRetry } from '../../../api/client'
import { pagedAdminApi } from '../apiPaged'

/** 管理台通用分页列表查询（默认 50 条/页，分页/搜索/筛选交给后端） */
export function useAdminPagedList(
  resourceKey,
  { page = 1, perPage = 50, search = '', filters = {}, enabled = true } = {},
) {
  const keyword = search.trim()
  const params = {
    page,
    per_page: perPage,
    ...filters,
    ...(keyword ? { search: keyword } : {}),
  }
  const query = useQuery({
    queryKey: ['admin', resourceKey, 'page', params],
    queryFn: () => pagedAdminApi.listPage(resourceKey, params),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
    retry: shouldRetry,
    enabled,
  })
  const data = query.data
  return {
    query,
    items: Array.isArray(data?.items) ? data.items : [],
    total: Number(data?.total ?? 0),
    lastPage: Math.max(1, Number(data?.lastPage ?? 1)),
    perPage: Number(data?.perPage ?? perPage),
    params,
  }
}
