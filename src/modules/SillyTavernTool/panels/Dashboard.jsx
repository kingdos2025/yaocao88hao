import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BellRing,
  BookOpenText,
  Cable,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  ContactRound,
  CreditCard,
  Image as ImageIcon,
  ListChecks,
  MessageSquareText,
  Puzzle,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Tags,
  Users,
  Volume2,
} from 'lucide-react'
import { ADMIN_SECTION_MAP, actionLabel, actionTone, fmtDateTime, optionLabel, ROLES } from '../schema'

/* ------------------------------------------------------------------ */
/* 总览数据模型：全部从资源列表派生，避免散落在 JSX 里的计数逻辑          */
/* ------------------------------------------------------------------ */

const countWorldBookEntries = (books = []) =>
  books.reduce(
    (total, book) =>
      total +
      (Array.isArray(book.entries)
        ? book.entries.length
        : Number(book.entry_count ?? book.entries_count) || 0),
    0,
  )

const summarizeConnections = (list, total) => {
  const knownTotal = total ?? list.length
  if (knownTotal > list.length) {
    return { value: knownTotal, meta: `已加载前 ${list.length} 个，共 ${knownTotal} 个` }
  }
  const active = list.filter((item) => item.status === 'active')
  const errors = list.filter((item) => item.status === 'error').length
  const primary = active[0]
  return {
    value: list.length,
    meta: `${active.length} 个启用${errors ? ` · ${errors} 个异常` : ''}`,
    note: primary
      ? `主连接：${primary.name || primary.provider}${primary.default_model ? ` · ${primary.default_model}` : ''}`
      : '还没有启用的模型连接',
  }
}

const CORE_CARDS = [
  {
    key: 'characters',
    title: '角色卡管理',
    icon: ContactRound,
    tone: 'rose',
    unit: '张',
    description: 'Chara Card V3 · 角色设定、发布与导入',
    summary: (list, total) => {
      const knownTotal = total ?? list.length
      if (knownTotal > list.length) {
        return { value: knownTotal, meta: `已加载前 ${list.length} 张，共 ${knownTotal} 张` }
      }
      const published = list.filter((item) => item.status === 'published').length
      const draft = list.filter((item) => item.status === 'draft').length
      return { value: list.length, meta: `已发布 ${published} 张 · 草稿 ${draft} 张` }
    },
  },
  {
    key: 'worldbooks',
    title: '世界书管理',
    icon: BookOpenText,
    tone: 'amber',
    unit: '本',
    description: 'World Info · 关键词条目、常驻注入与深度',
    summary: (list, total) => {
      const knownTotal = total ?? list.length
      if (knownTotal > list.length) {
        return { value: knownTotal, meta: `已加载前 ${list.length} 本，共 ${knownTotal} 本` }
      }
      const entries = countWorldBookEntries(list)
      const publicBooks = list.filter((item) => item.is_public).length
      return {
        value: list.length,
        meta: `${entries} 条条目 · ${publicBooks} 本公开`,
        note: list.length ? '' : '尚未创建世界书，角色暂无长程设定注入',
      }
    },
  },
  {
    key: 'presets',
    title: '预设管理',
    icon: SlidersHorizontal,
    tone: 'violet',
    unit: '个',
    description: '生成参数、提示词编排与默认预设',
    summary: (list, total) => {
      const knownTotal = total ?? list.length
      if (knownTotal > list.length) {
        return { value: knownTotal, meta: `已加载前 ${list.length} 个，共 ${knownTotal} 个` }
      }
      const defaults = list.filter((item) => item.is_default).length
      const publicPresets = list.filter((item) => item.is_public).length
      const defaultPreset = list.find((item) => item.is_default)
      return {
        value: list.length,
        meta: `默认 ${defaults} 个 · 公开 ${publicPresets} 个`,
        note: defaultPreset ? `默认预设：${defaultPreset.name || `#${defaultPreset.id}`}` : '尚未设置默认预设',
      }
    },
  },
  {
    key: 'connections',
    title: '对话模型管理',
    icon: Cable,
    tone: 'cyan',
    unit: '个',
    description: '对话服务商、OpenAI 兼容接口、密钥与连通性',
    summary: summarizeConnections,
  },
  {
    key: 'image-models',
    title: '生图模型管理',
    icon: ImageIcon,
    tone: 'rose',
    unit: '个',
    description: '图像生成服务商、默认模型 image-01 与密钥',
    summary: summarizeConnections,
  },
  {
    key: 'tts-models',
    title: 'TTS模型管理',
    icon: Volume2,
    tone: 'green',
    unit: '个',
    description: '语音合成服务商、默认 TTS 模型与密钥',
    summary: summarizeConnections,
  },
]

const SECONDARY_MODULES = [
  {
    key: 'prompts',
    icon: MessageSquareText,
    tone: 'cyan',
    desc: 'System / User / 续写模板',
    meta: (list, total) =>
      total !== undefined && total > list.length
        ? `共 ${total} 个`
        : `${list.filter((item) => item.is_active).length} 个启用 · 共 ${list.length} 个`,
  },
  {
    key: 'plugins',
    icon: Puzzle,
    tone: 'green',
    desc: '扩展目录与启用状态',
    meta: (list, total) =>
      total !== undefined && total > list.length
        ? `共 ${total} 个`
        : `${list.filter((item) => item.enabled).length} 个启用 · 共 ${list.length} 个`,
  },
  {
    key: 'tags',
    icon: Tags,
    tone: 'blue',
    desc: '角色 / 世界书 / 通用标签',
    meta: (list, total) => `共 ${total ?? list.length} 个标签`,
  },
  {
    key: 'tasks',
    icon: ListChecks,
    tone: 'amber',
    desc: '周期任务、触发方式与奖励',
    meta: (list, total) =>
      total !== undefined && total > list.length
        ? `共 ${total} 个`
        : `${list.filter((item) => item.is_active).length} 个进行中 · 共 ${list.length} 个`,
  },
  {
    key: 'payments',
    icon: CreditCard,
    tone: 'green',
    desc: 'Stripe / 支付宝 / 微信等渠道',
    meta: (list, total) =>
      total !== undefined && total > list.length
        ? `共 ${total} 个`
        : `${list.filter((item) => item.enabled).length} 个启用 · 共 ${list.length} 个`,
  },
  {
    key: 'users',
    icon: Users,
    tone: 'violet',
    desc: '账号角色、状态、等级与钱包余额',
    meta: (list, total) => {
      if (total !== undefined && total > list.length) return `共 ${total} 位用户`
      const admins = list.filter((item) => item.role === 'admin' || item.role === 'super_admin').length
      return `${list.length} 位用户 · ${admins} 位管理员`
    },
  },
  {
    key: 'notifications',
    icon: BellRing,
    tone: 'rose',
    desc: '向指定用户发送站内通知',
    meta: () => '指定用户 · 站内信',
  },
  {
    key: 'audit',
    icon: ScrollText,
    tone: 'neutral',
    desc: '管理员操作留痕与数据摘要',
    meta: (list, total) => `${total ?? list.length} 条审计记录`,
  },
]

/** 配置健康检查：每个管理域给出「已就绪 / 待补充」状态与去处 */
function buildConfigChecks(lists) {
  const connections = lists.connections || []
  const activeConnections = connections.filter((item) => item.status === 'active')
  const imageModels = lists['image-models'] || []
  const activeImageModels = imageModels.filter((item) => item.status === 'active')
  const ttsModels = lists['tts-models'] || []
  const activeTtsModels = ttsModels.filter((item) => item.status === 'active')
  const presets = lists.presets || []
  const defaultPresets = presets.filter((item) => item.is_default)
  const characters = lists.characters || []
  const publishedCharacters = characters.filter((item) => item.status === 'published')
  const worldbooks = lists.worldbooks || []
  const worldbookEntries = countWorldBookEntries(worldbooks)
  const prompts = lists.prompts || []
  const activePrompts = prompts.filter((item) => item.is_active)
  const payments = lists.payments || []
  const enabledPayments = payments.filter((item) => item.enabled)

  return [
    {
      key: 'connections',
      title: '对话模型',
      ok: activeConnections.length > 0,
      detail: activeConnections.length
        ? `${activeConnections.length} 个连接已启用${activeConnections[0]?.default_model ? ` · ${activeConnections[0].default_model}` : ''}`
        : '还没有启用的对话模型连接，聊天无法调用模型',
      action: 'connections',
    },
    {
      key: 'image-models',
      title: '生图模型',
      ok: activeImageModels.length > 0,
      detail: activeImageModels.length
        ? `${activeImageModels.length} 个连接已启用${activeImageModels[0]?.default_model ? ` · ${activeImageModels[0].default_model}` : ''}`
        : imageModels.length
          ? `已配置 ${imageModels.length} 个连接但没有启用项；未启用时回退服务端 MINIMAX_API_KEY`
          : '还没有启用的生图模型连接；未管理时回退服务端 MINIMAX_API_KEY',
      action: 'image-models',
    },
    {
      key: 'tts-models',
      title: 'TTS模型',
      ok: activeTtsModels.length > 0,
      detail: activeTtsModels.length
        ? `${activeTtsModels.length} 个连接已启用${activeTtsModels[0]?.default_model ? ` · ${activeTtsModels[0].default_model}` : ''}`
        : ttsModels.length
          ? `已配置 ${ttsModels.length} 个连接但没有启用项；未启用时回退服务端 MINIMAX_API_KEY`
          : '还没有启用的 TTS模型连接；未管理时回退服务端 MINIMAX_API_KEY',
      action: 'tts-models',
    },
    {
      key: 'presets',
      title: '默认预设',
      ok: defaultPresets.length > 0,
      detail: defaultPresets.length
        ? `默认预设：${defaultPresets[0].name || `#${defaultPresets[0].id}`}`
        : `已配置 ${presets.length} 个预设，尚未设置默认预设`,
      action: 'presets',
    },
    {
      key: 'characters',
      title: '角色卡',
      ok: publishedCharacters.length > 0,
      detail: publishedCharacters.length
        ? `${publishedCharacters.length} 张已发布，可被用户发现与对话`
        : `共 ${characters.length} 张角色卡，还没有已发布的内容`,
      action: 'characters',
    },
    {
      key: 'worldbooks',
      title: '世界书',
      ok: worldbooks.length > 0 && worldbookEntries > 0,
      detail:
        worldbooks.length === 0
          ? '尚未创建世界书，角色暂无关键词注入内容'
          : `${worldbooks.length} 本世界书 · ${worldbookEntries} 条条目`,
      action: 'worldbooks',
    },
    {
      key: 'prompts',
      title: '提示词模板',
      ok: activePrompts.length > 0,
      detail: activePrompts.length
        ? `${activePrompts.length} 个模板已启用`
        : '还没有启用的提示词模板',
      action: 'prompts',
    },
    {
      key: 'payments',
      title: '支付渠道',
      ok: enabledPayments.length > 0,
      detail: enabledPayments.length
        ? `${enabledPayments.length} 个支付渠道已启用`
        : '尚未启用支付渠道，会员与充值暂不可用',
      action: 'payments',
    },
  ]
}

/* ------------------------------------------------------------------ */
/* 总览页面                                                            */
/* ------------------------------------------------------------------ */

export default function Dashboard({ lists = {}, counts = {}, states = {}, onNavigate, onRetry, user }) {
  const failedKeys = Object.keys(states).filter((key) => states[key]?.error)
  const checks = buildConfigChecks(lists)
  const readyChecks = checks.filter((item) => item.ok).length
  const audits = Array.isArray(lists.audits) ? lists.audits : []
  const auditState = states.audits

  const safeCount = (key) => {
    const state = states[key]
    if (state?.error) return null
    if (counts[key] !== undefined) return counts[key]
    if (state?.isLoading && !lists[key]?.length) return null
    return (lists[key] || []).length
  }

  return (
    <div className="adm-overview">
      <header className="adm-view-head">
        <div>
          <p className="adm-eyebrow">PROJECT CONFIGURATION</p>
          <h1 className="adm-view-title">项目总览</h1>
          <p className="adm-view-desc">
            药草88号的配置中枢。优先管理角色卡、世界书、预设与模型接入，其余模块按需展开。
          </p>
        </div>
        <div className="adm-view-meta">
          <span className="adm-view-pill">
            <ShieldCheck size={14} />
            {user?.name || '管理员'} · {optionLabel(ROLES, user?.role)}
          </span>
          <span className="adm-view-pill is-muted">核心配置 {CORE_CARDS.length} 项</span>
        </div>
      </header>

      {failedKeys.length ? (
        <div className="stt-alert is-danger adm-overview-alert" role="alert">
          <AlertTriangle size={16} />
          <span>
            {failedKeys.length} 个数据源加载失败：
            {states[failedKeys[0]]?.error?.message || '请检查网络或后端服务'}
          </span>
          <button type="button" className="stt-alert-action" onClick={onRetry}>
            重试
          </button>
        </div>
      ) : null}

      {/* 核心配置：角色卡 / 世界书 / 预设 / 模型 —— 管理员最常看的四块 */}
      <section aria-labelledby="adm-core-heading">
        <div className="adm-section-head">
          <h2 id="adm-core-heading" className="adm-section-title">
            核心配置
          </h2>
          <span className="adm-section-sub">网站现有内容与模型接入，优先管理</span>
        </div>
        <div className="adm-core-grid">
          {CORE_CARDS.map((card) => {
            const list = lists[card.key] || []
            const state = states[card.key]
            const loading = Boolean(state?.isLoading && list.length === 0)
            const failed = Boolean(state?.error)
            const summary = card.summary(list, counts[card.key])
            const Icon = card.icon
            return (
              <button
                type="button"
                key={card.key}
                className={`adm-core-card is-${card.tone}`}
                onClick={() => onNavigate(card.key)}
                aria-label={`进入${card.title}`}
              >
                <span className="adm-core-top">
                  <span className="adm-core-icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.85} />
                  </span>
                  <span className="adm-core-tag">核心配置</span>
                </span>
                <span className="adm-core-value-row">
                  <span className="adm-core-value">
                    {failed || loading ? '—' : summary.value}
                  </span>
                  <small className="adm-core-unit">{card.unit}</small>
                </span>
                <span className="adm-core-title">{card.title}</span>
                <span className="adm-core-desc">{card.description}</span>
                <span className="adm-core-meta">
                  {failed ? '加载失败，请稍后重试' : loading ? '正在读取…' : summary.meta}
                </span>
                {!failed && !loading && summary.note ? (
                  <span className="adm-core-note">{summary.note}</span>
                ) : null}
                <span className="adm-core-foot">
                  <span>进入管理</span>
                  <ArrowRight size={15} />
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <div className="adm-overview-grid">
        <div className="adm-overview-main">
          <section className="adm-overview-panel" aria-labelledby="adm-checks-heading">
            <div className="adm-panel-head">
              <div className="adm-panel-title-wrap">
                <span className="adm-panel-icon is-violet">
                  <CheckCircle2 size={17} />
                </span>
                <div>
                  <h2 id="adm-checks-heading" className="adm-panel-title">
                    配置检查
                  </h2>
                  <p className="adm-panel-sub">
                    按项目配置项检查当前可用性，缺失项可直接前往补齐
                  </p>
                </div>
              </div>
              <span
                className={`adm-check-summary${readyChecks === checks.length ? ' is-ready' : ''}`}
              >
                {readyChecks} / {checks.length} 项已就绪
              </span>
            </div>
            <ul className="adm-check-list">
              {checks.map((check) => (
                <li key={check.key}>
                  <button
                    type="button"
                    className={`adm-check-item${check.ok ? ' is-ok' : ' is-todo'}`}
                    onClick={() => onNavigate(check.action)}
                  >
                    <span className="adm-check-state" aria-hidden="true">
                      {check.ok ? <CheckCircle2 size={17} /> : <CircleAlert size={17} />}
                    </span>
                    <span className="adm-check-text">
                      <strong>
                        {check.title}
                        <em>{check.ok ? '已就绪' : '待配置'}</em>
                      </strong>
                      <small>{check.detail}</small>
                    </span>
                    <span className="adm-check-go">
                      {check.ok ? '查看' : '去配置'}
                      <ChevronRight size={14} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="adm-overview-panel" aria-labelledby="adm-more-heading">
            <div className="adm-panel-head">
              <div className="adm-panel-title-wrap">
                <span className="adm-panel-icon is-blue">
                  <Activity size={17} />
                </span>
                <div>
                  <h2 id="adm-more-heading" className="adm-panel-title">
                    更多配置与运营
                  </h2>
                  <p className="adm-panel-sub">内容运营、用户钱包与通知等管理入口</p>
                </div>
              </div>
            </div>
            <div className="adm-module-grid">
              {SECONDARY_MODULES.map((module) => {
                const meta = ADMIN_SECTION_MAP[module.key]
                const list = module.key === 'audit' ? lists.audits || [] : lists[module.key] || []
                const count = module.key === 'audit' ? counts.audits : counts[module.key]
                const state = states[module.key === 'audit' ? 'audits' : module.key]
                const failed = Boolean(state?.error)
                const loading = Boolean(state?.isLoading && list.length === 0)
                const Icon = module.icon
                return (
                  <button
                    type="button"
                    key={module.key}
                    className="adm-module-tile"
                    onClick={() => onNavigate(module.key)}
                  >
                    <span className={`adm-module-icon is-${module.tone}`} aria-hidden="true">
                      <Icon size={17} strokeWidth={1.85} />
                    </span>
                    <span className="adm-module-text">
                      <strong>{meta?.label || module.key}</strong>
                      <small>{module.desc}</small>
                    </span>
                    <span className="adm-module-side">
                      <em className={failed ? 'is-error' : ''}>
                        {failed ? '加载失败' : loading ? '读取中…' : module.meta(list, count)}
                      </em>
                      <ChevronRight size={15} />
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>

        <aside className="adm-overview-side">
          <section className="adm-overview-panel adm-activity-panel" aria-labelledby="adm-activity-heading">
            <div className="adm-panel-head">
              <div className="adm-panel-title-wrap">
                <span className="adm-panel-icon is-amber">
                  <ScrollText size={17} />
                </span>
                <div>
                  <h2 id="adm-activity-heading" className="adm-panel-title">
                    最近操作
                  </h2>
                  <p className="adm-panel-sub">管理员改动留痕，来自审计日志</p>
                </div>
              </div>
              <button
                type="button"
                className="adm-link-btn"
                onClick={() => onNavigate('audit')}
              >
                全部日志 <ChevronRight size={13} />
              </button>
            </div>

            {auditState?.error ? (
              <div className="stt-alert is-danger" role="alert">
                <span>审计日志加载失败：{auditState.error?.message || '请稍后重试'}</span>
              </div>
            ) : auditState?.isLoading && audits.length === 0 ? (
              <p className="adm-muted-line">正在读取审计日志…</p>
            ) : audits.length === 0 ? (
              <div className="adm-empty-small">
                <p>暂无审计记录</p>
                <small>在任一管理面板保存改动后，操作会出现在这里。</small>
              </div>
            ) : (
              <ol className="adm-activity-list">
                {audits.slice(0, 7).map((log) => (
                  <li key={log.id} className="adm-activity-item">
                    <span
                      className={`adm-activity-dot is-${actionTone(log.action)}`}
                      aria-hidden="true"
                    />
                    <div className="adm-activity-body">
                      <p>
                        <b>{log.admin?.name || '管理员'}</b>
                        <span>{actionLabel(log.action)}</span>
                      </p>
                      <small>
                        {log.target_type || 'record'}
                        {log.target_id ? ` #${log.target_id}` : ''} · {fmtDateTime(log.created_at)}
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <div className="adm-activity-foot">
              <ShieldCheck size={14} />
              <span>
                仅管理员可访问。所有 <code>/api/v1/admin/*</code> 请求由后端再次校验角色并写入审计日志。
              </span>
            </div>
          </section>

          <section className="adm-overview-panel adm-summary-panel" aria-label="核心配置数量速览">
            <div className="adm-summary-row">
              {CORE_CARDS.map((card) => (
                <button
                  type="button"
                  key={card.key}
                  className="adm-summary-cell"
                  onClick={() => onNavigate(card.key)}
                  title={card.title}
                >
                  <b>{safeCount(card.key) ?? '—'}</b>
                  <span>{card.title.replace('管理', '')}</span>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
