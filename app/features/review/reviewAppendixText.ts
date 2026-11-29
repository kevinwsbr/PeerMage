import { normalizeQuotedText } from './data/quoteText.ts'
import { isPaperWideNote } from './data/reviewNoteText.ts'
import type { Annotation } from './types/domain.ts'
import type { PDFFont } from 'pdf-lib'

function fitLabel(value: string, font: PDFFont, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(value, size) <= maxWidth) return value

  let label = ''
  for (const character of Array.from(value)) {
    if (font.widthOfTextAtSize(`${label}${character}…`, size) > maxWidth) break
    label += character
  }
  return `${label}…`
}

export function noteLocation(note: Annotation, font: PDFFont, maxWidth = 455): string {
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

function wrapWord(word: string, lines: string[], font: PDFFont, size: number, maxWidth: number): void {
  let line = ''
  for (const character of Array.from(word)) {
    if (line && font.widthOfTextAtSize(line + character, size) > maxWidth) {
      lines.push(line)
      line = character
    } else {
      line += character
    }
  }
  if (line) lines.push(line)
}

function wrapParagraph(paragraph: string, font: PDFFont, size: number, maxWidth: number): string[] {
  if (!paragraph.trim()) return ['']

  const lines: string[] = []
  let line = ''
  for (const word of paragraph.trim().split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate
      continue
    }

    if (line) lines.push(line)
    wrapWord(word, lines, font, size, maxWidth)
    line = ''
  }
  if (line) lines.push(line)
  return lines
}

export function wrapAppendixText(value: unknown, font: PDFFont, size: number, maxWidth: number): string[] {
  return String(value || '')
    .split(/\r?\n/)
    .flatMap(paragraph => wrapParagraph(paragraph, font, size, maxWidth))
}
