import type { Annotation } from './domain.ts'
import type { ProjectRecord } from './domain.ts'

export interface SelectionPopoverState {
  anchor?: Annotation['anchor']
  rect?: Annotation['rect']
  rects: Array<{ x: number; y: number; w: number; h: number }>
  left: number
  top: number
  quote: string
}

export type WorkspaceMenuName = 'file' | 'view' | 'window'

export type WorkspaceMenuAction =
  | { type: 'open-pdf' }
  | { type: 'open-project-file' }
  | { type: 'open-project'; project: ProjectRecord }
  | { type: 'close-project' }
  | { type: 'new-project' }
  | { type: 'import-comments' }
  | { type: 'duplicate-project' }
  | { type: 'rename-project' }
  | { type: 'save' }
  | { type: 'save-as' }
  | { type: 'save-copy' }
  | { type: 'export-pdf' }
  | { type: 'export-summary' }
  | { type: 'view-mode'; mode: 'split' | 'document' | 'panel' }
  | { type: 'fit-width' }
  | { type: 'notebook-side'; side: 'left' | 'right' }
  | { type: 'zoom'; amount: number }
  | { type: 'toggle-notebook' }
  | { type: 'notebook-tab'; tab: 'notes' | 'summary' | 'paper' | 'related' }

export interface ProjectEntry extends ProjectRecord {
  [key: string]: unknown
}
