import type { AnnotationQuote, QuoteOffsets } from '../types/review.ts'

export function normalizeQuotedText(value: unknown): string {
  return String(value || '').replace(/\s+/gu, ' ').trim()
}

export function normalizeAnnotationQuotes<T extends AnnotationQuote>(note: T): T {
  return {
    ...note,
    quote: normalizeQuotedText(note.quote),
    anchor: note.anchor ? { ...note.anchor, quote: normalizeQuotedText(note.anchor.quote) } : note.anchor
  }
}

export function findQuoteOffsets(spans: readonly string[], quote: string): QuoteOffsets | null {
  const target = normalizeQuotedText(quote).replace(/\s/gu, '')
  if (!target) return null
  const source = spans.join('')
  const positions: number[] = []
  let compact = ''
  for (let index = 0; index < source.length; index++) {
    const character = source[index]
    if (character === undefined || /\s/u.test(character)) continue
    compact += source[index]
    positions.push(index)
  }
  const match = compact.indexOf(target)
  if (match < 0) return null
  const start = positions[match]
  const end = positions[match + target.length - 1]
  if (start === undefined || end === undefined) return null
  return { start, end: end + 1 }
}
