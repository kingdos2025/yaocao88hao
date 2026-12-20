/**
 * 稀有度角标：斜体衬线 + 渐变文字，覆盖 R / SR / SSR 三种描边质感。
 */
export default function GradeBadge({ grade }) {
  return (
    <span className="grade-badge" data-grade={grade} aria-label={`稀有度 ${grade}`}>
      <span>{grade}</span>
    </span>
  )
}
