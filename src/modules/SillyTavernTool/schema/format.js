/**
 * 管理台展示格式化：枚举 → 徽章色调 / 时间 / 金额 / 审计动作文案。
 */

export function toneFor(value) {
  if (value === true) return 'success'
  if (value === false) return 'neutral'
  switch (String(value)) {
    case 'active':
    case 'published':
    case 'public':
      return 'success'
    case 'super_admin':
      return 'gold'
    case 'admin':
      return 'violet'
    case 'creator':
      return 'blue'
    case 'error':
    case 'banned':
      return 'danger'
    case 'pending':
    case 'unlisted':
    case 'archived':
    case 'milestone':
      return 'warning'
    case 'builtin':
      return 'violet'
    case 'market':
      return 'blue'
    case 'local':
      return 'cyan'
    default:
      return 'neutral'
  }
}

export function fmtDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const now = new Date()
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleString('zh-CN', {
    ...(sameYear ? {} : { year: 'numeric' }),
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function fmtAmount(value) {
  return Number(value || 0).toLocaleString('zh-CN')
}

/* ----------------------------- 审计动作 ----------------------------- */

export const STT_META_LABELS = {
  'tags.create': '创建标签',
  'tags.update': '更新标签',
  'tags.delete': '删除标签',
  'model_presets.create': '创建模型预设',
  'model_presets.update': '更新模型预设',
  'model_presets.delete': '删除模型预设',
  'prompt_templates.create': '创建提示词模板',
  'prompt_templates.update': '更新提示词模板',
  'prompt_templates.delete': '删除提示词模板',
  'plugins.create': '创建插件',
  'plugins.update': '更新插件',
  'plugins.delete': '删除插件',
  'plugins.toggle': '切换插件状态',
  'plugin_settings.update': '更新插件设置',
  'payment_channels.create': '创建支付渠道',
  'payment_channels.update': '更新支付渠道',
  'payment_channels.delete': '删除支付渠道',
  'tasks.create': '创建任务',
  'tasks.update': '更新任务',
  'tasks.delete': '删除任务',
  'api_connection.create': '创建模型连接',
  'api_connection.update': '更新模型连接',
  'api_connection.delete': '删除模型连接',
  'api_provider.create': '创建 AI 服务商',
  'api_provider.update': '更新 AI 服务商',
  'api_provider.delete': '删除 AI 服务商',
  'api_provider.models.sync': '更新服务商模型目录',
  'user.update': '更新用户',
  'user.delete': '删除用户',
  'notification.send': '发送通知',
  'character.publish': '发布角色卡',
  'character.batch_delete': '批量删除角色卡',
  'membership_plan.create': '创建会员套餐',
  'membership_plan.update': '更新会员套餐',
  'membership_plan.delete': '删除会员套餐',
  'wallet.adjust': '调整钱包余额',
  'wallet.reverse': '冲正钱包流水',
  'chat.force_delete': '彻底删除对话',
}

export function actionLabel(action) {
  if (!action) return '未知操作'
  return STT_META_LABELS[action] || action
}

/** 审计动作 → 徽章色调（按动作后缀） */
export function actionTone(action = '') {
  const suffix = String(action).split('.').pop()
  if (suffix === 'create') return 'success'
  if (suffix === 'update') return 'blue'
  if (suffix === 'delete') return 'danger'
  if (suffix === 'force_delete') return 'danger'
  if (suffix === 'toggle') return 'warning'
  if (suffix === 'publish' || suffix === 'send') return 'violet'
  if (suffix === 'adjust' || suffix === 'reverse') return 'warning'
  return toneFor(action)
}
