import type { AnnotationKind } from '../types/domain.ts'
import type { AnnotationKindColor } from './annotationKinds.ts'

export const annotationKindColors: Record<AnnotationKind, AnnotationKindColor> = {
  comment: 'info',
  major: 'error',
  minor: 'warning',
  typo: 'secondary',
  highlight: 'warning',
  strength: 'success',
  weakness: 'error',
  question: 'primary'
}
