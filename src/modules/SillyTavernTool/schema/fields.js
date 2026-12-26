import {
  NOTIFICATION_CHANNELS,
  WALLET_ASSETS,
  WALLET_DIRECTIONS,
  WALLET_REASONS,
} from './options'

/* ----------------------------- 字段构造器 ----------------------------- */
/* ----------------------------- 字段 ----------------------------- */

export const text = (name, label, extra = {}) => ({ name, label, type: 'text', ...extra })
export const textarea = (name, label, extra = {}) => ({
  name,
  label,
  type: 'textarea',
  full: true,
  rows: 4,
  ...extra,
})
export const json = (name, label, extra = {}) => ({
  name,
  label,
  type: 'json',
  full: true,
  rows: 4,
  ...extra,
})
export const select = (name, label, options, extra = {}) => ({
  name,
  label,
  type: 'select',
  options,
  ...extra,
})
export const number = (name, label, extra = {}) => ({ name, label, type: 'number', ...extra })
export const toggle = (name, label, extra = {}) => ({ name, label, type: 'switch', ...extra })
export const relation = (name, label, rel, extra = {}) => ({
  name,
  label,
  type: 'relation',
  relation: rel,
  ...extra,
})
/** 图片地址 / 上传字段：URL 输入 + 本地图片上传 + 预览 */
export const image = (name, label, extra = {}) => ({
  name,
  label,
  type: 'image',
  full: true,
  ...extra,
})

/* ----------------------------- 独立表单字段 ----------------------------- */

export const WORLD_BOOK_ENTRY_FIELDS = [
  text('comment', '备注', { placeholder: '给这个条目起个名字' }),
  number('uid', 'UID', { placeholder: '留空自动生成' }),
  {
    name: 'keys',
    label: '主关键词',
    type: 'tags',
    full: true,
    placeholder: '用逗号分隔：封魔环, 骑士, 国王',
    help: '命中任意关键词即触发该条目；常驻注入开启后忽略关键词。',
  },
  {
    name: 'keysecondary',
    label: '次关键词',
    type: 'tags',
    full: true,
    placeholder: '可选，用逗号分隔',
  },
  textarea('content', '条目内容', {
    required: true,
    rows: 7,
    placeholder: '当条目触发时注入到对话上下文中的内容…',
  }),
  toggle('disable', '停用条目', {
    help: '停用后该条目不会被注入上下文，仍保留在列表与导出文件中。',
  }),
  toggle('constant', '常驻注入', { help: '无需关键词，始终参与上下文注入。' }),
  toggle('selective', '选择性触发'),
  number('depth', '插入深度', { default: 4 }),
  number('probability', '触发概率（%）', { default: 100 }),
  number('sort_order', '排序', { default: 0 }),
  number('sticky', 'Sticky', { default: 0 }),
  number('cooldown', 'Cooldown', { default: 0 }),
  text('group_name', '分组名称', { placeholder: '可选' }),
  number('scan_depth', '扫描深度', { placeholder: '留空使用全局设置' }),
]

export const CHARACTER_IMPORT_FIELDS = [
  text('name', '角色名（可选）', { placeholder: '留空则读取角色卡里的 name' }),
  textarea('content', '角色卡 V3 JSON', {
    required: true,
    rows: 13,
    placeholder: '{ "spec": "chara_card_v3", "spec_version": "3.0", "data": { "name": "…", "description": "…" } }',
    help: '粘贴 Chara Card V3 JSON；后端解析 data.* 字段并创建角色卡。PNG tEXt 解析暂未接入。',
  }),
]

export const NOTIFICATION_FIELDS = [
  relation('user_id', '接收用户', 'users', {
    required: true,
    placeholder: '选择用户',
    relationLabelFn: (user) => `${user.name || '用户'} · ${user.email || `#${user.id}`}`,
  }),
  select('channel', '发送渠道', NOTIFICATION_CHANNELS, { default: 'in_app' }),
  text('type', '通知类型', { required: true, default: 'system', placeholder: 'system / reward / announcement' }),
  text('title', '通知标题', { required: true, full: true, placeholder: '例如：新版本上线公告' }),
  textarea('content', '通知内容', { rows: 5, placeholder: '通知正文…' }),
]

export const WALLET_ADJUST_FIELDS = [
  select('asset', '资产类型', WALLET_ASSETS, { required: true, default: 'diamonds' }),
  select('direction', '调整方向', WALLET_DIRECTIONS, { required: true, default: 'credit' }),
  number('amount', '数量', {
    required: true,
    step: 100,
    min: 100,
    help: '资产最小单位为 100，请输入 100 的正整数倍；扣减数量不能超过当前可用余额。金币发放后 30 天到期。',
  }),
  select('reason', '原因', WALLET_REASONS, { required: true, default: 'admin_adjust' }),
  textarea('description', '说明', {
    rows: 3,
    placeholder: '例如：活动奖励补发 / 手动扣减消费 / 数据修正…',
  }),
]

/* ----------------------------- 字段 / 选项展示辅助 ----------------------------- */

export function optionsForField(field, ctx = {}, values = {}) {
  if (typeof field.options === 'function') return field.options(ctx, values)
  if (Array.isArray(field.options)) return field.options
  if (field.relation) {
    const items = Array.isArray(ctx[field.relation]) ? ctx[field.relation] : []
    return items.map((item) => ({
      value: String(item.id),
      label: field.relationLabelFn
        ? field.relationLabelFn(item)
        : item[field.relationLabel || 'name'] || `#${item.id}`,
    }))
  }
  return []
}

export function optionLabel(options, value) {
  if (!Array.isArray(options)) return value
  const found = options.find((option) => String(option.value) === String(value))
  return found ? found.label : value
}
