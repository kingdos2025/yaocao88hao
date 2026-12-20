/**
 * 前端静态 UI 数据：导航配置、空状态文案与占位头像生成器。
 * 业务数据（角色卡 / 世界书 / 任务等）全部来自后端 API，不再保留本地占位数据。
 */

const palettes = [
  ['#3b2a6b', '#8e6fe8', '#f7b8d8'],
  ['#1f3a5f', '#4a90d9', '#a7d8ff'],
  ['#5a2a3a', '#d96f8f', '#ffc4d6'],
  ['#2a4a3a', '#5fc98a', '#c8f5d8'],
  ['#4a3a1f', '#d9a24a', '#ffe0a7'],
  ['#3a2a5a', '#7a5fd9', '#d6c4ff'],
  ['#5a2a5a', '#c45fd0', '#ffc4f5'],
  ['#1f4a4a', '#4ac4c4', '#b8f0f0'],
]

/** 生成中性渐变 SVG 占位图（角色缺少封面 / 头像时使用，避免外部图片依赖） */
export function avatarSvg(seed, label) {
  const [a, b, c] = palettes[Math.abs(Number(seed) || 0) % palettes.length]
  const id = `g${seed}`
  return `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="360" height="540" viewBox="0 0 360 540">
  <defs>
    <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${a}"/>
      <stop offset="0.55" stop-color="${b}"/>
      <stop offset="1" stop-color="${c}"/>
    </linearGradient>
    <radialGradient id="${id}r" cx="0.5" cy="0.32" r="0.62">
      <stop offset="0" stop-color="${c}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${a}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="360" height="540" fill="url(#${id})"/>
  <rect width="360" height="540" fill="url(#${id}r)"/>
  <ellipse cx="180" cy="186" rx="66" ry="74" fill="rgba(255,255,255,0.26)"/>
  <ellipse cx="180" cy="166" rx="78" ry="58" fill="rgba(255,255,255,0.16)"/>
  <path d="M58 540 Q180 336 302 540 Z" fill="rgba(255,255,255,0.20)"/>
  <path d="M180 246 L150 342 L210 342 Z" fill="rgba(255,255,255,0.10)"/>
  <text x="180" y="474" text-anchor="middle" font-family="sans-serif" font-size="30" fill="rgba(255,255,255,0.82)" font-weight="700" letter-spacing="2">${label}</text>
</svg>`)}`
}

/** 发现页分类 tab 配置 */
export const sortTabs = [
  { key: 'official', label: '官方', icon: 'shield' },
  { key: 'discover', label: '发现', icon: 'compass' },
  { key: 'rank', label: '榜单', icon: 'trophy' },
  { key: 'latest', label: '最新', icon: 'clock' },
  { key: 'husband', label: '老公', icon: 'sparkles' },
]

/** 前台客户端侧栏导航（管理工作台使用自己的菜单，不使用这份配置） */
export const sidebarGroups = [
  {
    label: '游玩',
    items: [
      { key: 'home', label: '首页', icon: 'home', href: '/' },
      { key: 'recent', label: '最近对话', icon: 'chat', href: '/chat' },
      { key: 'roles', label: '我的角色', icon: 'pen', href: '/studio/list' },
      { key: 'achievements', label: '解锁成就', icon: 'achievements', href: '/achievements' },
    ],
  },
  {
    label: '社区',
    items: [{ key: 'rank', label: '排行榜', icon: 'trophy', href: '/profile/leaderboard' }],
  },
  {
    label: '账户',
    items: [
      { key: 'vip', label: '会员中心', icon: 'crown', href: '/profile/membership?tab=membership&from=nav_membership' },
      { key: 'tasks', label: '任务中心', icon: 'gift', href: '/profile/tasks' },
      { key: 'ambassador', label: '大使中心', icon: 'users', href: '/profile/ambassador' },
      { key: 'settings', label: '设置', icon: 'settings', href: '/profile/settings' },
    ],
  },
]

export const emptyStates = {
  home: { title: '首页', desc: '欢迎回来，今天想和谁聊聊？', icon: 'home' },
  recent: { title: '最近对话', desc: '你还没有开始任何对话，去发现页挑一个角色吧。', icon: 'chat' },
  draw: { title: '绘图', desc: '用文字描绘你心中的画面，稍后即可生成。', icon: 'sparkles' },
  roles: { title: '我的角色', desc: '你创建的角色会显示在这里。', icon: 'pen' },
  rank: { title: '排行榜', desc: '热门角色榜单即将上线。', icon: 'trophy' },
  vip: { title: '会员中心', desc: '解锁更多专属权益。', icon: 'crown' },
  tasks: { title: '任务中心', desc: '完成任务领取奖励。', icon: 'gift' },
  ambassador: { title: '大使中心', desc: '成为药草88号大使，分享你的创作。', icon: 'users' },
  settings: { title: '设置', desc: '管理你的账户与偏好。', icon: 'settings' },
}

export const bottomTabs = [
  { key: 'home', label: '首页', icon: 'home', href: '/' },
  { key: 'recent', label: '聊天', icon: 'chat', href: '/chat' },
  { key: 'achievements', label: '成就', icon: 'achievements', href: '/achievements' },
  { key: 'me', label: '我的', icon: 'user', href: '/profile' },
]
