export interface PdfPoint {
  x: number
  y: number
}

export interface PdfTextItem {
  str: string
  transform: number[]
  width: number
  height?: number
}

export interface PdfPageRectangle {
  x: number
  y: number
  width: number
  height: number
}

export interface StoredPdf {
  key: string
  name: string
  data: ArrayBuffer
}
