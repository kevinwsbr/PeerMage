import test from 'node:test'
import assert from 'node:assert/strict'
import { readPdfExportPreferences, savePdfExportPreferences } from '../app/features/review/repositories/pdfExportPreferences.ts'

function withWindow(value, run) {
  const previousWindow = globalThis.window
  Object.defineProperty(globalThis, 'window', { configurable: true, value })
  try { run() }
  finally {
    if (previousWindow === undefined) delete globalThis.window
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow })
  }
}

test('export preferences report blocked storage and fall back to defaults', () => {
  withWindow({ get localStorage() { throw new Error('blocked') } }, () => {
    const errors = []
    const options = readPdfExportPreferences(message => errors.push(message))
    assert.equal(options.sideNotes, true)
    assert.equal(options.highlights, true)
    assert.match(errors[0], /could not be loaded/)
  })
})

test('export preference read and write failures are reported without escaping', () => {
  withWindow({
    localStorage: {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('quota') }
    }
  }, () => {
    const errors = []
    readPdfExportPreferences(message => errors.push(message))
    savePdfExportPreferences({ sideNotes: true, pdfComments: true, appendix: true, colors: true, highlights: true }, message => errors.push(message))
    assert.equal(errors.length, 2)
    assert.match(errors[0], /could not be loaded/)
    assert.match(errors[1], /could not be saved/)
  })
})

test('export preferences preserve stored choices', () => {
  const values = new Map([['paper-review:pdf-export-options', JSON.stringify({ sideNotes: false, highlights: false })]])
  withWindow({
    localStorage: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value)
    }
  }, () => {
    const errors = []
    const options = readPdfExportPreferences(message => errors.push(message))
    assert.equal(options.sideNotes, false)
    assert.equal(options.highlights, false)
    savePdfExportPreferences(options, message => errors.push(message))
    assert.deepEqual(errors, [])
    assert.deepEqual(JSON.parse(values.get('paper-review:pdf-export-options')), options)
  })
})
