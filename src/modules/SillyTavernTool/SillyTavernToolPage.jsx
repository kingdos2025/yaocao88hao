import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from '../../components/kit'
import { adminApi } from '../../api/admin'
import { queryKeys } from '../../api/queryKeys'
import { adminSectionPath, navigate } from '../../router'
import ErrorBoundary from '../../app/ErrorBoundary'
import AdminShell from './layout/AdminShell'
import AuditPanel from './panels/AuditPanel'
import ChatManagerPanel from './panels/ChatManagerPanel'
import ChatDebuggerPanel from './panels/ChatDebuggerPanel'
import Dashboard from './panels/Dashboard'
import ImagePromptSettingPanel from './panels/ImagePromptSettingPanel'
import NotificationPanel from './panels/NotificationPanel'
import UserWalletPanel from './panels/UserWalletPanel'
import WorldBookEntriesPanel from './panels/WorldBookEntriesPanel'
import FileImportModal from './components/FileImportModal'
import PresetEditorModal from './components/PresetEditorModal'
import ResourcePanel from './components/ResourcePanel'
import { useAdminResources } from './hooks/useAdminResources'
import { useAdminCounts } from './hooks/useAdminCounts'
import { pagedAdminApi } from './apiPaged'
import { exportCharacterCard, exportPreset, exportWorldBook } from './io'
import { isSuperAdminUser } from './access'
import { OVERVIEW_KEY, RESOURCES, resourcesForSection } from './schema'

/** 侧栏计数覆盖的资源（与审计板块 key 对齐后为 audits） */
const COUNTED_RESOURCE_KEYS = [
  'providers',
  'connections',
  'image-models',
  'tts-models',
  'presets',
  'prompts',
  'characters',
  'worldbooks',
  'plugins',
  'tags',
  'tasks',
  'payments',
  'users',
  'audits',
  'chats',
  'billing-records',
]

/**
 * 管理工作台内容控制器（位于 AdminShell 内部）。
 *
 * 职责：
 * 1. 根据当前板块只加载所需资源（总览加载全部汇总，其余板块按依赖加载）；
 * 2. 把资源列表 / 查询状态分发给通用 ResourcePanel 或专属面板；
 * 3. 管理世界书条目、用户钱包、角色卡导入等二级页面与弹窗状态；
 * 4. 板块切换走路由（/admin/sillytavern-tool/:section），可直接收藏 / 分享。
 */
export default function SillyTavernToolPage({ user, section = OVERVIEW_KEY }) {
  const queryClient = useQueryClient()
  const [activeBook, setActiveBook] = useState(null)
  const [activeUser, setActiveUser] = useState(null)
  const [importKind, setImportKind] = useState(null)

  const resourceKeys = useMemo(() => resourcesForSection(section), [section])
  const { lists, states, keys, isFetching } = useAdminResources(resourceKeys, {
    enabled: Boolean(user),
  })
  const { counts, isFetching: countsFetching } = useAdminCounts(COUNTED_RESOURCE_KEYS, {
    enabled: Boolean(user),
  })

  const scrollContentTop = () => {
    window.requestAnimationFrame(() => {
      document.querySelector('.adm-content')?.scrollTo({ top: 0 })
    })
  }

  const handleNavigateSection = (target) => {
    if (!target || target === section) {
      scrollContentTop()
      return
    }
    navigate(adminSectionPath(target))
  }

  const handleExit = () => navigate('/')

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin.all })
    toast('数据已刷新')
  }

  const retryFailed = () => {
    Object.values(states).forEach((state) => {
      if (state?.error) state.refetch?.()
    })
  }

  /* ----------------------------- 文件导出 ----------------------------- */

  const handleExportCharacter = async (character) => {
    let linked = null
    if (character?.default_world_book_id) {
      try {
        let books = queryClient.getQueryData(queryKeys.admin.resource('worldbooks'))
        if (!Array.isArray(books)) books = await adminApi.list('worldbooks')
        const book = books.find((item) => String(item.id) === String(character.default_world_book_id))
        if (book) {
        const entries = await pagedAdminApi.worldBookEntriesAll(book.id)
          linked = { worldBook: book, entries }
        }
      } catch {
        linked = null
      }
    }
    const result = await exportCharacterCard(character, { ...(linked || {}), format: 'png' })
    toast(
      `已导出 ${result.filename}${result.embeddedBook ? '（含内嵌世界书）' : ''}`,
    )
  }

  const handleExportWorldBook = async (book) => {
    const entries = await pagedAdminApi.worldBookEntriesAll(book.id)
    const result = exportWorldBook(book, entries)
    toast(`已导出 ${result.filename}（${result.entries} 条条目）`)
  }

  const handleExportPreset = async (preset) => {
    const result = exportPreset(preset)
    toast(`已导出 ${result.filename}`)
  }

  let content = null

  if (section === OVERVIEW_KEY) {
    content = (
      <Dashboard
        lists={lists}
        counts={counts}
        states={states}
        user={user}
        onNavigate={handleNavigateSection}
        onRetry={retryFailed}
      />
    )
  } else if (section === 'audit') {
    content = <AuditPanel logs={lists.audits} queryState={states.audits} />
  } else if (section === 'chats') {
    content = <ChatManagerPanel canViewDebugger={isSuperAdminUser(user)} />
  } else if (section === 'debugger') {
    content = isSuperAdminUser(user) ? <ChatDebuggerPanel /> : null
  } else if (section === 'notifications') {
    content = <NotificationPanel users={lists.users} queryState={states.users} />
  } else if (section === 'image-prompt') {
    content = (
      <ImagePromptSettingPanel
        connections={lists.connections}
        queryState={states.connections}
      />
    )
  } else if (section === 'worldbooks') {
    content = activeBook ? (
      <WorldBookEntriesPanel
        book={activeBook}
        onBack={() => {
          setActiveBook(null)
          scrollContentTop()
        }}
      />
    ) : (
      <ResourcePanel
        resource={RESOURCES.worldbooks}
        items={lists.worldbooks}
        queryState={states.worldbooks}
        ctx={lists}
        currentUserId={user.id}
        onImport={() => setImportKind('worldbook')}
        onExport={handleExportWorldBook}
        onOpenEntries={(book) => {
          setActiveBook(book)
          scrollContentTop()
        }}
      />
    )
  } else if (section === 'users') {
    content = activeUser ? (
      <UserWalletPanel
        user={activeUser}
        users={lists.users}
        onBack={() => {
          setActiveUser(null)
          scrollContentTop()
        }}
      />
    ) : (
      <ResourcePanel
        resource={RESOURCES.users}
        items={lists.users}
        queryState={states.users}
        ctx={lists}
        currentUserId={user.id}
        onOpenWallet={(entry) => {
          setActiveUser(entry)
          scrollContentTop()
        }}
      />
    )
  } else if (RESOURCES[section]) {
    content = (
      <ResourcePanel
        resource={RESOURCES[section]}
        items={lists[section]}
        queryState={states[section]}
        ctx={lists}
        currentUserId={user.id}
        onImport={
          ['characters', 'worldbooks', 'presets'].includes(section)
            ? () => setImportKind(section === 'characters' ? 'character' : section === 'worldbooks' ? 'worldbook' : 'preset')
            : undefined
        }
        onExport={
          section === 'characters'
            ? handleExportCharacter
            : section === 'presets'
              ? handleExportPreset
              : section === 'worldbooks'
                ? handleExportWorldBook
                : undefined
        }
        customEditor={section === 'presets' ? PresetEditorModal : undefined}
      />
    )
  }

  return (
    <AdminShell
      section={section}
      counts={counts}
      user={user}
      isFetching={isFetching || countsFetching}
      onRefresh={refreshAll}
      onNavigate={handleNavigateSection}
      onExit={handleExit}
    >
      <ErrorBoundary resetKey={section} debug={import.meta.env.DEV}>
        {content}
      </ErrorBoundary>

      {importKind ? (
        <FileImportModal
          key={`import-${importKind}`}
          kind={importKind}
          onClose={() => setImportKind(null)}
        />
      ) : null}
    </AdminShell>
  )
}
