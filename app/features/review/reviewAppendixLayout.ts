import { rgb } from 'pdf-lib'
import type { PDFFont, PDFDocument, PDFPage } from 'pdf-lib'
import { wrapAppendixText } from './reviewAppendixText.ts'

const BOTTOM = 76
const LEFT = 54

export interface AppendixLayoutOptions {
  document: PDFDocument
  paperTitle: string | undefined
  noteCount: number
  paperPage: { width: number; height: number } | undefined
  colors: boolean
  regular: PDFFont
  bold: PDFFont
}

export class ReviewAppendixLayout {
  readonly document: PDFDocument
  readonly paperWidth: number
  readonly pageHeight: number
  readonly left = LEFT
  readonly right: number
  readonly contentWidth: number
  readonly columnCount: number
  readonly columnGap: number
  readonly columnWidth: number
  readonly regular: PDFFont
  readonly bold: PDFFont
  readonly ink: ReturnType<typeof rgb>
  readonly muted: ReturnType<typeof rgb>
  readonly rule: ReturnType<typeof rgb>

  readonly pages: PDFPage[] = []
  page!: PDFPage
  y = 0
  column = 0
  columnTop = 0

  private readonly noteCount: number
  private readonly paperTitle: string | undefined
  private readonly paper: ReturnType<typeof rgb>

  constructor(options: AppendixLayoutOptions) {
    this.document = options.document
    this.noteCount = options.noteCount
    this.paperTitle = options.paperTitle
    this.paperWidth = options.paperPage?.width || 612
    this.pageHeight = options.paperPage?.height || 792
    this.right = this.paperWidth - LEFT
    this.contentWidth = this.right - LEFT
    this.columnCount = this.contentWidth >= 460 ? 2 : 1
    this.columnGap = this.columnCount === 2 ? 28 : 0
    this.columnWidth = (this.contentWidth - this.columnGap) / this.columnCount
    this.regular = options.regular
    this.bold = options.bold
    this.ink = options.colors ? rgb(.16, .27, .22) : rgb(.18, .18, .18)
    this.muted = options.colors ? rgb(.44, .53, .47) : rgb(.48, .48, .48)
    this.paper = options.colors ? rgb(.997, .994, .981) : rgb(1, 1, 1)
    this.rule = options.colors ? rgb(.76, .83, .76) : rgb(.82, .82, .82)
  }

  addPage(first = false): void {
    this.page = this.document.addPage([this.paperWidth, this.pageHeight])
    this.pages.push(this.page)
    this.page.drawRectangle({
      x: 0,
      y: 0,
      width: this.paperWidth,
      height: this.pageHeight,
      color: this.paper
    })
    this.page.drawText('PAPER REVIEW  /  REVIEW APPENDIX', {
      x: this.left,
      y: this.pageHeight - 47,
      size: 8,
      font: this.bold,
      color: this.muted
    })
    this.page.drawLine({
      start: { x: this.left, y: this.pageHeight - 61 },
      end: { x: this.right, y: this.pageHeight - 61 },
      thickness: .8,
      color: this.rule
    })

    if (first) {
      this.addFirstPageHeading()
      return
    }

    this.page.drawText('Reviewer comments', {
      x: this.left,
      y: this.pageHeight - 96,
      size: 14,
      font: this.bold,
      color: this.ink
    })
    this.y = this.pageHeight - 118
  }

  addEmptyNotice(): void {
    this.page.drawText('No comments yet', {
      x: this.left,
      y: this.y - 20,
      size: 12,
      font: this.bold,
      color: this.ink
    })
    this.page.drawText('Add annotations to the paper, then export it again.', {
      x: this.left,
      y: this.y - 39,
      size: 10,
      font: this.regular,
      color: this.muted
    })
  }

  addPaperWideSection(title: string, body: string): void {
    if (!body.trim()) return
    if (this.y < BOTTOM + 60) this.addPage()

    this.page.drawRectangle({ x: this.left, y: this.y - 2, width: 3, height: 14, color: this.ink })
    this.page.drawText(title, { x: this.left + 13, y: this.y, size: 12.5, font: this.bold, color: this.ink })
    this.y -= 23

    const lines = wrapAppendixText(body.trim(), this.regular, 10.5, this.contentWidth - 24)
    for (const line of lines) this.addPaperWideLine(title, line)
    this.y -= 22
  }

  startColumns(): void {
    this.column = 0
    this.columnTop = this.y
  }

  columnLeft(): number {
    return this.left + this.column * (this.columnWidth + this.columnGap)
  }

  columnRight(): number {
    return this.columnLeft() + this.columnWidth
  }

  advanceColumn(): void {
    if (this.column + 1 >= this.columnCount) {
      this.addPage()
      this.column = 0
      this.columnTop = this.y
      return
    }

    this.column++
    this.y = this.columnTop
    const dividerX = this.left + this.columnWidth + this.columnGap / 2
    this.page.drawLine({
      start: { x: dividerX, y: BOTTOM },
      end: { x: dividerX, y: this.columnTop + 15 },
      thickness: .5,
      color: this.rule
    })
  }

  drawFooters(): void {
    this.pages.forEach((sheet, index) => {
      sheet.drawLine({
        start: { x: this.left, y: 54 },
        end: { x: this.right, y: 54 },
        thickness: .7,
        color: this.rule
      })
      sheet.drawText('PAPER REVIEW', {
        x: this.left,
        y: 36,
        size: 8,
        font: this.bold,
        color: this.muted
      })
      const number = `APPENDIX  ${index + 1} / ${this.pages.length}`
      sheet.drawText(number, {
        x: this.right - this.regular.widthOfTextAtSize(number, 8),
        y: 36,
        size: 8,
        font: this.regular,
        color: this.muted
      })
    })
  }

  private addFirstPageHeading(): void {
    this.page.drawText('Reviewer comments', {
      x: this.left,
      y: this.pageHeight - 98,
      size: 25,
      font: this.bold,
      color: this.ink
    })

    const titleLines = wrapAppendixText(this.paperTitle || 'Current paper', this.regular, 11, this.contentWidth - 100).slice(0, 2)
    titleLines.forEach((line, index) => {
      this.page.drawText(line, {
        x: this.left,
        y: this.pageHeight - 123 - index * 14,
        size: 11,
        font: this.regular,
        color: this.muted
      })
    })

    const titleBottom = this.pageHeight - 123 - (titleLines.length - 1) * 14
    const count = `${this.noteCount} ${this.noteCount === 1 ? 'NOTE' : 'NOTES'}`
    this.page.drawText(count, {
      x: this.right - this.bold.widthOfTextAtSize(count, 8),
      y: this.pageHeight - 123,
      size: 8,
      font: this.bold,
      color: this.muted
    })
    this.page.drawLine({
      start: { x: this.left, y: titleBottom - 13 },
      end: { x: this.right, y: titleBottom - 13 },
      thickness: .6,
      color: this.rule
    })
    this.y = titleBottom - 40
  }

  private addPaperWideLine(title: string, line: string): void {
    if (this.y < BOTTOM + 15) {
      this.addPage()
      this.page.drawText(`${title}  /  CONTINUED`, {
        x: this.left,
        y: this.y,
        size: 10,
        font: this.bold,
        color: this.muted
      })
      this.y -= 24
    }

    if (line) {
      this.page.drawText(line, {
        x: this.left + 13,
        y: this.y,
        size: 10.5,
        font: this.regular,
        color: this.ink
      })
    }
    this.y -= line ? 13 : 8
  }
}
