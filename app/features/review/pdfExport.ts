import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, PDFHexString, PDFName, rgb } from 'pdf-lib'
import { normalizeAnnotationQuotes } from './data/quoteText.ts'
import { isPaperWideNote, visibleNoteText } from './data/reviewNoteText.ts'
import { appendReviewAppendix } from './reviewAppendix.ts'
import { normalizePdfExportOptions } from './data/pdfExportOptions.ts'
import type { Annotation, AnnotationKind } from './types/domain.ts'
import type { PdfExportOptions } from './types/pdfExport.ts'

interface ExportRectangle { x: number; y: number; width: number; height: number }
interface ExportTarget { page: import('pdf-lib').PDFPage; point: { x: number; y: number } }
interface PageAnnotationStrategy {
  appendixTargets: Map<string, ExportTarget>
  renderPage(page: import('pdf-lib').PDFPage, notes: Array<{ note: Annotation; number: number }>): void
}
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

function wrapParagraph(paragraph: string, font: { widthOfTextAtSize(text: string, size: number): number }, size: number, maxWidth: number): string[] {
  if (!paragraph.trim()) return ['']
  const lines: string[] = []
  let line = ''
  for (const word of paragraph.trim().split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) { line = candidate; continue }
    if (line) lines.push(line)
    line = appendWrappedWord(word, line, lines, font, size, maxWidth)
  }
  if (line) lines.push(line)
  return lines
}

function appendWrappedWord(word: string, initialLine: string, lines: string[], font: { widthOfTextAtSize(text: string, size: number): number }, size: number, maxWidth: number): string {
  let line = ''
  for (const character of Array.from(word)) {
    if (line && font.widthOfTextAtSize(line + character, size) > maxWidth) {
      lines.push(line)
      line = character
    } else line += character
  }
  return line || initialLine
}

function wrapText(value: unknown, font: { widthOfTextAtSize(text: string, size: number): number }, size: number, maxWidth: number): string[] {
  return String(value).split(/\r?\n/).flatMap(paragraph => wrapParagraph(paragraph, font, size, maxWidth))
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

function addInlineNote(document: import('pdf-lib').PDFDocument, page: import('pdf-lib').PDFPage, note: Annotation, number: number, locations: Record<string, ExportRectangle[]>, options: PdfExportOptions, underlineTitle: boolean): boolean {
  const crop = page.getCropBox()
  const rectangles = validRectangles(locations[note.id])
  const general = isPaperWideNote(note)
  const shouldUnderline = general && rectangles.length > 0 && !underlineTitle && (options.highlights || options.pdfComments)
  if (shouldUnderline) drawTitleUnderlines(page, rectangles, options)
  if (options.highlights && !general) drawPassageHighlights(page, rectangles, accentColor(note, options))
  if (options.pdfComments) {
    const last = rectangles.at(-1)
    const fallbackX = general ? crop.x + crop.width / 2 : crop.x + crop.width - 28
    const fallbackY = general ? crop.y + crop.height * .85 : crop.y + crop.height - 24 - number * 20
    const x = Math.max(crop.x + 6, Math.min(crop.x + crop.width - 22, last ? last.x + last.width + 6 : fallbackX))
    const y = Math.max(crop.y + 9, Math.min(crop.y + crop.height - 9, last ? last.y + last.height / 2 : fallbackY))
    addPdfComment(document, page, note, number, [x, y - 8, x + 16, y + 8])
  }
  return underlineTitle || shouldUnderline
}

function addInlineMarks(document: import('pdf-lib').PDFDocument, page: import('pdf-lib').PDFPage, notes: Array<{ note: Annotation; number: number }>, locations: Record<string, ExportRectangle[]>, options: PdfExportOptions) {
  let titleUnderlined = false
  for (const { note, number } of notes) titleUnderlined = addInlineNote(document, page, note, number, locations, options, titleUnderlined)
}

interface MarginBox {
  note: Annotation
  number: number
  rectangles: ExportRectangle[]
  side: 'left' | 'right'
  anchorX: number
  anchorY: number
  lines: string[]
  height: number
  top: number
}

function positionMarginBoxes(boxes: MarginBox[], height: number): number {
  let newHeight = height
  for (const side of ['left', 'right'] as const) {
    const sideBoxes = boxes.filter(box => box.side === side).sort((a, b) => b.anchorY - a.anchorY || a.number - b.number)
    let previousBottom = height - 6
    for (const box of sideBoxes) {
      box.top = Math.min(box.anchorY + box.height / 2, previousBottom - BOX_GAP)
      previousBottom = box.top - box.height
    }
    const shift = Math.max(0, 18 - previousBottom)
    for (const box of sideBoxes) box.top += shift
    const firstBox = sideBoxes[0]
    if (firstBox) newHeight = Math.max(newHeight, firstBox.top + 18)
  }
  return newHeight
}

function expandPageForMargins(page: import('pdf-lib').PDFPage, crop: ReturnType<import('pdf-lib').PDFPage['getCropBox']>, newHeight: number, colors: boolean): { leftEdge: number; rightEdge: number } {
  const leftEdge = crop.x
  const rightEdge = crop.x + crop.width
  const media = page.getMediaBox()
  const mediaLeft = Math.min(media.x, leftEdge - MARGIN_WIDTH)
  const mediaRight = Math.max(media.x + media.width, rightEdge + MARGIN_WIDTH)
  const mediaTop = Math.max(media.y + media.height, crop.y + newHeight)
  page.setMediaBox(mediaLeft, media.y, mediaRight - mediaLeft, mediaTop - media.y)
  page.setCropBox(leftEdge - MARGIN_WIDTH, crop.y, crop.width + MARGIN_WIDTH * 2, newHeight)
  for (const side of ['left', 'right'] as const) {
    const x = side === 'left' ? leftEdge - MARGIN_WIDTH : rightEdge
    page.drawRectangle({ x, y: crop.y, width: MARGIN_WIDTH, height: newHeight, color: colors ? rgb(.985, .983, .97) : rgb(.985, .985, .985) })
    const borderX = side === 'left' ? leftEdge : rightEdge
    page.drawLine({ start: { x: borderX, y: crop.y }, end: { x: borderX, y: crop.y + newHeight }, thickness: .5, color: colors ? rgb(.82, .84, .82) : rgb(.82, .82, .82) })
  }
  return { leftEdge, rightEdge }
}

function drawMarginBox(document: import('pdf-lib').PDFDocument, page: import('pdf-lib').PDFPage, box: MarginBox, leftEdge: number, rightEdge: number, regular: import('pdf-lib').PDFFont, bold: import('pdf-lib').PDFFont, options: PdfExportOptions, boxTargets: Map<string, ExportTarget>, underlineTitle: boolean): boolean {
  const isLeft = box.side === 'left'
  const boxX = isLeft ? leftEdge - MARGIN_WIDTH + 16 : rightEdge + 20
  boxTargets.set(box.note.id, { page, point: { x: boxX, y: box.top } })
  const color = accentColor(box.note, options)
  const accent = rgb(...color)
  const bottom = box.top - box.height
  const middle = bottom + box.height / 2
  const general = isPaperWideNote(box.note)
  const shouldUnderline = general && !underlineTitle && box.rectangles.length > 0
  if (shouldUnderline) drawTitleUnderlines(page, box.rectangles, options)
  if (!general) {
    if (options.highlights) drawPassageHighlights(page, box.rectangles, color)
    for (const rect of box.rectangles) page.drawLine({ start: { x: rect.x, y: rect.y - 2 }, end: { x: rect.x + rect.width, y: rect.y - 2 }, thickness: 1.2, color: accent })
  }
  const elbowX = isLeft ? leftEdge - 9 : rightEdge + 9
  const boxConnectionX = isLeft ? boxX + BOX_WIDTH : boxX
  page.drawLine({ start: { x: box.anchorX, y: box.anchorY }, end: { x: elbowX, y: box.anchorY }, thickness: .8, color: accent })
  page.drawLine({ start: { x: elbowX, y: box.anchorY }, end: { x: elbowX, y: middle }, thickness: .8, color: accent })
  page.drawLine({ start: { x: elbowX, y: middle }, end: { x: boxConnectionX, y: middle }, thickness: .8, color: accent })
  const fill = options.colors ? color.map(value => .92 + value * .08) : [.97, .97, .97]
  page.drawRectangle({ x: boxX, y: bottom, width: BOX_WIDTH, height: box.height, color: rgb(fill[0]!, fill[1]!, fill[2]!), borderColor: accent, borderWidth: .8 })
  page.drawRectangle({ x: isLeft ? boxX + BOX_WIDTH - 3 : boxX, y: bottom, width: 3, height: box.height, color: accent })
  page.drawText(`${box.number}. ${kindLabels[box.note.kind] || 'Comment'}`, { x: boxX + 10, y: box.top - 14, size: 8, font: bold, color: accent })
  box.lines.forEach((line, index) => {
    if (line) page.drawText(line, { x: boxX + 10, y: box.top - 29 - index * 11, size: 9, font: regular, color: options.colors ? rgb(.17, .22, .19) : rgb(.2, .2, .2) })
  })
  if (options.pdfComments) addPdfComment(document, page, box.note, box.number, [boxX + BOX_WIDTH - 18, box.top - 17, boxX + BOX_WIDTH - 2, box.top - 1])
  return underlineTitle || shouldUnderline
}

function addMarginComments(document: import('pdf-lib').PDFDocument, page: import('pdf-lib').PDFPage, notes: Array<{ note: Annotation; number: number }>, locations: Record<string, ExportRectangle[]>, regular: import('pdf-lib').PDFFont, bold: import('pdf-lib').PDFFont, options: PdfExportOptions, boxTargets: Map<string, ExportTarget>) {
  const { height } = page.getSize()
  const crop = page.getCropBox()
  const leftEdge = crop.x
  const rightEdge = crop.x + crop.width
  const boxes: MarginBox[] = notes.map(({ note, number }, index) => {
    const rectangles = validRectangles(locations[note.id])
    const last = rectangles.at(-1)
    const side = last && last.x + last.width / 2 < leftEdge + crop.width / 2 ? 'left' : 'right'
    const anchorX = last ? (side === 'left' ? Math.max(leftEdge + 5, last.x) : Math.min(rightEdge - 5, last.x + last.width)) : isPaperWideNote(note) ? leftEdge + crop.width / 2 : rightEdge - 30
    const anchorY = last ? last.y - 2 : isPaperWideNote(note) ? crop.y + crop.height * .85 : height - 34 - index * 24
    const lines = wrapText(visibleNoteText(note), regular, 9, BOX_WIDTH - 20)
    return { note, number, rectangles, side, anchorX, anchorY, lines, height: 32 + lines.length * 11, top: 0 }
  })
  const newHeight = positionMarginBoxes(boxes, height)
  expandPageForMargins(page, crop, newHeight, options.colors)
  let titleUnderlined = false
  for (const box of boxes) titleUnderlined = drawMarginBox(document, page, box, leftEdge, rightEdge, regular, bold, options, boxTargets, titleUnderlined)
}

function targetPoint(note: Annotation, page: import('pdf-lib').PDFPage, titlePoint: { x: number; y: number }, locations: Record<string, ExportRectangle[]>): { x: number; y: number } {
  if (isPaperWideNote(note)) return titlePoint
  const crop = page.getCropBox()
  const last = validRectangles(locations[note.id]).at(-1)
  if (last) return { x: last.x, y: last.y + last.height }
  if (note.rect && Number.isFinite(note.rect.x) && Number.isFinite(note.rect.y)) {
    return { x: crop.x + note.rect.x * crop.width, y: crop.y + (1 - note.rect.y) * crop.height }
  }
  return { x: crop.x + crop.width / 2, y: crop.y + crop.height * .85 }
}

function createTargets(pages: import('pdf-lib').PDFPage[], ordered: Annotation[], locations: Record<string, ExportRectangle[]>, titlePoint: { x: number; y: number }): { targets: Map<string, ExportTarget>; byPage: Map<number, Array<{ note: Annotation; number: number }>> } {
  const targets = new Map<string, ExportTarget>()
  const byPage = new Map<number, Array<{ note: Annotation; number: number }>>()
  for (const [index, note] of ordered.entries()) {
    if (!pages.length) break
    const pageIndex = note.page !== null && Number.isInteger(note.page) && note.page >= 1 && note.page <= pages.length ? note.page - 1 : 0
    const page = pages[pageIndex]
    if (!page) continue
    targets.set(note.id, { page, point: targetPoint(note, page, titlePoint, locations) })
    const pageNotes = byPage.get(pageIndex) || []
    pageNotes.push({ note, number: index + 1 })
    byPage.set(pageIndex, pageNotes)
  }
  return { targets, byPage }
}

function titlePointFor(pages: import('pdf-lib').PDFPage[], ordered: Annotation[], locations: Record<string, ExportRectangle[]>): { x: number; y: number } {
  const titleRect = ordered.filter(isPaperWideNote).flatMap(note => validRectangles(locations[note.id])).at(-1)
  const firstCrop = pages[0]?.getCropBox()
  return titleRect
    ? { x: titleRect.x, y: titleRect.y + titleRect.height }
    : { x: firstCrop ? firstCrop.x + firstCrop.width / 2 : 0, y: firstCrop ? firstCrop.y + firstCrop.height * .85 : 0 }
}

async function embedSideNoteFonts(document: import('pdf-lib').PDFDocument, options: PdfExportConfig, enabled: boolean): Promise<{ regular?: import('pdf-lib').PDFFont; bold?: import('pdf-lib').PDFFont }> {
  if (!enabled) return {}
  document.registerFontkit(fontkit)
  if (!options.regularFontBytes || !options.boldFontBytes) throw new Error('PDF export fonts are required for side notes.')
  return {
    regular: await document.embedFont(options.regularFontBytes, { subset: true }),
    bold: await document.embedFont(options.boldFontBytes, { subset: true })
  }
}

function createInlineAnnotationStrategy(
  document: import('pdf-lib').PDFDocument,
  locations: Record<string, ExportRectangle[]>,
  options: PdfExportOptions,
  targets: Map<string, ExportTarget>
): PageAnnotationStrategy {
  return {
    appendixTargets: targets,
    renderPage(page, notes) { addInlineMarks(document, page, notes, locations, options) }
  }
}

function createMarginNoteStrategy(
  document: import('pdf-lib').PDFDocument,
  locations: Record<string, ExportRectangle[]>,
  options: PdfExportOptions,
  regular: import('pdf-lib').PDFFont,
  bold: import('pdf-lib').PDFFont
): PageAnnotationStrategy {
  const boxTargets = new Map<string, ExportTarget>()
  return {
    appendixTargets: boxTargets,
    renderPage(page, notes) { addMarginComments(document, page, notes, locations, regular, bold, options, boxTargets) }
  }
}

export async function createCommentedPdf(pdfBytes: ArrayBuffer | Uint8Array, annotations: readonly Annotation[], locations: Record<string, ExportRectangle[]> = {}, options: PdfExportConfig = {}): Promise<Uint8Array> {
  const document = await PDFDocument.load(pdfBytes)
  const pages = document.getPages()
  const report = normalizePdfExportOptions(options)
  const { regular, bold } = await embedSideNoteFonts(document, options, report.sideNotes)
  const ordered = annotations.map(normalizeAnnotationQuotes).sort((a, b) => (a.page || 0) - (b.page || 0) || a.createdAt - b.createdAt)
  const titlePoint = titlePointFor(pages, ordered, locations)
  const { targets, byPage } = createTargets(pages, ordered, locations, titlePoint)
  const placementStrategy = report.sideNotes && regular && bold
    ? createMarginNoteStrategy(document, locations, report, regular, bold)
    : createInlineAnnotationStrategy(document, locations, report, targets)
  for (const [pageIndex, page] of pages.entries()) {
    const notes = byPage.get(pageIndex) || []
    placementStrategy.renderPage(page, notes)
  }

  if (report.appendix && options.regularFontBytes && options.boldFontBytes) await appendReviewAppendix(document, ordered, options.paperTitle, options.regularFontBytes, options.boldFontBytes, report.colors, options.paperSummary, options.overallRecommendation, pages[0]?.getCropBox(), placementStrategy.appendixTargets)
  return document.save()
}
