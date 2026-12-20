import { ChevronRight, ExternalLink, Menu, RefreshCw, ShieldCheck } from 'lucide-react'
import { ADMIN_SECTION_MAP, OVERVIEW_KEY } from '../schema'

/** 管理工作台顶栏：移动端菜单开关 + 面包屑 + 刷新 / 返回前台 */
export default function AdminTopbar({ section, isFetching, onRefresh, onOpenDrawer, onExit }) {
  const meta = ADMIN_SECTION_MAP[section]
  const isOverview = section === OVERVIEW_KEY

  return (
    <header className="adm-topbar">
      <div className="adm-topbar-left">
        <button
          type="button"
          className="adm-menu-btn"
          onClick={onOpenDrawer}
          aria-label="打开工作台菜单"
          title="打开工作台菜单"
        >
          <Menu size={18} />
        </button>
        <nav className="adm-breadcrumb" aria-label="面包屑导航">
          <span className="adm-crumb">工作台</span>
          {!isOverview && meta ? (
            <>
              <ChevronRight size={13} className="adm-crumb-sep" aria-hidden="true" />
              <span className="adm-crumb adm-crumb-group">{meta.groupLabel}</span>
            </>
          ) : null}
          <ChevronRight size={13} className="adm-crumb-sep" aria-hidden="true" />
          <span className="adm-crumb is-current" aria-current="page">
            {meta?.label || '未知板块'}
          </span>
        </nav>
      </div>

      <div className="adm-topbar-right">
        <span className="adm-admin-pill">
          <ShieldCheck size={13} />
          仅管理员
        </span>
        <button
          type="button"
          className="adm-topbar-btn"
          onClick={onExit}
          title="返回前台站点"
        >
          <ExternalLink size={14} />
          <span className="adm-topbar-btn-text">返回前台</span>
        </button>
        <button
          type="button"
          className="adm-topbar-btn is-primary"
          onClick={onRefresh}
          disabled={isFetching}
          title="刷新管理台数据"
        >
          <RefreshCw size={14} className={isFetching ? 'stt-spin' : ''} />
          <span className="adm-topbar-btn-text">{isFetching ? '刷新中…' : '刷新数据'}</span>
        </button>
      </div>
    </header>
  )
}
