import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Info,
  ListTree,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { Switch } from '../../../components/kit'
import {
  BEHAVIOR_FLAGS,
  LENGTH_PARAMS,
  ROLE_OPTIONS,
  SAMPLING_PARAMS,
  activeOrderGroup,
  buildPresetPayload,
  canDeletePrompt,
  canDuplicatePrompt,
  canEditPromptContent,
  deepClone,
  editorStateFromPreset,
  formatParamNumber,
  groupLabel,
  newPromptIdentifier,
  promptKind,
  roleLabel,
  slotFillHint,
} from '../presets/presetModel'

/* ------------------------------------------------------------------ */
/* 数值参数控件：滑块 + 数字输入，支持恢复默认                           */
/* ------------------------------------------------------------------ */

function ParamNumberControl({ descriptor, value, isSet, onChange }) {
  const effective = isSet && Number.isFinite(Number(value)) ? Number(value) : descriptor.default
  const [draft, setDraft] = useState(() => formatParamNumber(effective, descriptor.precision))

  useEffect(() => {
    setDraft(formatParamNumber(effective, descriptor.precision))
  }, [effective, descriptor.precision])

  const commit = (raw) => {
    const trimmed = String(raw).trim()
    if (trimmed === '') {
      onChange(undefined)
      return
    }
    const numeric = Number(trimmed)
    if (!Number.isFinite(numeric)) {
      setDraft(formatParamNumber(effective, descriptor.precision))
      return
    }
    const clamped = Math.min(descriptor.max, Math.max(descriptor.min, numeric))
    onChange(Number(clamped.toFixed(descriptor.precision)))
  }

  return (
    <div className={`preset-param${isSet ? ' is-set' : ''}`}>
      <div className="preset-param-head">
        <div className="preset-param-title">
          <span className="preset-param-label">{descriptor.label}</span>
          <span className="preset-param-short">{descriptor.short}</span>
        </div>
        {isSet ? (
          <button
            type="button"
            className="preset-param-reset"
            title="恢复默认值（不再显式写入该参数）"
            onClick={() => onChange(undefined)}
          >
            <RotateCcw size={11} />
            恢复默认
          </button>
        ) : (
          <span className="preset-param-tag">默认值</span>
        )}
      </div>
      <div className="preset-param-control">
        <input
          type="range"
          className="preset-range"
          min={descriptor.min}
          max={descriptor.max}
          step={descriptor.step}
          value={effective}
          onChange={(event) =>
            onChange(Number(Number(event.target.value).toFixed(descriptor.precision)))
          }
          aria-label={`${descriptor.label} 滑块`}
        />
        <div className="preset-number-wrap">
          <input
            type="number"
            className="stt-input preset-number-input"
            inputMode="decimal"
            min={descriptor.min}
            max={descriptor.max}
            step={descriptor.step}
            value={draft}
            onChange={(event) => {
              const raw = event.target.value
              setDraft(raw)
              const trimmed = raw.trim()
              if (trimmed === '') return
              if (trimmed.endsWith('.') || trimmed === '-') return
              const numeric = Number(trimmed)
              if (Number.isFinite(numeric) && numeric >= descriptor.min && numeric <= descriptor.max) {
                onChange(Number(numeric.toFixed(descriptor.precision)))
              }
            }}
            onBlur={(event) => commit(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                commit(event.currentTarget.value)
                event.currentTarget.blur()
              }
            }}
            aria-label={descriptor.label}
          />
        </div>
      </div>
      <p className="preset-param-help">{descriptor.help}</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 单个提示词卡片                                                      */
/* ------------------------------------------------------------------ */

function PromptCard({
  prompt,
  orderItem,
  position,
  total,
  expanded,
  onToggleExpand,
  onToggleEnabled,
  onMove,
  onUpdate,
  onDuplicate,
  onDelete,
}) {
  const enabled = orderItem.enabled !== false
  const hint = slotFillHint(prompt)
  const kind = promptKind(prompt)
  const editable = canEditPromptContent(prompt)
  const content = typeof prompt.content === 'string' ? prompt.content : ''
  const previewText = hint ? hint : content.trim() || '（内容为空，可展开编辑）'

  const kindBadge =
    kind === 'marker' ? (
      <span className="preset-prompt-tag is-marker">
        {prompt.marker ? '占位标记' : '运行时槽位'}
      </span>
    ) : kind === 'system' ? (
      <span className="preset-prompt-tag is-system">系统提示词</span>
    ) : (
      <span className="preset-prompt-tag is-custom">自定义</span>
    )

  return (
    <li
      className={`preset-prompt${enabled ? '' : ' is-disabled'}${expanded ? ' is-open' : ''}`}
      data-prompt-id={prompt.identifier}
    >
      <div className="preset-prompt-head">
        <span className="preset-prompt-index" aria-hidden="true">
          {String(position + 1).padStart(2, '0')}
        </span>
        <Switch
          checked={enabled}
          onChange={(next) => onToggleEnabled(prompt.identifier, next)}
          label={`${enabled ? '停用' : '启用'}提示词 ${prompt.name || prompt.identifier}`}
        />
        <button
          type="button"
          className="preset-prompt-main"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          title={expanded ? '收起详情' : '展开编辑提示词'}
        >
          <span className="preset-prompt-name-row">
            <span className="preset-prompt-name">{prompt.name || prompt.identifier}</span>
            {kindBadge}
            <span className="preset-prompt-id">#{prompt.identifier}</span>
          </span>
          <span className="preset-prompt-preview">
            <span className={`preset-role is-${prompt.role || 'system'}`}>
              {roleLabel(prompt.role)}
            </span>
            <span className="preset-prompt-preview-text">{previewText}</span>
          </span>
        </button>
        <div className="preset-prompt-actions">
          <button
            type="button"
            className="preset-icon-btn"
            disabled={position === 0}
            title="上移（更靠前发送）"
            aria-label={`上移提示词 ${prompt.name || prompt.identifier}`}
            onClick={() => onMove(prompt.identifier, -1)}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            className="preset-icon-btn"
            disabled={position === total - 1}
            title="下移（更靠后发送）"
            aria-label={`下移提示词 ${prompt.name || prompt.identifier}`}
            onClick={() => onMove(prompt.identifier, 1)}
          >
            <ArrowDown size={14} />
          </button>
          <button
            type="button"
            className="preset-icon-btn preset-prompt-chevron"
            aria-expanded={expanded}
            aria-label={`${expanded ? '收起' : '展开'}提示词 ${prompt.name || prompt.identifier}`}
            title={expanded ? '收起' : '展开编辑'}
            onClick={onToggleExpand}
          >
            <ChevronDown size={15} />
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="preset-prompt-detail">
          <div className="preset-prompt-fields">
            <label className="preset-field">
              <span>显示名称</span>
              <input
                className="stt-input"
                value={prompt.name || ''}
                maxLength={191}
                onChange={(event) => onUpdate(prompt.identifier, { name: event.target.value })}
                placeholder="提示词名称"
              />
            </label>
            <label className="preset-field">
              <span>消息角色</span>
              <select
                className="stt-input preset-select"
                value={prompt.role || 'system'}
                onChange={(event) => onUpdate(prompt.identifier, { role: event.target.value })}
              >
                {ROLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {editable ? (
            <label className="preset-field">
              <span>
                提示词内容
                {prompt.identifier === 'main' ? ' · 主系统提示词' : ''}
                {prompt.identifier === 'jailbreak' ? ' · 历史后指令' : ''}
                {prompt.identifier === 'nsfw' ? ' · 辅助提示词' : ''}
              </span>
              <textarea
                className="stt-textarea preset-prompt-textarea"
                rows={5}
                value={content}
                onChange={(event) =>
                  onUpdate(prompt.identifier, { content: event.target.value })
                }
                placeholder="输入提示词内容，可使用 {{char}}、{{user}} 等变量…"
                spellCheck={false}
              />
            </label>
          ) : (
            <div className="preset-slot-note">
              <Info size={15} />
              <div>
                <strong>占位槽位 · 内容由运行时注入</strong>
                <p>
                  {hint ||
                    '该提示词是占位标记，不对应固定文本；启用后系统会在当前顺序位置注入对应内容。'}
                </p>
              </div>
            </div>
          )}

          {prompt.identifier === 'main' ? (
            <p className="preset-inline-hint">
              <Info size={13} />
              角色卡自带「系统提示词」时会覆盖 Main Prompt；未设置时使用这里的内容。保存时会自动同步到预设主系统提示词。
            </p>
          ) : null}
          {prompt.identifier === 'jailbreak' ? (
            <p className="preset-inline-hint">
              <Info size={13} />
              角色卡自带「历史后指令」时优先使用角色卡；否则使用这里的内容。保存时会自动同步到预设的历史后指令。
            </p>
          ) : null}
          {prompt.identifier === 'nsfw' ? (
            <p className="preset-inline-hint">
              <Info size={13} />
              Auxiliary Prompt（辅助提示词）：可用于补充写作风格、语气或附加指令；停用后不会发送。
            </p>
          ) : null}
          {prompt.identifier === 'impersonate' ? (
            <p className="preset-inline-hint">
              <Info size={13} />
              该槽位的内容会同步到预设的「扮演用户提示词」；在顺序中启用后才会发送。
            </p>
          ) : null}

          <div className="preset-prompt-detail-foot">
            <span className="preset-prompt-meta">
              <code>{prompt.identifier}</code>
              <span>
                {enabled ? '当前顺序组：已启用' : '当前顺序组：已停用（仍保留配置）'}
              </span>
            </span>
            <div className="preset-prompt-detail-actions">
              {canDuplicatePrompt(prompt) ? (
                <button
                  type="button"
                  className="preset-mini-btn"
                  onClick={() => onDuplicate(prompt.identifier)}
                >
                  <Copy size={13} />
                  复制一份
                </button>
              ) : null}
              {canDeletePrompt(prompt) ? (
                <button
                  type="button"
                  className="preset-mini-btn is-danger"
                  onClick={() => onDelete(prompt.identifier)}
                >
                  <Trash2 size={13} />
                  删除
                </button>
              ) : (
                <span className="preset-lock-note">
                  {prompt.marker || hint ? '内置槽位可停用，不可删除' : '内置系统提示词可停用，不可删除'}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* 预设编辑器                                                          */
/* ------------------------------------------------------------------ */

export default function PresetEditorModal({ mode = 'create', item = null, ctx = {}, onSave, onClose }) {
  const editing = mode === 'edit' && item
  const [state, setState] = useState(() => editorStateFromPreset(item, mode))
  const [activeTab, setActiveTab] = useState('params')
  const [activeGroupIndex, setActiveGroupIndex] = useState(() => {
    const active = activeOrderGroup(state.groups)
    const index = state.groups.indexOf(active)
    return index >= 0 ? index : 0
  })
  const [expandedPrompt, setExpandedPrompt] = useState(null)
  const [advancedOpen, setAdvancedOpen] = useState(() => Boolean(state.advancedText.trim()))
  const [promptQuery, setPromptQuery] = useState('')
  const [promptFilter, setPromptFilter] = useState('all')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const titleId = `preset-editor-${useId().replace(/:/g, '')}`
  const bodyRef = useRef(null)

  /* 打开时聚焦预设名称；关闭后归还焦点 */
  useEffect(() => {
    const previous = document.activeElement
    const first = document.querySelector('[data-preset-autofocus]')
    if (first instanceof HTMLElement) first.focus({ preventScroll: true })
    return () => {
      if (previous instanceof HTMLElement && document.contains(previous)) {
        previous.focus?.({ preventScroll: true })
      }
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !saving) onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, saving])

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 })
  }, [activeTab])

  const clearError = (key) => {
    setErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
    if (formError) setFormError('')
  }

  const setField = (key, value) => {
    setState((prev) => ({ ...prev, [key]: value }))
    clearError(key)
  }

  const connections = Array.isArray(ctx.connections) ? ctx.connections : []
  const selectedConnection = connections.find(
    (connection) => String(connection.id) === String(state.api_connection_id),
  )

  const activeGroup = state.groups[activeGroupIndex] || state.groups[0]
  const promptById = useMemo(
    () => new Map(state.prompts.map((prompt) => [prompt.identifier, prompt])),
    [state.prompts],
  )
  const orderedPrompts = useMemo(() => {
    const order = activeGroup?.order || []
    return order
      .map((orderItem, position) => ({
        orderItem,
        position,
        prompt: promptById.get(orderItem.identifier),
      }))
      .filter((row) => row.prompt)
  }, [activeGroup, promptById])

  const enabledCount = orderedPrompts.filter((row) => row.orderItem.enabled !== false).length
  const totalPrompts = orderedPrompts.length
  const normalizedPromptQuery = promptQuery.trim().toLowerCase()
  const filteredPrompts = orderedPrompts.filter(({ prompt, orderItem }) => {
    if (promptFilter === 'enabled' && orderItem.enabled === false) return false
    if (promptFilter === 'disabled' && orderItem.enabled !== false) return false
    if (!normalizedPromptQuery) return true
    const haystack = [
      prompt.name,
      prompt.identifier,
      prompt.content,
      slotFillHint(prompt),
      roleLabel(prompt.role),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(normalizedPromptQuery)
  })
  const isPromptFiltered = Boolean(normalizedPromptQuery) || promptFilter !== 'all'
  const explicitParamCount = Object.keys(state.structured || {}).length
  const advancedParamCount = (() => {
    const text = state.advancedText.trim()
    if (!text) return 0
    try {
      const parsed = JSON.parse(text)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? Object.keys(parsed).length
        : 0
    } catch {
      return 0
    }
  })()

  const mainPrompt = promptById.get('main')
  const jailbreakPrompt = promptById.get('jailbreak')
  const impersonatePrompt = promptById.get('impersonate')

  /* ------------------------------ 参数操作 ------------------------------ */

  const setStructured = (key, value) => {
    setState((prev) => {
      const next = { ...(prev.structured || {}) }
      if (value === undefined || value === null) delete next[key]
      else next[key] = value
      return { ...prev, structured: next }
    })
    clearError('advanced')
  }

  /* ------------------------------ 提示词操作 ------------------------------ */

  const updateGroupOrder = (updater) => {
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((group, index) =>
        index === activeGroupIndex ? { ...group, order: updater(group.order || []) } : group,
      ),
    }))
  }

  const togglePromptEnabled = (identifier, enabled) => {
    updateGroupOrder((order) =>
      order.map((entry) =>
        entry.identifier === identifier ? { ...entry, enabled: Boolean(enabled) } : entry,
      ),
    )
  }

  const setAllPromptsEnabled = (enabled) => {
    updateGroupOrder((order) => order.map((entry) => ({ ...entry, enabled: Boolean(enabled) })))
  }

  const movePrompt = (identifier, direction) => {
    updateGroupOrder((order) => {
      const index = order.findIndex((entry) => entry.identifier === identifier)
      const target = index + direction
      if (index < 0 || target < 0 || target >= order.length) return order
      const next = [...order]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const updatePrompt = (identifier, patch) => {
    setState((prev) => ({
      ...prev,
      prompts: prev.prompts.map((prompt) =>
        prompt.identifier === identifier ? { ...prompt, ...patch } : prompt,
      ),
    }))
  }

  const addPrompt = () => {
    const identifier = newPromptIdentifier()
    const prompt = {
      identifier,
      name: '自定义提示词',
      role: 'system',
      content: '',
      system_prompt: false,
      marker: false,
    }
    setState((prev) => ({
      ...prev,
      prompts: [...prev.prompts, prompt],
      groups: prev.groups.map((group, index) =>
        index === activeGroupIndex
          ? { ...group, order: [...(group.order || []), { identifier, enabled: true }] }
          : { ...group, order: [...(group.order || []), { identifier, enabled: false }] },
      ),
    }))
    setActiveTab('prompts')
    setPromptQuery('')
    setPromptFilter('all')
    setExpandedPrompt(identifier)
    window.setTimeout(() => {
      document.querySelector(`[data-prompt-id="${identifier}"]`)?.scrollIntoView({ block: 'nearest' })
    }, 60)
  }

  const duplicatePrompt = (identifier) => {
    const source = state.prompts.find((prompt) => prompt.identifier === identifier)
    if (!canDuplicatePrompt(source)) return
    const newIdentifier = newPromptIdentifier()
    const copy = {
      ...deepClone(source),
      identifier: newIdentifier,
      name: `${source.name || '提示词'} 副本`,
      system_prompt: false,
      marker: false,
    }
    setState((prev) => {
      const prompts = [...prev.prompts]
      const index = prompts.findIndex((prompt) => prompt.identifier === identifier)
      prompts.splice(index + 1, 0, copy)
      const groups = prev.groups.map((group, groupIndex) => {
        const order = [...(group.order || [])]
        const orderIndex = order.findIndex((entry) => entry.identifier === identifier)
        const sourceEnabled = orderIndex >= 0 && order[orderIndex].enabled !== false
        const entry = {
          identifier: newIdentifier,
          enabled: groupIndex === activeGroupIndex ? sourceEnabled : false,
        }
        if (orderIndex >= 0) order.splice(orderIndex + 1, 0, entry)
        else order.push(entry)
        return { ...group, order }
      })
      return { ...prev, prompts, groups }
    })
    setExpandedPrompt(newIdentifier)
    setPromptQuery('')
    setPromptFilter('all')
  }

  const deletePrompt = (identifier) => {
    const target = state.prompts.find((prompt) => prompt.identifier === identifier)
    if (!canDeletePrompt(target)) return
    setState((prev) => ({
      ...prev,
      prompts: prev.prompts.filter((prompt) => prompt.identifier !== identifier),
      groups: prev.groups.map((group) => ({
        ...group,
        order: (group.order || []).filter((entry) => entry.identifier !== identifier),
      })),
    }))
    if (expandedPrompt === identifier) setExpandedPrompt(null)
  }

  const jumpToPrompt = (identifier) => {
    setActiveTab('prompts')
    setPromptQuery('')
    setPromptFilter('all')
    setExpandedPrompt(identifier)
    window.setTimeout(() => {
      document.querySelector(`[data-prompt-id="${identifier}"]`)?.scrollIntoView({ block: 'nearest' })
    }, 80)
  }

  /* ------------------------------ 提交 ------------------------------ */

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return
    const { payload, errors: validationErrors } = buildPresetPayload(state)
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors)
      if (validationErrors.advanced) {
        setActiveTab('params')
        setAdvancedOpen(true)
      }
      if (validationErrors.prompts) setActiveTab('prompts')
      setFormError('请先修正标出的问题，再保存预设。')
      return
    }
    setErrors({})
    setFormError('')
    setSaving(true)
    try {
      await onSave(payload)
    } catch (err) {
      const serverErrors = err?.errors && typeof err.errors === 'object' ? err.errors : null
      if (serverErrors) {
        const normalized = {}
        for (const [key, messages] of Object.entries(serverErrors)) {
          normalized[key] = Array.isArray(messages) ? messages[0] : String(messages)
        }
        setErrors(normalized)
      }
      setFormError(err?.message || '保存失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  const tabs = [
    { key: 'params', label: '生成参数', icon: SlidersHorizontal, badge: `${explicitParamCount} 项已设` },
    { key: 'prompts', label: '提示词管理', icon: ListTree, badge: `${enabledCount} / ${totalPrompts} 启用` },
    { key: 'system', label: '系统与扩展', icon: FileText, badge: null },
  ]

  return (
    <div
      className="stt-modal-backdrop preset-editor-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose?.()
      }}
    >
      <div
        className="stt-modal is-wide preset-editor-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="stt-modal-head preset-editor-head">
          <div className="stt-modal-heading">
            <span className="stt-modal-icon">
              <SlidersHorizontal size={18} strokeWidth={1.8} />
            </span>
            <div className="stt-modal-titles">
              <h2 id={titleId}>{editing ? '编辑模型预设' : '新建模型预设'}</h2>
              <p>SillyTavern 风格预设编辑器：采样参数、提示词启用与顺序、系统指令都可以可视化调整。</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn preset-editor-close"
            aria-label="关闭预设编辑器"
            disabled={saving}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="preset-editor-form">
          <div className="preset-top">
            <div className="preset-top-grid">
              <label className="preset-field">
                <span>
                  预设名称 <em>*</em>
                </span>
                <input
                  className={`stt-input${errors.name ? ' has-error' : ''}`}
                  data-preset-autofocus
                  value={state.name}
                  maxLength={191}
                  placeholder="例如：角色扮演 · 细腻叙事"
                  aria-invalid={Boolean(errors.name)}
                  onChange={(event) => setField('name', event.target.value)}
                />
                {errors.name ? <small className="stt-field-error">{errors.name}</small> : null}
              </label>

              <label className="preset-field">
                <span>对话模型连接</span>
                <select
                  className="stt-input preset-select"
                  value={state.api_connection_id}
                  onChange={(event) => setField('api_connection_id', event.target.value)}
                >
                  <option value="">未绑定（按默认路由 / 会话设置）</option>
                  {connections.map((connection) => (
                    <option key={connection.id} value={String(connection.id)}>
                      {connection.name}
                      {connection.provider ? ` · ${connection.provider}` : ''}
                      {connection.default_model ? ` · ${connection.default_model}` : ''}
                    </option>
                  ))}
                </select>
                <small className="preset-hint">
                  {selectedConnection
                    ? `当前绑定：${selectedConnection.name}${
                        selectedConnection.default_model
                          ? `（${selectedConnection.default_model}）`
                          : ''
                      }`
                    : connections.length
                      ? '未绑定连接时，使用会话选择的模型连接。'
                      : '还没有可选的对话模型连接，可先到「对话模型管理」创建。'}
                </small>
              </label>

              <label className="preset-field">
                <span>描述</span>
                <input
                  className={`stt-input${errors.description ? ' has-error' : ''}`}
                  value={state.description}
                  maxLength={512}
                  placeholder="这份预设适合什么场景？例如：日常对话、细腻角色扮演、长文创作…"
                  onChange={(event) => setField('description', event.target.value)}
                />
                {errors.description ? (
                  <small className="stt-field-error">{errors.description}</small>
                ) : null}
              </label>
            </div>

            <div className="preset-flags">
              <div className="preset-flag">
                <div className="preset-flag-text">
                  <strong>
                    设为默认预设
                    {state.is_default ? (
                      <span className="preset-flag-on">
                        <Star size={11} fill="currentColor" /> 当前默认
                      </span>
                    ) : null}
                  </strong>
                  <small>同租户只保留一个默认预设；设为默认时会自动取消其他预设的默认标记。新对话未指定预设时优先使用它。</small>
                </div>
                <Switch
                  checked={state.is_default}
                  onChange={(next) => setField('is_default', next)}
                  label="设为默认预设"
                />
              </div>
              <div className="preset-flag">
                <div className="preset-flag-text">
                  <strong>对租户公开</strong>
                  <small>公开后同租户成员可以看到并选用这份预设；私有预设仅管理员可见。</small>
                </div>
                <Switch
                  checked={state.is_public}
                  onChange={(next) => setField('is_public', next)}
                  label="对租户公开"
                />
              </div>
            </div>
          </div>

          {formError ? (
            <div className="stt-alert is-danger preset-form-error" role="alert">
              <AlertTriangle size={15} />
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="preset-tabs" role="tablist" aria-label="预设编辑分区">
            {tabs.map((tab) => {
              const TabIcon = tab.icon
              const selected = activeTab === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  id={`preset-tab-${tab.key}`}
                  aria-selected={selected}
                  aria-controls={`preset-panel-${tab.key}`}
                  className={`preset-tab${selected ? ' is-active' : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  <TabIcon size={15} />
                  <span>{tab.label}</span>
                  {tab.badge ? <span className="preset-tab-badge">{tab.badge}</span> : null}
                </button>
              )
            })}
          </div>

          <div
            className="stt-modal-body preset-editor-body"
            ref={bodyRef}
            role="tabpanel"
            id={`preset-panel-${activeTab}`}
            aria-labelledby={`preset-tab-${activeTab}`}
          >
            {/* ------------------------------ 生成参数 ------------------------------ */}
            {activeTab === 'params' ? (
              <div className="preset-pane">
                <section className="preset-section">
                  <div className="preset-section-head">
                    <div>
                      <h3>采样参数</h3>
                      <p>控制模型的随机性、重复惩罚与候选词范围；拖动滑块或直接输入数值。</p>
                    </div>
                    <span className="preset-section-tag">
                      已显式设置 {explicitParamCount} 项
                    </span>
                  </div>
                  <div className="preset-param-grid">
                    {SAMPLING_PARAMS.map((descriptor) => (
                      <ParamNumberControl
                        key={descriptor.key}
                        descriptor={descriptor}
                        value={state.structured[descriptor.key]}
                        isSet={Object.prototype.hasOwnProperty.call(state.structured, descriptor.key)}
                        onChange={(value) => setStructured(descriptor.key, value)}
                      />
                    ))}
                  </div>
                </section>

                <section className="preset-section">
                  <div className="preset-section-head">
                    <div>
                      <h3>长度与上下文</h3>
                      <p>决定单条回复的最大长度以及可发送给模型的上下文预算。</p>
                    </div>
                  </div>
                  <div className="preset-param-grid">
                    {LENGTH_PARAMS.map((descriptor) => (
                      <ParamNumberControl
                        key={descriptor.key}
                        descriptor={descriptor}
                        value={state.structured[descriptor.key]}
                        isSet={Object.prototype.hasOwnProperty.call(state.structured, descriptor.key)}
                        onChange={(value) => setStructured(descriptor.key, value)}
                      />
                    ))}
                  </div>
                </section>

                <section className="preset-section">
                  <div className="preset-section-head">
                    <div>
                      <h3>请求行为</h3>
                      <p>流式输出、继续预填充等生成行为开关；与预设一起保存，并可随预设导出。</p>
                    </div>
                  </div>
                  <div className="preset-flag-grid">
                    {BEHAVIOR_FLAGS.map((flag) => {
                      const isSet = Object.prototype.hasOwnProperty.call(state.structured, flag.key)
                      const checked = isSet ? Boolean(state.structured[flag.key]) : flag.default
                      return (
                        <div key={flag.key} className={`preset-flag-card${isSet ? ' is-set' : ''}`}>
                          <div className="preset-flag-text">
                            <strong>
                              {flag.label}
                              {!isSet ? <span className="preset-param-tag">默认</span> : null}
                            </strong>
                            <small>{flag.help}</small>
                          </div>
                          <Switch
                            checked={checked}
                            onChange={(next) => setStructured(flag.key, next)}
                            label={flag.label}
                          />
                        </div>
                      )
                    })}
                  </div>
                </section>

                <section className="preset-section">
                  <div className="preset-section-head">
                    <div>
                      <h3>高级参数（可选）</h3>
                      <p>
                        上面没有覆盖到的模型 / 服务商专有字段放在这里，通常无需修改；导入 SillyTavern 预设时会自动保留。
                      </p>
                    </div>
                    <span className="preset-section-tag">
                      {advancedParamCount ? `${advancedParamCount} 项` : '无额外参数'}
                    </span>
                  </div>
                  <details
                    className="preset-advanced"
                    open={advancedOpen}
                    onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
                  >
                    <summary>
                      <span className="preset-advanced-summary">
                        <span className="preset-advanced-chevron">
                          <ChevronDown size={14} />
                        </span>
                        展开 / 收起扩展参数 JSON
                      </span>
                      <span className="preset-advanced-preview">
                        {advancedParamCount
                          ? Object.keys(
                              (() => {
                                try {
                                  return JSON.parse(state.advancedText)
                                } catch {
                                  return {}
                                }
                              })(),
                            )
                              .slice(0, 4)
                              .join(' · ') + (advancedParamCount > 4 ? ` · +${advancedParamCount - 4}` : '')
                          : '例如 chat_completion_source、wi_format…'}
                      </span>
                    </summary>
                    <div className="preset-advanced-body">
                      <label className="preset-field">
                        <span>扩展参数（JSON 对象）</span>
                        <textarea
                          className={`stt-textarea is-mono preset-advanced-json${
                            errors.advanced ? ' has-error' : ''
                          }`}
                          rows={7}
                          value={state.advancedText}
                          spellCheck={false}
                          aria-invalid={Boolean(errors.advanced)}
                          placeholder={'{\n  "chat_completion_source": "custom",\n  "wi_format": "{0}"\n}'}
                          onChange={(event) => {
                            setState((prev) => ({ ...prev, advancedText: event.target.value }))
                            clearError('advanced')
                          }}
                        />
                      </label>
                      {errors.advanced ? (
                        <p className="stt-field-error">{errors.advanced}</p>
                      ) : (
                        <p className="preset-hint">
                          只填写结构化面板未覆盖的字段；如果这里出现 temperature、top_p 等已管理的字段，保存时会提示冲突。
                        </p>
                      )}
                    </div>
                  </details>
                </section>
              </div>
            ) : null}

            {/* ------------------------------ 提示词管理 ------------------------------ */}
            {activeTab === 'prompts' ? (
              <div className="preset-pane">
                <div className="preset-prompt-toolbar">
                  <div className="preset-prompt-toolbar-info">
                    <span className="preset-prompt-toolbar-icon">
                      <ListTree size={17} />
                    </span>
                    <div>
                      <strong>提示词编排</strong>
                      <p>
                        列表从上到下就是发送给模型的顺序。每个提示词可单独启用 / 停用；停用后仍保留内容，随时可以重新打开。
                      </p>
                    </div>
                  </div>
                  <div className="preset-prompt-toolbar-actions">
                    <button
                      type="button"
                      className="preset-mini-btn"
                      onClick={() => setAllPromptsEnabled(true)}
                    >
                      <Check size={13} />
                      全部启用
                    </button>
                    <button
                      type="button"
                      className="preset-mini-btn"
                      onClick={() => setAllPromptsEnabled(false)}
                    >
                      <X size={13} />
                      全部停用
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm preset-add-prompt-btn"
                      onClick={addPrompt}
                    >
                      <Plus size={14} />
                      添加提示词
                    </button>
                  </div>
                </div>

                <div className="preset-group-bar">
                  <div className="preset-group-select">
                    <span>提示词顺序组</span>
                    {state.groups.length > 1 ? (
                      <select
                        className="stt-input preset-select preset-group-select-input"
                        value={activeGroupIndex}
                        onChange={(event) => setActiveGroupIndex(Number(event.target.value))}
                        aria-label="选择提示词顺序组"
                      >
                        {state.groups.map((group, index) => (
                          <option key={`${group.character_id ?? 'group'}-${index}`} value={index}>
                            {groupLabel(group, index)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="preset-group-pill">
                        {groupLabel(activeGroup, activeGroupIndex)}
                      </span>
                    )}
                  </div>
                  <div className="preset-group-summary">
                    <span className="preset-group-count">
                      <strong>{enabledCount}</strong> / {totalPrompts} 个提示词启用
                    </span>
                    <small>
                      {state.groups.length > 1
                        ? '聊天时优先匹配角色专属顺序组，其次匹配 #100001（ST 标准）或 #100000（旧版）全局组，否则使用第一组。'
                        : '聊天时优先匹配角色专属组，其次使用 #100001（ST 标准）或 #100000（旧版）全局组；只有一个组时直接使用该组。'}
                    </small>
                  </div>
                </div>

                <div className="preset-prompt-filters">
                  <label className="preset-prompt-search">
                    <Search size={14} />
                    <input
                      value={promptQuery}
                      onChange={(event) => setPromptQuery(event.target.value)}
                      placeholder="搜索提示词名称、identifier 或内容…"
                      aria-label="搜索提示词"
                    />
                    {promptQuery ? (
                      <button
                        type="button"
                        className="preset-search-clear"
                        aria-label="清空提示词搜索"
                        onClick={() => setPromptQuery('')}
                      >
                        <X size={12} />
                      </button>
                    ) : null}
                  </label>
                  <div className="preset-prompt-filter-tabs" role="group" aria-label="按启用状态筛选提示词">
                    {[
                      { key: 'all', label: '全部', count: totalPrompts },
                      { key: 'enabled', label: '已启用', count: enabledCount },
                      { key: 'disabled', label: '已停用', count: totalPrompts - enabledCount },
                    ].map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        className={`preset-filter-btn${promptFilter === option.key ? ' is-active' : ''}`}
                        aria-pressed={promptFilter === option.key}
                        onClick={() => setPromptFilter(option.key)}
                      >
                        {option.label}
                        <span>{option.count}</span>
                      </button>
                    ))}
                  </div>
                  {isPromptFiltered ? (
                    <span className="preset-filter-result">显示 {filteredPrompts.length} / {totalPrompts}</span>
                  ) : null}
                </div>

                <ul className="preset-prompt-list">
                  {filteredPrompts.map(({ prompt, orderItem, position }) => (
                    <PromptCard
                      key={prompt.identifier}
                      prompt={prompt}
                      orderItem={orderItem}
                      position={position}
                      total={orderedPrompts.length}
                      expanded={expandedPrompt === prompt.identifier}
                      onToggleExpand={() =>
                        setExpandedPrompt((current) =>
                          current === prompt.identifier ? null : prompt.identifier,
                        )
                      }
                      onToggleEnabled={togglePromptEnabled}
                      onMove={movePrompt}
                      onUpdate={updatePrompt}
                      onDuplicate={duplicatePrompt}
                      onDelete={deletePrompt}
                    />
                  ))}
                </ul>
                {!orderedPrompts.length ? (
                  <div className="preset-empty">
                    <ListTree size={24} />
                    <strong>当前顺序组还没有提示词</strong>
                    <p>点击「添加提示词」创建第一条。</p>
                  </div>
                ) : !filteredPrompts.length ? (
                  <div className="preset-empty is-compact">
                    <Search size={20} />
                    <strong>没有匹配的提示词</strong>
                    <p>换个关键词，或清除筛选条件查看全部 {totalPrompts} 个提示词。</p>
                    <button
                      type="button"
                      className="preset-mini-btn"
                      onClick={() => {
                        setPromptQuery('')
                        setPromptFilter('all')
                      }}
                    >
                      清除筛选
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* ------------------------------ 系统与扩展 ------------------------------ */}
            {activeTab === 'system' ? (
              <div className="preset-pane">
                <div className="preset-system-intro">
                  <Info size={15} />
                  <div>
                    <strong>与本站聊天运行时对齐</strong>
                    <p>
                      主系统提示词与历史后指令由「提示词管理」中的 Main Prompt / Post-History Instructions 维护，保存时会自动同步到预设运行时字段，不需要重复填写。
                    </p>
                  </div>
                </div>

                <div className="preset-system-grid">
                  <section className="preset-system-card">
                    <header>
                      <div>
                        <h3>主系统提示词</h3>
                        <p>对应 Main Prompt 槽位；角色卡自带系统提示词时角色卡优先。</p>
                      </div>
                      <span className="preset-sync-chip">同步自 Main Prompt</span>
                    </header>
                    <pre className="preset-synced-preview">
                      {mainPrompt?.content?.trim() || '（Main Prompt 内容为空）'}
                    </pre>
                    <div className="preset-system-card-foot">
                      <small>
                        当前顺序组中：{mainPrompt ? (
                          orderedPrompts.find((row) => row.prompt.identifier === 'main')?.orderItem
                            .enabled !== false
                            ? '已启用'
                            : '已停用'
                        ) : '未定义'}
                      </small>
                      <button
                        type="button"
                        className="preset-mini-btn"
                        onClick={() => jumpToPrompt('main')}
                      >
                        编辑 Main Prompt →
                      </button>
                    </div>
                  </section>

                  <section className="preset-system-card">
                    <header>
                      <div>
                        <h3>历史后指令</h3>
                        <p>对应 Post-History Instructions 槽位；角色卡自带历史后指令时角色卡优先。</p>
                      </div>
                      <span className="preset-sync-chip">同步自 Post-History Instructions</span>
                    </header>
                    <pre className="preset-synced-preview">
                      {jailbreakPrompt?.content?.trim() || '（Post-History Instructions 内容为空）'}
                    </pre>
                    <div className="preset-system-card-foot">
                      <small>
                        当前顺序组中：{jailbreakPrompt ? (
                          orderedPrompts.find((row) => row.prompt.identifier === 'jailbreak')
                            ?.orderItem.enabled !== false
                            ? '已启用'
                            : '已停用'
                        ) : '未定义'}
                      </small>
                      <button
                        type="button"
                        className="preset-mini-btn"
                        onClick={() => jumpToPrompt('jailbreak')}
                      >
                        编辑 Post-History Instructions →
                      </button>
                    </div>
                  </section>
                </div>

                {impersonatePrompt ? (
                  <section className="preset-system-card">
                    <header>
                      <div>
                        <h3>扮演用户提示词</h3>
                        <p>提示词管理中存在 Impersonate 槽位，内容在那里维护，并会自动同步到 impersonation_prompt。</p>
                      </div>
                      <span className="preset-sync-chip">同步自 Impersonate Prompt</span>
                    </header>
                    <pre className="preset-synced-preview">
                      {impersonatePrompt.content?.trim() || '（Impersonate Prompt 内容为空）'}
                    </pre>
                    <div className="preset-system-card-foot">
                      <small>在顺序中启用 Impersonate 槽位后才会参与组装。</small>
                      <button
                        type="button"
                        className="preset-mini-btn"
                        onClick={() => jumpToPrompt('impersonate')}
                      >
                        编辑 Impersonate Prompt →
                      </button>
                    </div>
                  </section>
                ) : (
                  <label className="preset-field">
                    <span>扮演用户提示词（impersonation_prompt）</span>
                    <textarea
                      className="stt-textarea"
                      rows={4}
                      value={state.impersonation_prompt}
                      onChange={(event) =>
                        setField('impersonation_prompt', event.target.value)
                      }
                      placeholder="例如：[以 {{user}} 的身份写出下一条回复]"
                    />
                    <small className="preset-hint">
                      在 SillyTavern 中对应 impersonation_prompt；当提示词顺序里启用 impersonate 槽位时使用。这里没有 Impersonate 提示词定义，可直接在此编辑。
                    </small>
                  </label>
                )}

                <label className="preset-field">
                  <span>续写后缀（continue_postfix）</span>
                  <input
                    className={`stt-input${errors.continue_postfix ? ' has-error' : ''}`}
                    value={state.continue_postfix}
                    maxLength={512}
                    placeholder="例如：继续上一条回复"
                    onChange={(event) => setField('continue_postfix', event.target.value)}
                  />
                  {errors.continue_postfix ? (
                    <small className="stt-field-error">{errors.continue_postfix}</small>
                  ) : (
                    <small className="preset-hint">
                      点击「继续」生成时追加在末尾的提示文本；不同模型可设置不同的续写引导词。
                    </small>
                  )}
                </label>

                <div className="preset-runtime-note">
                  <Star size={14} />
                  <p>
                    保存后立即生效并写入审计日志。设为默认预设时，同租户内其他预设会自动取消默认标记。
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <footer className="stt-modal-foot preset-editor-foot">
            <span className="stt-foot-note preset-foot-summary">
              {mode === 'create' ? '新建预设' : '保存后立即生效'} · {explicitParamCount} 项参数 · {totalPrompts} 个提示词（{enabledCount} 个启用）
              {advancedParamCount ? ` · ${advancedParamCount} 项扩展参数` : ''}
            </span>
            <div className="stt-foot-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={saving}>
                取消
              </button>
              <button type="submit" className="btn btn-primary btn-sm preset-save-btn" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 size={15} className="stt-spin" />
                    保存中…
                  </>
                ) : (
                  <>
                    <Check size={15} />
                    {mode === 'create' ? '创建预设' : '保存修改'}
                  </>
                )}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  )
}
