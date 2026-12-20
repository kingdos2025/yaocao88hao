import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, BellRing, Info, Loader2, Send } from 'lucide-react'
import { toast } from '../../../components/kit'
import { adminApi as sttApi } from '../../../api/admin'
import { queryKeys } from '../../../api/queryKeys'
import { NOTIFICATION_CHANNELS, optionLabel } from '../schema'

const INITIAL_FORM = {
  user_id: '',
  channel: 'in_app',
  type: 'system',
  title: '',
  content: '',
}

export default function NotificationPanel({ users, queryState }) {
  const queryClient = useQueryClient()
  const userList = Array.isArray(users) ? users : []
  const [form, setForm] = useState(INITIAL_FORM)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const selectedUser = useMemo(
    () => userList.find((user) => String(user.id) === String(form.user_id)) || null,
    [userList, form.user_id],
  )

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
    if (formError) setFormError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return
    const nextErrors = {}
    if (!form.user_id) nextErrors.user_id = '请选择接收用户'
    if (!form.type.trim()) nextErrors.type = '请填写通知类型'
    if (!form.title.trim()) nextErrors.title = '请填写通知标题'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }

    setFormError('')
    setSaving(true)
    try {
      await sttApi.sendNotification({
        user_id: Number(form.user_id),
        channel: form.channel,
        type: form.type.trim(),
        title: form.title.trim(),
        content: form.content,
      })
      await queryClient.invalidateQueries({ queryKey: queryKeys.admin.all })
      toast('通知已发送')
      setForm((prev) => ({ ...prev, title: '', content: '' }))
    } catch (err) {
      if (err?.errors && typeof err.errors === 'object') {
        const next = {}
        for (const [key, value] of Object.entries(err.errors)) {
          next[key] = Array.isArray(value) ? value[0] : String(value)
        }
        setErrors(next)
      }
      setFormError(err?.message || '发送失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  const inputClass = (name) => `stt-input${errors[name] ? ' has-error' : ''}`

  return (
    <section className="stt-panel">
      <div className="stt-panel-head">
        <div className="stt-panel-title-wrap">
          <span className="stt-panel-icon">
            <BellRing size={18} strokeWidth={1.8} />
          </span>
          <div className="stt-panel-title-text">
            <h2 className="stt-panel-title">发送通知</h2>
            <p className="stt-panel-desc">
              以管理员身份向指定用户发送站内通知；操作会写入审计日志。
            </p>
          </div>
        </div>
      </div>

      <div className="stt-notify-layout">
        <form className="stt-notify-form" onSubmit={handleSubmit} noValidate>
          {formError ? (
            <div className="stt-alert is-danger" role="alert">
              <AlertTriangle size={16} />
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="stt-form-grid">
            <div className="stt-field">
              <div className="stt-label-row">
                <label className="stt-label" htmlFor="stt-notify-user">
                  接收用户 <em aria-hidden="true">*</em>
                </label>
                <span className="stt-field-aside">
                  {queryState?.isLoading
                    ? '加载中…'
                    : queryState?.error
                      ? '用户列表加载失败'
                      : `${userList.length} 位用户`}
                </span>
              </div>
              <select
                id="stt-notify-user"
                className={inputClass('user_id')}
                value={form.user_id}
                onChange={(event) => setField('user_id', event.target.value)}
                aria-invalid={Boolean(errors.user_id)}
              >
                <option value="">选择接收用户…</option>
                {userList.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name || '用户'} · {user.email || `#${user.id}`}
                  </option>
                ))}
              </select>
              {errors.user_id ? <p className="stt-field-error">{errors.user_id}</p> : null}
            </div>

            <div className="stt-field">
              <div className="stt-label-row">
                <label className="stt-label" htmlFor="stt-notify-channel">
                  发送渠道
                </label>
              </div>
              <select
                id="stt-notify-channel"
                className="stt-input"
                value={form.channel}
                onChange={(event) => setField('channel', event.target.value)}
              >
                {NOTIFICATION_CHANNELS.map((channel) => (
                  <option key={channel.value} value={channel.value}>
                    {channel.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="stt-field">
              <div className="stt-label-row">
                <label className="stt-label" htmlFor="stt-notify-type">
                  通知类型 <em aria-hidden="true">*</em>
                </label>
              </div>
              <input
                id="stt-notify-type"
                className={inputClass('type')}
                value={form.type}
                onChange={(event) => setField('type', event.target.value)}
                placeholder="system / reward / announcement"
                aria-invalid={Boolean(errors.type)}
              />
              {errors.type ? <p className="stt-field-error">{errors.type}</p> : null}
            </div>

            <div className="stt-field">
              <div className="stt-label-row">
                <label className="stt-label" htmlFor="stt-notify-title">
                  通知标题 <em aria-hidden="true">*</em>
                </label>
              </div>
              <input
                id="stt-notify-title"
                className={inputClass('title')}
                value={form.title}
                onChange={(event) => setField('title', event.target.value)}
                placeholder="例如：新版本上线公告"
                aria-invalid={Boolean(errors.title)}
              />
              {errors.title ? <p className="stt-field-error">{errors.title}</p> : null}
            </div>

            <div className="stt-field is-full">
              <div className="stt-label-row">
                <label className="stt-label" htmlFor="stt-notify-content">
                  通知内容
                </label>
              </div>
              <textarea
                id="stt-notify-content"
                className="stt-input stt-textarea"
                rows={6}
                value={form.content}
                onChange={(event) => setField('content', event.target.value)}
                placeholder="通知正文…"
              />
            </div>
          </div>

          <div className="stt-notify-foot">
            <span className="stt-foot-note">用户会收到一条类型为「{form.type || 'system'}」的通知</span>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={15} className="stt-spin" /> : <Send size={15} />}
              {saving ? '发送中…' : '发送通知'}
            </button>
          </div>
        </form>

        <aside className="stt-notify-aside">
          <p className="stt-preview-eyebrow">通知预览</p>
          <div className="stt-preview-bubble">
            <span className="stt-preview-icon">
              <BellRing size={16} />
            </span>
            <div className="stt-preview-body">
              <b>{form.title.trim() || '通知标题'}</b>
              <p>{form.content.trim() || '通知正文会显示在这里…'}</p>
              <small>
                {selectedUser ? `发送给 ${selectedUser.name}` : '尚未选择接收用户'} ·{' '}
                {optionLabel(NOTIFICATION_CHANNELS, form.channel)}
              </small>
            </div>
          </div>
          <div className="stt-preview-note">
            <Info size={15} />
            <p>
              站内通知会写入 notifications 表并通过 Reverb 广播；Telegram / 邮件目前仅记录渠道标记，
              实际投递需要后续接入对应服务。
            </p>
          </div>
        </aside>
      </div>
    </section>
  )
}
