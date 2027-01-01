import { Check, Clock, ContactRound, Download, Loader2, Pencil, Trash2 } from 'lucide-react'
import { resolveApiAsset } from '../../../config'
import {
  CHARACTER_STATUS,
  CHARACTER_VISIBILITY,
  fmtDateTime,
  optionLabel,
  toneFor,
} from '../schema'

const KNOWN_GRADES = new Set(['R', 'SR', 'SSR', 'UR'])

function Badge({ tone = 'neutral', children, title }) {
  return (
    <span className={`stt-badge is-${tone}`} title={title}>
      {children}
    </span>
  )
}

/** 关联标签与自由标签合并去重，与前台角色卡展示口径保持一致 */
function collectTags(item) {
  const linked = Array.isArray(item.tags)
    ? item.tags.map((tag) => (typeof tag === 'string' ? tag : tag?.name))
    : []
  const raw = Array.isArray(item.tags_raw) ? item.tags_raw : []
  return [...new Set([...linked, ...raw].map((tag) => String(tag || '').trim()).filter(Boolean))]
}

/**
 * 角色卡管理的卡片视图：
 * 封面、评级、状态、可见性、标签与更新时间集中展示，导出 / 编辑 / 删除保留在卡片底部。
 */
export default function CharacterCardGrid({
  items,
  busy = {},
  canEdit = true,
  canDelete = true,
  selectable = false,
  selectedIdSet,
  onToggleSelect,
  onEdit,
  onDelete,
  onExport,
}) {
  return (
    <div
      className={`stt-character-grid${selectable ? ' is-batch' : ''}`}
      role="list"
      aria-label="角色卡卡片列表"
    >
      {items.map((item) => {
        const name = item.name || `角色卡 #${item.id}`
        const version = String(item.character_version || '').trim()
        const grade = String(item.grade || '').trim().toUpperCase()
        const gradeText = KNOWN_GRADES.has(grade) ? grade : '无评级'
        const cover = resolveApiAsset(item.cover_url || item.avatar_url || '')
        const tags = collectTags(item)
        const visibleTags = tags.slice(0, 3)
        const hiddenTagCount = Math.max(0, tags.length - visibleTags.length)
        const exportBusy = Boolean(busy[`export:${item.id}`])
        const statusLabel = optionLabel(CHARACTER_STATUS, item.status) || '—'
        const visibilityLabel = optionLabel(CHARACTER_VISIBILITY, item.visibility) || '—'
        const selected = Boolean(selectedIdSet?.has(item.id))

        return (
          <article
            key={item.id}
            className={`stt-character-card${selectable ? ' is-selectable' : ''}${
              selected ? ' is-selected' : ''
            }`}
            role="listitem"
          >
            {selectable ? (
              <button
                type="button"
                className="stt-character-select-hit"
                aria-pressed={selected}
                aria-label={`${selected ? '取消选择' : '选择'} ${name}`}
                onClick={() => onToggleSelect?.(item.id)}
              >
                <span className="stt-character-select-box" aria-hidden="true">
                  {selected ? <Check size={14} strokeWidth={3} /> : null}
                </span>
              </button>
            ) : null}
            <div className="stt-character-cover">
              <span className="stt-character-cover-fallback" aria-hidden="true">
                <ContactRound size={36} strokeWidth={1.35} />
              </span>
              {cover ? (
                <img
                  className="stt-character-cover-img"
                  src={cover}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable="false"
                  onError={(event) => event.currentTarget.classList.add('is-broken')}
                />
              ) : null}
              <span
                className="stt-character-grade"
                data-grade={KNOWN_GRADES.has(grade) ? grade : 'none'}
              >
                {gradeText}
              </span>
              {item.nsfw ? (
                <span className="stt-character-nsfw" title="包含 NSFW 内容">
                  NSFW
                </span>
              ) : null}
            </div>

            <div className="stt-character-body">
              <div className="stt-character-title-row">
                {!selectable && canEdit && onEdit ? (
                  <button
                    type="button"
                    className="stt-character-name"
                    title={`编辑 ${name}`}
                    onClick={() => onEdit(item)}
                  >
                    {name}
                  </button>
                ) : (
                  <span className="stt-character-name" title={name}>
                    {name}
                  </span>
                )}
                {version ? (
                  <span className="stt-character-version" title={`角色版本 ${version}`}>
                    {version}
                  </span>
                ) : null}
              </div>

              <div className="stt-character-status">
                <Badge tone={toneFor(item.status)}>{statusLabel}</Badge>
                <Badge tone={toneFor(item.visibility)}>{visibilityLabel}</Badge>
              </div>

              <div className="stt-character-tags" title={tags.join('、') || '暂无标签'}>
                {visibleTags.length ? (
                  visibleTags.map((tag) => (
                    <span className="stt-character-tag" key={tag}>
                      {tag}
                    </span>
                  ))
                ) : (
                  <span className="stt-character-tag is-empty">暂无标签</span>
                )}
                {hiddenTagCount > 0 ? (
                  <span
                    className="stt-character-tag-more"
                    title={`另有 ${hiddenTagCount} 个标签`}
                  >
                    +{hiddenTagCount}
                  </span>
                ) : null}
              </div>

              <div className="stt-character-updated" title={`更新时间 ${fmtDateTime(item.updated_at)}`}>
                <Clock size={12} strokeWidth={1.8} />
                <span>更新于 {fmtDateTime(item.updated_at)}</span>
              </div>
            </div>

            {!selectable ? (
            <div className="stt-character-actions">
              {onExport ? (
                <button
                  type="button"
                  className="stt-row-btn"
                  title={`导出${name}为文件`}
                  aria-label={`导出${name}`}
                  disabled={exportBusy}
                  onClick={() => onExport(item)}
                >
                  {exportBusy ? (
                    <Loader2 size={13} className="stt-spin" />
                  ) : (
                    <Download size={13} />
                  )}
                  <span className="stt-row-btn-text">{exportBusy ? '导出中' : '导出'}</span>
                </button>
              ) : null}

              {canEdit && onEdit ? (
                <button
                  type="button"
                  className="stt-row-btn"
                  title={`编辑${name}`}
                  aria-label={`编辑${name}`}
                  onClick={() => onEdit(item)}
                >
                  <Pencil size={13} />
                  <span className="stt-row-btn-text">编辑</span>
                </button>
              ) : null}

              {canDelete && onDelete ? (
                <button
                  type="button"
                  className="stt-row-btn is-danger"
                  title={`删除${name}`}
                  aria-label={`删除${name}`}
                  onClick={() => onDelete(item)}
                >
                  <Trash2 size={13} />
                  <span className="stt-row-btn-text">删除</span>
                </button>
              ) : null}

              {!canEdit && !canDelete ? (
                <span className="stt-muted-cell">只读</span>
              ) : null}
            </div>
            ) : null}
          </article>
        )
      })}
    </div>
  )
}
