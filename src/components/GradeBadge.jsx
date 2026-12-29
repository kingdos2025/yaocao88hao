/**
 * 稀有度角标：斜体衬线 + 渐变文字，覆盖 无评级 / R / SR / SSR / UR 五种质感。
 */
export default function GradeBadge({ grade }) {
  return (
    <span className="grade-badge" data-grade={grade} aria-label={`稀有度 ${grade}`}>
      <span>{grade}</span>
    </span>
  )
}
