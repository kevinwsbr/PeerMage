import type { BulkAnnotation } from '../types/review.ts'

export function changeAnnotationTypes<T extends BulkAnnotation>(
  annotations: readonly T[],
  selectedIds: readonly string[],
  kind: string,
  allowedKinds: readonly string[]
): T[] {
  if (!allowedKinds.includes(kind)) throw new Error('Unknown annotation type')
  const selected = new Set(selectedIds)
  return annotations.map(annotation => selected.has(annotation.id) ? { ...annotation, kind } : annotation)
}
