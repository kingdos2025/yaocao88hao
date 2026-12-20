import { Drawer } from 'vaul'
import { Check, SlidersHorizontal } from 'lucide-react'

export const MODELS = [
  { id: 'next', name: '药草88号 Next', model: 'MiniMax-M3.1-Flash', desc: 'MiniMax-M3.1-Flash · 响应快，日常聊天' },
  { id: 'pro', name: '药草88号 Pro', model: 'MiniMax-M4', desc: 'MiniMax-M4 · 文笔与推理更强' },
  { id: 'classic', name: '药草88号 Classic', model: 'MiniMax-M2.7', desc: 'MiniMax-M2.7 · 经典风格' },
]

/**
 * 对话页「模型设定」抽屉 —— vaul（~5 kB，基于 Radix Dialog）
 * 支持手势下拉关闭；用于选择模型与调整发散度（随消息提交给后端，由后端透传给 MiniMax）。
 */
export default function ModelSheet({ open, onOpenChange, model, onModelChange, temperature, onTemperatureChange }) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-overlay" />
        <Drawer.Content className="sheet-content model-sheet" aria-describedby={undefined}>
          <div className="sheet-handle" />
          <Drawer.Title className="model-sheet-title">模型设定</Drawer.Title>

          <div className="model-list">
            {MODELS.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`model-item${model === item.id ? ' is-active' : ''}`}
                onClick={() => onModelChange(item.id)}
              >
                <span className="model-item-text">
                  <b>{item.name}</b>
                  <small>{item.desc}</small>
                </span>
                {model === item.id ? <Check size={18} /> : null}
              </button>
            ))}
          </div>

          <div className="model-temp">
            <label htmlFor="model-temp">
              <span>
                <SlidersHorizontal size={13} /> 发散度
              </span>
              <b>{temperature.toFixed(1)}</b>
            </label>
            <input
              id="model-temp"
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={temperature}
              onChange={(event) => onTemperatureChange(Number(event.target.value))}
            />
          </div>

          <button type="button" className="btn btn-primary btn-block" onClick={() => onOpenChange(false)}>
            完成
          </button>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
