import assert from 'node:assert/strict'
import test from 'node:test'
import { findPdfTitleRectangles } from '../app/features/review/data/pdfTitleLocation.ts'

const item = (str, x, y, width, height) => ({ str, transform: [height, 0, 0, height, x, y], width, height })

test('finds all lines of a paper title despite whitespace and punctuation differences', () => {
  const items = [
    item('Conference 2026', 20, 480, 80, 9),
    item('Context Selection via', 60, 420, 200, 20),
    item('Adaptive Slicing', 90, 394, 150, 20),
    item('Alice and Bob', 110, 360, 130, 11)
  ]
  assert.deepEqual(findPdfTitleRectangles(items, 'Context Selection via Adaptive Slicing', [0, 0, 400, 500]), [
    { x: 60, y: 420, width: 200, height: 20 },
    { x: 90, y: 394, width: 150, height: 20 }
  ])
})

test('uses the largest upper-page heading when PDF metadata does not match the title', () => {
  const items = [item('Proceedings header', 20, 480, 100, 8), item('The actual paper title', 70, 410, 260, 22), item('Body text below', 40, 180, 180, 12)]
  assert.deepEqual(findPdfTitleRectangles(items, 'unrelated-filename.pdf', [0, 0, 400, 500]), [
    { x: 70, y: 410, width: 260, height: 22 }
  ])
})
