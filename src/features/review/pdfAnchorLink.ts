import { PDFName, type PDFDocument, type PDFPage } from 'pdf-lib'

export interface PdfPoint {
  x: number
  y: number
}

export function addPdfAnchorLink(
  document: PDFDocument,
  page: PDFPage,
  targetPage: PDFPage,
  rect: readonly number[],
  point: PdfPoint
): void {
  const annotation = document.context.obj({
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Link'),
    Rect: [...rect],
    Border: [0, 0, 0],
    Dest: [targetPage.ref, PDFName.of('XYZ'), point.x, point.y, null]
  })
  page.node.addAnnot(document.context.register(annotation))
}
