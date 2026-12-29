import { get, post, put, patch, del, itemsOf, streamRequest } from './client'

/**
 * 角色列表分页结果归一化。
 * 后端当前把 paginator 直接包在 data 中（JSON 序列化后是数组，无 meta / Link），
 * 这里兼容数组响应与带 meta 的标准 paginator，统一输出 nextPage 供无限滚动使用。
 */
function charactersPageOf(result, page, perPage) {
  if (Array.isArray(result)) {
    const hasMore = result.length >= perPage
    return {
      items: result,
      page,
      perPage,
      hasMore,
      nextPage: hasMore ? page + 1 : null,
    }
  }
  const items = Array.isArray(result?.data) ? result.data : []
  const meta = result?.meta || {}
  const current = Number(meta.current_page ?? page) || page
  const last = Number(meta.last_page ?? 0)
  const hasMore = last > 0 ? current < last : items.length >= perPage
  return {
    items,
    page: current,
    perPage,
    hasMore,
    nextPage: hasMore ? current + 1 : null,
  }
}

/* --------------------------- 认证 --------------------------- */
export const authApi = {
  login: (email, password) =>
    post('/auth/login', { email, password }, { auth: false }),
  /** 发送邮箱注册验证码（6 位数字，10 分钟有效；同邮箱 60 秒内不可重发） */
  sendRegisterCode: (email) =>
    post('/auth/register/code', { email }, { auth: false, timeout: 40_000 }),
  register: (payload) => post('/auth/register', payload, { auth: false }),
  logout: () => post('/auth/logout'),
  me: (options) => get('/auth/me', options),
  tenants: () => get('/auth/tenants'),
}

/* --------------------------- 公开只读（游客） --------------------------- */
/**
 * 未登录也能访问的只读接口：首页预览角色列表 / 详情 / 标签。
 * 后端只返回 status=published 且 visibility=public 的角色，
 * 且已裁剪掉 system_prompt 等创作者私有设定。
 */
export const publicApi = {
  characters: (params = {}) =>
    get('/public/characters', { query: { per_page: 24, ...params } }).then(itemsOf),
  charactersPage: (params = {}) => {
    const page = Math.max(1, Number(params.page) || 1)
    const perPage = Math.max(1, Number(params.per_page) || 24)
    return get('/public/characters', { query: { per_page: perPage, ...params, page } })
      .then((result) => charactersPageOf(result, page, perPage))
  },
  character: (id) => get(`/public/characters/${id}`),
  tags: () => get('/public/tags'),
}

/* --------------------------- 角色 --------------------------- */
export const charactersApi = {
  list: (params = {}) =>
    get('/characters', { query: { per_page: 100, status: 'published', ...params } }).then(itemsOf),
  listPage: (params = {}) => {
    const page = Math.max(1, Number(params.page) || 1)
    const perPage = Math.max(1, Number(params.per_page) || 24)
    return get('/characters', { query: { per_page: perPage, status: 'published', ...params, page } })
      .then((result) => charactersPageOf(result, page, perPage))
  },
  get: (id) => get(`/characters/${id}`),
  tags: () => get('/tags'),
  create: (payload) => post('/characters', payload),
  update: (id, payload) => put(`/characters/${id}`, payload),
  remove: (id) => del(`/characters/${id}`),
  publish: (id) => post(`/characters/${id}/publish`),
  unpublish: (id) => post(`/characters/${id}/unpublish`),
  /** 普通登录用户上传角色封面 / 头像素材（multipart/form-data） */
  uploadCover: (file) => {
    const form = new FormData()
    form.append('file', file)
    form.append('scope', 'characters')
    return post('/uploads/image', form)
  },
}

/* --------------------------- 会话 / 消息 --------------------------- */
export const chatsApi = {
  list: (params = {}) =>
    get('/chats', { query: { per_page: 100, ...params } }).then(itemsOf),
  create: (payload) => post('/chats', payload),
  get: (id) => get(`/chats/${id}`),
  /** 用户可用对话模型 / 预设 / 世界书 / 我的人设 */
  options: () => get('/chat/options'),
  /** 保存会话设置 */
  update: (id, payload) => patch(`/chats/${id}`, payload),
  remove: (id) => del(`/chats/${id}`),
  messages: (id, params = {}) =>
    get(`/chats/${id}/messages`, { query: { per_page: 200, ...params } }).then(itemsOf),
  /**
   * 发送消息（SSE）。payload: { content, model?, temperature? }
   * handlers: { signal, onEvent }
   */
  send: (id, payload, handlers = {}) =>
    streamRequest(`/chats/${id}/messages`, payload, handlers),
  regenerate: (id, payload, handlers = {}) =>
    streamRequest(`/chats/${id}/regenerate`, payload, handlers),
  withdrawLast: (id) => del(`/chats/${id}/messages/last`),
  stop: (id) => post(`/chats/${id}/stop`),
  /** 针对单条角色回复的 AI 创作（翻译 / 图片 / 语音） */
  translateMessage: (chatId, messageId, payload = {}) =>
    post(`/chats/${chatId}/messages/${messageId}/translate`, payload, { timeout: 90_000 }),
  generateMessageImage: (chatId, messageId, payload = {}) =>
    post(`/chats/${chatId}/messages/${messageId}/image`, payload, { timeout: 240_000 }),
  /** 编译生图提示词（按对话模型 token 计费） */
  compileMessageImagePrompt: (chatId, messageId, payload = {}) =>
    post(`/chats/${chatId}/messages/${messageId}/image/prompt`, payload, { timeout: 90_000 }),
  generateMessageVoice: (chatId, messageId, payload = {}) =>
    post(`/chats/${chatId}/messages/${messageId}/voice`, payload, { timeout: 90_000 }),
}

/* --------------------------- 任务 --------------------------- */
export const tasksApi = {
  list: () => get('/tasks').then(itemsOf),
  progress: (id) => get(`/tasks/${id}/progress`),
  claim: (id) => post(`/tasks/${id}/claim`),
  /** 每日签到：把 sign_in 类任务推进到可领取 */
  signIn: () => post('/tasks/sign-in'),
}

/* --------------------------- 会员 / 钱包 / 订单 --------------------------- */
export const membershipApi = {
  plans: () => get('/membership-plans', { query: { per_page: 100 } }).then(itemsOf),
  orders: () => get('/orders', { query: { per_page: 100 } }).then(itemsOf),
  createOrder: (payload) => post('/orders', payload),
}

export const ordersApi = {
  list: () => get('/orders', { query: { per_page: 100 } }).then(itemsOf),
  show: (id) => get(`/orders/${id}`),
  create: (planId, channelId) =>
    post('/orders', {
      plan_id: planId,
      ...(channelId ? { payment_channel_id: channelId } : {}),
    }),
  /** 提交 USDT 交易哈希，后端向 TRON 链上校验并决定 pending / paid */
  submitTx: (id, txid) => post(`/orders/${id}/submit-tx`, { txid }, { timeout: 40_000 }),
  cancel: (id) => post(`/orders/${id}/cancel`),
  /** 当前可用的充值渠道（只含公开信息，不暴露密钥） */
  paymentOptions: () => get('/payment-options'),
}

export const walletApi = {
  show: () => get('/wallet'),
  transactions: (params = {}) =>
    get('/wallet/transactions', { query: { per_page: 50, ...params } }).then(itemsOf),
}

/* --------------------------- 社区 --------------------------- */
export const communityApi = {
  leaderboard: () => get('/leaderboard').then(itemsOf),
  authors: () => get('/authors').then(itemsOf),
  follow: (userId) => post(`/follows/${userId}`),
  unfollow: (userId) => del(`/follows/${userId}`),
  favorite: (characterId) => post(`/favorites/${characterId}`),
  unfavorite: (characterId) => del(`/favorites/${characterId}`),
  notifications: (params = {}) =>
    get('/notifications', { query: { ...params } }).then(itemsOf),
  markRead: (id) => put(`/notifications/${id}/read`, {}),
}

/* --------------------------- 世界书 / 管理 --------------------------- */
export const worldBookApi = {
  list: () => get('/world-books', { query: { per_page: 100 } }).then(itemsOf),
  entries: (id) => get(`/world-books/${id}/entries`).then(itemsOf),
}

/* --------------------------- 多模态生成（AI 绘图 / 语音合成） --------------------------- */
export const mediaApi = {
  options: () => get('/media/options'),
  images: () => get('/images').then(itemsOf),
  /** payload: { prompt, model, aspect_ratio, n, prompt_optimizer } —— 同步调用，约 15~40s */
  generateImage: (payload) => post('/images/generate', payload, { timeout: 240_000 }),
  voices: () => get('/voices').then(itemsOf),
  /** payload: { text, voice_id, model, speed, volume, pitch, format } */
  generateVoice: (payload) => post('/voices/generate', payload, { timeout: 90_000 }),
}

/* --------------------------- AI 创作工作台 --------------------------- */
export const outfitsApi = {
  list: (query = {}) => get('/outfits', { query }),
  create: (payload) => post('/outfits', payload),
  update: (id, payload) => put(`/outfits/${id}`, payload),
  remove: (id) => del(`/outfits/${id}`),
}

export const chatOutfitApi = {
  get: (chatId) => get(`/chats/${chatId}/outfit`),
  update: (chatId, payload) => put(`/chats/${chatId}/outfit`, payload),
}

export const creativeApi = {
  listByMessage: (messageId) =>
    get('/creative-runs', { query: { message_id: messageId } }),
  create: (chatId, messageId, payload) =>
    post(`/chats/${chatId}/messages/${messageId}/creative-runs`, payload),
  show: (runId) => get(`/creative-runs/${runId}`),
  generate: (runId, itemIds = null) =>
    post(`/creative-runs/${runId}/generate`, itemIds?.length ? { item_ids: itemIds } : {}),
  updateItem: (itemId, payload) => patch(`/creative-items/${itemId}`, payload),
  cancel: (runId) => post(`/creative-runs/${runId}/cancel`, {}),
  voiceBinding: (characterId) => get(`/characters/${characterId}/voice`),
  updateVoiceBinding: (characterId, payload) =>
    put(`/characters/${characterId}/voice`, payload),
}

/* --------------------------- 大使中心 / 偏好设置 --------------------------- */
export const ambassadorApi = {
  stats: () => get('/ambassador/stats'),
}

export const preferencesApi = {
  get: () => get('/preferences'),
  update: (patch) => put('/preferences', patch),
}

/* --------------------------- 解锁成就（图片 / 语音时间线） --------------------------- */
export const achievementsApi = {
  list: (params = {}) => get('/achievements', { query: params }),
}

export default {
  authApi,
  publicApi,
  charactersApi,
  chatsApi,
  tasksApi,
  membershipApi,
  ordersApi,
  walletApi,
  communityApi,
  worldBookApi,
  mediaApi,
  achievementsApi,
  ambassadorApi,
  preferencesApi,
}
