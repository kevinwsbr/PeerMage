import assert from 'node:assert/strict'
import test from 'node:test'
import { parseReviewComments } from '../app/features/review/data/importReviewComments.ts'

test('imports grouped bullets as typed paper-wide comments', () => {
  const source = `Strengths (2)\\
• Clear motivation.\\
• Useful SQS measure.

Weaknesses (1)\\
• The gain is only 0.9\\~3.1 p.p.

Major comments (1)\\
• Compare with the closest baseline.

Minor comments (1)\\
• Report the model version.

General comments (1)\\
• Explain the prompt.

Questions (1)\\
• Which commit was retrieved?`
  const { notes, warnings } = parseReviewComments(source)
  assert.deepEqual(notes.map(note => note.kind), ['strength', 'strength', 'weakness', 'major', 'minor', 'comment', 'question'])
  assert.equal(notes[2].body, 'The gain is only 0.9~3.1 p.p.')
  assert.deepEqual(warnings, [])
})

test('joins wrapped comment lines and warns when a heading count is stale', () => {
  const { notes, warnings } = parseReviewComments('Strengths (2)\r\n• This is a long comment\r\n  continued on the next line.\r\n')
  assert.deepEqual(notes, [{ kind: 'strength', body: 'This is a long comment continued on the next line.' }])
  assert.deepEqual(warnings, ['Strengths says 2, but contains 1 comment.'])
})

test('rejects ungrouped text instead of importing it under the wrong type', () => {
  assert.throws(() => parseReviewComments('• No heading.'), /section heading/)
  assert.throws(() => parseReviewComments('Strengths (1)\n• Valid.\n\nUnknown section (1)\n• Misfiled.'), /expected a section heading/)
  assert.throws(() => parseReviewComments('Strengths (0)'), /Paste comments/)
})
