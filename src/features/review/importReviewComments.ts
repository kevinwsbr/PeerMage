import { summarySections } from './reviewSummary.ts'
import type { AnnotationKind } from './domain.ts'

interface ImportedReviewComment {
  kind: AnnotationKind
  body: string
}

export interface ReviewCommentParseResult {
  notes: ImportedReviewComment[]
  warnings: string[]
}

const sectionKinds = new Map<string, AnnotationKind>(summarySections.map(section => [section.title.toLowerCase(), section.kind as AnnotationKind]))

export function parseReviewComments(text: unknown): ReviewCommentParseResult {
  const notes: ImportedReviewComment[] = []
  const declaredCounts: Array<{ title: string; kind: AnnotationKind; count: number }> = []
  let kind: AnnotationKind | null = null
  let lastNote: ImportedReviewComment | null = null
  let afterBlankLine = true
  for (const [index, rawLine] of String(text).replace(/\r\n?/g, '\n').split('\n').entries()) {
    const line = rawLine.replace(/\s*\\\s*$/, '').trim().replace(/\\~/g, '~')
    if (!line) { afterBlankLine = true; continue }
    const heading = line.match(/^(.+?)(?:\s*\((\d+)\))?$/)
    const headingTitle = heading?.[1]
    const headingKind = headingTitle ? sectionKinds.get(headingTitle.toLowerCase()) : undefined
    if (headingKind && headingTitle) {
      kind = headingKind
      lastNote = null
      afterBlankLine = false
      if (heading[2] !== undefined) declaredCounts.push({ title: headingTitle, kind, count: Number(heading[2]) })
      continue
    }
    const bullet = line.match(/^[•*-]\s+(.+)$/)
    if (bullet) {
      if (!kind) throw new Error(`Line ${index + 1}: add a section heading before the first comment.`)
      lastNote = { kind, body: (bullet[1] || '').trim() }
      notes.push(lastNote)
      afterBlankLine = false
      continue
    }
    if (lastNote && !afterBlankLine) { lastNote.body += ` ${line}`; continue }
    throw new Error(`Line ${index + 1}: expected a section heading or a • comment.`)
  }
  if (!notes.length) throw new Error('Paste comments under headings such as Strengths (2) and Weaknesses (1).')
  const warnings = declaredCounts.filter(section => notes.filter(note => note.kind === section.kind).length !== section.count).map(section => {
    const actual = notes.filter(note => note.kind === section.kind).length
    return `${section.title} says ${section.count}, but contains ${actual} ${actual === 1 ? 'comment' : 'comments'}.`
  })
  return { notes, warnings }
}
