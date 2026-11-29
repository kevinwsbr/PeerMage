import type { ShallowRef } from 'vue'
import type { PDFDocumentProxy } from 'pdfjs-dist'

interface FilePickerWindow extends Window {
  showSaveFilePicker?: (options: {
    suggestedName: string
    types: Array<{ description: string; accept: Record<string, string[]> }>
  }) => Promise<FileSystemFileHandle>
}

interface ReviewFileActionOptions {
  pdf: ShallowRef<PDFDocumentProxy | null>
  saveHandle: ShallowRef<FileSystemFileHandle | null>
  reviewJson: () => string
  reviewFilename: () => string
  save: () => boolean | void
  closeMenus: () => void
  showSaved: (message: string) => void
  setError: (message: string) => void
}

export function useReviewFileActions(options: ReviewFileActionOptions) {
  function downloadReview(): void {
    const url = URL.createObjectURL(new Blob([options.reviewJson()], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = options.reviewFilename()
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function exportReview(): void {
    downloadReview()
  }

  async function saveReview(): Promise<void> {
    options.closeMenus()
    if (!options.pdf.value) return
    options.save()
    if (!options.saveHandle.value) return saveAsReview()

    try {
      const writable = await options.saveHandle.value.createWritable()
      await writable.write(options.reviewJson())
      await writable.close()
      options.showSaved('Review saved')
    } catch {
      options.setError('The review file could not be saved. Try Save As.')
    }
  }

  async function saveAsReview(): Promise<void> {
    options.closeMenus()
    if (!options.pdf.value) return

    const filePickerWindow = window as FilePickerWindow
    if (!filePickerWindow.showSaveFilePicker) {
      exportReview()
      options.showSaved('Review downloaded')
      return
    }

    try {
      const handle = await filePickerWindow.showSaveFilePicker({
        suggestedName: options.reviewFilename(),
        types: [{ description: 'Review JSON', accept: { 'application/json': ['.json'] } }]
      })
      const writable = await handle.createWritable()
      await writable.write(options.reviewJson())
      await writable.close()
      options.saveHandle.value = handle
      options.showSaved('Review saved')
    } catch (cause) {
      if (!(cause instanceof DOMException) || cause.name !== 'AbortError') {
        options.setError('The review file could not be saved.')
      }
    }
  }

  return { saveReview, saveAsReview, exportReview }
}
