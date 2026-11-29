import { rgb } from 'pdf-lib'
import type { PDFDocument, PDFPage } from 'pdf-lib'
import { summarySections } from './data/reviewSummary.ts'
import { visibleNoteText } from './data/reviewNoteText.ts'
import { noteLocation, wrapAppendixText } from './reviewAppendixText.ts'
import { ReviewAppendixLayout } from './reviewAppendixLayout.ts'
import { addPdfAnchorLink } from './data/pdfAnchorLink.ts'
import type { Annotation, AnnotationKind } from './types/domain.ts'

interface AppendixTarget {
  page: PDFPage
  point: { x: number; y: number }
}

const sectionColors: Record<AnnotationKind, ReturnType<typeof rgb>> = {
  major: rgb(.74, .38, .32),
  minor: rgb(.40, .60, .72),
  typo: rgb(.71, .49, .23),
  comment: rgb(.37, .55, .69),
  strength: rgb(.35, .57, .39),
  weakness: rgb(.79, .47, .35),
  highlight: rgb(.78, .60, .24),
  question: rgb(.31, .49, .47)
}

const sectionOrder: readonly AnnotationKind[] = [
  'strength',
  'weakness',
  'major',
  'minor',
  'comment',
  'question',
  'typo',
  'highlight'
]

export function drawAppendixAnnotations(
  document: PDFDocument,
  layout: ReviewAppendixLayout,
  annotations: readonly Annotation[],
  colors: boolean,
  targets: Map<string, AppendixTarget>
): void {
  const entries = annotations.map((note, index) => ({ note, number: index + 1 }))
  layout.startColumns()

  for (const kind of sectionOrder) {
    const section = summarySections.find(item => item.kind === kind)
    if (!section) continue
    drawAppendixSection(document, layout, section, entries, colors, targets)
  }
}

function drawAppendixSection(
  document: PDFDocument,
  layout: ReviewAppendixLayout,
  section: (typeof summarySections)[number],
  entries: Array<{ note: Annotation; number: number }>,
  colors: boolean,
  targets: Map<string, AppendixTarget>
): void {
  const sectionEntries = entries.filter(entry => entry.note.kind === section.kind)
  if (!sectionEntries.length) return
  if (layout.y < 150) layout.advanceColumn()

  const color = colors ? (sectionColors[section.kind] || layout.ink) : rgb(.38, .38, .38)
  drawSectionHeading(layout, section.title, sectionEntries.length, color)
  for (const entry of sectionEntries) {
    drawAppendixNote(document, layout, entry.note, entry.number, color, targets)
  }
  layout.y -= 15
}

function drawSectionHeading(
  layout: ReviewAppendixLayout,
  title: string,
  count: number,
  color: ReturnType<typeof rgb>
): void {
  const left = layout.columnLeft()
  const right = layout.columnRight()
  layout.page.drawRectangle({ x: left, y: layout.y - 2, width: 3, height: 14, color })
  layout.page.drawText(title, { x: left + 13, y: layout.y, size: 12.5, font: layout.bold, color: layout.ink })

  const countText = String(count).padStart(2, '0')
  layout.page.drawText(countText, {
    x: right - layout.bold.widthOfTextAtSize(countText, 8),
    y: layout.y + 2,
    size: 8,
    font: layout.bold,
    color: layout.muted
  })
  layout.y -= 20
}

function drawAppendixNote(
  document: PDFDocument,
  layout: ReviewAppendixLayout,
  note: Annotation,
  number: number,
  color: ReturnType<typeof rgb>,
  targets: Map<string, AppendixTarget>
): void {
  const lines = wrapAppendixText(visibleNoteText(note), layout.regular, 10.5, layout.columnWidth - 42)
  let position = 0

  do {
    if (layout.y < 115) layout.advanceColumn()

    const capacity = Math.max(1, Math.floor((layout.y - 76 - 25) / 13))
    const fragment = lines.slice(position, position + capacity)
    drawNoteFragment(document, layout, note, number, position > 0, fragment, color, targets)
    position += fragment.length
  } while (position < lines.length)
}

function drawNoteFragment(
  document: PDFDocument,
  layout: ReviewAppendixLayout,
  note: Annotation,
  number: number,
  continued: boolean,
  lines: string[],
  color: ReturnType<typeof rgb>,
  targets: Map<string, AppendixTarget>
): void {
  const left = layout.columnLeft()
  const right = layout.columnRight()
  const top = layout.y
  const height = 25 + lines.length * 13

  drawNoteMarker(layout, left, top, number, color)
  const continuation = continued ? '  /  CONTINUED' : ''
  const location = noteLocation(note, layout.bold, layout.columnWidth - 49 - layout.bold.widthOfTextAtSize(continuation, 7.5))
  layout.page.drawText(`${location}${continuation}`, {
    x: left + 24,
    y: top - 11,
    size: 7.5,
    font: layout.bold,
    color: layout.muted
  })

  addAppendixLink(document, layout, note, location, top, left, targets)
  drawNoteLines(layout, lines, left, top)
  layout.page.drawLine({
    start: { x: left + 24, y: top - height },
    end: { x: right, y: top - height },
    thickness: .45,
    color: layout.rule
  })
  layout.y -= height + 3
}

function drawNoteMarker(
  layout: ReviewAppendixLayout,
  left: number,
  top: number,
  number: number,
  color: ReturnType<typeof rgb>
): void {
  layout.page.drawCircle({ x: left + 9, y: top - 9, size: 8, color })
  const marker = String(number)
  const markerSize = marker.length > 2 ? 5.5 : 7
  layout.page.drawText(marker, {
    x: left + 9 - layout.bold.widthOfTextAtSize(marker, markerSize) / 2,
    y: top - 11.5,
    size: markerSize,
    font: layout.bold,
    color: rgb(1, 1, 1)
  })
}

function addAppendixLink(
  document: PDFDocument,
  layout: ReviewAppendixLayout,
  note: Annotation,
  location: string,
  top: number,
  left: number,
  targets: Map<string, AppendixTarget>
): void {
  const target = targets.get(note.id)
  if (!target) return

  const linkEnd = left + 24 + layout.bold.widthOfTextAtSize(location, 7.5)
  layout.page.drawLine({
    start: { x: left + 24, y: top - 13 },
    end: { x: linkEnd, y: top - 13 },
    thickness: .4,
    color: layout.muted
  })
  addPdfAnchorLink(document, layout.page, target.page, [left + 24, top - 16, linkEnd, top], target.point)
}

function drawNoteLines(layout: ReviewAppendixLayout, lines: string[], left: number, top: number): void {
  lines.forEach((line, index) => {
    layout.page.drawText(line || ' ', {
      x: left + 24,
      y: top - 29 - index * 13,
      size: 10.5,
      font: layout.regular,
      color: layout.ink
    })
  })
}
