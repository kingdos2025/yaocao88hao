import MarkdownRender from 'markstream-react'
import 'markstream-react/index.css'

/**
 * 流式感知的 Markdown 渲染：markstream-react 支持不完整 Markdown 的
 * 中间态渲染（未闭合的列表/代码块/粗体等），配合 final 标记收尾。
 *
 * 对话气泡在 `.chat-body` 内滚动，markstream 默认会先画 40 个节点，
 * 其余节点先放成 `.node-placeholder` 灰条，并等 IntersectionObserver
 * 判定可见后再替换。嵌套滚动 + 楼层壁纸的 overflow:hidden 会让观察器
 * 一直不触发，正文后半段就停在那些空框上。聊天消息应一次渲染完整。
 */
export default function StreamingMarkdown({ content, final = false, className = '' }) {
  return (
    <div className={`streaming-md ${className}`}>
      <MarkdownRender
        content={content}
        final={final}
        fade={false}
        batchRendering={false}
        deferNodesUntilVisible={false}
        maxLiveNodes={0}
      />
    </div>
  )
}
