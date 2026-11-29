import { ref } from 'vue'
import { createBrowserStorage } from '../../features/review/repositories/browserStorage.ts'

export type WorkspaceViewMode = 'split' | 'document' | 'panel'
export type NotebookSide = 'left' | 'right'

const NOTEBOOK_WIDTH_KEY = 'paper-review:notebook-width'
const VIEW_MODE_KEY = 'paper-review:view-mode'
const NOTEBOOK_SIDE_KEY = 'paper-review:notebook-side'
const MIN_NOTEBOOK_WIDTH = 240
const MAX_NOTEBOOK_WIDTH = 720

export const storageWarningText =
  'Browser storage is unavailable. Your review can stay open, but changes and project history may not be saved.'

export function useWorkspacePreferences() {
  let warningShown = false
  const storageWarning = ref(false)
  const reportStorageIssue = () => {
    if (warningShown) return
    warningShown = true
    storageWarning.value = true
  }
  const {
    read: readBrowserStorage,
    write: writeBrowserStorage,
    remove: removeBrowserStorage
  } = createBrowserStorage(reportStorageIssue)
  const notebookWidth = ref(readNotebookWidth())
  const notebookWidthMaximum = ref(MAX_NOTEBOOK_WIDTH)
  const viewMode = ref<WorkspaceViewMode>(readViewMode())
  const notebookSide = ref<NotebookSide>(readNotebookSide())
  function setNotebookWidth(width: number, availableWidth: number): void {
    const maximum = Math.max(
      MIN_NOTEBOOK_WIDTH,
      Math.min(MAX_NOTEBOOK_WIDTH, Math.floor(availableWidth * 0.42), availableWidth - 360)
    )
    notebookWidthMaximum.value = maximum
    notebookWidth.value = Math.round(Math.max(MIN_NOTEBOOK_WIDTH, Math.min(maximum, width)))
    writeBrowserStorage(NOTEBOOK_WIDTH_KEY, String(notebookWidth.value))
  }

  function setNotebookSide(side: NotebookSide): void {
    notebookSide.value = side
    writeBrowserStorage(NOTEBOOK_SIDE_KEY, side)
  }

  function setViewMode(mode: WorkspaceViewMode): void {
    viewMode.value = mode
    writeBrowserStorage(VIEW_MODE_KEY, mode)
  }

  function reportExternalStorageIssue(): void {
    warningShown = true
    storageWarning.value = true
  }

  function readNotebookWidth(): number {
    const saved = Number(readBrowserStorage(NOTEBOOK_WIDTH_KEY))
    return Number.isFinite(saved) && saved >= 280 && saved <= MAX_NOTEBOOK_WIDTH ? saved : 330
  }

  function readViewMode(): WorkspaceViewMode {
    const saved = readBrowserStorage(VIEW_MODE_KEY)
    return saved === 'document' || saved === 'panel' ? saved : 'split'
  }

  function readNotebookSide(): NotebookSide {
    return readBrowserStorage(NOTEBOOK_SIDE_KEY) === 'left' ? 'left' : 'right'
  }

  return {
    storageWarning,
    notebookWidth,
    notebookWidthMinimum: MIN_NOTEBOOK_WIDTH,
    notebookWidthMaximum,
    viewMode,
    notebookSide,
    readBrowserStorage,
    writeBrowserStorage,
    removeBrowserStorage,
    setNotebookWidth,
    setNotebookSide,
    setViewMode,
    reportStorageIssue: reportExternalStorageIssue
  }
}
