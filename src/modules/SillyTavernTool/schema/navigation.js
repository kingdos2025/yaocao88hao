import { BellRing, Bug, LayoutDashboard, MessageSquareText, ScrollText, Sparkles } from 'lucide-react'
import { adminSectionPath } from '../../../router'
import { RESOURCES } from './resources'

/**
 * 管理工作台导航模型（唯一数据源）。
 *
 * 分组 → 菜单项 → 板块 key / 路由 / 图标 / 描述。
 * 修改菜单、层级或调整核心配置的显眼程度，只改这里；
 * 侧栏、移动端抽屉、顶栏面包屑、总览卡片都由这份配置派生。
 */

export const OVERVIEW_KEY = 'overview'

const resourceItem = (key, { label, group, countKey } = {}) => {
  const resource = RESOURCES[key]
  return {
    key,
    label: label || resource.label,
    icon: resource.icon,
    description: resource.description,
    group,
    resource: key,
    countKey: countKey === undefined ? key : countKey,
  }
}

export const WORKBENCH_GROUPS = [
  {
    label: '',
    items: [
      {
        key: OVERVIEW_KEY,
        label: '项目总览',
        icon: LayoutDashboard,
        description: '核心配置一览、配置检查与最近操作',
        group: '工作台',
        countKey: null,
      },
    ],
  },
  {
    // 核心配置放在最显眼的第一组：角色卡 / 世界书 / 预设 / 对话模型 / 生图模型 / TTS模型
    label: '核心配置',
    items: [
      resourceItem('characters', { label: '角色卡管理', group: '核心配置' }),
      resourceItem('worldbooks', { label: '世界书管理', group: '核心配置' }),
      resourceItem('presets', { label: '预设管理', group: '核心配置' }),
      resourceItem('providers', { label: '服务商管理', group: '核心配置' }),
      resourceItem('connections', { label: '对话模型管理', group: '核心配置' }),
      resourceItem('image-models', { label: '生图模型管理', group: '核心配置' }),
      resourceItem('tts-models', { label: 'TTS模型管理', group: '核心配置' }),
      {
        key: 'image-prompt',
        label: '生图提示词设置',
        icon: Sparkles,
        description: '生图提示词编译默认跟随会话当前模型，也可切换为固定的自定义服务商与模型',
        group: '核心配置',
        countKey: null,
      },
    ],
  },
  {
    label: '内容与运营',
    items: [
      resourceItem('prompts', { group: '内容与运营' }),
      resourceItem('plugins', { group: '内容与运营' }),
      resourceItem('tags', { group: '内容与运营' }),
      resourceItem('tasks', { group: '内容与运营' }),
      resourceItem('payments', { group: '内容与运营' }),
    ],
  },
  {
    label: '用户与系统',
    items: [
      resourceItem('users', { label: '用户与钱包', group: '用户与系统' }),
      {
        key: 'chats',
        label: '对话管理',
        icon: MessageSquareText,
        description: '查看用户会话与消息，支持彻底删除（含已删除回收站）',
        group: '用户与系统',
        countKey: 'chats',
      },
      resourceItem('billing-records', { label: '计费记录', group: '用户与系统', countKey: 'billing-records' }),
      {
        key: 'debugger',
        label: '对话调试器',
        icon: Bug,
        description: '记录每次调用 AI 模型的最终提示词与请求参数（仅超级管理员可用）',
        group: '用户与系统',
        countKey: null,
        superAdminOnly: true,
      },
      {
        key: 'notifications',
        label: '发送通知',
        icon: BellRing,
        description: '按用户发送站内通知并写入审计日志',
        group: '用户与系统',
        countKey: null,
      },
      {
        key: 'audit',
        label: '审计日志',
        icon: ScrollText,
        description: '管理员写操作留痕：操作人、对象、数据摘要与来源 IP',
        group: '用户与系统',
        countKey: 'audits',
      },
    ],
  },
]

/** 扁平菜单项列表（保持展示顺序） */
export const WORKBENCH_ITEMS = WORKBENCH_GROUPS.flatMap((group) =>
  group.items.map((item) => ({
    ...item,
    groupLabel: group.label || item.group,
    to: adminSectionPath(item.key),
  })),
)

/** 板块 key → 菜单项 */
export const ADMIN_SECTION_MAP = Object.fromEntries(
  WORKBENCH_ITEMS.map((item) => [item.key, item]),
)

/** 核心配置板块（总览页的核心卡片顺序） */
export const CORE_SECTION_KEYS = [
  'characters',
  'worldbooks',
  'presets',
  'providers',
  'connections',
  'image-models',
  'tts-models',
]

/**
 * 板块级数据依赖：
 * - 打开某个板块只加载它需要的资源（列表本身 + 表单 / 列展示所需的下拉关联）；
 * - 总览需要全部汇总数据；
 * - 世界书条目、钱包流水等子查询由对应面板自行加载。
 */
export const RESOURCE_DEPENDENCIES = {
  connections: ['providers'],
  'image-models': ['providers'],
  'tts-models': ['providers'],
  presets: ['connections'],
  characters: ['presets', 'worldbooks'],
  users: ['tenants'],
}

const OVERVIEW_RESOURCE_KEYS = [
  'providers',
  'connections',
  'image-models',
  'tts-models',
  'presets',
  'prompts',
  'characters',
  'worldbooks',
  'plugins',
  'tags',
  'tasks',
  'payments',
  'users',
  'tenants',
  'audits',
]

export function resourcesForSection(section) {
  if (section === OVERVIEW_KEY) return OVERVIEW_RESOURCE_KEYS
  if (section === 'notifications') return ['users']
  if (section === 'audit') return ['audits']
  if (section === 'image-prompt') return ['connections']
  if (RESOURCES[section]) {
    return [section, ...(RESOURCE_DEPENDENCIES[section] || [])]
  }
  return []
}

/** 旧版 ?tab= 与新版板块 key 的映射（dashboard 更名为 overview，其余保持一致） */
export const LEGACY_TAB_TO_SECTION = {
  dashboard: OVERVIEW_KEY,
}

/**
 * 解析当前板块：
 * - /admin/sillytavern-tool/:section → 合法即用，否则返回 null（404）；
 * - /admin/sillytavern-tool?tab=xxx → 兼容旧链接，映射到新板块；
 * - 其余根路径 → 默认总览。
 */
export function resolveAdminSection(param, search = '') {
  const key = String(param || '').trim()
  if (key) {
    return Object.prototype.hasOwnProperty.call(ADMIN_SECTION_MAP, key) ? key : null
  }
  if (search) {
    try {
      const tab = new URLSearchParams(search).get('tab')
      const mapped = LEGACY_TAB_TO_SECTION[tab] || tab
      if (mapped && Object.prototype.hasOwnProperty.call(ADMIN_SECTION_MAP, mapped)) {
        return mapped
      }
    } catch {
      /* 忽略非法 query */
    }
  }
  return OVERVIEW_KEY
}

/** 是否需要把旧版 ?tab= 链接规范化到 /:section 路径 */
export function shouldCanonicalizeLegacyTab(param, search = '') {
  if (String(param || '').trim()) return false
  if (!search) return false
  try {
    const tab = new URLSearchParams(search).get('tab')
    if (!tab) return false
    const mapped = LEGACY_TAB_TO_SECTION[tab] || tab
    return Boolean(mapped && Object.prototype.hasOwnProperty.call(ADMIN_SECTION_MAP, mapped))
  } catch {
    return false
  }
}
