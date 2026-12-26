import { useEffect, useId, useRef, useState } from 'react'
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { Switch } from '../../../components/kit'
import { adminApi } from '../../../api/admin'
import { resolveApiAsset } from '../../../config'
import { buildPayload, emptyForm, formFromItem, optionsForField } from '../schema'

// 表单值 <-> 载荷转换（纯函数）位于 ../schema/form.js；这里保留转发导出方便复用。
export { buildPayload, emptyForm, formFromItem } from '../schema'

/* ----------------------------- 弹窗表单 ----------------------------- */

export default function FormModal({
  title,
  subtitle = '',
  icon: Icon = null,
  fields,
  mode = 'create',
  item = null,
  ctx = {},
  onSubmit,
  onClose,
  wide = false,
  submitLabel = '保存',
  footnote = null,
}) {
  const [values, setValues] = useState(() =>
    mode === 'edit' && item ? formFromItem(fields, item) : emptyForm(fields),
  )
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showSecrets, setShowSecrets] = useState({})
  const [uploading, setUploading] = useState({})
  const uploadInputs = useRef({})
  const titleId = `stt-modal-${useId().replace(/:/g, '')}`
  const isUploading = Object.values(uploading).some(Boolean)
  const busy = saving || isUploading

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, busy])

  // 打开弹窗时聚焦第一个可编辑控件，关闭后把焦点还给触发按钮
  useEffect(() => {
    const previous = document.activeElement
    const first = document.querySelector(
      '.stt-modal input:not([type="hidden"]), .stt-modal select, .stt-modal textarea',
    )
    if (first instanceof HTMLElement) first.focus({ preventScroll: true })
    return () => {
      if (previous instanceof HTMLElement && document.contains(previous)) {
        previous.focus?.({ preventScroll: true })
      }
    }
  }, [])

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }))
    setFieldErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
    if (formError) setFormError('')
  }

  const formatJson = (field) => {
    const raw = String(values[field.name] || '').trim()
    if (!raw) return
    try {
      setField(field.name, JSON.stringify(JSON.parse(raw), null, 2))
    } catch {
      setFieldErrors((prev) => ({ ...prev, [field.name]: 'JSON 格式不正确，无法格式化' }))
    }
  }

  const handleImageFile = async (field, event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (file.type && !allowed.includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        [field.name]: '仅支持 JPG / PNG / WebP / GIF 图片',
      }))
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setFieldErrors((prev) => ({ ...prev, [field.name]: '图片不能超过 8MB' }))
      return
    }
    setUploading((prev) => ({ ...prev, [field.name]: true }))
    setFieldErrors((prev) => {
      if (!prev[field.name]) return prev
      const next = { ...prev }
      delete next[field.name]
      return next
    })
    if (formError) setFormError('')
    try {
      const result = await adminApi.uploadImage(file, field.uploadScope || 'characters')
      const url = result?.url
      if (!url) throw new Error('上传成功但未返回图片地址')
      setField(field.name, url)
    } catch (err) {
      setFieldErrors((prev) => ({
        ...prev,
        [field.name]: err?.message || '图片上传失败，请稍后重试',
      }))
    } finally {
      setUploading((prev) => {
        const next = { ...prev }
        delete next[field.name]
        return next
      })
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (busy) return
    setFormError('')
    setSaving(true)
    try {
      const payload = buildPayload(fields, values, mode)
      await onSubmit(payload)
    } catch (err) {
      const serverErrors = err?.errors && typeof err.errors === 'object' ? err.errors : null
      if (serverErrors) {
        const normalized = {}
        for (const [key, messages] of Object.entries(serverErrors)) {
          normalized[key] = Array.isArray(messages) ? messages[0] : String(messages)
        }
        setFieldErrors((prev) => ({ ...prev, ...normalized }))
        setFormError(err?.message || '请检查表单中标红的字段')
      } else {
        setFormError(err?.message || '保存失败，请稍后重试')
      }
    } finally {
      setSaving(false)
    }
  }

  const visibleFields = fields.filter((field) => {
    if (field.hideOnCreate && mode === 'create') return false
    if (field.hideOnEdit && mode === 'edit') return false
    return true
  })

  return (
    <div
      className="stt-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose?.()
      }}
    >
      <div
        className={`stt-modal${wide ? ' is-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="stt-modal-head">
          <div className="stt-modal-heading">
            {Icon ? (
              <span className="stt-modal-icon">
                <Icon size={18} strokeWidth={1.8} />
              </span>
            ) : null}
            <div className="stt-modal-titles">
              <h2 id={titleId}>{title}</h2>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="关闭"
            onClick={() => !busy && onClose?.()}
            disabled={busy}
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate>
          <div className="stt-modal-body">
            {formError ? (
              <div className="stt-alert is-danger" role="alert">
                <AlertTriangle size={16} />
                <span>{formError}</span>
              </div>
            ) : null}

            <div className="stt-form-grid">
              {visibleFields.map((field) => {
                const id = `${titleId}-${field.name}`
                const error = fieldErrors[field.name]
                const help = field.help ? <p className="stt-help">{field.help}</p> : null
                const label = (
                  <label className="stt-label" htmlFor={id}>
                    {field.label}
                    {field.required ? <em aria-hidden="true">*</em> : null}
                  </label>
                )

                if (field.type === 'switch') {
                  return (
                    <div
                      key={field.name}
                      className={`stt-field stt-field-switch${field.full ? ' is-full' : ''}`}
                    >
                      <div className="stt-switch-copy">
                        <span className="stt-label">{field.label}</span>
                        {help}
                      </div>
                      <Switch
                        checked={Boolean(values[field.name])}
                        onChange={(next) => setField(field.name, next)}
                        label={field.label}
                      />
                      {error ? <p className="stt-field-error">{error}</p> : null}
                    </div>
                  )
                }

                let control
                if (field.type === 'textarea') {
                  control = (
                    <textarea
                      id={id}
                      className="stt-input stt-textarea"
                      rows={field.rows || 4}
                      value={values[field.name] ?? ''}
                      onChange={(event) => setField(field.name, event.target.value)}
                      placeholder={field.placeholder || ''}
                      aria-invalid={Boolean(error)}
                    />
                  )
                } else if (field.type === 'json') {
                  control = (
                    <textarea
                      id={id}
                      className="stt-input stt-textarea is-mono"
                      rows={field.rows || 4}
                      value={values[field.name] ?? ''}
                      onChange={(event) => setField(field.name, event.target.value)}
                      placeholder={field.placeholder || ''}
                      spellCheck={false}
                      aria-invalid={Boolean(error)}
                    />
                  )
                } else if (field.type === 'image') {
                  const preview = resolveApiAsset(values[field.name] || '')
                  const fieldUploading = Boolean(uploading[field.name])
                  control = (
                    <div className="stt-image-field">
                      <div className="stt-image-upload">
                        <div className="stt-image-thumb">
                          {preview ? (
                            <img src={preview} alt={`${field.label}预览`} />
                          ) : (
                            <span className="stt-image-thumb-empty">
                              <ImageIcon size={22} strokeWidth={1.6} />
                              <small>暂无图片</small>
                            </span>
                          )}
                        </div>
                        <div className="stt-image-controls">
                          <input
                            id={id}
                            className="stt-input"
                            type="text"
                            value={values[field.name] ?? ''}
                            onChange={(event) => setField(field.name, event.target.value)}
                            placeholder={field.placeholder || '上传图片或粘贴图片 URL'}
                            aria-invalid={Boolean(error)}
                          />
                          <div className="stt-image-actions">
                            <input
                              ref={(el) => {
                                uploadInputs.current[field.name] = el
                              }}
                              id={`${id}-file`}
                              className="stt-image-file"
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              onChange={(event) => handleImageFile(field, event)}
                              tabIndex={-1}
                              aria-hidden="true"
                            />
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={fieldUploading}
                              onClick={() => uploadInputs.current[field.name]?.click()}
                            >
                              {fieldUploading ? (
                                <Loader2 size={14} className="stt-spin" />
                              ) : (
                                <Upload size={14} />
                              )}
                              {fieldUploading
                                ? '上传中…'
                                : values[field.name]
                                  ? '更换图片'
                                  : '上传图片'}
                            </button>
                            {values[field.name] ? (
                              <button
                                type="button"
                                className="stt-row-btn is-danger"
                                onClick={() => setField(field.name, '')}
                                title="清除图片地址"
                              >
                                <Trash2 size={13} />
                                移除
                              </button>
                            ) : null}
                            <span className="stt-image-hint">
                              JPG / PNG / WebP / GIF · ≤ 8MB
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                } else if (field.type === 'select' || field.type === 'relation') {
                  const options = optionsForField(field, ctx, values)
                  const current = values[field.name] ?? ''
                  const showPlaceholder =
                    !field.required || Boolean(field.placeholder) || current === ''
                  control = (
                    <select
                      id={id}
                      className="stt-input stt-select"
                      value={current}
                      onChange={(event) => {
                        const next = event.target.value
                        setField(field.name, next)
                        for (const dependent of field.resetOnChange || []) {
                          setField(dependent, '')
                        }
                      }}
                      aria-invalid={Boolean(error)}
                    >
                      {showPlaceholder ? (
                        <option value="">{field.placeholder || '未选择'}</option>
                      ) : null}
                      {options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  )
                } else if (field.type === 'password') {
                  const visible = Boolean(showSecrets[field.name])
                  control = (
                    <div className="stt-input-wrap">
                      <input
                        id={id}
                        className="stt-input has-eye"
                        type={visible ? 'text' : 'password'}
                        value={values[field.name] ?? ''}
                        onChange={(event) => setField(field.name, event.target.value)}
                        placeholder={field.placeholder || ''}
                        autoComplete="new-password"
                        spellCheck={false}
                        aria-invalid={Boolean(error)}
                      />
                      <button
                        type="button"
                        className="stt-eye-btn"
                        aria-label={visible ? '隐藏密文' : '显示密文'}
                        onClick={() =>
                          setShowSecrets((prev) => ({ ...prev, [field.name]: !visible }))
                        }
                      >
                        {visible ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  )
                } else {
                  control = (
                    <input
                      id={id}
                      className="stt-input"
                      type={field.type === 'number' ? 'number' : 'text'}
                      value={values[field.name] ?? ''}
                      onChange={(event) => setField(field.name, event.target.value)}
                      placeholder={field.placeholder || ''}
                      step={field.type === 'number' ? field.step || 1 : undefined}
                      min={field.type === 'number' ? field.min : undefined}
                      max={field.type === 'number' ? field.max : undefined}
                      aria-invalid={Boolean(error)}
                    />
                  )
                }

                return (
                  <div
                    key={field.name}
                    className={`stt-field${field.full ? ' is-full' : ''}`}
                  >
                    <div className="stt-label-row">
                      {label}
                      {field.type === 'json' ? (
                        <button
                          type="button"
                          className="stt-format-btn"
                          onClick={() => formatJson(field)}
                        >
                          格式化
                        </button>
                      ) : null}
                    </div>
                    {control}
                    {help}
                    {error ? <p className="stt-field-error">{error}</p> : null}
                  </div>
                )
              })}
            </div>
          </div>

          <footer className="stt-modal-foot">
            <span className="stt-foot-note">
              {footnote || (mode === 'create' ? '创建后立即生效，并写入审计日志' : '保存后立即生效，并写入审计日志')}
            </span>
            <div className="stt-foot-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => !busy && onClose?.()}
                disabled={busy}
              >
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? <Loader2 size={15} className="stt-spin" /> : null}
                {busy ? (isUploading ? '图片上传中…' : '保存中…') : submitLabel}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  )
}

/* ----------------------------- 删除确认 ----------------------------- */

export function ConfirmDialog({
  title = '确认删除',
  message,
  confirmLabel = '删除',
  busy = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onCancel])

  return (
    <div
      className="stt-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel?.()
      }}
    >
      <div className="stt-modal is-confirm" role="alertdialog" aria-modal="true">
        <header className="stt-modal-head is-confirm">
          <div className="stt-modal-heading">
            <span className="stt-modal-icon is-danger">
              <AlertTriangle size={18} strokeWidth={1.8} />
            </span>
            <div className="stt-modal-titles">
              <h2>{title}</h2>
            </div>
          </div>
        </header>
        <div className="stt-confirm-body">
          <p>{message || '此操作不可撤销，确定要继续吗？'}</p>
        </div>
        <footer className="stt-modal-foot">
          <span className="stt-foot-note">删除操作会记录到审计日志</span>
          <div className="stt-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
              取消
            </button>
            <button
              type="button"
              className="btn stt-btn-danger-solid"
              onClick={onConfirm}
              disabled={busy}
            >
              {busy ? <Loader2 size={15} className="stt-spin" /> : null}
              {busy ? '处理中…' : confirmLabel}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
