import { isValidVoiceAudio } from './voiceComment.ts'
import type { Annotation, AnnotationKind, RelatedPaper } from './domain.ts'
import { decodePdf } from './projectFile.ts'

interface ImportedReview {
  annotations: Annotation[]
  relatedPapers?: RelatedPaper[] | undefined
  paperSummary: string
  overallRecommendation?: string | undefined
  generalComments?: string | undefined
}

export type ProjectImport =
  | { type: 'embedded-pdf'; pdfData: ArrayBuffer; pdfName: string; projectName?: string | undefined; fingerprint?: string | undefined; review: ImportedReview }
  | { type: 'notes-only'; fingerprint: string; review: ImportedReview }

const annotationKinds = new Set<AnnotationKind>(['comment', 'major', 'minor', 'typo', 'highlight', 'strength', 'weakness', 'question'])
const INVALID_PROJECT_PDF = 'The project PDF is invalid.'

function isAnnotationList(value: unknown): value is Annotation[] {
  return Array.isArray(value) && value.every(note =>
    typeof note?.id === 'string' && annotationKinds.has(note.kind) && typeof note.body === 'string' &&
    (!note.audio || isValidVoiceAudio(note.audio))
  )
}

function parsePayload(json: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(json)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    return parsed as Record<string, unknown>
  } catch {
    throw new Error('This project file is not valid JSON.')
  }
}

function parseReview(payload: Record<string, unknown>): ImportedReview {
  if (!isAnnotationList(payload.annotations)) throw new Error('The project contains invalid notes.')
  return {
    annotations: payload.annotations,
    relatedPapers: Array.isArray(payload.relatedPapers) ? payload.relatedPapers as RelatedPaper[] : undefined,
    paperSummary: typeof payload.paperSummary === 'string' ? payload.paperSummary : '',
    overallRecommendation: typeof payload.overallRecommendation === 'string' ? payload.overallRecommendation : undefined,
    generalComments: typeof payload.generalComments === 'string' ? payload.generalComments : undefined
  }
}

function parseEmbeddedPdf(payload: Record<string, unknown>, review: ImportedReview): ProjectImport {
  if (!payload.pdf || typeof payload.pdf !== 'object' || Array.isArray(payload.pdf)) throw new Error(INVALID_PROJECT_PDF)
  const pdf = payload.pdf as Record<string, unknown>
  if (pdf.encoding !== 'base64' || typeof pdf.name !== 'string' || !pdf.name.toLowerCase().endsWith('.pdf')) throw new Error(INVALID_PROJECT_PDF)
  let pdfData: ArrayBuffer
  try { pdfData = decodePdf(pdf.data) }
  catch { throw new Error(INVALID_PROJECT_PDF) }
  return {
    type: 'embedded-pdf', pdfData, pdfName: pdf.name,
    projectName: typeof payload.projectName === 'string' ? payload.projectName : typeof payload.paper === 'string' ? payload.paper : undefined,
    fingerprint: typeof payload.fingerprint === 'string' ? payload.fingerprint : undefined,
    review
  }
}

export function parseProjectImport(json: string): ProjectImport {
  const payload = parsePayload(json)
  const review = parseReview(payload)
  if (payload.pdf !== undefined) return parseEmbeddedPdf(payload, review)
  if (typeof payload.fingerprint !== 'string' || !payload.fingerprint) throw new Error('This older notes file needs its matching PDF open first.')
  return { type: 'notes-only', fingerprint: payload.fingerprint, review }
}
