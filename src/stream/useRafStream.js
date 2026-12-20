import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * 用 requestAnimationFrame 节流高频 token 流：
 * - 每个 token 只写入 ref 缓冲区，不触发 React 渲染
 * - 每帧最多 flush 一次到 state，避免 SSE/WebSocket 高频 token 造成的重渲染风暴
 */
export function useRafStream(initial = '') {
  const [text, setText] = useState(initial)
  const bufferRef = useRef('')
  const rafRef = useRef(null)
  const [isStreaming, setIsStreaming] = useState(false)
  const streamingRef = useRef(false)

  const flush = useCallback(() => {
    rafRef.current = null
    if (bufferRef.current) {
      const chunk = bufferRef.current
      bufferRef.current = ''
      setText((prev) => prev + chunk)
    }
    // 若这一帧之后又来了新 token，继续排队下一帧
    if (bufferRef.current && rafRef.current == null) {
      rafRef.current = requestAnimationFrame(flush)
    }
  }, [])

  const append = useCallback(
    (token) => {
      bufferRef.current += token
      streamingRef.current = true
      setIsStreaming(true)
      if (rafRef.current == null) rafRef.current = requestAnimationFrame(flush)
    },
    [flush],
  )

  const finish = useCallback(() => {
    // 把残留缓冲同步刷完
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (bufferRef.current) {
      const chunk = bufferRef.current
      bufferRef.current = ''
      setText((prev) => prev + chunk)
    }
    streamingRef.current = false
    setIsStreaming(false)
  }, [])

  const reset = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    bufferRef.current = ''
    streamingRef.current = false
    setIsStreaming(false)
    setText('')
  }, [])

  useEffect(
    () => () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
    },
    [],
  )

  return { text, append, finish, reset, isStreaming }
}
