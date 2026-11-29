import { nextTick, ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import * as pdfjsLib from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { readFileBuffer } from '../../features/review/data/fileRead.ts'
import { readPdf, storePdf } from '../../features/review/repositories/pdfStorage.ts'
import { encodePdf } from '../../features/review/data/projectFile.ts'
import { parseProjectImport } from '../../features/review/data/projectImport.ts'
import { projectNameFromPdf } from '../../features/review/repositories/projectRegistry.ts'
import { normalizeAnnotationQuotes } from '../../features/review/data/quoteText.ts'
import { normalizeRecommendation } from '../../features/review/data/recommendation.ts'
import { migrateLegacyGeneralComments } from '../../features/review/data/legacyGeneralComments.ts'
import type { Annotation, AnnotationKind, RelatedPaper } from '../../features/review/types/domain.ts'
import type { ProjectRecord } from '../../features/review/types/domain.ts'
import type { StoredPdf } from '../../features/review/types/pdf.ts'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc

interface InitialReview {
  annotations?: Annotation[] | undefined
  relatedPapers?: RelatedPaper[] | undefined
  paperSummary?: string | undefined
  overallRecommendation?: string | undefined
  generalComments?: string | undefined
}

interface LoadPdfOptions {
  sample?: boolean
  remember?: boolean
  projectId?: string | null
  projectTitle?: string | null
  initialReview?: InitialReview | null
  expectedFingerprint?: string | null
}

interface ReviewProjectState {
  pdf: ShallowRef<pdfjsLib.PDFDocumentProxy | null>
  fileName: Ref<string>
  fileKey: Ref<string>
  pdfFingerprint: Ref<string>
  projectName: Ref<string>
  pageCount: Ref<number>
  currentPage: Ref<number>
  pageBaseWidth: Ref<number>
  paperSummary: Ref<string>
  overallRecommendation: Ref<string>
  loading: Ref<boolean>
  error: Ref<string>
  annotations: Ref<Annotation[]>
  relatedPapers: Ref<RelatedPaper[]>
  relatedResults: Ref<RelatedPaper[]>
  relatedQuery: Ref<string>
  relatedError: Ref<string>
  notebookTab: Ref<string>
  fitMode: Ref<string>
  selectedId: Ref<string | null>
  tool: Ref<AnnotationKind | 'navigate'>
  query: Ref<string>
  filter: Ref<string>
}

interface ReviewProjectServices {
  projects: Ref<ProjectRecord[]>
  rememberProject: (id: string, name: string, pdfName: string) => void
  setActiveProject: (key: string, name: string) => void
  getActiveProject: () => { key: string; name: string } | null | 'closed'
  closeActiveProject: () => void
  readBrowserStorage: (key: string) => string | null
  writeBrowserStorage: (key: string, value: string) => boolean
  removeBrowserStorage: (key: string) => boolean
  sanitizeRelated: (papers: unknown) => RelatedPaper[]
  save: () => boolean | undefined
  closeMenus: () => void
  closeNoteEditor: () => void
  cancelBulkEdit: () => void
  fitPdfToReader: () => void
  showSaved: (message: string) => void
}

export function useReviewProject(state: ReviewProjectState, services: ReviewProjectServices) {
  const saveHandle = shallowRef<FileSystemFileHandle | null>(null)
  const currentPdfBytes = shallowRef<Uint8Array | null>(null)
  const currentPdfName = ref('')

  function sampleNotes(): Annotation[] {
    const now = Date.now()
    return [
      { id: crypto.randomUUID(), kind: 'highlight', body: 'The central claim is clearly stated here.', quote: 'Our central claim is simple:', page: 1, anchor: { quote: 'Our central claim is simple:' }, createdAt: now - 3000 },
      { id: crypto.randomUUID(), kind: 'strength', body: 'The review routine is clearly explained and easy to follow.', quote: 'This example proposes a small review routine.', page: 1, anchor: { quote: 'This example proposes a small review routine.' }, createdAt: now - 2000 },
      { id: crypto.randomUUID(), kind: 'weakness', body: 'Clarify how the study handles cases excluded during preprocessing.', quote: 'The study excludes incomplete records before analysis.', page: 2, anchor: { quote: 'The study excludes incomplete records before analysis.' }, createdAt: now - 1000 }
    ]
  }

  function restoreReview(fileKey: string, sample: boolean, initialReview: InitialReview | null) {
    const storedAnnotations = services.readBrowserStorage(`margin:${fileKey}`)
    const legacyGeneral = typeof initialReview?.generalComments === 'string'
      ? initialReview.generalComments
      : services.readBrowserStorage(`margin:general:${fileKey}`) || ''
    const annotations = initialReview?.annotations
      ?? (storedAnnotations ? JSON.parse(storedAnnotations) : sample ? sampleNotes() : [])

    return {
      annotations: migrateLegacyGeneralComments(annotations.map(normalizeAnnotationQuotes), legacyGeneral, fileKey),
      relatedPapers: services.sanitizeRelated(initialReview?.relatedPapers ?? JSON.parse(services.readBrowserStorage(`margin:related:${fileKey}`) || '[]')),
      paperSummary: typeof initialReview?.paperSummary === 'string' ? initialReview.paperSummary : services.readBrowserStorage(`margin:paper-summary:${fileKey}`) || '',
      overallRecommendation: normalizeRecommendation(initialReview?.overallRecommendation ?? services.readBrowserStorage(`margin:recommendation:${fileKey}`)),
      legacyGeneral
    }
  }

  async function loadPdf(data: ArrayBuffer, name: string, { sample = false, remember = false, projectId = null, projectTitle = null, initialReview = null, expectedFingerprint = null }: LoadPdfOptions = {}): Promise<boolean> {
    state.loading.value = true
    state.error.value = ''
    try {
      const document = await pdfjsLib.getDocument({ data: new Uint8Array(data.slice(0)) }).promise
      if (expectedFingerprint && document.fingerprints?.[0] !== expectedFingerprint) {
        await document.destroy()
        throw new Error('The project notes do not match its PDF.')
      }
      void state.pdf.value?.destroy()
      state.pdf.value = document
      currentPdfBytes.value = new Uint8Array(data.slice(0))
      currentPdfName.value = name
      state.pageCount.value = document.numPages
      state.pageBaseWidth.value = (await document.getPage(1)).getViewport({ scale: 1 }).width
      state.currentPage.value = 1
      state.fileName.value = name.replace(/\.pdf$/i, '')
      state.pdfFingerprint.value = document.fingerprints?.[0] || `${name}:${data.byteLength}`
      state.fileKey.value = projectId || (sample ? state.pdfFingerprint.value : crypto.randomUUID())
      state.projectName.value = projectTitle || services.projects.value.find(project => project.id === state.fileKey.value)?.name || projectNameFromPdf(name)
      const review = restoreReview(state.fileKey.value, sample, initialReview)
      state.annotations.value = review.annotations
      state.relatedPapers.value = review.relatedPapers
      state.paperSummary.value = review.paperSummary
      state.overallRecommendation.value = review.overallRecommendation
      if (review.legacyGeneral.trim() && services.save()) services.removeBrowserStorage(`margin:general:${state.fileKey.value}`)
      state.selectedId.value = null
      services.cancelBulkEdit()
      state.tool.value = 'navigate'
      state.notebookTab.value = 'notes'
      state.relatedQuery.value = ''
      state.relatedResults.value = []
      state.relatedError.value = ''
      state.query.value = ''
      state.filter.value = 'all'
      saveHandle.value = null
      state.fitMode.value = 'width'
      await nextTick()
      services.fitPdfToReader()
      if (remember) {
        try {
          await storePdf(state.fileKey.value, name, data)
          services.rememberProject(state.fileKey.value, state.projectName.value, name)
          services.setActiveProject(state.fileKey.value, name)
          services.save()
        } catch { state.error.value = 'The PDF opened, but this browser could not save the project locally.' }
      }
      return true
    } catch (cause) {
      console.error(cause)
      state.error.value = cause instanceof Error && cause.message === 'The project notes do not match its PDF.' ? cause.message : 'This PDF could not be opened. Please try another file.'
      return false
    } finally { state.loading.value = false }
  }

  async function openSample(): Promise<void> {
    try {
      const response = await fetch('/sample-paper.pdf')
      if (!response.ok) throw new Error('Sample unavailable')
      await loadPdf(await response.arrayBuffer(), 'A Sample Paper on Research Practice.pdf', { sample: true, remember: true })
    } catch { state.error.value = 'The sample paper could not be loaded.' }
  }

  async function openInitialPdf(): Promise<void> {
    try {
      const active = services.getActiveProject()
      if (active === 'closed') return
      if (active) {
        const stored = await readPdf(active.key)
        if (stored && await loadPdf(stored.data, stored.name, { projectId: active.key })) return
        await openSample()
        state.error.value = 'The last PDF could not be restored. Open it again from your files.'
        return
      }
      await openSample()
    } catch {
      state.error.value = 'Saved projects could not be accessed. The sample paper will open instead.'
      await openSample()
    }
  }

  async function openProjectFile(file: File): Promise<void> {
    try {
      const imported = parseProjectImport(await file.text())
      if (imported.type === 'embedded-pdf') {
        const opened = await loadPdf(imported.pdfData, imported.pdfName, {
          remember: true,
          projectTitle: imported.projectName || projectNameFromPdf(imported.pdfName),
          expectedFingerprint: imported.fingerprint || null,
          initialReview: imported.review
        })
        if (!opened) throw new Error('The project PDF could not be opened.')
      } else if (!state.pdf.value || imported.fingerprint !== state.pdfFingerprint.value) {
        throw new Error('This older notes file needs its matching PDF open first.')
      } else {
        state.annotations.value = migrateLegacyGeneralComments(imported.review.annotations.map(note => normalizeAnnotationQuotes(note)), imported.review.generalComments, state.fileKey.value)
        state.relatedPapers.value = services.sanitizeRelated(imported.review.relatedPapers)
        state.paperSummary.value = imported.review.paperSummary
        state.overallRecommendation.value = normalizeRecommendation(imported.review.overallRecommendation)
        services.save()
      }
      state.error.value = ''
      services.showSaved('Project opened')
    } catch (cause) { state.error.value = cause instanceof Error ? cause.message : 'This project could not be opened.' }
  }

  async function chooseFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    try {
      if (file.name.toLowerCase().endsWith('.json')) await openProjectFile(file)
      else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const read = await readFileBuffer(file)
        if ('error' in read) state.error.value = 'This file could not be read. Check that it is available and try again.'
        else await loadPdf(read.data, file.name, { remember: true })
      } else state.error.value = 'Choose a PDF or project JSON file.'
    } catch {
      state.error.value = 'This file could not be read. Check that it is available and try again.'
    } finally { input.value = '' }
  }

  async function importReview(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    await openProjectFile(file)
    input.value = ''
  }

  async function openProject(entry: ProjectRecord): Promise<void> {
    services.closeMenus()
    let stored: StoredPdf | undefined
    try {
      stored = await readPdf(entry.id)
      if (!stored) throw new Error('missing')
    } catch {
      state.error.value = 'That project is no longer available in this browser. Open its project JSON again.'
      return
    }
    if (await loadPdf(stored.data, stored.name, { projectId: entry.id, projectTitle: entry.name })) {
      try {
        services.rememberProject(entry.id, entry.name, stored.name)
        services.setActiveProject(entry.id, stored.name)
      } catch { /* the registry reports storage errors separately; keep the opened project active */ }
      services.showSaved('Project opened')
    }
  }

  async function duplicateProject(): Promise<void> {
    services.closeMenus()
    if (!currentPdfBytes.value) return
    const duplicateName = `Copy of ${state.projectName.value}`
    await loadPdf(currentPdfBytes.value.slice().buffer, currentPdfName.value, {
      remember: true,
      projectTitle: duplicateName,
      initialReview: {
        annotations: JSON.parse(JSON.stringify(state.annotations.value)),
        relatedPapers: JSON.parse(JSON.stringify(state.relatedPapers.value)),
        paperSummary: state.paperSummary.value,
        overallRecommendation: state.overallRecommendation.value
      }
    })
  }

  async function closePdf(): Promise<void> {
    services.closeNoteEditor()
    services.closeMenus()
    try { services.closeActiveProject() } catch { /* close the document even when browser storage is unavailable */ }
    state.fileKey.value = ''
    state.pdfFingerprint.value = ''
    state.projectName.value = ''
    const previous = state.pdf.value
    state.pdf.value = null
    state.fileName.value = ''
    state.pageCount.value = 0
    state.currentPage.value = 1
    state.annotations.value = []
    state.paperSummary.value = ''
    state.overallRecommendation.value = ''
    state.relatedPapers.value = []
    state.relatedResults.value = []
    state.relatedQuery.value = ''
    state.relatedError.value = ''
    state.selectedId.value = null
    services.cancelBulkEdit()
    saveHandle.value = null
    currentPdfBytes.value = null
    currentPdfName.value = ''
    await previous?.destroy()
  }

  function reviewJson(): string {
    if (!currentPdfBytes.value) throw new Error('No PDF is open')
    return JSON.stringify({
      app: 'PeerMage', version: 4, paper: state.fileName.value,
      projectName: state.projectName.value, fingerprint: state.pdfFingerprint.value,
      exportedAt: new Date().toISOString(),
      pdf: { name: currentPdfName.value, encoding: 'base64', data: encodePdf(currentPdfBytes.value) },
      annotations: state.annotations.value,
      paperSummary: state.paperSummary.value,
      overallRecommendation: state.overallRecommendation.value,
      relatedPapers: state.relatedPapers.value
    }, null, 2)
  }

  function reviewFilename(): string {
    return `${state.projectName.value.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-project.json`
  }

  return {
    saveHandle, currentPdfBytes, currentPdfName, loadPdf, openSample, openInitialPdf,
    chooseFile, openProjectFile, importReview, openProject, duplicateProject, closePdf,
    reviewJson, reviewFilename
  }
}
