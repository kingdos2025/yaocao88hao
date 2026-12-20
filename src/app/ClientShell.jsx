import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Gift } from 'lucide-react'
import Sidebar from '../components/Sidebar'
import TopBar from '../components/TopBar'
import ExploreGrid from '../components/ExploreGrid'
import MobileTabBar from '../components/MobileTabBar'
import ChatView from '../components/ChatView'
import EmptyState from '../components/EmptyState'
import { AuthGate, openLogin } from '../components/LoginSheet'
import { useAuth } from '../api/AuthProvider'
import { useCharacter, useCharacters } from '../api/hooks'
import { emptyStates } from '../data'
import { usePersistentState } from '../hooks/usePersistentState'
import {
  navigate,
  matchRoute,
  useLocation,
  routeNavKey,
  ROUTE_META,
  isGuestRoute,
} from '../router'
import { SearchPage, ChatHistoryPage } from '../pages/search'
import {
  ProfilePage,
  MembershipPage,
  TasksPage,
  AmbassadorPage,
  SettingsPage,
  LeaderboardPage,
  AchievementsPage,
} from '../pages/account'
import { StudioPage } from '../pages/creator'
import StudioEditorPage from '../pages/StudioEditorPage'

const PAGE_COMPONENTS = {
  search: SearchPage,
  chatHistory: ChatHistoryPage,
  studio: StudioPage,
  studioEditor: StudioEditorPage,
  profile: ProfilePage,
  membership: MembershipPage,
  tasks: TasksPage,
  ambassador: AmbassadorPage,
  settings: SettingsPage,
  leaderboard: LeaderboardPage,
  achievements: AchievementsPage,
}

/**
 * 前台（客户端）布局壳：侧栏 + 顶栏 + 页面内容 + 移动端底部导航。
 * 管理工作台使用独立的管理壳（modules/SillyTavernTool），不会渲染这里的导航。
 */
export default function ClientShell({ route, onPendingTarget }) {
  const location = useLocation()
  const { isAuthenticated, user } = useAuth()
  const [tab, setTab] = useState('discover')
  const [scrolled, setScrolled] = useState(false)
  const [collapsed, setCollapsed] = usePersistentState('yc88.sidebar.collapsed', false)

  const scrollRef = useRef(null)
  const scrollTick = useRef(0)

  const navKey = routeNavKey[route.page] || ''
  const isExplore = route.page === 'explore'
  const chatId = route.page === 'chatRoom' ? route.param : null
  const isGuestAllowed = isGuestRoute(route)

  // 对话角色来自后端数据库（/api/v1/characters/:id）
  const charQuery = useCharacter(chatId)
  const chatChar = chatId != null ? charQuery.data : null
  const waitingChar =
    chatId != null && !chatChar && !charQuery.isError && charQuery.fetchStatus !== 'idle'
  // 顶栏「开始新对话」取后端第一个可用角色
  const { data: allChars } = useCharacters('discover', '')

  // 换页时回到顶部
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
    setScrolled(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    const meta = ROUTE_META[route.page]
    document.title = chatChar ? `${chatChar.title} · 药草88号` : meta?.title || '药草88号'
  }, [route.page, chatChar])

  // 滚动只在跨过阈值时更新一次 state，避免每帧重渲染
  const handleScroll = useCallback((event) => {
    const el = event.currentTarget
    if (scrollTick.current) return
    scrollTick.current = requestAnimationFrame(() => {
      scrollTick.current = 0
      const next = el.scrollTop > 6
      setScrolled((prev) => (prev === next ? prev : next))
    })
  }, [])

  const handleTabChange = useCallback((key) => {
    setTab(key)
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  /** 打开角色对话：未登录时先弹登录框，不直接跳转。 */
  const openChat = useCallback(
    (char) => {
      if (char?.id == null) return
      if (!isAuthenticated) {
        onPendingTarget?.(`/chat/${char.id}`)
        openLogin()
        return
      }
      navigate(`/chat/${char.id}`)
    },
    [isAuthenticated, onPendingTarget],
  )

  /** 侧栏 / 移动端导航：未登录访问受限页面时先弹登录框 */
  const handleNavigate = useCallback(
    (to) => {
      const path = String(to || '').split('?')[0]
      if (!isAuthenticated && !isGuestRoute(matchRoute(path))) {
        onPendingTarget?.(String(to || ''))
        openLogin()
        return
      }
      navigate(to)
    },
    [isAuthenticated, onPendingTarget],
  )

  // 键盘快捷键：Ctrl/Cmd+B 折叠侧栏，Ctrl/Cmd+K 去搜索页
  useEffect(() => {
    if (!isAuthenticated) return undefined
    const onKeyDown = (event) => {
      const meta = event.metaKey || event.ctrlKey
      if (meta && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        setCollapsed((value) => !value)
      }
      if (meta && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        navigate('/search')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setCollapsed, isAuthenticated])

  if (!isAuthenticated && !isGuestAllowed) return null

  const PageComponent = PAGE_COMPONENTS[route.page]

  let body = null
  if (route.page === 'chatRoom') {
    if (waitingChar) {
      body = <div className="chat-loading">正在打开对话…</div>
    } else if (!chatChar) {
      body = (
        <div className="page">
          <EmptyState
            nav={{
              title: '对话不存在',
              desc: '这个角色可能已下架，或者后端暂时无法访问。',
              icon: 'chat',
            }}
          />
          <div className="text-center">
            <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
              回到首页
            </button>
          </div>
        </div>
      )
    } else {
      body = <ChatView key={chatChar.id} char={chatChar} onBack={() => navigate('/chat')} />
    }
  } else if (isExplore) {
    body = (
      <div className="app-page">
        <ExploreGrid key={tab} tab={tab} query="" onOpen={openChat} />
      </div>
    )
  } else if (route.page === 'notFound') {
    body = (
      <div className="page">
        <EmptyState nav={emptyStates.home} />
      </div>
    )
  } else if (PageComponent) {
    body = <PageComponent />
  }

  return (
    <div className="app-shell" data-collapsed={collapsed ? 'true' : 'false'}>
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
        active={navKey}
        onSelect={(item) => handleNavigate(item.href)}
      />

      <div className="app-main">
        {route.page !== 'chatRoom' && isExplore && (
          <TopBar
            tab={tab}
            onTabChange={handleTabChange}
            onSearch={() => navigate('/search')}
            onDemo={() => openChat(allChars[0])}
            onWallet={() => handleNavigate('/profile/membership?from=explore_wallet')}
            scrolled={scrolled}
          />
        )}

        {route.page === 'chatRoom' ? (
          body
        ) : (
          <div className="app-scroll" ref={scrollRef} onScroll={handleScroll}>
            {body}
          </div>
        )}

        {route.page !== 'chatRoom' && isExplore && (
          <button
            type="button"
            className="fab"
            onClick={() => handleNavigate('/profile/tasks')}
            title="任务中心"
            aria-label="任务中心"
          >
            <Gift size={18} strokeWidth={1.9} />
          </button>
        )}

        {route.page !== 'chatRoom' &&
          route.page !== 'sttAdmin' &&
          route.page !== 'studioEditor' && (
            <MobileTabBar active={navKey} onSelect={(item) => handleNavigate(item.href)} />
          )}
      </div>
    </div>
  )
}
