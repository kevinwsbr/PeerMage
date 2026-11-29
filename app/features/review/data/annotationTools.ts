import type { Component } from 'vue'
import { Search } from 'lucide-vue-next'
import type { AnnotationKind } from '../types/domain.ts'
import { annotationKinds } from './annotationKinds.ts'

export type AnnotationToolId = AnnotationKind | 'navigate'

export interface AnnotationTool {
  id: AnnotationToolId
  label: string
  icon: Component
}

export const annotationTools: AnnotationTool[] = [
  { id: 'navigate', label: 'Read', icon: Search },
  ...Object.entries(annotationKinds).map(([id, kind]) => ({
    id: id as AnnotationKind,
    label: id === 'major' ? 'Major' : id === 'minor' ? 'Minor' : kind.label,
    icon: kind.icon
  }))
]
