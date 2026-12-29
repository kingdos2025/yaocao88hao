import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Loader2, MoreHorizontal, Trash2, X } from 'lucide-react'
import { toast } from './kit'
import { useDeleteChatSession } from '../api/hooks'

/**
 * 聊天记录条目的「更多」菜单：
 * 点击三个点 → 弹出「删除对话」 → 二次确认 → DELETE /chats/:id（后端软删除）→ 刷新列表。
 * 菜单与确认框均通过 Portal 渲染到 body，避免被聊天侧栏的滚动容器裁切。
 */
export default function ChatSessionActions({ session, onDeleted, menuLabel, displayName: displayNameProp }) {
  const [open, setOpen] = useState(false)
  const [menuPos, setMenuPos] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const menuItemRef = useRef(null)
  const cancelBtnRef = useRef(null)
  const deletingRef = useRef(false)
  const titleId = `chat-delete-${useId().replace(/:/g, '')}`
  const deleteSession = useDeleteChatSession()

  useEffect(() => {
    deletingRef.current = deleting
  }, [deleting])

  const displayName =
    String(displayNameProp || session?.characterName || session?.title || '').trim() ||
    `会话 #${session?.id ?? ''}`
  const messageCount = Number(session?.messageCount ?? session?.raw?.message_count ?? 0)
  const targetMeta = [
    `${messageCount} 条消息`,
    session?.time || null,
    session?.id != null ? `会话 #${session.id}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const closeMenu = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  const toggleMenu = (event) => {
    event.preventDefault()
    event.stopPropagation()
    if (open) {
      closeMenu()
      return
    }
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const menuWidth = 148
    const estimatedHeight = 44
    const right = Math.min(
      Math.max(8, window.innerWidth - rect.right - 2),
      Math.max(8, window.innerWidth - menuWidth - 8),
    )
    const top =
      window.innerHeight - rect.bottom < estimatedHeight + 14
        ? Math.max(8, rect.top - estimatedHeight - 8)
        : rect.bottom + 6
    setMenuPos({ top, right })
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return undefined
    const focusFrame = window.requestAnimationFrame(() => {
      menuItemRef.current?.focus({ preventScroll: true })
    })
    const onPointerDown = (event) => {
      if (triggerRef.current?.contains(event.target)) return
      if (menuRef.current?.contains(event.target)) return
      setOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        closeMenu(true)
      }
    }
    const close = () => setOpen(false)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  useEffect(() => {
    if (!confirmOpen) return undefined
    const focusFrame = window.requestAnimationFrame(() => {
      cancelBtnRef.current?.focus({ preventScroll: true })
    })
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !deletingRef.current) {
        event.stopPropagation()
        setConfirmOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      document.removeEventListener('keydown', onKeyDown)
      triggerRef.current?.focus({ preventScroll: true })
    }
  }, [confirmOpen])

  const openConfirm = () => {
    setOpen(false)
    setConfirmOpen(true)
  }

  const handleDelete = async () => {
    if (deleting || !session?.id) return
    setDeleting(true)
    try {
      await deleteSession.mutateAsync(session.id)
      setConfirmOpen(false)
      toast('对话已删除')
      onDeleted?.(session)
    } catch (err) {
      toast(err?.message || '删除对话失败，请稍后重试')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="chat-session-more"
        aria-label={menuLabel || `更多操作：${displayName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="更多操作"
        onClick={toggleMenu}
        disabled={deleting}
      >
        <MoreHorizontal size={16} />
      </button>

      {open && menuPos
        ? createPortal(
            <div
              ref={menuRef}
              className="chat-session-menu"
              role="menu"
              aria-label={`对话操作：${displayName}`}
              data-session-id={session?.id}
              style={{ top: menuPos.top, right: menuPos.right }}
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.preventDefault()}
            >
              <button
                ref={menuItemRef}
                type="button"
                role="menuitem"
                className="chat-session-delete"
                onClick={openConfirm}
              >
                <Trash2 size={14} />
                <span>删除对话</span>
              </button>
            </div>,
            document.body,
          )
        : null}

      {confirmOpen
        ? createPortal(
            <div
              className="chat-delete-backdrop"
              role="presentation"
              data-session-id={session?.id}
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !deleting) {
                  setConfirmOpen(false)
                }
              }}
            >
              <div
                className="chat-delete-dialog"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby={titleId}
              >
                <div className="chat-delete-head">
                  <span className="chat-delete-icon" aria-hidden="true">
                    <AlertTriangle size={18} strokeWidth={1.8} />
                  </span>
                  <button
                    type="button"
                    className="chat-delete-close"
                    aria-label="关闭"
                    onClick={() => !deleting && setConfirmOpen(false)}
                    disabled={deleting}
                  >
                    <X size={17} />
                  </button>
                </div>
                <h2 id={titleId}>删除这个对话？</h2>
                <p>
                  对话「<b>{displayName}</b>」将从你的聊天记录中移除，之后无法继续查看其中的消息。
                </p>
                <p className="chat-delete-meta">{targetMeta}</p>
                <div className="chat-delete-actions">
                  <button
                    ref={cancelBtnRef}
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setConfirmOpen(false)}
                    disabled={deleting}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="btn chat-delete-confirm"
                    onClick={handleDelete}
                    disabled={deleting}
                  >
                    {deleting ? (
                      <Loader2 size={14} className="chat-delete-spin" />
                    ) : (
                      <Trash2 size={14} />
                    )}
                    {deleting ? '删除中…' : '删除对话'}
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
