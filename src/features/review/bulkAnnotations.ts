export interface Annotation {
  id: string
  kind: string
  [key: string]: unknown
}

export function changeAnnotationTypes<T extends Annotation>(
  annotations: readonly T[],
  selectedIds: readonly string[],
  kind: string,
  allowedKinds: readonly string[]
): T[] {
  if (!allowedKinds.includes(kind)) throw new Error('Unknown annotation type')
  const selected = new Set(selectedIds)
  return annotations.map(annotation => selected.has(annotation.id) ? { ...annotation, kind } : annotation)
}
