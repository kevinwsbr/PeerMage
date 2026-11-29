import assert from 'node:assert/strict'
import test from 'node:test'
import { encodeVoiceBlob, isValidVoiceAudio, voiceAudioSource } from '../app/features/review/data/voiceComment.ts'

const AUDIO_MIME_TYPE = 'audio/webm'

test('voice recording survives a portable project JSON roundtrip', async () => {
  const bytes = Uint8Array.of(0, 1, 2, 253, 254, 255)
  const audio = await encodeVoiceBlob(new Blob([bytes], { type: AUDIO_MIME_TYPE }))
  const note = JSON.parse(JSON.stringify({ id: 'voice', body: 'Spoken observation.', audio }))
  assert.equal(isValidVoiceAudio(note.audio), true)
  assert.equal(note.audio.type, AUDIO_MIME_TYPE)
  assert.deepEqual(Uint8Array.from(atob(note.audio.data), character => character.charCodeAt(0)), bytes)
  assert.equal(voiceAudioSource(note.audio), `data:${AUDIO_MIME_TYPE};base64,${note.audio.data}`)
})

test('invalid or oversized audio is rejected before saving or playback', async () => {
  assert.equal(voiceAudioSource({ type: 'text/html', data: 'PHNjcmlwdD4=' }), '')
  assert.equal(isValidVoiceAudio({ type: 'audio/webm', data: '***' }), false)
  await assert.rejects(encodeVoiceBlob(new Blob([new Uint8Array(800_001)], { type: AUDIO_MIME_TYPE })), /too large/)
})
