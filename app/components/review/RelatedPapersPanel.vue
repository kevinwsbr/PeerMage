<script setup lang="ts">
import { ExternalLink, FileText, Plus, Search, Trash2, UploadCloud } from 'lucide-vue-next'
import type { RelatedPaper } from '../../features/review/types/domain.ts'

type RelatedMode = 'doi' | 'title' | 'pdf'

defineProps<{
  mode: RelatedMode
  query: string
  results: RelatedPaper[]
  papers: RelatedPaper[]
  loading: boolean
  error: string
}>()

const emit = defineEmits<{
  'update:query': [query: string]
  modeChange: [mode: RelatedMode]
  lookup: []
  choosePdf: []
  add: [paper: RelatedPaper]
  remove: [paper: RelatedPaper]
}>()
</script>

<template>
  <div class="related-content">
    <div class="related-intro"><h3>Keep useful papers close.</h3><p>Add references you want to compare, cite, or revisit during your review.</p></div>
    <div class="related-mode">
      <UButton v-for="option in (['doi', 'title', 'pdf'] as const)" :key="option" :class="{ active: mode === option }" :color="mode === option ? 'primary' : 'neutral'" :variant="mode === option ? 'soft' : 'ghost'" size="sm" @click="emit('modeChange', option)">{{ option.toUpperCase() }}</UButton>
    </div>
    <form v-if="mode !== 'pdf'" class="related-form" @submit.prevent="emit('lookup')">
      <label for="related-query">{{ mode === 'doi' ? 'PAPER DOI' : 'PAPER TITLE' }}</label>
      <div><UInput id="related-query" :model-value="query" :placeholder="mode === 'doi' ? '10.1145/…' : 'Search by paper title'" @update:model-value="emit('update:query', String($event))" /><UButton type="submit" :disabled="loading || !query.trim()" color="neutral" variant="ghost" size="sm"><Search :size="15" /> Find</UButton></div>
    </form>
    <div v-else class="related-upload"><FileText :size="24" /><p>Choose a PDF to add its citation details. The file stays on your device.</p><UButton :disabled="loading" color="neutral" variant="ghost" size="sm" @click="emit('choosePdf')"><UploadCloud :size="15" /> Choose PDF</UButton></div>
    <p v-if="loading" class="related-status" role="status" aria-live="polite">Looking up paper details…</p>
    <p v-if="error" class="related-error" role="alert">{{ error }}</p>
    <div v-if="results.length" class="related-results">
      <h4>SEARCH RESULTS</h4>
      <article v-for="paper in results" :key="paper.id" class="related-card">
        <strong>{{ paper.title }}</strong><p>{{ paper.authors || 'Author details unavailable' }}<span v-if="paper.year"> · {{ paper.year }}</span></p><small v-if="paper.venue">{{ paper.venue }}</small>
        <UButton color="neutral" variant="ghost" size="sm" @click="emit('add', paper)"><Plus :size="14" /> Add paper</UButton>
      </article>
    </div>
    <div class="related-list">
      <h4>IN YOUR REVIEW <span>{{ papers.length }}</span></h4>
      <div v-if="!papers.length" class="related-empty">No related papers yet. Add one by DOI, title, or PDF.</div>
      <article v-for="paper in papers" :key="paper.id" class="related-card saved">
        <strong>{{ paper.title }}</strong><p>{{ paper.authors || paper.fileName || 'Author details unavailable' }}<span v-if="paper.year"> · {{ paper.year }}</span></p><small>{{ paper.venue || paper.doi || paper.source }}</small>
        <div class="related-card-actions"><a v-if="paper.url" :href="paper.url" target="_blank" rel="noopener noreferrer">Open DOI <ExternalLink :size="12" /></a><UButton :aria-label="`Remove ${paper.title}`" color="neutral" variant="ghost" size="sm" @click="emit('remove', paper)"><Trash2 :size="14" /></UButton></div>
      </article>
    </div>
  </div>
</template>
