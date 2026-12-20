/* StudioPage —— 由 CreatorPages.jsx 拆分，职责单一。 */
import { useState } from 'react'
import { Search, Sparkles, PenLine, FileText, Gamepad2, BookOpen, ChevronRight, Image as ImageIcon, Info, Globe, Archive } from 'lucide-react'
import { navigate } from '../../router'
import { PageHeader, toast } from '../../components/kit'
import CharacterCard from '../../components/CharacterCard'
import { useCurrentUser, useDeleteCharacter, useMyCharacters } from '../../api/hooks'

const studioCards = [
  { key: 'manual', title: '手动创建', desc: '从零开始，自由填写角色设定', icon: PenLine },
  { key: 'workshop', title: '药草88号角色工坊', desc: '输入一段描述，AI 自动生成角色卡', icon: Sparkles, highlight: true },
  { key: 'game', title: '游戏卡 (Beta)', desc: '导入外部 AI 工具做的游戏卡', icon: Gamepad2 },
  { key: 'lorebook', title: '我的世界书', desc: '管理和创建世界书', icon: BookOpen },
]

export function StudioPage() {
  const [tab, setTab] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('tab')
    return ['public', 'draft', 'archive'].includes(requested) ? requested : 'public'
  })
  const [query, setQuery] = useState('')
  const user = useCurrentUser()
  const { data: myCharacters = [], isLoading } = useMyCharacters()
  const deleteCharacter = useDeleteCharacter()

  const level = user?.level ?? 0
  const levelName = user?.levelName && user.levelName !== '—' ? user.levelName : '黄卷青灯'
  const progress = Math.min(100, Math.max(0, Number(user?.progress) || 0))
  const visible = (myCharacters || []).filter((c) => {
    const status = c.raw?.status || 'published'
    const matchTab =
      tab === 'public'
        ? status === 'published'
        : tab === 'draft'
          ? status === 'draft'
          : status === 'archived'
    const q = query.trim().toLowerCase()
    return matchTab && (!q || c.title.toLowerCase().includes(q))
  })

  const handleDelete = (char) => {
    if (deleteCharacter.isPending) return
    if (typeof window !== 'undefined' && !window.confirm(`确定删除角色「${char.title}」吗？删除后将从工作室与发现页移除。`)) return
    deleteCharacter.mutate(char.id, {
      onSuccess: () => toast('角色已删除'),
      onError: (err) => toast(err?.message || '删除失败，请稍后重试'),
    })
  }

  return (
    <div className="page">
      <PageHeader title="工作室" back="/" />

      <div className="studio-search">
        <Search size={16} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索我的角色"
          aria-label="搜索我的角色"
        />
      </div>

      <section className="panel level-card">
        <div className="level-top">
          <div className="level-stack">
            <span className="level-prefix">Lv</span>
            <span className="level-number">{level}</span>
          </div>
          <span className="level-badge">
            {levelName} <b>{level || 1}</b>
          </span>
        </div>
        <div className="progress">
          <i style={{ width: `${progress}%` }} />
        </div>
        <div className="progress-meta">
          <span>{progress}%</span>
          <span>{myCharacters?.length || 0} 张角色卡</span>
        </div>
        <div className="level-next">
          <span>下一级</span>
          <span className="level-badge is-muted">
            黄卷青灯 <b>{(level || 0) + 1}</b>
          </span>
        </div>
        <button type="button" className="level-hint" onClick={() => toast('等级规则：发布角色卡并积累热度可提升作者等级')}>
          <Info size={13} /> 点击查看等级规则与福利 <ChevronRight size={13} />
        </button>
      </section>

      <div className="studio-cards">
        {studioCards.map((card) => (
          <button
            type="button"
            key={card.key}
            className={`panel studio-card${card.highlight ? ' is-highlight' : ''}`}
            onClick={() => {
              if (card.key === 'manual') navigate('/studio/create')
              else toast(`「${card.title}」暂未开放`)
            }}
          >
            <span className="studio-card-icon">
              <card.icon size={20} strokeWidth={1.8} />
            </span>
            <span className="studio-card-text">
              <b>{card.title}</b>
              <small>{card.desc}</small>
            </span>
            <ChevronRight size={16} className="menu-arrow" />
          </button>
        ))}
      </div>

      <div className="studio-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'public'}
          className={`studio-tab${tab === 'public' ? ' is-active' : ''}`}
          onClick={() => setTab('public')}
        >
          <Globe size={15} /> 已发布
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'draft'}
          className={`studio-tab${tab === 'draft' ? ' is-active' : ''}`}
          onClick={() => setTab('draft')}
        >
          <FileText size={15} /> 草稿
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'archive'}
          className={`studio-tab${tab === 'archive' ? ' is-active' : ''}`}
          onClick={() => setTab('archive')}
        >
          <Archive size={15} /> 归档
        </button>
      </div>

      {visible.length > 0 ? (
        <div className="app-grid" style={{ marginTop: 14 }}>
          {visible.map((char) => {
            const status = char.raw?.status || 'published'
            return (
              <div key={char.id} className="studio-char-item">
                <CharacterCard
                  char={char}
                  onOpen={() => {
                    if (status === 'published') navigate(`/chat/${char.id}`)
                    else navigate(`/studio/create?id=${char.id}`)
                  }}
                />
                <div className="studio-char-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => navigate(`/studio/create?id=${char.id}`)}
                  >
                    <PenLine size={13} /> 编辑
                  </button>
                  {status === 'published' ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => navigate(`/chat/${char.id}`)}
                    >
                      开始对话
                    </button>
                  ) : (
                    <span className="studio-char-status">草稿 · 仅自己可见</span>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm is-danger"
                    disabled={deleteCharacter.isPending}
                    onClick={() => handleDelete(char)}
                  >
                    删除
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="empty-state studio-empty">
          <span className="empty-icon">
            <ImageIcon size={26} strokeWidth={1.6} />
          </span>
          <p className="empty-title">{isLoading ? '正在加载我的角色…' : '还没有创建角色'}</p>
          <p className="empty-desc">创建你的第一个角色卡开始吧</p>
          {!isLoading && (
            <button
              type="button"
              className="btn btn-primary btn-sm studio-empty-action"
              onClick={() => navigate('/studio/create')}
            >
              <PenLine size={14} /> 手动创建角色
            </button>
          )}
        </div>
      )}
    </div>
  )
}
