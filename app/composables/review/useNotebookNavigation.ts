import { nextTick, type Ref } from 'vue'
import type { WorkspaceViewMode } from './useWorkspacePreferences.ts'

const MOBILE_NOTEBOOK_QUERY = '(max-width: 900px)'

interface NotebookNavigationOptions {
  viewMode: Ref<WorkspaceViewMode>
  showMobileNotes: Ref<boolean>
  notebookTab: Ref<string>
  saveViewMode: (mode: WorkspaceViewMode) => void
  closeMenus: () => void
  fitPdfToReader: () => void
}

export function useNotebookNavigation(options: NotebookNavigationOptions) {
  function setViewMode(mode: WorkspaceViewMode): void {
    options.saveViewMode(mode)
    options.showMobileNotes.value = mode === 'panel'
    options.closeMenus()
    nextTick(options.fitPdfToReader)
  }

  function toggleNotebook(): void {
    if (window.matchMedia(MOBILE_NOTEBOOK_QUERY).matches && options.viewMode.value === 'split') {
      options.showMobileNotes.value = !options.showMobileNotes.value
      return
    }

    setViewMode(options.viewMode.value === 'document' ? 'split' : 'document')
  }

  function isNotebookVisible(): boolean {
    return options.viewMode.value === 'panel'
      || (options.viewMode.value === 'split'
        && (!window.matchMedia(MOBILE_NOTEBOOK_QUERY).matches || options.showMobileNotes.value))
  }

  function closeNotebook(): void {
    if (options.viewMode.value === 'panel' || !window.matchMedia(MOBILE_NOTEBOOK_QUERY).matches) {
      setViewMode('document')
      return
    }

    options.showMobileNotes.value = false
  }

  function openNotebookTab(tab: string): void {
    options.notebookTab.value = tab
    if (options.viewMode.value === 'document') setViewMode('split')
    if (window.matchMedia(MOBILE_NOTEBOOK_QUERY).matches) options.showMobileNotes.value = true
  }

  return { setViewMode, toggleNotebook, isNotebookVisible, closeNotebook, openNotebookTab }
}
