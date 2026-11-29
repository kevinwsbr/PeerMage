import type { Component } from 'vue'
import {
  CircleHelp,
  Flag,
  Highlighter,
  MessageCircle,
  MessageSquare,
  SpellCheck,
  ThumbsDown,
  ThumbsUp
} from 'lucide-vue-next'
import type { AnnotationKind } from '../types/domain.ts'

export interface AnnotationKindInfo {
  label: string
  icon: Component
}

export type AnnotationKindColor =
  | 'neutral'
  | 'error'
  | 'warning'
  | 'success'
  | 'info'
  | 'primary'
  | 'secondary'

export const annotationKinds = {
  comment: { label: 'Comment', icon: MessageCircle },
  major: { label: 'Major comment', icon: Flag },
  minor: { label: 'Minor comment', icon: MessageSquare },
  typo: { label: 'Typo', icon: SpellCheck },
  highlight: { label: 'Highlight', icon: Highlighter },
  strength: { label: 'Strength', icon: ThumbsUp },
  weakness: { label: 'Weakness', icon: ThumbsDown },
  question: { label: 'Question', icon: CircleHelp }
} satisfies Record<AnnotationKind, AnnotationKindInfo>

const readerKindOrder: readonly AnnotationKind[] = [
  'highlight',
  'comment',
  'major',
  'minor',
  'typo',
  'strength',
  'weakness',
  'question'
]

export const annotationKindOptions = readerKindOrder.map(id => ({
  id,
  ...annotationKinds[id]
}))
