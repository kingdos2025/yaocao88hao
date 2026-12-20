/* LeaderboardPage —— 由 AccountPages.jsx 拆分，职责单一。 */
import { useState } from 'react'
import { PageHeader, PillTabs, toast } from '../../components/kit'
import { useLeaderboard, useFollowToggle } from '../../api/hooks'

export function LeaderboardPage() {
  const [tab, setTab] = useState('gold')
  const { data: leaderboard, isLoading: loadingGold } = useLeaderboard('gold')
  const { data: authorBoard } = useLeaderboard('authors')
  const followToggle = useFollowToggle()
  const list = tab === 'gold' ? leaderboard : authorBoard

  const toggleFollow = (user) => {
    followToggle.mutate(
      { userId: user.id, follow: !user.followed },
      {
        onSuccess: () => toast(user.followed ? '已取消关注' : '已关注'),
        onError: (err) => toast(err?.message || '操作失败，请稍后重试'),
      },
    )
  }

  return (
    <div className="page board-page">
      <PageHeader title="排行榜" back="/profile">
        <PillTabs
          tabs={[
            { key: 'gold', label: '金主榜' },
            { key: 'author', label: '作者榜' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </PageHeader>

      <section className="panel board-list">
        {list.length === 0 ? (
          <p className="page-note" style={{ textAlign: 'center', margin: 0, padding: '18px 0' }}>
            {loadingGold && tab === 'gold' ? '正在加载排行榜…' : '暂无排行数据'}
          </p>
        ) : null}
        {list.map((user) => {
          const followed = user.followed
          return (
            <div className={`board-row${user.rank <= 3 ? ' is-top' : ''}`} key={user.id ?? user.name}>
              <span className="board-rank">{user.rank}</span>
              <span className="avatar-md">{user.name.slice(0, 1).toUpperCase()}</span>
              <div className="board-text">
                <b>
                  {user.name}
                  <span className="board-badge">
                    {user.badge} <em>{user.level}</em>
                  </span>
                </b>
                {user.bio ? <p>{user.bio}</p> : null}
                {tab === 'author' ? (
                  <small>
                    {user.cards} 张角色卡 · {user.likes} 点赞
                  </small>
                ) : null}
              </div>
              <button
                type="button"
                className={`btn btn-sm ${followed ? 'btn-ghost' : 'btn-primary'}`}
                onClick={() => toggleFollow(user)}
                disabled={followToggle.isPending}
              >
                {followed ? '已关注' : '关注'}
              </button>
            </div>
          )
        })}
      </section>
    </div>
  )
}
