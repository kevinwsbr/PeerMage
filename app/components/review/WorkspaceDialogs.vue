<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDownToLine, UploadCloud, X } from 'lucide-vue-next'
import type { AnnotationKind } from '../../features/review/types/domain.ts'
import type { ReviewCommentParseResult } from '../../features/review/types/review.ts'
import type { PdfExportOptionKey, PdfExportOptions } from '../../features/review/types/pdfExport.ts'

interface ImportPreview extends ReviewCommentParseResult { error: string }
interface ImportSection { kind: AnnotationKind; title: string; count: number }
interface ExportChoice { key: PdfExportOptionKey; label: string; detail: string }

const props = defineProps<{
  exportOpen: boolean
  exporting: boolean
  exportOptions: PdfExportOptions
  exportChoices: readonly ExportChoice[]
  importOpen: boolean
  importText: string
  importPreview: ImportPreview
  importSections: ImportSection[]
}>()

const emit = defineEmits<{
  'update:exportOpen': [open: boolean]
  'update:importOpen': [open: boolean]
  'update:importText': [text: string]
  'update:exportOption': [key: PdfExportOptionKey, value: boolean]
  export: []
  import: []
}>()

const importTextModel = computed({
  get: () => props.importText,
  set: (text: string) => emit('update:importText', text)
})
</script>

<template>
  <UModal v-if="exportOpen" :open="exportOpen" title="Customize report" :dismissible="!exporting" :ui="{ content: 'w-[min(40rem,calc(100vw-2rem))] max-w-none border-0 bg-transparent p-0 shadow-none' }" @update:open="emit('update:exportOpen', $event)">
    <template #content>
      <div class="export-dialog">
        <div class="export-dialog-top"><span>PDF REPORT</span><UButton type="button" aria-label="Close export settings" :disabled="exporting" color="neutral" variant="ghost" size="sm" @click="emit('update:exportOpen', false)"><X :size="19" /></UButton></div>
        <h2>Customize report</h2>
        <p>Choose what to include in this PDF. These settings are saved in this browser.</p>
        <div class="export-options">
          <label v-for="choice in exportChoices" :key="choice.key" class="export-option"><UCheckbox :model-value="exportOptions[choice.key]" :disabled="exporting" @update:model-value="emit('update:exportOption', choice.key, Boolean($event))" /><span><strong>{{ choice.label }}</strong><small>{{ choice.detail }}</small></span></label>
        </div>
        <div class="export-dialog-actions"><UButton type="button" class="cancel-button" :disabled="exporting" color="neutral" variant="ghost" size="sm" @click="emit('update:exportOpen', false)">Cancel</UButton><UButton type="button" :disabled="exporting" color="primary" variant="solid" size="sm" @click="emit('export')"><ArrowDownToLine :size="16" /> {{ exporting ? 'Exporting…' : 'Export PDF' }}</UButton></div>
      </div>
    </template>
  </UModal>

  <UModal v-if="importOpen" :open="importOpen" title="Import comments" :ui="{ content: 'w-[min(48rem,calc(100vw-2rem))] max-w-none border-0 bg-transparent p-0 shadow-none' }" @update:open="emit('update:importOpen', $event)">
    <template #content>
      <div class="export-dialog import-dialog">
        <div class="export-dialog-top"><span>REVIEW NOTES</span><UButton type="button" aria-label="Close comment import" color="neutral" variant="ghost" size="sm" @click="emit('update:importOpen', false)"><X :size="19" /></UButton></div>
        <h2>Import comments</h2>
        <p>Paste sections such as Strengths (5) and Major comments (4), with one • bullet per comment. Imported notes attach to the paper title; existing notes stay in place.</p>
        <label for="import-comments-text">REVIEW TEXT</label>
        <UTextarea id="import-comments-text" v-model="importTextModel" spellcheck="false" placeholder="Strengths (2)&#10;• Clear motivation.&#10;• Useful evaluation.&#10;&#10;Questions (1)&#10;• Which data split was used?" />
        <div v-if="importPreview.error" class="import-feedback error" role="alert">{{ importPreview.error }}</div>
        <div v-else-if="importPreview.notes.length" class="import-preview" role="status"><strong>{{ importPreview.notes.length }} {{ importPreview.notes.length === 1 ? 'comment' : 'comments' }} ready</strong><span v-for="section in importSections" :key="section.kind">{{ section.title }} {{ section.count }}</span></div>
        <div v-if="importPreview.warnings.length" class="import-feedback" role="status">{{ importPreview.warnings.join(' ') }} The bullets will be imported as shown.</div>
        <div class="export-dialog-actions"><UButton type="button" color="neutral" variant="outline" size="sm" @click="emit('update:importOpen', false)">Cancel</UButton><UButton type="button" :disabled="!importPreview.notes.length || !!importPreview.error" color="primary" variant="solid" size="sm" @click="emit('import')"><UploadCloud :size="16" /> Import {{ importPreview.notes.length || '' }} {{ importPreview.notes.length === 1 ? 'comment' : 'comments' }}</UButton></div>
      </div>
    </template>
  </UModal>
</template>
