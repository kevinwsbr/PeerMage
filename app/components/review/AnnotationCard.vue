<script setup lang="ts">
import { Pencil, Trash2 } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { Annotation } from '../../features/review/types/domain.ts'

defineProps<{
  annotation: Annotation
  kindLabel: string
  kindColor: 'neutral' | 'error' | 'warning' | 'success' | 'info' | 'primary' | 'secondary'
  kindIcon: Component
  selected: boolean
  bulkMode: boolean
  bulkSelected: boolean
  audioSource: string | null
}>()

const emit = defineEmits<{
  select: [id: string]
  toggleBulk: [id: string]
  edit: [annotation: Annotation]
  delete: [id: string]
}>()

function locationLabel(annotation: Annotation): string {
  return annotation.page ? `Page ${String(annotation.page).padStart(2, '0')}` : 'Paper note'
}

function accessibleLocation(annotation: Annotation): string {
  return annotation.page ? `page ${annotation.page}` : 'paper'
}
</script>

<template>
  <UCard
    :id="`note-${annotation.id}`"
    as="article"
    variant="outline"
    :class="['note-card', `note-${annotation.kind}`, { 'note-selected': selected, 'bulk-selected': bulkMode && bulkSelected }]"
    :ui="{ body: 'p-3 sm:p-3' }"
  >
    <div class="note-card-top">
      <UCheckbox
        v-if="bulkMode"
        class="note-bulk-checkbox"
        :model-value="bulkSelected"
        :aria-label="`Select ${kindLabel} note on ${accessibleLocation(annotation)}`"
        @click.stop
        @update:model-value="emit('toggleBulk', annotation.id)"
      />
      <div
        class="note-card-select"
        role="button"
        tabindex="0"
        :aria-pressed="bulkMode ? bulkSelected : selected"
        :aria-label="`${bulkMode ? 'Select' : 'Show'} ${kindLabel} note on ${accessibleLocation(annotation)}`"
        @click="bulkMode ? emit('toggleBulk', annotation.id) : emit('select', annotation.id)"
        @keydown.enter.prevent="bulkMode ? emit('toggleBulk', annotation.id) : emit('select', annotation.id)"
        @keydown.space.prevent="bulkMode ? emit('toggleBulk', annotation.id) : emit('select', annotation.id)"
      >
        <UBadge :color="kindColor" variant="soft" size="sm"><component :is="kindIcon" :size="14" /> {{ kindLabel }}</UBadge>
        <blockquote v-if="annotation.quote">“{{ annotation.quote }}”</blockquote>
        <p v-if="annotation.body">{{ annotation.body }}</p>
        <p v-else-if="annotation.kind === 'highlight' && !annotation.quote">Highlighted region</p>
        <span class="note-location">{{ locationLabel(annotation) }}</span>
      </div>
      <div v-if="!bulkMode" class="note-actions">
        <UButton :aria-label="`Edit ${kindLabel}`" :title="`Edit ${kindLabel}`" color="neutral" variant="ghost" size="xs" @click="emit('edit', annotation)"><Pencil :size="14" /></UButton>
        <UButton :aria-label="`Delete ${kindLabel}`" :title="`Delete ${kindLabel}`" color="neutral" variant="ghost" size="xs" @click="emit('delete', annotation.id)"><Trash2 :size="14" /></UButton>
      </div>
    </div>
    <audio v-if="audioSource" class="note-audio" controls preload="none" :src="audioSource" />
  </UCard>
</template>
