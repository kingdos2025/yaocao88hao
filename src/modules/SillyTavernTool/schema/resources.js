import {
  BookOpenText,
  ContactRound,
  CreditCard,
  Image as ImageIcon,
  ListChecks,
  MessageSquareText,
  Puzzle,
  ReceiptText,
  Server,
  SlidersHorizontal,
  Tags,
  Users,
  Volume2,
} from 'lucide-react'
import { image, json, number, optionLabel, relation, select, text, textarea, toggle } from './fields'
import {
  BILLING_PURPOSES,
  BILLING_STATUSES,
  BOOK_STATUS,
  CHARACTER_GRADES,
  CHARACTER_STATUS,
  CHARACTER_VISIBILITY,
  CONNECTION_STATUS,
  PAYMENT_DRIVERS,
  PLUGIN_SOURCES,
  PROMPT_TYPES,
  PROVIDER_DRIVERS,
  PROVIDERS,
  REWARD_ASSETS,
  ROLES,
  TAG_TYPES,
  TASK_PERIODS,
  TASK_TRIGGERS,
  USER_STATUS,
} from './options'
import { fmtAmount } from './format'
import { summarizePreset } from '../presets/presetModel'

const usd = (value, digits = 6) => {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return `$${n.toFixed(digits).replace(/\.?0+$/, '')}`
}

/* ----------------------------- 资源定义（数据驱动） -----------------------------
 * 每个资源描述一个管理域：列表列、表单字段、文案与图标。
 * ResourcePanel / FormModal 依据这份 schema 渲染通用列表与表单，
 * 新增管理域时只需在此登记 + navigation.js 增加导航项。
 * ---------------------------------------------------------------------------- */

const API_KEY_FIELD = {
  name: 'api_key',
  label: 'API Key',
  type: 'password',
  full: true,
  placeholder: 'sk-…',
  help: '仅写入后端并加密保存，接口不会回显。编辑时留空表示保持现有密钥不变。',
}

/** 只读取当前所选服务商、当前模型类型的目录，三类列表互不混用。 */
const providerModelOptions = (modelType) => (ctx, values) => {
  const provider = (ctx.providers || []).find(
    (item) => String(item.id) === String(values.api_provider_id || ''),
  )
  if (!provider) return []
  const catalog = provider.models?.[modelType]
  if (Array.isArray(catalog)) {
    return catalog
      .filter((item) => item.is_available !== false)
      .map((item) => ({
        value: item.model_id,
        label:
          item.label && item.label !== item.model_id
            ? `${item.model_id} · ${item.label}`
            : item.model_id,
      }))
  }
  return []
}

const connectionResource = ({
  key,
  label,
  icon,
  description,
  modelType,
  namePlaceholder,
  pricingFields = [],
  pricingColumns = [],
  formHint,
}) => ({
  key,
  label,
  singular: label,
  icon,
  testable: true,
  description,
  fields: [
    text('name', '模型名称', { required: true, placeholder: namePlaceholder }),
    relation('api_provider_id', '服务商', 'providers', {
      required: true,
      placeholder: '请选择服务商',
      resetOnChange: ['default_model'],
      relationLabelFn: (provider) =>
        `${provider.name} · ${optionLabel(PROVIDERS, provider.driver)}${provider.status === 'active' ? '' : '（服务商已停用）'}`,
      help: '服务商地址、API Key 和可用模型目录统一在「服务商管理」维护。',
    }),
    select('status', '状态', CONNECTION_STATUS, { default: 'active' }),
    number('priority', '优先级', { default: 100, help: '数值越小越优先' }),
    select('default_model', '上游模型', null, {
      required: true,
      full: true,
      placeholder: '请先选择服务商',
      options: providerModelOptions(modelType),
      help:
        modelType === 'chat'
          ? '这里只列出所选服务商的对话模型目录；不会混入图片或语音模型。'
          : modelType === 'image'
            ? '这里只列出所选服务商的图片模型目录；不会混入对话或语音模型。'
            : '这里只列出所选服务商的语音模型目录；不会混入对话或图片模型。',
    }),
    ...pricingFields,
  ],
  columns: [
    { key: 'name', label: '名称', primary: true, sub: 'provider_name' },
    { key: 'provider', label: '服务商', options: PROVIDERS },
    { key: 'default_model', label: '模型' },
    { key: 'status', label: '状态', badge: true, options: CONNECTION_STATUS },
    { key: 'has_api_key', label: '密钥', boolLabels: ['未配置', '已配置'], badge: true },
    { key: 'priority', label: '优先级' },
    ...pricingColumns,
  ],
  formHint,
})

export const RESOURCES = {
  providers: {
    key: 'providers',
    label: 'AI 服务商',
    singular: '服务商',
    icon: Server,
    testable: true,
    description: '集中管理服务商账号、各类型 API 地址与加密 Key，并维护可添加的对话 / 图片 / 语音模型目录；模型条目只从这里已登记的模型中选择。',
    fields: [
      text('name', '服务商名称', { required: true, placeholder: '例如：RBQ · 绒布球' }),
      select('driver', '接口驱动', PROVIDER_DRIVERS, {
        required: true,
        default: 'custom',
        help: '决定调用协议；RBQ / MiniMax / OpenAI 兼容等不同驱动对应各自接口格式。',
      }),
      select('status', '服务商状态', CONNECTION_STATUS, {
        default: 'active',
        help: '停用后，该服务商下的所有模型都不可用于新调用。',
      }),
      text('base_url', '服务商根地址 Base URL', {
        full: true,
        placeholder: '例如：https://gnai.rbq.my',
        help: '保存服务商根地址；不同模型类型使用的 Base URL 可在下方分别覆盖。',
      }),
      text('chat_base_url', '对话 Base URL', {
        placeholder: '可选，例如 https://gnai.rbq.my/v1',
        help: '仅对话模型使用；留空回退服务商根地址。',
      }),
      text('image_base_url', '生图 Base URL', {
        placeholder: '可选；留空回退根地址',
        help: '仅图片模型使用，不会用于对话或语音。',
      }),
      text('tts_base_url', '语音 Base URL', {
        placeholder: '可选；留空回退根地址',
        help: '仅语音模型使用，不会用于对话或图片。',
      }),
      {
        name: 'chat_models',
        label: '对话模型目录',
        type: 'tags',
        full: true,
        placeholder: '用逗号或换行分隔，例如 gemini-4-carbon, deepseek-v4.1-flash',
        help: '只出现在新增对话模型的下拉列表；不会混入图片或语音列表。添加模型时从这里选择，不要为每个模型重复配置服务商或 Key。',
      },
      {
        name: 'image_models',
        label: '图片模型目录',
        type: 'tags',
        full: true,
        placeholder: '用逗号或换行分隔，例如 nai-diffusion-5-full, image-01',
        help: '只出现在新增生图模型的下拉列表，与对话 / 语音目录相互独立。',
      },
      {
        name: 'tts_models',
        label: '语音模型目录',
        type: 'tags',
        full: true,
        placeholder: '用逗号或换行分隔，例如 tts-1, tts-1-hd, speech-2.8-hd',
        help: '只出现在新增 TTS / 语音模型的下拉列表，与对话 / 图片目录相互独立。',
      },
      API_KEY_FIELD,
    ],
    columns: [
      { key: 'name', label: '服务商', primary: true, sub: 'base_url' },
      { key: 'driver', label: '驱动', options: PROVIDER_DRIVERS },
      { key: 'status', label: '状态', badge: true, options: CONNECTION_STATUS },
      { key: 'has_api_key', label: 'Key', boolLabels: ['未配置', '已配置'], badge: true },
      {
        key: 'models_count',
        label: '模型目录',
        render: (item) =>
          `对话 ${Number(item.models_count?.chat || 0)} · 图片 ${Number(item.models_count?.image || 0)} · 语音 ${Number(item.models_count?.tts || 0)}`,
      },
      { key: 'last_tested_at', label: '最近测试', date: true },
    ],
    formHint: '服务商信息与 API Key 只保存在服务商表；编辑时 Key 留空不会覆盖现有密钥。新增模型请前往对应的对话 / 生图 / TTS 模型管理，从该服务商相应类型的目录中选择。',
  },

  connections: connectionResource({
    key: 'connections',
    label: '对话模型',
    icon: MessageSquareText,
    description: '从已配置服务商的对话模型目录中选择要售卖的模型，并维护输入 / 输出 token 收费价；只读取所选服务商的对话列表。',
    modelType: 'chat',
    namePlaceholder: '例如：DeepSeek V4.1（RBQ）',
    pricingFields: [
      number('input_price', '输入收费价（USD / 1M tokens）', {
        min: 0,
        step: 0.000001,
        placeholder: '例如 0.15',
        help: '每百万输入 token 向用户收取的 USD；直接填最终收费价，不另乘倍率。启用计费且连接启用时必填。',
      }),
      number('output_price', '输出收费价（USD / 1M tokens）', {
        min: 0,
        step: 0.000001,
        placeholder: '例如 0.60',
        help: '每百万输出 token 向用户收取的 USD；直接填最终收费价。',
      }),
      number('cache_read_price', '缓存命中收费价（USD / 1M tokens）', {
        min: 0,
        step: 0.000001,
        placeholder: '可选，留空按输入价',
        help: '上游返回缓存命中 input tokens 时按此价计算；留空回退输入收费价。',
      }),
      number('cache_write_price', '缓存写入收费价（USD / 1M tokens）', {
        min: 0,
        step: 0.000001,
        placeholder: '可选，留空按输入价',
        help: '上游返回缓存写入 tokens 时按此价计算；留空回退输入收费价。',
      }),
      toggle('billing_enabled', '启用按量计费', {
        default: true,
        help: '必须打开并保存，填写的收费价才会生效；只填价格但关闭本开关时，前台调用会提示未配置启用的计费价格。',
      }),
    ],
    pricingColumns: [
      { key: 'input_price', label: '输入 /1M', render: (item) => usd(item.input_price) },
      { key: 'output_price', label: '输出 /1M', render: (item) => usd(item.output_price) },
      { key: 'billing_enabled', label: '计费', badge: true, boolLabels: ['停用', '启用'] },
    ],
    formHint: '对话模型只用于聊天、翻译与预设。Base URL 和 API Key 来自所选服务商；收费价直接填写用户最终收费价（USD / 1M tokens），启用计费且状态启用时必填。',
  }),

  'image-models': connectionResource({
    key: 'image-models',
    label: '生图模型',
    icon: ImageIcon,
    description: '从服务商的图片模型目录中选择生图模型并维护每张售价；该下拉只读取图片模型，不会出现对话或语音模型。',
    modelType: 'image',
    namePlaceholder: '例如：NovelAI V5 Full（RBQ）',
    pricingFields: [
      number('unit_price', '每张图片收费价（USD / 张）', {
        min: 0,
        step: 0.000001,
        placeholder: '例如 0.0035',
        help: '每成功生成 1 张图片向用户收取的 USD；按成功张数结算，直接填最终收费价。启用计费且连接启用时必填。',
      }),
      toggle('billing_enabled', '启用按量计费', {
        default: true,
        help: '必须打开并保存，填写的收费价才会生效；只填价格但关闭本开关时，前台调用会提示未配置启用的计费价格。',
      }),
    ],
    pricingColumns: [
      { key: 'unit_price', label: '计费', render: (item) => (item.unit_price === null || item.unit_price === undefined || item.unit_price === '' ? '—' : `${usd(item.unit_price)} / 张`) },
      { key: 'billing_enabled', label: '状态', badge: true, boolLabels: ['停用', '启用'] },
    ],
    formHint: '生图模型只用于图像生成。Base URL 与 API Key 来自所选服务商；启用计费时按成功张数 × 每张收费价结算（USD）。',
  }),

  'tts-models': connectionResource({
    key: 'tts-models',
    label: 'TTS模型',
    icon: Volume2,
    description: '从服务商的语音模型目录中选择 TTS 模型并维护按秒计费价；该下拉只读取语音模型，不会出现对话或图片模型。',
    modelType: 'tts',
    namePlaceholder: '例如：标准实景（RBQ tts-1）',
    pricingFields: [
      number('unit_seconds', '计费时长（秒）', {
        min: 1,
        step: 1,
        default: 10,
        placeholder: '例如 10',
        help: '按多少秒为一个计费单位；例如填 10，下方的价格就是「每 10 秒收费多少 USD」。',
      }),
      number('unit_price', '该时长收费价（USD）', {
        min: 0,
        step: 0.000001,
        placeholder: '例如 0.01',
        help: '每个「计费时长」周期向用户收取的 USD。例如计费时长填 10 秒、此处填 0.01，即每 10 秒收 $0.01（约 $0.001/秒）；保存后按音频实际时长（毫秒）结算。',
      }),
      toggle('billing_enabled', '启用按量计费', {
        default: true,
        help: '必须打开并保存，填写的收费价才会生效；只填价格但关闭本开关时，前台调用会提示未配置启用的计费价格。',
      }),
    ],
    pricingColumns: [
      {
        key: 'unit_price',
        label: '计费',
        render: (item) =>
          item.unit_price === null || item.unit_price === undefined || item.unit_price === ''
            ? '—'
            : `${usd(item.unit_price)} / ${Math.max(1, Number(item.unit_seconds) || 1)} 秒`,
      },
      { key: 'billing_enabled', label: '状态', badge: true, boolLabels: ['停用', '启用'] },
    ],
    formHint: '语音模型只用于 TTS 合成与聊天朗读。Base URL、API Key 来自所选服务商；按实际生成音频时长折合计费秒数，例如每 10 秒收 $0.01。',
  }),

  'billing-records': {
    key: 'billing-records',
    label: '计费记录',
    singular: '计费记录',
    icon: ReceiptText,
    description: 'AI 调用的预授权与结算审计：用量来源、扣款金币 / 钻石、实收金额与异常。',
    canCreate: false,
    canEdit: false,
    canDelete: false,
    fields: [],
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'model', label: '模型 / 用户', primary: true, sub: 'user.email' },
      { key: 'purpose', label: '用途', badge: true, options: BILLING_PURPOSES },
      { key: 'status', label: '状态', badge: true, options: BILLING_STATUSES },
      {
        key: 'total_tokens',
        label: '用量',
        render: (item) => {
          if (Number(item.total_tokens) > 0) return `${Number(item.total_tokens).toLocaleString('zh-CN')} tokens`
          if (Number(item.unit_count) > 0) {
            return `${Number(item.unit_count).toLocaleString('zh-CN')} ${item.unit_label === 'image' ? '张' : item.unit_label === 'second' ? '秒' : '千字符'}`
          }
          return item.usage_source === 'estimated' ? '预估' : '—'
        },
      },
      {
        key: 'rounded_points',
        label: '扣点 / 实收',
        render: (item) => {
          const coins = Number(item.charged_coins || 0)
          const diamonds = Number(item.charged_diamonds || 0)
          const parts = []
          if (coins > 0) parts.push(`${coins.toLocaleString('zh-CN')} 金币`)
          if (diamonds > 0) parts.push(`${diamonds.toLocaleString('zh-CN')} 钻石`)
          const detail = item.status === 'held'
            ? `预授权 ${Number(item.held_coins || 0).toLocaleString('zh-CN')} 金币 + ${Number(item.held_diamonds || 0).toLocaleString('zh-CN')} 钻石`
            : parts.length ? parts.join(' + ') : '0'
          return `${Number(item.rounded_points || 0).toLocaleString('zh-CN')} 点 · ${detail} · ${usd(item.revenue_usd, 4)}`
        },
      },
      {
        key: 'usage_source',
        label: '用量来源',
        render: (item) => ({ upstream: '上游真实', estimated: '服务端估算', actual: '实际用量', timeout: '超时中断（输入+500）' }[item.usage_source] || '—'),
      },
      { key: 'created_at', label: '时间', date: true },
    ],
    formHint: '计费记录只读；每次调用先生成预授权（held），成功按真实用量结算（settled），失败或取消释放冻结（released / failed）。实收金额按扣点 ÷ 10,000 折算 USD。',
  },

  presets: {
    key: 'presets',
    label: '模型预设',
    singular: '模型预设',
    icon: SlidersHorizontal,
    description: '采样参数、提示词序列、system prompt 与历史后指令；对应 SillyTavern 的 OpenAI Settings / Preset。',
    editor: 'preset',
    wideForm: true,
    fields: [
      text('name', '预设名称', { required: true, placeholder: '例如：角色扮演 · 均衡' }),
      relation('api_connection_id', '对话模型连接', 'connections', { placeholder: '未绑定' }),
      text('description', '描述', { full: true, placeholder: '这份预设的用途说明' }),
      toggle('is_default', '设为默认预设'),
      toggle('is_public', '对租户公开'),
      json('parameters', '生成参数（JSON）', {
        rows: 5,
        placeholder: '{ "temperature": 0.8, "top_p": 0.95, "max_tokens": 1024 }',
        help: '对应 OpenAI Settings 的 temperature / top_p / top_k / repetition_penalty 等字段。',
      }),
      textarea('system_prompt', '主系统提示词', {
        rows: 5,
        placeholder: '角色扮演指令、写作风格与边界约束…',
      }),
      json('prompts', '提示词列表（JSON）', {
        rows: 5,
        placeholder: '[ { "identifier": "main", "name": "Main Prompt", "content": "..." } ]',
      }),
      json('prompt_order', '提示词顺序（JSON）', {
        rows: 4,
        placeholder: '[ { "identifier": "main", "enabled": true } ]',
      }),
      textarea('post_history_instructions', '历史后指令', { rows: 4 }),
      textarea('impersonation_prompt', '扮演用户提示词', { rows: 3 }),
      text('continue_postfix', '续写后缀', { full: true, placeholder: '例如：继续上一条回复' }),
    ],
    columns: [
      { key: 'name', label: '预设名称', primary: true, sub: 'description' },
      {
        key: 'api_connection_id',
        label: '对话模型连接',
        relation: 'connections',
        relationLabel: 'name',
      },
      {
        key: 'prompts',
        label: '提示词',
        nowrap: true,
        render: (item) => {
          const usage = summarizePreset(item)
          if (!usage.total) return '默认顺序'
          return `${usage.enabled} / ${usage.total} 启用`
        },
      },
      { key: 'is_default', label: '默认', badge: true, boolLabels: ['否', '是'] },
    ],
    formHint: '预设同时保存生成参数与提示词编排，可直接沿用 SillyTavern 的 JSON 结构。',
  },

  prompts: {
    key: 'prompts',
    label: '提示词模板',
    singular: '提示词模板',
    icon: MessageSquareText,
    description: '可复用的 system / user / impersonation 等提示词模板。',
    wideForm: true,
    fields: [
      text('name', '模板名称', { required: true, placeholder: '例如：角色卡 · 系统提示' }),
      select('type', '类型', PROMPT_TYPES, { default: 'system' }),
      number('sort_order', '排序', { default: 0 }),
      toggle('is_active', '启用', { default: true }),
      textarea('content', '模板内容', {
        required: true,
        rows: 9,
        placeholder: '你正在扮演 {{char}}，请始终保持角色设定…',
      }),
      json('variables', '变量（JSON）', {
        rows: 3,
        placeholder: '{ "char": "{{char}}", "user": "{{user}}" }',
      }),
    ],
    columns: [
      { key: 'name', label: '模板名称', primary: true },
      { key: 'type', label: '类型', badge: true, options: PROMPT_TYPES },
      { key: 'is_active', label: '状态', badge: true, boolLabels: ['停用', '启用'] },
      { key: 'sort_order', label: '排序' },
      { key: 'updated_at', label: '更新时间', date: true },
    ],
    formHint: '模板内容可以是长文本，变量用于记录模板期望接收的占位符。',
  },

  characters: {
    key: 'characters',
    label: '角色卡',
    singular: '角色卡',
    icon: ContactRound,
    description: 'Chara Card V3 全字段：描述、首条消息、示例对话、系统提示词、备用开场白与标签。',
    wideForm: true,
    fields: [
      text('name', '角色名', { required: true, placeholder: '角色卡名称' }),
      text('character_version', '角色版本', { placeholder: '1.0' }),
      select('grade', '卡片评级', CHARACTER_GRADES, {
        placeholder: '无评级',
        help: '前端卡片稀有度：无评级 / R / SR / SSR / UR；仅管理员可编辑。',
      }),
      select('status', '状态', CHARACTER_STATUS, { default: 'draft' }),
      select('visibility', '可见性', CHARACTER_VISIBILITY, { default: 'private' }),
      toggle('nsfw', 'NSFW'),
      text('language', '语言', { placeholder: 'zh-CN', default: 'zh' }),
      image('cover_url', '封面图片', {
        uploadScope: 'characters',
        placeholder: '上传封面图片，或粘贴图片 URL',
        help: '支持 JPG / PNG / WebP / GIF（≤ 8MB）；保存后用于前台角色封面展示。',
      }),
      image('avatar_url', '头像图片', {
        uploadScope: 'characters',
        placeholder: '上传头像图片，或粘贴图片 URL',
        help: '可选；未设置封面时头像会作为角色卡图片兜底，导入 PNG 角色卡会自动填充。',
      }),
      textarea('play_guide', '游玩攻略（用户可见）', {
        rows: 5,
        help: '展示在用户端角色卡与对话页的「游玩攻略」；不会发送给模型，请勿填写提示词。',
      }),
      textarea('image_appearance', '生图外观设定（仅作者 / 管理员）', {
        rows: 4,
        help: '供 AI 生图提示词编译参考：发色、瞳色、服装、体型、标志物等稳定外观锚点；不会下发给普通用户，留空时回退角色描述与性格。',
      }),
      textarea('description', '角色描述（提示词）', {
        rows: 5,
        help: '角色卡提示词字段，仅用于模型组装，不会下发给普通用户端。',
      }),
      textarea('personality', '性格', { rows: 3 }),
      textarea('scenario', '场景', { rows: 3 }),
      textarea('first_mes', '首条消息', { rows: 5 }),
      textarea('mes_example', '示例对话（<START>）', { rows: 5 }),
      textarea('system_prompt', '角色专属系统提示词', { rows: 5 }),
      textarea('post_history_instructions', '历史后指令', { rows: 4 }),
      textarea('creator_notes', '创作者备注（仅后台与作者可见）', {
        rows: 3,
        help: '内部创作备注，不下发给普通用户端；用户可见内容请填写「游玩攻略」。',
      }),
      json('alternate_greetings', '备用开场白（JSON 字符串数组）', {
        rows: 4,
        placeholder: '[ "备用开场白 1", "备用开场白 2" ]',
      }),
      json('tags_raw', '标签（JSON 字符串数组）', {
        rows: 3,
        placeholder: '[ "奇幻", "剧情" ]',
      }),
      relation('default_preset_id', '默认模型预设', 'presets', { placeholder: '未绑定' }),
      relation('default_world_book_id', '默认世界书', 'worldbooks', { placeholder: '未绑定' }),
    ],
    columns: [
      {
        key: 'cover_url',
        label: '封面',
        thumbnail: true,
        fallbackKey: 'avatar_url',
      },
      { key: 'name', label: '角色名', primary: true, sub: 'character_version' },
      { key: 'grade', label: '卡片评级', render: (item) => item.grade || '无评级' },
      { key: 'status', label: '状态', badge: true, options: CHARACTER_STATUS },
      { key: 'visibility', label: '可见性', badge: true, options: CHARACTER_VISIBILITY },
      { key: 'tags_raw', label: '标签', list: true },
      { key: 'updated_at', label: '更新时间', date: true },
    ],
    formHint: '支持直接新增、上传封面 / 头像、配置卡片评级与游玩攻略，也可以通过「导入文件」导入 SillyTavern 角色卡。',
  },

  worldbooks: {
    key: 'worldbooks',
    label: '世界书',
    singular: '世界书',
    icon: BookOpenText,
    description: 'SillyTavern worldinfo：世界书与关键词条目、常驻注入、深度与概率。',
    wideForm: true,
    fields: [
      text('name', '世界书名称', { required: true, placeholder: '例如：王国编年史' }),
      select('status', '状态', BOOK_STATUS, { default: 'draft' }),
      toggle('is_public', '公开'),
      image('cover_url', '封面图片', {
        uploadScope: 'worldbooks',
        placeholder: '上传封面图片，或粘贴图片 URL',
        help: '支持 JPG / PNG / WebP / GIF（≤ 8MB）；用于世界书封面展示。',
      }),
      text('spec', '规格', { placeholder: 'lorebook_v2' }),
      text('spec_version', '规格版本', { placeholder: '2.0' }),
      textarea('description', '描述', { rows: 4 }),
      json('settings', '世界书设置（JSON）', {
        rows: 4,
        placeholder: '{ "scan_depth": 4, "token_budget": 2048, "recursive_scanning": false }',
      }),
    ],
    columns: [
      { key: 'cover_url', label: '封面', thumbnail: true },
      { key: 'name', label: '世界书', primary: true, sub: 'description' },
      {
        key: 'entries',
        label: '条目',
        render: (item) => `${Array.isArray(item.entries) ? item.entries.length : 0} 条`,
      },
      { key: 'is_public', label: '公开', badge: true, boolLabels: ['否', '是'] },
      { key: 'status', label: '状态', badge: true, options: BOOK_STATUS },
      { key: 'created_at', label: '创建时间', date: true },
    ],
    formHint: '支持上传封面图片；创建世界书后，在列表行内点击「条目」维护关键词与注入内容。',
  },

  plugins: {
    key: 'plugins',
    label: '插件',
    singular: '插件',
    icon: Puzzle,
    description: '扩展目录与启用状态；对应 SillyTavern extensions / third-party plugins。',
    wideForm: true,
    fields: [
      text('code', '插件编码', { required: true, placeholder: '例如：minimax-tts' }),
      text('name', '插件名称', { required: true, placeholder: '例如：MiniMax 语音朗读' }),
      text('version', '版本', { placeholder: '1.0.0' }),
      text('author', '作者', { placeholder: '可选' }),
      text('install_path', '安装路径', { full: true, placeholder: '例如：data/default-user/extensions/…' }),
      select('source', '来源', PLUGIN_SOURCES, { default: 'builtin' }),
      toggle('enabled', '启用'),
      textarea('description', '描述', { rows: 3 }),
      json('config', '默认配置（JSON）', {
        rows: 4,
        placeholder: '{ "option": "value" }',
      }),
      json('permissions', '权限（JSON）', {
        rows: 3,
        placeholder: '[ "network", "storage" ]',
      }),
    ],
    columns: [
      { key: 'name', label: '插件', primary: true, sub: 'code' },
      { key: 'source', label: '来源', badge: true, options: PLUGIN_SOURCES },
      { key: 'version', label: '版本' },
      { key: 'enabled', label: '状态', badge: true, boolLabels: ['停用', '启用'] },
      { key: 'author', label: '作者' },
    ],
    formHint: '插件开关也可在列表行内直接切换；行内切换同样会写入审计日志。',
  },

  tags: {
    key: 'tags',
    label: '标签',
    singular: '标签',
    icon: Tags,
    description: '角色 / 世界书 / 通用标签的色彩与分类。',
    fields: [
      text('name', '标签名称', { required: true, placeholder: '例如：奇幻' }),
      text('slug', 'Slug', { placeholder: 'fantasy（留空由后端生成）' }),
      select('type', '类型', TAG_TYPES, { default: 'general' }),
      text('color', '颜色', { placeholder: '#9d86fd' }),
    ],
    columns: [
      { key: 'name', label: '标签名称', primary: true, sub: 'slug' },
      { key: 'type', label: '类型', badge: true, options: TAG_TYPES },
      { key: 'color', label: '颜色' },
      { key: 'usage_count', label: '使用次数' },
    ],
    formHint: '标签列表来自公共 /tags 接口，新增 / 编辑 / 删除走管理员端点。',
  },

  tasks: {
    key: 'tasks',
    label: '成长任务',
    singular: '任务',
    icon: ListChecks,
    description: '任务周期、触发条件、目标值与金币奖励（金币 30 天有效；钻石只能充值）。',
    wideForm: true,
    fields: [
      text('code', '任务编码', { required: true, placeholder: '例如：daily_chat_3' }),
      text('title', '任务标题', { required: true, placeholder: '每日与角色对话 3 次' }),
      text('group_name', '分组', { placeholder: '聊天 / 创作 / 社区' }),
      select('period', '周期', TASK_PERIODS, { default: 'daily' }),
      select('trigger_type', '触发方式', TASK_TRIGGERS, { default: 'manual' }),
      select('reward_asset', '奖励类型', REWARD_ASSETS, { default: 'coins' }),
      number('reward_amount', '奖励金币数量', { default: 0, min: 0, step: 100, help: '必须为 100 的整数倍；金币每次发放独立 30 天有效。' }),
      number('target_value', '目标值', { default: 1 }),
      number('sort_order', '排序', { default: 0 }),
      toggle('vip_only', '仅 VIP 可领'),
      toggle('is_active', '启用', { default: true }),
      textarea('description', '任务说明', { rows: 3 }),
      json('trigger_config', '触发配置（JSON）', {
        rows: 3,
        placeholder: '{ "count": 3 }',
      }),
    ],
    columns: [
      { key: 'title', label: '任务', primary: true, sub: 'code' },
      { key: 'group_name', label: '分组' },
      {
        key: 'reward_amount',
        label: '奖励',
        render: (item) =>
          `${Number(item.reward_amount) || 0} ${item.reward_asset === 'diamonds' ? '钻石' : '金币'}`,
      },
      { key: 'period', label: '周期', badge: true, options: TASK_PERIODS },
      { key: 'is_active', label: '状态', badge: true, boolLabels: ['停用', '启用'] },
      { key: 'vip_only', label: 'VIP', badge: true, boolLabels: ['否', '是'] },
    ],
    formHint: '任务通过 trigger_type + trigger_config 描述进度来源；奖励仅支持金币且为 100 的整数倍。金币每次领取生成独立批次，30 天后过期；钻石只能充值获得。',
  },

  payments: {
    key: 'payments',
    label: '支付渠道',
    singular: '支付渠道',
    icon: CreditCard,
    description: 'USDT (TRC-20) 链上收款 / Stripe / 支付宝 / 微信 / PayPal 等渠道配置，敏感配置加密落库且不回显。新增 USDT 渠道后用户侧充值页即出现 USDT 支付。',
    wideForm: true,
    fields: [
      text('code', '渠道编码', { required: true, placeholder: '例如：stripe_main' }),
      text('name', '渠道名称', { required: true, placeholder: '例如：Stripe 主通道' }),
      select('driver', '驱动', PAYMENT_DRIVERS, { default: 'manual' }),
      number('priority', '优先级', { default: 100 }),
      toggle('enabled', '启用'),
      toggle('sandbox', '沙盒模式', { default: true }),
      json('currencies', '币种（JSON）', {
        rows: 2,
        placeholder: '[ "CNY", "USD" ]',
      }),
      json('config', '渠道配置（JSON）', {
        rows: 5,
        keepOnEdit: true,
        placeholder: '{ "wallet_address": "T…", "rate": 1, "confirmations": 19, "network": "TRC20" }',
        help: '只写不读：已保存的配置不会回显。USDT (TRC-20) 需填 wallet_address（TRON 收款地址 T 开头 34 位）；可选 rate（1 USDT 折合 USD，默认 1）、confirmations（确认数，默认 19）、contract（默认主网 USDT 合约）、api_base / api_key（TronGrid 可选）。编辑时留空表示保持原配置不变。',
      }),
    ],
    columns: [
      { key: 'name', label: '渠道', primary: true, sub: 'code' },
      { key: 'driver', label: '驱动', badge: true, options: PAYMENT_DRIVERS },
      { key: 'enabled', label: '状态', badge: true, boolLabels: ['停用', '启用'] },
      { key: 'sandbox', label: '沙盒', badge: true, boolLabels: ['否', '是'] },
      { key: 'priority', label: '优先级' },
    ],
    formHint: '渠道配置密文只写不读。编辑时 JSON 留空会保持原值，不会被清空。',
  },

  users: {
    key: 'users',
    label: '用户',
    singular: '用户',
    icon: Users,
    description: '账号角色、状态、租户、等级、基础资料，以及钱包余额（钻石 / 金币）与消费流水管理。',
    canCreate: false,
    fields: [
      text('name', '昵称', { placeholder: '用户昵称' }),
      text('phone', '手机号', { placeholder: '可选' }),
      select('role', '角色', ROLES),
      select('status', '账号状态', USER_STATUS),
      relation('tenant_id', '所属租户', 'tenants', { placeholder: '平台全局' }),
      number('level', '等级', { help: '0–∞；超级管理员默认 0' }),
      text('level_name', '等级称号', { placeholder: '例如：初入朱门' }),
    ],
    columns: [
      { key: 'name', label: '用户', primary: true, sub: 'email' },
      { key: 'role', label: '角色', badge: true, options: ROLES },
      { key: 'status', label: '状态', badge: true, options: USER_STATUS },
      { key: 'tenant_id', label: '租户', relation: 'tenants', relationLabel: 'name' },
      { key: 'level', label: '等级' },
      {
        key: 'wallet.diamonds',
        label: '钻石',
        render: (item) => fmtAmount(item.wallet?.diamonds ?? item.diamonds ?? 0),
      },
      {
        key: 'wallet.coins',
        label: '金币',
        render: (item) => fmtAmount(item.wallet?.coins ?? item.coins ?? 0),
      },
    ],
    formHint:
      '钱包余额请在用户列表点击「钱包」进入钱包与消费记录管理（调整会同步写流水与审计日志）；当前登录账号不允许删除，修改自己的角色或禁用自己会让你失去管理台访问权限。',
  },
}
