import { memo } from 'react'
import { AtSign, Flame } from 'lucide-react'
import GradeBadge from './GradeBadge'

const tierOf = (grade) => (grade === 'SSR' ? 3 : grade === 'SR' ? 2 : 1)

function CharacterCard({ char, onOpen }) {
  return (
    <button
      type="button"
      className="cc"
      data-tier={tierOf(char.grade)}
      onClick={() => onOpen(char)}
      title={char.title}
    >
      <div className="cc-avatar">
        <img
          className="cc-img"
          src={char.image}
          alt=""
          loading="lazy"
          decoding="async"
          draggable="false"
        />
      </div>

      <div className="cc-overlay">
        <h3 className="cc-name">{char.title}</h3>
        <p className="cc-desc">{char.description}</p>

        <div className="cc-tags">
          {char.tags.slice(0, 4).map((tag) => (
            <span className="cc-tag" key={tag}>
              {tag}
            </span>
          ))}
        </div>

        <div className="cc-footer">
          <span className="cc-creator">
            <AtSign size={10} strokeWidth={2} />
            <span>{char.creator}</span>
          </span>
          <span className="cc-pop">
            <Flame size={10} strokeWidth={2} />
            {char.popularity}
          </span>
        </div>
      </div>

      <GradeBadge grade={char.grade} />
    </button>
  )
}

export default memo(CharacterCard)
