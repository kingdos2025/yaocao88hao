/**
 * 全局 Query Key 工厂。
 *
 * 约定：
 * - 所有 useQuery / invalidateQueries 都通过这里生成 key，避免散落的魔法字符串；
 * - 管理台数据统一挂在 ['admin', ...] 前缀下，与前台缓存隔离；
 * - 失效时可以按前缀批量失效（如 invalidateAdmin(queryClient)）。
 */
export const queryKeys = {
  /* 前台业务 */
  characters: (scope = 'auth', tab = 'discover', query = '') => ['characters', scope, tab, query],
  character: (id) => ['character', String(id)],
  myCharacters: (userId) => ['myCharacters', userId],
  tags: ['tags'],
  worldBooks: ['worldBooks'],
  chats: ['chats'],
  chatOptions: ['chatOptions'],
  mediaOptions: ['mediaOptions'],
  chatSession: (characterId) => ['chatSession', String(characterId)],
  chatMessages: (sessionId) => ['chatMessages', sessionId],
  tasks: ['tasks'],
  plans: ['plans'],
  leaderboard: (kind = 'gold') => ['leaderboard', kind],
  wallet: ['wallet'],
  orders: ['orders'],
  paymentOptions: ['paymentOptions'],
  imageGenerations: ['imageGenerations'],
  voiceGenerations: ['voiceGenerations'],
  ambassadorStats: ['ambassadorStats'],
  preferences: ['preferences'],

  /* 管理工作台（SillyTavernTool） */
  admin: {
    all: ['admin'],
    /** 单个资源列表，例如 ['admin', 'characters'] */
    resource: (resource) => ['admin', resource],
    /** 世界书条目（bookId 维度） */
    worldBookEntries: (bookId) => ['admin', 'worldbook-entries', String(bookId)],
    /** 指定用户的钱包流水 */
    walletTransactions: (userId) => ['admin', 'wallet-transactions', String(userId)],
    /** 管理台对话列表（含筛选 / 分页参数） */
    chatList: (params = {}) => ['admin', 'chats', params],
    /** 管理台对话详情 */
    chatDetail: (id) => ['admin', 'chat', String(id)],
  },
}

/** 让管理台某个资源（或全部）缓存失效 */
export function invalidateAdmin(queryClient, resource) {
  return queryClient.invalidateQueries({
    queryKey: resource ? queryKeys.admin.resource(resource) : queryKeys.admin.all,
  })
}
