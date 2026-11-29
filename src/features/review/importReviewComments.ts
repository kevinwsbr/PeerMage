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

interface DeclaredSectionCount { title: string; kind: AnnotationKind; count: number }
interface ParseState {
  notes: ImportedReviewComment[]
  declaredCounts: DeclaredSectionCount[]
  kind: AnnotationKind | null
  lastNote: ImportedReviewComment | null
  afterBlankLine: boolean
}

function normalizedLines(text: unknown): string[] {
  return String(text).replace(/\r\n?/g, '\n').split('\n').map(rawLine => rawLine.replace(/\s*\\\s*$/, '').trim().replace(/\\~/g, '~'))
}

function appendSectionWarning(section: DeclaredSectionCount, notes: ImportedReviewComment[]): string | null {
  const actual = notes.filter(note => note.kind === section.kind).length
  if (actual === section.count) return null
  return `${section.title} says ${section.count}, but contains ${actual} ${actual === 1 ? 'comment' : 'comments'}.`
}

function consumeLine(line: string, index: number, state: ParseState): void {
  if (!line) { state.afterBlankLine = true; return }
  const heading = line.match(/^(.+?)(?:\s*\((\d+)\))?$/)
  const headingTitle = heading?.[1]
  const headingKind = headingTitle ? sectionKinds.get(headingTitle.toLowerCase()) : undefined
  if (headingKind && headingTitle) {
    state.kind = headingKind
    state.lastNote = null
    state.afterBlankLine = false
    if (heading[2] !== undefined) state.declaredCounts.push({ title: headingTitle, kind: headingKind, count: Number(heading[2]) })
    return
  }
  const bullet = line.match(/^[•*-]\s+(.+)$/)
  if (bullet) {
    if (!state.kind) throw new Error(`Line ${index + 1}: add a section heading before the first comment.`)
    state.lastNote = { kind: state.kind, body: (bullet[1] || '').trim() }
    state.notes.push(state.lastNote)
    state.afterBlankLine = false
    return
  }
  if (state.lastNote && !state.afterBlankLine) { state.lastNote.body += ` ${line}`; return }
  throw new Error(`Line ${index + 1}: expected a section heading or a • comment.`)
}

export function parseReviewComments(text: unknown): ReviewCommentParseResult {
  const state: ParseState = { notes: [], declaredCounts: [], kind: null, lastNote: null, afterBlankLine: true }
  normalizedLines(text).forEach((line, index) => consumeLine(line, index, state))
  if (!state.notes.length) throw new Error('Paste comments under headings such as Strengths (2) and Weaknesses (1).')
  const warnings = state.declaredCounts.map(section => appendSectionWarning(section, state.notes)).filter((warning): warning is string => warning !== null)
  return { notes: state.notes, warnings }
}
