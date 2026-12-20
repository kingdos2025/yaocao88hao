import { Icon } from '../icons'

export default function EmptyState({ nav }) {
  const state = nav
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={state.icon} size={26} strokeWidth={1.6} />
      </span>
      <p className="empty-title">{state.title}</p>
      <p className="empty-desc">{state.desc}</p>
    </div>
  )
}
