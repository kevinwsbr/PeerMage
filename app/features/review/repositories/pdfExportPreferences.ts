import { normalizePdfExportOptions } from '../data/pdfExportOptions.ts'
import type { PdfExportOptions } from '../types/pdfExport.ts'

const OPTIONS_KEY = 'paper-review:pdf-export-options'

export function readPdfExportPreferences(onError: (message: string) => void): PdfExportOptions {
  try {
    return normalizePdfExportOptions(JSON.parse(window.localStorage.getItem(OPTIONS_KEY) || '{}'))
  } catch {
    onError('Export preferences could not be loaded from this browser. Default options are in use.')
    return normalizePdfExportOptions()
  }
}

export function savePdfExportPreferences(options: PdfExportOptions, onError: (message: string) => void): void {
  try { window.localStorage.setItem(OPTIONS_KEY, JSON.stringify(options)) }
  catch { onError('Export preferences could not be saved in this browser.') }
}
