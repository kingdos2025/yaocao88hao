import { memo, useCallback, useEffect, useRef } from 'react'
import CharacterCard from './CharacterCard'
import PromoCard from './PromoCard'
import { useCharacters, usePreferences } from '../api/hooks'
import { Icon } from '../icons'

const PROMO_AT = 6
const PRELOAD_DISTANCE = 360

function ExploreGrid({ tab, query, onOpen }) {
  const {
    data: list,
    totalLoaded,
    isLoading,
    isError,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useCharacters(tab, query)
  const { data: preferences } = usePreferences()
  const frame = useRef(0)
  const pointer = useRef(null)
  const lastCard = useRef(null)
  const sentinelRef = useRef(null)
  const fetchingNextRef = useRef(false)

  const clearGlow = useCallback(() => {
    lastCard.current?.style.removeProperty('--mx')
    lastCard.current?.style.removeProperty('--my')
    lastCard.current = null
  }, [])

  // 卡片高光跟随指针：rAF 节流，一帧最多写一次 CSS 变量
  const handlePointerMove = useCallback((event) => {
    if (event.pointerType === 'touch') return
    const card = event.target.closest?.('.cc')
    if (!card) return
    pointer.current = { card, x: event.clientX, y: event.clientY }
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      const point = pointer.current
      if (!point) return
      if (point.card !== lastCard.current) {
        lastCard.current?.style.removeProperty('--mx')
        lastCard.current?.style.removeProperty('--my')
        lastCard.current = point.card
      }
      const rect = point.card.getBoundingClientRect()
      point.card.style.setProperty('--mx', `${point.x - rect.left}px`)
      point.card.style.setProperty('--my', `${point.y - rect.top}px`)
    })
  }, [])

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current)
    },
    [],
  )

  // 偏好设置「显示 NSFW 图片」关闭时过滤掉 nsfw 角色卡
  const visible = preferences?.show_nsfw ? list : list.filter((item) => !item.nsfw)
  const hasLoadedItems = totalLoaded > 0
  const loadingFirst = isLoading && !hasLoadedItems
  const failedFirst = isError && !hasLoadedItems
  const nextPageError = isError && hasLoadedItems

  const loadNext = useCallback(() => {
    if (!hasNextPage || fetchingNextRef.current) return
    fetchingNextRef.current = true
    Promise.resolve(fetchNextPage())
      .catch(() => {})
      .finally(() => {
        // 等 React Query 把 isFetchingNextPage 状态提交后再释放，避免观察器在同一帧重复触发
        setTimeout(() => {
          fetchingNextRef.current = false
        }, 0)
      })
  }, [fetchNextPage, hasNextPage])

  useEffect(() => {
    if (!isFetchingNextPage) fetchingNextRef.current = false
  }, [isFetchingNextPage, hasNextPage, nextPageError])

  // 滚动预加载：哨兵进入滚动容器底部前 360px 即请求下一页；失败后不自动重试，等用户点「重试」
  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasNextPage || isFetchingNextPage || nextPageError) return undefined
    const scrollRoot = node.closest('.app-scroll')
    if (typeof IntersectionObserver === 'undefined') {
      const target = scrollRoot || window
      const check = () => {
        if (!node.isConnected || fetchingNextRef.current) return
        const bottom = scrollRoot ? scrollRoot.getBoundingClientRect().bottom : window.innerHeight
        if (node.getBoundingClientRect().top <= bottom + PRELOAD_DISTANCE) loadNext()
      }
      target.addEventListener('scroll', check, { passive: true })
      check()
      return () => target.removeEventListener('scroll', check)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadNext()
      },
      {
        root: scrollRoot || null,
        rootMargin: `0px 0px ${PRELOAD_DISTANCE}px 0px`,
        threshold: 0,
      },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [loadNext, hasNextPage, isFetchingNextPage, nextPageError])

  if (loadingFirst) {
    return (
      <div className="explore-status is-loading" role="status" aria-live="polite">
        <span className="explore-spinner" aria-hidden="true" />
        正在加载角色卡…
      </div>
    )
  }

  if (failedFirst) {
    return (
      <div className="empty-state explore-error" role="alert">
        <span className="empty-icon">
          <Icon name="search" size={26} strokeWidth={1.6} />
        </span>
        <p className="empty-title">角色卡加载失败</p>
        <p className="empty-desc">{error?.message || '网络开小差了，请稍后重试。'}</p>
        <button type="button" className="btn btn-primary explore-retry" onClick={() => refetch()}>
          重试加载
        </button>
      </div>
    )
  }

  if (!visible.length && !hasNextPage && !isFetchingNextPage && !nextPageError) {
    return (
      <div className="empty-state">
        <span className="empty-icon">
          <Icon name="search" size={26} strokeWidth={1.6} />
        </span>
        <p className="empty-title">没有找到匹配的角色</p>
        <p className="empty-desc">换个关键词，或者清空搜索看看其它角色。</p>
      </div>
    )
  }

  return (
    <>
      <div
        className="app-grid"
        onPointerMove={handlePointerMove}
        onPointerLeave={clearGlow}
      >
        {visible.map((char, index) => (
          <FragmentWithPromo
            key={char.id}
            char={char}
            onOpen={onOpen}
            withPromo={index === PROMO_AT}
          />
        ))}
      </div>

      <div className="explore-more" aria-live="polite">
        {isFetchingNextPage ? (
          <div className="explore-more-inner is-loading" role="status">
            <span className="explore-spinner" aria-hidden="true" />
            正在加载下一页…
          </div>
        ) : nextPageError ? (
          <div className="explore-more-inner is-error" role="alert">
            <span>加载下一页失败{error?.message ? `：${error.message}` : '，请稍后重试'}</span>
            <button type="button" className="btn btn-sm btn-primary" onClick={loadNext}>
              重试
            </button>
          </div>
        ) : hasNextPage ? (
          <div ref={sentinelRef} className="explore-more-inner is-sentinel" aria-hidden="true">
            <span className="explore-sentinel-line" aria-hidden="true" />
            继续下滑，自动加载更多
          </div>
        ) : visible.length > 0 ? (
          <div className="explore-more-inner is-end">已经到底啦 · 共加载 {visible.length} 张角色卡</div>
        ) : null}
      </div>
    </>
  )
}

function FragmentWithPromo({ char, onOpen, withPromo }) {
  return (
    <>
      {withPromo && <PromoCard />}
      <CharacterCard char={char} onOpen={onOpen} />
    </>
  )
}

export default memo(ExploreGrid)
