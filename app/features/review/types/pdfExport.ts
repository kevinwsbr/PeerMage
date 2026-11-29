export type PdfExportOptionKey = 'sideNotes' | 'pdfComments' | 'appendix' | 'colors' | 'highlights'
export type PdfExportOptions = Record<PdfExportOptionKey, boolean>

export interface PdfExportChoice {
  key: PdfExportOptionKey
  label: string
  detail: string
}
