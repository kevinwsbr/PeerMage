import test from 'node:test'
import assert from 'node:assert/strict'
import { migrateLegacyProjects, upsertProject } from '../app/features/review/repositories/projectRegistry.ts'

test('legacy recent PDFs become projects without losing the active review', () => {
  const recent = [{ key: 'paper-a', name: 'Paper A.pdf', openedAt: 10 }, { key: 'paper-b', name: 'Paper B.pdf', openedAt: 8 }]
  const projects = migrateLegacyProjects(recent, { key: 'paper-b', name: 'Paper B.pdf' })
  assert.deepEqual(projects.map(project => project.id), ['paper-a', 'paper-b'])
  assert.equal(projects[1].name, 'Paper B')
  assert.deepEqual(migrateLegacyProjects([], { key: 'older', name: 'Older.pdf' }).map(project => project.id), ['older'])
})

test('project registry keeps multiple reviews of one PDF and never caps the list', () => {
  let projects = []
  for (let index = 0; index < 8; index++) {
    projects = upsertProject(projects, { id: `review-${index}`, name: `Review ${index}`, pdfName: 'same.pdf', updatedAt: index })
  }
  assert.equal(projects.length, 8)
  assert.equal(projects[0].id, 'review-7')
  const updated = upsertProject(projects, { id: 'review-0', name: 'Revised review', pdfName: 'same.pdf', updatedAt: 99 })
  assert.equal(updated.length, 8)
  assert.equal(updated[0].name, 'Revised review')
})
