import { recommendationLabel } from './recommendation.ts'

export interface SummaryAnnotation {
  kind: string
  createdAt: number
  body?: string | null
}

export const summarySections = [
  { kind: 'strength', title: 'Strengths' },
  { kind: 'weakness', title: 'Weaknesses' },
  { kind: 'major', title: 'Major comments' },
  { kind: 'minor', title: 'Minor comments' },
  { kind: 'comment', title: 'General comments' },
  { kind: 'question', title: 'Questions' },
  { kind: 'typo', title: 'Typos' },
  { kind: 'highlight', title: 'Highlights' }
] as const

export function formatReviewSummary(
  annotations: readonly SummaryAnnotation[],
  paperTitle = '',
  recommendation: unknown = '',
  paperSummary = ''
): string {
  const lines = [paperTitle ? `Review summary: ${paperTitle}` : 'Review summary']
  const overview = paperSummary.trim()
  const decision = recommendationLabel(recommendation)
  const sections = summarySections.map(section => ({
    ...section,
    notes: annotations.filter(note => note.kind === section.kind).sort((a, b) => a.createdAt - b.createdAt)
  })).filter(section => section.notes.length)

  if (!sections.length && !decision && !overview) return `${lines[0]}\n\nNo annotations yet.`
  if (decision) lines.push('', 'Overall recommendation', decision)
  if (overview) lines.push('', 'Paper summary', overview)
  for (const section of sections) {
    lines.push('', `${section.title} (${section.notes.length})`)
    for (const note of section.notes) lines.push(`• ${note.body?.trim() || ''}`)
  }
  return lines.join('\n')
}
