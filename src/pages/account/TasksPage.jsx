/* TasksPage —— 任务中心：真实任务 / 进度 / 签到 / 领取与行动入口 */
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Flame, Sparkles } from 'lucide-react'
import { navigate } from '../../router'
import { PageHeader, PillTabs, toast } from '../../components/kit'
import { openLogin } from '../../components/LoginSheet'
import { useAuth } from '../../api/AuthProvider'
import { useTasks, useClaimTask, useSignIn } from '../../api/hooks'
import { fmt } from './shared'

/** 距北京时间下一个自然日 0 点的剩余秒数 */
const secondsToNextMidnight = () => {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(new Date()).split(':').map(Number)
    const elapsed = parts[0] * 3600 + parts[1] * 60 + parts[2]
    return Math.max(1, 86400 - elapsed)
  } catch {
    const now = new Date()
    return Math.max(1, 86400 - (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()))
  }
}

const formatReset = (seconds) => {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return `${h} 小时 ${m} 分后重置`
}

const ACTION_BY_TRIGGER = {
  chat_count: { label: '去聊天', to: '/' },
  like_card: { label: '去收藏角色', to: '/' },
  publish_card: { label: '去创建角色', to: '/studio/create' },
  invite: { label: '去邀请好友', to: '/profile/ambassador' },
  telegram: { label: '去开启通知', to: '/profile/settings' },
  heat: { label: '去聊天', to: '/' },
  manual: { label: '去完成', to: '/' },
}

export function TasksPage() {
  const [tab, setTab] = useState('task')
  const [showDone, setShowDone] = useState(false)
  const [resetIn, setResetIn] = useState(secondsToNextMidnight)
  const { daily: dailyTasks, newbie: newbieTasks, isLoading, error, refetch } = useTasks()
  const claimTask = useClaimTask()
  const signIn = useSignIn()
  const { isAuthenticated } = useAuth()

  useEffect(() => {
    const timer = setInterval(() => setResetIn(secondsToNextMidnight()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const claim = (task) => {
    if (!isAuthenticated) {
      openLogin()
      return
    }
    if (task.state !== 'claim') return
    claimTask.mutate(task.id, {
      onSuccess: () => {
        toast(`已领取 +${fmt(task.reward)} ${task.rewardAsset === 'diamonds' ? '钻石' : '金币'}`)
      },
      onError: (err) => toast(err?.message || '领取失败，请稍后重试'),
    })
  }

  const doSignIn = () => {
    signIn.mutate(undefined, {
      onSuccess: (res) => {
        if (res?.tasks) toast('签到成功，请领取签到任务奖励')
        else toast(res?.message || '今日已签到，可领取奖励或明天再来')
        refetch?.()
      },
      onError: (err) => toast(err?.message || '签到失败，请稍后重试'),
    })
  }

  const doneDaily = dailyTasks.filter((t) => t.state !== 'progress').length
  const doneNewbie = newbieTasks.filter((t) => t.state !== 'progress').length
  const activeDaily = dailyTasks.filter((t) => t.state !== 'done')
  const activeNewbie = newbieTasks.filter((t) => t.state !== 'done')
  const completedTasks = [...dailyTasks, ...newbieTasks].filter((t) => t.state === 'done')
  const chatTask = useMemo(() => dailyTasks.find((t) => t.triggerType === 'chat_count'), [dailyTasks])
  const dailyPercent = dailyTasks.length ? Math.round((doneDaily / dailyTasks.length) * 100) : 0

  const goDo = (task) => {
    if (!isAuthenticated) {
      openLogin()
      return
    }
    const action = ACTION_BY_TRIGGER[task.triggerType]
    if (action?.to) navigate(action.to)
    else toast('请先完成对应操作，再回到这里领取奖励')
  }

  const renderTask = (task) => {
    const done = task.state === 'done'
    const isSign = task.triggerType === 'sign_in'
    const action = ACTION_BY_TRIGGER[task.triggerType]
    return (
      <div className="task-row" key={task.id}>
        <div className="task-text">
          <b>{task.title}</b>
          <small>
            {task.group}
            {task.progress ? ` · ${task.progress}` : ''}
            {task.vip ? ' · VIP 专属' : ''}
          </small>
        </div>
        <div className="task-reward">
          <b>+{fmt(task.reward)}</b>
          <small>{task.period}</small>
        </div>
        {done ? (
          <span className="task-done">已完成</span>
        ) : task.state === 'claim' ? (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => claim(task)}
            disabled={claimTask.isPending}
          >
            领取
          </button>
        ) : isSign ? (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={doSignIn}
            disabled={signIn.isPending}
          >
            {signIn.isPending ? '签到中…' : '签到'}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => goDo(task)}
            title={action ? `前往完成：${action.label}` : '前往完成'}
          >
            {action?.label || '去完成'}
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="page">
      <PageHeader title="任务中心" back="/profile">
        <PillTabs
          tabs={[
            { key: 'task', label: '任务' },
            { key: 'bounty', label: '赏金' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </PageHeader>

      {tab === 'bounty' ? (
        <div className="empty-state">
          <span className="empty-icon">
            <Sparkles size={26} strokeWidth={1.6} />
          </span>
          <p className="empty-title">暂无赏金任务</p>
          <p className="empty-desc">新的赏金任务会第一时间出现在这里。</p>
        </div>
      ) : (
        <>
          <section className="panel milestone">
            <div className="milestone-head">
              <div>
                <b className="milestone-title">今日任务进度</b>
                <p className="page-note">
                  每日任务按北京时间 0 点刷新 · 聊天 / 签到 / 收藏 / 发布角色都可推进真实任务进度
                </p>
              </div>
              <Flame size={20} className="milestone-flame" />
            </div>
            <div className="milestone-stat">
              <b>{doneDaily}</b>
              <span>/{dailyTasks.length || 0}</span>
              <small>
                {chatTask
                  ? `今日已聊 ${chatTask.current || 0} 条（目标 ${chatTask.target || 0} 条）`
                  : '完成每日任务即可领取金币奖励'}
              </small>
            </div>
            <div className="progress" aria-hidden="true">
              <i style={{ width: `${dailyPercent}%` }} />
            </div>
            <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/')}>
              去聊天
            </button>
          </section>

          {error ? (
            <div className="panel task-error" role="alert">
              <span>任务加载失败：{error.message || '网络异常'}</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => refetch?.()}>重试</button>
            </div>
          ) : null}

          <div className="section-head">
            <h2>每日任务</h2>
            <span className="section-count">
              {isLoading ? '…' : `${doneDaily} / ${dailyTasks.length}`}
            </span>
            <span className="section-reset">{formatReset(resetIn)}</span>
          </div>
          <section className="panel task-panel">
            {isLoading && !dailyTasks.length ? (
              <p className="task-empty">正在加载任务…</p>
            ) : activeDaily.length ? (
              activeDaily.map(renderTask)
            ) : (
              <p className="task-empty">今日每日任务已全部完成，明天 0 点后再来～</p>
            )}
          </section>

          <div className="section-head">
            <h2>新手任务</h2>
            <span className="section-count">
              {isLoading ? '…' : `${doneNewbie} / ${newbieTasks.length}`}
            </span>
            <span className="section-reset">完成一次即可 · 永久奖励</span>
          </div>
          <section className="panel task-panel">
            {isLoading && !newbieTasks.length ? (
              <p className="task-empty">正在加载任务…</p>
            ) : activeNewbie.length ? (
              activeNewbie.map(renderTask)
            ) : (
              <p className="task-empty">新手任务已经全部完成</p>
            )}
          </section>

          {completedTasks.length ? (
            <>
              <button
                type="button"
                className="panel claimed-row"
                onClick={() => setShowDone((v) => !v)}
                aria-expanded={showDone}
              >
                <span>已完成（{completedTasks.length}）</span>
                {showDone ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </button>
              {showDone ? (
                <section className="panel task-panel task-panel-done">
                  {completedTasks.map(renderTask)}
                </section>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </div>
  )
}
