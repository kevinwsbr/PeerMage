import test from 'node:test'
import assert from 'node:assert/strict'
import { changeAnnotationTypes } from '../app/features/review/data/bulkAnnotations.ts'

test('bulk type change updates selected annotations without losing their locations or text', () => {
  const annotations = [
    { id: 'a', kind: 'comment', body: 'First', page: 2, quote: 'Selected text', anchor: { quote: 'Selected text' }, createdAt: 12 },
    { id: 'b', kind: 'typo', body: 'Second', rect: { x: .2, y: .4, w: .1, h: .1 }, createdAt: 13 },
    { id: 'c', kind: 'strength', body: 'Third', createdAt: 14 }
  ]
  const changed = changeAnnotationTypes(annotations, ['a', 'b'], 'question', ['comment', 'typo', 'strength', 'question'])
  assert.deepEqual(changed, [
    { ...annotations[0], kind: 'question' },
    { ...annotations[1], kind: 'question' },
    annotations[2]
  ])
  assert.deepEqual(annotations.map(note => note.kind), ['comment', 'typo', 'strength'])
})

test('bulk type change rejects an unknown type', () => {
  const annotations = [{ id: 'a', kind: 'comment' }]
  assert.throws(() => changeAnnotationTypes(annotations, ['a'], 'unknown', ['comment', 'question']))
  assert.deepEqual(annotations, [{ id: 'a', kind: 'comment' }])
})
