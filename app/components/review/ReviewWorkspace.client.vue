<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type ComponentPublicInstance, type ShallowRef } from 'vue'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ArrowRight, FileText, Highlighter, ThumbsDown, ThumbsUp, X } from 'lucide-vue-next'
import PdfPage from './PdfPage.vue'
import AnnotationComposer from './AnnotationComposer.vue'
import ReaderToolbar from './ReaderToolbar.vue'
import AnnotationListPanel from './AnnotationListPanel.vue'
import ReviewSummaryPanel from './ReviewSummaryPanel.vue'
import WorkspaceMenus from './WorkspaceMenus.vue'
import WorkspaceDialogs from './WorkspaceDialogs.vue'
import PaperOverviewPanel from './PaperOverviewPanel.vue'
import RelatedPapersPanel from './RelatedPapersPanel.vue'
import WorkspaceTopbar from './WorkspaceTopbar.vue'
import type { WorkspaceMenuAction, WorkspaceMenuName } from '../../features/review/types/workspace.ts'
import { useRelatedPapers } from '../../composables/review/useRelatedPapers.ts'
import { useReviewProject } from '../../composables/review/useReviewProject.ts'
import { usePdfExport } from '../../composables/review/usePdfExport.ts'
import { useAnnotationActions } from '../../composables/review/useAnnotationActions.ts'
import { useProjectRegistry } from '../../composables/review/useProjectRegistry.ts'
import { usePdfViewport } from '../../composables/review/usePdfViewport.ts'
import { useNotebookNavigation } from '../../composables/review/useNotebookNavigation.ts'
import { useReviewFileActions } from '../../composables/review/useReviewFileActions.ts'
import { formatReviewSummary, summarySections } from '../../features/review/data/reviewSummary.ts'
import { parseReviewComments } from '../../features/review/data/importReviewComments.ts'
import { recommendationGroups } from '../../features/review/data/recommendation.ts'
import type { Annotation } from '../../features/review/types/domain.ts'
import { annotationKinds } from '../../features/review/data/annotationKinds.ts'
import { annotationTools } from '../../features/review/data/annotationTools.ts'
import { storageWarningText, useWorkspacePreferences } from '../../composables/review/useWorkspacePreferences.ts'

type NuxtFileInput = ComponentPublicInstance & {
  inputRef: Readonly<ShallowRef<HTMLInputElement | null>>
}
const { relatedPapers, relatedMode, relatedQuery, relatedResults, relatedLoading, relatedError, sanitizeRelated, lookupRelated, addRelated, addRelatedPdf } = useRelatedPapers()
const toast = useToast()
const fileInput = ref<NuxtFileInput | null>(null)
const relatedPdfInput = ref<NuxtFileInput | null>(null)
const pdf = shallowRef<PDFDocumentProxy | null>(null)
const fileName = ref('')
const fileKey = ref('')
const pdfFingerprint = ref('')
const projectName = ref('')
const pageCount = ref(0)
const currentPage = ref(1)
const zoom = ref(1)
const fitMode = ref('width')
const pageBaseWidth = ref(612)
const paperSummary = ref('')
const overallRecommendation = ref('')
const loading = ref(false)
const error = ref('')
const showMobileNotes = ref(false)
const {
  storageWarning,
  viewMode,
  notebookWidth,
  notebookWidthMinimum,
  notebookWidthMaximum,
  notebookSide,
  readBrowserStorage,
  writeBrowserStorage,
  removeBrowserStorage,
  setNotebookWidth: saveNotebookWidth,
  setNotebookSide: saveNotebookSide,
  setViewMode: saveViewMode,
  reportStorageIssue
} = useWorkspacePreferences()
const workspace = ref<HTMLElement | null>(null)
const readerContent = ref<HTMLElement | null>(null)
const notebookTab = ref('notes')
const openMenu = ref<WorkspaceMenuName | null>(null)
const renamingProject = ref(false)
const renameDraft = ref('')
const { projects, storageError, rememberProject, setActiveProject, getActiveProject, closeActiveProject } = useProjectRegistry()
const summaryCopied = ref(false)
const showImportComments = ref(false)
const importCommentsText = ref('')
let readerResizeObserver: ResizeObserver | null = null
let workspaceResizeObserver: ResizeObserver | null = null

function setNotebookWidth(width: number) {
  const availableWidth = workspace.value?.clientWidth || window.innerWidth
  saveNotebookWidth(width, availableWidth)
}

watch(error, message => {
  if (!message) return
  toast.add({ title: message, color: 'error' })
  error.value = ''
})
watch(storageError, message => {
  if (message) reportStorageIssue()
}, { immediate: true })

function startNotebookResize(event: PointerEvent) {
  if (event.button !== 0) return
  event.preventDefault()
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function moveNotebookResize(event: PointerEvent) {
  if (!(event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId) || !workspace.value) return
  setNotebookWidth(workspace.value.getBoundingClientRect().right - event.clientX)
}

function stopNotebookResize(event: PointerEvent) {
  if ((event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
}

function resizeNotebookWithKeyboard(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft') setNotebookWidth(notebookWidth.value + 20)
  else if (event.key === 'ArrowRight') setNotebookWidth(notebookWidth.value - 20)
  else return
  event.preventDefault()
}

function closeMenus() {
  openMenu.value = null
}

const {
  goToPage,
  changeZoom,
  fitPdfToReader,
  handlePdfWheel,
  handlePdfTouchStart,
  handlePdfTouchMove,
  handlePdfTouchEnd
} = usePdfViewport({
  readerContent,
  pageCount,
  currentPage,
  zoom,
  fitMode,
  pageBaseWidth
})
const {
  setViewMode,
  toggleNotebook,
  isNotebookVisible,
  closeNotebook,
  openNotebookTab
} = useNotebookNavigation({
  viewMode,
  showMobileNotes,
  notebookTab,
  saveViewMode,
  closeMenus,
  fitPdfToReader
})

function handleOutsideWheel(event: WheelEvent) {
  const target = event.target
  if (target instanceof Element && (
    readerContent.value?.contains(target)
    || target.closest('.notes-list, .summary-content, .related-content, .paper-overview')
  )) return

  event.preventDefault()
}

function openPdfPicker() {
  fileInput.value?.inputRef.value?.click()
  closeMenus()
}

function openProjectPicker() {
  document.querySelector<HTMLInputElement>('input[type="file"][accept="application/json,.json"]')?.click()
  closeMenus()
}

function startRenameProject() {
  closeMenus()
  renameDraft.value = projectName.value
  renamingProject.value = true
  nextTick(() => document.querySelector<HTMLInputElement>('.project-rename-input')?.focus())
}

function cancelRenameProject() {
  renamingProject.value = false
  renameDraft.value = ''
}

function renameProject() {
  const name = renameDraft.value.trim()
  if (!name || !fileKey.value) return
  try { rememberProject(fileKey.value, name, currentPdfName.value) }
  catch { return }
  projectName.value = name
  renamingProject.value = false
  closeMenus()
}

function setNotebookSide(side: 'left' | 'right') {
  saveNotebookSide(side)
  closeMenus()
  nextTick(fitPdfToReader)
}

function handleMenuAction(action: WorkspaceMenuAction) {
  switch (action.type) {
    case 'open-pdf': openPdfPicker(); break
    case 'open-project-file': openProjectPicker(); break
    case 'open-project': void openProject(action.project); break
    case 'close-project': void closePdf(); break
    case 'new-project': openPdfPicker(); break
    case 'import-comments': openImportComments(); break
    case 'duplicate-project': void duplicateProject(); break
    case 'rename-project': startRenameProject(); break
    case 'save': void saveReview(); break
    case 'save-as': void saveAsReview(); break
    case 'save-copy': exportReview(); break
    case 'export-pdf': openExportSettings(); break
    case 'export-summary': exportTextSummary(); break
    case 'view-mode': setViewMode(action.mode); break
    case 'fit-width': fitMode.value = 'width'; fitPdfToReader(); break
    case 'notebook-side': setNotebookSide(action.side); break
    case 'zoom': changeZoom(action.amount); break
    case 'toggle-notebook': toggleNotebook(); break
    case 'notebook-tab': openNotebookTab(action.tab); break
  }
}

function setRelatedMode(mode: 'doi' | 'title' | 'pdf') {
  relatedMode.value = mode
  relatedResults.value = []
  relatedError.value = ''
}

function removeRelatedPaper(paperId: string) {
  relatedPapers.value = relatedPapers.value.filter(paper => paper.id !== paperId)
}

function updateExportOption(key: keyof typeof exportOptions.value, value: boolean) {
  exportOptions.value[key] = value
}

const {
  annotations, selectedId, selectedBulkIds, bulkMode, bulkKind, filter, query, editing,
  composerInitialText, tool, filteredAnnotations, allVisibleSelected, counts,
  closeNoteEditor, createAnnotation, saveAnnotation, editAnnotation, deleteAnnotation,
  cancelBulkEdit, toggleBulkSelection, toggleVisibleSelection, applyBulkType,
  selectAnnotation: selectAnnotationState
} = useAnnotationActions({
  kinds: annotationKinds,
  showSaved,
  revealNotebook: () => {
    if (viewMode.value === 'document') setViewMode('split')
    showMobileNotes.value = true
  },
  navigateToPage: goToPage
})
function selectAnnotation(id: string) {
  notebookTab.value = 'notes'
  filter.value = 'all'
  query.value = ''
  selectAnnotationState(id)
  nextTick(() => {
    const reader = readerContent.value
    const mark = reader?.querySelector<HTMLElement>(`[data-annotation-id="${CSS.escape(id)}"]`)
    if (reader && mark) scrollWithin(reader, mark, 'center')

    const noteList = document.querySelector<HTMLElement>('.notes-list')
    const card = document.getElementById(`note-${id}`)
    if (noteList && card) scrollWithin(noteList, card, 'nearest')
  })
}

function scrollWithin(container: HTMLElement, target: HTMLElement, alignment: 'center' | 'nearest') {
  const containerRect = container.getBoundingClientRect()
  const targetRect = target.getBoundingClientRect()
  const targetTop = container.scrollTop + targetRect.top - containerRect.top
  const targetBottom = targetTop + targetRect.height
  let scrollTop = container.scrollTop

  if (alignment === 'center') scrollTop = targetTop - (container.clientHeight - targetRect.height) / 2
  else if (targetTop < container.scrollTop) scrollTop = targetTop
  else if (targetBottom > container.scrollTop + container.clientHeight) scrollTop = targetBottom - container.clientHeight

  container.scrollTo({ top: Math.max(0, scrollTop), behavior: 'smooth' })
}
watch(editing, editor => {
  if (editor) nextTick(() => document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus())
})
const summaryText = computed(() => formatReviewSummary(annotations.value, fileName.value, overallRecommendation.value, paperSummary.value))
const summaryGroups = computed(() => summarySections
  .map(section => ({ ...section, notes: annotations.value.filter(note => note.kind === section.kind).sort((a, b) => a.createdAt - b.createdAt) }))
  .filter(section => section.notes.length))
const { exportingPdf, showExportSettings, exportOptions, pdfExportChoices, openExportSettings, exportCommentedPdf, exportTextSummary } = usePdfExport({
  pdf,
  annotations,
  fileName,
  pageCount,
  paperSummary,
  overallRecommendation,
  summaryText,
  currentPdfBytes: () => currentPdfBytes.value,
  closeMenus,
  showSaved,
  setError: message => { error.value = message }
})
const importPreview = computed(() => {
  if (!importCommentsText.value.trim()) return { notes: [], warnings: [], error: '' }
  try { return { ...parseReviewComments(importCommentsText.value), error: '' } }
  catch (cause) { return { notes: [], warnings: [], error: cause instanceof Error ? cause.message : 'Could not parse comments.' } }
})
const importSections = computed(() => summarySections
  .map(section => ({ ...section, count: importPreview.value.notes.filter(note => note.kind === section.kind).length }))
  .filter(section => section.count))
const recommendationItems = computed(() => recommendationGroups.flatMap((group, index) => [
  ...(index ? [{ type: 'separator' as const }] : []),
  { type: 'label' as const, label: group.label },
  ...group.options
]))
const notebookItems = computed(() => [
  { label: 'Notes', value: 'notes', badge: annotations.value.length },
  { label: 'Summary', value: 'summary' },
  { label: 'Related', value: 'related', badge: relatedPapers.value.length },
  { label: 'General', value: 'paper' }
])

function save() {
  if (!fileKey.value) return
  try {
    const entries = [
      [`margin:${fileKey.value}`, JSON.stringify(annotations.value)],
      [`margin:related:${fileKey.value}`, JSON.stringify(relatedPapers.value)],
      [`margin:paper-summary:${fileKey.value}`, paperSummary.value],
      [`margin:recommendation:${fileKey.value}`, overallRecommendation.value]
    ] as const
    for (const [key, value] of entries) if (!writeBrowserStorage(key, value)) return false
    return true
  } catch { error.value = 'Could not save this review in this browser. Save a project copy to keep it.'; return false }
}
watch(annotations, save, { deep: true })
watch(relatedPapers, save, { deep: true })
watch(paperSummary, save)
watch(overallRecommendation, save)

const reviewProject = useReviewProject({
  pdf, fileName, fileKey, pdfFingerprint, projectName, pageCount, currentPage, pageBaseWidth,
  paperSummary, overallRecommendation, loading, error, annotations, relatedPapers,
  relatedResults, relatedQuery, relatedError, notebookTab, fitMode, selectedId, tool,
  query, filter
}, {
  projects, rememberProject, setActiveProject, getActiveProject, closeActiveProject,
  readBrowserStorage, writeBrowserStorage, removeBrowserStorage, sanitizeRelated, save,
  closeMenus, closeNoteEditor, cancelBulkEdit, fitPdfToReader, showSaved
})
const {
  saveHandle, currentPdfBytes, currentPdfName, openInitialPdf,
  chooseFile, importReview, openProject, duplicateProject, closePdf,
  reviewJson, reviewFilename
} = reviewProject

const { saveReview, saveAsReview, exportReview } = useReviewFileActions({
  pdf,
  saveHandle,
  reviewJson,
  reviewFilename,
  save,
  closeMenus,
  showSaved,
  setError: message => { error.value = message }
})

function showSaved(message: string) {
  toast.add({ title: message, color: 'success' })
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') { closeMenus(); if (!exportingPdf.value) showExportSettings.value = false; showImportComments.value = false; if (editing.value) closeNoteEditor(); return }
  if (!(event.metaKey || event.ctrlKey)) return
  if (event.key.toLowerCase() === 'o') { event.preventDefault(); fileInput.value?.inputRef.value?.click() }
  if (event.key.toLowerCase() === 's' && pdf.value) { event.preventDefault(); if (event.shiftKey) saveAsReview(); else saveReview() }
}

async function copySummary() {
  try {
    await navigator.clipboard.writeText(summaryText.value)
    summaryCopied.value = true
    setTimeout(() => { summaryCopied.value = false }, 2500)
  } catch { error.value = 'The summary could not be copied. Select the text and copy it manually.' }
}

function openImportComments() {
  if (!pdf.value) return
  closeMenus()
  importCommentsText.value = ''
  showImportComments.value = true
  nextTick(() => document.getElementById('import-comments-text')?.focus())
}

function applyImportedComments() {
  if (!pdf.value || importPreview.value.error || !importPreview.value.notes.length) return
  const now = Date.now()
  annotations.value.push(...importPreview.value.notes.map((note, index): Annotation => ({
    id: crypto.randomUUID(),
    kind: note.kind,
    body: note.body,
    page: null,
    quote: '',
    createdAt: now + index
  })))
  const count = importPreview.value.notes.length
  showImportComments.value = false
  importCommentsText.value = ''
  cancelBulkEdit()
  filter.value = 'all'
  query.value = ''
  openNotebookTab('notes')
  showSaved(`Imported ${count} ${count === 1 ? 'comment' : 'comments'}`)
}

onMounted(() => {
  void openInitialPdf().catch(() => { error.value = 'The workspace could not be restored. Reload the page or open a paper from your files.' })
  setNotebookWidth(notebookWidth.value)
  if (workspace.value) {
    workspaceResizeObserver = new ResizeObserver(() => {
      const maximum = Math.max(240, Math.min(720, Math.floor(workspace.value!.clientWidth * 0.42), workspace.value!.clientWidth - 360))
      if (notebookWidth.value > maximum) setNotebookWidth(maximum)
      nextTick(fitPdfToReader)
    })
    workspaceResizeObserver.observe(workspace.value)
  }
  document.addEventListener('keydown', onDocumentKeyDown)
  readerResizeObserver = new ResizeObserver(fitPdfToReader)
  if (readerContent.value) readerResizeObserver.observe(readerContent.value)
  readerContent.value?.addEventListener('wheel', handlePdfWheel, { passive: false })
  readerContent.value?.addEventListener('touchstart', handlePdfTouchStart, { passive: false })
  readerContent.value?.addEventListener('touchmove', handlePdfTouchMove, { passive: false })
  readerContent.value?.addEventListener('touchend', handlePdfTouchEnd)
})
onBeforeUnmount(() => {
  workspaceResizeObserver?.disconnect()
  document.removeEventListener('keydown', onDocumentKeyDown)
  readerResizeObserver?.disconnect()
  readerContent.value?.removeEventListener('wheel', handlePdfWheel)
  readerContent.value?.removeEventListener('touchstart', handlePdfTouchStart)
  readerContent.value?.removeEventListener('touchmove', handlePdfTouchMove)
  readerContent.value?.removeEventListener('touchend', handlePdfTouchEnd)
})
</script>

<template>
  <div class="app-shell" @wheel="handleOutsideWheel">
    <div class="main-shell">
      <header class="topbar">
        <div class="topbar-left">
          <WorkspaceMenus
            :open-menu="openMenu"
            :has-pdf="!!pdf"
            :projects="projects"
            :active-project-id="fileKey"
            :view-mode="viewMode"
            :fit-mode="fitMode"
            :notebook-side="notebookSide"
            :notebook-tab="notebookTab"
            :notebook-visible="isNotebookVisible()"
            @update:open-menu="openMenu = $event"
            @action="handleMenuAction"
          />
          <WorkspaceTopbar
            :project-name="projectName"
            :has-pdf="!!pdf"
            :renaming-project="renamingProject"
            :rename-draft="renameDraft"
            @update:rename-draft="renameDraft = $event"
            @save-rename="renameProject"
            @start-rename="startRenameProject"
            @cancel-rename="cancelRenameProject"
          />
        </div>
        <div class="topbar-actions">
          <div v-if="pdf" class="topbar-counts" aria-label="Review counts">
            <UBadge class="count-strength" color="success" variant="subtle" size="sm" :aria-label="`${counts.strength} strengths`">
              <ThumbsUp :size="13" />
              <strong>{{ counts.strength }}</strong>
              <span class="topbar-count-label">Strengths</span>
            </UBadge>
            <UBadge class="count-weakness" color="error" variant="subtle" size="sm" :aria-label="`${counts.weakness} weaknesses`">
              <ThumbsDown :size="13" />
              <strong>{{ counts.weakness }}</strong>
              <span class="topbar-count-label">Weaknesses</span>
            </UBadge>
            <UBadge class="count-highlight" color="warning" variant="subtle" size="sm" :aria-label="`${counts.highlight} highlights`">
              <Highlighter :size="13" />
              <strong>{{ counts.highlight }}</strong>
              <span class="topbar-count-label">Highlights</span>
            </UBadge>
          </div>
        </div>
      </header>

      <UAlert v-if="storageWarning" color="warning" variant="subtle" title="Browser storage is unavailable" :description="storageWarningText" role="status" class="storage-warning" />

      <div ref="workspace" :class="['workspace', `view-${viewMode}`, { 'notebook-left': notebookSide === 'left' }]">
        <main class="reader-pane" :style="{ display: viewMode === 'panel' ? 'none' : 'flex' }">
          <ReaderToolbar
            :tools="annotationTools"
            :tool="tool"
            :current-page="currentPage"
            :page-count="pageCount"
            :zoom="zoom"
            :fit-mode="fitMode"
            @select-tool="tool = $event"
            @go-to-page="goToPage"
            @change-zoom="changeZoom"
            @fit-width="fitMode = 'width'; fitPdfToReader()"
          />

          <div ref="readerContent" class="reader-content">
            <div v-if="loading" class="loading-card"><div class="loading-spinner"></div><span>Preparing your paper…</span></div>
            <div v-else-if="pdf" class="pages-stack"><PdfPage v-for="number in pageCount" :key="`${fileKey}-${number}`" :pdf="pdf" :number="number" :zoom="zoom" :annotations="annotations" :tool="tool" :selected-id="selectedId" @create="createAnnotation" @select="selectAnnotation" @visible="currentPage = $event" /></div>
            <div v-else class="empty-reader"><div class="empty-icon"><FileText :size="34" :stroke-width="1.3" /></div><h2>Make room for a better review.</h2><p>Open a PDF or project file to continue reviewing.</p><UButton color="primary" variant="solid" size="md" @click="fileInput?.inputRef.value?.click()">Open a file <ArrowRight :size="16" /></UButton></div>
          </div>
        </main>

        <aside v-if="viewMode !== 'document'" :class="['notebook', { 'mobile-open': showMobileNotes || viewMode === 'panel', 'mobile-left': notebookSide === 'left' }]" :style="{ '--notebook-width': `${notebookWidth}px`, '--notebook-mobile-offset': notebookSide === 'left' ? '-100%' : '100%' }" aria-label="Review Panel">
          <div class="notebook-resize" role="separator" tabindex="0" aria-label="Resize review notebook" aria-orientation="vertical" :aria-valuemin="notebookWidthMinimum" :aria-valuenow="notebookWidth" :aria-valuemax="notebookWidthMaximum" :aria-valuetext="`${notebookWidth} pixels`" @pointerdown="startNotebookResize" @pointermove="moveNotebookResize" @pointerup="stopNotebookResize" @pointercancel="stopNotebookResize" @keydown="resizeNotebookWithKeyboard"><span></span></div>
          <div class="notebook-head"><div><h2>Review Panel</h2></div><UButton class="mobile-close" aria-label="Close review panel" color="neutral" variant="ghost" size="sm" @click="closeNotebook"><X :size="20" /></UButton></div>
          <UTabs
            :model-value="notebookTab"
            :items="notebookItems"
            :content="false"
            color="primary"
            variant="link"
            size="sm"
            class="notebook-tabs"
            :ui="{ root: 'w-full flex-col gap-0', list: 'shrink-0 gap-0 border-b border-default bg-transparent px-2 py-0', trigger: 'min-w-0 flex-1 rounded-none px-1 py-3 text-[11px]', indicator: 'bottom-0 h-0.5' }"
            aria-label="Notebook sections"
            @update:model-value="notebookTab = $event as typeof notebookTab"
          />
          <PaperOverviewPanel
            v-if="notebookTab === 'paper'"
            :available="!!pdf"
            :paper-summary="paperSummary"
            :overall-recommendation="overallRecommendation"
            :recommendation-items="recommendationItems"
            @update:paper-summary="paperSummary = $event"
            @update:overall-recommendation="overallRecommendation = $event"
            @add-general-comment="createAnnotation({ kind: 'comment' })"
          />
          <template v-if="notebookTab === 'notes'">
            <AnnotationListPanel
              :annotations="annotations"
              :filtered-annotations="filteredAnnotations"
              :selected-id="selectedId"
              :selected-bulk-ids="selectedBulkIds"
              :bulk-mode="bulkMode"
              :bulk-kind="bulkKind"
              :filter="filter"
              :query="query"
              :all-visible-selected="allVisibleSelected"
              :can-import="!!pdf"
              :counts="counts"
              :kinds="annotationKinds"
              @update:bulk-kind="bulkKind = $event"
              @update:filter="filter = $event"
              @update:query="query = $event"
              @toggle-visible-selection="toggleVisibleSelection"
              @apply-bulk-type="applyBulkType"
              @cancel-bulk-edit="cancelBulkEdit"
              @start-bulk-edit="bulkMode = true"
              @open-import="openImportComments"
              @select="selectAnnotation"
              @toggle-bulk="toggleBulkSelection"
              @edit="editAnnotation"
              @delete="deleteAnnotation"
            />
          </template>
          <template v-else-if="notebookTab === 'summary'">
            <ReviewSummaryPanel
              :file-name="fileName"
              :overall-recommendation="overallRecommendation"
              :paper-summary="paperSummary"
              :summary-groups="summaryGroups"
              :summary-copied="summaryCopied"
              :copy-disabled="!annotations.length && !overallRecommendation && !paperSummary.trim()"
              @copy="copySummary"
            />
          </template>
          <template v-else-if="notebookTab === 'related'">
            <RelatedPapersPanel
              :mode="relatedMode"
              :query="relatedQuery"
              :results="relatedResults"
              :papers="relatedPapers"
              :loading="relatedLoading"
              :error="relatedError"
              @update:query="relatedQuery = $event"
              @mode-change="setRelatedMode"
              @lookup="lookupRelated"
              @choose-pdf="relatedPdfInput?.inputRef.value?.click()"
              @add="addRelated"
              @remove="removeRelatedPaper($event.id)"
            />
            <div class="notebook-tip"><span class="tip-icon">✳</span><div><strong>Review context</strong><p>Related paper details are saved with this review and included in its export.</p></div></div>
          </template>
        </aside>
      </div>
    </div>

    <WorkspaceDialogs
      :export-open="showExportSettings"
      :exporting="exportingPdf"
      :export-options="exportOptions"
      :export-choices="pdfExportChoices"
      :import-open="showImportComments"
      :import-text="importCommentsText"
      :import-preview="importPreview"
      :import-sections="importSections"
      @update:export-open="showExportSettings = $event"
      @update:import-open="showImportComments = $event"
      @update:import-text="importCommentsText = $event"
      @update:export-option="updateExportOption"
      @export="exportCommentedPdf"
      @import="applyImportedComments"
    />

    <AnnotationComposer
      v-if="editing"
      :annotation="editing"
      :initial-text="composerInitialText"
      :kinds="annotationKinds"
      @close="closeNoteEditor"
      @save="saveAnnotation"
    />

    <UInput ref="fileInput" class="sr-only" type="file" accept="application/pdf,.pdf,application/json,.json" @change="chooseFile" />
    <UInput class="sr-only" type="file" accept="application/json,.json" @change="importReview" />
    <UInput ref="relatedPdfInput" class="sr-only" type="file" accept="application/pdf,.pdf" @change="addRelatedPdf" />
  </div>
</template>
