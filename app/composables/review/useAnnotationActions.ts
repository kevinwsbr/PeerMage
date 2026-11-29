import { computed, ref } from 'vue'
import { normalizeAnnotationQuotes } from '../../features/review/data/quoteText.ts'
import { changeAnnotationTypes } from '../../features/review/data/bulkAnnotations.ts'
import type { Annotation, AnnotationKind } from '../../features/review/types/domain.ts'

type AnnotationKindLabels = Record<AnnotationKind, { label: string }>

interface AnnotationActionsOptions {
  kinds: AnnotationKindLabels
  showSaved: (message: string) => void
  revealNotebook: () => void
  navigateToPage: (page: number) => void
}

export function useAnnotationActions({ kinds, showSaved, revealNotebook, navigateToPage }: AnnotationActionsOptions) {
  const annotations = ref<Annotation[]>([])
  const selectedId = ref<string | null>(null)
  const selectedBulkIds = ref<string[]>([])
  const bulkMode = ref(false)
  const bulkKind = ref('')
  const filter = ref<'all' | AnnotationKind>('all')
  const query = ref('')
  const editing = ref<Annotation | null>(null)
  const composerInitialText = ref('')
  const tool = ref<AnnotationKind | 'navigate'>('navigate')

  const filteredAnnotations = computed(() => annotations.value
    .filter(note => (filter.value === 'all' || note.kind === filter.value) &&
      (!query.value || `${note.body} ${note.quote || ''} ${note.kind} ${note.page || ''}`.toLowerCase().includes(query.value.toLowerCase())))
    .sort((a, b) => b.createdAt - a.createdAt))
  const allVisibleSelected = computed(() => filteredAnnotations.value.length > 0 && filteredAnnotations.value.every(note => selectedBulkIds.value.includes(note.id)))
  const counts = computed(() => Object.fromEntries(Object.keys(kinds).map(kind => [kind, annotations.value.filter(note => note.kind === kind).length])) as Record<AnnotationKind, number>)

  function closeNoteEditor(): void { editing.value = null }

  function createAnnotation({ page, anchor, rect, quote = '', body, kind = 'comment', draftText = '' }: Partial<Annotation> & { kind?: AnnotationKind; draftText?: string }): void {
    const notePage = page ?? null
    const noteAnchor = anchor ?? null
    const noteRect = rect ?? null
    if ((noteAnchor || noteRect) && body !== undefined) {
      const note = normalizeAnnotationQuotes({ id: crypto.randomUUID(), page: notePage, anchor: noteAnchor, rect: noteRect, quote, body, kind, createdAt: Date.now() })
      annotations.value.push(note)
      selectedId.value = note.id
      tool.value = 'navigate'
      return
    }
    editing.value = normalizeAnnotationQuotes({ id: crypto.randomUUID(), page: notePage, anchor: noteAnchor, rect: noteRect, quote, kind, createdAt: Date.now() })
    composerInitialText.value = draftText
    revealNotebook()
  }

  function saveAnnotation(note: Annotation): void {
    const index = annotations.value.findIndex(annotation => annotation.id === note.id)
    if (index < 0) annotations.value.push(note)
    else annotations.value[index] = note
    selectedId.value = note.id
    editing.value = null
    tool.value = 'navigate'
  }

  function editAnnotation(annotation: Annotation): void {
    editing.value = { ...annotation }
    composerInitialText.value = ['Highlighted passage', 'Voice comment (transcript unavailable)'].includes(annotation.body || '') ? '' : annotation.body || ''
  }

  function deleteAnnotation(id: string): void {
    annotations.value = annotations.value.filter(annotation => annotation.id !== id)
    selectedBulkIds.value = selectedBulkIds.value.filter(selected => selected !== id)
    if (selectedId.value === id) selectedId.value = null
    if (editing.value?.id === id) editing.value = null
  }

  function cancelBulkEdit(): void {
    bulkMode.value = false
    selectedBulkIds.value = []
    bulkKind.value = ''
  }

  function toggleBulkSelection(id: string): void {
    selectedBulkIds.value = selectedBulkIds.value.includes(id)
      ? selectedBulkIds.value.filter(selected => selected !== id)
      : [...selectedBulkIds.value, id]
  }

  function toggleVisibleSelection(): void {
    const visible = filteredAnnotations.value.map(note => note.id)
    selectedBulkIds.value = allVisibleSelected.value
      ? selectedBulkIds.value.filter(id => !visible.includes(id))
      : [...new Set([...selectedBulkIds.value, ...visible])]
  }

  function applyBulkType(): void {
    if (!selectedBulkIds.value.length || !bulkKind.value) return
    const kind = bulkKind.value as AnnotationKind
    annotations.value = changeAnnotationTypes(annotations.value, selectedBulkIds.value, kind, Object.keys(kinds))
    const count = selectedBulkIds.value.length
    showSaved(`Changed ${count} ${count === 1 ? 'annotation' : 'annotations'} to ${kinds[kind].label}`)
    cancelBulkEdit()
  }

  function selectAnnotation(id: string): void {
    selectedId.value = id
    revealNotebook()
    const note = annotations.value.find(annotation => annotation.id === id)
    if (note?.page) navigateToPage(note.page)
  }

  return {
    annotations, selectedId, selectedBulkIds, bulkMode, bulkKind, filter, query, editing,
    composerInitialText, tool, filteredAnnotations, allVisibleSelected, counts,
    closeNoteEditor, createAnnotation, saveAnnotation, editAnnotation, deleteAnnotation,
    cancelBulkEdit, toggleBulkSelection, toggleVisibleSelection, applyBulkType, selectAnnotation
  }
}
