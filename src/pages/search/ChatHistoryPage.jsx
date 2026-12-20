/* ChatHistoryPage —— 由 SearchPages.jsx 拆分，职责单一。 */
import { MoreHorizontal, MessageCircle } from 'lucide-react'
import { navigate } from '../../router'
import { PageHeader } from '../../components/kit'
import { useChatSessions } from '../../api/hooks'

export function ChatHistoryPage() {
  const { data: recentChats } = useChatSessions()
  return (
    <div className="chat-history">
      <div className="chat-history-list">
        <PageHeader title="聊天记录" back="/" />
        <div className="chat-history-items">
          {recentChats.length === 0 ? (
            <div className="chat-history-blank">
              <p>还没有对话记录</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/')}>
                去发现页挑一个角色
              </button>
            </div>
          ) : null}
          {recentChats.map((item) => (
            <button
              type="button"
              key={item.id}
              className="history-item"
              onClick={() => navigate(`/chat/${item.characterId ?? item.id}`)}
            >
              <img src={item.image} alt="" className="history-avatar" />
              <span className="history-text">
                <span className="history-top">
                  <b>{item.title}</b>
                  <small>{item.time}</small>
                </span>
                <span className="history-preview">{item.preview}</span>
              </span>
              <span
                role="button"
                aria-label="更多选项"
                className="history-more"
                onClick={(event) => {
                  event.stopPropagation()
                  event.preventDefault()
                }}
              >
                <MoreHorizontal size={16} />
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="chat-history-empty">
        <span className="chat-history-empty-icon">
          <MessageCircle size={28} strokeWidth={1.5} />
        </span>
        <p className="empty-title">选择一个对话</p>
        <p className="empty-desc">从左侧列表中选择一个对话开始聊天</p>
      </div>
    </div>
  )
}
