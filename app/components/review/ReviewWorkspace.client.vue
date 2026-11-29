<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type ComponentPublicInstance, type ShallowRef } from 'vue'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ArrowRight, Check, CircleHelp, FileText, Flag, Highlighter, MessageCircle, MessageSquare, Pencil, Search, SpellCheck, ThumbsDown, ThumbsUp, X } from 'lucide-vue-next'
import PdfPage from './PdfPage.vue'
import AnnotationComposer from './AnnotationComposer.vue'
import ReaderToolbar from './ReaderToolbar.vue'
import AnnotationListPanel from './AnnotationListPanel.vue'
import ReviewSummaryPanel from './ReviewSummaryPanel.vue'
import WorkspaceMenus from './WorkspaceMenus.vue'
import WorkspaceDialogs from './WorkspaceDialogs.vue'
import PaperOverviewPanel from './PaperOverviewPanel.vue'
import RelatedPapersPanel from './RelatedPapersPanel.vue'
import type { WorkspaceMenuAction, WorkspaceMenuName } from '../../features/review/types/workspace.ts'
import { useRelatedPapers } from '../../composables/review/useRelatedPapers.ts'
import { useReviewProject } from '../../composables/review/useReviewProject.ts'
import { usePdfExport } from '../../composables/review/usePdfExport.ts'
import { useAnnotationActions } from '../../composables/review/useAnnotationActions.ts'
import { useProjectRegistry } from '../../composables/review/useProjectRegistry.ts'
import { formatReviewSummary, summarySections } from '../../features/review/data/reviewSummary.ts'
import { parseReviewComments } from '../../features/review/data/importReviewComments.ts'
import { recommendationGroups } from '../../features/review/data/recommendation.ts'
import type { Annotation, AnnotationKind } from '../../features/review/types/domain.ts'

interface FilePickerWindow extends Window {
  showSaveFilePicker?: (options: { suggestedName: string; types: Array<{ description: string; accept: Record<string, string[]> }> }) => Promise<FileSystemFileHandle>
}
type NuxtFileInput = ComponentPublicInstance & {
  inputRef: Readonly<ShallowRef<HTMLInputElement | null>>
}
const { relatedPapers, relatedMode, relatedQuery, relatedResults, relatedLoading, relatedError, sanitizeRelated, lookupRelated, addRelated, addRelatedPdf } = useRelatedPapers()
const toast = useToast()
let storageWarningShown = false
const storageWarning = ref(false)
const storageWarningText = 'Browser storage is unavailable. Your review can stay open, but changes and project history may not be saved.'
const NOTEBOOK_WIDTH_KEY = 'paper-review:notebook-width'
const VIEW_MODE_KEY = 'paper-review:view-mode'
const NOTEBOOK_SIDE_KEY = 'paper-review:notebook-side'
const MOBILE_NOTEBOOK_QUERY = '(max-width: 900px)'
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
const viewMode = ref<'split' | 'document' | 'panel'>(readViewMode())
const notebookWidth = ref(readNotebookWidth())
const notebookWidthMinimum = 240
const notebookWidthMaximum = ref(720)
const notebookSide = ref(readNotebookSide())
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
let pinchStartDistance = 0
let pinchStartZoom = 1
let readerResizeObserver: ResizeObserver | null = null
let workspaceResizeObserver: ResizeObserver | null = null

function readNotebookWidth() {
  const saved = Number(readBrowserStorage('paper-review:notebook-width'))
  return Number.isFinite(saved) && saved >= 280 && saved <= 720 ? saved : 330
}

function readViewMode(): 'split' | 'document' | 'panel' {
  const saved = readBrowserStorage('paper-review:view-mode')
  return saved === 'document' || saved === 'panel' ? saved : 'split'
}

function readNotebookSide(): 'left' | 'right' {
  return readBrowserStorage(NOTEBOOK_SIDE_KEY) === 'left' ? 'left' : 'right'
}

function readBrowserStorage(key: string): string | null {
  try { return window.localStorage.getItem(key) }
  catch {
    reportStorageIssue()
    return null
  }
}

function writeBrowserStorage(key: string, value: string): boolean {
  try { window.localStorage.setItem(key, value); return true }
  catch {
    reportStorageIssue()
    return false
  }
}

function removeBrowserStorage(key: string): boolean {
  try { window.localStorage.removeItem(key); return true }
  catch {
    reportStorageIssue()
    return false
  }
}

function reportStorageIssue() {
  if (storageWarningShown) return
  storageWarningShown = true
  storageWarning.value = true
}

function setNotebookWidth(width: number) {
  const availableWidth = workspace.value?.clientWidth || window.innerWidth
  const maximum = Math.max(240, Math.min(720, Math.floor(availableWidth * 0.42), availableWidth - 360))
  notebookWidthMaximum.value = maximum
  notebookWidth.value = Math.round(Math.max(240, Math.min(maximum, width)))
  writeBrowserStorage(NOTEBOOK_WIDTH_KEY, String(notebookWidth.value))
}

watch(error, message => {
  if (!message) return
  toast.add({ title: message, color: 'error' })
  error.value = ''
})
watch(storageError, message => {
  if (message) {
    storageWarningShown = true
    storageWarning.value = true
  }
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
  notebookSide.value = side
  writeBrowserStorage(NOTEBOOK_SIDE_KEY, side)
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

const kinds = {
  comment: { label: 'Comment', icon: MessageCircle },
  major: { label: 'Major comment', icon: Flag },
  minor: { label: 'Minor comment', icon: MessageSquare },
  typo: { label: 'Typo', icon: SpellCheck },
  highlight: { label: 'Highlight', icon: Highlighter },
  strength: { label: 'Strength', icon: ThumbsUp },
  weakness: { label: 'Weakness', icon: ThumbsDown },
  question: { label: 'Question', icon: CircleHelp }
}
const kindColors: Record<AnnotationKind, 'neutral' | 'error' | 'warning' | 'success' | 'info' | 'primary' | 'secondary'> = {
  comment: 'info',
  major: 'error',
  minor: 'warning',
  typo: 'secondary',
  highlight: 'warning',
  strength: 'success',
  weakness: 'error',
  question: 'primary'
}
const tools: Array<{ id: AnnotationKind | 'navigate'; label: string; icon: typeof Search }> = [
  { id: 'navigate', label: 'Read', icon: Search },
  { id: 'comment', label: 'Comment', icon: MessageCircle },
  { id: 'major', label: 'Major', icon: Flag },
  { id: 'minor', label: 'Minor', icon: MessageSquare },
  { id: 'typo', label: 'Typo', icon: SpellCheck },
  { id: 'highlight', label: 'Highlight', icon: Highlighter },
  { id: 'strength', label: 'Strength', icon: ThumbsUp },
  { id: 'weakness', label: 'Weakness', icon: ThumbsDown },
  { id: 'question', label: 'Question', icon: CircleHelp }
]
const {
  annotations, selectedId, selectedBulkIds, bulkMode, bulkKind, filter, query, editing,
  composerInitialText, tool, filteredAnnotations, allVisibleSelected, counts,
  closeNoteEditor, createAnnotation, saveAnnotation, editAnnotation, deleteAnnotation,
  cancelBulkEdit, toggleBulkSelection, toggleVisibleSelection, applyBulkType,
  selectAnnotation: selectAnnotationState
} = useAnnotationActions({
  kinds,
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

function showSaved(message: string) {
  toast.add({ title: message, color: 'success' })
}

function downloadFile(data: BlobPart, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function saveReview() {
  closeMenus()
  if (!pdf.value) return
  save()
  if (!saveHandle.value) return saveAsReview()
  try {
    const writable = await saveHandle.value.createWritable()
    await writable.write(reviewJson())
    await writable.close()
    showSaved('Review saved')
  } catch { error.value = 'The review file could not be saved. Try Save As.' }
}

async function saveAsReview() {
  closeMenus()
  if (!pdf.value) return
  if ((window as FilePickerWindow).showSaveFilePicker) {
    try {
      const handle = await (window as FilePickerWindow).showSaveFilePicker!({ suggestedName: reviewFilename(), types: [{ description: 'Review JSON', accept: { 'application/json': ['.json'] } }] })
      const writable = await handle.createWritable()
      await writable.write(reviewJson())
      await writable.close()
      saveHandle.value = handle
      showSaved('Review saved')
    } catch (cause) { if (!(cause instanceof DOMException) || cause.name !== 'AbortError') error.value = 'The review file could not be saved.' }
  } else {
    exportReview()
    showSaved('Review downloaded')
  }
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') { closeMenus(); if (!exportingPdf.value) showExportSettings.value = false; showImportComments.value = false; if (editing.value) closeNoteEditor(); return }
  if (!(event.metaKey || event.ctrlKey)) return
  if (event.key.toLowerCase() === 'o') { event.preventDefault(); fileInput.value?.inputRef.value?.click() }
  if (event.key.toLowerCase() === 's' && pdf.value) { event.preventDefault(); if (event.shiftKey) saveAsReview(); else saveReview() }
}

function goToPage(page: number) {
  currentPage.value = Math.min(pageCount.value, Math.max(1, page))
  nextTick(() => {
    const reader = readerContent.value
    const pageElement = reader?.querySelector<HTMLElement>(`[data-page="${currentPage.value}"]`)
    if (!reader || !pageElement) return
    const offset = pageElement.getBoundingClientRect().top - reader.getBoundingClientRect().top
    reader.scrollTo({ top: reader.scrollTop + offset, behavior: 'smooth' })
  })
}

function changeZoom(amount: number) { fitMode.value = 'manual'; setZoom(zoom.value + amount) }
function setZoom(value: number) { zoom.value = Math.min(2.5, Math.max(.5, Math.round(value * 100) / 100)) }
function fitPdfToReader() {
  if (fitMode.value !== 'width' || !readerContent.value || !pageBaseWidth.value) return
  const inset = window.matchMedia('(max-width: 620px)').matches ? 30 : 68
  setZoom((readerContent.value.clientWidth - inset) / pageBaseWidth.value)
}
function setViewMode(mode: 'split' | 'document' | 'panel') {
  viewMode.value = mode
  writeBrowserStorage(VIEW_MODE_KEY, mode)
  showMobileNotes.value = mode === 'panel'
  closeMenus()
  nextTick(fitPdfToReader)
}
function toggleNotebook() {
  if (window.matchMedia(MOBILE_NOTEBOOK_QUERY).matches && viewMode.value === 'split') {
    showMobileNotes.value = !showMobileNotes.value
  } else {
    setViewMode(viewMode.value === 'document' ? 'split' : 'document')
  }
}
function isNotebookVisible() {
  return viewMode.value === 'panel' || (viewMode.value === 'split' && (!window.matchMedia(MOBILE_NOTEBOOK_QUERY).matches || showMobileNotes.value))
}
function closeNotebook() {
  if (viewMode.value === 'panel' || !window.matchMedia(MOBILE_NOTEBOOK_QUERY).matches) {
    setViewMode('document')
    return
  }
  showMobileNotes.value = false
}
function openNotebookTab(tab: string) {
  notebookTab.value = tab
  if (viewMode.value === 'document') setViewMode('split')
  if (window.matchMedia(MOBILE_NOTEBOOK_QUERY).matches) showMobileNotes.value = true
}
function handlePdfWheel(event: WheelEvent) {
  if (!event.ctrlKey) return
  event.preventDefault()
  fitMode.value = 'manual'
  setZoom(zoom.value * Math.exp(-event.deltaY * .008))
}
function touchDistance(touches: TouchList) {
  const first = touches[0]
  const second = touches[1]
  if (!first || !second) return 0
  return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
}
function handlePdfTouchStart(event: TouchEvent) {
  if (event.touches.length !== 2) return
  pinchStartDistance = touchDistance(event.touches)
  pinchStartZoom = zoom.value
  fitMode.value = 'manual'
}
function handlePdfTouchMove(event: TouchEvent) {
  if (event.touches.length !== 2 || !pinchStartDistance) return
  event.preventDefault()
  setZoom(pinchStartZoom * touchDistance(event.touches) / pinchStartDistance)
}
function handlePdfTouchEnd(event: TouchEvent) { if (event.touches.length < 2) pinchStartDistance = 0 }
function handleOutsideWheel(event: WheelEvent) {
  const target = event.target
  if (target instanceof Element && (readerContent.value?.contains(target) || target.closest('.notes-list, .summary-content, .related-content, .paper-overview'))) return
  event.preventDefault()
}

async function copySummary() {
  try {
    await navigator.clipboard.writeText(summaryText.value)
    summaryCopied.value = true
    setTimeout(() => { summaryCopied.value = false }, 2500)
  } catch { error.value = 'The summary could not be copied. Select the text and copy it manually.' }
}

function exportReview() {
  downloadFile(reviewJson(), 'application/json', reviewFilename())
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
          <form v-if="renamingProject" class="project-title-edit" @submit.prevent="renameProject">
            <UInput v-model="renameDraft" :ui="{ base: 'project-rename-input' }" aria-label="Project name" maxlength="100" @keydown.esc="cancelRenameProject" />
            <UButton type="submit" aria-label="Save project name" :disabled="!renameDraft.trim()" color="primary" variant="ghost" size="sm"><Check :size="15" /></UButton>
            <UButton type="button" aria-label="Cancel project rename" color="neutral" variant="ghost" size="sm" @click="cancelRenameProject"><X :size="15" /></UButton>
          </form>
          <div v-else class="project-title-area">
            <div class="topbar-title" :title="projectName || 'PeerMage'">{{ projectName || 'PeerMage' }}</div>
            <UButton v-if="pdf" aria-label="Rename project" title="Rename project" color="neutral" variant="ghost" size="xs" @click="startRenameProject"><Pencil :size="13" /></UButton>
          </div>
        </div>
          <div class="topbar-actions"><div v-if="pdf" class="topbar-counts" aria-label="Review counts"><UBadge class="count-strength" color="success" variant="subtle" size="sm" :aria-label="`${counts.strength} strengths`"><ThumbsUp :size="13" /><strong>{{ counts.strength }}</strong><span class="topbar-count-label">Strengths</span></UBadge><UBadge class="count-weakness" color="error" variant="subtle" size="sm" :aria-label="`${counts.weakness} weaknesses`"><ThumbsDown :size="13" /><strong>{{ counts.weakness }}</strong><span class="topbar-count-label">Weaknesses</span></UBadge><UBadge class="count-highlight" color="warning" variant="subtle" size="sm" :aria-label="`${counts.highlight} highlights`"><Highlighter :size="13" /><strong>{{ counts.highlight }}</strong><span class="topbar-count-label">Highlights</span></UBadge></div></div>
      </header>

      <UAlert v-if="storageWarning" color="warning" variant="subtle" title="Browser storage is unavailable" :description="storageWarningText" role="status" class="storage-warning" />

      <div ref="workspace" :class="['workspace', `view-${viewMode}`, { 'notebook-left': notebookSide === 'left' }]">
        <main class="reader-pane" :style="{ display: viewMode === 'panel' ? 'none' : 'flex' }">
          <ReaderToolbar
            :tools="tools"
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
              :kinds="kinds"
              :kind-colors="kindColors"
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
      :kinds="kinds"
      @close="closeNoteEditor"
      @save="saveAnnotation"
    />

    <UInput ref="fileInput" class="sr-only" type="file" accept="application/pdf,.pdf,application/json,.json" @change="chooseFile" />
    <UInput class="sr-only" type="file" accept="application/json,.json" @change="importReview" />
    <UInput ref="relatedPdfInput" class="sr-only" type="file" accept="application/pdf,.pdf" @change="addRelatedPdf" />
  </div>
</template>
