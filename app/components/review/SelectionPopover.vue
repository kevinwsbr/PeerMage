<script setup lang="ts">
import { computed, type Component } from 'vue'
import { Check, ChevronDown, MessageCircle, Mic, X } from 'lucide-vue-next'
import type { AnnotationKind } from '../../features/review/types/domain.ts'
import type { SelectionPopoverState } from '../../features/review/types/workspace.ts'

interface NoteKindOption { id: AnnotationKind; label: string; icon: Component }

const props = defineProps<{
  selection: SelectionPopoverState
  kinds: readonly NoteKindOption[]
  chosenKind: AnnotationKind | null
  noteBody: string
}>()

const emit = defineEmits<{
  dismiss: []
  chooseKind: [kind: AnnotationKind]
  'update:noteBody': [body: string]
  save: []
  recordVoice: []
}>()

const noteBodyModel = computed({
  get: () => props.noteBody,
  set: (body: string) => emit('update:noteBody', body)
})
const selectedKind = computed(() => props.kinds.find(kind => kind.id === props.chosenKind) || null)
const kindMenuItems = computed(() => props.kinds.map(kind => ({ label: kind.label, onSelect: () => emit('chooseKind', kind.id) })))
const chosenKindLabel = computed(() => props.kinds.find(kind => kind.id === props.chosenKind)?.label || '')
</script>

<template>
  <div class="selection-popover" :style="{ left: `${selection.left}px`, top: `${selection.top + 20}px` }">
    <div class="selection-quote-row">
      <div class="selection-quote">{{ selection.quote ? `“${selection.quote}”` : 'Page mark' }}</div>
      <UButton class="selection-dismiss" aria-label="Dismiss selection" color="neutral" variant="ghost" size="xs" @click="emit('dismiss')"><X :size="14" /></UButton>
    </div>
    <UDropdownMenu :items="kindMenuItems" :content="{ align: 'start', side: 'bottom', sideOffset: 4 }">
      <UButton class="selection-kind-menu" color="neutral" variant="outline" size="sm"><component :is="selectedKind?.icon || MessageCircle" :size="15" /><span>{{ selectedKind?.label || 'Choose note type' }}</span><ChevronDown :size="14" /></UButton>
    </UDropdownMenu>
    <template v-if="chosenKind && chosenKind !== 'highlight'">
      <UTextarea v-model="noteBodyModel" class="selection-note-input" :rows="2" :placeholder="`Write a ${chosenKindLabel.toLowerCase()}…`" :aria-label="`${chosenKindLabel} note`" @keydown.meta.enter="emit('save')" @keydown.ctrl.enter="emit('save')" />
      <div class="selection-actions">
        <UButton class="selection-voice" type="button" color="neutral" variant="ghost" size="sm" @click="emit('recordVoice')"><Mic :size="14" /> Record voice</UButton>
        <UButton class="selection-save" :disabled="!noteBody.trim()" color="primary" variant="solid" size="sm" @click="emit('save')"><Check :size="16" /> Save {{ chosenKindLabel.toLowerCase() }}</UButton>
      </div>
    </template>
  </div>
</template>
