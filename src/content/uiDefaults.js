/**
 * 前端界面默认项（不涉及业务数据）：
 * - presetPrompts：对话页快捷提示词芯片；
 * - milestoneDays：任务中心「聊天里程碑」的星期缩写；
 * - settingsSections：设置页偏好项表单结构（字段与后端 users.preferences 对齐）。
 */

export const presetPrompts = [
  '（主动帮忙“整理”） “你衣服后面卷起来了。” （伸手去拉）',
  '（故意提醒） “今天天气不错……你那边呢？”',
  '（直接点破） “其实我早就注意到了。” （抬眼看着她）',
  '（老实坐着，不说话） （认真听你讲完）',
]

export const milestoneDays = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export const settingsSections = [
  {
    title: '语言',
    items: [
      {
        key: 'language',
        label: '语言',
        control: 'select',
        options: [
          { value: 'zh-CN', label: '简体中文' },
          { value: 'zh-TW', label: '繁體中文' },
          { value: 'en', label: 'English' },
        ],
      },
    ],
  },
  {
    title: '显示',
    items: [
      {
        key: 'theme',
        label: '主题',
        control: 'select',
        options: [
          { value: 'dark', label: '深色' },
          { value: 'system', label: '跟随系统' },
        ],
      },
      { key: 'background_effects', label: '背景特效', desc: '切换个人页面的背景动画效果', control: 'switch' },
      { key: 'show_nsfw', label: '显示 NSFW 图片', desc: '开启后将显示成人内容图片（作用于发现页筛选）', control: 'switch' },
    ],
  },
  {
    title: '通知与提醒',
    items: [
      { key: 'haptic_feedback', label: '触感反馈', desc: '点击和交互时提供振动反馈（仅移动端）', control: 'switch' },
      { key: 'push_notifications', label: '接收提醒推送', desc: '接收充值提醒、角色推荐等通知', control: 'switch' },
    ],
  },
]
