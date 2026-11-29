<script setup lang="ts">
import type { Component } from 'vue'
import { ArrowLeft, ArrowRight, Minus, Plus } from 'lucide-vue-next'
import type { AnnotationKind } from '../../features/review/types/domain.ts'

interface ReaderTool {
  id: AnnotationKind | 'navigate'
  label: string
  icon: Component
}

defineProps<{
  tools: ReaderTool[]
  tool: AnnotationKind | 'navigate'
  currentPage: number
  pageCount: number
  zoom: number
  fitMode: string
}>()

const emit = defineEmits<{
  selectTool: [id: AnnotationKind | 'navigate']
  goToPage: [page: number]
  changeZoom: [amount: number]
  fitWidth: []
}>()
</script>

<template>
  <div class="reader-toolbar">
    <div class="toolbar-group tool-select" role="group" aria-label="Annotation tools">
      <UButton
        v-for="item in tools"
        :key="item.id"
        :class="['tool-button', `tool-${item.id}`, { selected: tool === item.id }]"
        :title="item.id === 'major' ? 'Major comment' : item.id === 'minor' ? 'Minor comment' : item.label"
        :aria-label="item.id === 'major' ? 'Major comment' : item.id === 'minor' ? 'Minor comment' : item.label"
        :aria-pressed="tool === item.id"
        :color="tool === item.id ? 'primary' : 'neutral'"
        :variant="tool === item.id ? 'soft' : 'ghost'"
        size="sm"
        @click="emit('selectTool', item.id)"
      >
        <component :is="item.icon" :size="17" />
        <span>{{ item.label }}</span>
      </UButton>
    </div>
    <div class="toolbar-group page-zoom">
      <UButton aria-label="Previous page" :disabled="currentPage <= 1" color="neutral" variant="ghost" size="sm" @click="emit('goToPage', currentPage - 1)"><ArrowLeft :size="16" /></UButton>
      <span class="page-indicator">{{ currentPage }} <span>/ {{ pageCount }}</span></span>
      <UButton aria-label="Next page" :disabled="currentPage >= pageCount" color="neutral" variant="ghost" size="sm" @click="emit('goToPage', currentPage + 1)"><ArrowRight :size="16" /></UButton>
      <span class="toolbar-divider"></span>
      <UButton aria-label="Zoom out" color="neutral" variant="ghost" size="sm" @click="emit('changeZoom', -.1)"><Minus :size="16" /></UButton>
      <span class="zoom-indicator">{{ Math.round(zoom * 100) }}%</span>
      <UButton aria-label="Zoom in" color="neutral" variant="ghost" size="sm" @click="emit('changeZoom', .1)"><Plus :size="16" /></UButton>
      <UButton class="fit-width-button" :class="{ active: fitMode === 'width' }" aria-label="Fit PDF to reader width" color="neutral" variant="ghost" size="sm" @click="emit('fitWidth')">Fit width</UButton>
    </div>
  </div>
</template>
