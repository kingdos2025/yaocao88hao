import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Maximize2, Minus, Plus, RotateCcw, X } from 'lucide-react'

const MIN_ZOOM = 0.25
const MAX_ZOOM = 4

const clampZoom = (value) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100))

/**
 * 通用图片缩放预览：
 * - 点击图片打开全屏预览，支持滚轮 / 按钮缩放、拖拽平移；
 * - 「适应屏幕」完整显示图片；「100% 高度」让图片高度等于整个视口高度；
 * - 双击图片在「适应屏幕」与「100% 高度」之间切换。
 */
export default function ImagePreviewModal({
  open,
  src,
  alt = '图片预览',
  title = '',
  meta = '',
  caption = '',
  footer = null,
  onClose,
}) {
  const [zoom, setZoom] = useState(1)
  const [mode, setMode] = useState('fit')
  const [natural, setNatural] = useState(null)
  const [viewport, setViewport] = useState(() => ({
    w: typeof window === 'undefined' ? 1280 : window.innerWidth,
    h: typeof window === 'undefined' ? 800 : window.innerHeight,
  }))
  const [loadError, setLoadError] = useState(false)
  const [dragging, setDragging] = useState(false)
  const stageRef = useRef(null)
  const closeRef = useRef(null)
  const dragRef = useRef(null)
  const backdropDownRef = useRef(false)
  const dragMovedRef = useRef(false)

  useEffect(() => {
    if (!open) return
    setZoom(1)
    setMode('fit')
    setNatural(null)
    setLoadError(false)
    setDragging(false)
    dragRef.current = null
  }, [open, src])

  useEffect(() => {
    if (!open) return undefined
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight })
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => closeRef.current?.focus?.(), 0)
    return () => {
      document.body.style.overflow = previousOverflow
      window.clearTimeout(focusTimer)
    }
  }, [open])

  const fitSize = useMemo(() => {
    if (!natural?.w || !natural?.h) return null
    const availableW = Math.max(120, viewport.w - 48)
    // 与 .image-preview-stage 的上下留白保持一致（顶部工具栏 + 底部说明浮层）
    const availableH = Math.max(120, viewport.h - 190)
    const scale = Math.min(availableW / natural.w, availableH / natural.h)
    return { w: natural.w * scale, h: natural.h * scale }
  }, [natural, viewport])

  const heightZoom = fitSize?.h ? viewport.h / fitSize.h : 1
  const currentZoom = mode === 'height' ? heightZoom : zoom

  const applyZoom = useCallback(
    (next) => {
      setZoom(clampZoom(next))
      setMode('zoom')
    },
    [],
  )

  const changeZoom = useCallback(
    (delta) => applyZoom(currentZoom + delta),
    [applyZoom, currentZoom],
  )

  const setFit = useCallback(() => {
    setZoom(1)
    setMode('fit')
  }, [])

  const setHeight = useCallback(() => {
    setMode('height')
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.()
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault()
        changeZoom(0.15)
      } else if (event.key === '-') {
        event.preventDefault()
        changeZoom(-0.15)
      } else if (event.key === '0') {
        setFit()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose, changeZoom, setFit])

  useEffect(() => {
    if (!open) return undefined
    const stage = stageRef.current
    if (!stage) return undefined
    const onWheel = (event) => {
      event.preventDefault()
      changeZoom(event.deltaY < 0 ? 0.12 : -0.12)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
  }, [open, changeZoom])

  const endDrag = (event) => {
    if (!dragRef.current) return
    dragRef.current = null
    setDragging(false)
    try {
      stageRef.current?.releasePointerCapture?.(event.pointerId)
    } catch {
      /* 指针捕获已释放 */
    }
  }

  const onPointerDown = (event) => {
    backdropDownRef.current = event.target === event.currentTarget
    dragMovedRef.current = false
    if (event.button !== 0) return
    const stage = stageRef.current
    if (!stage) return
    const canPan = stage.scrollWidth > stage.clientWidth + 1 || stage.scrollHeight > stage.clientHeight + 1
    if (!canPan) return
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      left: stage.scrollLeft,
      top: stage.scrollTop,
    }
    try {
      stage.setPointerCapture?.(event.pointerId)
    } catch {
      /* 忽略不支持的指针捕获 */
    }
    setDragging(true)
  }

  const onPointerMove = (event) => {
    const drag = dragRef.current
    const stage = stageRef.current
    if (!drag || !stage) return
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 3) {
      dragMovedRef.current = true
    }
    stage.scrollLeft = drag.left - (event.clientX - drag.x)
    stage.scrollTop = drag.top - (event.clientY - drag.y)
  }

  if (!open || !src) return null

  const zoomLabel =
    mode === 'fit' ? '适应屏幕' : mode === 'height' ? '100% 高度' : `${Math.round(zoom * 100)}%`

  const imageStyle =
    mode === 'height'
      ? { height: '100dvh', width: 'auto', maxWidth: 'none', maxHeight: 'none' }
      : fitSize
        ? { width: `${fitSize.w * zoom}px`, height: `${fitSize.h * zoom}px`, maxWidth: 'none', maxHeight: 'none' }
        : undefined

  // 通过 Portal 挂载到 body，避免聊天气泡的 transform / 动画影响 fixed 全屏定位
  return createPortal(
    <div
      className="image-preview"
      role="dialog"
      aria-modal="true"
      aria-label="图片缩放预览"
      tabIndex={-1}
    >
      <div className="image-preview-toolbar" role="toolbar" aria-label="图片缩放工具">
        <button
          type="button"
          className="image-preview-tool-btn"
          onClick={() => changeZoom(-0.15)}
          aria-label="缩小"
          title="缩小（-）"
        >
          <Minus size={16} />
        </button>
        <span className="image-preview-zoom-label" aria-live="polite">
          {zoomLabel}
        </span>
        <button
          type="button"
          className="image-preview-tool-btn"
          onClick={() => changeZoom(0.15)}
          aria-label="放大"
          title="放大（+）"
        >
          <Plus size={16} />
        </button>
        <span className="image-preview-tool-sep" aria-hidden="true" />
        <button
          type="button"
          className={`image-preview-mode-btn${mode === 'fit' ? ' is-active' : ''}`}
          onClick={setFit}
          title="让图片完整适应屏幕（0）"
        >
          <RotateCcw size={14} /> 适应屏幕
        </button>
        <button
          type="button"
          className={`image-preview-mode-btn${mode === 'height' ? ' is-active' : ''}`}
          onClick={setHeight}
          title="图片高度铺满整个视口高度"
        >
          <Maximize2 size={14} /> 100% 高度
        </button>
      </div>

      <button
        ref={closeRef}
        type="button"
        className="image-preview-close"
        onClick={onClose}
        aria-label="关闭图片预览"
        title="关闭（Esc）"
      >
        <X size={20} />
      </button>

      <div
        ref={stageRef}
        className={`image-preview-stage${dragging ? ' is-dragging' : ''}${mode === 'height' ? ' is-height' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={(event) => {
          if (
            event.target === event.currentTarget &&
            backdropDownRef.current &&
            !dragMovedRef.current &&
            !dragRef.current
          ) {
            onClose?.()
          }
          backdropDownRef.current = false
        }}
      >
        <div className="image-preview-canvas">
          {loadError ? (
            <div className="image-preview-error" role="alert">
              图片加载失败，请关闭后重试
            </div>
          ) : (
            <>
              {!natural ? (
                <span className="image-preview-loading" role="status">
                  <Loader2 size={22} className="is-spin" /> 图片加载中…
                </span>
              ) : null}
              <img
                key={src}
                src={src}
                alt={alt}
                draggable="false"
                style={imageStyle}
                onLoad={(event) =>
                  setNatural({
                    w: event.currentTarget.naturalWidth,
                    h: event.currentTarget.naturalHeight,
                  })
                }
                onError={() => setLoadError(true)}
                onDoubleClick={() => (mode === 'height' ? setFit() : setHeight())}
              />
            </>
          )}
        </div>
      </div>

      {title || caption || meta || footer ? (
        <div className="image-preview-caption">
          {title || meta ? (
            <div className="image-preview-caption-head">
              {title ? <b>{title}</b> : null}
              {meta ? <span>{meta}</span> : null}
            </div>
          ) : null}
          {caption ? <p>{caption}</p> : null}
          {footer ? <div className="image-preview-caption-foot">{footer}</div> : null}
        </div>
      ) : null}
    </div>,
    document.body,
  )
}
