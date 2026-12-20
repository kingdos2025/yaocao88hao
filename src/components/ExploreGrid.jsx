import { memo, useCallback, useEffect, useRef } from 'react'
import CharacterCard from './CharacterCard'
import PromoCard from './PromoCard'
import { useCharacters, usePreferences } from '../api/hooks'
import { Icon } from '../icons'

const PROMO_AT = 6

function ExploreGrid({ tab, query, onOpen }) {
  const { data: list } = useCharacters(tab, query)
  const { data: preferences } = usePreferences()
  const frame = useRef(0)
  const pointer = useRef(null)
  const lastCard = useRef(null)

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

  if (!visible.length) {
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
