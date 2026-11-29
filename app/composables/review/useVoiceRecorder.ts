import { ref, type Ref } from 'vue'
import { encodeVoiceBlob, isValidVoiceAudio } from '../../features/review/data/voiceComment.ts'
import type { Annotation } from '../../features/review/types/domain.ts'
import type { VoiceAudio } from '../../features/review/types/review.ts'

interface SpeechResult { isFinal: boolean; 0: { transcript: string } }
interface SpeechRecognitionResultEvent extends Event { results: ArrayLike<SpeechResult> }
interface SpeechRecognitionErrorEvent extends Event { error: string }
interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  processLocally?: boolean
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
interface SpeechRecognitionConstructor {
  new(): SpeechRecognitionLike
  available?: (options: { langs: string[]; processLocally: boolean; quality: string }) => Promise<string>
  install?: (options: { langs: string[]; processLocally: boolean; quality: string }) => Promise<boolean>
}
interface VoiceSession {
  recorder: MediaRecorder
  stream: MediaStream
  chunks: Blob[]
  noteId: string
  baseText: string
  committedText: string
  currentFinal: string
  recognition: SpeechRecognitionLike | null
  stopping: boolean
  discarded: boolean
  timer: ReturnType<typeof setTimeout> | null
  speechError?: string
  speechFailed?: boolean
  recognitionEnded?: boolean
  finishRecognition?: () => void
}

export function useVoiceRecorder(getAnnotation: () => Annotation | null, noteText: Ref<string>) {
  const voiceAudio = ref<VoiceAudio | null>(null)
  const voiceRecording = ref(false)
  const voiceFinalizing = ref(false)
  const voiceStatus = ref('')
  const localSpeechStatus = ref('checking')
  const allowBrowserSpeechService = ref(false)
  let session: VoiceSession | null = null
  let requestId = 0

  function speechRecognitionClass(): SpeechRecognitionConstructor | undefined {
    const speechWindow = window as Window & { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor }
    return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
  }

  async function checkLocalSpeechAvailability() {
    const Recognition = speechRecognitionClass()
    localSpeechStatus.value = 'checking'
    if (!Recognition?.available) { localSpeechStatus.value = 'unavailable'; return }
    try {
      localSpeechStatus.value = await Recognition.available({ langs: [navigator.language || 'en-US'], processLocally: true, quality: 'dictation' })
    } catch { localSpeechStatus.value = 'unavailable' }
  }

  async function installLocalSpeech() {
    const Recognition = speechRecognitionClass()
    if (!Recognition?.install) return
    voiceStatus.value = 'Installing on-device transcription…'
    try {
      const installed = await Recognition.install({ langs: [navigator.language || 'en-US'], processLocally: true, quality: 'dictation' })
      await checkLocalSpeechAvailability()
      voiceStatus.value = installed && localSpeechStatus.value === 'available' ? 'On-device transcription is ready.' : 'On-device transcription is unavailable. You can still record and type a transcript.'
    } catch { voiceStatus.value = 'Could not install on-device transcription. You can still record and type a transcript.' }
  }

  function stopVoiceCapture(discard = false) {
    const active = session
    if (!active) return
    active.stopping = true
    if (discard) active.discarded = true
    if (active.timer) clearTimeout(active.timer)
    try { active.recognition?.stop() } catch { /* Recognition may already have stopped. */ }
    if (active.recorder.state !== 'inactive') active.recorder.stop()
    active.stream.getTracks().forEach(track => track.stop())
    voiceRecording.value = false
    voiceFinalizing.value = !discard
    if (discard) session = null
    else voiceStatus.value = 'Finishing recording…'
  }

  function reset(audio: VoiceAudio | null = null) {
    requestId++
    stopVoiceCapture(true)
    voiceFinalizing.value = false
    voiceAudio.value = isValidVoiceAudio(audio) ? audio : null
    voiceStatus.value = ''
    allowBrowserSpeechService.value = false
    void checkLocalSpeechAvailability()
  }

  function cancel() {
    requestId++
    stopVoiceCapture(true)
    voiceFinalizing.value = false
  }

  function waitForSpeechEnd(active: VoiceSession): Promise<void> {
    if (!active.recognition || active.recognitionEnded || active.speechFailed) return Promise.resolve()
    return new Promise(resolve => {
      const timeout = setTimeout(resolve, 1000)
      active.finishRecognition = () => { clearTimeout(timeout); resolve() }
    })
  }

  async function finishRecording(active: VoiceSession, recorder: MediaRecorder, mimeType: string | undefined): Promise<void> {
    active.stopping = true
    if (active.timer) clearTimeout(active.timer)
    try { active.recognition?.stop() } catch { /* Recognition may already have stopped. */ }
    active.stream.getTracks().forEach(track => track.stop())
    if (active.discarded || session !== active) return
    voiceRecording.value = false
    voiceFinalizing.value = true
    try {
      await waitForSpeechEnd(active)
      const audio = await encodeVoiceBlob(new Blob(active.chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }))
      if (session === active && getAnnotation()?.id === active.noteId) {
        voiceAudio.value = audio
        voiceStatus.value = noteText.value.trim()
          ? 'Recording ready. Review the transcript before saving.'
          : active.speechError || 'Recording ready without a transcript. Type one before saving, or record again with transcription enabled.'
      }
    } catch (cause) {
      if (session === active) voiceStatus.value = cause instanceof Error ? cause.message : 'Could not save this recording.'
    } finally {
      if (session === active) { session = null; voiceFinalizing.value = false }
    }
  }

  function configureSpeechRecognition(active: VoiceSession, recorder: MediaRecorder, useLocal: boolean): void {
    const Recognition = speechRecognitionClass()
    if (!Recognition) { voiceStatus.value = 'Recording audio. Type the transcript after stopping.'; return }
    const recognition = new Recognition()
    recognition.lang = navigator.language || 'en-US'
    recognition.continuous = true
    recognition.interimResults = true
    if (useLocal) recognition.processLocally = true
    active.recognition = recognition
    recognition.onresult = event => {
      if (active.discarded || getAnnotation()?.id !== active.noteId) return
      const results = Array.from(event.results)
      active.currentFinal = results.filter(result => result.isFinal).map(result => result[0]?.transcript || '').join(' ').trim()
      const interim = results.filter(result => !result.isFinal).map(result => result[0]?.transcript || '').join(' ').trim()
      noteText.value = [active.baseText, active.committedText, active.currentFinal, interim].filter(Boolean).join(' ')
    }
    recognition.onerror = event => {
      if (event.error === 'no-speech' || active.stopping) return
      active.speechFailed = true
      const reasons: Record<string, string> = {
        'not-allowed': 'Speech recognition permission was denied.',
        'service-not-allowed': 'The browser speech service is blocked.',
        'language-not-supported': 'This language is not supported for transcription.',
        network: 'The browser speech service could not connect.'
      }
      active.speechError = `${reasons[event.error] || 'Speech recognition stopped before producing a transcript.'} The audio was recorded; you can type a transcript or try again.`
      voiceStatus.value = active.speechError
    }
    recognition.onend = () => {
      if (active.discarded) return
      active.committedText = [active.committedText, active.currentFinal].filter(Boolean).join(' ')
      active.currentFinal = ''
      active.recognitionEnded = true
      active.finishRecognition?.()
      if (getAnnotation()?.id === active.noteId) noteText.value = [active.baseText, active.committedText].filter(Boolean).join(' ')
      if (!active.stopping && !active.speechFailed && recorder.state === 'recording') {
        setTimeout(() => { if (session === active && !active.stopping) { try { active.recognitionEnded = false; recognition.start() } catch { active.speechFailed = true } } }, 150)
      }
    }
    try { active.recognitionEnded = false; recognition.start(); voiceStatus.value = useLocal ? 'Recording with on-device transcription…' : 'Recording with browser speech service transcription…' }
    catch {
      active.speechFailed = true
      active.speechError = 'Speech recognition could not start. The audio was recorded; you can type a transcript or try again.'
      voiceStatus.value = active.speechError
    }
  }

  async function recordVoice() {
    if (voiceRecording.value || voiceFinalizing.value) return
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      voiceStatus.value = 'This browser cannot record audio. You can still type your comment.'
      return
    }
    voiceStatus.value = 'Requesting microphone access…'
    voiceFinalizing.value = true
    const thisRequest = ++requestId
    const noteId = getAnnotation()?.id
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (thisRequest !== requestId || getAnnotation()?.id !== noteId) { stream.getTracks().forEach(track => track.stop()); return }
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(type => MediaRecorder.isTypeSupported?.(type))
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 32_000 } : { audioBitsPerSecond: 32_000 })
      const active: VoiceSession = { recorder, stream, chunks: [], noteId: getAnnotation()!.id, baseText: noteText.value.trim(), committedText: '', currentFinal: '', recognition: null, stopping: false, discarded: false, timer: null }
      session = active
      recorder.ondataavailable = event => { if (event.data.size) active.chunks.push(event.data) }
      recorder.onstop = () => { void finishRecording(active, recorder, mimeType) }
      recorder.start()
      voiceRecording.value = true
      voiceFinalizing.value = false
      active.timer = setTimeout(() => stopVoiceCapture(), 60_000)

      const useLocal = localSpeechStatus.value === 'available'
      const useBrowserService = !useLocal && allowBrowserSpeechService.value
      if (useLocal || useBrowserService) configureSpeechRecognition(active, recorder, useLocal)
      else voiceStatus.value = 'Recording audio. Type the transcript after stopping.'
    } catch (cause) {
      if (session?.stream === stream) stopVoiceCapture(true)
      stream?.getTracks().forEach(track => track.stop())
      if (thisRequest !== requestId) return
      voiceStatus.value = cause instanceof DOMException && cause.name === 'NotAllowedError' ? 'Microphone access was denied.' : 'Could not start recording. Check your microphone.'
      voiceFinalizing.value = false
    }
  }

  return { voiceAudio, voiceRecording, voiceFinalizing, voiceStatus, localSpeechStatus, allowBrowserSpeechService, speechRecognitionClass, installLocalSpeech, stopVoiceCapture, reset, cancel, recordVoice }
}
