import test from 'node:test'
import assert from 'node:assert/strict'
import { useProjectRegistry } from '../src/features/review/composables/useProjectRegistry.ts'

test('project registry reports unavailable browser storage and leaves project state intact', () => {
  const previousWindow = globalThis.window
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { get localStorage() { throw new Error('storage blocked') } }
  })

  try {
    const registry = useProjectRegistry()
    assert.match(registry.storageError.value, /Browser storage is unavailable/)
    assert.deepEqual(registry.projects.value, [])
    assert.throws(() => registry.rememberProject('project-a', 'Paper A', 'paper.pdf'))
    assert.deepEqual(registry.projects.value, [])
  } finally {
    if (previousWindow === undefined) delete globalThis.window
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow })
  }
})

test('project registry reports write failures without updating its in-memory project list', () => {
  const previousWindow = globalThis.window
  const storage = {
    getItem: () => null,
    setItem: () => { throw new Error('quota exceeded') },
    removeItem: () => undefined
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: storage } })

  try {
    const registry = useProjectRegistry()
    assert.throws(() => registry.rememberProject('project-a', 'Paper A', 'paper.pdf'), /quota exceeded/)
    assert.match(registry.storageError.value, /Browser storage is unavailable/)
    assert.deepEqual(registry.projects.value, [])
  } finally {
    if (previousWindow === undefined) delete globalThis.window
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow })
  }
})

test('project registry reports active-project read failures used during startup', () => {
  const previousWindow = globalThis.window
  const storage = {
    getItem: () => { throw new Error('storage read failed') },
    setItem: () => undefined,
    removeItem: () => undefined
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: storage } })

  try {
    const registry = useProjectRegistry()
    assert.throws(() => registry.getActiveProject(), /storage read failed/)
    assert.match(registry.storageError.value, /Browser storage is unavailable/)
  } finally {
    if (previousWindow === undefined) delete globalThis.window
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow })
  }
})
