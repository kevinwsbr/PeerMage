<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Check, Mic, Square, X } from 'lucide-vue-next'
import { normalizeAnnotationQuotes } from '../../features/review/data/quoteText.ts'
import { voiceAudioSource } from '../../features/review/data/voiceComment.ts'
import { useVoiceRecorder } from '../../composables/review/useVoiceRecorder.ts'
import type { Annotation, AnnotationKind } from '../../features/review/types/domain.ts'
import type { AnnotationKindInfo } from '../../features/review/data/annotationKinds.ts'

const props = defineProps<{
  annotation: Annotation
  initialText: string
  kinds: Record<AnnotationKind, AnnotationKindInfo>
}>()
const emit = defineEmits<{
  close: []
  save: [annotation: Annotation]
}>()

const noteText = ref(props.initialText)
const noteKind = ref<AnnotationKind>(props.annotation.kind)
const modalOpen = computed({
  get: () => true,
  set: (open: boolean) => { if (!open) close() }
})
const recorder = useVoiceRecorder(() => props.annotation, noteText)

watch(() => props.annotation.id, () => {
  noteText.value = props.initialText
  noteKind.value = props.annotation.kind
  recorder.reset(props.annotation.audio || null)
}, { immediate: true })

function close(): void {
  recorder.cancel()
  emit('close')
}

function save(): void {
  if (recorder.voiceRecording.value || recorder.voiceFinalizing.value) return
  const body = noteText.value.trim()
  if (!body && !recorder.voiceAudio.value && noteKind.value !== 'highlight') return
  const note = { ...props.annotation }
  delete note.audio
  emit('save', normalizeAnnotationQuotes({
    ...note,
    kind: noteKind.value,
    body: body || (recorder.voiceAudio.value ? 'Voice comment (transcript unavailable)' : ''),
    ...(recorder.voiceAudio.value ? { audio: recorder.voiceAudio.value } : {})
  }))
  close()
}

onBeforeUnmount(recorder.cancel)
</script>

<template>
  <UModal v-if="modalOpen" v-model:open="modalOpen" :title="annotation.body ? 'Refine your note' : 'Capture this thought'" :ui="{ content: 'w-[min(40rem,calc(100vw-2rem))] max-w-none border-0 bg-transparent p-0 shadow-none' }">
    <template #content>
    <div class="composer">
      <div class="composer-top">
        <span>REVIEW NOTE <span>/ {{ annotation.page ? `PAGE ${String(annotation.page).padStart(2, '0')}` : 'PAPER' }}</span></span>
        <UButton aria-label="Close note editor" color="neutral" variant="ghost" size="sm" @click="close"><X :size="19" /></UButton>
      </div>
      <h2>{{ annotation.body ? 'Refine your note' : 'Capture this thought' }}<span>.</span></h2>
      <p class="composer-subtitle">Choose how this observation belongs in your review.</p>
      <div class="kind-picker">
        <UButton v-for="(kind, id) in kinds" :key="id" :class="[`kind-${id}`, { active: noteKind === id }]" :color="noteKind === id ? 'primary' : 'neutral'" :variant="noteKind === id ? 'soft' : 'outline'" size="sm" @click="noteKind = id">
          <component :is="kind.icon" :size="16" /> {{ kind.label }}
        </UButton>
      </div>
      <label for="note-body">YOUR NOTE / TRANSCRIPT</label>
      <UTextarea
        id="note-body"
        v-model="noteText"
        :disabled="recorder.voiceRecording.value || recorder.voiceFinalizing.value"
        :placeholder="noteKind === 'strength' ? 'What does the paper do especially well?' : noteKind === 'weakness' ? 'What needs more evidence or clarification?' : noteKind === 'major' ? 'Describe the issue that affects the paper’s main claims…' : noteKind === 'minor' ? 'Describe a smaller correction or clarification…' : noteKind === 'typo' ? 'Describe the typo and suggested correction…' : noteKind === 'question' ? 'What should the authors clarify or answer?' : noteKind === 'highlight' ? 'Why is this passage important? (optional)' : 'Write or record your observation…'"
        @keydown.meta.enter="save"
        @keydown.ctrl.enter="save"
      />
      <div class="voice-panel">
        <div class="voice-actions">
          <UButton v-if="!recorder.voiceRecording.value" type="button" :disabled="recorder.voiceFinalizing.value || recorder.localSpeechStatus.value === 'checking'" color="neutral" variant="ghost" size="sm" @click="recorder.recordVoice">
            <Mic :size="15" /> {{ recorder.localSpeechStatus.value === 'available' || (recorder.speechRecognitionClass() && recorder.allowBrowserSpeechService.value) ? 'Record with transcript' : 'Record audio only' }}
          </UButton>
          <UButton v-else type="button" class="recording" color="neutral" variant="ghost" size="sm" @click="recorder.stopVoiceCapture()"><Square :size="13" /> Stop recording</UButton>
          <UButton v-if="recorder.voiceAudio.value && !recorder.voiceRecording.value && !recorder.voiceFinalizing.value" type="button" class="voice-remove" color="neutral" variant="ghost" size="sm" @click="recorder.voiceAudio.value = null; recorder.voiceStatus.value = 'Recording removed.'">Remove audio</UButton>
        </div>
        <div v-if="recorder.localSpeechStatus.value === 'checking'" class="voice-hint">Checking on-device transcription…</div>
        <div v-if="recorder.localSpeechStatus.value === 'available'" class="voice-hint">On-device transcription is ready. You can edit the text after recording.</div>
        <UButton v-else-if="recorder.localSpeechStatus.value === 'downloadable' || recorder.localSpeechStatus.value === 'downloading'" type="button" class="voice-install" :disabled="recorder.voiceRecording.value || recorder.voiceFinalizing.value" color="neutral" variant="ghost" size="sm" @click="recorder.installLocalSpeech">Install on-device transcription</UButton>
        <label v-if="recorder.speechRecognitionClass() && recorder.localSpeechStatus.value !== 'available'" class="voice-service-choice">
          <UCheckbox v-model="recorder.allowBrowserSpeechService.value" :disabled="recorder.voiceRecording.value || recorder.voiceFinalizing.value" />
          <span>Allow browser speech service for transcription. The browser may send speech to its service.</span>
        </label>
        <div v-if="recorder.speechRecognitionClass() && recorder.localSpeechStatus.value === 'unavailable' && !recorder.allowBrowserSpeechService.value" class="voice-hint">For a live transcript, enable the browser speech service above before recording.</div>
        <div v-if="recorder.speechRecognitionClass() && recorder.localSpeechStatus.value !== 'available' && recorder.allowBrowserSpeechService.value" class="voice-hint">Browser speech transcription is enabled for the next recording.</div>
        <div v-if="!recorder.speechRecognitionClass()" class="voice-hint">Live transcription is unavailable in this browser. Record audio and type the transcript manually.</div>
        <audio v-if="voiceAudioSource(recorder.voiceAudio.value)" class="voice-preview" controls preload="none" :src="voiceAudioSource(recorder.voiceAudio.value)"></audio>
        <p v-if="recorder.voiceStatus.value" class="voice-status" role="status">{{ recorder.voiceStatus.value }}</p>
        <p class="voice-limit">Recordings stop after 60 seconds. Audio is saved in the project file; PDF and text exports include the transcript.</p>
      </div>
      <div class="composer-actions">
        <UButton color="neutral" variant="outline" size="sm" @click="close">Cancel</UButton>
        <UButton :disabled="recorder.voiceRecording.value || recorder.voiceFinalizing.value || (!noteText.trim() && !recorder.voiceAudio.value && noteKind !== 'highlight')" color="primary" variant="solid" size="sm" @click="save"><Check :size="16" /> Save note</UButton>
      </div>
    </div>
    </template>
  </UModal>
</template>
