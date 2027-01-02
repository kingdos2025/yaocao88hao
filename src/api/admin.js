import { get, post, put, del, itemsOf } from './client'

/**
 * 管理工作台（SillyTavernTool）后端端点映射。
 * 列表统一 per_page=100（后端上限），搜索/筛选在前端完成。
 * 所有 /admin/* 请求在后端由 EnsureAdmin 中间件再次校验管理员角色。
 */
export const ADMIN_ENDPOINTS = {
  providers: {
    list: '/admin/api-providers',
    crud: '/admin/api-providers',
  },
  connections: {
    list: '/admin/api-connections',
    crud: '/admin/api-connections',
    listParams: { model_type: 'chat' },
    createDefaults: { model_type: 'chat' },
  },
  'image-models': {
    list: '/admin/api-connections',
    crud: '/admin/api-connections',
    listParams: { model_type: 'image' },
    createDefaults: { model_type: 'image' },
  },
  'tts-models': {
    list: '/admin/api-connections',
    crud: '/admin/api-connections',
    listParams: { model_type: 'tts' },
    createDefaults: { model_type: 'tts' },
  },
  'billing-records': { list: '/admin/billing-records', crud: null },
  presets: { list: '/admin/presets', crud: '/admin/presets' },
  prompts: { list: '/admin/prompts', crud: '/admin/prompts' },
  plugins: { list: '/admin/plugins', crud: '/admin/plugins' },
  tasks: { list: '/admin/admin-tasks', crud: '/admin/admin-tasks' },
  payments: { list: '/admin/payment-channels', crud: '/admin/payment-channels' },
  tags: { list: '/tags', crud: '/admin/tags' },
  users: { list: '/admin/users', crud: '/admin/users' },
  characters: { list: '/characters', crud: '/characters' },
  worldbooks: { list: '/world-books', crud: '/world-books' },
  audits: { list: '/admin/audit-logs', crud: null },
  tenants: { list: '/auth/tenants', crud: null },
}

function endpointFor(resource, capability) {
  const entry = ADMIN_ENDPOINTS[resource]
  if (!entry || !entry[capability]) {
    const label = { list: '读取', crud: '管理' }[capability] || '操作'
    throw new Error(`该资源不支持${label}：${resource}`)
  }
  return entry
}

function pagedList(path, params = {}) {
  return get(path, { query: { per_page: 100, ...params } }).then(itemsOf)
}

export const adminApi = {
  list(resource, params = {}) {
    const endpoint = endpointFor(resource, 'list')
    return pagedList(endpoint.list, { ...(endpoint.listParams || {}), ...params })
  },

  create(resource, payload) {
    const endpoint = endpointFor(resource, 'crud')
    return post(endpoint.crud, { ...(endpoint.createDefaults || {}), ...payload })
  },

  update(resource, id, payload) {
    return put(`${endpointFor(resource, 'crud').crud}/${id}`, payload)
  },

  remove(resource, id) {
    return del(`${endpointFor(resource, 'crud').crud}/${id}`)
  },

  /* ---- 资源专属动作 ---- */
  testConnection: (id, resourceKey = 'connections') =>
    post(
      resourceKey === 'providers'
        ? `/admin/api-providers/${id}/test`
        : `/admin/api-connections/${id}/test`,
    ),
  togglePlugin: (id) => post(`/admin/plugins/${id}/toggle`),
  sendNotification: (payload) => post('/admin/notifications', payload),
  importCharacter: (payload) => post('/characters/import', payload),
  /** 上传角色卡文件（PNG / JSON，multipart/form-data） */
  importCharacterFile: (file) => {
    const form = new FormData()
    form.append('file', file, file.name)
    // 角色卡可能带内嵌世界书，上传 + 解析 + 入库耗时明显高于普通请求，放宽到 180 秒。
    return post('/characters/import', form, { timeout: 180_000 })
  },
  /** 大体积角色卡紧凑上传（gzip 压缩的卡 JSON + 可选 JPEG 头像） */
  importCharacterCompact: (form) => post('/characters/import', form, { timeout: 180_000 }),
  /**
   * 批量删除角色卡（最多 100 张，后端事务内校验归属并统一删除）。
   * 兼容尚未部署批量路由的旧后端：收到 405 时退回既有单条删除接口，
   * 每批 5 个串行执行，避免对共享主机瞬间发出过多请求。
   */
  batchRemoveCharacters: async (ids) => {
    try {
      return await post('/characters/batch-delete', { ids })
    } catch (err) {
      if (err?.status !== 405) throw err
    }

    const deletedIds = []
    const failed = []
    let firstError = null
    const chunkSize = 5
    for (let offset = 0; offset < ids.length; offset += chunkSize) {
      const chunk = ids.slice(offset, offset + chunkSize)
      const results = await Promise.allSettled(
        chunk.map((id) => del(`/characters/${id}`)),
      )
      results.forEach((result, index) => {
        const id = chunk[index]
        if (result.status === 'fulfilled') {
          deletedIds.push(id)
          return
        }
        if (!firstError) firstError = result.reason
        failed.push({
          id,
          status: result.reason?.status ?? 0,
          message: result.reason?.message || '删除失败',
        })
      })
    }

    if (!deletedIds.length && firstError) throw firstError
    return {
      deleted_ids: deletedIds,
      deleted_count: deletedIds.length,
      failed,
    }
  },
  /** 导入世界书 JSON 文本（SillyTavern / character_book 等格式，后端事务写入书与条目） */
  importWorldBook: (payload) => post('/world-books/import', payload),
  /** 上传封面 / 头像图片（multipart，scope: characters | worldbooks），返回 { url } */
  uploadImage: (file, scope = 'characters') => {
    const form = new FormData()
    form.append('scope', scope)
    form.append('file', file, file.name)
    return post('/admin/uploads/image', form)
  },

  /* ---- 世界书条目 ---- */
  worldBookEntries: (bookId) =>
    get(`/world-books/${bookId}/entries`).then(itemsOf),
  createWorldBookEntry: (bookId, payload) =>
    post(`/world-books/${bookId}/entries`, payload),
  updateWorldBookEntry: (bookId, entryId, payload) =>
    put(`/world-books/${bookId}/entries/${entryId}`, payload),
  removeWorldBookEntry: (bookId, entryId) =>
    del(`/world-books/${bookId}/entries/${entryId}`),

  /* ---- 用户钱包 ---- */
  walletTransactions: (params = {}) =>
    get('/admin/wallet-transactions', { query: { per_page: 100, ...params } }).then(itemsOf),
  adjustWallet: (payload) => post('/wallet/adjust', payload),
  reverseWalletTransaction: (id) => post(`/admin/wallet-transactions/${id}/reverse`, {}),

  /* ---- 对话管理（含软删除回收站，彻底删除会物理清除会话与消息） ---- */
  adminChats: (params = {}) =>
    get('/admin/chats', { query: { per_page: 20, ...params } }),
  adminChat: (id) => get(`/admin/chats/${id}`),
  forceDeleteChat: (id) => del(`/admin/chats/${id}`),

  /* ---- 对话调试器（仅超级管理员；后端 super_admin 中间件二次校验） ---- */
  modelCalls: (params = {}) =>
    get('/admin/debugger/model-calls', { query: { per_page: 30, ...params } }),
  modelCall: (id) => get(`/admin/debugger/model-calls/${id}`),

  /* ---- 生图提示词编译模型来源设置 ---- */
  imagePromptSetting: () => get('/admin/image-prompt-setting'),
  updateImagePromptSetting: (payload) => put('/admin/image-prompt-setting', payload),
}

export default adminApi
