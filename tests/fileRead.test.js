import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileBuffer } from '../app/features/review/data/fileRead.ts'

test('file buffer reads return bytes when the browser file succeeds', async () => {
  const bytes = new ArrayBuffer(8)
  assert.deepEqual(await readFileBuffer({ arrayBuffer: async () => bytes }), { data: bytes })
})

test('file buffer read failures become a result the picker can show to the user', async () => {
  const failure = new Error('file unavailable')
  const result = await readFileBuffer({ arrayBuffer: async () => { throw failure } })
  assert.deepEqual(result, { error: failure })
})
