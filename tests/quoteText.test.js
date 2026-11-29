import assert from 'node:assert/strict'
import test from 'node:test'
import { findQuoteOffsets, normalizeAnnotationQuotes, normalizeQuotedText } from '../app/features/review/data/quoteText.ts'

test('selected passages become one line', () => {
  assert.equal(normalizeQuotedText('  A result\n  from the paper\r\nwith extra   spaces  '), 'A result from the paper with extra spaces')
})

test('quote matching ignores PDF text-layer line breaks and spacing', () => {
  const spans = ['Our central ', 'claim\n is ', 'simple.']
  const range = findQuoteOffsets(spans, 'central\nclaim is')
  assert.ok(range)
  assert.equal(spans.join('').slice(range.start, range.end).replace(/\s+/g, ''), 'centralclaimis')
})

test('older annotation quotes are normalized without changing the reviewer comment', () => {
  const note = normalizeAnnotationQuotes({ body: 'First point\nSecond point', quote: 'quoted\n passage', anchor: { quote: 'quoted\n passage' } })
  assert.equal(note.body, 'First point\nSecond point')
  assert.equal(note.quote, 'quoted passage')
  assert.equal(note.anchor.quote, 'quoted passage')
})
