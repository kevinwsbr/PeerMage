import type { Annotation, AnnotationKind, RelatedPaper } from './domain.ts'

export interface SummaryAnnotation {
  kind: string
  createdAt: number
  body?: string | null
}

export interface ReviewNoteTextInput {
  page?: number | null
  quote?: string | null
  rect?: unknown
  anchor?: { quote?: string | null } | null
  kind?: string
  body?: string | null
}

export type AnnotationQuote = Pick<Annotation, 'quote' | 'anchor'> & Record<string, unknown>

export interface QuoteOffsets {
  start: number
  end: number
}

export interface ReviewCommentParseResult {
  notes: Array<{ kind: AnnotationKind; body: string }>
  warnings: string[]
}

export interface ImportedReview {
  annotations: Annotation[]
  relatedPapers?: RelatedPaper[] | undefined
  paperSummary: string
  overallRecommendation?: string | undefined
  generalComments?: string | undefined
}

export type ProjectImport =
  | { type: 'embedded-pdf'; pdfData: ArrayBuffer; pdfName: string; projectName?: string | undefined; fingerprint?: string | undefined; review: ImportedReview }
  | { type: 'notes-only'; fingerprint: string; review: ImportedReview }

export interface BulkAnnotation {
  id: string
  kind: string
  [key: string]: unknown
}

export type FileBufferReadResult = { data: ArrayBuffer } | { error: unknown }

export interface VoiceAudio {
  type: string
  data: string
}
