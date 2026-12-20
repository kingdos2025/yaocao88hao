import { useEffect, useMemo, useRef, useState } from 'react'
import { Drawer } from 'vaul'
import {
  AlertTriangle,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Mic,
  Play,
  Sparkles,
  Volume2,
  Wand2,
} from 'lucide-react'
import { navigate } from '../router'
import { API_URL, resolveApiAsset } from '../config'
import { useGenerateImage, useGenerateVoice } from '../api/hooks'
import { toast } from './kit'

const MAX_PROMPT = 1500
const MAX_VOICE_TEXT = 2000

/**
 * 对话内 AI 创作工具：生图（配图）/ 生语音（朗读或自定义文本）。
 * 使用后台「图片模型 / TTS 模型」连接与 /media/options 下发的可选模型、比例、音色。
 */
export default function ChatToolsSheet({ open, onOpenChange, defaultText = '', mediaOptions, voiceId, onVoiceChange }) {
  const [tab, setTab] = useState('image')
  const [prompt, setPrompt] = useState('')
  const [voiceText, setVoiceText] = useState('')
  const [imageModel, setImageModel] = useState('image-01')
  const [aspectRatio, setAspectRatio] = useState('1:1')
  const [optimizer, setOptimizer] = useState(true)
  const [ttsModel, setTtsModel] = useState('speech-2.8-hd')
  const [localVoice, setLocalVoice] = useState(voiceId || '')
  const [format, setFormat] = useState('mp3')
  const [speed, setSpeed] = useState(1)
  const [results, setResults] = useState([])
  const [voiceResult, setVoiceResult] = useState(null)
  const [error, setError] = useState('')
  const audioRef = useRef(null)
  const generateImage = useGenerateImage()
  const generateVoice = useGenerateVoice()

  const imageModels = useMemo(() => (Array.isArray(mediaOptions?.image_models) && mediaOptions.image_models.length ? mediaOptions.image_models : ['image-01', 'image-01-live']), [mediaOptions])
  const ratios = useMemo(() => (Array.isArray(mediaOptions?.aspect_ratios) && mediaOptions.aspect_ratios.length ? mediaOptions.aspect_ratios : ['1:1', '2:3', '3:4', '16:9', '9:16', '4:3']), [mediaOptions])
  const ttsModels = useMemo(() => (Array.isArray(mediaOptions?.tts_models) && mediaOptions.tts_models.length ? mediaOptions.tts_models : ['speech-2.8-hd']), [mediaOptions])
  const voices = Array.isArray(mediaOptions?.voices) && mediaOptions.voices.length ? mediaOptions.voices : [{ id: 'female-shaonv', name: '少女音', lang: 'zh-CN' }]
  const imageReady = Boolean(mediaOptions?.image_configured || mediaOptions?.configured)
  const voiceReady = Boolean(mediaOptions?.tts_configured || mediaOptions?.configured)

  useEffect(() => {
    if (!open) return
    // 用最近一条助手回复预填，便于直接“给这条回复配图 / 转成语音”
    const seed = String(defaultText || '').replace(/[*_`#>~-]/g, '').replace(/\s+/g, ' ').trim()
    setPrompt(seed.slice(0, MAX_PROMPT))
    setVoiceText(seed.slice(0, MAX_VOICE_TEXT))
    setError('')
    const preferredVoice = voiceId && voices.some((v) => v.id === voiceId) ? voiceId : voices[0].id
    setLocalVoice(preferredVoice)
    if (!imageModels.includes(imageModel)) setImageModel(imageModels[0])
    if (!ttsModels.includes(ttsModel)) setTtsModel(ttsModels[0])
    if (!ratios.includes(aspectRatio)) setAspectRatio(ratios[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultText])

  useEffect(() => {
    if (!voiceId) return
    if (voices.some((v) => v.id === voiceId)) setLocalVoice(voiceId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceId])

  useEffect(
    () => () => {
      audioRef.current?.pause()
    },
    [],
  )

  const submitImage = async () => {
    const text = prompt.trim()
    if (!text || generateImage.isPending) return
    setError('')
    try {
      const res = await generateImage.mutateAsync({
        prompt: text,
        model: imageModel,
        aspect_ratio: aspectRatio,
        prompt_optimizer: optimizer,
        n: 1,
      })
      setResults((prev) => [res, ...prev].slice(0, 8))
      toast('图片已生成，已保存到生成记录')
    } catch (err) {
      const message = err?.message || '图片生成失败，请稍后重试'
      setError(message)
      toast(message)
    }
  }

  const submitVoice = async () => {
    const text = voiceText.trim()
    if (!text || generateVoice.isPending) return
    setError('')
    try {
      const res = await generateVoice.mutateAsync({
        text,
        voice_id: localVoice,
        model: ttsModel,
        speed: Number(speed),
        volume: 1.0,
        pitch: 0,
        format,
      })
      setVoiceResult(res)
      onVoiceChange?.(localVoice)
      toast(`语音已生成（${res?.voice_name || localVoice}）`)
      const url = res?.file ? `${API_URL}/media/voices/${res.file}` : resolveApiAsset(res?.url)
      if (url && audioRef.current) {
        audioRef.current.src = url
        audioRef.current.play().catch(() => {})
      }
    } catch (err) {
      const message = err?.message || '语音生成失败，请稍后重试'
      setError(message)
      toast(message)
    }
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-overlay" />
        <Drawer.Content className="sheet-content chat-tools-sheet" aria-describedby={undefined}>
          <div className="sheet-handle" />
          <Drawer.Title className="model-sheet-title">AI 创作工具</Drawer.Title>

          <div className="ct-tabs" role="tablist" aria-label="AI 创作类型">
            <button type="button" role="tab" aria-selected={tab === 'image'} className={`ct-tab${tab === 'image' ? ' is-active' : ''}`} onClick={() => setTab('image')}>
              <ImageIcon size={15} /> 生成配图
            </button>
            <button type="button" role="tab" aria-selected={tab === 'voice'} className={`ct-tab${tab === 'voice' ? ' is-active' : ''}`} onClick={() => setTab('voice')}>
              <Volume2 size={15} /> 生成语音
            </button>
          </div>

          <div className="ct-body">
            {tab === 'image' ? (
              <>
                {!imageReady ? (
                  <div className="ct-alert"><AlertTriangle size={15} /><span>后台尚未配置可用的生图模型连接，请联系管理员在「模型管理 → 生图模型」中启用 MiniMax 连接。</span></div>
                ) : null}
                <label className="ct-field">
                  <span><Wand2 size={14} /> 画面描述</span>
                  <textarea
                    className="cs-textarea"
                    rows={4}
                    maxLength={MAX_PROMPT}
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    placeholder="描述你想生成的画面，默认使用最近一条角色回复作为提示词，可自由修改…"
                    disabled={generateImage.isPending}
                  />
                  <small>{prompt.length} / {MAX_PROMPT} · 通常需要 15–35 秒</small>
                </label>
                <div className="ct-options-grid">
                  <label className="ct-field">
                    <span>绘图模型</span>
                    <select className="select cs-select" value={imageModel} onChange={(e) => setImageModel(e.target.value)} disabled={generateImage.isPending}>
                      {imageModels.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                  <label className="ct-field">
                    <span>画面比例</span>
                    <select className="select cs-select" value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)} disabled={generateImage.isPending}>
                      {ratios.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </label>
                </div>
                <label className="ct-check">
                  <input type="checkbox" checked={optimizer} onChange={(e) => setOptimizer(e.target.checked)} disabled={generateImage.isPending} />
                  <span>开启提示词优化（模型自动润色画面描述）</span>
                </label>
                <button type="button" className="btn btn-primary btn-block ct-submit" onClick={submitImage} disabled={!prompt.trim() || generateImage.isPending || !imageReady}>
                  {generateImage.isPending ? <><Loader2 size={15} className="animate-spin" /> 正在作画，通常需要 15–35 秒…</> : <><Sparkles size={15} /> 生成图片</>}
                </button>
                {error && tab === 'image' ? <p className="ct-inline-error" role="alert">{error}</p> : null}
                {results.length ? (
                  <div className="ct-results">
                    {results.map((item) => {
                      const url = item?.files?.[0]
                        ? `${API_URL}/media/images/${item.files[0]}`
                        : resolveApiAsset(item?.urls?.[0] || item?.url || '')
                      return (
                        <figure className="ct-result-image" key={item.id || url}>
                          {url ? <img src={url} alt={item.prompt || 'AI 生成图片'} loading="lazy" style={{ aspectRatio: (item.aspect_ratio || '1:1').replace(':', ' / ') }} /> : null}
                          <figcaption>
                            <span>{item.model} · {item.aspect_ratio}</span>
                            <small>{item.prompt}</small>
                          </figcaption>
                        </figure>
                      )
                    })}
                  </div>
                ) : (
                  <div className="ct-empty"><ImageIcon size={24} /><span>生成结果会显示在这里，并同步保存到 AI 绘图记录。</span></div>
                )}
              </>
            ) : (
              <>
                {!voiceReady ? (
                  <div className="ct-alert"><AlertTriangle size={15} /><span>后台尚未配置可用的 TTS 模型连接，请联系管理员在「模型管理 → TTS 模型」中启用 MiniMax 连接。</span></div>
                ) : null}
                <label className="ct-field">
                  <span><Mic size={14} /> 朗读文本</span>
                  <textarea
                    className="cs-textarea"
                    rows={4}
                    maxLength={MAX_VOICE_TEXT}
                    value={voiceText}
                    onChange={(event) => setVoiceText(event.target.value)}
                    placeholder="输入要合成语音的文字（最多 2000 字），默认使用最近一条角色回复…"
                    disabled={generateVoice.isPending}
                  />
                  <small>{voiceText.length} / {MAX_VOICE_TEXT} · 通常需要 1–5 秒</small>
                </label>
                <div className="ct-options-grid">
                  <label className="ct-field">
                    <span>音色</span>
                    <select className="select cs-select" value={localVoice} onChange={(e) => setLocalVoice(e.target.value)} disabled={generateVoice.isPending}>
                      {voices.map((v) => <option key={v.id} value={v.id}>{v.name}{v.lang ? ` · ${v.lang}` : ''}</option>)}
                    </select>
                  </label>
                  <label className="ct-field">
                    <span>语音模型</span>
                    <select className="select cs-select" value={ttsModel} onChange={(e) => setTtsModel(e.target.value)} disabled={generateVoice.isPending}>
                      {ttsModels.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                  <label className="ct-field">
                    <span>语速 <b>{Number(speed).toFixed(2)}x</b></span>
                    <input type="range" min="0.5" max="2" step="0.05" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} disabled={generateVoice.isPending} />
                  </label>
                  <label className="ct-field">
                    <span>音频格式</span>
                    <select className="select cs-select" value={format} onChange={(e) => setFormat(e.target.value)} disabled={generateVoice.isPending}>
                      {(mediaOptions?.formats || ['mp3', 'wav', 'flac']).map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}
                    </select>
                  </label>
                </div>
                <button type="button" className="btn btn-primary btn-block ct-submit" onClick={submitVoice} disabled={!voiceText.trim() || generateVoice.isPending || !voiceReady}>
                  {generateVoice.isPending ? <><Loader2 size={15} className="animate-spin" /> 正在合成语音…</> : <><Volume2 size={15} /> 生成语音</>}
                </button>
                {error && tab === 'voice' ? <p className="ct-inline-error" role="alert">{error}</p> : null}
                {voiceResult ? (
                  <div className="ct-voice-result">
                    <div className="ct-voice-head">
                      <b>{voiceResult.voice_name || '已生成语音'}</b>
                      <small>{voiceResult.model} · {voiceResult.format}{voiceResult.duration_ms ? ` · ${(voiceResult.duration_ms / 1000).toFixed(1)}s` : ''}</small>
                    </div>
                    <audio
                      ref={audioRef}
                      controls
                      src={voiceResult.file ? `${API_URL}/media/voices/${voiceResult.file}` : resolveApiAsset(voiceResult.url)}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        const url = voiceResult.file ? `${API_URL}/media/voices/${voiceResult.file}` : resolveApiAsset(voiceResult.url)
                        if (audioRef.current && url) { audioRef.current.src = url; audioRef.current.play().catch(() => {}) }
                      }}
                    >
                      <Play size={14} /> 播放 / 重播
                    </button>
                    <p className="ct-voice-text">{voiceResult.text}</p>
                  </div>
                ) : (
                  <div className="ct-empty"><Volume2 size={24} /><span>生成后可在这里直接试听，并同步保存到语音合成记录。</span></div>
                )}
              </>
            )}

            <button
              type="button"
              className="ct-open-studio"
              onClick={() => { onOpenChange?.(false); navigate('/generate') }}
            >
              打开完整 AI 绘图 / 语音工作室 <ExternalLink size={13} />
            </button>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
