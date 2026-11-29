<script setup lang="ts">
import { Check, Copy } from 'lucide-vue-next'
import { recommendationLabel } from '../../features/review/data/recommendation.ts'
import type { Annotation, AnnotationKind } from '../../features/review/types/domain.ts'

defineProps<{
  fileName: string
  overallRecommendation: string
  paperSummary: string
  summaryGroups: Array<{ kind: AnnotationKind; title: string; notes: Annotation[] }>
  summaryCopied: boolean
  copyDisabled: boolean
}>()

const emit = defineEmits<{ copy: [] }>()
</script>

<template>
  <div class="summary-content" role="tabpanel" aria-label="Review summary">
    <div class="summary-heading">
      <h3>Review summary</h3>
      <UButton :disabled="copyDisabled" color="neutral" variant="ghost" size="sm" @click="emit('copy')">
        <Check v-if="summaryCopied" :size="14" />
        <Copy v-else :size="14" />
        {{ summaryCopied ? 'Copied' : 'Copy text' }}
      </UButton>
    </div>
    <h4 class="summary-paper-title">{{ fileName || 'Untitled paper' }}</h4>
    <dl v-if="overallRecommendation" class="summary-recommendation">
      <dt>Overall recommendation</dt>
      <dd>{{ recommendationLabel(overallRecommendation) }}</dd>
    </dl>
    <section v-if="paperSummary.trim()" class="summary-paper-notes">
      <h4>Paper summary</h4>
      <p>{{ paperSummary }}</p>
    </section>
    <div v-if="summaryGroups.length" class="summary-groups">
      <section v-for="group in summaryGroups" :key="group.kind" class="summary-group">
        <h4>{{ group.title }} <span>{{ group.notes.length }}</span></h4>
        <ul><li v-for="note in group.notes" :key="note.id">{{ note.body?.trim() || 'No comment added.' }}</li></ul>
      </section>
    </div>
    <p v-else-if="!overallRecommendation && !paperSummary.trim()" class="summary-empty">
      Your review summary will appear here as you add notes, a recommendation, or a paper summary.
    </p>
  </div>
</template>
