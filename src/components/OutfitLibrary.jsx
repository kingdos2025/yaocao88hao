import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Loader2, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { chatOutfitApi, outfitsApi } from '../api/endpoints'
import { toast } from './kit'

const EMPTY_FORM = {
  name: '',
  category: '',
  tags: '',
  description: '',
  characterOnly: false,
}

const normalizeNumber = (value) => {
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : null
}

/**
 * 服装库：管理用户级服装资产，并给当前对话选一套正在穿的服装。
 * 服装标签会进入 AI 分镜/漫画的提示词，角色专属服装只能给对应角色使用。
 */
export default function OutfitLibrary({ sessionId, characterId, characterName }) {
  const [outfits, setOutfits] = useState([])
  const [chatState, setChatState] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [selected, setSelected] = useState('manual')
  const [manualTags, setManualTags] = useState('')
  const charId = normalizeNumber(characterId)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [list, state] = await Promise.all([
        outfitsApi.list(),
        chatOutfitApi.get(sessionId),
      ])
      setOutfits(Array.isArray(list) ? list : [])
      setChatState(state || null)
      setSelected(state?.outfit_id ? String(state.outfit_id) : 'manual')
      setManualTags(state?.outfit_id ? '' : state?.custom_tags || '')
    } catch (err) {
      setError(err?.message || '服装库加载失败')
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    let alive = true
    void load().then(() => {
      if (!alive) return
    })
    return () => {
      alive = false
    }
  }, [load])

  const selectable = useMemo(
    () => outfits.filter((item) => !item.owner_character_id || Number(item.owner_character_id) === charId),
    [outfits, charId],
  )

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const openNew = () => {
    setEditingId(null)
    setForm({ ...EMPTY_FORM, tags: selected === 'manual' ? manualTags : '' })
    setFormOpen(true)
    setError('')
  }

  const openEdit = (item) => {
    setEditingId(item.id)
    setForm({
      name: item.name || '',
      category: item.category || '',
      tags: item.tags || '',
      description: item.description || '',
      characterOnly: Boolean(item.owner_character_id && Number(item.owner_character_id) === charId),
    })
    setFormOpen(true)
    setError('')
  }

  const closeForm = () => {
    if (saving) return
    setFormOpen(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  const submitOutfit = async (event) => {
    event.preventDefault()
    if (saving) return
    const name = form.name.trim()
    const tags = form.tags.trim()
    if (!name || !tags) {
      setError('请填写服装名称和标签')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        name,
        category: form.category.trim(),
        tags,
        description: form.description.trim() || null,
        owner_character_id: form.characterOnly && charId ? charId : null,
      }
      if (editingId) await outfitsApi.update(editingId, payload)
      else await outfitsApi.create(payload)
      setFormOpen(false)
      setEditingId(null)
      setForm(EMPTY_FORM)
      toast(editingId ? '服装已更新' : '服装已加入服装库')
      const [list, state] = await Promise.all([outfitsApi.list(), chatOutfitApi.get(sessionId)])
      setOutfits(Array.isArray(list) ? list : [])
      setChatState(state || null)
    } catch (err) {
      setError(err?.message || '保存服装失败')
    } finally {
      setSaving(false)
    }
  }

  const removeOutfit = async (item) => {
    if (saving) return
    if (typeof window !== 'undefined' && !window.confirm(`删除服装「${item.name}」？使用它的对话将回到手写服装。`)) return
    setSaving(true)
    setError('')
    try {
      await outfitsApi.remove(item.id)
      toast('服装已删除')
      await load()
    } catch (err) {
      setError(err?.message || '删除服装失败')
    } finally {
      setSaving(false)
    }
  }

  const saveCurrent = async () => {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const payload = selected === 'manual'
        ? { outfit_id: null, custom_tags: manualTags.trim() || null }
        : { outfit_id: Number(selected), custom_tags: null }
      const state = await chatOutfitApi.update(sessionId, payload)
      setChatState(state || null)
      toast(payload.outfit_id || payload.custom_tags ? '当前穿搭已保存' : '已清空当前穿搭')
    } catch (err) {
      setError(err?.message || '保存当前穿搭失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="creative-empty" role="status">
        <Loader2 size={18} className="is-spin" /> 正在读取服装库…
      </div>
    )
  }

  return (
    <div className="outfit-library">
      <section className="creative-box">
        <div className="creative-box-head">
          <div>
            <b>当前对话穿搭</b>
            <small>{characterName ? `用于「${characterName}」的 AI 分镜与漫画` : '用于当前对话的 AI 分镜与漫画'}</small>
          </div>
          {chatState?.effective_tags ? <span className="creative-pill is-on">已生效</span> : <span className="creative-pill">未指定</span>}
        </div>
        <div className="outfit-current-row">
          <label className="creative-field">
            <span>从服装库选择</span>
            <select
              className="select creative-select"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              disabled={saving}
            >
              <option value="manual">手写一套（不入库）</option>
              {selectable.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.name}{item.owner_character_id ? ' · 角色专属' : ''}{item.category ? ` · ${item.category}` : ''}
                </option>
              ))}
            </select>
          </label>
          {selected === 'manual' ? (
            <label className="creative-field">
              <span>手写服装标签</span>
              <textarea
                className="creative-textarea"
                rows={2}
                value={manualTags}
                onChange={(event) => setManualTags(event.target.value)}
                placeholder="例如：白衬衫, 百褶裙, 黑色长袜"
                disabled={saving}
              />
            </label>
          ) : null}
          <div className="outfit-current-actions">
            <button type="button" className="creative-btn primary" onClick={saveCurrent} disabled={saving}>
              {saving ? <Loader2 size={14} className="is-spin" /> : <Save size={14} />}
              保存当前穿搭
            </button>
            {chatState?.effective_tags ? <small>生效标签：{chatState.effective_tags}</small> : null}
          </div>
        </div>
      </section>

      <section className="creative-box">
        <div className="creative-box-head">
          <div>
            <b>我的服装库</b>
            <small>共 {outfits.length} 套。标签会直接进入分镜提示词；不是图片资产。</small>
          </div>
          <button type="button" className="creative-btn primary" onClick={openNew} disabled={saving}>
            <Plus size={14} /> 新建服装
          </button>
        </div>

        {formOpen ? (
          <form className="outfit-form" onSubmit={submitOutfit}>
            <div className="outfit-form-row">
              <label className="creative-field">
                <span>名称</span>
                <input
                  className="creative-input"
                  value={form.name}
                  maxLength={120}
                  onChange={(event) => setField('name', event.target.value)}
                  placeholder="例如：月下白裙"
                />
              </label>
              <label className="creative-field">
                <span>分类（可选）</span>
                <input
                  className="creative-input"
                  value={form.category}
                  maxLength={80}
                  onChange={(event) => setField('category', event.target.value)}
                  placeholder="日常 / 礼服 / 战斗服"
                />
              </label>
            </div>
            <label className="creative-field">
              <span>服装标签</span>
              <textarea
                className="creative-textarea"
                rows={3}
                value={form.tags}
                maxLength={2000}
                onChange={(event) => setField('tags', event.target.value)}
                placeholder="white dress, straw hat, bare shoulders"
              />
            </label>
            <label className="creative-field">
              <span>备注（可选）</span>
              <input
                className="creative-input"
                value={form.description}
                maxLength={1000}
                onChange={(event) => setField('description', event.target.value)}
                placeholder="给作者看的说明，不进入模型提示词"
              />
            </label>
            {charId ? (
              <label className="creative-check">
                <input
                  type="checkbox"
                  checked={form.characterOnly}
                  onChange={(event) => setField('characterOnly', event.target.checked)}
                />
                <span>仅「{characterName || '当前角色'}」可穿，其他角色不会看到这套</span>
              </label>
            ) : null}
            <div className="creative-box-actions">
              <button type="submit" className="creative-btn primary" disabled={saving}>
                {saving ? <Loader2 size={14} className="is-spin" /> : <Check size={14} />}
                {editingId ? '保存修改' : '加入服装库'}
              </button>
              <button type="button" className="creative-btn" onClick={closeForm} disabled={saving}>
                <X size={14} /> 取消
              </button>
            </div>
          </form>
        ) : null}

        {outfits.length ? (
          <div className="outfit-list">
            {outfits.map((item) => (
              <article key={item.id} className={`outfit-card${Number(chatState?.outfit_id) === Number(item.id) ? ' is-current' : ''}`}>
                <div className="outfit-card-main">
                  <div className="outfit-card-title">
                    <b>{item.name}</b>
                    {item.category ? <span className="creative-pill">{item.category}</span> : null}
                    {item.owner_character_id ? <span className="creative-pill is-role">角色专属</span> : null}
                    {Number(chatState?.outfit_id) === Number(item.id) ? <span className="creative-pill is-on">当前穿搭</span> : null}
                  </div>
                  <p>{item.tags}</p>
                  {item.description ? <small>{item.description}</small> : null}
                </div>
                <div className="outfit-card-actions">
                  <button type="button" className="creative-icon-btn" onClick={() => openEdit(item)} disabled={saving} aria-label={`编辑${item.name}`} title="编辑服装">
                    <Pencil size={14} />
                  </button>
                  <button type="button" className="creative-icon-btn is-danger" onClick={() => removeOutfit(item)} disabled={saving} aria-label={`删除${item.name}`} title="删除服装">
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="creative-empty">
            还没有服装。新建一套后，可以在分镜和漫画里持续使用同一组标签。
          </div>
        )}
      </section>
      {error ? <p className="creative-error" role="alert">{error}</p> : null}
    </div>
  )
}
