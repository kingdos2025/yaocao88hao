import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownUp,
  Award,
  ChevronRight,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react'
import { navigate } from '../../router'
import { PageHeader, PillTabs } from '../../components/kit'
import { achievementsApi } from '../../api/endpoints'
import { mapAchievement } from '../../api/mappers'

const dayKey = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const dayLabel = (ms) => {
  const d = new Date(ms)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  if (day === today) return '今天'
  if (day === today - 86_400_000) return '昨天'
  return d.toLocaleDateString('zh-CN', {
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })
}

const fmtTime = (ms) =>
  new Date(ms).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })

const fmtDuration = (ms) => {
  const total = Math.max(0, Math.round(Number(ms) / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function CharacterChip({ item }) {
  if (!item.characterName) {
    return (
      <span className="ach-character is-generic">
        <Sparkles size={12} />
        AI 创作
      </span>
    )
  }
  return (
    <span className="ach-character">
      <span className="ach-avatar" aria-hidden="true">
        {item.characterAvatar ? (
          <img src={item.characterAvatar} alt="" />
        ) : (
          item.characterName.slice(0, 1)
        )}
      </span>
      <span>{item.characterName}</span>
    </span>
  )
}

function ChatLink({ item }) {
  if (!item.characterId || !item.sessionId) return null
  return (
    <button
      type="button"
      className="ach-link-btn"
      onClick={() => navigate(`/chat/${item.characterId}?session=${item.sessionId}`)}
    >
      查看原对话 <ChevronRight size={13} />
    </button>
  )
}

function ImageAchievementCard({ item, onPreview }) {
  return (
    <article className={`ach-card is-image${item.origin === 'legacy' ? ' is-legacy' : ''}`}>
      <button
        type="button"
        className="ach-image-btn"
        onClick={() => onPreview(item)}
        aria-label="查看生成图片大图"
      >
        <img
          src={item.imageUrl}
          alt={`生成图片：${item.sourceText.slice(0, 80)}`}
          loading="lazy"
          style={{ aspectRatio: String(item.aspectRatio || '1:1').replace(':', ' / ') }}
        />
        <span className="ach-type-badge is-image">
          <ImageIcon size={12} /> 图片
        </span>
      </button>
      <div className="ach-card-body">
        <div className="ach-card-meta">
          <CharacterChip item={item} />
          <time dateTime={item.createdAtIso}>{fmtTime(item.createdAt)}</time>
        </div>
        <p className="ach-card-text">
          {item.sourceText || item.result?.prompt || '根据角色回复生成的图片'}
        </p>
        <div className="ach-card-foot">
          <span>
            {item.model || 'AI 绘图'}
            {item.aspectRatio ? ` · ${item.aspectRatio}` : ''}
          </span>
          <ChatLink item={item} />
        </div>
      </div>
    </article>
  )
}

function VoiceAchievementCard({ item }) {
  return (
    <article className={`ach-card is-voice${item.origin === 'legacy' ? ' is-legacy' : ''}`}>
      <div className="ach-voice-head">
        <span className="ach-type-badge is-voice">
          <Volume2 size={12} /> 语音
        </span>
        <span className="ach-voice-name">{item.voiceName || '角色语音'}</span>
        {item.durationMs ? (
          <span className="ach-duration">{fmtDuration(item.durationMs)}</span>
        ) : null}
      </div>
      <div className="ach-voice-body">
        {item.voiceUrl ? (
          <audio
            className="ach-audio"
            controls
            preload="metadata"
            src={item.voiceUrl}
            onPlay={(event) => {
              document.querySelectorAll('audio.ach-audio').forEach((other) => {
                if (other !== event.currentTarget && !other.paused) other.pause()
              })
            }}
          />
        ) : (
          <span className="ach-missing">音频文件不可用</span>
        )}
      </div>
      <div className="ach-card-body">
        <div className="ach-card-meta">
          <CharacterChip item={item} />
          <time dateTime={item.createdAtIso}>{fmtTime(item.createdAt)}</time>
        </div>
        <p className="ach-card-text">{item.sourceText || '角色回复语音'}</p>
        <div className="ach-card-foot">
          <span>
            {item.model || 'TTS'}
            {item.params?.format ? ` · ${String(item.params.format).toUpperCase()}` : ''}
          </span>
          <ChatLink item={item} />
        </div>
      </div>
    </article>
  )
}

export function AchievementsPage() {
  const [type, setType] = useState('all')
  const [ascending, setAscending] = useState(false)
  const [preview, setPreview] = useState(null)

  const query = useQuery({
    queryKey: ['achievements'],
    queryFn: async () => {
      const data = await achievementsApi.list()
      return {
        items: (Array.isArray(data?.items) ? data.items : []).map(mapAchievement),
        counts: data?.counts || null,
      }
    },
    staleTime: 10_000,
  })

  const items = query.data?.items || []

  const counts = useMemo(
    () => ({
      all: items.length,
      image: items.filter((item) => item.type === 'image').length,
      voice: items.filter((item) => item.type === 'voice').length,
    }),
    [items],
  )

  const tabs = useMemo(
    () => [
      { key: 'all', label: `全部 ${counts.all}` },
      { key: 'image', label: `图片 ${counts.image}` },
      { key: 'voice', label: `语音 ${counts.voice}` },
    ],
    [counts],
  )

  const groups = useMemo(() => {
    const filtered = items
      .filter((item) => type === 'all' || item.type === type)
      .sort((a, b) => {
        const diff = ascending
          ? a.createdAt - b.createdAt
          : b.createdAt - a.createdAt
        return diff || (ascending ? a.key.localeCompare(b.key) : b.key.localeCompare(a.key))
      })
    const result = []
    const byDay = new Map()
    for (const item of filtered) {
      const key = dayKey(item.createdAt)
      let group = byDay.get(key)
      if (!group) {
        group = { key, label: dayLabel(item.createdAt), items: [] }
        byDay.set(key, group)
        result.push(group)
      }
      group.items.push(item)
    }
    return result
  }, [items, type, ascending])

  useEffect(() => {
    if (!preview) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setPreview(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [preview])

  const emptyForFilter = items.length > 0 && groups.length === 0

  return (
    <div className="page achievements-page">
      <PageHeader title="解锁成就" back="/" />

      <section className="ach-hero">
        <div className="ach-hero-copy">
          <span className="ach-eyebrow">
            <Award size={13} /> AI CREATIONS
          </span>
          <h2>每一次心动，都值得被收藏</h2>
          <p>这里汇集了你在角色回复中生成过的全部图片与语音，按时间顺序排列。</p>
        </div>
        <div className="ach-stats" aria-label="成就数量">
          <div>
            <b>{counts.all}</b>
            <span>全部</span>
          </div>
          <div>
            <b>{counts.image}</b>
            <span>图片</span>
          </div>
          <div>
            <b>{counts.voice}</b>
            <span>语音</span>
          </div>
        </div>
      </section>

      <div className="ach-toolbar">
        <PillTabs tabs={tabs} value={type} onChange={setType} />
        <button
          type="button"
          className="ach-sort-btn"
          onClick={() => setAscending((value) => !value)}
          title="切换时间排序"
        >
          <ArrowDownUp size={14} />
          {ascending ? '最早在前' : '最新在前'}
        </button>
      </div>

      {query.isLoading ? (
        <div className="ach-loading" role="status">
          <Loader2 size={20} className="is-spin" />
          正在整理你的成就…
        </div>
      ) : null}

      {query.isError ? (
        <div className="ach-state" role="alert">
          <span className="ach-state-icon is-error">
            <RefreshCw size={24} />
          </span>
          <h3>成就加载失败</h3>
          <p>{query.error?.message || '请稍后重试'}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => query.refetch()}>
            重新加载
          </button>
        </div>
      ) : null}

      {!query.isLoading && !query.isError && items.length === 0 ? (
        <div className="ach-state">
          <span className="ach-state-icon">
            <Award size={28} strokeWidth={1.6} />
          </span>
          <h3>还没有解锁成就</h3>
          <p>
            去和喜欢的角色聊聊天，在角色回复下方点击「生成图片」或「生成语音」，作品会自动收藏到这里。
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/')}>
            去发现角色
          </button>
        </div>
      ) : null}

      {!query.isLoading && !query.isError && emptyForFilter ? (
        <div className="ach-state">
          <span className="ach-state-icon">
            {type === 'image' ? <ImageIcon size={26} /> : <Volume2 size={26} />}
          </span>
          <h3>还没有生成过{type === 'image' ? '图片' : '语音'}</h3>
          <p>切换回「全部」看看其它已解锁的成就。</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setType('all')}>
            查看全部成就
          </button>
        </div>
      ) : null}

      {groups.length > 0 ? (
        <div className="ach-timeline">
          {groups.map((group) => (
            <section key={group.key} className="ach-day" aria-label={group.label}>
              <div className="ach-day-head">
                <span className="ach-day-dot" aria-hidden="true" />
                <h3>{group.label}</h3>
                <small>{group.items.length} 项</small>
              </div>
              <div className="ach-grid">
                {group.items.map((item) =>
                  item.type === 'image' ? (
                    <ImageAchievementCard key={item.key} item={item} onPreview={setPreview} />
                  ) : (
                    <VoiceAchievementCard key={item.key} item={item} />
                  ),
                )}
              </div>
            </section>
          ))}
        </div>
      ) : null}

      {preview ? (
        <div
          className="ach-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="图片预览"
          onClick={() => setPreview(null)}
        >
          <div className="ach-lightbox-card" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              className="ach-lightbox-close"
              onClick={() => setPreview(null)}
              aria-label="关闭图片预览"
            >
              <X size={18} />
            </button>
            <img src={preview.imageUrl} alt={`生成图片：${preview.sourceText.slice(0, 80)}`} />
            <div className="ach-lightbox-foot">
              <p>{preview.sourceText || preview.result?.prompt || 'AI 生成图片'}</p>
              <div>
                <span>
                  {preview.characterName || 'AI 创作'} · {preview.model || 'AI 绘图'}
                  {preview.aspectRatio ? ` · ${preview.aspectRatio}` : ''}
                </span>
                <ChatLink item={preview} />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
