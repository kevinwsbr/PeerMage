import { ref } from 'vue'
import { migrateLegacyProjects, upsertProject } from '../../features/review/repositories/projectRegistry.ts'
import type { ProjectRecord } from '../../features/review/types/domain.ts'

const PROJECTS_KEY = 'paper-review:projects'
const RECENT_KEY = 'paper-review:recent'
const ACTIVE_KEY = 'paper-review:active'
const STORAGE_UNAVAILABLE = 'Browser storage is unavailable. Your review can stay open, but changes and project history may not be saved.'

function getStorage(): Storage | null {
  try { return window.localStorage } catch { return null }
}

function readProjects(storage: Storage): ProjectRecord[] {
  const saved = storage.getItem(PROJECTS_KEY)
  if (saved) {
    const entries: unknown = JSON.parse(saved)
    return Array.isArray(entries) ? entries.filter((entry): entry is ProjectRecord =>
      typeof entry?.id === 'string' && typeof entry.name === 'string' && typeof entry.pdfName === 'string' && typeof entry.updatedAt === 'number'
    ) : []
  }
  const recent = JSON.parse(storage.getItem(RECENT_KEY) || '[]')
  const activeValue = storage.getItem(ACTIVE_KEY)
  const active = activeValue && activeValue !== 'closed' ? JSON.parse(activeValue) : null
  const migrated = migrateLegacyProjects(recent, active)
  storage.setItem(PROJECTS_KEY, JSON.stringify(migrated))
  return migrated
}

export function useProjectRegistry() {
  const storageError = ref('')
  const storage = getStorage()
  if (!storage) storageError.value = STORAGE_UNAVAILABLE
  let initialProjects: ProjectRecord[] = []
  if (storage) {
    try { initialProjects = readProjects(storage) }
    catch { storageError.value = STORAGE_UNAVAILABLE }
  }
  const projects = ref<ProjectRecord[]>(initialProjects)

  function withStorage<T>(action: (storage: Storage) => T): T {
    const available = getStorage()
    if (!available) {
      storageError.value = STORAGE_UNAVAILABLE
      throw new Error(STORAGE_UNAVAILABLE)
    }
    try { return action(available) }
    catch (cause) {
      storageError.value = STORAGE_UNAVAILABLE
      throw cause
    }
  }

  function rememberProject(id: string, name: string, pdfName: string): void {
    const nextProjects = upsertProject(projects.value, { id, name, pdfName, updatedAt: Date.now() })
    withStorage(storage => storage.setItem(PROJECTS_KEY, JSON.stringify(nextProjects)))
    projects.value = nextProjects
  }

  function setActiveProject(key: string, name: string): void {
    withStorage(storage => storage.setItem(ACTIVE_KEY, JSON.stringify({ key, name })))
  }

  function getActiveProject(): { key: string; name: string } | null | 'closed' {
    const saved = withStorage(storage => storage.getItem(ACTIVE_KEY))
    if (!saved) return null
    if (saved === 'closed') return 'closed'
    try {
      const active: unknown = JSON.parse(saved)
      if (active && typeof active === 'object' && 'key' in active && typeof active.key === 'string' && 'name' in active && typeof active.name === 'string') return active as { key: string; name: string }
    } catch { /* stale browser state */ }
    return null
  }

  function closeActiveProject(): void { withStorage(storage => storage.setItem(ACTIVE_KEY, 'closed')) }

  return { projects, storageError, rememberProject, setActiveProject, getActiveProject, closeActiveProject }
}
