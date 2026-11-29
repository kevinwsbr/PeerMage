import assert from 'node:assert/strict'
import test from 'node:test'
import { decodePdf, encodePdf } from '../app/features/review/data/projectFile.ts'

test('PDF bytes survive a project JSON roundtrip across base64 chunks', () => {
  const original = new Uint8Array(50_123)
  original.set(new TextEncoder().encode('%PDF-1.7'), 0)
  for (let index = 8; index < original.length; index++) original[index] = index % 256
  const json = JSON.stringify({ pdf: { encoding: 'base64', data: encodePdf(original) } })
  assert.deepEqual(new Uint8Array(decodePdf(JSON.parse(json).pdf.data)), original)
})

test('invalid or non-PDF project data is rejected', () => {
  assert.throws(() => decodePdf('!not-base64!'))
  assert.throws(() => decodePdf(encodePdf(new TextEncoder().encode('not a pdf'))))
})

test('PDFs with a short preamble can be reopened', () => {
  const bytes = new TextEncoder().encode('\uFEFF%PDF-1.7\n')
  assert.deepEqual(new Uint8Array(decodePdf(encodePdf(bytes))), bytes)
})
