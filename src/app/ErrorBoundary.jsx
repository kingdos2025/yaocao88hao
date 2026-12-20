import { Component } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'

/**
 * 渲染错误边界：单个页面 / 管理板块出错时展示可恢复的兜底界面，
 * 而不是让整棵 React 树白屏。路由或板块切换（resetKey 变化）时自动复位。
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // 保留到控制台便于排查；生产环境可在此接入日志上报
    console.error('[ui] 页面渲染出错', error, info?.componentStack)
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null })
    }
  }

  handleReset = () => {
    if (this.props.onReset) this.props.onReset()
    this.setState({ error: null })
  }

  handleReload = () => {
    window.location.reload()
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="ui-error" role="alert">
        <span className="ui-error-icon" aria-hidden="true">
          <AlertTriangle size={26} />
        </span>
        <h1>页面出了点问题</h1>
        <p>
          界面渲染时发生异常，你的数据没有被修改。可以重试当前页面，或刷新后继续。
        </p>
        {this.props.debug ? (
          <code className="ui-error-detail">{error?.message || String(error)}</code>
        ) : null}
        <div className="ui-error-actions">
          <button type="button" className="btn btn-ghost" onClick={this.handleReset}>
            重试
          </button>
          <button type="button" className="btn btn-primary" onClick={this.handleReload}>
            <RefreshCw size={15} />
            刷新页面
          </button>
        </div>
      </div>
    )
  }
}
