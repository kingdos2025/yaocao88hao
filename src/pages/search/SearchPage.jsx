/* SearchPage —— 由 SearchPages.jsx 拆分，职责单一。 */
import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { useLocation, navigate } from '../../router'
import ExploreGrid from '../../components/ExploreGrid'
import { useCharacters } from '../../api/hooks'

const hotTags = ['治愈', '奇幻', '悬疑', '日常', '探索', '温泉', '夏日', '剧情']

export function SearchPage() {
  const location = useLocation()
  const initial = new URLSearchParams(location.search).get('q') || ''
  const [query, setQuery] = useState(initial)
  const [submitted, setSubmitted] = useState(initial)
  const inputRef = useRef(null)

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 120)
    return () => clearTimeout(timer)
  }, [])

  const submit = (value = query) => {
    const next = value.trim()
    setSubmitted(next)
    const url = next ? `/search?q=${encodeURIComponent(next)}` : '/search'
    window.history.replaceState(null, '', url)
  }

  const { data: searchResults } = useCharacters('discover', submitted)
  const count = submitted ? searchResults.length : 0

  return (
    <div className="page">
      <header className="search-head">
        <button type="button" className="icon-btn" aria-label="返回" onClick={() => navigate('/')}>
          <Search size={20} />
        </button>
        <label className="search-box">
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submit()
              if (event.key === 'Escape') navigate('/')
            }}
            placeholder="搜索角色..."
            aria-label="搜索角色"
            className="search-input"
          />
        </label>
        <button type="button" className="btn btn-primary search-submit" onClick={() => submit()}>
          搜索
        </button>
      </header>

      {submitted ? (
        <>
          <p className="page-note search-count">
            「{submitted}」找到 {count} 个角色
          </p>
          <ExploreGrid
            key={submitted}
            tab="discover"
            query={submitted}
            onOpen={(char) => navigate(`/chat/${char.id}`)}
          />
        </>
      ) : (
        <div className="search-suggest">
          <h2 className="settings-title">热门搜索</h2>
          <div className="tag-cloud">
            {hotTags.map((tag) => (
              <button
                type="button"
                key={tag}
                className="tag-chip"
                onClick={() => {
                  setQuery(tag)
                  submit(tag)
                }}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
