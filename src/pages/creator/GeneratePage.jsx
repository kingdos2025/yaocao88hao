/* GeneratePage —— 由 CreatorPages.jsx 拆分，职责单一。 */
import { useEffect, useRef, useState } from 'react'
import { Send, Image as ImageIcon, History, Mic, Volume2, Loader2, Play, Pause } from 'lucide-react'
import { PageHeader, PillTabs, toast } from '../../components/kit'
import { useImageGenerations, useGenerateImage, useVoiceGenerations, useGenerateVoice, useMediaOptions } from '../../api/hooks'
import { API_URL } from '../../config'

const IMAGE_MODELS = [
  { id: 'image-01', label: 'image-01 · 标准' },
  { id: 'image-01-live', label: 'image-01-live · 手绘' },
]
const IMAGE_RATIOS = ['1:1', '2:3', '3:4', '16:9', '9:16', '4:3', '3:2', '21:9']
const TTS_MODELS = ['speech-2.8-hd', 'speech-2.8-turbo', 'speech-2.6-hd', 'speech-02-hd']
const TTS_VOICES = [
  { id: 'female-shaonv', name: '少女音' },
  { id: 'male-qn-qingse', name: '青涩青年' },
  { id: 'Chinese (Mandarin)_Unrestrained_Young_Man', name: '不羁青年' },
  { id: 'English_Trustworthy_Man', name: '英文男声' },
]

const formatWhen = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
}

export function GeneratePage() {
  const [tab, setTab] = useState('image')

  // —— AI 绘图 ——
  const [prompt, setPrompt] = useState('')
  const [modelIdx, setModelIdx] = useState(0)
  const [ratioIdx, setRatioIdx] = useState(0)
  const [optimizer, setOptimizer] = useState(true)
  const promptRef = useRef(null)
  const { data: images = [], isLoading: imagesLoading } = useImageGenerations()
  const generateImage = useGenerateImage()
  const { data: mediaOptions } = useMediaOptions()

  // —— 语音合成 ——
  const [voiceText, setVoiceText] = useState('')
  const [voiceIdx, setVoiceIdx] = useState(0)
  const [ttsIdx, setTtsIdx] = useState(0)
  const voiceRef = useRef(null)
  const { data: voices = [], isLoading: voicesLoading } = useVoiceGenerations()
  const generateVoice = useGenerateVoice()

  // —— 播放 ——
  const audioRef = useRef(null)
  const [playingId, setPlayingId] = useState(null)

  const imageModels = Array.isArray(mediaOptions?.image_models) && mediaOptions.image_models.length
    ? mediaOptions.image_models.map((id) => ({ id, label: id }))
    : IMAGE_MODELS
  const imageRatios = Array.isArray(mediaOptions?.aspect_ratios) && mediaOptions.aspect_ratios.length
    ? mediaOptions.aspect_ratios
    : IMAGE_RATIOS
  const ttsModels = Array.isArray(mediaOptions?.tts_models) && mediaOptions.tts_models.length
    ? mediaOptions.tts_models
    : TTS_MODELS
  const ttsVoices = Array.isArray(mediaOptions?.voices) && mediaOptions.voices.length
    ? mediaOptions.voices
    : TTS_VOICES

  useEffect(
    () => () => {
      audioRef.current?.pause()
    },
    [],
  )

  const model = imageModels[modelIdx % imageModels.length]
  const ratio = imageRatios[ratioIdx % imageRatios.length]
  const voice = ttsVoices[voiceIdx % ttsVoices.length]
  const ttsModel = ttsModels[ttsIdx % ttsModels.length]

  const resize = (el, max) => {
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, max)}px`
  }

  const submitImage = () => {
    const text = prompt.trim()
    if (!text || generateImage.isPending) return
    generateImage.mutate(
      { prompt: text, model: model.id, aspect_ratio: ratio, prompt_optimizer: optimizer, n: 1 },
      {
        onSuccess: () => {
          setPrompt('')
          if (promptRef.current) promptRef.current.style.height = 'auto'
          toast('图片已生成，已保存到生成记录')
        },
        onError: (err) => toast(err?.message || '图片生成失败，请稍后重试'),
      },
    )
  }

  const submitVoice = () => {
    const text = voiceText.trim()
    if (!text || generateVoice.isPending) return
    generateVoice.mutate(
      { text, voice_id: voice.id, model: ttsModel, speed: 1.0, volume: 1.0, pitch: 0, format: 'mp3' },
      {
        onSuccess: (res) => {
          setVoiceText('')
          if (voiceRef.current) voiceRef.current.style.height = 'auto'
          toast(`语音已生成（${res?.voice_name || voice.name}）`)
        },
        onError: (err) => toast(err?.message || '语音生成失败，请稍后重试'),
      },
    )
  }

  const togglePlay = (item) => {
    const url = item.file ? `${API_URL}/media/voices/${item.file}` : item.url
    if (!url) return
    if (!audioRef.current) {
      const audio = new Audio()
      audio.addEventListener('ended', () => setPlayingId(null))
      audioRef.current = audio
    }
    const audio = audioRef.current
    if (playingId === item.id) {
      audio.pause()
      setPlayingId(null)
      return
    }
    audio.src = url
    setPlayingId(item.id)
    audio.play().catch(() => {
      setPlayingId(null)
      toast('音频播放失败，请再试一次')
    })
  }

  const totalRecords = (images.length || 0) + (voices.length || 0)

  return (
    <div className="gen-page">
      <div className="gen-inner">
        <PageHeader
          title={tab === 'image' ? 'AI 绘图' : '语音合成'}
          back="/"
          right={
            <button
              type="button"
              className="icon-btn"
              aria-label="生成记录"
              onClick={() => toast(`已加载全部生成记录：${images.length} 张图片 · ${voices.length} 条语音`)}
            >
              <History size={18} />
            </button>
          }
        />

        <div className="center-row gen-tabs">
          <PillTabs
            tabs={[
              { key: 'image', label: 'AI 绘图' },
              { key: 'voice', label: '语音合成' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {tab === 'image' ? (
          <div className="gen-feed">
            <p className="page-note gen-note">
              MiniMax 图像模型生成（image-01 / image-01-live，{totalRecords} 条生成记录），每次生成约 20–35 秒，结果写入后端数据库。
            </p>

            {generateImage.isPending ? (
              <div className="gen-pending" role="status">
                <span className="gen-spinner" />
                正在作画，通常需要 20–35 秒，请不要关闭页面…
              </div>
            ) : null}

            {images.length === 0 && !imagesLoading && !generateImage.isPending ? (
              <div className="gen-empty">
                <span className="gen-empty-icon">
                  <ImageIcon size={28} strokeWidth={1.5} />
                </span>
                <p>暂无生成的图片</p>
                <p className="gen-empty-hint">在下方输入画面描述，开始你的第一张 AI 绘图</p>
              </div>
            ) : null}

            <div className="gen-grid">
              {images.map((item) => {
                const file = item.files?.[0]
                if (!file) return null
                return (
                  <figure className={`gen-item${item.status === 'failed' ? ' is-failed' : ''}`} key={item.id}>
                    <img
                      className="gen-item-img"
                      src={`${API_URL}/media/images/${file}`}
                      alt={item.prompt}
                      loading="lazy"
                      draggable="false"
                      style={{ aspectRatio: (item.aspect_ratio || '1:1').replace(':', ' / ') }}
                    />
                    <figcaption className="gen-item-prompt" title={item.prompt}>
                      {item.prompt}
                    </figcaption>
                    <small className="gen-item-meta">
                      {item.model} · {item.aspect_ratio} · {formatWhen(item.created_at)}
                      {item.latency_ms ? ` · ${(item.latency_ms / 1000).toFixed(1)}s` : ''}
                    </small>
                  </figure>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="gen-feed">
            <p className="page-note gen-note">
              MiniMax 语音合成（{ttsModels.join(' / ')}，{voices.length} 条记录），音频保存为真实 MP3，可直接播放。
            </p>

            {generateVoice.isPending ? (
              <div className="gen-pending" role="status">
                <span className="gen-spinner" />
                正在合成语音，通常需要 1–5 秒…
              </div>
            ) : null}

            {voices.length === 0 && !voicesLoading && !generateVoice.isPending ? (
              <div className="gen-empty">
                <span className="gen-empty-icon">
                  <Volume2 size={28} strokeWidth={1.5} />
                </span>
                <p>暂无生成的语音</p>
                <p className="gen-empty-hint">输入一段文字，选择音色，把它变成可以播放的语音</p>
              </div>
            ) : null}

            <div className="voice-list">
              {voices.map((item) => {
                const active = playingId === item.id
                return (
                  <div className={`panel voice-item${active ? ' is-playing' : ''}`} key={item.id}>
                    <button
                      type="button"
                      className="voice-play"
                      onClick={() => togglePlay(item)}
                      aria-label={active ? '暂停播放' : '播放语音'}
                    >
                      {active ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                    </button>
                    <div className="voice-body">
                      <p className="voice-text">{item.text}</p>
                      <small className="voice-meta">
                        {item.voice_name || item.voice_id} · {item.model}
                        {item.duration_ms ? ` · ${(item.duration_ms / 1000).toFixed(1)}s` : ''}
                        {item.file_size ? ` · ${Math.max(1, Math.round(item.file_size / 1024))} KB` : ''}
                        {item.created_at ? ` · ${formatWhen(item.created_at)}` : ''}
                      </small>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <div className="gen-composer">
        <div className="gen-composer-inner">
          {tab === 'image' ? (
            <>
              <div className="gen-input-row">
                <textarea
                  ref={promptRef}
                  value={prompt}
                  maxLength={1500}
                  disabled={generateImage.isPending}
                  onChange={(event) => {
                    setPrompt(event.target.value)
                    resize(event.target, 120)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault()
                      submitImage()
                    }
                  }}
                  rows={1}
                  placeholder="描述你想生成的画面，例如：月光下的白色咖啡馆，暖色灯光，日系动画质感…"
                  className="gen-textarea"
                  aria-label="绘图提示词"
                />
                <button
                  type="button"
                  className="gen-send"
                  onClick={submitImage}
                  aria-label="生成图片"
                  disabled={!prompt.trim() || generateImage.isPending}
                >
                  {generateImage.isPending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
                </button>
              </div>
              <div className="gen-chips">
                <button
                  type="button"
                  className="gen-chip"
                  onClick={() => setModelIdx((value) => (value + 1) % imageModels.length)}
                >
                  绘图模型 · <b>{model.label}</b>
                </button>
                <button
                  type="button"
                  className="gen-chip"
                  onClick={() => setRatioIdx((value) => (value + 1) % imageRatios.length)}
                >
                  画面比例 · <b>{ratio}</b>
                </button>
                <button
                  type="button"
                  className={`gen-chip${optimizer ? ' is-on' : ''}`}
                  onClick={() => setOptimizer((value) => !value)}
                  aria-pressed={optimizer}
                >
                  提示词优化 · <b>{optimizer ? '开' : '关'}</b>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="gen-input-row">
                <textarea
                  ref={voiceRef}
                  value={voiceText}
                  maxLength={2000}
                  disabled={generateVoice.isPending}
                  onChange={(event) => {
                    setVoiceText(event.target.value)
                    resize(event.target, 120)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault()
                      submitVoice()
                    }
                  }}
                  rows={1}
                  placeholder="输入要合成为语音的文字（最多 2000 字）…"
                  className="gen-textarea"
                  aria-label="语音合成文本"
                />
                <button
                  type="button"
                  className="gen-send"
                  onClick={submitVoice}
                  aria-label="生成语音"
                  disabled={!voiceText.trim() || generateVoice.isPending}
                >
                  {generateVoice.isPending ? <Loader2 size={17} className="animate-spin" /> : <Mic size={17} />}
                </button>
              </div>
              <div className="gen-chips">
                <button
                  type="button"
                  className="gen-chip"
                  onClick={() => setVoiceIdx((value) => (value + 1) % ttsVoices.length)}
                >
                  音色 · <b>{voice.name}</b>
                </button>
                <button
                  type="button"
                  className="gen-chip"
                  onClick={() => setTtsIdx((value) => (value + 1) % ttsModels.length)}
                >
                  语音模型 · <b>{ttsModel}</b>
                </button>
                <span className="gen-chip is-static">格式 · <b>MP3 · 32kHz</b></span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
