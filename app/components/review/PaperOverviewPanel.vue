<script setup lang="ts">
import { Check, Plus } from 'lucide-vue-next'
import type { SelectItem } from '@nuxt/ui'

defineProps<{
  available: boolean
  paperSummary: string
  overallRecommendation: string
  recommendationItems: SelectItem[]
}>()

const emit = defineEmits<{
  'update:paperSummary': [summary: string]
  'update:overallRecommendation': [recommendation: string]
  addGeneralComment: []
}>()
</script>

<template>
  <section class="paper-overview" aria-label="Paper-wide review">
    <div class="paper-overview-heading">
      <h3>Paper-wide review</h3>
      <span class="paper-overview-save"><Check :size="13" /> Saved automatically</span>
    </div>
    <div class="paper-overview-fields">
      <label for="paper-summary-text">Paper summary</label>
      <UTextarea id="paper-summary-text" :model-value="paperSummary" :disabled="!available" :rows="5" placeholder="Summarize the paper’s goal, method, and findings…" @update:model-value="emit('update:paperSummary', $event)" />
      <label for="overall-recommendation">Overall recommendation</label>
      <USelect id="overall-recommendation" :model-value="overallRecommendation" class="recommendation-select" :items="recommendationItems" :disabled="!available" placeholder="No recommendation yet" @update:model-value="emit('update:overallRecommendation', String($event))" />
    </div>
    <UButton class="add-general-comment" type="button" :disabled="!available" color="neutral" variant="ghost" size="sm" @click="emit('addGeneralComment')"><Plus :size="15" /> Add general comment</UButton>
  </section>
</template>
