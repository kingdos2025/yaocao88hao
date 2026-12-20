import { ChevronRight, Crown } from 'lucide-react'

/** 网格中的 VIP 推广卡：金色 conic 描边 + 呼吸光点 */
export default function PromoCard() {
  return (
    <div className="promo">
      <div className="promo-inner">
        <div className="promo-sparkles" aria-hidden="true">
          <span className="promo-sparkle" />
          <span className="promo-sparkle" />
          <span className="promo-sparkle" />
          <span className="promo-sparkle" />
          <span className="promo-sparkle" />
        </div>

        <div className="promo-content">
          <span className="promo-badge">
            <Crown size={11} strokeWidth={2} />
            VIP
          </span>

          <div className="promo-percent">
            <span className="promo-plus">+</span>
            <span className="promo-num">66</span>
            <span className="promo-sign">%</span>
          </div>

          <p className="promo-desc">充值多送66%</p>

          <button type="button" className="promo-cta">
            立即充值
            <ChevronRight size={14} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </div>
  )
}
