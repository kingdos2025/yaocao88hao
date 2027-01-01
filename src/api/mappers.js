import { avatarSvg } from '../data'
import { resolveApiAsset } from '../config'

/** 后端数字 → UI 的 1.2k 风格（整千不显示 .0） */
export function shortNumber(value) {
  const n = Number(value) || 0
  const trim = (x) => x.toFixed(1).replace(/\.0$/, '')
  if (n >= 1_000_000) return `${trim(n / 1_000_000)}m`
  if (n >= 1_000) return `${trim(n / 1_000)}k`
  return String(n)
}

const isoTime = (value) => {
  if (!value) return 0
  const t = Date.parse(value)
  return Number.isFinite(t) ? t : 0
}

/** 后端角色卡评级 → 前端稀有度徽章；空值 = 无评级 */
const GRADES = ['R', 'SR', 'SSR', 'UR']
const gradeOf = (grade) => {
  const value = String(grade || '').trim().toUpperCase()
  return GRADES.includes(value) ? value : '无评级'
}

/**
 * CharacterResource → CharacterCard 需要的形状。
 * 所有字段都来自数据库（characters / character_tag / creator），不再使用本地占位角色。
 */
export function mapCharacter(raw, index = 0) {
  // 关联标签（character_tag）与自由标签（tags_raw）合并展示，手动创建的角色两种都可能带
  const relationTags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean)
    : []
  const rawTags = Array.isArray(raw.tags_raw) ? raw.tags_raw.filter(Boolean) : []
  const tags = [...new Set([...relationTags, ...rawTags])]
  const seed = Number(raw.id) || index
  const image =
    resolveApiAsset(raw.cover_url) ||
    resolveApiAsset(raw.avatar_url) ||
    avatarSvg(seed, (raw.name || '?').slice(0, 2))
  const likes = Number(raw.likes_count || 0)
  const chats = Number(raw.chats_count || 0)
  const favorites = Number(raw.favorites_count || 0)
  const hot = likes + chats + favorites
  const createdAt = isoTime(raw.published_at) || isoTime(raw.created_at) || 0
  return {
    id: raw.id,
    backendId: raw.id,
    title: raw.name || raw.slug || '未命名角色',
    // 用户端只展示独立字段 play_guide；角色卡提示词字段不会下发给非作者 / 非管理员。
    playGuide: raw.play_guide || '',
    nsfw: Boolean(raw.nsfw),
    tags,
    creator: raw.creator_name || '官方',
    creatorId: raw.creator_id,
    popularity: shortNumber(likes || chats || favorites),
    hot,
    grade: gradeOf(raw.grade),
    isNew: Boolean(createdAt && Date.now() - createdAt < 7 * 86_400_000),
    lead: raw.lead || 'female',
    createdAt,
    image,
    likes,
    chats,
    favorites,
    raw,
  }
}

/** UserResource → 前端 currentUser 形状（数据来自 /auth/login、/auth/me、/auth/register） */
export function mapUser(raw) {
  if (!raw) return null
  const display = raw.profile?.display_name || raw.name || '用户'
  const vipUntil = isoTime(raw.vip_until)
  const vipDays = vipUntil > Date.now() ? Math.ceil((vipUntil - Date.now()) / 86_400_000) : 0
  const spent = Number(raw.total_spent) || 0
  const nextAt = Number(raw.next_level_at) || 49.99
  return {
    id: raw.id,
    name: display,
    email: raw.email || '',
    initial: (display || '用').slice(0, 1).toUpperCase(),
    role: raw.role,
    status: raw.status,
    level: raw.level ?? 1,
    levelName: raw.level_name || '—',
    progress: Number(raw.level_progress) || 0,
    diamonds: Number(raw.wallet?.diamonds ?? raw.diamonds) || 0,
    coins: Number(raw.wallet?.coins ?? raw.coins) || 0,
    vipDays,
    vipDaysLeft: vipDays,
    vipUntil: vipUntil || 0,
    works: Number(raw.characters_count) || 0,
    following: Number(raw.following_count) || 0,
    followers: Number(raw.followers_count) || 0,
    spent,
    nextAt,
    toNext: Math.max(0, nextAt - spent),
    inviteCode: raw.invite_code || '',
    invite_code: raw.invite_code || '',
    avatar: raw.avatar || null,
    preferences: raw.preferences || null,
    profile: raw.profile || null,
  }
}

/** WalletAccount → 前端钱包形状 */
export function mapWallet(raw) {
  if (!raw) return { diamonds: 0, coins: 0 }
  return {
    ...raw,
    diamonds: Number(raw.diamonds) || 0,
    coins: Number(raw.coins) || 0,
    lockedDiamonds: Number(raw.locked_diamonds) || 0,
    lockedCoins: Number(raw.locked_coins) || 0,
  }
}

/** MembershipPlan → 会员套餐卡片形状 */
export function mapPlan(raw, index = 0) {
  const price = Number(raw.price) || 0
  const days = Number(raw.duration_days) || 0
  const bonus = Number(raw.bonus_percent) || 0
  const features = Array.isArray(raw.features) ? raw.features : []
  const code = raw.code || `plan${index}`
  const instant = Number(raw.bonus_diamonds || 0)
  const total = Number(raw.total_diamonds || 0)
  const daily = Number(raw.daily_coins || 0)
  return {
    key: code,
    id: raw.id,
    code,
    name: raw.name || '会员套餐',
    price,
    days,
    bonus: bonus ? `+${bonus}%` : '',
    perDay: days ? `$${(price / days).toFixed(2)} / 天` : '—',
    hot: Boolean(raw.hot),
    instant: instant.toLocaleString('en-US'),
    total: total.toLocaleString('en-US'),
    lines: features.length
      ? features
      : [
          `立即获得 ${instant.toLocaleString('en-US')} 钻石`,
          `每日签到 +${daily.toLocaleString('en-US')} 金币`,
          `${days} 天累计 ${total.toLocaleString('en-US')}`,
        ],
    note: '钻石 + 金币 · 金币 30 天有效',
    currency: raw.currency || 'USD',
  }
}

const periodLabel = (period) =>
  period === 'daily' ? '每日' : period === 'weekly' ? '每周' : '一次性'

/** TaskResource → 任务中心行（附带后端进度状态） */
export function mapTask(raw) {
  const progressList = Array.isArray(raw.progress) ? raw.progress : []
  const progress = raw.current_progress || progressList[0] || null
  const target = Number(raw.target_value || 1)
  const current = Math.min(Number(progress?.progress || 0), target)
  const status = progress?.status || 'progress'
  let state = 'progress'
  if (status === 'claimed') state = 'done'
  else if (status === 'claim' || current >= target) state = 'claim'
  return {
    id: raw.id,
    code: raw.code,
    group: raw.group || '任务',
    title: raw.title,
    reward: Number(raw.reward_amount || 0),
    rewardAsset: raw.reward_asset || 'coins',
    period: periodLabel(raw.period),
    rawPeriod: raw.period,
    triggerType: raw.trigger_type,
    vip: Boolean(raw.vip_only),
    state,
    progress: state === 'progress' ? `${current}/${target}` : null,
    current,
    target,
  }
}

/** leaderboard / authors 用户 → 排行榜行 */
export function mapLeaderUser(raw, index) {
  return {
    id: raw.id,
    rank: index + 1,
    name: raw.name || '用户',
    badge: raw.level_name || '—',
    level: raw.level || 1,
    followed: Boolean(raw.is_following),
    followers: Number(raw.followers_count) || 0,
    bio: raw.bio || '',
    cards: raw.characters_count ?? '—',
    likes: raw.likes_count != null ? shortNumber(raw.likes_count) : '—',
    avatar: raw.avatar || null,
  }
}

/** ChatSessionResource → 最近会话行（id 是会话 id，characterId 才是角色 id） */
export function mapSession(raw) {
  const character = raw.character || null
  const image = resolveApiAsset(character?.cover_url) ||
    resolveApiAsset(character?.avatar_url) ||
    avatarSvg(character?.id ?? raw.id, (character?.name || raw.title || '聊').slice(0, 2))
  return {
    id: raw.id,
    sessionId: raw.id,
    title: raw.title || character?.name || `会话 ${raw.id}`,
    image,
    characterId: character?.id ?? raw.character_id ?? null,
    characterName: character?.name || raw.title || '',
    messageCount: raw.message_count || 0,
    time: raw.last_message_at ? relativeTime(raw.last_message_at) : '刚刚',
    lastMessageAt: isoTime(raw.last_message_at),
    preview: raw.context?.preview || `${raw.message_count || 0} 条消息`,
    context: raw.context || {},
    worldBookIds: Array.isArray(raw.world_book_ids) ? raw.world_book_ids : [],
    presetId: raw.preset_id ?? null,
    connectionId: raw.api_connection_id ?? null,
    raw,
  }
}

/** ChatMessageResource → 聊天气泡 */
/** MessageCreation → 挂在单条角色回复下的翻译 / 图片 / 语音产物 */
export function mapCreation(raw) {
  return {
    id: raw.id,
    type: raw.type,
    status: raw.status,
    sourceText: raw.source_text || '',
    params: raw.params || {},
    result: raw.result || {},
    provider: raw.provider || '',
    model: raw.model || '',
    error: raw.error || '',
    latencyMs: Number(raw.latency_ms) || 0,
    createdAt: isoTime(raw.created_at) || 0,
    updatedAt: isoTime(raw.updated_at) || 0,
  }
}

export function mapMessage(raw) {
  return {
    id: raw.id,
    role: raw.role,
    content: raw.content || '',
    createdAt: isoTime(raw.created_at) || Date.now(),
    status: raw.status,
    error: raw.error || '',
    model: raw.model,
    meta: raw.meta || {},
    mvu: raw.mvu || raw.meta?.mvu || null,
    creations: Array.isArray(raw.creations) ? raw.creations.map(mapCreation) : [],
  }
}

/** AchievementController item → 解锁成就时间线卡片 */
export function mapAchievement(raw) {
  const result = raw.result || {}
  const params = raw.params || {}
  const files = Array.isArray(result.files) ? result.files : []
  const urls = Array.isArray(result.urls) ? result.urls : []
  const imageUrls = (urls.length ? urls : files.map((file) => `/api/v1/media/images/${file}`))
    .map((url) => resolveApiAsset(url))
    .filter(Boolean)
  const voiceUrl =
    raw.type === 'voice'
      ? resolveApiAsset(
          result.url || (result.file ? `/api/v1/media/voices/${result.file}` : ''),
        )
      : ''
  return {
    key: raw.key || `${raw.origin || 'creation'}-${raw.id}`,
    id: raw.id,
    origin: raw.origin || 'message',
    type: raw.type,
    createdAt: isoTime(raw.created_at) || 0,
    createdAtIso: raw.created_at || '',
    messageId: raw.message_id ?? null,
    sessionId: raw.session_id ?? null,
    characterId: raw.character_id ?? null,
    characterName: raw.character_name || '',
    characterAvatar: resolveApiAsset(raw.character_avatar || '') || '',
    sessionTitle: raw.session_title || '',
    sourceText: raw.source_text || '',
    model: raw.model || '',
    params,
    result,
    imageUrl: raw.type === 'image' ? imageUrls[0] || '' : '',
    imageUrls: raw.type === 'image' ? imageUrls : [],
    aspectRatio: result.aspect_ratio || params.aspect_ratio || '1:1',
    voiceUrl: raw.type === 'voice' ? voiceUrl || '' : '',
    voiceName: result.voice_name || params.voice_name || '',
    durationMs: Number(result.duration_ms) || 0,
  }
}

/** OrderResource → 订单行（USDT 充值订单） */
export function mapOrder(raw) {
  if (!raw) return null
  const meta = raw.meta || {}
  const statusLabels = {
    pending: '待支付',
    paid: '已支付',
    failed: '支付失败',
    cancelled: '已取消',
    refunded: '已退款',
  }
  const amountUsdt = meta.pay_amount ? String(meta.pay_amount) : null
  return {
    id: raw.id,
    orderNo: raw.order_no,
    planId: raw.plan_id,
    planName: raw.plan?.name || meta.plan_name || (raw.plan_id ? `套餐 #${raw.plan_id}` : '充值订单'),
    amount: Number(raw.amount) || 0,
    currency: raw.currency || 'USD',
    status: raw.status,
    statusLabel: statusLabels[raw.status] || raw.status,
    createdAt: isoTime(raw.created_at) || 0,
    createdAtIso: raw.created_at || '',
    paidAt: isoTime(raw.paid_at) || 0,
    expiredAt: isoTime(raw.expired_at) || 0,
    channelId: raw.payment_channel_id,
    payAsset: meta.pay_asset || null,
    payNetwork: meta.pay_network || null,
    payAddress: meta.pay_address || null,
    payAmount: amountUsdt,
    payRate: meta.pay_rate ?? null,
    confirmationsRequired: meta.confirmations_required ?? null,
    txid: meta.txid || null,
    meta,
    raw,
  }
}

export function relativeTime(value) {
  const t = isoTime(value)
  if (!t) return '—'
  const diff = Date.now() - t
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}小时前`
  if (diff < 604_800_000) return `${Math.floor(diff / 86_400_000)}天前`
  return new Date(t).toLocaleDateString('zh-CN')
}
