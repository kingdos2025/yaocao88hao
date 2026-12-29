/**
 * 管理台选项字典：所有下拉选项 / 徽章文案的唯一来源。
 * value 与后端枚举保持一致，label 仅用于界面展示。
 */
export const PROVIDERS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'minimax', label: 'MiniMax' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'opencode', label: 'OpenCode (opencode.ai)' },
  { value: 'rbq', label: 'RBQ · 绒布球' },
  { value: 'custom', label: 'Custom · OpenAI 兼容' },
]

/** 服务商接口驱动（与后端 api_providers.driver 一致） */
export const PROVIDER_DRIVERS = PROVIDERS

export const CONNECTION_STATUS = [
  { value: 'active', label: '启用' },
  { value: 'disabled', label: '已停用' },
  { value: 'error', label: '异常' },
]

export const ROLES = [
  { value: 'super_admin', label: '超级管理员' },
  { value: 'admin', label: '管理员' },
  { value: 'creator', label: '创作者' },
  { value: 'user', label: '普通用户' },
]

export const USER_STATUS = [
  { value: 'active', label: '正常' },
  { value: 'pending', label: '待审核' },
  { value: 'banned', label: '已封禁' },
]

export const PROMPT_TYPES = [
  { value: 'system', label: 'System' },
  { value: 'user', label: 'User' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'continue', label: 'Continue' },
  { value: 'new_chat', label: 'New chat' },
  { value: 'other', label: 'Other' },
]

/** 角色卡评级（前端稀有度角标）：空值 = 无评级 */
export const CHARACTER_GRADES = [
  { value: 'R', label: 'R' },
  { value: 'SR', label: 'SR' },
  { value: 'SSR', label: 'SSR' },
  { value: 'UR', label: 'UR' },
]

export const PLUGIN_SOURCES = [
  { value: 'builtin', label: '内置' },
  { value: 'market', label: '插件市场' },
  { value: 'local', label: '本地' },
]

export const TASK_PERIODS = [
  { value: 'daily', label: '每日' },
  { value: 'weekly', label: '每周' },
  { value: 'once', label: '一次性' },
  { value: 'milestone', label: '里程碑' },
]

export const TASK_TRIGGERS = [
  { value: 'manual', label: '手动' },
  { value: 'sign_in', label: '签到' },
  { value: 'chat_count', label: '对话次数' },
  { value: 'publish_card', label: '发布角色卡' },
  { value: 'like_card', label: '点赞 / 收藏' },
  { value: 'invite', label: '邀请好友' },
  { value: 'heat', label: '角色热度' },
  { value: 'telegram', label: 'Telegram' },
]

export const REWARD_ASSETS = [
  { value: 'coins', label: '金币' },
]

export const BILLING_STATUSES = [
  { value: 'held', label: '预授权中' },
  { value: 'settled', label: '已结算' },
  { value: 'released', label: '已释放' },
  { value: 'failed', label: '失败' },
]

export const BILLING_PURPOSES = [
  { value: 'chat', label: '聊天' },
  { value: 'regenerate', label: '重新生成' },
  { value: 'translation', label: '翻译' },
  { value: 'image', label: '配图生成' },
  { value: 'image_prompt', label: '生图提示词编译' },
  { value: 'voice', label: '配语音' },
]

export const PAYMENT_DRIVERS = [
  { value: 'manual', label: '手动' },
  { value: 'usdt_trc20', label: 'USDT (TRC-20)' },
  { value: 'stripe', label: 'Stripe' },
  { value: 'alipay', label: '支付宝' },
  { value: 'wechat', label: '微信支付' },
  { value: 'paypal', label: 'PayPal' },
]

export const TAG_TYPES = [
  { value: 'general', label: '通用' },
  { value: 'character', label: '角色' },
  { value: 'world', label: '世界书' },
]

export const CHARACTER_STATUS = [
  { value: 'draft', label: '草稿' },
  { value: 'published', label: '已发布' },
  { value: 'archived', label: '已归档' },
]

export const CHARACTER_VISIBILITY = [
  { value: 'private', label: '私有' },
  { value: 'unlisted', label: '不公开列出' },
  { value: 'public', label: '公开' },
]

export const BOOK_STATUS = CHARACTER_STATUS

export const WALLET_ASSETS = [
  { value: 'diamonds', label: '钻石' },
  { value: 'coins', label: '金币' },
]

export const WALLET_TYPES = [
  { value: 'credit', label: '收入' },
  { value: 'debit', label: '支出' },
]

export const WALLET_REASONS = [
  { value: 'admin_adjust', label: '管理员调整' },
  { value: 'consume', label: '消费扣减' },
  { value: 'purchase', label: '充值 / 购买' },
  { value: 'reward', label: '任务奖励' },
  { value: 'refund', label: '退款' },
  { value: 'membership', label: '会员 / 权益' },
]

export const WALLET_DIRECTIONS = [
  { value: 'credit', label: '增加（充值 / 奖励 / 调增）' },
  { value: 'deduct', label: '扣减（消费 / 调减）' },
]

export const NOTIFICATION_CHANNELS = [
  { value: 'in_app', label: '站内通知' },
  { value: 'telegram', label: 'Telegram' },
  { value: 'email', label: '邮件' },
]
