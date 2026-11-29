import { normalizeQuotedText } from './quoteText.ts'

export interface ReviewNoteTextInput {
  page?: number | null
  quote?: string | null
  rect?: unknown
  anchor?: { quote?: string | null } | null
  kind?: string
  body?: string | null
}

export function isPaperWideNote(note: ReviewNoteTextInput): boolean {
  return note.page == null && !note.quote && !note.rect && !note.anchor
}

export function visibleNoteText(note: ReviewNoteTextInput): string {
  const quote = normalizeQuotedText(note.quote || note.anchor?.quote)
  const body = note.body?.trim()
  if (note.kind === 'typo' && quote && body) return `${quote}: ${body}`
  return body || (quote ? 'Highlighted passage' : 'Marked region')
}
