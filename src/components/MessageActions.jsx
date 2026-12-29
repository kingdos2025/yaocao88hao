import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Copy,
  Image as ImageIcon,
  Languages,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
  ZoomIn,
} from 'lucide-react'
import { resolveApiAsset } from '../config'
import { useMessageCreation } from '../api/hooks'
import { toast } from './kit'
import ImagePreviewModal from './ImagePreviewModal'
import ImagePromptModal from './ImagePromptModal'
import CreativeStudio from './CreativeStudio'

const TARGET_LANGUAGES = [
  { value: '', label: '自动识别' },
  { value: 'zh-CN', label: '简体中文' },
  { value: 'zh-TW', label: '繁體中文' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
  { value: 'ko', label: '한국어' },
]

const latestCompleted = (creations, type) =>
  [...(Array.isArray(creations) ? creations : [])]
    .filter((item) => item.type === type && item.status === 'completed')
    .sort((a, b) => Number(a.id) - Number(b.id))
    .pop() || null

const fallbackCopy = (text) => {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.left = '-9999px'
  area.style.top = '0'
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(area)
  if (!ok) throw new Error('复制失败')
}

const copyText = async (text) => {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // 非安全上下文 / 权限被拒时，回退到 selection 复制
    }
  }
  fallbackCopy(text)
}

/**
 * 针对单条角色回复的 AI 操作栏与内联结果：
 * 复制（本地）、翻译、生成图片、生成语音。
 * 所有生成结果都挂在当前消息下，刷新页面后通过 message.creations 恢复。
 */
export default function MessageActions({
  sessionId,
  message,
  mediaOptions,
  defaultVoiceId = 'female-shaonv',
  onVoiceChange,
  imageModel = '',
  ttsModel = '',
  characterId = null,
  characterName = '',
  autoGenerate = null,
}) {
  const creationMutation = useMessageCreation(sessionId)
  const [pending, setPending] = useState({})
  const [errors, setErrors] = useState({})
  const [dismissed, setDismissed] = useState({})
  const [copied, setCopied] = useState(false)
  const [targetLang, setTargetLang] = useState('')
  const [playTick, setPlayTick] = useState(0)
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false)
  const [creativeOpen, setCreativeOpen] = useState(false)
  const [imagePromptOpen, setImagePromptOpen] = useState(false)
  const [imagePromptSeed, setImagePromptSeed] = useState(null)
  const [imagePromptExpanded, setImagePromptExpanded] = useState(false)
  const inFlight = useRef({})
  const autoTriggeredRef = useRef('')
  const audioRef = useRef(null)
  const autoPlayRef = useRef(false)
  const copiedTimer = useRef(null)

  const creations = Array.isArray(message.creations) ? message.creations : []
  const translation = latestCompleted(creations, 'translation')
  const image = latestCompleted(creations, 'image')
  const voice = latestCompleted(creations, 'voice')

  // 不同服务商的音色不通用：按当前选中的 TTS 模型读取对应服务商的音色列表。
  // 后端仍返回扁平的 voices 作为旧版兼容回退。
  const ttsModels = Array.isArray(mediaOptions?.tts_models) ? mediaOptions.tts_models : []
  const activeTtsModel = ttsModel && ttsModels.includes(ttsModel) ? ttsModel : (ttsModels[0] || '')
  const voicesByModel = mediaOptions?.voices_by_model
  const voices = activeTtsModel && Array.isArray(voicesByModel?.[activeTtsModel])
    ? voicesByModel[activeTtsModel]
    : (Array.isArray(mediaOptions?.voices) ? mediaOptions.voices : [])
  const pickVoice = () => {
    if (defaultVoiceId && voices.some((item) => item.id === defaultVoiceId)) {
      return defaultVoiceId
    }
    return voices[0]?.id || ''
  }

  const imageUrl = image
    ? resolveApiAsset(
        image.result?.urls?.[0] ||
          (image.result?.files?.[0] ? `/api/v1/media/images/${image.result.files[0]}` : '') ||
          image.result?.url ||
          '',
      )
    : ''
  const imagePrompt = image?.params?.prompt || image?.result?.prompt || ''
  const imageNegativePrompt =
    image?.params?.negative_prompt || image?.result?.negative_prompt || ''
  const voiceUrl = voice
    ? resolveApiAsset(
        voice.result?.url ||
          (voice.result?.file ? `/api/v1/media/voices/${voice.result.file}` : ''),
      )
    : ''

  const showTranslation = !dismissed.translation && Boolean(translation || pending.translation || errors.translation)
  const showImage = !dismissed.image && Boolean(image || pending.image || errors.image)
  const showVoice = !dismissed.voice && Boolean(voice || pending.voice || errors.voice)

  useEffect(() => {
    if (!playTick || !autoPlayRef.current) return
    autoPlayRef.current = false
    const audio = audioRef.current
    if (!audio) return
    try {
      const playback = audio.play()
      if (playback?.catch) {
        playback.catch(() => toast('语音已生成，浏览器阻止了自动朗读，请点击播放'))
      }
    } catch {
      toast('语音已生成，请点击播放开始朗读')
    }
  }, [playTick])

  useEffect(
    () => () => {
      audioRef.current?.pause()
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
    },
    [],
  )

  // 重新生成后恢复折叠，避免旧提示词的展开状态沿用
  useEffect(() => {
    setImagePromptExpanded(false)
  }, [image?.id])

  const run = async (type, payload = {}) => {
    if (inFlight.current[type]) return null
    inFlight.current[type] = true
    setPending((prev) => ({ ...prev, [type]: true }))
    setErrors((prev) => ({ ...prev, [type]: '' }))
    setDismissed((prev) => ({ ...prev, [type]: false }))
    try {
      return await creationMutation.mutateAsync({
        messageId: message.id,
        type,
        payload,
      })
    } catch (err) {
      const text = err?.message || '操作失败，请稍后重试'
      setErrors((prev) => ({ ...prev, [type]: text }))
      toast(text)
      return null
    } finally {
      inFlight.current[type] = false
      setPending((prev) => ({ ...prev, [type]: false }))
    }
  }

  // 对话后自动生成：只对刚完成的助手回复触发一次；由当前消息的生成流程负责 pending / 错误 / 结果缓存
  useEffect(() => {
    if (!autoGenerate) return
    const key = `${message.id}:${autoGenerate.image ? '1' : '0'}:${autoGenerate.voice ? '1' : '0'}:${autoGenerate.imageModel || ''}:${autoGenerate.ttsModel || ''}`
    if (autoTriggeredRef.current === key) return
    autoTriggeredRef.current = key
    if (autoGenerate.image && !image && !inFlight.current.image) {
      void run('image', { model: autoGenerate.imageModel || imageModel || undefined })
    }
    if (autoGenerate.voice && !voice && !inFlight.current.voice) {
      // 对话后自动生成语音：生成完成即自动播放 / 朗读，用户手动暂停后不会再次自动播放
      autoPlayRef.current = true
      void run('voice', {
        voice_id: pickVoice(),
        model: autoGenerate.ttsModel || activeTtsModel || undefined,
        format: 'mp3',
      }).then((created) => {
        if (created) setPlayTick((value) => value + 1)
        else autoPlayRef.current = false
      })
    }
    // 仅在自动生成目标或消息切换时检查；run/image/voice 等随渲染变化不应重复触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGenerate, message.id])

  const closePanel = (type) => {
    if (type === 'voice') audioRef.current?.pause()
    if (type === 'image') setImagePreviewOpen(false)
    setDismissed((prev) => ({ ...prev, [type]: true }))
  }

  const handleCopy = async () => {
    try {
      await copyText(String(message.content || ''))
      setCopied(true)
      toast('已复制这条回复')
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
      copiedTimer.current = setTimeout(() => setCopied(false), 1600)
    } catch (err) {
      toast(err?.message || '复制失败，请稍后重试')
    }
  }

  const handleTranslate = async () => {
    if (pending.translation) return
    if (translation) {
      setDismissed((prev) => ({ ...prev, translation: false }))
      return
    }
    const created = await run('translation', { target_lang: targetLang || null })
    if (created?.params?.target_lang) setTargetLang(created.params.target_lang)
  }

  const handleLanguageChange = async (event) => {
    const next = event.target.value
    setTargetLang(next)
    const created = await run('translation', { target_lang: next || null })
    if (created?.params?.target_lang) setTargetLang(created.params.target_lang)
  }

  const handleRetranslate = async () => {
    const target = targetLang || translation?.params?.target_lang || ''
    const created = await run('translation', { target_lang: target || null, refresh: true })
    if (created?.params?.target_lang) setTargetLang(created.params.target_lang)
  }

  /**
   * 生成图片：首张图直接请求后端静默编译提示词并出图（不打断用户）；
   * 已有配图时按钮只负责展开 / 定位结果面板。
   */
  const handleImage = async () => {
    if (pending.image) return
    if (image) {
      setDismissed((prev) => ({ ...prev, image: false }))
      return
    }
    setDismissed((prev) => ({ ...prev, image: false }))
    await run('image', { model: imageModel || undefined })
  }

  /**
   * 重新生成：沿用这张配图的提示词 / 画幅，模型优先使用当前对话选中的 imageModel，
   * 不再把旧结果里的模型当默认；想改参数请用旁边的「编辑参数」。
   */
  const handleRegenerateImage = async () => {
    if (pending.image) return
    await run('image', {
      model: imageModel || image?.model || undefined,
      aspect_ratio: image?.params?.aspect_ratio || image?.result?.aspect_ratio || '1:1',
      prompt: imagePrompt || undefined,
      negative_prompt: imageNegativePrompt || undefined,
      prompt_compiled: Boolean(image?.params?.compiled ?? image?.result?.compiled),
      prompt_optimizer: image?.params?.prompt_optimizer ?? false,
      style: image?.params?.style || 'auto',
      n: 1,
    })
  }

  /** 编辑参数：生成完成后打开参数编辑弹窗，改提示词 / 画幅 / 画风后再重新生成 */
  const handleEditImageParams = () => {
    if (pending.image) return
    setErrors((prev) => ({ ...prev, image: '' }))
    setImagePromptSeed({
      prompt: imagePrompt,
      negative: imageNegativePrompt,
      aspect: image?.params?.aspect_ratio || image?.result?.aspect_ratio || '1:1',
      style: image?.params?.style || 'auto',
      compiled: Boolean(image?.params?.compiled ?? image?.result?.compiled),
      model: imageModel || image?.model || '',
    })
    setImagePromptOpen(true)
  }

  const handleVoice = async () => {
    if (pending.voice) return
    setDismissed((prev) => ({ ...prev, voice: false }))
    if (voice) {
      const audio = audioRef.current
      if (audio && !dismissed.voice) {
        if (audio.paused) audio.play().catch(() => {})
        else audio.pause()
        return
      }
      autoPlayRef.current = true
      setPlayTick((value) => value + 1)
      return
    }
    autoPlayRef.current = true
    const created = await run('voice', { voice_id: pickVoice(), model: activeTtsModel || undefined, format: 'mp3' })
    if (created) setPlayTick((value) => value + 1)
    else autoPlayRef.current = false
  }

  const handleRegenerateVoice = async (voiceIdOverride) => {
    if (pending.voice) return
    const voiceId = voiceIdOverride || voice?.result?.voice_id || pickVoice()
    const params = voice?.params || {}
    autoPlayRef.current = true
    const created = await run('voice', {
      voice_id: voiceId,
      model: activeTtsModel || voice?.model || undefined,
      format: params.format || voice?.result?.format || 'mp3',
      speed: params.speed ?? 1,
      volume: params.volume ?? 1,
      pitch: params.pitch ?? 0,
      refresh: true,
    })
    if (created) {
      if (voiceIdOverride) onVoiceChange?.(voiceId)
      setPlayTick((value) => value + 1)
    } else {
      autoPlayRef.current = false
    }
  }

  const handleAudioPlay = (event) => {
    document.querySelectorAll('audio.msg-voice-audio').forEach((other) => {
      if (other !== event.currentTarget && !other.paused) other.pause()
    })
  }

  return (
    <div className="msg-action-bar">
      <div className="msg-actions" role="group" aria-label="角色回复操作">
        <button
          type="button"
          className={`msg-action-btn${copied ? ' is-active' : ''}`}
          onClick={handleCopy}
          title="复制这条回复的原文"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          <span>{copied ? '已复制' : '复制'}</span>
        </button>
        <button
          type="button"
          className={`msg-action-btn${showTranslation ? ' is-active' : ''}`}
          onClick={handleTranslate}
          disabled={Boolean(pending.translation)}
          aria-pressed={showTranslation}
          title="把这条角色回复翻译成其他语言"
        >
          {pending.translation ? <Loader2 size={13} className="is-spin" /> : <Languages size={13} />}
          <span>翻译</span>
        </button>
        <button
          type="button"
          className={`msg-action-btn${showImage ? ' is-active' : ''}`}
          onClick={handleImage}
          disabled={Boolean(pending.image)}
          aria-pressed={showImage}
          title="根据这条角色回复生成配图"
        >
          {pending.image ? <Loader2 size={13} className="is-spin" /> : <ImageIcon size={13} />}
          <span>生成图片</span>
        </button>
        <button
          type="button"
          className={`msg-action-btn${showVoice ? ' is-active' : ''}`}
          onClick={handleVoice}
          disabled={Boolean(pending.voice)}
          aria-pressed={showVoice}
          title="把这条角色回复转成语音"
        >
          {pending.voice ? <Loader2 size={13} className="is-spin" /> : <Volume2 size={13} />}
          <span>生成语音</span>
        </button>
        <button
          type="button"
          className="msg-action-btn"
          onClick={() => setCreativeOpen(true)}
          title="AI 分镜、AI 漫画、角色配音与服装库"
        >
          <Sparkles size={13} />
          <span>AI 创作</span>
        </button>
      </div>

      {showTranslation ? (
        <section className="msg-creation is-translation" aria-label="回复翻译">
          <header className="msg-creation-head">
            <span className="msg-creation-title">
              <Languages size={14} />
              翻译
              {translation?.result?.target_label ? <em>{translation.result.target_label}</em> : null}
            </span>
            <div className="msg-creation-tools">
              {translation ? (
                <button
                  type="button"
                  className="msg-mini-btn"
                  onClick={handleRetranslate}
                  disabled={Boolean(pending.translation)}
                  title="重新翻译这条回复"
                >
                  <RefreshCw size={12} className={pending.translation ? 'is-spin' : ''} />
                  重新翻译
                </button>
              ) : null}
              <button
                type="button"
                className="msg-mini-icon"
                onClick={() => closePanel('translation')}
                aria-label="收起翻译"
              >
                <X size={14} />
              </button>
            </div>
          </header>
          {pending.translation ? (
            <div className="msg-creation-loading">
              <Loader2 size={14} className="is-spin" /> 正在翻译这条回复…
            </div>
          ) : null}
          {translation ? (
            <>
              <p className="msg-creation-text">{translation.result?.text || ''}</p>
              <footer className="msg-creation-foot">
                <label className="msg-inline-field">
                  目标语言
                  <select
                    value={targetLang || translation.params?.target_lang || ''}
                    onChange={handleLanguageChange}
                    disabled={Boolean(pending.translation)}
                  >
                    {TARGET_LANGUAGES.map((item) => (
                      <option key={item.value || 'auto'} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="msg-creation-meta">
                  {translation.model || 'AI 翻译'}
                  {translation.latencyMs ? ` · ${(translation.latencyMs / 1000).toFixed(1)}s` : ''}
                </span>
              </footer>
            </>
          ) : null}
          {errors.translation && !pending.translation ? (
            <p className="msg-creation-error" role="alert">{errors.translation}</p>
          ) : null}
        </section>
      ) : null}

      {showImage ? (
        <section className="msg-creation is-image" aria-label="回复配图">
          <header className="msg-creation-head">
            <span className="msg-creation-title">
              <ImageIcon size={14} />
              生成图片
              {image?.model ? <em>{image.model}</em> : null}
            </span>
            <div className="msg-creation-tools">
              {image ? (
                <>
                  <button
                    type="button"
                    className="msg-mini-btn"
                    onClick={handleEditImageParams}
                    disabled={Boolean(pending.image)}
                    title="编辑提示词、画幅比例后重新生成"
                  >
                    <SlidersHorizontal size={12} />
                    编辑参数
                  </button>
                  <button
                    type="button"
                    className="msg-mini-btn"
                    onClick={handleRegenerateImage}
                    disabled={Boolean(pending.image)}
                    title="按当前参数重新生成一张"
                  >
                    <RefreshCw size={12} className={pending.image ? 'is-spin' : ''} />
                    重新生成
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className="msg-mini-icon"
                onClick={() => closePanel('image')}
                aria-label="收起图片"
              >
                <X size={14} />
              </button>
            </div>
          </header>
          {pending.image ? (
            <div className="msg-creation-loading">
              <Loader2 size={14} className="is-spin" /> 正在生成图片，通常需要 15–45 秒…
            </div>
          ) : null}
          {image && imageUrl ? (
            <figure className="msg-creation-image">
              <button
                type="button"
                className="msg-creation-image-btn"
                onClick={() => setImagePreviewOpen(true)}
                aria-label="放大预览生成图片"
                title="点击放大预览"
              >
                <img
                  src={imageUrl}
                  alt="根据这条角色回复生成的配图"
                  loading="lazy"
                  style={{ aspectRatio: String(image.result?.aspect_ratio || image.params?.aspect_ratio || '1:1').replace(':', ' / ') }}
                />
                <span className="msg-image-zoom-hint">
                  <ZoomIn size={12} /> 放大预览
                </span>
              </button>
              <figcaption>
                <span>{image.model} · {image.result?.aspect_ratio || image.params?.aspect_ratio || '1:1'}</span>
                {imagePrompt ? (
                  <>
                    <p
                      className={`msg-image-prompt${imagePromptExpanded ? ' is-expanded' : ''}`}
                    >
                      {imagePrompt}
                    </p>
                    {imagePrompt.length > 90 || imageNegativePrompt ? (
                      <button
                        type="button"
                        className="msg-prompt-toggle"
                        aria-expanded={imagePromptExpanded}
                        onClick={() => setImagePromptExpanded((value) => !value)}
                      >
                        {imagePromptExpanded ? '收起提示词' : '展开完整提示词'}
                        <ChevronDown
                          size={12}
                          className={imagePromptExpanded ? 'is-open' : ''}
                        />
                      </button>
                    ) : null}
                    {imagePromptExpanded && imageNegativePrompt ? (
                      <p className="msg-image-negative">
                        <b>负面提示词</b>
                        {imageNegativePrompt}
                      </p>
                    ) : null}
                  </>
                ) : null}
              </figcaption>
            </figure>
          ) : null}
          {errors.image && !pending.image ? (
            <p className="msg-creation-error" role="alert">{errors.image}</p>
          ) : null}
        </section>
      ) : null}

      {showVoice ? (
        <section className="msg-creation is-voice" aria-label="回复语音">
          <header className="msg-creation-head">
            <span className="msg-creation-title">
              <Volume2 size={14} />
              生成语音
              {voice?.result?.voice_name ? <em>{voice.result.voice_name}</em> : null}
            </span>
            <div className="msg-creation-tools">
              {voice ? (
                <button
                  type="button"
                  className="msg-mini-btn"
                  onClick={() => handleRegenerateVoice()}
                  disabled={Boolean(pending.voice)}
                  title="重新合成这条语音"
                >
                  <RefreshCw size={12} className={pending.voice ? 'is-spin' : ''} />
                  重新合成
                </button>
              ) : null}
              <button
                type="button"
                className="msg-mini-icon"
                onClick={() => closePanel('voice')}
                aria-label="收起语音"
              >
                <X size={14} />
              </button>
            </div>
          </header>
          {pending.voice ? (
            <div className="msg-creation-loading">
              <Loader2 size={14} className="is-spin" /> 正在合成语音…
            </div>
          ) : null}
          {voice && voiceUrl ? (
            <>
              <audio
                ref={audioRef}
                className="msg-voice-audio"
                controls
                preload="metadata"
                src={voiceUrl}
                onPlay={handleAudioPlay}
              />
              <footer className="msg-creation-foot">
                {voices.length ? (
                  <label className="msg-inline-field">
                    音色
                    <select
                      value={voice.result?.voice_id || pickVoice()}
                      onChange={(event) => {
                        const next = event.target.value
                        onVoiceChange?.(next)
                        handleRegenerateVoice(next)
                      }}
                      disabled={Boolean(pending.voice)}
                    >
                      {voices.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}{item.lang ? ` · ${item.lang}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <span className="msg-creation-meta">
                  {voice.model || 'TTS'}
                  {voice.result?.duration_ms
                    ? ` · ${(voice.result.duration_ms / 1000).toFixed(1)}s`
                    : ''}
                </span>
              </footer>
            </>
          ) : null}
          {errors.voice && !pending.voice ? (
            <p className="msg-creation-error" role="alert">{errors.voice}</p>
          ) : null}
        </section>
      ) : null}

      <ImagePreviewModal
        open={imagePreviewOpen && Boolean(image && imageUrl)}
        src={imageUrl}
        alt="根据这条角色回复生成的配图"
        title="生成图片"
        meta={`${image?.model || 'AI 绘图'} · ${image?.result?.aspect_ratio || image?.params?.aspect_ratio || '1:1'}`}
        caption={
          imagePrompt
            ? `正向提示词：${imagePrompt}${imageNegativePrompt ? `\n负面提示词：${imageNegativePrompt}` : ''}`
            : '根据这条角色回复生成的配图'
        }
        onClose={() => setImagePreviewOpen(false)}
      />

      <ImagePromptModal
        open={imagePromptOpen}
        sessionId={sessionId}
        messageId={message.id}
        imageModel={imageModel || imagePromptSeed?.model || ''}
        aspectDefault={imagePromptSeed?.aspect || '1:1'}
        aspectOptions={mediaOptions?.aspect_ratios}
        initial={imagePromptSeed}
        pending={Boolean(pending.image)}
        error={errors.image || ''}
        onClose={() => {
          if (!pending.image) {
            setImagePromptOpen(false)
            setImagePromptSeed(null)
          }
        }}
        onSubmit={(payload) => run('image', payload)}
      />

      <CreativeStudio
        open={creativeOpen}
        onClose={() => setCreativeOpen(false)}
        sessionId={sessionId}
        messageId={message.id}
        characterId={characterId}
        characterName={characterName}
        mediaOptions={mediaOptions}
        imageModel={imageModel}
        ttsModel={ttsModel}
      />
    </div>
  )
}
