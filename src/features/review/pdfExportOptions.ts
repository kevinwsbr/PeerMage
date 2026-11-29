export const pdfExportChoices = [
  { key: 'sideNotes', label: 'Side notes', detail: 'Put comment boxes beside the closest passage.' },
  { key: 'pdfComments', label: 'Yellow PDF comments', detail: 'Add clickable comment icons for PDF readers.' },
  { key: 'appendix', label: 'Review appendix', detail: 'Add the full grouped review after the paper.' },
  { key: 'colors', label: 'Colors', detail: 'Use comment type colors instead of grayscale.' },
  { key: 'highlights', label: 'Passage highlights', detail: 'Shade selected text and marked areas.' }
] as const

export type PdfExportOptionKey = typeof pdfExportChoices[number]['key']
export type PdfExportOptions = Record<PdfExportOptionKey, boolean>

export function normalizePdfExportOptions(value: Partial<Record<PdfExportOptionKey, unknown>> = {}): PdfExportOptions {
  return Object.fromEntries(pdfExportChoices.map(choice => [choice.key, value?.[choice.key] !== false])) as PdfExportOptions
}
