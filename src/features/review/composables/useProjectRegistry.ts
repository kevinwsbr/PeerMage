import { ref } from 'vue'
import { migrateLegacyProjects, upsertProject } from '../projectRegistry.ts'
import type { ProjectRecord } from '../domain.ts'

const PROJECTS_KEY = 'paper-review:projects'
const RECENT_KEY = 'paper-review:recent'
const ACTIVE_KEY = 'paper-review:active'

function readProjects(): ProjectRecord[] {
  try {
    const saved = localStorage.getItem(PROJECTS_KEY)
    if (saved) {
      const entries: unknown = JSON.parse(saved)
      return Array.isArray(entries) ? entries.filter((entry): entry is ProjectRecord =>
        typeof entry?.id === 'string' && typeof entry.name === 'string' && typeof entry.pdfName === 'string' && typeof entry.updatedAt === 'number'
      ) : []
    }
    const recent = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    const activeValue = localStorage.getItem(ACTIVE_KEY)
    const active = activeValue && activeValue !== 'closed' ? JSON.parse(activeValue) : null
    const migrated = migrateLegacyProjects(recent, active)
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(migrated))
    return migrated
  } catch { return [] }
}

export function useProjectRegistry() {
  const projects = ref<ProjectRecord[]>(readProjects())

  function rememberProject(id: string, name: string, pdfName: string): void {
    projects.value = upsertProject(projects.value, { id, name, pdfName, updatedAt: Date.now() })
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects.value))
  }

  function setActiveProject(key: string, name: string): void {
    localStorage.setItem(ACTIVE_KEY, JSON.stringify({ key, name }))
  }

  function getActiveProject(): { key: string; name: string } | null | 'closed' {
    const saved = localStorage.getItem(ACTIVE_KEY)
    if (!saved) return null
    if (saved === 'closed') return 'closed'
    try {
      const active: unknown = JSON.parse(saved)
      if (active && typeof active === 'object' && 'key' in active && typeof active.key === 'string' && 'name' in active && typeof active.name === 'string') return active as { key: string; name: string }
    } catch { /* stale browser state */ }
    return null
  }

  function closeActiveProject(): void { localStorage.setItem(ACTIVE_KEY, 'closed') }

  return { projects, rememberProject, setActiveProject, getActiveProject, closeActiveProject }
}
