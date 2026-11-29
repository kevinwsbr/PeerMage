import { ref, watch, type Ref, type ShallowRef } from 'vue'
import * as pdfjsLib from 'pdfjs-dist'
import regularFontUrl from 'pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?url'
import boldFontUrl from 'pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf?url'
import { isPaperWideNote } from '../reviewNoteText.ts'
import { findPdfTitleRectangles } from '../pdfTitleLocation.ts'
import { normalizePdfExportOptions, pdfExportChoices } from '../pdfExportOptions.ts'
import type { Annotation } from '../domain.ts'
import type { PdfExportOptions } from '../pdfExportOptions.ts'

const OPTIONS_KEY = 'paper-review:pdf-export-options'
interface ExportState {
  pdf: ShallowRef<pdfjsLib.PDFDocumentProxy | null>
  annotations: Ref<Annotation[]>
  fileName: Ref<string>
  pageCount: Ref<number>
  paperSummary: Ref<string>
  overallRecommendation: Ref<string>
  summaryText: Readonly<Ref<string>>
  currentPdfBytes: () => Uint8Array | null
  closeMenus: () => void
  showSaved: (message: string) => void
  setError: (message: string) => void
}

function readOptions(): PdfExportOptions {
  try { return normalizePdfExportOptions(JSON.parse(localStorage.getItem(OPTIONS_KEY) || '{}')) }
  catch { return normalizePdfExportOptions() }
}

export function usePdfExport(state: ExportState) {
  const exportingPdf = ref(false)
  const showExportSettings = ref(false)
  const exportOptions = ref(readOptions())
  watch(exportOptions, value => localStorage.setItem(OPTIONS_KEY, JSON.stringify(value)), { deep: true })

  function exportBaseName(): string {
    return state.fileName.value.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'review'
  }

  function downloadFile(data: BlobPart, type: string, filename: string): void {
    const url = URL.createObjectURL(new Blob([data], { type }))
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function collectPdfLocations(paperTitle: string): Promise<Record<string, Array<{ x: number; y: number; width: number; height: number }>>> {
    const locations: Record<string, Array<{ x: number; y: number; width: number; height: number }>> = {}
    for (let number = 1; number <= state.pageCount.value; number++) {
      const notes = state.annotations.value.filter(note => note.page === number)
      if (!notes.length) continue
      const page = await state.pdf.value!.getPage(number)
      const viewport = page.getViewport({ scale: 1 })
      const pageElement = document.querySelector<HTMLElement>(`.pdf-page-wrap[data-page="${number}"] .pdf-page`)
      const pageBounds = pageElement?.getBoundingClientRect()
      for (const note of notes) {
        const marks = pageElement && pageBounds?.width && pageBounds.height
          ? [...pageElement.querySelectorAll<HTMLElement>('.text-mark[data-annotation-id]')].filter(mark => mark.dataset.annotationId === note.id)
          : []
        const rectangles = marks.map(mark => {
          const bounds = mark.getBoundingClientRect()
          return { x: (bounds.left - pageBounds!.left) / pageBounds!.width, y: (bounds.top - pageBounds!.top) / pageBounds!.height, w: bounds.width / pageBounds!.width, h: bounds.height / pageBounds!.height }
        })
        if (!rectangles.length && note.rect) rectangles.push({ ...note.rect, w: Math.max(note.rect.w || 0, .002), h: Math.max(note.rect.h || 0, .002) })
        if (!rectangles.length) continue
        locations[note.id] = rectangles.map(rect => {
          const [x1, y1] = viewport.convertToPdfPoint(rect.x * viewport.width, rect.y * viewport.height)
          const [x2, y2] = viewport.convertToPdfPoint((rect.x + rect.w) * viewport.width, (rect.y + rect.h) * viewport.height)
          return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }
        })
      }
    }
    const generalNotes = state.annotations.value.filter(isPaperWideNote)
    if (generalNotes.length && state.pageCount.value) {
      const firstPage = await state.pdf.value!.getPage(1)
      const content = await firstPage.getTextContent()
      const titleItems = content.items.filter((item): item is typeof item & { str: string; transform: number[]; width: number; height: number } => 'str' in item)
      const titleRectangles = findPdfTitleRectangles(titleItems, paperTitle, firstPage.view)
      for (const note of generalNotes) locations[note.id] = titleRectangles
    }
    return locations
  }

  function openExportSettings(): void {
    state.closeMenus()
    showExportSettings.value = true
    setTimeout(() => document.querySelector<HTMLInputElement>('.export-dialog input')?.focus())
  }

  async function exportCommentedPdf(): Promise<void> {
    state.closeMenus()
    const pdfBytes = state.currentPdfBytes()
    if (!pdfBytes || exportingPdf.value) return
    exportingPdf.value = true
    try {
      const { createCommentedPdf } = await import('../pdfExport.ts')
      const needsFonts = exportOptions.value.sideNotes || exportOptions.value.appendix
      const fontResponses = needsFonts ? await Promise.all([fetch(regularFontUrl), fetch(boldFontUrl)]) : []
      if (fontResponses.some(response => !response.ok)) throw new Error('Review font unavailable')
      const metadata = await state.pdf.value!.getMetadata().catch(() => null)
      const info = metadata?.info as { Title?: string } | undefined
      const paperTitle = info?.Title?.trim() || state.fileName.value
      const needsLocations = exportOptions.value.sideNotes || exportOptions.value.pdfComments || exportOptions.value.highlights
      const locations = needsLocations ? await collectPdfLocations(paperTitle) : {}
      const bytes = await createCommentedPdf(pdfBytes, state.annotations.value, locations, {
        paperTitle,
        paperSummary: state.paperSummary.value,
        overallRecommendation: state.overallRecommendation.value,
        regularFontBytes: fontResponses[0] ? new Uint8Array(await fontResponses[0].arrayBuffer()) : undefined,
        boldFontBytes: fontResponses[1] ? new Uint8Array(await fontResponses[1].arrayBuffer()) : undefined,
        ...exportOptions.value
      })
      downloadFile(new Blob([Uint8Array.from(bytes).buffer]).slice(0, bytes.length, 'application/pdf'), 'application/pdf', `${exportBaseName()}-commented.pdf`)
      showExportSettings.value = false
      state.showSaved('Commented PDF downloaded')
    } catch (cause) {
      console.error(cause)
      state.setError('The commented PDF could not be exported.')
    } finally { exportingPdf.value = false }
  }

  function exportTextSummary(): void {
    state.closeMenus()
    if (!state.pdf.value) return
    downloadFile(state.summaryText.value, 'text/plain;charset=utf-8', `${exportBaseName()}-summary.txt`)
    state.showSaved('Text summary downloaded')
  }

  return { exportingPdf, showExportSettings, exportOptions, pdfExportChoices, openExportSettings, exportCommentedPdf, exportTextSummary }
}
