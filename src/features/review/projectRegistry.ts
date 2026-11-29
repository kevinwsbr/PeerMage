export interface ProjectEntry {
  id: string
  name: string
  pdfName: string
  updatedAt: number
  [key: string]: unknown
}

interface LegacyRecentEntry {
  key?: unknown
  name?: unknown
  openedAt?: unknown
}

export function projectNameFromPdf(name: string): string {
  return name.replace(/\.pdf$/i, '')
}

export function upsertProject<T extends ProjectEntry>(projects: readonly T[], project: T): T[] {
  return [project, ...projects.filter(existing => existing.id !== project.id)]
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export function migrateLegacyProjects(recent: unknown, active: LegacyRecentEntry | null | undefined): ProjectEntry[] {
  const entries: LegacyRecentEntry[] = Array.isArray(recent) ? recent : []
  const projects = entries.filter((entry): entry is LegacyRecentEntry & { key: string; name: string } =>
    typeof entry?.key === 'string' && typeof entry.name === 'string'
  ).map(entry => ({
    id: entry.key,
    name: projectNameFromPdf(entry.name),
    pdfName: entry.name,
    updatedAt: Number(entry.openedAt) || 0
  }))
  if (typeof active?.key === 'string' && typeof active.name === 'string' && !projects.some(project => project.id === active.key)) {
    projects.push({ id: active.key, name: projectNameFromPdf(active.name), pdfName: active.name, updatedAt: Date.now() })
  }
  return projects.sort((a, b) => b.updatedAt - a.updatedAt)
}
