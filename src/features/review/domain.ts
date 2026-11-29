export type AnnotationKind = 'comment' | 'major' | 'minor' | 'typo' | 'highlight' | 'strength' | 'weakness' | 'question'

export interface NormalizedPoint {
  index: number
  offset: number
}

export interface AnnotationAnchor {
  start?: NormalizedPoint
  end?: NormalizedPoint
  quote?: string | null
  [key: string]: unknown
}

interface AnnotationRect {
  x: number
  y: number
  w: number
  h: number
}

export interface Annotation {
  id: string
  kind: AnnotationKind
  body?: string
  quote?: string
  page: number | null
  rect?: AnnotationRect | null
  rects?: AnnotationRect[]
  anchor?: AnnotationAnchor | null
  createdAt: number
  audio?: { type: string; data: string }
  [key: string]: unknown
}

export interface RelatedPaper {
  id: string
  title: string
  authors?: string
  year?: number | string | null
  venue?: string
  doi?: string
  url?: string
  source?: string
  fileName?: string
  [key: string]: unknown
}

export interface ProjectRecord {
  id: string
  name: string
  pdfName: string
  updatedAt: number
}

export interface PageMark extends AnnotationRect {
  id: string
  kind: AnnotationKind
  last: boolean
}
