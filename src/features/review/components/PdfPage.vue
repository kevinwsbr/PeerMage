<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { TextLayer } from 'pdfjs-dist'
import { Check, ChevronDown, CircleHelp, Flag, Highlighter, MessageCircle, MessageSquare, Mic, SpellCheck, ThumbsDown, ThumbsUp, X } from 'lucide-vue-next'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { findQuoteOffsets, normalizeQuotedText } from '../quoteText.ts'
import type { Annotation, AnnotationAnchor, AnnotationKind, NormalizedPoint, PageMark } from '../domain.ts'
import type { Component } from 'vue'

const props = defineProps<{
  pdf: PDFDocumentProxy | null
  number: number
  zoom: number
  annotations: Annotation[]
  tool: AnnotationKind | 'navigate'
  selectedId: string | null
}>()
const emit = defineEmits<{
  create: [annotation: Partial<Annotation> & { kind: AnnotationKind; page: number }]
  select: [id: string]
  visible: [page: number]
}>()
const canvas = ref<HTMLCanvasElement | null>(null)
const pageEl = ref<HTMLElement | null>(null)
const textLayerEl = ref<HTMLDivElement | null>(null)
const size = ref({ width: 612, height: 792 })
const renderError = ref<string | null>(null)
const marks = ref<PageMark[]>([])
const selection = ref<{
  anchor?: Annotation['anchor']
  rect?: Annotation['rect']
  quote: string
  rects: Array<{ x: number; y: number; w: number; h: number }>
  left: number
  top: number
} | null>(null)
const areaDraft = ref<{ x: number; y: number; w: number; h: number } | null>(null)
const noteBody = ref('')
const chosenKind = ref<AnnotationKind | null>(null)
let renderTask: { cancel(): void; promise: Promise<unknown> } | null = null
let textLayer: TextLayer | null = null
let textDivs: HTMLDivElement[] = []
let renderVersion = 0
let observer: IntersectionObserver | null = null
let gestureStart: { x: number; y: number } | null = null
let justSelectedText = false

const pageAnnotations = computed(() => props.annotations.filter(a => a.page === props.number))
const kinds: Array<{ id: AnnotationKind; label: string; icon: Component }> = [
  { id: 'highlight', label: 'Highlight', icon: Highlighter },
  { id: 'comment', label: 'Comment', icon: MessageCircle },
  { id: 'major', label: 'Major comment', icon: Flag },
  { id: 'minor', label: 'Minor comment', icon: MessageSquare },
  { id: 'typo', label: 'Typo', icon: SpellCheck },
  { id: 'strength', label: 'Strength', icon: ThumbsUp },
  { id: 'weakness', label: 'Weakness', icon: ThumbsDown },
  { id: 'question', label: 'Question', icon: CircleHelp }
]
const kindLabel = (id: AnnotationKind | string) => kinds.find(kind => kind.id === id)?.label || id
const selectedKind = computed(() => kinds.find(kind => kind.id === chosenKind.value) || null)
const kindMenuItems = computed(() => kinds.map(kind => ({ label: kind.label, onSelect: () => chooseKind(kind.id) })))
function annotationTooltip(id: string): string {
  const annotation = pageAnnotations.value.find(item => item.id === id)
  if (!annotation) return 'Open annotation'
  return [annotation.quote ? `“${annotation.quote}”` : '', annotation.body || kindLabel(annotation.kind)].filter(Boolean).join(' — ')
}

async function render() {
  if (!props.pdf || !canvas.value || !textLayerEl.value) return
  const version = ++renderVersion
  renderError.value = null
  textLayer?.cancel()
  textLayer = null
  textDivs = []
  marks.value = []
  selection.value = null
  if (renderTask) {
    renderTask.cancel()
    try { await renderTask.promise } catch { /* cancelled render */ }
  }
  try { await renderPage(version) } catch (error) {
    if (version !== renderVersion || isRenderCancellation(error)) return
    console.error(`Failed to render PDF page ${props.number}.`, error)
    renderError.value = 'This page could not be rendered. Try again, or reopen the PDF if the problem continues.'
  }
}

async function renderPage(version: number): Promise<void> {
  const pdf = props.pdf
  if (!pdf) return
  const page = await pdf.getPage(props.number)
  if (version !== renderVersion) return
  const viewport = page.getViewport({ scale: props.zoom })
  size.value = { width: viewport.width, height: viewport.height }
  await nextTick()
  if (!canvas.value || !textLayerEl.value || version !== renderVersion) return
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.value.width = Math.floor(viewport.width * pixelRatio)
  canvas.value.height = Math.floor(viewport.height * pixelRatio)
  canvas.value.style.width = `${viewport.width}px`
  canvas.value.style.height = `${viewport.height}px`
  const context = canvas.value.getContext('2d')
  if (!context) throw new Error('A canvas context could not be created.')
  const currentTask = page.render({ canvasContext: context, viewport, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0] })
  renderTask = currentTask
  try { await currentTask.promise } catch (error) {
    if (!isRenderCancellation(error)) throw error
  } finally {
    if (renderTask === currentTask) renderTask = null
  }
  if (version !== renderVersion) return
  await renderTextLayer(page, viewport, version)
}

async function renderTextLayer(page: PDFPageProxy, viewport: ReturnType<PDFPageProxy['getViewport']>, version: number): Promise<void> {
  const container = textLayerEl.value
  if (!container || version !== renderVersion) return
  container.replaceChildren()
  const currentTextLayer = new TextLayer({ textContentSource: page.streamTextContent({ includeMarkedContent: true }), container, viewport })
  textLayer = currentTextLayer
  await currentTextLayer.render()
  if (version !== renderVersion) return
  textDivs = currentTextLayer.textDivs as HTMLDivElement[]
  textDivs.forEach((div, index) => { div.dataset.textIndex = String(index) })
  updateMarks()
}

function isRenderCancellation(error: unknown): boolean {
  return error instanceof Error && error.name === 'RenderingCancelledException'
}

function spanFor(node: Node): HTMLElement | null {
  const element = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement
  return element?.closest<HTMLElement>('[data-text-index]') || null
}

function location(node: Node, offset: number): NormalizedPoint | null {
  const span = spanFor(node)
  if (!span || !textLayerEl.value?.contains(span)) return null
  const index = Number(span.dataset.textIndex)
  const length = span.textContent.length
  return { index, offset: Math.max(0, Math.min(length, node.nodeType === Node.TEXT_NODE ? offset : (offset ? length : 0))) }
}

function locateGlobal(position: number): NormalizedPoint | null {
  let remaining = position
  for (let index = 0; index < textDivs.length; index++) {
    const textDiv = textDivs[index]
    if (!textDiv) continue
    const length = textDiv.textContent.length
    if (remaining <= length) return { index, offset: remaining }
    remaining -= length
  }
  return null
}

function resolveAnchor(anchor: AnnotationAnchor | null | undefined): Range | null {
  if (!anchor || !textDivs.length) return null
  let start = anchor.start
  let end = anchor.end
  const valid = (point: NormalizedPoint | undefined): point is NormalizedPoint => !!point && !!textDivs[point.index] && Number.isInteger(point.offset) && point.offset >= 0 && point.offset <= (textDivs[point.index]?.textContent?.length ?? -1)
  if (!valid(start) || !valid(end)) {
    const offsets = findQuoteOffsets(textDivs.map(div => div.textContent || ''), anchor.quote || '')
    if (!offsets) return null
    const locatedStart = locateGlobal(offsets.start)
    const locatedEnd = locateGlobal(offsets.end)
    if (!locatedStart || !locatedEnd) return null
    start = locatedStart
    end = locatedEnd
  }
  if (!valid(start) || !valid(end)) return null
  const firstDiv = textDivs[start.index]
  const lastDiv = textDivs[end.index]
  if (!firstDiv || !lastDiv) return null
  const first = firstDiv.firstChild
  const last = lastDiv.firstChild
  if (!first || !last) return null
  const range = document.createRange()
  try { range.setStart(first, start.offset); range.setEnd(last, end.offset) } catch { return null }
  return range
}

function rectsFor(range: Range): Array<{ x: number; y: number; w: number; h: number }> {
  const page = pageEl.value
  if (!page) return []
  const bounds = page.getBoundingClientRect()
  return [...range.getClientRects()].filter(rect => rect.width > 1 && rect.height > 1).map(rect => ({
    x: rect.left - bounds.left, y: rect.top - bounds.top, w: rect.width, h: rect.height
  }))
}

function updateMarks() {
  if (!pageEl.value || !textDivs.length) return
  marks.value = pageAnnotations.value.filter(a => a.anchor).flatMap(annotation => {
    const range = resolveAnchor(annotation.anchor)
    return range ? rectsFor(range).map((rect, index, all) => ({ ...rect, id: annotation.id, kind: annotation.kind, last: index === all.length - 1 })) : []
  })
}

function captureSelection(): void {
  const nativeSelection = window.getSelection()
  if (!nativeSelection || nativeSelection.isCollapsed || !nativeSelection.rangeCount) return
  const range = nativeSelection.getRangeAt(0)
  if (!textLayerEl.value?.contains(range.startContainer) || !textLayerEl.value?.contains(range.endContainer)) return
  const start = location(range.startContainer, range.startOffset)
  const end = location(range.endContainer, range.endOffset)
  const quote = normalizeQuotedText(nativeSelection.toString())
  if (!start || !end || !quote) return
  const rects = rectsFor(range)
  if (!rects.length) return
  const first = rects[0]
  const last = rects[rects.length - 1]
  if (!first || !last) return
  const left = Math.max(8, Math.min(size.value.width - 360, first.x))
  const top = last.y + last.h + 10 > size.value.height - 180 ? Math.max(0, first.y - 170) : last.y + last.h + 10
  selection.value = { anchor: { start, end, quote }, quote, rects, left, top }
  justSelectedText = true
  noteBody.value = ''
  chosenKind.value = props.tool === 'navigate' ? null : props.tool
  if (chosenKind.value === 'highlight') saveSelection('highlight')
}

function pagePoint(event: PointerEvent): { x: number; y: number } {
  const bounds = pageEl.value?.getBoundingClientRect()
  if (!bounds) return { x: 0, y: 0 }
  return { x: Math.max(0, Math.min(bounds.width, event.clientX - bounds.left)), y: Math.max(0, Math.min(bounds.height, event.clientY - bounds.top)) }
}

function pagePointerDown(event: PointerEvent): void {
  justSelectedText = false
  if (props.tool === 'navigate' || (event.target instanceof Element && event.target.closest('[data-annotation-id]'))) return
  gestureStart = pagePoint(event)
  if (props.tool === 'highlight') areaDraft.value = { x: gestureStart.x, y: gestureStart.y, w: 0, h: 0 }
}

function pagePointerMove(event: PointerEvent): void {
  if (!gestureStart || props.tool !== 'highlight') return
  const point = pagePoint(event)
  areaDraft.value = { x: Math.min(gestureStart.x, point.x), y: Math.min(gestureStart.y, point.y), w: Math.abs(point.x - gestureStart.x), h: Math.abs(point.y - gestureStart.y) }
}

function pagePointerUp(event: PointerEvent): void {
  if (justSelectedText) { justSelectedText = false; gestureStart = null; areaDraft.value = null; return }
  if (!gestureStart || (event.target instanceof Element && event.target.closest('[data-annotation-id]'))) return
  const start = gestureStart
  const end = pagePoint(event)
  gestureStart = null
  const draft = areaDraft.value
  areaDraft.value = null
  if (props.tool === 'highlight') {
    if (!draft || draft.w < 6 || draft.h < 4) return
    selection.value = {
      rect: { x: draft.x / size.value.width, y: draft.y / size.value.height, w: draft.w / size.value.width, h: draft.h / size.value.height },
      quote: '', rects: [draft], left: Math.max(8, Math.min(size.value.width - 360, draft.x)), top: draft.y + draft.h + 10
    }
    chosenKind.value = 'highlight'
    saveSelection('highlight')
    return
  }
  if (props.tool === 'navigate' || Math.hypot(end.x - start.x, end.y - start.y) > 8) return
  selection.value = {
    rect: { x: end.x / size.value.width, y: end.y / size.value.height, w: 0, h: 0 },
    quote: '', rects: [], left: Math.max(8, Math.min(size.value.width - 360, end.x)),
    top: end.y + 10 > size.value.height - 180 ? Math.max(0, end.y - 170) : end.y + 10
  }
  chosenKind.value = props.tool
  noteBody.value = ''
  nextTick(() => pageEl.value?.parentElement?.querySelector<HTMLTextAreaElement>('.selection-popover textarea')?.focus())
}
function pagePointerCancel() { gestureStart = null; areaDraft.value = null }

function chooseKind(kind: AnnotationKind): void {
  chosenKind.value = kind
  if (kind === 'highlight') saveSelection(kind)
  else nextTick(() => pageEl.value?.parentElement?.querySelector<HTMLTextAreaElement>('.selection-popover textarea')?.focus())
}

function saveSelection(kind: AnnotationKind | null = chosenKind.value): void {
  if (!selection.value || !kind) return
  const body = noteBody.value.trim()
  if (kind !== 'highlight' && !body) return
  emit('create', { page: props.number, anchor: selection.value.anchor || null, rect: selection.value.rect || null, quote: selection.value.quote, kind, body })
  window.getSelection()?.removeAllRanges()
  selection.value = null
  noteBody.value = ''
  chosenKind.value = null
}

function openVoiceNote() {
  if (!selection.value || !chosenKind.value || chosenKind.value === 'highlight') return
  emit('create', { page: props.number, anchor: selection.value.anchor || null, rect: selection.value.rect || null, quote: selection.value.quote, kind: chosenKind.value, draftText: noteBody.value })
  window.getSelection()?.removeAllRanges()
  selection.value = null
  noteBody.value = ''
  chosenKind.value = null
}

function markStyle(mark: { x: number; y: number; w: number; h: number }) { return { left: `${mark.x}px`, top: `${mark.y}px`, width: `${mark.w}px`, height: `${mark.h}px` } }
function legacyStyle(rect: NonNullable<Annotation['rect']>) { return { left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` } }

watch(() => [props.pdf, props.zoom], () => nextTick(render), { immediate: true, flush: 'post' })
watch(() => props.annotations, updateMarks, { deep: true })
watch(pageEl, element => {
  observer?.disconnect()
  if (!element) return
  observer = new IntersectionObserver(entries => { if (entries[0]?.isIntersecting) emit('visible', props.number) }, { threshold: 0.55 })
  observer.observe(element)
})
onBeforeUnmount(() => { renderVersion++; renderTask?.cancel(); textLayer?.cancel(); observer?.disconnect() })
</script>

<template>
  <section class="pdf-page-wrap" :data-page="number">
    <div class="page-caption"><span>PAGE {{ String(number).padStart(2, '0') }}</span><span class="page-caption-line"></span></div>
    <div ref="pageEl" :class="['pdf-page', `tool-${tool}`]" :style="{ width: `${size.width}px`, height: `${size.height}px`, '--scale-factor': zoom }" @pointerdown="pagePointerDown" @pointermove="pagePointerMove" @pointerup="pagePointerUp" @pointercancel="pagePointerCancel">
      <canvas ref="canvas" aria-hidden="true"></canvas>
      <div v-for="(mark, index) in marks" :key="`${mark.id}-${index}`" :class="['text-mark', `text-mark-${mark.kind}`]" :style="markStyle(mark)" :data-annotation-id="mark.id" :role="mark.kind === 'highlight' ? 'button' : undefined" :tabindex="mark.kind === 'highlight' ? 0 : undefined" :title="annotationTooltip(mark.id)" :aria-label="annotationTooltip(mark.id)" @pointerdown.stop @click.stop="emit('select', mark.id)" @keydown.enter.stop="emit('select', mark.id)" @keydown.space.prevent.stop="emit('select', mark.id)"></div>
      <div v-for="(rect, index) in selection?.rects || []" :key="`draft-${index}`" class="text-mark text-mark-draft" :style="markStyle(rect)"></div>
      <div v-if="areaDraft" class="text-mark text-mark-draft" :style="markStyle(areaDraft)"></div>
      <div ref="textLayerEl" class="textLayer" @pointerdown="selection = null" @pointerup="captureSelection" @keyup="captureSelection"></div>
      <UButton v-for="annotation in pageAnnotations.filter(item => item.rect && item.kind === 'highlight')" :key="annotation.id" type="button" color="neutral" variant="ghost" size="sm" :ui="{ base: 'rounded-none border-0 p-0 shadow-none' }" :aria-label="annotationTooltip(annotation.id)" :title="annotationTooltip(annotation.id)" :class="['annotation-highlight']" :style="legacyStyle(annotation.rect!)" :data-annotation-id="annotation.id" @pointerdown.stop @click.stop="emit('select', annotation.id)" />
      <div v-if="renderError" class="pdf-page-error" role="alert">
        <p>{{ renderError }}</p>
        <UButton type="button" color="primary" variant="soft" size="sm" @click="render">Retry page</UButton>
      </div>
    </div>
    <div v-if="selection" class="selection-popover" :style="{ left: `${selection.left}px`, top: `${selection.top + 20}px` }">
      <div class="selection-quote-row"><div class="selection-quote">{{ selection.quote ? `“${selection.quote}”` : 'Page mark' }}</div><UButton class="selection-dismiss" aria-label="Dismiss selection" color="neutral" variant="ghost" size="xs" @click="selection = null"><X :size="14" /></UButton></div>
      <UDropdownMenu :items="kindMenuItems" :content="{ align: 'start', side: 'bottom', sideOffset: 4 }">
        <UButton class="selection-kind-menu" color="neutral" variant="outline" size="sm"><component :is="selectedKind?.icon || MessageCircle" :size="15" /><span>{{ selectedKind?.label || 'Choose note type' }}</span><ChevronDown :size="14" /></UButton>
      </UDropdownMenu>
      <template v-if="chosenKind && chosenKind !== 'highlight'"><UTextarea v-model="noteBody" class="selection-note-input" :rows="2" :placeholder="`Write a ${kindLabel(chosenKind).toLowerCase()}…`" :aria-label="`${kindLabel(chosenKind)} note`" @keydown.meta.enter="saveSelection()" @keydown.ctrl.enter="saveSelection()" /><div class="selection-actions"><UButton class="selection-voice" type="button" color="neutral" variant="ghost" size="sm" @click="openVoiceNote"><Mic :size="14" /> Record voice</UButton><UButton class="selection-save" :disabled="!noteBody.trim()" color="primary" variant="solid" size="sm" @click="saveSelection()"><Check :size="16" /> Save {{ kindLabel(chosenKind).toLowerCase() }}</UButton></div></template>
    </div>
  </section>
</template>
