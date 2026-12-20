/* SettingsPage —— 由 AccountPages.jsx 拆分，职责单一。 */
import { LogOut } from 'lucide-react'
import { PageHeader, Switch, toast } from '../../components/kit'
import { openLogin } from '../../components/LoginSheet'
import { useAuth } from '../../api/AuthProvider'
import { useCurrentUser, usePreferences, useUpdatePreferences } from '../../api/hooks'
import { settingsSections } from '../../content/uiDefaults'

export function SettingsPage() {
  const { isAuthenticated, logout } = useAuth()
  const u = useCurrentUser() || { initial: '?', name: '未登录', levelName: '—', level: 0, email: '' }
  const { data: preferences, isLoading } = usePreferences()
  const updatePreferences = useUpdatePreferences()

  const change = (key, value) => {
    updatePreferences.mutate(
      { [key]: value },
      { onError: (err) => toast(err?.message || '保存失败，请稍后重试') },
    )
  }

  return (
    <div className="page">
      <PageHeader title="设置" back="/profile" />

      <p className="page-note settings-note">
        以下偏好保存在后端数据库（users.preferences），修改后立即生效。
        {updatePreferences.isPending ? ' 正在保存…' : ''}
      </p>

      {settingsSections.map((section) => (
        <section className="settings-section" key={section.title}>
          <h2 className="settings-title">{section.title}</h2>
          <div className="panel settings-panel">
            {section.items.map((item) => {
              const value = preferences ? preferences[item.key] : undefined
              return (
                <div className="settings-row" key={item.key}>
                  <div className="settings-text">
                    <b>{item.label}</b>
                    {item.desc ? <small>{item.desc}</small> : null}
                  </div>
                  {item.control === 'switch' ? (
                    <Switch
                      checked={Boolean(value)}
                      onChange={(next) => change(item.key, next)}
                      label={item.label}
                      disabled={isLoading || !preferences}
                    />
                  ) : (
                    <select
                      className="select"
                      value={value ?? ''}
                      disabled={isLoading || !preferences}
                      onChange={(event) => change(item.key, event.target.value)}
                      aria-label={item.label}
                    >
                      {isLoading || !preferences ? <option value="">加载中…</option> : null}
                      {item.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      ))}

      <section className="settings-section">
        <h2 className="settings-title">账户</h2>
        <div className="panel settings-account">
          <div className="avatar-lg">{u.initial}</div>
          <div className="settings-account-text">
            <b>{u.name}</b>
            <span className="tier-pill">
              {u.levelName} <b>{u.level}</b>
            </span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (!isAuthenticated) {
                openLogin()
                return
              }
              logout()
              toast('已退出登录')
            }}
          >
            <LogOut size={14} /> {isAuthenticated ? '退出登录' : '登录账号'}
          </button>
        </div>
        {u.email ? <p className="settings-account-note">登录邮箱：{u.email} · 偏好随账号同步</p> : null}
      </section>
    </div>
  )
}
