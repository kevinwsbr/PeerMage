import assert from 'node:assert/strict'
import test from 'node:test'
import { encodePdf } from '../app/features/review/data/projectFile.ts'
import { parseProjectImport } from '../app/features/review/data/projectImport.ts'

const note = { id: 'note-1', kind: 'comment', body: 'A note', page: 1, createdAt: 1 }

test('project import validates embedded PDF and returns review data without applying it', () => {
  const pdf = new TextEncoder().encode('%PDF-1.7\ncontent')
  const parsed = parseProjectImport(JSON.stringify({
    projectName: 'Study', fingerprint: 'pdf-fingerprint',
    pdf: { name: 'study.pdf', encoding: 'base64', data: encodePdf(pdf) },
    annotations: [note], paperSummary: 'Summary'
  }))

  assert.equal(parsed.type, 'embedded-pdf')
  assert.equal(parsed.projectName, 'Study')
  assert.deepEqual(new Uint8Array(parsed.pdfData), pdf)
  assert.deepEqual(parsed.review.annotations, [note])
})

test('notes-only legacy projects require a fingerprint and preserve general comments', () => {
  const parsed = parseProjectImport(JSON.stringify({
    fingerprint: 'matching-pdf', annotations: [note], generalComments: 'Older note'
  }))

  assert.equal(parsed.type, 'notes-only')
  assert.equal(parsed.fingerprint, 'matching-pdf')
  assert.equal(parsed.review.generalComments, 'Older note')
})

test('malformed JSON, notes, and embedded PDFs are rejected before application', () => {
  assert.throws(() => parseProjectImport('{'), /valid JSON/)
  assert.throws(() => parseProjectImport(JSON.stringify({ annotations: [{ ...note, kind: 'unknown' }] })), /invalid notes/)
  assert.throws(() => parseProjectImport(JSON.stringify({ annotations: [note], pdf: { name: 'study.pdf', encoding: 'base64', data: 'bad' } })), /project PDF is invalid/)
})
