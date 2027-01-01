import { useEffect, useMemo, useState } from 'react'
import { Drawer } from 'vaul'
import {
  AlertTriangle,
  BookOpenText,
  Check,
  Cpu,
  Hash,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Star,
  Trash2,
  UserPlus,
  UserRound,
  UsersRound,
  Volume2,
  X,
} from 'lucide-react'

const TABS = [
  { key: 'model', label: '模型设置', icon: Cpu },
  { key: 'persona', label: '我的人设', icon: UserRound },
  { key: 'memory', label: '长期记忆', icon: BookOpenText },
]

const MAX_PERSONAS = 20
const NAME_MAX = 64
const DESCRIPTION_MAX = 4000
const DEFAULT_OUTPUT_MIN = 1024
const DEFAULT_OUTPUT_MAX = 655355
const NEW_PERSONA = '__new__'

const uid = () => {
  let id = ''
  do {
    id = `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  } while (id.length > 64)
  return id
}

/**
 * 对话设置抽屉：
 *  - 模型设置：文字模型（连接 / 预设 / 发散度 / 最大输出 Tokens）+ 图片模型 + 语音模型；
 *    图片 / 语音模型下方可勾选“在对话后自动生成图片 / 语音”（写入会话 context）
 *  - 我的人设：账号级多人设库（新增 / 编辑 / 删除 / 设为默认），并切换当前对话使用哪一个人设
 *  - 长期记忆：选择额外世界书（保存到当前会话 world_book_ids）
 *
 * 人设草稿在点击底部「保存设置」后才会写入后端：
 *   preferences.personas / active_persona_id（账号人设库与默认人设）
 *   chats.context.persona_id（仅当前对话选择的人设）
 */
export default function ChatSettingsSheet({ open, onOpenChange, options, preferences, session, mediaOptions, saving = false, error = '', onSave }) {
  const [tab, setTab] = useState('model')
  const [initialized, setInitialized] = useState(false)
  const [model, setModel] = useState('')
  const [connectionId, setConnectionId] = useState('')
  const [temperature, setTemperature] = useState(0.8)
  const [maxOutputTokens, setMaxOutputTokens] = useState('4096')
  const [presetId, setPresetId] = useState('')
  const [worldBookIds, setWorldBookIds] = useState([])
  const [imageModel, setImageModel] = useState('')
  const [ttsModel, setTtsModel] = useState('')
  const [autoImage, setAutoImage] = useState(false)
  const [autoVoice, setAutoVoice] = useState(false)

  // —— 多人设草稿 ——
  const [personas, setPersonas] = useState([])
  const [activeDefaultId, setActiveDefaultId] = useState('')
  const [selectedPersonaId, setSelectedPersonaId] = useState('')
  const [editingPersonaId, setEditingPersonaId] = useState(null)
  const [personaForm, setPersonaForm] = useState({ name: '', description: '' })
  const [personaEditorError, setPersonaEditorError] = useState('')
  const [localError, setLocalError] = useState('')

  const models = Array.isArray(options?.models) ? options.models : []
  const presets = Array.isArray(options?.presets) ? options.presets : []
  const books = Array.isArray(options?.world_books) ? options.world_books : []
  const imageModels = Array.isArray(mediaOptions?.image_models) ? mediaOptions.image_models : []
  const ttsModels = Array.isArray(mediaOptions?.tts_models) ? mediaOptions.tts_models : []
  const imageAvailable = Boolean(mediaOptions?.image_configured) && imageModels.length > 0
  const voiceAvailable = Boolean(mediaOptions?.tts_configured) && ttsModels.length > 0
  const outputMin = Number(options?.limits?.max_output_tokens?.min) || DEFAULT_OUTPUT_MIN
  const outputMax = Number(options?.limits?.max_output_tokens?.max) || DEFAULT_OUTPUT_MAX
  const outputDefault = Number(options?.defaults?.max_output_tokens) || 4096
  const clampOutputTokens = (value) => {
    const num = Number(value)
    if (!Number.isFinite(num)) return outputDefault
    return Math.min(outputMax, Math.max(outputMin, Math.round(num)))
  }
  const presetMaxOutput = (preset) => {
    const num = Number(preset?.max_output_tokens)
    return Number.isFinite(num) && num > 0 ? num : null
  }

  const personaReady = Array.isArray(preferences?.personas) || Array.isArray(options?.personas)
  const sourcePersonas = useMemo(() => {
    const raw = Array.isArray(preferences?.personas)
      ? preferences.personas
      : (Array.isArray(options?.personas) ? options.personas : [])
    return raw
      .filter((item) => item && typeof item === 'object' && item.id)
      .map((item) => ({
        id: String(item.id),
        // 兼容旧单人设只有描述、没有名称的数据：界面给出可保存的显示名
        name: String(item.name || '').trim() || '默认人设',
        description: String(item.description || ''),
      }))
  }, [preferences?.personas, options?.personas])
  const sourceDefaultId = (Array.isArray(preferences?.personas) ? preferences?.active_persona_id : options?.active_persona_id) || ''

  // 每次打开 drawer 时初始化草稿；人设数据未到则等偏好加载完成再初始化，避免空列表覆盖已有人设
  useEffect(() => {
    if (!open) {
      setInitialized(false)
      return
    }
    if (initialized || !personaReady) return
    const context = session?.context || {}
    const sessionModel = context.model || options?.defaults?.model || models[0]?.value || ''
    const sessionConnection = session?.connectionId != null
      ? String(session.connectionId)
      : (models.find((m) => m.value === sessionModel)?.connection_id != null
          ? String(models.find((m) => m.value === sessionModel).connection_id)
          : '')
    setTab('model')
    setModel(sessionModel)
    setConnectionId(sessionConnection)
    setTemperature(Number(context.temperature ?? options?.defaults?.temperature ?? 0.8))
    const sessionPreset = session?.presetId != null
      ? presets.find((preset) => String(preset.id) === String(session.presetId))
      : null
    const initialMaxOutput = context.max_output_tokens ?? presetMaxOutput(sessionPreset) ?? outputDefault
    setMaxOutputTokens(String(clampOutputTokens(initialMaxOutput)))
    setPresetId(session?.presetId != null ? String(session.presetId) : '')
    setWorldBookIds(Array.isArray(session?.worldBookIds) ? session.worldBookIds.map(String) : [])
    setImageModel(imageModels.includes(context.image_model) ? context.image_model : (imageModels[0] || ''))
    setTtsModel(ttsModels.includes(context.tts_model) ? context.tts_model : (ttsModels[0] || ''))
    setAutoImage(Boolean(context.auto_image))
    setAutoVoice(Boolean(context.auto_voice))

    const list = sourcePersonas
    const defaultId = list.some((p) => p.id === sourceDefaultId) ? sourceDefaultId : (list[0]?.id || '')
    const contextPersonaId = context.persona_id && list.some((p) => p.id === String(context.persona_id))
      ? String(context.persona_id)
      : ''
    setPersonas(list)
    setActiveDefaultId(defaultId)
    setSelectedPersonaId(contextPersonaId || defaultId)
    setEditingPersonaId(null)
    setPersonaForm({ name: '', description: '' })
    setPersonaEditorError('')
    setLocalError('')
    setInitialized(true)
    // 仅在打开抽屉时用当前会话 / 偏好初始化草稿，避免编辑时被后台刷新覆盖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialized, personaReady, preferences, options, session])

  // 媒体模型选项可能晚于抽屉打开才加载完成：仅在当前值不可用时补默认值，不覆盖用户刚选中的模型
  useEffect(() => {
    if (!open || !initialized) return
    if (imageModels.length && !imageModels.includes(imageModel)) {
      const fromContext = session?.context?.image_model
      setImageModel(imageModels.includes(fromContext) ? fromContext : imageModels[0])
    }
    if (ttsModels.length && !ttsModels.includes(ttsModel)) {
      const fromContext = session?.context?.tts_model
      setTtsModel(ttsModels.includes(fromContext) ? fromContext : ttsModels[0])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialized, mediaOptions, imageModel, ttsModel, session?.id])

  const selectedModelKey = useMemo(() => {
    const found = models.find((m) => m.value === model && (connectionId === '' || String(m.connection_id) === String(connectionId)))
      || models.find((m) => m.value === model)
    return found ? `${found.connection_id ?? ''}::${found.value}` : ''
  }, [connectionId, model, models])

  const selectedPreset = presets.find((p) => String(p.id) === String(presetId)) || null
  const activeBookIds = new Set(worldBookIds.map(String))
  const effectiveDefaultId = personas.some((p) => p.id === activeDefaultId)
    ? activeDefaultId
    : (personas[0]?.id || '')
  const effectiveSelectedId = personas.some((p) => p.id === selectedPersonaId)
    ? selectedPersonaId
    : effectiveDefaultId
  const shownError = localError || error

  const handleModelChange = (event) => {
    const value = event.target.value
    if (!value) {
      setModel('')
      setConnectionId('')
      return
    }
    const splitAt = value.indexOf('::')
    const nextConnection = splitAt >= 0 ? value.slice(0, splitAt) : ''
    const nextModel = splitAt >= 0 ? value.slice(splitAt + 2) : value
    setModel(nextModel)
    setConnectionId(nextConnection)
  }

  const toggleBook = (id) => {
    const key = String(id)
    setWorldBookIds((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]))
  }

  /* ----------------------------- 多人设草稿操作 ----------------------------- */
  const beginNewPersona = () => {
    if (editingPersonaId !== null) return
    setEditingPersonaId(NEW_PERSONA)
    setPersonaForm({ name: '', description: '' })
    setPersonaEditorError('')
    setLocalError('')
  }

  const beginEditPersona = (persona) => {
    if (editingPersonaId !== null) return
    setEditingPersonaId(persona.id)
    setPersonaForm({ name: persona.name || '', description: persona.description || '' })
    setPersonaEditorError('')
    setLocalError('')
  }

  const cancelPersonaEditor = () => {
    setEditingPersonaId(null)
    setPersonaForm({ name: '', description: '' })
    setPersonaEditorError('')
  }

  const commitPersonaEditor = () => {
    const name = personaForm.name.trim()
    const description = personaForm.description.trim()
    if (!name) {
      setPersonaEditorError('请填写人设名称')
      return
    }
    if (name.length > NAME_MAX) {
      setPersonaEditorError(`人设名称不能超过 ${NAME_MAX} 个字`)
      return
    }
    if (description.length > DESCRIPTION_MAX) {
      setPersonaEditorError(`人设描述不能超过 ${DESCRIPTION_MAX} 个字`)
      return
    }

    if (editingPersonaId === NEW_PERSONA) {
      if (personas.length >= MAX_PERSONAS) {
        setPersonaEditorError(`最多保存 ${MAX_PERSONAS} 个人设，请先删除不用的`)
        return
      }
      let id = uid()
      while (personas.some((p) => p.id === id)) id = uid()
      setPersonas((prev) => [...prev, { id, name, description }])
      setSelectedPersonaId(id)
      if (!effectiveDefaultId) setActiveDefaultId(id)
    } else if (editingPersonaId) {
      setPersonas((prev) => prev.map((p) => (p.id === editingPersonaId ? { ...p, name, description } : p)))
    }
    setEditingPersonaId(null)
    setPersonaForm({ name: '', description: '' })
    setPersonaEditorError('')
    setLocalError('')
  }

  const deletePersona = (id) => {
    if (editingPersonaId !== null) return
    const next = personas.filter((p) => p.id !== id)
    let nextDefault = activeDefaultId
    if (nextDefault === id || !next.some((p) => p.id === nextDefault)) {
      nextDefault = next.find((p) => p.id === selectedPersonaId)?.id || next[0]?.id || ''
    }
    let nextSelected = selectedPersonaId
    if (nextSelected === id || !next.some((p) => p.id === nextSelected)) {
      nextSelected = nextDefault || next[0]?.id || ''
    }
    setPersonas(next)
    setActiveDefaultId(nextDefault)
    setSelectedPersonaId(nextSelected)
    setPersonaEditorError('')
    setLocalError('')
  }

  const setDefaultPersona = (id) => {
    if (!personas.some((p) => p.id === id)) return
    setActiveDefaultId(id)
  }

  const renderPersonaFields = () => (
    <div className="cs-persona-fields">
      <label className="cs-field">
        <span>人设名称（{'{{user}}'}）</span>
        <input
          className="cs-input"
          value={personaForm.name}
          maxLength={NAME_MAX}
          placeholder="例如：沈流萤 / 旅人 / 你的名字"
          aria-label="人设名称"
          autoFocus
          onChange={(event) => {
            setPersonaForm((prev) => ({ ...prev, name: event.target.value }))
            if (personaEditorError) setPersonaEditorError('')
          }}
        />
        <small>{personaForm.name.trim().length} / {NAME_MAX} · 替换提示词与开场白中的 {'{{user}}'} / {'{{personaName}}'} 变量</small>
      </label>
      <label className="cs-field">
        <span>人设描述</span>
        <textarea
          className="cs-textarea"
          rows={4}
          maxLength={DESCRIPTION_MAX}
          value={personaForm.description}
          placeholder="描述你的身份、外貌、性格、与角色的关系…（角色卡预设启用 Persona Description 槽位时注入）"
          aria-label="人设描述"
          onChange={(event) => {
            setPersonaForm((prev) => ({ ...prev, description: event.target.value }))
            if (personaEditorError) setPersonaEditorError('')
          }}
        />
        <small>{personaForm.description.trim().length} / {DESCRIPTION_MAX} · 留空则仅作为你的称呼，不注入人设描述</small>
      </label>
      {personaEditorError ? (
        <div className="cs-alert is-error" role="alert">
          <AlertTriangle size={15} />
          <span>{personaEditorError}</span>
        </div>
      ) : null}
      <div className="cs-persona-editor-actions">
        <button type="button" className="btn btn-primary btn-sm cs-persona-ok" onClick={commitPersonaEditor}>
          <Check size={14} /> 确定
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={cancelPersonaEditor}>
          <X size={14} /> 取消
        </button>
      </div>
    </div>
  )

  const submit = () => {
    if (!initialized) {
      setLocalError('正在读取人设与对话设置，请稍后再试。')
      return
    }
    if (!options?.chat_configured && !model) {
      setLocalError('当前没有可用的对话模型连接，请先联系管理员在模型管理中启用对话模型。')
      return
    }
    if (editingPersonaId !== null) {
      setPersonaEditorError('请先点击「确定」保存正在编辑的人设，或点击「取消」放弃修改。')
      setLocalError('还有正在编辑的人设尚未确定，请先完成或取消编辑。')
      return
    }
    const parsedMaxOutput = Number(maxOutputTokens)
    if (!Number.isInteger(parsedMaxOutput) || parsedMaxOutput < outputMin || parsedMaxOutput > outputMax) {
      setLocalError(`最大输出 Tokens 需为 ${outputMin} – ${outputMax} 之间的整数。`)
      return
    }
    const finalDefaultId = personas.some((p) => p.id === activeDefaultId)
      ? activeDefaultId
      : (personas[0]?.id || '')
    const finalSelectedId = personas.some((p) => p.id === selectedPersonaId)
      ? selectedPersonaId
      : finalDefaultId
    setLocalError('')
    onSave?.(
      {
        model: model || null,
        api_connection_id: connectionId ? Number(connectionId) : null,
        temperature: Number(temperature),
        max_output_tokens: parsedMaxOutput,
        preset_id: presetId ? Number(presetId) : null,
        world_book_ids: worldBookIds.map(Number).filter((n) => Number.isFinite(n)),
        persona_id: finalSelectedId || null,
        context: {
          image_model: imageModel || null,
          tts_model: ttsModel || null,
          auto_image: Boolean(autoImage),
          auto_voice: Boolean(autoVoice),
        },
      },
      {
        personas: personas.map((p) => ({
          id: p.id,
          name: p.name.trim(),
          description: (p.description || '').trim(),
        })),
        active_persona_id: finalDefaultId || null,
      },
    )
  }

  const handlePresetChange = (event) => {
    const nextId = event.target.value
    setPresetId(nextId)
    const nextPreset = presets.find((preset) => String(preset.id) === String(nextId))
    const nextMax = presetMaxOutput(nextPreset)
    if (nextMax !== null) setMaxOutputTokens(String(clampOutputTokens(nextMax)))
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-overlay" />
        <Drawer.Content className="sheet-content chat-settings-sheet" aria-describedby={undefined}>
          <div className="sheet-handle" />
          <Drawer.Title className="model-sheet-title">对话设置</Drawer.Title>

          <div className="cs-tabs" role="tablist" aria-label="对话设置分类">
            {TABS.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.key}
                  className={`cs-tab${tab === item.key ? ' is-active' : ''}`}
                  onClick={() => setTab(item.key)}
                >
                  <Icon size={15} /> {item.label}
                </button>
              )
            })}
          </div>

          <div className="cs-body">
            {!initialized ? (
              <div className="cs-empty" role="status">
                <Loader2 size={20} className="animate-spin" />
                <b>正在读取人设与对话设置…</b>
                <span>请稍候，正在同步账号人设库与当前对话配置。</span>
              </div>
            ) : null}

            {initialized && !options?.chat_configured ? (
              <div className="cs-alert" role="alert">
                <AlertTriangle size={15} />
                <span>当前没有已启用的对话模型连接，联系管理员在「模型管理」配置后才能发送消息。</span>
              </div>
            ) : null}

            {initialized && tab === 'model' ? (
              <>
                <label className="cs-field">
                  <span>文字模型</span>
                  <select
                    className="select cs-select"
                    value={selectedModelKey}
                    onChange={handleModelChange}
                    disabled={!models.length}
                  >
                    {!models.length ? <option value="">暂无可用模型</option> : null}
                    {models.map((item) => (
                      <option key={`${item.connection_id}-${item.value}`} value={`${item.connection_id ?? ''}::${item.value}`}>
                        {item.label || item.value}
                      </option>
                    ))}
                  </select>
                  <small>模型列表来自后台已启用的对话模型连接，不再写死可选模型。</small>
                </label>

                <label className="cs-field">
                  <span>提示词预设</span>
                  <select
                    className="select cs-select"
                    value={presetId}
                    onChange={handlePresetChange}
                  >
                    <option value="">自动（角色卡默认预设 / 全局默认预设）</option>
                    {presets.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name}{preset.is_default ? ' · 默认' : ''}{preset.is_public ? ' · 公开' : ''}
                      </option>
                    ))}
                  </select>
                  <small>
                    {selectedPreset
                      ? (selectedPreset.description || '已选择该预设，保存后对当前对话生效。')
                      : presets.length
                        ? '未手动选择时，后端按「角色卡默认预设 → 全局默认预设 → 内置默认」解析。'
                        : '当前没有公开或默认的模型预设，将使用内置默认提示词顺序。'}
                  </small>
                </label>

                <div className="cs-temp">
                  <label htmlFor="cs-temperature">
                    <span><SlidersHorizontal size={14} /> 发散度 Temperature</span>
                    <b>{Number(temperature).toFixed(2)}</b>
                  </label>
                  <input
                    id="cs-temperature"
                    type="range"
                    min="0"
                    max="2"
                    step="0.05"
                    value={temperature}
                    onChange={(event) => setTemperature(Number(event.target.value))}
                  />
                  <div className="cs-temp-scale"><span>0 · 严谨稳定</span><span>1 · 均衡</span><span>2 · 天马行空</span></div>
                </div>

                <label className="cs-field" htmlFor="cs-max-output-tokens">
                  <span><Hash size={14} /> 最大输出 Tokens</span>
                  <input
                    id="cs-max-output-tokens"
                    type="number"
                    className="cs-input"
                    min={outputMin}
                    max={outputMax}
                    step="1"
                    inputMode="numeric"
                    value={maxOutputTokens}
                    onChange={(event) => setMaxOutputTokens(event.target.value)}
                    disabled={saving}
                  />
                  <small>
                    单次回复最多输出的 token 数（思考内容也计入），范围 {outputMin} – {outputMax}。数值越大，预授权积分可能越高；输入 + 输出不能超过模型的上下文窗口。
                  </small>
                </label>

                <div className="cs-media-model" data-model-section="image">
                  <label className="cs-field">
                    <span><ImageIcon size={14} /> 图片模型</span>
                    <select
                      className="select cs-select"
                      value={imageModel}
                      onChange={(event) => setImageModel(event.target.value)}
                      disabled={!imageAvailable || saving}
                      aria-label="图片模型"
                    >
                      {!imageModels.length ? <option value="">暂无可用图片模型</option> : null}
                      {imageModels.map((item) => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                    <small>
                      {imageAvailable
                        ? '用于当前对话的角色回复配图：可在回复下方手动生成，也可勾选下方选项自动生成。'
                        : '后台尚未配置可用的图片模型连接（或媒体选项仍在加载），暂不能生成图片。'}
                    </small>
                  </label>
                  <label className={`cs-auto-check${autoImage ? ' is-checked' : ''}${!imageAvailable && !autoImage ? ' is-disabled' : ''}`}>
                    <input
                      type="checkbox"
                      checked={autoImage}
                      onChange={(event) => setAutoImage(event.target.checked)}
                      disabled={!imageAvailable && !autoImage}
                      aria-label="在对话后自动生成图片"
                    />
                    <span className="cs-auto-check-text">
                      <b>在对话后自动生成图片</b>
                      <small>
                        开启后，每次角色回复完成会自动按该回复内容生成一张配图，并显示在这条回复下方（会消耗生图额度，通常需 15–35 秒）。
                        {!imageAvailable ? ' 当前未配置可用的图片模型，自动生成暂不可用。' : ''}
                      </small>
                    </span>
                  </label>
                </div>

                <div className="cs-media-model" data-model-section="voice">
                  <label className="cs-field">
                    <span><Volume2 size={14} /> 语音模型</span>
                    <select
                      className="select cs-select"
                      value={ttsModel}
                      onChange={(event) => setTtsModel(event.target.value)}
                      disabled={!voiceAvailable || saving}
                      aria-label="语音模型"
                    >
                      {!ttsModels.length ? <option value="">暂无可用语音模型</option> : null}
                      {ttsModels.map((item) => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                    <small>
                      {voiceAvailable
                        ? '用于当前对话的角色回复语音合成；音色沿用你在消息操作栏或对话页选中的音色。'
                        : '后台尚未配置可用的语音模型连接（或媒体选项仍在加载），暂不能合成语音。'}
                    </small>
                  </label>
                  <label className={`cs-auto-check${autoVoice ? ' is-checked' : ''}${!voiceAvailable && !autoVoice ? ' is-disabled' : ''}`}>
                    <input
                      type="checkbox"
                      checked={autoVoice}
                      onChange={(event) => setAutoVoice(event.target.checked)}
                      disabled={!voiceAvailable && !autoVoice}
                      aria-label="在对话后自动生成语音"
                    />
                    <span className="cs-auto-check-text">
                      <b>在对话后自动生成语音</b>
                      <small>
                        开启后，每次角色回复完成会自动把该回复合成为语音，并显示在这条回复下方供你播放（会消耗语音合成额度，通常需 1–5 秒）。
                        {!voiceAvailable ? ' 当前未配置可用的语音模型，自动生成暂不可用。' : ''}
                      </small>
                    </span>
                  </label>
                </div>

                <p className="cs-note">保存后仅作用于当前对话；新建对话时会复制当前文字模型、图片模型、语音模型、自动生成开关、温度、预设、世界书设置以及当前人设。</p>
              </>
            ) : null}

            {initialized && tab === 'persona' ? (
              <>
                <div className="cs-memory-head cs-persona-head">
                  <div>
                    <b>我的人设</b>
                    <small>可保存多个人设供不同对话 / 角色复用。点击卡片选中的人设只用于当前对话；带星标的「默认」用于新建对话。</small>
                  </div>
                  <button
                    type="button"
                    className="cs-persona-new"
                    onClick={beginNewPersona}
                    disabled={editingPersonaId !== null || personas.length >= MAX_PERSONAS}
                    title={personas.length >= MAX_PERSONAS ? `最多保存 ${MAX_PERSONAS} 个人设` : '新建一个人设'}
                  >
                    <UserPlus size={14} /> 新人设
                  </button>
                </div>

                {editingPersonaId === NEW_PERSONA ? (
                  <div className="cs-persona-editor cs-persona-editor-new">
                    <div className="cs-persona-editor-title"><Plus size={14} /> 新建人设</div>
                    {renderPersonaFields()}
                  </div>
                ) : null}

                {personas.length === 0 && editingPersonaId !== NEW_PERSONA ? (
                  <div className="cs-empty">
                    <UsersRound size={24} />
                    <b>还没有人设</b>
                    <span>创建你的人设，例如名字、身份与性格。保存后只属于当前账号，并会用于当前对话。</span>
                    <button type="button" className="btn btn-primary btn-sm" onClick={beginNewPersona}>
                      <Plus size={14} /> 创建第一个人设
                    </button>
                  </div>
                ) : (
                  <div className="cs-persona-list" role="radiogroup" aria-label="选择当前对话使用的人设">
                    {personas.map((persona) => {
                      const selected = effectiveSelectedId === persona.id
                      const isDefault = effectiveDefaultId === persona.id
                      const editing = editingPersonaId === persona.id
                      return (
                        <div key={persona.id} className={`cs-persona-card${selected ? ' is-selected' : ''}${editing ? ' is-editing' : ''}`}>
                          <div className="cs-persona-row">
                            <button
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              aria-label={`当前对话使用人设：${persona.name}`}
                              className="cs-persona-select"
                              onClick={() => {
                                setSelectedPersonaId(persona.id)
                                if (!editingPersonaId) setLocalError('')
                              }}
                            >
                              <span className="cs-persona-radio">{selected ? <Check size={13} /> : null}</span>
                              <span className="cs-persona-avatar">{(persona.name || '人').slice(0, 1)}</span>
                              <span className="cs-persona-main">
                                <span className="cs-persona-name">
                                  <b>{persona.name || '未命名人设'}</b>
                                  {isDefault ? <em className="cs-persona-default-tag"><Star size={10} fill="currentColor" /> 默认</em> : null}
                                  {selected ? <em className="cs-persona-current-tag">当前对话</em> : null}
                                </span>
                                <span className="cs-persona-desc">{persona.description?.trim() || '未填写描述（仅使用名称替换称呼）'}</span>
                              </span>
                            </button>
                            <div className="cs-persona-actions">
                              {isDefault ? (
                                <span className="cs-icon-action is-static" title="新对话默认使用该人设" aria-label="默认人设">
                                  <Star size={13} fill="currentColor" />
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="cs-icon-action"
                                  onClick={() => setDefaultPersona(persona.id)}
                                  title="设为新对话的默认人设"
                                  aria-label={`将人设${persona.name}设为默认人设`}
                                  disabled={editingPersonaId !== null}
                                >
                                  <Star size={13} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="cs-icon-action"
                                onClick={() => beginEditPersona(persona)}
                                title="编辑人设"
                                aria-label={`编辑人设${persona.name}`}
                                disabled={editingPersonaId !== null}
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="cs-icon-action is-danger"
                                onClick={() => deletePersona(persona.id)}
                                title="删除人设"
                                aria-label={`删除人设${persona.name}`}
                                disabled={editingPersonaId !== null}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                          {editing ? (
                            <div className="cs-persona-editor">
                              {renderPersonaFields()}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                )}

                <p className="cs-note">
                  人设保存在账号偏好中，最多 {MAX_PERSONAS} 个，仅自己可见；每段对话独立记忆所选人设。编辑或切换后需点击底部「保存设置」才会生效。
                </p>
              </>
            ) : null}

            {initialized && tab === 'memory' ? (
              <>
                <div className="cs-memory-head">
                  <div>
                    <b>长期记忆（世界书）</b>
                    <small>角色卡默认绑定的世界书始终生效；这里选择当前对话额外注入的世界书。</small>
                  </div>
                  {worldBookIds.length ? (
                    <button type="button" className="cs-clear-btn" onClick={() => setWorldBookIds([])}>
                      <RotateCcw size={12} /> 清空选择
                    </button>
                  ) : null}
                </div>
                {books.length ? (
                  <div className="cs-book-list">
                    {books.map((book) => {
                      const checked = activeBookIds.has(String(book.id))
                      return (
                        <button
                          type="button"
                          key={book.id}
                          className={`cs-book${checked ? ' is-active' : ''}`}
                          aria-pressed={checked}
                          onClick={() => toggleBook(book.id)}
                        >
                          <span className="cs-book-check">{checked ? <Check size={13} /> : null}</span>
                          <span className="cs-book-text">
                            <b>{book.name}{book.is_public ? <em>公开</em> : null}</b>
                            <small>{book.description || `世界书 #${book.id}`}</small>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="cs-empty">
                    <BookOpenText size={22} />
                    <b>暂无可用世界书</b>
                    <span>创作者或管理员发布公开世界书后，会出现在这里供你绑定为长期记忆。</span>
                  </div>
                )}
                <p className="cs-note">世界书条目按关键词扫描最近的对话内容触发；常驻条目会始终注入。</p>
              </>
            ) : null}

            {shownError ? (
              <div className="cs-alert is-error" role="alert">
                <AlertTriangle size={15} />
                <span>{shownError}</span>
              </div>
            ) : null}
          </div>

          <div className="cs-actions">
            <button type="button" className="btn btn-ghost" onClick={() => onOpenChange?.(false)} disabled={saving}>
              取消
            </button>
            <button
              type="button"
              className="btn btn-primary cs-save-btn"
              onClick={submit}
              disabled={saving || !initialized}
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              {saving ? '保存中…' : '保存设置'}
            </button>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
