import { getWithMeta, itemsOf } from '../../api/client'
import { ADMIN_ENDPOINTS } from '../../api/admin'

const LIST_OVERRIDES = {
  // /tags 是给前台角色筛选用的旧接口（固定 limit），管理台走独立的分页端点
  tags: { list: '/admin/tags' },
}

/** 后端 success(data, ..., meta) → { items, total, page, lastPage, perPage } */
export function normalizeAdminPage(result) {
  const items = itemsOf(result)
  const meta = result?.meta || {}
  const data = result?.data
  return {
    items,
    total: Number(meta.total ?? data?.total ?? items.length) || 0,
    page: Number(meta.current_page ?? data?.page ?? 1) || 1,
    lastPage: Math.max(1, Number(meta.last_page ?? data?.last_page ?? 1) || 1),
    perPage: Number(meta.per_page ?? data?.per_page ?? items.length) || 0,
  }
}

export const pagedAdminApi = {
  async listPage(resource, params = {}) {
    const endpoint = LIST_OVERRIDES[resource] || ADMIN_ENDPOINTS[resource]
    if (!endpoint?.list) throw new Error(`该资源不支持分页列表：${resource}`)
    const result = await getWithMeta(endpoint.list, {
      query: { per_page: 50, ...(endpoint.listParams || {}), ...params },
    })
    return normalizeAdminPage(result)
  },

  async worldBookEntriesPage(bookId, params = {}) {
    const result = await getWithMeta(`/world-books/${bookId}/entries`, {
      query: { per_page: 50, ...params },
    })
    return normalizeAdminPage(result)
  },

  /** 导出世界书需要完整条目：逐页拉取全部（每页100） */
  async worldBookEntriesAll(bookId) {
    const all = []
    let page = 1
    let lastPage = 1
    do {
      const result = await getWithMeta(`/world-books/${bookId}/entries`, {
        query: { page, per_page: 100 },
      })
      const normalized = normalizeAdminPage(result)
      all.push(...normalized.items)
      lastPage = normalized.lastPage
      if (!normalized.items.length) break
      page += 1
    } while (page <= lastPage && page <= 100)
    return all
  },

  async walletTransactionsPage(params = {}) {
    const result = await getWithMeta('/admin/wallet-transactions', {
      query: { per_page: 50, ...params },
    })
    return normalizeAdminPage(result)
  },

  async chatsTotal(params = {}) {
    const result = await getWithMeta('/admin/chats', {
      query: { per_page: 1, page: 1, trashed: 'with', ...params },
    })
    return Number(result?.data?.total ?? 0) || 0
  },
}
