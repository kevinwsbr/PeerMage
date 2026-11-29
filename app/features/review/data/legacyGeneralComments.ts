import type { Annotation } from '../types/domain.ts'

export function migrateLegacyGeneralComments<T extends Annotation>(
  annotations: readonly T[],
  text: unknown,
  projectId: string
): T[] {
  const body = typeof text === 'string' ? text.trim() : ''
  if (!body) return [...annotations]
  const id = `legacy-general:${projectId}`
  if (annotations.some(note => note.id === id)) return [...annotations]
  return [...annotations, { id, kind: 'comment', page: null, quote: '', body, createdAt: Date.now() } as T]
}
