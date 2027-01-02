import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Info, Loader2, Save, Sparkles } from 'lucide-react'
import { Switch, toast } from '../../../components/kit'
import { adminApi } from '../../../api/admin'
import { queryKeys } from '../../../api/queryKeys'

/**
 * 生图提示词编译的模型来源设置：
 * - 开关打开（默认）：每个会话使用它当前选择的对话连接与模型；
 * - 开关关闭：固定使用下方选择的对话连接与模型。
 */
export default function ImagePromptSettingPanel({ connections = [], queryState }) {
  const queryClient = useQueryClient()
  const [follow, setFollow] = useState(true)
  const [connectionId, setConnectionId] = useState('')
  const [model, setModel] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const settingQuery = useQuery({
    queryKey: queryKeys.admin.imagePromptSetting,
    queryFn: () => adminApi.imagePromptSetting(),
    staleTime: 10_000,
  })

  useEffect(() => {
    const data = settingQuery.data
    if (!data) return
    setFollow(data.follow_chat_model !== false)
    setConnectionId(data.api_connection_id ? String(data.api_connection_id) : '')
    setModel(String(data.model || ''))
  }, [settingQuery.data])

  const chatConnections = useMemo(
    () =>
      (Array.isArray(connections) ? connections : []).filter(
        (item) => (item.model_type || 'chat') === 'chat',
      ),
    [connections],
  )

  const selectedConnection = useMemo(
    () => chatConnections.find((item) => String(item.id) === String(connectionId)) || null,
    [chatConnections, connectionId],
  )
  const savedConnectionMissing =
    Boolean(connectionId) && !queryState?.isLoading && !selectedConnection

  const clearError = (name) => {
    setErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
    if (formError) setFormError('')
  }

  const handleConnectionChange = (nextId) => {
    setConnectionId(nextId)
    clearError('api_connection_id')
    const connection = chatConnections.find((item) => String(item.id) === String(nextId))
    if (connection?.default_model) setModel(connection.default_model)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return
    const nextErrors = {}
    if (!follow) {
      if (!connectionId) nextErrors.api_connection_id = '请选择自定义服务商连接'
      if (!model.trim()) nextErrors.model = '请填写自定义模型名称'
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }

    setFormError('')
    setErrors({})
    setSaving(true)
    try {
      const updated = await adminApi.updateImagePromptSetting({
        follow_chat_model: follow,
        api_connection_id: connectionId ? Number(connectionId) : null,
        model: model.trim() || null,
      })
      queryClient.setQueryData(queryKeys.admin.imagePromptSetting, updated)
      await queryClient.invalidateQueries({ queryKey: queryKeys.admin.all })
      toast('生图提示词设置已保存')
    } catch (err) {
      if (err?.errors && typeof err.errors === 'object') {
        const next = {}
        for (const [key, value] of Object.entries(err.errors)) {
          next[key] = Array.isArray(value) ? value[0] : String(value)
        }
        setErrors(next)
      }
      setFormError(err?.message || '保存失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  const loading = settingQuery.isLoading
  const loadError = settingQuery.error
  const inputClass = (name) => `stt-input${errors[name] ? ' has-error' : ''}`

  return (
    <section className="stt-panel">
      <div className="stt-panel-head">
        <div className="stt-panel-title-wrap">
          <span className="stt-panel-icon">
            <Sparkles size={18} strokeWidth={1.8} />
          </span>
          <div className="stt-panel-title-text">
            <h2 className="stt-panel-title">生图提示词设置</h2>
            <p className="stt-panel-desc">
              控制「生成图片 / 重新编译」时用来编译 NovelAI 标签提示词的对话模型来源；只影响生图提示词编译，不影响图片生成模型本身。
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="stt-loading">
          <Loader2 size={19} className="stt-spin" />
          <span>正在读取生图提示词设置…</span>
        </div>
      ) : loadError ? (
        <div className="stt-alert is-danger" role="alert">
          <AlertTriangle size={16} />
          <span>加载设置失败：{loadError?.message || '请稍后重试'}</span>
          <button type="button" className="stt-alert-action" onClick={() => settingQuery.refetch()}>
            重试
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          {formError ? (
            <div className="stt-alert is-danger" role="alert">
              <AlertTriangle size={16} />
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="stt-alert">
            <Info size={16} />
            <span>
              {follow
                ? '已开启“跟随当前使用的模型”：用户会话当前选的是哪个对话连接和模型，编译生图提示词就用哪个；用户在对话设置里切换模型后会自动跟随。'
                : '已关闭“跟随当前使用的模型”：所有会话都会固定使用下方选择的服务商连接和模型来编译生图提示词。'}
            </span>
          </div>

          <div className="stt-form-grid">
            <div className="stt-field stt-field-switch is-full">
              <div className="stt-switch-copy">
                <span className="stt-label">跟随当前使用的对话模型</span>
                <p className="stt-help">
                  打开后默认跟随每个会话当前选择的对话模型；关闭后才使用下面的自定义服务商和模型。
                </p>
              </div>
              <Switch
                checked={follow}
                onChange={(next) => {
                  setFollow(next)
                  setFormError('')
                }}
                label="跟随当前使用的对话模型"
              />
            </div>

            {!follow ? (
              <>
                <div className="stt-field">
                  <div className="stt-label-row">
                    <label className="stt-label" htmlFor="stt-image-prompt-connection">
                      自定义服务商 / 对话连接 <em aria-hidden="true">*</em>
                    </label>
                    <span className="stt-field-aside">
                      {queryState?.isLoading
                        ? '加载中…'
                        : queryState?.error
                          ? '连接列表加载失败'
                          : `${chatConnections.length} 个对话连接`}
                    </span>
                  </div>
                  <select
                    id="stt-image-prompt-connection"
                    className={inputClass('api_connection_id')}
                    value={connectionId}
                    onChange={(event) => handleConnectionChange(event.target.value)}
                    aria-invalid={Boolean(errors.api_connection_id)}
                  >
                    <option value="">选择对话连接…</option>
                    {savedConnectionMissing ? (
                      <option value={connectionId}>
                        已失效连接 #{connectionId}（请重新选择）
                      </option>
                    ) : null}
                    {chatConnections.map((connection) => {
                      const active =
                        connection.status === 'active' &&
                        (!connection.provider_status || connection.provider_status === 'active')
                      return (
                        <option key={connection.id} value={connection.id} disabled={!active}>
                          {connection.name || `连接 #${connection.id}`}
                          {connection.provider_name ? ` · ${connection.provider_name}` : ''}
                          {connection.default_model ? ` · ${connection.default_model}` : ''}
                          {active ? '' : '（未启用）'}
                        </option>
                      )
                    })}
                  </select>
                  {errors.api_connection_id ? (
                    <p className="stt-field-error">{errors.api_connection_id}</p>
                  ) : null}
                  {selectedConnection ? (
                    <p className="stt-help">
                      实际请求会走该连接所属服务商：{selectedConnection.provider_name || '未知服务商'}
                    </p>
                  ) : null}
                </div>

                <div className="stt-field">
                  <div className="stt-label-row">
                    <label className="stt-label" htmlFor="stt-image-prompt-model">
                      自定义模型名称 <em aria-hidden="true">*</em>
                    </label>
                  </div>
                  <input
                    id="stt-image-prompt-model"
                    className={inputClass('model')}
                    value={model}
                    onChange={(event) => {
                      setModel(event.target.value)
                      clearError('model')
                    }}
                    maxLength={128}
                    placeholder="例如：deepseek-v4.1-flash"
                    disabled={saving}
                    aria-invalid={Boolean(errors.model)}
                  />
                  {errors.model ? <p className="stt-field-error">{errors.model}</p> : null}
                  <p className="stt-help">
                    填写该服务商实际可用的模型 ID；需已在后台对话模型管理中启用并配置计费价格。
                  </p>
                </div>
              </>
            ) : null}
          </div>

          <div className="stt-notify-foot">
            <span className="stt-foot-note">
              {follow
                ? '默认状态：跟随会话当前模型'
                : selectedConnection
                  ? `固定使用：${selectedConnection.provider_name || selectedConnection.name} · ${model || '未填写模型'}`
                  : '固定使用：尚未选择自定义连接'}
            </span>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={15} className="stt-spin" /> : <Save size={15} />}
              {saving ? '保存中…' : '保存设置'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
