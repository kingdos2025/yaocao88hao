import { ChevronLeft, ChevronRight } from 'lucide-react'

/** 管理台统一分页条（复用对话管理已有样式） */
export default function PaginationBar({
  page = 1,
  lastPage = 1,
  total = 0,
  perPage = 50,
  isFetching = false,
  onPageChange,
}) {
  const safeLast = Math.max(1, Number(lastPage) || 1)
  const safePage = Math.min(Math.max(1, Number(page) || 1), safeLast)
  return (
    <div className="stt-chat-pagination stt-pagination">
      <span>
        第 {safePage} / {safeLast} 页 · 共 {Number(total) || 0} 条
        {perPage ? ` · 每页 ${perPage} 条` : ''}
        {isFetching ? ' · 更新中…' : ''}
      </span>
      <div className="stt-chat-pagination-actions">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={safePage <= 1 || isFetching}
          onClick={() => onPageChange?.(safePage - 1)}
        >
          <ChevronLeft size={14} />
          上一页
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={safePage >= safeLast || isFetching}
          onClick={() => onPageChange?.(safePage + 1)}
        >
          下一页
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  )
}
