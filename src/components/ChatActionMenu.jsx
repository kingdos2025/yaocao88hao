import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Loader2, MoreHorizontal, Plus, RefreshCw, Undo2 } from 'lucide-react'

/**
 * 对话工具栏右侧的合并操作菜单：
 * 把「重新生成 / 撤回最后一轮 / 新建对话」收拢到一个按钮里，点击才弹出菜单。
 * 菜单通过 Portal 渲染到 body，避免被聊天区滚动容器裁切。
 */
export default function ChatActionMenu({
  canRegenerate = false,
  canWithdraw = false,
  canCreate = false,
  regenerating = false,
  withdrawing = false,
  creating = false,
  onRegenerate,
  onWithdraw,
  onNewChat,
}) {
  const [open, setOpen] = useState(false)
  const [menuPos, setMenuPos] = useState(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const menuId = `chat-action-menu-${useId().replace(/:/g, '')}`

  const regenerateDisabled = !canRegenerate || regenerating
  const withdrawDisabled = !canWithdraw || withdrawing
  const createDisabled = !canCreate || creating
  const hasEnabledAction = !regenerateDisabled || !withdrawDisabled || !createDisabled

  const closeMenu = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true })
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
    const menuWidth = 188
    const estimatedHeight = 140
    const right = Math.min(
      Math.max(8, window.innerWidth - rect.right),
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
      const first = menuRef.current?.querySelector('[role="menuitem"]:not(:disabled)')
      first?.focus({ preventScroll: true })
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
    const onFocusIn = (event) => {
      if (triggerRef.current?.contains(event.target)) return
      if (menuRef.current?.contains(event.target)) return
      setOpen(false)
    }
    const close = () => setOpen(false)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('focusin', onFocusIn)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('focusin', onFocusIn)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  const handleMenuKeyDown = (event) => {
    const items = Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') || [])
    if (!items.length) return
    const current = items.indexOf(document.activeElement)
    let nextIndex = null
    if (event.key === 'ArrowDown') nextIndex = (current + 1) % items.length
    else if (event.key === 'ArrowUp') nextIndex = (current - 1 + items.length) % items.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = items.length - 1
    if (nextIndex == null) return
    event.preventDefault()
    items[nextIndex]?.focus({ preventScroll: true })
  }

  const runAction = (action) => {
    if (typeof action !== 'function') return
    closeMenu(true)
    action()
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="model-btn chat-actions-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title="对话操作"
        onClick={toggleMenu}
        disabled={!hasEnabledAction}
      >
        <MoreHorizontal size={15} />
        <span>对话操作</span>
        <ChevronDown size={12} className="chat-actions-chevron" aria-hidden="true" />
      </button>

      {open && menuPos
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              className="chat-actions-menu"
              role="menu"
              aria-label="对话操作"
              style={{ top: menuPos.top, right: menuPos.right }}
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.preventDefault()}
              onKeyDown={handleMenuKeyDown}
            >
              <button
                type="button"
                role="menuitem"
                className="chat-action-item"
                onClick={() => runAction(onRegenerate)}
                disabled={regenerateDisabled}
              >
                {regenerating ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <RefreshCw size={14} />
                )}
                <span>{regenerating ? '重新生成中…' : '重新生成'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="chat-action-item"
                onClick={() => runAction(onWithdraw)}
                disabled={withdrawDisabled}
              >
                {withdrawing ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Undo2 size={14} />
                )}
                <span>{withdrawing ? '撤回中…' : '撤回最后一轮'}</span>
              </button>
              <div className="chat-actions-divider" role="separator" />
              <button
                type="button"
                role="menuitem"
                className="chat-action-item"
                onClick={() => runAction(onNewChat)}
                disabled={createDisabled}
              >
                {creating ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Plus size={14} />
                )}
                <span>{creating ? '新建中…' : '新建对话'}</span>
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
