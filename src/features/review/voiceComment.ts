const MAX_AUDIO_BYTES = 800_000
const MAX_BASE64_LENGTH = Math.ceil(MAX_AUDIO_BYTES / 3) * 4
const AUDIO_TYPE = /^audio\/(?:webm|ogg|mp4|mpeg|wav)(?:;codecs=[a-z0-9.,-]+)?$/i

export interface VoiceAudio {
  type: string
  data: string
}

export function isValidVoiceAudio(audio: unknown): audio is VoiceAudio {
  if (!audio || typeof audio !== 'object') return false
  const candidate = audio as Partial<VoiceAudio>
  return typeof candidate.type === 'string' && AUDIO_TYPE.test(candidate.type) &&
    typeof candidate.data === 'string' && candidate.data.length > 0 && candidate.data.length <= MAX_BASE64_LENGTH &&
    /^[A-Za-z0-9+/]*={0,2}$/.test(candidate.data)
}

export function voiceAudioSource(audio: unknown): string {
  return isValidVoiceAudio(audio) ? `data:${audio.type};base64,${audio.data}` : ''
}

export async function encodeVoiceBlob(blob: Blob): Promise<VoiceAudio> {
  if (!blob.size || blob.size > MAX_AUDIO_BYTES) throw new Error('Recording is too large. Try a shorter voice comment.')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let encoded = ''
  const chunkSize = 24_576
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    encoded += btoa(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)))
  }
  const audio = { type: blob.type || 'audio/webm', data: encoded }
  if (!isValidVoiceAudio(audio)) throw new Error('This audio format cannot be saved.')
  return audio
}
