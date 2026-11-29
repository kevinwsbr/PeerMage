import fontkit from '@pdf-lib/fontkit'
import { rgb } from 'pdf-lib'
import { summarySections } from './data/reviewSummary.ts'
import { recommendationLabel } from './data/recommendation.ts'
import { normalizeQuotedText } from './data/quoteText.ts'
import { isPaperWideNote, visibleNoteText } from './data/reviewNoteText.ts'
import { addPdfAnchorLink } from './data/pdfAnchorLink.ts'
import type { Annotation, AnnotationKind } from './types/domain.ts'

interface AppendixTarget { page: import('pdf-lib').PDFPage; point: { x: number; y: number } }

const BOTTOM = 76
const sectionColors: Record<AnnotationKind, ReturnType<typeof rgb>> = {
  major: rgb(.74, .38, .32), minor: rgb(.40, .60, .72), typo: rgb(.71, .49, .23),
  comment: rgb(.37, .55, .69), strength: rgb(.35, .57, .39),
  weakness: rgb(.79, .47, .35), highlight: rgb(.78, .60, .24), question: rgb(.31, .49, .47)
}
const appendixOrder: AnnotationKind[] = ['strength', 'weakness', 'major', 'minor', 'comment', 'question', 'typo', 'highlight']
const appendixSections = appendixOrder.map(kind => summarySections.find(section => section.kind === kind))

function fitLabel(value: string, font: import('pdf-lib').PDFFont, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(value, size) <= maxWidth) return value
  let label = ''
  for (const character of Array.from(value)) {
    if (font.widthOfTextAtSize(`${label}${character}…`, size) > maxWidth) break
    label += character
  }
  return `${label}…`
}

function noteLocation(note: Annotation, font: import('pdf-lib').PDFFont, maxWidth = 455): string {
  if (isPaperWideNote(note)) return 'PAPER TITLE'
  if (!note.page) return 'PAPER NOTE'
  const page = `PAGE ${String(note.page).padStart(2, '0')}`
  const quote = normalizeQuotedText(note.quote || note.anchor?.quote)
  if (quote) return fitLabel(`${page}  /  “${quote}”`, font, 7.5, maxWidth)
  if (!note.rect || !Number.isFinite(note.rect.x) || !Number.isFinite(note.rect.y)) return page
  const vertical = note.rect.y < 1 / 3 ? 'UPPER' : note.rect.y < 2 / 3 ? 'MIDDLE' : 'LOWER'
  const horizontal = note.rect.x < 1 / 3 ? 'LEFT' : note.rect.x < 2 / 3 ? 'CENTER' : 'RIGHT'
  return `${page}  /  ${vertical} ${horizontal}`
}

function wrapWord(word: string, lines: string[], font: import('pdf-lib').PDFFont, size: number, maxWidth: number): void {
  let line = ''
  for (const character of Array.from(word)) {
    if (line && font.widthOfTextAtSize(line + character, size) > maxWidth) {
      lines.push(line)
      line = character
    } else line += character
  }
  if (line) lines.push(line)
}

function wrapParagraph(paragraph: string, font: import('pdf-lib').PDFFont, size: number, maxWidth: number): string[] {
  if (!paragraph.trim()) return ['']
  const lines: string[] = []
  let line = ''
  for (const word of paragraph.trim().split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) { line = candidate; continue }
    if (line) lines.push(line)
    wrapWord(word, lines, font, size, maxWidth)
    line = ''
  }
  if (line) lines.push(line)
  return lines
}

function wrapText(value: unknown, font: import('pdf-lib').PDFFont, size: number, maxWidth: number): string[] {
  return String(value || '').split(/\r?\n/).flatMap(paragraph => wrapParagraph(paragraph, font, size, maxWidth))
}

export async function appendReviewAppendix(document: import('pdf-lib').PDFDocument, orderedNotes: readonly Annotation[], paperTitle: string | undefined, regularFontBytes: Uint8Array | undefined, boldFontBytes: Uint8Array | undefined, colors = true, paperSummary = '', overallRecommendation = '', paperPage: { width: number; height: number } | undefined = undefined, targets: Map<string, AppendixTarget> = new Map()): Promise<void> {
  const PAGE_WIDTH = paperPage?.width || 612
  const PAGE_HEIGHT = paperPage?.height || 792
  const LEFT = 54
  const RIGHT = PAGE_WIDTH - LEFT
  const contentWidth = RIGHT - LEFT
  const columnCount = contentWidth >= 460 ? 2 : 1
  const columnGap = columnCount === 2 ? 28 : 0
  const columnWidth = (contentWidth - columnGap) / columnCount
  document.registerFontkit(fontkit)
  if (!regularFontBytes || !boldFontBytes) throw new Error('PDF appendix fonts are required.')
  const regular = await document.embedFont(regularFontBytes, { subset: true })
  const bold = await document.embedFont(boldFontBytes, { subset: true })
  const ink = colors ? rgb(.16, .27, .22) : rgb(.18, .18, .18)
  const muted = colors ? rgb(.44, .53, .47) : rgb(.48, .48, .48)
  const paper = colors ? rgb(.997, .994, .981) : rgb(1, 1, 1)
  const rule = colors ? rgb(.76, .83, .76) : rgb(.82, .82, .82)
  const appendixPages: import('pdf-lib').PDFPage[] = []
  let page!: import('pdf-lib').PDFPage
  let y = 0

  function addPage(first = false): void {
    page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    appendixPages.push(page)
    page.drawRectangle({ x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, color: paper })
    page.drawText('PAPER REVIEW  /  REVIEW APPENDIX', { x: LEFT, y: PAGE_HEIGHT - 47, size: 8, font: bold, color: muted })
    page.drawLine({ start: { x: LEFT, y: PAGE_HEIGHT - 61 }, end: { x: RIGHT, y: PAGE_HEIGHT - 61 }, thickness: .8, color: rule })
    if (first) {
      page.drawText('Reviewer comments', { x: LEFT, y: PAGE_HEIGHT - 98, size: 25, font: bold, color: ink })
      const titleLines = wrapText(paperTitle || 'Current paper', regular, 11, contentWidth - 100).slice(0, 2)
      titleLines.forEach((line, index) => page.drawText(line, { x: LEFT, y: PAGE_HEIGHT - 123 - index * 14, size: 11, font: regular, color: muted }))
      const titleBottom = PAGE_HEIGHT - 123 - (titleLines.length - 1) * 14
      const count = `${orderedNotes.length} ${orderedNotes.length === 1 ? 'NOTE' : 'NOTES'}`
      page.drawText(count, { x: RIGHT - bold.widthOfTextAtSize(count, 8), y: PAGE_HEIGHT - 123, size: 8, font: bold, color: muted })
      page.drawLine({ start: { x: LEFT, y: titleBottom - 13 }, end: { x: RIGHT, y: titleBottom - 13 }, thickness: .6, color: rule })
      y = titleBottom - 40
    } else {
      page.drawText('Reviewer comments', { x: LEFT, y: PAGE_HEIGHT - 96, size: 14, font: bold, color: ink })
      y = PAGE_HEIGHT - 118
    }
  }

  addPage(true)
  if (!orderedNotes.length && !recommendationLabel(overallRecommendation) && !paperSummary?.trim()) {
    page.drawText('No comments yet', { x: LEFT, y: y - 20, size: 12, font: bold, color: ink })
    page.drawText('Add annotations to the paper, then export it again.', { x: LEFT, y: y - 39, size: 10, font: regular, color: muted })
  }

  function addPaperWideSection(title: string, body: string): void {
    if (!body?.trim()) return
    if (y < BOTTOM + 60) addPage()
    page.drawRectangle({ x: LEFT, y: y - 2, width: 3, height: 14, color: ink })
    page.drawText(title, { x: LEFT + 13, y, size: 12.5, font: bold, color: ink })
    y -= 23
    for (const line of wrapText(body.trim(), regular, 10.5, contentWidth - 24)) {
      if (y < BOTTOM + 15) {
        addPage()
        page.drawText(`${title}  /  CONTINUED`, { x: LEFT, y, size: 10, font: bold, color: muted })
        y -= 24
      }
      if (line) page.drawText(line, { x: LEFT + 13, y, size: 10.5, font: regular, color: ink })
      y -= line ? 13 : 8
    }
    y -= 22
  }

  addPaperWideSection('Overall recommendation', recommendationLabel(overallRecommendation))
  addPaperWideSection('Paper summary', paperSummary)
  if (orderedNotes.length && y < 150) addPage()

  let column = 0
  let columnTop = y
  function columnLeft(): number { return LEFT + column * (columnWidth + columnGap) }
  function columnRight(): number { return columnLeft() + columnWidth }
  function advanceColumn(): void {
    if (column + 1 < columnCount) {
      column++
      y = columnTop
      const dividerX = LEFT + columnWidth + columnGap / 2
      page.drawLine({ start: { x: dividerX, y: BOTTOM }, end: { x: dividerX, y: columnTop + 15 }, thickness: .5, color: rule })
    } else {
      addPage()
      column = 0
      columnTop = y
    }
  }

  const entries = orderedNotes.map((note, index) => ({ note, number: index + 1 }))
  for (const section of appendixSections) {
    if (!section) continue
    const sectionEntries = entries.filter(entry => entry.note.kind === section.kind)
    if (!sectionEntries.length) continue
    if (y < 150) advanceColumn()
    const color = colors ? (sectionColors[section.kind] || ink) : rgb(.38, .38, .38)
    page.drawRectangle({ x: columnLeft(), y: y - 2, width: 3, height: 14, color })
    page.drawText(section.title, { x: columnLeft() + 13, y, size: 12.5, font: bold, color: ink })
    const countText = String(sectionEntries.length).padStart(2, '0')
    page.drawText(countText, { x: columnRight() - bold.widthOfTextAtSize(countText, 8), y: y + 2, size: 8, font: bold, color: muted })
    y -= 20

    for (const { note, number } of sectionEntries) {
      const body = visibleNoteText(note)
      const lines = wrapText(body, regular, 10.5, columnWidth - 42)
      let position = 0
      do {
        if (y < 115) advanceColumn()
        const capacity = Math.max(1, Math.floor((y - BOTTOM - 25) / 13))
        const fragment = lines.slice(position, position + capacity)
        const height = 25 + fragment.length * 13
        page.drawCircle({ x: columnLeft() + 9, y: y - 9, size: 8, color })
        const marker = String(number)
        const markerSize = marker.length > 2 ? 5.5 : 7
        page.drawText(marker, { x: columnLeft() + 9 - bold.widthOfTextAtSize(marker, markerSize) / 2, y: y - 11.5, size: markerSize, font: bold, color: rgb(1, 1, 1) })
        const continuation = position ? '  /  CONTINUED' : ''
        const location = noteLocation(note, bold, columnWidth - 49 - bold.widthOfTextAtSize(continuation, 7.5))
        page.drawText(`${location}${continuation}`, { x: columnLeft() + 24, y: y - 11, size: 7.5, font: bold, color: muted })
        const target = targets.get(note.id)
        if (target) {
          const linkEnd = columnLeft() + 24 + bold.widthOfTextAtSize(location, 7.5)
          page.drawLine({ start: { x: columnLeft() + 24, y: y - 13 }, end: { x: linkEnd, y: y - 13 }, thickness: .4, color: muted })
          addPdfAnchorLink(document, page, target.page, [columnLeft() + 24, y - 16, linkEnd, y], target.point)
        }
        fragment.forEach((line, lineIndex) => {
          page.drawText(line || ' ', { x: columnLeft() + 24, y: y - 29 - lineIndex * 13, size: 10.5, font: regular, color: ink })
        })
        page.drawLine({ start: { x: columnLeft() + 24, y: y - height }, end: { x: columnRight(), y: y - height }, thickness: .45, color: rule })
        y -= height + 3
        position += fragment.length
      } while (position < lines.length)
    }
    y -= 15
  }

  appendixPages.forEach((sheet, index) => {
    sheet.drawLine({ start: { x: LEFT, y: 54 }, end: { x: RIGHT, y: 54 }, thickness: .7, color: rule })
    sheet.drawText('PAPER REVIEW', { x: LEFT, y: 36, size: 8, font: bold, color: muted })
    const number = `APPENDIX  ${index + 1} / ${appendixPages.length}`
    sheet.drawText(number, { x: RIGHT - regular.widthOfTextAtSize(number, 8), y: 36, size: 8, font: regular, color: muted })
  })
}
