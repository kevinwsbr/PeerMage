<script setup lang="ts">
import { computed, type Component } from 'vue'
import { ChevronDown, Ellipsis, Filter, Search, Sparkles } from 'lucide-vue-next'
import AnnotationCard from './AnnotationCard.vue'
import { voiceAudioSource } from '../../features/review/data/voiceComment.ts'
import type { Annotation, AnnotationKind } from '../../features/review/types/domain.ts'

type KindInfo = { label: string; icon: Component }
type KindColor = 'neutral' | 'error' | 'warning' | 'success' | 'info' | 'primary' | 'secondary'
type FilterValue = 'all' | AnnotationKind

const props = defineProps<{
  annotations: Annotation[]
  filteredAnnotations: Annotation[]
  selectedId: string | null
  selectedBulkIds: string[]
  bulkMode: boolean
  bulkKind: string
  filter: FilterValue
  query: string
  allVisibleSelected: boolean
  canImport: boolean
  counts: Record<AnnotationKind, number>
  kinds: Record<AnnotationKind, KindInfo>
  kindColors: Record<AnnotationKind, KindColor>
}>()

const emit = defineEmits<{
  'update:bulkKind': [value: string]
  'update:filter': [value: FilterValue]
  'update:query': [value: string]
  toggleVisibleSelection: []
  applyBulkType: []
  cancelBulkEdit: []
  startBulkEdit: []
  openImport: []
  select: [id: string]
  toggleBulk: [id: string]
  edit: [annotation: Annotation]
  delete: [id: string]
}>()

const bulkKindItems = computed(() => Object.entries(props.kinds).map(([value, kind]) => ({ label: kind.label, value })))
const activeFilterLabel = computed(() => props.filter === 'all' ? 'All annotations' : props.kinds[props.filter].label)
const filterMenuItems = computed(() => {
  const option = (value: FilterValue, label: string, count: number) => ({
    label: `${props.filter === value ? '✓ ' : ''}${label} (${count})`,
    onSelect: () => emit('update:filter', value)
  })

  return [
    { type: 'label' as const, label: 'Annotations' },
    option('all', 'All annotations', props.annotations.length),
    { type: 'separator' as const },
    { type: 'label' as const, label: 'Concerns' },
    option('major', props.kinds.major.label, props.counts.major),
    option('minor', props.kinds.minor.label, props.counts.minor),
    option('typo', props.kinds.typo.label, props.counts.typo),
    option('weakness', props.kinds.weakness.label, props.counts.weakness),
    option('question', props.kinds.question.label, props.counts.question),
    { type: 'separator' as const },
    { type: 'label' as const, label: 'Other' },
    option('comment', props.kinds.comment.label, props.counts.comment),
    option('strength', props.kinds.strength.label, props.counts.strength),
    option('highlight', props.kinds.highlight.label, props.counts.highlight)
  ]
})
const noteActionsMenuItems = computed(() => [
  { label: 'Import text', disabled: !props.canImport, onSelect: () => emit('openImport') },
  { type: 'separator' as const },
  {
    label: props.bulkMode ? 'Cancel bulk edit' : 'Bulk edit',
    disabled: !props.annotations.length && !props.bulkMode,
    onSelect: () => {
      if (props.bulkMode) emit('cancelBulkEdit')
      else emit('startBulkEdit')
    }
  }
])
</script>

<template>
    <div class="notebook-section-title"><span>ANNOTATIONS <b>{{ annotations.length }}</b></span><div class="note-section-actions"><UDropdownMenu :items="filterMenuItems" :content="{ align: 'end', side: 'bottom', sideOffset: 6 }"><UButton color="neutral" variant="outline" size="sm"><Filter :size="14" /> {{ activeFilterLabel }} <ChevronDown :size="13" /></UButton></UDropdownMenu><UDropdownMenu :items="noteActionsMenuItems" :content="{ align: 'end', side: 'bottom', sideOffset: 6 }"><UButton aria-label="Annotation actions" color="neutral" variant="ghost" size="sm"><Ellipsis :size="17" /></UButton></UDropdownMenu></div></div>
    <label class="note-search"><Search :size="16" /><UInput :model-value="query" type="search" placeholder="Search your notes" aria-label="Search notes" @update:model-value="emit('update:query', String($event))" /></label>
    <div v-if="bulkMode" class="bulk-edit-bar"><UButton class="bulk-select-all" :disabled="!filteredAnnotations.length" color="neutral" variant="ghost" size="sm" @click="emit('toggleVisibleSelection')">{{ allVisibleSelected ? 'Deselect shown' : 'Select all shown' }}</UButton><span>{{ selectedBulkIds.length }} selected</span><label class="sr-only" for="bulk-kind">Change type to</label><USelect id="bulk-kind" :model-value="bulkKind" class="bulk-kind-select" :items="bulkKindItems" placeholder="Change type to…" @update:model-value="emit('update:bulkKind', String($event))" /><UButton class="bulk-apply" :disabled="!selectedBulkIds.length || !bulkKind" color="neutral" variant="ghost" size="sm" @click="emit('applyBulkType')">Apply</UButton></div>

    <div class="notes-list">
      <div v-if="!filteredAnnotations.length" class="no-notes"><div class="no-notes-art"><Sparkles :size="24" /></div><h3>{{ annotations.length ? 'No matching notes' : 'Thoughts start here' }}</h3><p>{{ annotations.length ? 'Try another filter or search.' : 'Add a general comment above, select words, or click the page with a comment tool.' }}</p></div>
      <AnnotationCard
        v-for="annotation in filteredAnnotations"
        :key="annotation.id"
        :annotation="annotation"
        :kind-label="kinds[annotation.kind].label"
        :kind-color="kindColors[annotation.kind]"
        :kind-icon="kinds[annotation.kind].icon"
        :selected="selectedId === annotation.id"
        :bulk-mode="bulkMode"
        :bulk-selected="selectedBulkIds.includes(annotation.id)"
        :audio-source="voiceAudioSource(annotation.audio)"
        @select="emit('select', $event)"
        @toggle-bulk="emit('toggleBulk', $event)"
        @edit="emit('edit', $event)"
        @delete="emit('delete', $event)"
      />
    </div>
</template>
