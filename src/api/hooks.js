import { useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './AuthProvider'
import { queryKeys } from './queryKeys'
import {
  charactersApi,
  chatsApi,
  communityApi,
  membershipApi,
  ordersApi,
  publicApi,
  tasksApi,
  walletApi,
  mediaApi,
  ambassadorApi,
  preferencesApi,
  worldBookApi,
} from './endpoints'
import {
  mapCharacter,
  mapCreation,
  mapLeaderUser,
  mapMessage,
  mapOrder,
  mapPlan,
  mapSession,
  mapTask,
  mapWallet,
  shortNumber,
} from './mappers'

/**
 * 前台业务查询 / 变更 Hooks。
 *
 * 约定：
 * - 所有接口数据来自真实后端（Laravel /api/v1），不保留本地占位数据兜底；
 * - 未登录时 enabled=false，返回空数据，由 AppShell 的登录门禁接管界面；
 * - 缓存 key 统一由 queryKeys 生成；重试策略继承 QueryProvider 的全局默认值。
 */
function useBackendQuery({ key, fetcher, enabled = true, initial = null, select, staleTime }) {
  const query = useQuery({
    queryKey: key,
    queryFn: fetcher,
    enabled,
    ...(staleTime !== undefined ? { staleTime } : {}),
  })
  const raw = query.data === undefined ? initial : query.data
  const data = select ? select(raw) : raw
  return {
    ...query,
    data,
    items: Array.isArray(data) ? data : [],
    isBackend: Boolean(enabled && query.isSuccess),
  }
}

/* --------------------------- 角色列表 --------------------------- */

/** tab 语义作用于后端返回的数据（字段：rating→grade、lead、likes_count→hot） */
function filterByTab(list, tab, query = '') {
  let result = list
  switch (tab) {
    case 'official':
      result = list.slice(0, 12)
      break
    case 'rank':
      result = [...list].sort((a, b) => (b.hot || 0) - (a.hot || 0))
      break
    case 'latest':
      result = [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      break
    case 'husband':
      result = list.filter((c) => c.lead === 'male')
      break
    default:
      result = list
  }
  const q = String(query || '').trim().toLowerCase()
  if (!q) return result
  return result.filter(
    (c) =>
      c.title?.toLowerCase().includes(q) ||
      c.description?.toLowerCase().includes(q) ||
      c.tags?.some((tag) => tag.toLowerCase().includes(q)),
  )
}

/**
 * 角色列表：已登录走完整接口，未登录走公开只读接口（首页可预览）。
 * 公开接口只返回已发布 + 公开可见的角色，且已裁剪创作者私有设定。
 */
export function useCharacters(tab = 'discover', query = '') {
  const { isAuthenticated } = useAuth()
  const result = useBackendQuery({
    key: queryKeys.characters(isAuthenticated ? 'auth' : 'public'),
    fetcher: async () => {
      const list = isAuthenticated
        ? await charactersApi.list()
        : await publicApi.characters()
      return list.map(mapCharacter)
    },
    initial: [],
    enabled: true,
  })
  const list = useMemo(
    () => filterByTab(result.data, tab, query),
    [result.data, tab, query],
  )
  return { ...result, data: list, items: list }
}

export function useCharacter(id) {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.character(id),
    fetcher: async () => mapCharacter(await charactersApi.get(id)),
    initial: null,
    enabled: Boolean(isAuthenticated && id != null && id !== ''),
  })
}

/** 工作室：当前用户创建的全部角色卡（含草稿/归档） */
export function useMyCharacters(enabled = true) {
  const { user, isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.myCharacters(user?.id),
    fetcher: async () =>
      (await charactersApi.list({ status: '', creator_id: user?.id, per_page: 100 })).map(
        mapCharacter,
      ),
    initial: [],
    enabled: Boolean(isAuthenticated && user?.id && enabled),
  })
}

function invalidateCharacterQueries(queryClient, id) {
  queryClient.invalidateQueries({ queryKey: ['myCharacters'] })
  queryClient.invalidateQueries({ queryKey: ['characters'] })
  if (id != null) {
    queryClient.invalidateQueries({ queryKey: queryKeys.character(id) })
  }
}

/** 角色标签（创建角色时可选） */
export function useTags() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.tags,
    fetcher: () => charactersApi.tags(),
    initial: [],
    enabled: isAuthenticated,
  })
}

/** 我的世界书（创建角色时可绑定默认世界书） */
export function useWorldBooks() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.worldBooks,
    fetcher: () => worldBookApi.list(),
    initial: [],
    enabled: isAuthenticated,
  })
}

/** 手动创建角色卡：POST /characters */
export function useCreateCharacter() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) => charactersApi.create(payload),
    onSuccess: (created) => invalidateCharacterQueries(queryClient, created?.id),
  })
}

/** 发布角色卡：POST /characters/:id/publish */
export function usePublishCharacter() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id) => charactersApi.publish(id),
    onSuccess: (_data, id) => invalidateCharacterQueries(queryClient, id),
  })
}

/** 编辑自己的角色卡：PUT /characters/:id */
export function useUpdateCharacter() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }) => charactersApi.update(id, payload),
    onSuccess: (_data, { id }) => invalidateCharacterQueries(queryClient, id),
  })
}

/** 删除自己的角色卡：DELETE /characters/:id */
export function useDeleteCharacter() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id) => charactersApi.remove(id),
    onSuccess: (_data, id) => invalidateCharacterQueries(queryClient, id),
  })
}

/* --------------------------- 当前用户 --------------------------- */

export function useCurrentUser() {
  const { user, isAuthenticated } = useAuth()
  return isAuthenticated && user ? user : null
}

/* --------------------------- 会话 / 消息 --------------------------- */

export function useChatSessions() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.chats,
    fetcher: async () => (await chatsApi.list()).map(mapSession),
    initial: [],
    enabled: isAuthenticated,
  })
}

/** 当前用户可用的对话模型 / 预设 / 世界书 / 我的人设 */
export function useChatOptions() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.chatOptions,
    fetcher: () => chatsApi.options(),
    initial: null,
    enabled: isAuthenticated,
    staleTime: 30_000,
  })
}

/** 生图 / 语音可用模型、比例、音色（后端 /media/options） */
export function useMediaOptions() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.mediaOptions,
    fetcher: () => mediaApi.options(),
    initial: null,
    enabled: isAuthenticated,
    staleTime: 60_000,
  })
}

/** 保存对话设置（模型 / 温度 / 预设 / 世界书） */
export function useUpdateChatSession(sessionId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) => chatsApi.update(sessionId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chats })
      queryClient.invalidateQueries({ queryKey: queryKeys.chatMessages(sessionId) })
    },
  })
}

/** 撤回最后一轮：删除最后一条用户消息及其后的助手回复 */
export function useWithdrawLast(sessionId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => chatsApi.withdrawLast(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chatMessages(sessionId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.chats })
    },
  })
}

/** 单条角色回复的 AI 创作：翻译 / 生图 / 语音；成功后把产物合并回当前消息缓存 */
export function useMessageCreation(sessionId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ messageId, type, payload = {} }) => {
      let raw
      if (type === 'translation') {
        raw = await chatsApi.translateMessage(sessionId, messageId, payload)
      } else if (type === 'image') {
        raw = await chatsApi.generateMessageImage(sessionId, messageId, payload)
      } else if (type === 'voice') {
        raw = await chatsApi.generateMessageVoice(sessionId, messageId, payload)
      } else {
        throw new Error(`不支持的创作类型：${type}`)
      }

      const creation = mapCreation(raw)
      queryClient.setQueryData(queryKeys.chatMessages(sessionId), (old) => {
        if (!Array.isArray(old)) return old
        return old.map((message) => {
          if (String(message.id) !== String(messageId)) return message
          const current = Array.isArray(message.creations) ? message.creations : []
          const rest = current.filter((item) => String(item.id) !== String(creation.id))
          return {
            ...message,
            creations: [...rest, creation].sort((a, b) => Number(a.id) - Number(b.id)),
          }
        })
      })
      return creation
    },
  })
}

/**
 * 找到（或创建）当前角色对应的后端会话。
 * 创建时必须带 character_id，后端才能用角色设定拼 system prompt 并关联 roleplay。
 */
export function useChatSession(characterId, enabled = true) {
  const queryClient = useQueryClient()
  const { isAuthenticated } = useAuth()

  return useQuery({
    queryKey: queryKeys.chatSession(characterId),
    queryFn: async () => {
      const sessions = await chatsApi.list()
      const found = sessions.find(
        (s) => String(s.character?.id ?? s.character_id) === String(characterId),
      )
      if (found) return found

      const cached = queryClient.getQueryData(queryKeys.character(characterId))
      const created = await chatsApi.create({
        character_id: Number(characterId),
        title: cached?.title || `角色 ${characterId}`,
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.chats })
      return created
    },
    enabled: Boolean(isAuthenticated && enabled && characterId != null),
    staleTime: 5 * 60_000,
  })
}

export function useChatMessages(sessionId, enabled = true) {
  const { isAuthenticated } = useAuth()
  return useQuery({
    queryKey: queryKeys.chatMessages(sessionId),
    queryFn: async () => (await chatsApi.messages(sessionId)).map(mapMessage),
    enabled: Boolean(isAuthenticated && enabled && sessionId),
    staleTime: 5_000,
  })
}

/* --------------------------- 任务 / 钱包 / 会员 / 社区 --------------------------- */

export function useTasks() {
  const { isAuthenticated } = useAuth()
  const result = useBackendQuery({
    key: queryKeys.tasks,
    fetcher: async () => (await tasksApi.list()).map(mapTask),
    initial: [],
    enabled: isAuthenticated,
  })
  const list = result.data
  return {
    ...result,
    daily: list.filter((t) => t.rawPeriod !== 'once'),
    newbie: list.filter((t) => t.rawPeriod === 'once'),
  }
}

export function useClaimTask() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id) => tasksApi.claim(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks })
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet })
    },
  })
}

export function useSignIn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => tasksApi.signIn(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.tasks }),
  })
}

export function usePlans() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.plans,
    fetcher: async () => (await membershipApi.plans()).map(mapPlan),
    initial: [],
    enabled: isAuthenticated,
  })
}

export function useLeaderboard(kind = 'gold') {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.leaderboard(kind),
    fetcher: async () => {
      const list = kind === 'authors' ? await communityApi.authors() : await communityApi.leaderboard()
      return list.map(mapLeaderUser)
    },
    initial: [],
    enabled: isAuthenticated,
  })
}

export function useFollowToggle() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, follow }) =>
      follow ? communityApi.follow(userId) : communityApi.unfollow(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['leaderboard'] }),
  })
}

export function useWallet() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.wallet,
    fetcher: async () => mapWallet(await walletApi.show()),
    initial: null,
    enabled: isAuthenticated,
  })
}

/** 当前用户的订单列表（最新在前） */
export function useOrders() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.orders,
    fetcher: async () => (await ordersApi.list()).map(mapOrder),
    initial: [],
    enabled: isAuthenticated,
  })
}

/** 可用的充值渠道（USDT TRC-20） */
export function usePaymentOptions() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.paymentOptions,
    fetcher: () => ordersApi.paymentOptions(),
    initial: null,
    enabled: isAuthenticated,
    staleTime: 30_000,
  })
}

/* --------------------------- 消息发送（SSE） --------------------------- */

export function useSendMessage(sessionId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ content, model, temperature, onEvent, signal }) =>
      chatsApi.send(sessionId, { content, model, temperature }, { onEvent, signal }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chatMessages(sessionId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.chats })
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks })
    },
  })
}

export { shortNumber }

/* --------------------------- 多模态生成（AI 绘图 / 语音合成） --------------------------- */

export function useImageGenerations() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.imageGenerations,
    fetcher: () => mediaApi.images(),
    initial: [],
    enabled: isAuthenticated,
  })
}

export function useGenerateImage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) => mediaApi.generateImage(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.imageGenerations }),
  })
}

export function useVoiceGenerations() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.voiceGenerations,
    fetcher: () => mediaApi.voices(),
    initial: [],
    enabled: isAuthenticated,
  })
}

export function useGenerateVoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) => mediaApi.generateVoice(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.voiceGenerations }),
  })
}

/* --------------------------- 大使中心 / 偏好设置 --------------------------- */

export function useAmbassadorStats() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.ambassadorStats,
    fetcher: () => ambassadorApi.stats(),
    initial: null,
    enabled: isAuthenticated,
  })
}

export function usePreferences() {
  const { isAuthenticated } = useAuth()
  return useBackendQuery({
    key: queryKeys.preferences,
    fetcher: () => preferencesApi.get(),
    initial: null,
    enabled: isAuthenticated,
  })
}

/** 偏好开关：乐观更新 + 失败回滚；成功后用服务端返回的合并结果写回缓存 */
export function useUpdatePreferences() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (patch) => preferencesApi.update(patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.preferences })
      const previous = queryClient.getQueryData(queryKeys.preferences)
      queryClient.setQueryData(queryKeys.preferences, (old) => ({ ...(old || {}), ...patch }))
      return { previous }
    },
    onError: (_err, _patch, ctx) => {
      if (ctx?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.preferences, ctx.previous)
      }
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.preferences, data)
      // 我的人设 / 默认人设会影响对话设置的候选列表
      queryClient.invalidateQueries({ queryKey: queryKeys.chatOptions })
    },
  })
}
