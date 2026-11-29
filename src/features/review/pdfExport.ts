import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, PDFHexString, PDFName, rgb } from 'pdf-lib'
import { normalizeAnnotationQuotes } from './quoteText.ts'
import { isPaperWideNote, visibleNoteText } from './reviewNoteText.ts'
import { appendReviewAppendix } from './reviewAppendix.ts'
import { normalizePdfExportOptions } from './pdfExportOptions.ts'
import type { Annotation, AnnotationKind } from './domain.ts'
import type { PdfExportOptions } from './pdfExportOptions.ts'

interface ExportRectangle { x: number; y: number; width: number; height: number }
interface ExportTarget { page: import('pdf-lib').PDFPage; point: { x: number; y: number } }
interface PdfExportConfig extends Partial<PdfExportOptions> {
  regularFontBytes?: Uint8Array | undefined
  boldFontBytes?: Uint8Array | undefined
  paperTitle?: string | undefined
  paperSummary?: string | undefined
  overallRecommendation?: string | undefined
}

const kindLabels: Record<AnnotationKind, string> = {
  comment: 'Comment', major: 'Major comment', minor: 'Minor comment', typo: 'Typo',
  highlight: 'Highlight', strength: 'Strength', weakness: 'Weakness', question: 'Question'
}

const kindColors: Record<AnnotationKind, [number, number, number]> = {
  comment: [0.37, 0.55, 0.69], major: [0.74, 0.38, 0.32], minor: [0.40, 0.60, 0.72],
  typo: [0.71, 0.49, 0.23], highlight: [0.88, 0.69, 0.26],
  strength: [0.35, 0.57, 0.39], weakness: [0.79, 0.47, 0.35], question: [0.31, 0.49, 0.47]
}

const MARGIN_WIDTH = 230
const BOX_WIDTH = 194
const BOX_GAP = 12
const YELLOW_COMMENT: [number, number, number] = [1, .84, .12]
const MONOCHROME: [number, number, number] = [.38, .38, .38]

function accentColor(note: Annotation, options: PdfExportOptions): [number, number, number] {
  return options.colors ? (kindColors[note.kind] || kindColors.comment) : MONOCHROME
}

function commentText(note: Annotation): string {
  const body = visibleNoteText(note)
  if (note.kind === 'typo' && note.quote && note.body?.trim()) return body
  return note.quote ? `${body}\n\nPassage: “${note.quote}”` : body
}

function wrapText(value: unknown, font: { widthOfTextAtSize(text: string, size: number): number }, size: number, maxWidth: number): string[] {
  const lines: string[] = []
  for (const paragraph of String(value).split(/\r?\n/)) {
    if (!paragraph.trim()) { lines.push(''); continue }
    let line = ''
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) { line = candidate; continue }
      if (line) lines.push(line)
      line = ''
      for (const character of Array.from(word)) {
        if (line && font.widthOfTextAtSize(line + character, size) > maxWidth) {
          lines.push(line)
          line = character
        } else line += character
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

function validRectangles(rectangles: readonly ExportRectangle[] | undefined): ExportRectangle[] {
  return (rectangles || []).filter(rect =>
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) && rect.width > 0 && rect.height > 0
  )
}

function drawPassageHighlights(page: import('pdf-lib').PDFPage, rectangles: readonly ExportRectangle[], color: [number, number, number]) {
  for (const rect of rectangles) {
    page.drawRectangle({ x: rect.x, y: rect.y, width: rect.width, height: rect.height, color: rgb(...color), opacity: .18 })
  }
}

function drawTitleUnderlines(page: import('pdf-lib').PDFPage, rectangles: readonly ExportRectangle[], options: PdfExportOptions) {
  const color = options.colors ? rgb(.32, .38, .35) : rgb(.35, .35, .35)
  for (const rect of rectangles) {
    page.drawLine({ start: { x: rect.x, y: rect.y - 2 }, end: { x: rect.x + rect.width, y: rect.y - 2 }, thickness: 1, color })
  }
}

function addPdfComment(document: import('pdf-lib').PDFDocument, page: import('pdf-lib').PDFPage, note: Annotation, number: number, rect: number[]) {
  const annotation = document.context.obj({
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Text'),
    Rect: rect,
    Contents: PDFHexString.fromText(commentText(note)),
    T: PDFHexString.fromText(`${number}. ${kindLabels[note.kind] || 'Comment'}`),
    NM: PDFHexString.fromText(`paper-review-${note.id || number}`),
    Name: PDFName.of('Comment'),
    C: YELLOW_COMMENT,
    F: 4,
    Open: false
  })
  page.node.addAnnot(document.context.register(annotation))
}

function addInlineMarks(document: import('pdf-lib').PDFDocument, page: import('pdf-lib').PDFPage, notes: Array<{ note: Annotation; number: number }>, locations: Record<string, ExportRectangle[]>, options: PdfExportOptions) {
  const crop = page.getCropBox()
  let titleUnderlined = false
  for (const { note, number } of notes) {
    const rectangles = validRectangles(locations[note.id])
    if (isPaperWideNote(note) && rectangles.length && !titleUnderlined && (options.highlights || options.pdfComments)) {
      drawTitleUnderlines(page, rectangles, options)
      titleUnderlined = true
    }
    if (options.highlights && !isPaperWideNote(note)) drawPassageHighlights(page, rectangles, accentColor(note, options))
    if (!options.pdfComments) continue
    const last = rectangles.at(-1)
    const fallbackX = isPaperWideNote(note) ? crop.x + crop.width / 2 : crop.x + crop.width - 28
    const fallbackY = isPaperWideNote(note) ? crop.y + crop.height * .85 : crop.y + crop.height - 24 - number * 20
    const x = Math.max(crop.x + 6, Math.min(crop.x + crop.width - 22, last ? last.x + last.width + 6 : fallbackX))
    const y = Math.max(crop.y + 9, Math.min(crop.y + crop.height - 9, last ? last.y + last.height / 2 : fallbackY))
    addPdfComment(document, page, note, number, [x, y - 8, x + 16, y + 8])
  }
}

function addMarginComments(document: import('pdf-lib').PDFDocument, page: import('pdf-lib').PDFPage, notes: Array<{ note: Annotation; number: number }>, locations: Record<string, ExportRectangle[]>, regular: import('pdf-lib').PDFFont, bold: import('pdf-lib').PDFFont, options: PdfExportOptions, boxTargets: Map<string, ExportTarget>) {
  const { height } = page.getSize()
  const crop = page.getCropBox()
  const leftEdge = crop.x
  const rightEdge = crop.x + crop.width
  const boxes = notes.map(({ note, number }, index) => {
    const rectangles = validRectangles(locations[note.id])
    const last = rectangles.at(-1)
    const side = last && last.x + last.width / 2 < leftEdge + crop.width / 2 ? 'left' : 'right'
    const anchorX = last ? (side === 'left' ? Math.max(leftEdge + 5, last.x) : Math.min(rightEdge - 5, last.x + last.width)) : isPaperWideNote(note) ? leftEdge + crop.width / 2 : rightEdge - 30
    const anchorY = last ? last.y - 2 : isPaperWideNote(note) ? crop.y + crop.height * .85 : height - 34 - index * 24
    const lines = wrapText(visibleNoteText(note), regular, 9, BOX_WIDTH - 20)
    return { note, number, rectangles, side, anchorX, anchorY, lines, height: 32 + lines.length * 11, top: 0 }
  })

  let newHeight = height
  for (const side of ['left', 'right']) {
    const sideBoxes = boxes.filter(box => box.side === side).sort((a, b) => b.anchorY - a.anchorY || a.number - b.number)
    let previousBottom = height - 6
    for (const box of sideBoxes) {
      box.top = Math.min(box.anchorY + box.height / 2, previousBottom - BOX_GAP)
      previousBottom = box.top - box.height
    }
    const shift = Math.max(0, 18 - previousBottom)
    for (const box of sideBoxes) box.top += shift
    const firstSideBox = sideBoxes[0]
    if (firstSideBox) newHeight = Math.max(newHeight, firstSideBox.top + 18)
  }
  const leftMargin = MARGIN_WIDTH
  const rightMargin = MARGIN_WIDTH
  const media = page.getMediaBox()
  const mediaLeft = Math.min(media.x, leftEdge - leftMargin)
  const mediaRight = Math.max(media.x + media.width, rightEdge + rightMargin)
  const mediaTop = Math.max(media.y + media.height, crop.y + newHeight)
  page.setMediaBox(mediaLeft, media.y, mediaRight - mediaLeft, mediaTop - media.y)
  page.setCropBox(leftEdge - leftMargin, crop.y, crop.width + leftMargin + rightMargin, newHeight)
  for (const side of ['left', 'right']) {
    const x = side === 'left' ? leftEdge - MARGIN_WIDTH : rightEdge
    page.drawRectangle({ x, y: crop.y, width: MARGIN_WIDTH, height: newHeight, color: options.colors ? rgb(.985, .983, .97) : rgb(.985, .985, .985) })
    const borderX = side === 'left' ? leftEdge : rightEdge
    page.drawLine({ start: { x: borderX, y: crop.y }, end: { x: borderX, y: crop.y + newHeight }, thickness: .5, color: options.colors ? rgb(.82, .84, .82) : rgb(.82, .82, .82) })
  }

  let titleUnderlined = false
  for (const box of boxes) {
    const isLeft = box.side === 'left'
    const boxX = isLeft ? leftEdge - MARGIN_WIDTH + 16 : rightEdge + 20
    boxTargets.set(box.note.id, { page, point: { x: boxX, y: box.top } })
    const color = accentColor(box.note, options)
    const accent = rgb(...color)
    const bottom = box.top - box.height
    const middle = bottom + box.height / 2
    if (isPaperWideNote(box.note)) {
      if (!titleUnderlined && box.rectangles.length) {
        drawTitleUnderlines(page, box.rectangles, options)
        titleUnderlined = true
      }
    } else {
      if (options.highlights) drawPassageHighlights(page, box.rectangles, color)
      for (const rect of box.rectangles) {
        page.drawLine({ start: { x: rect.x, y: rect.y - 2 }, end: { x: rect.x + rect.width, y: rect.y - 2 }, thickness: 1.2, color: accent })
      }
    }
    const elbowX = isLeft ? leftEdge - 9 : rightEdge + 9
    const boxConnectionX = isLeft ? boxX + BOX_WIDTH : boxX
    page.drawLine({ start: { x: box.anchorX, y: box.anchorY }, end: { x: elbowX, y: box.anchorY }, thickness: .8, color: accent })
    page.drawLine({ start: { x: elbowX, y: box.anchorY }, end: { x: elbowX, y: middle }, thickness: .8, color: accent })
    page.drawLine({ start: { x: elbowX, y: middle }, end: { x: boxConnectionX, y: middle }, thickness: .8, color: accent })
    const fill = options.colors ? color.map(value => .92 + value * .08) : [.97, .97, .97]
    page.drawRectangle({ x: boxX, y: bottom, width: BOX_WIDTH, height: box.height, color: rgb(fill[0]!, fill[1]!, fill[2]!), borderColor: accent, borderWidth: .8 })
    page.drawRectangle({ x: isLeft ? boxX + BOX_WIDTH - 3 : boxX, y: bottom, width: 3, height: box.height, color: accent })
    const heading = `${box.number}. ${kindLabels[box.note.kind] || 'Comment'}`
    page.drawText(heading, { x: boxX + 10, y: box.top - 14, size: 8, font: bold, color: accent })
    box.lines.forEach((line, index) => {
      if (line) page.drawText(line, { x: boxX + 10, y: box.top - 29 - index * 11, size: 9, font: regular, color: options.colors ? rgb(.17, .22, .19) : rgb(.2, .2, .2) })
    })

    if (options.pdfComments) addPdfComment(document, page, box.note, box.number, [boxX + BOX_WIDTH - 18, box.top - 17, boxX + BOX_WIDTH - 2, box.top - 1])
  }
}

export async function createCommentedPdf(pdfBytes: ArrayBuffer | Uint8Array, annotations: readonly Annotation[], locations: Record<string, ExportRectangle[]> = {}, options: PdfExportConfig = {}): Promise<Uint8Array> {
  const document = await PDFDocument.load(pdfBytes)
  const pages = document.getPages()
  const report = normalizePdfExportOptions(options)
  let regular: import('pdf-lib').PDFFont | undefined
  let bold: import('pdf-lib').PDFFont | undefined
  if (report.sideNotes) {
    document.registerFontkit(fontkit)
    if (!options.regularFontBytes || !options.boldFontBytes) throw new Error('PDF export fonts are required for side notes.')
    regular = await document.embedFont(options.regularFontBytes, { subset: true })
    bold = await document.embedFont(options.boldFontBytes, { subset: true })
  }
  const ordered = annotations.map(normalizeAnnotationQuotes).sort((a, b) => (a.page || 0) - (b.page || 0) || a.createdAt - b.createdAt)
  const titleRect = ordered.filter(isPaperWideNote).flatMap(note => validRectangles(locations[note.id])).at(-1)
  const firstCrop = pages[0]?.getCropBox()
  const titlePoint = titleRect
    ? { x: titleRect.x, y: titleRect.y + titleRect.height }
    : { x: firstCrop ? firstCrop.x + firstCrop.width / 2 : 0, y: firstCrop ? firstCrop.y + firstCrop.height * .85 : 0 }
  const targets = new Map<string, ExportTarget>()
  const boxTargets = new Map<string, ExportTarget>()
  const byPage = new Map<number, Array<{ note: Annotation; number: number }>>()
  for (const [index, note] of ordered.entries()) {
    if (!pages.length) break
    const pageIndex = note.page !== null && Number.isInteger(note.page) && note.page >= 1 && note.page <= pages.length ? note.page - 1 : 0
    const page = pages[pageIndex]
    if (!page) continue
    const crop = page.getCropBox()
    const last = validRectangles(locations[note.id]).at(-1)
    const point = isPaperWideNote(note) ? titlePoint : last
      ? { x: last.x, y: last.y + last.height }
      : note.rect && Number.isFinite(note.rect.x) && Number.isFinite(note.rect.y)
        ? { x: crop.x + note.rect.x * crop.width, y: crop.y + (1 - note.rect.y) * crop.height }
        : { x: crop.x + crop.width / 2, y: crop.y + crop.height * .85 }
    targets.set(note.id, { page, point })
    if (!byPage.has(pageIndex)) byPage.set(pageIndex, [])
    byPage.get(pageIndex)?.push({ note, number: index + 1 })
  }
  for (const [pageIndex, page] of pages.entries()) {
    const notes = byPage.get(pageIndex) || []
    if (report.sideNotes && regular && bold) addMarginComments(document, page, notes, locations, regular, bold, report, boxTargets)
    else if (notes.length) addInlineMarks(document, page, notes, locations, report)
  }

  if (report.appendix && options.regularFontBytes && options.boldFontBytes) await appendReviewAppendix(document, ordered, options.paperTitle, options.regularFontBytes, options.boldFontBytes, report.colors, options.paperSummary, options.overallRecommendation, pages[0]?.getCropBox(), report.sideNotes ? boxTargets : targets)
  return document.save()
}
