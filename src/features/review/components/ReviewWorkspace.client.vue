<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type ComponentPublicInstance, type ShallowRef } from 'vue'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ArrowDownToLine, ArrowRight, Check, ChevronDown, CircleHelp, Ellipsis, ExternalLink, FileText, Filter, Flag, Highlighter, MessageCircle, MessageSquare, Pencil, Plus, Search, Sparkles, SpellCheck, ThumbsDown, ThumbsUp, Trash2, UploadCloud, X } from 'lucide-vue-next'
import PdfPage from './PdfPage.vue'
import AnnotationComposer from './AnnotationComposer.vue'
import ReaderToolbar from './ReaderToolbar.vue'
import AnnotationCard from './AnnotationCard.vue'
import ReviewSummaryPanel from './ReviewSummaryPanel.vue'
import { useRelatedPapers } from '../composables/useRelatedPapers.ts'
import { useReviewProject } from '../composables/useReviewProject.ts'
import { usePdfExport } from '../composables/usePdfExport.ts'
import { useAnnotationActions } from '../composables/useAnnotationActions.ts'
import { useProjectRegistry } from '../composables/useProjectRegistry.ts'
import { formatReviewSummary, summarySections } from '../reviewSummary.ts'
import { parseReviewComments } from '../importReviewComments.ts'
import { voiceAudioSource } from '../voiceComment.ts'
import { recommendationGroups } from '../recommendation.ts'
import type { Annotation, AnnotationKind } from '../domain.ts'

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
const openMenu = ref<string | null>(null)
const recentOpen = ref(false)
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
  recentOpen.value = false
}

function openPdfPicker() {
  fileInput.value?.inputRef.value?.click()
  closeMenus()
}

function openProjectPicker() {
  document.querySelector<HTMLInputElement>('input[type="file"][accept="application/json,.json"]')?.click()
  closeMenus()
}

function toggleMenu(name: string) {
  if (openMenu.value === name) closeMenus()
  else {
    closeMenus()
    openMenu.value = name
  }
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
const bulkKindItems = computed(() => Object.entries(kinds).map(([value, kind]) => ({ label: kind.label, value })))
const activeFilterLabel = computed(() => filter.value === 'all' ? 'All annotations' : kinds[filter.value as AnnotationKind].label)
const filterMenuItems = computed(() => {
  const option = (value: 'all' | AnnotationKind, label: string, count: number) => ({
    label: `${filter.value === value ? '✓ ' : ''}${label} (${count})`,
    onSelect: () => { filter.value = value }
  })

  return [
    { type: 'label' as const, label: 'Annotations' },
    option('all', 'All annotations', annotations.value.length),
    { type: 'separator' as const },
    { type: 'label' as const, label: 'Concerns' },
    option('major', kinds.major.label, counts.value.major),
    option('minor', kinds.minor.label, counts.value.minor),
    option('typo', kinds.typo.label, counts.value.typo),
    option('weakness', kinds.weakness.label, counts.value.weakness),
    option('question', kinds.question.label, counts.value.question),
    { type: 'separator' as const },
    { type: 'label' as const, label: 'Other' },
    option('comment', kinds.comment.label, counts.value.comment),
    option('strength', kinds.strength.label, counts.value.strength),
    option('highlight', kinds.highlight.label, counts.value.highlight)
  ]
})
const noteActionsMenuItems = computed(() => [
  { label: 'Import text', disabled: !pdf.value, onSelect: openImportComments },
  { type: 'separator' as const },
  {
    label: bulkMode.value ? 'Cancel bulk edit' : 'Bulk edit',
    disabled: !annotations.value.length && !bulkMode.value,
    onSelect: () => bulkMode.value ? cancelBulkEdit() : bulkMode.value = true
  }
])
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
          <nav class="app-menu-bar" aria-label="Application menus">
          <UPopover :open="openMenu === 'file'" :ui="{ content: 'p-1' }" @update:open="value => value ? toggleMenu('file') : closeMenus()">
            <UButton class="file-menu-trigger" :aria-expanded="openMenu === 'file'" color="neutral" variant="ghost" size="sm">File <ChevronDown :size="14" /></UButton>
            <template #content>
              <div class="file-menu-panel" role="group" aria-label="File actions">
              <UButton color="neutral" variant="ghost" size="sm" @click="openPdfPicker">Open… <span>⌘O</span></UButton>
              <UButton color="neutral" variant="ghost" size="sm" @click="openProjectPicker">Open project…</UButton>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="closePdf">Close</UButton>
              <UButton color="neutral" variant="ghost" size="sm" @click="openPdfPicker">New project…</UButton>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="openImportComments">Import comments…</UButton>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="duplicateProject">Duplicate current project</UButton>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="startRenameProject">Rename current project…</UButton>
              <UButton :aria-expanded="recentOpen" color="neutral" variant="ghost" size="sm" @click="recentOpen = !recentOpen">Recent projects <span>{{ recentOpen ? '▴' : '▾' }}</span></UButton>
              <div v-if="recentOpen" class="recent-list"><div v-if="!projects.length" class="recent-empty">No saved projects</div><UButton v-for="entry in projects" :key="entry.id" :title="`${entry.name} · ${entry.pdfName}`" :aria-current="entry.id === fileKey ? 'page' : undefined" color="neutral" variant="ghost" size="sm" @click="openProject(entry)"><FileText :size="14" /><span class="project-list-name">{{ entry.name }}</span><Check v-if="entry.id === fileKey" :size="13" /></UButton></div>
              <div class="file-menu-divider"></div>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="saveReview">Save <span>⌘S</span></UButton>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="saveAsReview">Save As… <span>⇧⌘S</span></UButton>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="exportReview">Save copy…</UButton>
              <div class="file-menu-divider"></div>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="openExportSettings">Export commented PDF…</UButton>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="exportTextSummary">Export text summary…</UButton>
              </div>
            </template>
          </UPopover>
          <UPopover :open="openMenu === 'view'" :ui="{ content: 'p-1' }" @update:open="value => value ? toggleMenu('view') : closeMenus()">
            <UButton class="file-menu-trigger" :aria-expanded="openMenu === 'view'" color="neutral" variant="ghost" size="sm">View <ChevronDown :size="14" /></UButton>
            <template #content>
              <div class="file-menu-panel" role="group" aria-label="View options">
              <UButton :aria-pressed="viewMode === 'split'" color="neutral" variant="ghost" size="sm" @click="setViewMode('split')">Side by side <Check v-if="viewMode === 'split'" :size="14" /></UButton>
              <UButton :aria-pressed="viewMode === 'document'" color="neutral" variant="ghost" size="sm" @click="setViewMode('document')">Document only <Check v-if="viewMode === 'document'" :size="14" /></UButton>
              <UButton :aria-pressed="viewMode === 'panel'" color="neutral" variant="ghost" size="sm" @click="setViewMode('panel')">Side panel only <Check v-if="viewMode === 'panel'" :size="14" /></UButton>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="closeMenus(); fitMode = 'width'; fitPdfToReader()">Fit PDF to width <Check v-if="fitMode === 'width'" :size="14" /></UButton>
              <div class="file-menu-divider"></div>
              <UButton :aria-pressed="notebookSide === 'left'" color="neutral" variant="ghost" size="sm" @click="setNotebookSide('left')">Panel on left <Check v-if="notebookSide === 'left'" :size="14" /></UButton>
              <UButton :aria-pressed="notebookSide === 'right'" color="neutral" variant="ghost" size="sm" @click="setNotebookSide('right')">Panel on right <Check v-if="notebookSide === 'right'" :size="14" /></UButton>
              <div class="file-menu-divider"></div>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="closeMenus(); changeZoom(.1)">Zoom in <span>+</span></UButton>
              <UButton :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="closeMenus(); changeZoom(-.1)">Zoom out <span>−</span></UButton>
              </div>
            </template>
          </UPopover>
          <UPopover :open="openMenu === 'window'" :ui="{ content: 'p-1' }" @update:open="value => value ? toggleMenu('window') : closeMenus()">
            <UButton class="file-menu-trigger" :aria-expanded="openMenu === 'window'" color="neutral" variant="ghost" size="sm">Window <ChevronDown :size="14" /></UButton>
            <template #content>
              <div class="file-menu-panel" role="group" aria-label="Window actions">
              <UButton color="neutral" variant="ghost" size="sm" @click="closeMenus(); toggleNotebook()">{{ isNotebookVisible() ? 'Hide notebook' : 'Show notebook' }} <Check v-if="isNotebookVisible()" :size="14" /></UButton>
              <div class="file-menu-divider"></div>
              <UButton color="neutral" variant="ghost" size="sm" @click="closeMenus(); openNotebookTab('notes')">Notes <Check v-if="isNotebookVisible() && notebookTab === 'notes'" :size="14" /></UButton>
              <UButton color="neutral" variant="ghost" size="sm" @click="closeMenus(); openNotebookTab('summary')">Summary <Check v-if="isNotebookVisible() && notebookTab === 'summary'" :size="14" /></UButton>
              <UButton color="neutral" variant="ghost" size="sm" @click="closeMenus(); openNotebookTab('paper')">General <Check v-if="isNotebookVisible() && notebookTab === 'paper'" :size="14" /></UButton>
              <UButton color="neutral" variant="ghost" size="sm" @click="closeMenus(); openNotebookTab('related')">Related papers <Check v-if="isNotebookVisible() && notebookTab === 'related'" :size="14" /></UButton>
              </div>
            </template>
          </UPopover>
          </nav>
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
          <section v-if="notebookTab === 'paper'" class="paper-overview" aria-label="Paper-wide review">
            <div class="paper-overview-heading">
              <h3>Paper-wide review</h3>
              <span class="paper-overview-save"><Check :size="13" /> Saved automatically</span>
            </div>
            <div class="paper-overview-fields">
              <label for="paper-summary-text">Paper summary</label>
              <UTextarea id="paper-summary-text" v-model="paperSummary" :disabled="!pdf" :rows="5" placeholder="Summarize the paper’s goal, method, and findings…" />
              <label for="overall-recommendation">Overall recommendation</label>
              <USelect id="overall-recommendation" v-model="overallRecommendation" class="recommendation-select" :items="recommendationItems" :disabled="!pdf" placeholder="No recommendation yet" />
            </div>
            <UButton class="add-general-comment" type="button" :disabled="!pdf" color="neutral" variant="ghost" size="sm" @click="createAnnotation({ kind: 'comment' })"><Plus :size="15" /> Add general comment</UButton>
          </section>
          <template v-if="notebookTab === 'notes'">
          <div class="notebook-section-title"><span>ANNOTATIONS <b>{{ annotations.length }}</b></span><div class="note-section-actions"><UDropdownMenu :items="filterMenuItems" :content="{ align: 'end', side: 'bottom', sideOffset: 6 }"><UButton color="neutral" variant="outline" size="sm"><Filter :size="14" /> {{ activeFilterLabel }} <ChevronDown :size="13" /></UButton></UDropdownMenu><UDropdownMenu :items="noteActionsMenuItems" :content="{ align: 'end', side: 'bottom', sideOffset: 6 }"><UButton aria-label="Annotation actions" color="neutral" variant="ghost" size="sm"><Ellipsis :size="17" /></UButton></UDropdownMenu></div></div>
          <label class="note-search"><Search :size="16" /><UInput v-model="query" type="search" placeholder="Search your notes" aria-label="Search notes" /></label>
          <div v-if="bulkMode" class="bulk-edit-bar"><UButton class="bulk-select-all" :disabled="!filteredAnnotations.length" color="neutral" variant="ghost" size="sm" @click="toggleVisibleSelection">{{ allVisibleSelected ? 'Deselect shown' : 'Select all shown' }}</UButton><span>{{ selectedBulkIds.length }} selected</span><label class="sr-only" for="bulk-kind">Change type to</label><USelect id="bulk-kind" v-model="bulkKind" class="bulk-kind-select" :items="bulkKindItems" placeholder="Change type to…" /><UButton class="bulk-apply" :disabled="!selectedBulkIds.length || !bulkKind" color="neutral" variant="ghost" size="sm" @click="applyBulkType">Apply</UButton></div>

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
              @select="selectAnnotation"
              @toggle-bulk="toggleBulkSelection"
              @edit="editAnnotation"
              @delete="deleteAnnotation"
            />
          </div>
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
            <div class="related-content">
              <div class="related-intro"><h3>Keep useful papers close.</h3><p>Add references you want to compare, cite, or revisit during your review.</p></div>
              <div class="related-mode"><UButton :class="{ active: relatedMode === 'doi' }" :color="relatedMode === 'doi' ? 'primary' : 'neutral'" :variant="relatedMode === 'doi' ? 'soft' : 'ghost'" size="sm" @click="relatedMode = 'doi'; relatedResults = []; relatedError = ''">DOI</UButton><UButton :class="{ active: relatedMode === 'title' }" :color="relatedMode === 'title' ? 'primary' : 'neutral'" :variant="relatedMode === 'title' ? 'soft' : 'ghost'" size="sm" @click="relatedMode = 'title'; relatedResults = []; relatedError = ''">Title</UButton><UButton :class="{ active: relatedMode === 'pdf' }" :color="relatedMode === 'pdf' ? 'primary' : 'neutral'" :variant="relatedMode === 'pdf' ? 'soft' : 'ghost'" size="sm" @click="relatedMode = 'pdf'; relatedResults = []; relatedError = ''">PDF</UButton></div>
              <form v-if="relatedMode !== 'pdf'" class="related-form" @submit.prevent="lookupRelated"><label for="related-query">{{ relatedMode === 'doi' ? 'PAPER DOI' : 'PAPER TITLE' }}</label><div><UInput id="related-query" v-model="relatedQuery" :placeholder="relatedMode === 'doi' ? '10.1145/…' : 'Search by paper title'" /><UButton type="submit" :disabled="relatedLoading || !relatedQuery.trim()" color="neutral" variant="ghost" size="sm"><Search :size="15" /> Find</UButton></div></form>
              <div v-else class="related-upload"><FileText :size="24" /><p>Choose a PDF to add its citation details. The file stays on your device.</p><UButton :disabled="relatedLoading" color="neutral" variant="ghost" size="sm" @click="relatedPdfInput?.inputRef.value?.click()"><UploadCloud :size="15" /> Choose PDF</UButton></div>
              <p v-if="relatedLoading" class="related-status" role="status" aria-live="polite">Looking up paper details…</p><p v-if="relatedError" class="related-error" role="alert">{{ relatedError }}</p>
              <div v-if="relatedResults.length" class="related-results"><h4>SEARCH RESULTS</h4><article v-for="paper in relatedResults" :key="paper.id" class="related-card"><strong>{{ paper.title }}</strong><p>{{ paper.authors || 'Author details unavailable' }}<span v-if="paper.year"> · {{ paper.year }}</span></p><small v-if="paper.venue">{{ paper.venue }}</small><UButton color="neutral" variant="ghost" size="sm" @click="addRelated(paper)"><Plus :size="14" /> Add paper</UButton></article></div>
              <div class="related-list"><h4>IN YOUR REVIEW <span>{{ relatedPapers.length }}</span></h4><div v-if="!relatedPapers.length" class="related-empty">No related papers yet. Add one by DOI, title, or PDF.</div><article v-for="paper in relatedPapers" :key="paper.id" class="related-card saved"><strong>{{ paper.title }}</strong><p>{{ paper.authors || paper.fileName || 'Author details unavailable' }}<span v-if="paper.year"> · {{ paper.year }}</span></p><small>{{ paper.venue || paper.doi || paper.source }}</small><div class="related-card-actions"><a v-if="paper.url" :href="paper.url" target="_blank" rel="noopener noreferrer">Open DOI <ExternalLink :size="12" /></a><UButton :aria-label="`Remove ${paper.title}`" color="neutral" variant="ghost" size="sm" @click="relatedPapers = relatedPapers.filter(item => item.id !== paper.id)"><Trash2 :size="14" /></UButton></div></article></div>
            </div>
            <div class="notebook-tip"><span class="tip-icon">✳</span><div><strong>Review context</strong><p>Related paper details are saved with this review and included in its export.</p></div></div>
          </template>
        </aside>
      </div>
    </div>

    <UModal v-if="showExportSettings" v-model:open="showExportSettings" title="Customize report" :dismissible="!exportingPdf" :ui="{ content: 'w-[min(40rem,calc(100vw-2rem))] max-w-none border-0 bg-transparent p-0 shadow-none' }">
      <template #content>
      <div class="export-dialog">
        <div class="export-dialog-top"><span>PDF REPORT</span><UButton type="button" aria-label="Close export settings" :disabled="exportingPdf" color="neutral" variant="ghost" size="sm" @click="showExportSettings = false"><X :size="19" /></UButton></div>
        <h2>Customize report</h2>
        <p>Choose what to include in this PDF. These settings are saved in this browser.</p>
        <div class="export-options">
          <label v-for="choice in pdfExportChoices" :key="choice.key" class="export-option"><UCheckbox v-model="exportOptions[choice.key]" :disabled="exportingPdf" /><span><strong>{{ choice.label }}</strong><small>{{ choice.detail }}</small></span></label>
        </div>
        <div class="export-dialog-actions"><UButton type="button" class="cancel-button" :disabled="exportingPdf" color="neutral" variant="ghost" size="sm" @click="showExportSettings = false">Cancel</UButton><UButton type="button" :disabled="exportingPdf" color="primary" variant="solid" size="sm" @click="exportCommentedPdf"><ArrowDownToLine :size="16" /> {{ exportingPdf ? 'Exporting…' : 'Export PDF' }}</UButton></div>
      </div>
      </template>
    </UModal>

    <UModal v-if="showImportComments" v-model:open="showImportComments" title="Import comments" :ui="{ content: 'w-[min(48rem,calc(100vw-2rem))] max-w-none border-0 bg-transparent p-0 shadow-none' }">
      <template #content>
      <div class="export-dialog import-dialog">
        <div class="export-dialog-top"><span>REVIEW NOTES</span><UButton type="button" aria-label="Close comment import" color="neutral" variant="ghost" size="sm" @click="showImportComments = false"><X :size="19" /></UButton></div>
        <h2>Import comments</h2>
        <p>Paste sections such as Strengths (5) and Major comments (4), with one • bullet per comment. Imported notes attach to the paper title; existing notes stay in place.</p>
        <label for="import-comments-text">REVIEW TEXT</label>
        <UTextarea id="import-comments-text" v-model="importCommentsText" spellcheck="false" placeholder="Strengths (2)&#10;• Clear motivation.&#10;• Useful evaluation.&#10;&#10;Questions (1)&#10;• Which data split was used?" />
        <div v-if="importPreview.error" class="import-feedback error" role="alert">{{ importPreview.error }}</div>
        <div v-else-if="importPreview.notes.length" class="import-preview" role="status"><strong>{{ importPreview.notes.length }} {{ importPreview.notes.length === 1 ? 'comment' : 'comments' }} ready</strong><span v-for="section in importSections" :key="section.kind">{{ section.title }} {{ section.count }}</span></div>
        <div v-if="importPreview.warnings.length" class="import-feedback" role="status">{{ importPreview.warnings.join(' ') }} The bullets will be imported as shown.</div>
        <div class="export-dialog-actions"><UButton type="button" color="neutral" variant="outline" size="sm" @click="showImportComments = false">Cancel</UButton><UButton type="button" :disabled="!importPreview.notes.length || !!importPreview.error" color="primary" variant="solid" size="sm" @click="applyImportedComments"><UploadCloud :size="16" /> Import {{ importPreview.notes.length || '' }} {{ importPreview.notes.length === 1 ? 'comment' : 'comments' }}</UButton></div>
      </div>
      </template>
    </UModal>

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
