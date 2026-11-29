import assert from 'node:assert/strict'
import test from 'node:test'
import { formatReviewSummary } from '../app/features/review/data/reviewSummary.ts'
import { migrateLegacyGeneralComments } from '../app/features/review/data/legacyGeneralComments.ts'
import { normalizeRecommendation, recommendationLabel } from '../app/features/review/data/recommendation.ts'

const PAPER_TITLE = 'Example paper'
const PAPER_OVERVIEW = 'The paper proposes a new review method.'
const OVERALL_RECOMMENDATION = 'Overall recommendation'
const PAPER_SUMMARY_LABEL = 'Paper summary'
const MAJOR_REVISION = 'Major revision'
const MAJOR_REVISION_VALUE = 'major-revision'

test('summary contains reviewer comments without page numbers or quoted passages', () => {
  const notes = [
    { kind: 'minor', body: 'Fix the table label.', page: 3, quote: 'Table 2', createdAt: 2 },
    { kind: 'major', body: 'Add a baseline.', quote: 'We outperform prior work', page: 2, createdAt: 1 },
    { kind: 'strength', body: 'Clear problem statement.', page: 1, createdAt: 3 }
  ]
  const summary = formatReviewSummary(notes, PAPER_TITLE, 'weak-accept', 'The paper proposes a new method.')
  assert.ok(summary.indexOf(OVERALL_RECOMMENDATION) < summary.indexOf(PAPER_SUMMARY_LABEL))
  assert.ok(summary.indexOf(PAPER_SUMMARY_LABEL) < summary.indexOf('Strengths (1)'))
  assert.ok(summary.indexOf('Strengths (1)') < summary.indexOf('Major comments (1)'))
  assert.ok(summary.indexOf('Major comments (1)') < summary.indexOf('Minor comments (1)'))
  assert.match(summary, /Weak accept/)
  assert.match(summary, /• Add a baseline\./)
  assert.doesNotMatch(summary, /Page [123]:|Passage:|We outperform prior work|Table 2/)
})

test('empty review has a clear summary', () => {
  assert.equal(formatReviewSummary([], PAPER_TITLE), `Review summary: ${PAPER_TITLE}\n\nNo annotations yet.`)
})

test('typo summary shows only the reviewer comment', () => {
  const summary = formatReviewSummary([
    { kind: 'typo', body: 'Change to “receive”.', quote: 'recieve', page: 4, createdAt: 1 }
  ])
  assert.match(summary, /Typos \(1\)\n• Change to “receive”\./)
  assert.doesNotMatch(summary, /recieve|Page 4|Passage:/)
})

test('remaining annotation groups follow review priority', () => {
  const notes = [
    { kind: 'highlight', body: 'Key finding.', createdAt: 1 },
    { kind: 'typo', body: 'Fix spelling.', createdAt: 2 },
    { kind: 'question', body: 'Explain sampling.', createdAt: 3 },
    { kind: 'comment', body: 'Overall concern.', createdAt: 4 },
    { kind: 'major', body: 'Add baseline.', createdAt: 5 },
    { kind: 'minor', body: 'Clarify table.', createdAt: 6 },
    { kind: 'weakness', body: 'Limited evidence.', createdAt: 7 },
    { kind: 'strength', body: 'Clear motivation.', createdAt: 8 }
  ]
  const summary = formatReviewSummary(notes)
  const headings = ['Strengths', 'Weaknesses', 'Major comments', 'Minor comments', 'General comments', 'Questions', 'Typos', 'Highlights']
  headings.forEach((heading, index) => {
    if (index) assert.ok(summary.indexOf(headings[index - 1]) < summary.indexOf(heading))
  })
})

test('paper summary and recommendation work without annotations', () => {
  const summary = formatReviewSummary([], PAPER_TITLE, MAJOR_REVISION_VALUE, PAPER_OVERVIEW)
  assert.ok(summary.includes(`${OVERALL_RECOMMENDATION}\n${MAJOR_REVISION}`))
  assert.ok(summary.includes(`${PAPER_SUMMARY_LABEL}\n${PAPER_OVERVIEW}`))
  assert.doesNotMatch(summary, /No annotations yet/)
})

test('legacy general text becomes one paper-level annotation', () => {
  const first = migrateLegacyGeneralComments([], 'Overall, promising.\nImprove evaluation.', 'project-1')
  assert.equal(first.length, 1)
  assert.equal(first[0].kind, 'comment')
  assert.equal(first[0].page, null)
  assert.equal(first[0].body, 'Overall, promising.\nImprove evaluation.')
  assert.equal(migrateLegacyGeneralComments(first, 'Overall, promising.', 'project-1').length, 1)
})

test('recommendation values are restricted to listed options', () => {
  assert.equal(recommendationLabel('strong-accept'), 'Strong accept')
  assert.equal(normalizeRecommendation(MAJOR_REVISION_VALUE), MAJOR_REVISION_VALUE)
  assert.equal(normalizeRecommendation('unknown'), '')
})
