import MarkdownRender from 'markstream-react'
import 'markstream-react/index.css'

/**
 * 流式感知的 Markdown 渲染：markstream-react 支持不完整 Markdown 的
 * 中间态渲染（未闭合的列表/代码块/粗体等），配合 final 标记收尾。
 */
export default function StreamingMarkdown({ content, final = false, className = '' }) {
  return (
    <div className={`streaming-md ${className}`}>
      <MarkdownRender content={content} final={final} fade={false} />
    </div>
  )
}
