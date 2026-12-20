import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { navigate } from '../router'

export function PageHeader({ title, back = '/', right = null, children = null }) {
  return (
    <header className="page-head">
      <div className="page-head-left">
        <button
          type="button"
          className="icon-btn"
          aria-label="返回"
          onClick={() => (typeof back === 'function' ? back() : navigate(back))}
        >
          <ArrowLeft size={20} />
        </button>
      </div>
      <div className="page-head-center">{children || <h1 className="page-head-title">{title}</h1>}</div>
      <div className="page-head-right">{right}</div>
    </header>
  )
}

export function PillTabs({ tabs, value, onChange }) {
  return (
    <div className="seg" role="tablist">
      {tabs.map((tab) => {
        const key = typeof tab === 'string' ? tab : tab.key
        const label = typeof tab === 'string' ? tab : tab.label
        return (
          <button
            type="button"
            key={key}
            role="tab"
            aria-selected={value === key}
            className={`seg-btn${value === key ? ' is-active' : ''}`}
            onClick={() => onChange(key)}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

export function Switch({ checked, onChange, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-thumb" />
    </button>
  )
}

/* ---------------- Toast ---------------- */

let pushToast = null

export function toast(text) {
  pushToast?.(text)
}

export function ToastHost() {
  const [message, setMessage] = useState(null)
  const timer = useRef(0)

  useEffect(() => {
    pushToast = (text) => {
      setMessage(text)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setMessage(null), 1900)
    }
    return () => {
      pushToast = null
      window.clearTimeout(timer.current)
    }
  }, [])

  if (!message) return null
  return (
    <div className="toast" role="status">
      {message}
    </div>
  )
}
