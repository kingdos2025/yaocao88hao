import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  Gauge,
  Globe,
  HeartPulse,
  IdCard,
  MapPin,
  Palette,
  PawPrint,
  Shirt,
  Sparkles,
  Star,
  Swords,
  UserRound,
  Users,
} from 'lucide-react'
import {
  buildMvuDossier,
  clip,
  compactValue,
  firstDefined,
  isObject,
  isPrimitive,
  safeEntries,
} from './dossier'

const TAB_ICONS = {
  profile: IdCard,
  body: HeartPulse,
  status: Activity,
  records: BookOpen,
  relations: Users,
  world: Globe,
}

const COLOR_HEX = {
  樱粉色: '#ffb6c1',
  樱色: '#f4a6b8',
  粉色: '#f9a8c4',
  桃色: '#ffb7a8',
  金色: '#f6c453',
  银色: '#cfd6e6',
  白色: '#f3f0ff',
  黑色: '#2a2738',
  红色: '#ef5b6c',
  绯红: '#ff5c7a',
  蓝色: '#6ea8ff',
  苍蓝: '#7cc7ff',
  澄空青: '#7fdcff',
  青色: '#5fe0e6',
  绿色: '#58d68d',
  翠绿: '#4fd58c',
  紫色: '#b08cff',
  紫罗兰: '#b28dff',
  靛色: '#6474ff',
  橙色: '#ffa24c',
}

function sectionIcon(title) {
  if (/人设|档案|资料|身份/.test(title)) return IdCard
  if (/社会|影响|人际/.test(title)) return Users
  if (/契约|魔法|能力|武装|使魔/.test(title)) return Sparkles
  if (/相貌|身材|私密|身体|生理|服装|内部|改造|外貌/.test(title)) return HeartPulse
  if (/战斗|核心状态|状态|系统|进程/.test(title)) return Activity
  if (/记录|统计|生涯|遭遇|性癖|子嗣|日志|事件|任务|记忆|本回合/.test(title)) return BookOpen
  if (/世界|地点|关卡|地图|场景/.test(title)) return Globe
  return FileText
}

function labelIcon(label) {
  if (/年龄|回合|时间/.test(label)) return Calendar
  if (/身高|体脂|三围|强度|数值|等级|进度|计数/.test(label)) return Gauge
  if (/身份|姓名|名字|角色|职业|学校/.test(label)) return UserRound
  if (/脸型|五官|发型|眼睛|体态|皮肤|肌肉/.test(label)) return UserRound
  if (/记号|特征|敏感度/.test(label)) return Star
  if (/乳房|乳首|阴唇|体毛|部位/.test(label)) return HeartPulse
  if (/性格|魔法|能力|技能|契约|代表色/.test(label)) return Sparkles
  if (/武装|武器|战斗|攻击/.test(label)) return Swords
  if (/服装|变身服|穿着|着装/.test(label)) return Shirt
  if (/使魔|宠物|伙伴/.test(label)) return PawPrint
  if (/颜色|代表色|色$/.test(label)) return Palette
  if (/地点|位置|场景/.test(label)) return MapPin
  if (/世界|关卡|地图|势力/.test(label)) return Globe
  if (/魔力|净化|生命|体力|理智|伤害|状态|生理|动态/.test(label)) return HeartPulse
  if (/关系|羁绊|人物|人际/.test(label)) return Users
  if (/日志|记录|内容|描述|说明/.test(label)) return FileText
  if (/编号|序号/.test(label)) return Star
  return ChevronRight
}

function isMetricValue(key, value) {
  if (isObject(value)) {
    return value['当前'] !== undefined || value.current !== undefined
  }
  if (Array.isArray(value)) return false
  if (typeof value === 'number' || typeof value === 'boolean') return true
  if (typeof value !== 'string') return false
  if (/^(身份|性格|武装|变身服|核心能力|代表色|使魔|脸型|五官|发型|眼睛|体态|皮肤|记号|肌肉|乳房|乳首|阴唇|体毛|敏感度|描述|说明|内容|日志|动态|简介|名称|姓名|关系|魔法少女名|别名|称号|当前战斗日志|当前生理动态)/.test(key)) {
    return false
  }
  return value.length <= 16 && !/[，。；！？]/.test(value)
}

function progressFor(key, raw) {
  if (isObject(raw)) {
    const current = raw['当前'] ?? raw.current
    const maximum = raw['最大'] ?? raw.max
    if (typeof current === 'number' && typeof maximum === 'number' && maximum > 0) {
      return { percent: Math.max(0, Math.min(100, (current / maximum) * 100)), current, maximum }
    }
    return null
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  if (/风评|评价|声望/.test(key)) {
    return { percent: Math.max(0, Math.min(100, ((raw + 100) / 200) * 100)), current: raw }
  }
  if (/知名度|进度|好感|同步率|污染|侵蚀|完成度|百分比|占比|概率|充能/.test(key) && raw >= 0 && raw <= 100) {
    return { percent: raw, current: raw }
  }
  return null
}

function sectionHint(value, key) {
  if (/社会影响/.test(key) && isObject(value)) {
    const count = safeEntries(value).length
    return count ? `${count} 个身份` : ''
  }
  if (Array.isArray(value)) return `${value.length} 条`
  if (isObject(value)) {
    const count = safeEntries(value).length
    return count >= 3 ? `${count} 项` : ''
  }
  return ''
}

function colorSwatch(text) {
  const raw = String(text || '').trim()
  if (/^#[0-9a-f]{3,8}$/i.test(raw)) return raw
  return COLOR_HEX[raw] || Object.entries(COLOR_HEX).find(([name]) => raw.includes(name))?.[1] || ''
}

function TagList({ items }) {
  return (
    <div className="mvud-tags">
      {items.map((item, index) => (
        <span className="mvud-tag" key={`${item}-${index}`}>{clip(item, 42)}</span>
      ))}
    </div>
  )
}

function MetricCard({ metric }) {
  const progress = metric.progress
  return (
    <div className={`mvud-metric${progress ? ' has-track' : ''}`}>
      <div className="mvud-metric-top">
        <span className="mvud-metric-label">{metric.label}</span>
        <b className="mvud-metric-value" title={metric.text || metric.value}>{metric.value}</b>
      </div>
      {progress ? (
        <div className="mvud-track" aria-hidden="true">
          <i style={{ width: `${Math.max(0, Math.min(100, progress.percent))}%` }} />
        </div>
      ) : null}
    </div>
  )
}

function RowValue({ label, value }) {
  if (Array.isArray(value)) {
    if (!value.length) return <span className="mvud-muted">—</span>
    if (value.every(isPrimitive)) {
      return <TagList items={value.map((item) => compactValue(item, 120))} />
    }
    return <RecordCards items={value} />
  }
  if (isObject(value)) {
    const entries = safeEntries(value).filter(([key]) => key !== '值' || safeEntries(value).length > 1)
    if (!entries.length) return <span className="mvud-muted">—</span>
    if (entries.every(([, item]) => isPrimitive(item))) {
      return (
        <div className="mvud-tags">
          {entries.map(([key, item]) => (
            <span className="mvud-tag" key={key}>{key}：{clip(compactValue(item, 80), 80)}</span>
          ))}
        </div>
      )
    }
    return (
      <div className="mvud-inline-stack">
        {entries.map(([key, item]) => (
          <span key={key}><em>{key}</em>{clip(compactValue(item, 180), 180)}</span>
        ))}
      </div>
    )
  }
  if (typeof value === 'boolean') return <span>{value ? '是' : '否'}</span>
  if (value === null || value === undefined || value === '') return <span className="mvud-muted">—</span>

  const text = String(value)
  if (/色$|颜色|代表色/.test(label)) {
    const swatch = colorSwatch(text)
    if (swatch) {
      return (
        <span className="mvud-color-value">
          <i style={{ background: swatch }} aria-hidden="true" />
          <span>{text}</span>
        </span>
      )
    }
  }
  if (/日志/.test(label) && text.includes('|')) {
    const parts = text.split('|').map((part) => part.trim()).filter(Boolean)
    return (
      <span className="mvud-log-quote">
        <b>{parts[0]}</b>
        {parts.slice(1).map((part, index) => (
          <span className={index === parts.length - 2 ? 'mvud-log-code' : ''} key={`${part}-${index}`}>{part}</span>
        ))}
      </span>
    )
  }
  return <span className="mvud-pre-line">{text}</span>
}

function Row({ label, value }) {
  const Icon = labelIcon(label)
  return (
    <div className="mvud-row">
      <div className="mvud-row-label">
        <Icon size={13} aria-hidden="true" />
        <span>{clip(label, 18)}</span>
      </div>
      <div className="mvud-row-value"><RowValue label={label} value={value} /></div>
    </div>
  )
}

function RecordCards({ items }) {
  return (
    <div className="mvud-record-list">
      {items.slice(0, 12).map((item, index) => {
        if (isObject(item)) {
          const title = firstDefined(item['标题'], item['名称'], item['事件'], item['日期'], `记录 ${index + 1}`)
          const body = firstDefined(item['内容'], item['描述'], item['结果'], item['详情'])
          const extras = safeEntries(item).filter(([key]) => !['标题', '名称', '事件', '日期', '内容', '描述', '结果', '详情'].includes(key))
          return (
            <article className="mvud-record-card" key={`${index}-${String(title)}`}>
              <span className="mvud-record-index">{index + 1}</span>
              <div className="mvud-record-copy">
                <b>{clip(title, 42)}</b>
                {body ? <p>{String(body)}</p> : null}
                {extras.length ? <TagList items={extras.map(([key, value]) => `${key} ${clip(compactValue(value, 80), 80)}`)} /> : null}
              </div>
            </article>
          )
        }
        return (
          <article className="mvud-record-card" key={`${index}-${String(item)}`}>
            <span className="mvud-record-index">{index + 1}</span>
            <div className="mvud-record-copy"><p>{String(item)}</p></div>
          </article>
        )
      })}
    </div>
  )
}

function Subcard({ label, value, depth = 0 }) {
  const entries = safeEntries(value)
  if (!entries.length) return null
  const nameField = entries.find(([key]) => /^(名称|姓名|标题|标题名)$/.test(key))
  const title = nameField ? clip(nameField[1], 42) : clip(label, 42)
  const kind = nameField ? 'entity' : 'block'
  const remaining = nameField ? entries.filter(([key]) => key !== nameField[0]) : entries
  return (
    <div className={`mvud-subcard is-${kind}`}>
      <div className="mvud-subcard-head">
        {nameField ? <span className="mvud-subcard-kicker">{label}</span> : null}
        <b>{title}</b>
        {nameField ? <span className="mvud-subcard-dot" aria-hidden="true" /> : null}
      </div>
      <GroupBody entries={remaining} sectionKey={label} depth={depth + 1} />
    </div>
  )
}

function BattleCard({ label, value }) {
  const entries = safeEntries(value)
  const title = clip(firstDefined(value['名称'], value['姓名'], value['Boss名称'], label), 40)
  const type = firstDefined(value['战斗类型'], value['类型'], value['身份'])
  const themes = value['核心主题'] || value['主题'] || value['特性']
  const skip = new Set(['名称', '姓名', 'Boss名称', '战斗类型', '类型', '身份', '核心主题', '主题', '特性'])
  const rest = entries.filter(([key]) => !skip.has(key))
  const metrics = []
  const rows = []
  for (const [key, item] of rest) {
    if (isMetricValue(key, item)) metrics.push({ label: key, value: compactValue(item, 60), progress: progressFor(key, item) })
    else rows.push([key, item])
  }
  return (
    <article className="mvud-battle-card">
      <div className="mvud-battle-glow" aria-hidden="true" />
      <div className="mvud-battle-top">
        <span className="mvud-battle-kicker"><Swords size={12} aria-hidden="true" />{label}</span>
        {type ? <span className="mvud-battle-type">{compactValue(type, 18)}</span> : null}
      </div>
      <h4>{title}</h4>
      {Array.isArray(themes) && themes.length ? <TagList items={themes} /> : null}
      {metrics.length ? <div className="mvud-metrics-grid">{metrics.map((metric) => <MetricCard metric={metric} key={metric.label} />)}</div> : null}
      {rows.length ? <div className="mvud-row-list">{rows.map(([key, item]) => <Row label={key} value={item} key={key} />)}</div> : null}
    </article>
  )
}

function SocialCards({ value }) {
  return (
    <div className="mvud-social-stack">
      {safeEntries(value).map(([title, info]) => {
        if (!isObject(info)) {
          return (
            <article className="mvud-social-card" key={title}>
              <div className="mvud-social-head"><b>{title}</b></div>
              <p className="mvud-social-comment">{compactValue(info, 240)}</p>
            </article>
          )
        }
        const entries = safeEntries(info)
        const metrics = []
        const comments = []
        const extras = []
        for (const [key, item] of entries) {
          const isComment = typeof item === 'string'
            && (/评价|评语|评|口碑|传闻|风闻|印象|描述|注|说/.test(key) || item.length > 26)
          if (isComment) comments.push([key, item])
          else if (isMetricValue(key, item)) metrics.push({ label: key, value: compactValue(item, 40), progress: progressFor(key, item) })
          else extras.push([key, item])
        }
        const magic = /里世界|魔法|异常/.test(title)
        return (
          <article className={`mvud-social-card${magic ? ' is-magic' : ''}`} key={title}>
            <div className="mvud-social-head">
              <b><Sparkles size={12} aria-hidden="true" />{title}</b>
              {info['评级'] || info['称号'] ? <span>{compactValue(info['评级'] || info['称号'], 18)}</span> : null}
            </div>
            {metrics.length ? <div className="mvud-metrics-grid">{metrics.map((metric) => <MetricCard metric={metric} key={metric.label} />)}</div> : null}
            {extras.length ? <div className="mvud-row-list">{extras.map(([key, item]) => <Row label={key} value={item} key={key} />)}</div> : null}
            {comments.map(([key, item]) => (
              <div className="mvud-social-quote" key={key}>
                <FileText size={12} aria-hidden="true" />
                <span>{item}</span>
              </div>
            ))}
          </article>
        )
      })}
    </div>
  )
}

function GroupBody({ entries, sectionKey, depth = 0 }) {
  const metrics = []
  const tags = []
  const rows = []
  const subcards = []
  const battleCards = []

  for (const [key, value] of entries) {
    if (isObject(value) && /关卡|Boss|敌人|目标|战斗对象/.test(key)) {
      battleCards.push([key, value])
      continue
    }
    if (isObject(value)) {
      if (value['当前'] !== undefined || value.current !== undefined) {
        metrics.push({ label: key, value: compactValue(value, 80), progress: progressFor(key, value), text: compactValue(value, 140) })
      } else {
        subcards.push([key, value])
      }
      continue
    }
    if (Array.isArray(value)) {
      if (!value.length) {
        tags.push([key, '—'])
      } else if (value.every(isPrimitive) && value.every((item) => String(item).length <= 20)) {
        tags.push([key, value])
      } else {
        rows.push([key, value])
      }
      continue
    }
    if (isMetricValue(key, value)) {
      metrics.push({ label: key, value: compactValue(value, 60), progress: progressFor(key, value), text: compactValue(value, 160) })
    } else {
      rows.push([key, value])
    }
  }

  return (
    <>
      {battleCards.length ? (
        <div className="mvud-battle-stack">
          {battleCards.map(([key, value]) => <BattleCard label={key} value={value} key={key} />)}
        </div>
      ) : null}

      {metrics.length ? (
        <div className="mvud-metrics-grid">
          {metrics.map((metric) => <MetricCard metric={metric} key={metric.label} />)}
        </div>
      ) : null}

      {tags.length ? (
        <div className="mvud-tag-rows">
          {tags.map(([key, value]) => (
            <div className="mvud-tag-row" key={key}>
              <span>{key}</span>
              {Array.isArray(value) ? <TagList items={value} /> : <span className="mvud-muted">—</span>}
            </div>
          ))}
        </div>
      ) : null}

      {rows.length ? (
        <div className="mvud-row-list">
          {rows.map(([key, value]) => <Row label={key} value={value} key={key} />)}
        </div>
      ) : null}

      {subcards.length ? (
        <div className="mvud-subcard-grid">
          {subcards.map(([key, value]) => <Subcard label={key} value={value} depth={depth} key={key} />)}
        </div>
      ) : null}
    </>
  )
}

function GroupView({ value, sectionKey }) {
  if (sectionKey === '社会影响' && isObject(value)) {
    return <SocialCards value={value} />
  }
  if (Array.isArray(value)) {
    if (!value.length) return <p className="mvud-empty-line">暂无记录</p>
    if (value.every(isPrimitive) && value.every((item) => String(item).length <= 20)) {
      return <TagList items={value.map((item) => compactValue(item, 40))} />
    }
    return <RecordCards items={value} />
  }
  if (isObject(value)) {
    const entries = safeEntries(value)
    if (!entries.length) return <p className="mvud-empty-line">暂无记录</p>
    return <GroupBody entries={entries} sectionKey={sectionKey} />
  }
  if (value === null || value === undefined || value === '') return <p className="mvud-empty-line">尚未记录</p>
  return <p className="mvud-longtext">{String(value)}</p>
}

function RelationCard({ name, info, index }) {
  if (!isObject(info)) {
    return (
      <article className="mvud-relation-card">
        <span className="mvud-relation-avatar">{clip(name, 1).toUpperCase()}</span>
        <div className="mvud-relation-main"><b>{clip(name, 36)}</b><span>{compactValue(info, 160)}</span></div>
      </article>
    )
  }
  const entries = safeEntries(info)
  const displayName = clip(firstDefined(info['姓名'], info['名字'], name, `人物 ${index + 1}`), 36)
  const subtitle = clip(firstDefined(info['关系'], info['身份'], info['职业'], ''), 48)
  const fields = entries.filter(([key]) => !['姓名', '名字', '关系', '身份', '职业'].includes(key))
  return (
    <article className="mvud-relation-card">
      <div className="mvud-relation-head">
        <span className="mvud-relation-avatar">{displayName.slice(0, 1)}</span>
        <div className="mvud-relation-title">
          <b>{displayName}</b>
          {subtitle ? <span>{subtitle}</span> : null}
        </div>
      </div>
      {fields.length ? (
        <div className="mvud-relation-fields">
          {fields.slice(0, 8).map(([key, value]) => (
            <div key={key}><span>{key}</span><b title={compactValue(value, 200)}>{compactValue(value, 90)}</b></div>
          ))}
        </div>
      ) : null}
    </article>
  )
}

function RelationsView({ sections }) {
  const cards = []
  for (const section of sections) {
    if (Array.isArray(section.value)) {
      section.value.forEach((item, index) => {
        const name = isObject(item) ? firstDefined(item['姓名'], item['名字'], item['名称'], `人物 ${index + 1}`) : `人物 ${index + 1}`
        cards.push({ key: `${section.id}-${index}`, name, info: item })
      })
    } else if (isObject(section.value)) {
      safeEntries(section.value).forEach(([name, info]) => cards.push({ key: `${section.id}-${name}`, name, info }))
    }
  }
  if (!cards.length) {
    return (
      <div className="mvud-empty-state">
        <Users size={26} aria-hidden="true" />
        <b>暂无持久化人物羁绊</b>
        <span>结识的重要人物与关系变化会在这里追踪</span>
      </div>
    )
  }
  return (
    <div className="mvud-section-group">
      {sections.map((section) => (
        <details className="mvud-section" open key={section.id}>
          <summary className="mvud-section-head">
            <span className="mvud-section-icon"><Users size={13} aria-hidden="true" /></span>
            <span className="mvud-section-title">{section.title}</span>
            <ChevronDown className="mvud-section-caret" size={13} aria-hidden="true" />
            <span className="mvud-section-hint">{sectionHint(section.value, section.key)}</span>
          </summary>
          <div className="mvud-section-body">
            <div className="mvud-relation-grid">
              {cards.map((card, index) => <RelationCard name={card.name} info={card.info} index={index} key={card.key} />)}
            </div>
          </div>
        </details>
      ))}
    </div>
  )
}

function RoundRecord({ dossier }) {
  const displayEntries = Object.entries(dossier.display).filter(([, value]) => typeof value === 'string' && value)
  if (!displayEntries.length && !dossier.analysis) return null
  return (
    <details className="mvud-section mvud-round-record" open>
      <summary className="mvud-section-head">
        <span className="mvud-section-icon"><FileText size={13} aria-hidden="true" /></span>
        <span className="mvud-section-title">本回合记录</span>
        <ChevronDown className="mvud-section-caret" size={13} aria-hidden="true" />
        <span className="mvud-section-hint">{displayEntries.length ? `${displayEntries.length} 项变化` : `${dossier.patchesCount} 条补丁`}</span>
      </summary>
      <div className="mvud-section-body">
        {displayEntries.length ? (
          <div className="mvud-change-list">
            {displayEntries.slice(0, 40).map(([path, value]) => (
              <div className="mvud-change-row" key={path}>
                <span>{path}</span>
                <b>{value}</b>
              </div>
            ))}
            {displayEntries.length > 40 ? <p className="mvud-more">另有 {displayEntries.length - 40} 项变化未展开</p> : null}
          </div>
        ) : null}
        {dossier.analysis ? (
          <details className="mvud-analysis">
            <summary>更新分析<ChevronDown size={13} aria-hidden="true" /></summary>
            <p>{dossier.analysis}</p>
          </details>
        ) : null}
      </div>
    </details>
  )
}

function Section({ section }) {
  const Icon = sectionIcon(section.title)
  const hint = sectionHint(section.value, section.key)
  return (
    <details className="mvud-section" open>
      <summary className="mvud-section-head">
        <span className="mvud-section-icon"><Icon size={13} aria-hidden="true" /></span>
        <span className="mvud-section-title">{section.title}</span>
        <ChevronDown className="mvud-section-caret" size={13} aria-hidden="true" />
        {hint ? <span className="mvud-section-hint">{hint}</span> : null}
      </summary>
      <div className="mvud-section-body">
        <GroupView value={section.value} sectionKey={section.key} />
      </div>
    </details>
  )
}

function EmptyTab({ icon: Icon, title, text }) {
  return (
    <div className="mvud-empty-state">
      <Icon size={26} aria-hidden="true" />
      <b>{title}</b>
      <span>{text}</span>
    </div>
  )
}

export default function CharacterStatusPanel({ mvu, characterName = '', defaultOpen = false, initialTab = '' }) {
  const dossier = useMemo(() => buildMvuDossier(mvu, characterName), [mvu, characterName])
  const [open, setOpen] = useState(defaultOpen)
  const firstTab = dossier.tabs.find((tab) => tab.id === 'profile' && tab.sections.length)
    || dossier.tabs.find((tab) => tab.id === 'status' && tab.sections.length)
    || dossier.tabs[0]
  const [activeTab, setActiveTab] = useState(initialTab || firstTab?.id || 'profile')

  useEffect(() => {
    if (!dossier.tabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(firstTab?.id || dossier.tabs[0]?.id || 'profile')
    }
  }, [activeTab, dossier.tabs, firstTab])

  if (!mvu) return null
  const active = dossier.tabs.find((tab) => tab.id === activeTab) || dossier.tabs[0]
  const hasRoundRecord = Object.keys(dossier.display).length > 0 || Boolean(dossier.analysis)
  const summaryAlias = dossier.alias && dossier.alias !== '—' ? dossier.alias : ''
  const summarySub = [dossier.name, summaryAlias, dossier.stage].filter(Boolean).join(' · ')

  const renderTab = () => {
    if (active?.id === 'relations') return <RelationsView sections={active.sections} />
    if (active?.id === 'records') {
      return (
        <>
          {active.sections.map((section) => <Section section={section} key={section.id} />)}
          <RoundRecord dossier={dossier} />
          {!active.sections.length && !hasRoundRecord ? (
            <EmptyTab icon={BookOpen} title="暂无记录" text="重要经历、任务和状态变化会记录在这里" />
          ) : null}
        </>
      )
    }
    if (!active?.sections.length) {
      if (active?.id === 'body') return <EmptyTab icon={HeartPulse} title="未记录身体档案" text="角色卡没有提供身体、外观或生理方面的变量" />
      if (active?.id === 'world') return <EmptyTab icon={Globe} title="暂无世界情报" text="当前地点、关卡与世界观线索会在这里展示" />
      if (active?.id === 'status') return <EmptyTab icon={Activity} title="暂无状态数据" text="本回合还没有可展示的角色状态" />
      return <EmptyTab icon={IdCard} title="暂无角色档案" text="角色卡没有提供可展示的档案字段" />
    }
    return active.sections.map((section) => <Section section={section} key={section.id} />)
  }

  return (
    <details
      className="mvud-panel"
      open={open}
      onToggle={(event) => {
        const next = event.currentTarget.open
        setOpen((previous) => (previous === next ? previous : next))
      }}
    >
      <summary className="mvud-summary">
        <span className="mvud-summary-icon" aria-hidden="true"><IdCard size={17} /></span>
        <span className="mvud-summary-main">
          <span className="mvud-summary-title"><b>角色档案</b><i>MVU · 独立于正文</i></span>
          <span className="mvud-summary-sub">{summarySub}</span>
        </span>
        <span className="mvud-summary-stats">
          {dossier.quickStats.map((item) => (
            <span className="mvud-mini-stat" key={item.label}><i>{item.label}</i><b>{item.value}</b></span>
          ))}
          {!dossier.quickStats.length && dossier.patchesCount ? (
            <span className="mvud-mini-stat"><i>本回合</i><b>{dossier.patchesCount} 项更新</b></span>
          ) : null}
          {dossier.warnings.length ? <span className="mvud-warning-dot" title={`${dossier.warnings.length} 条状态警告`} /> : null}
        </span>
        <ChevronDown className="mvud-summary-chevron" size={16} aria-hidden="true" />
      </summary>

      {open ? (
        <div className="mvud-shell">
          <div className="mvud-tabs" role="tablist" aria-label="角色档案分区">
            {dossier.tabs.map((tab) => {
              const Icon = TAB_ICONS[tab.id] || FileText
              const selected = tab.id === active?.id
              return (
                <button
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`mvud-tab${selected ? ' is-active' : ''}`}
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={13} aria-hidden="true" />
                  <span>{tab.label}</span>
                  {tab.id === 'relations' && tab.sections.length ? <em>{safeEntries(tab.sections[0].value).length || ''}</em> : null}
                </button>
              )
            })}
            <button type="button" className="mvud-collapse" title="收起详情" aria-label="收起角色档案" onClick={() => setOpen(false)}>
              <ChevronUp size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="mvud-content" role="tabpanel" aria-label={`${active?.label || '角色档案'}内容`}>
            {dossier.warnings.length ? (
              <div className="mvud-warning-banner" role="status">
                <AlertTriangle size={14} aria-hidden="true" />
                <div>
                  <b>部分变量未应用</b>
                  <span>{dossier.warnings.slice(0, 2).join('；')}{dossier.warnings.length > 2 ? ` 等 ${dossier.warnings.length} 项` : ''}</span>
                </div>
              </div>
            ) : null}
            {renderTab()}
          </div>
        </div>
      ) : null}
    </details>
  )
}
