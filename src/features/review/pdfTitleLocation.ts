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

const compact = (value: unknown): string => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

function itemRectangle(item: PdfTextItem): PdfPageRectangle | null {
  const transform = item.transform || []
  const x = transform[4]
  const baseline = transform[5]
  const width = item.width
  const height = item.height || Math.hypot(transform[0] || 0, transform[1] || 0)
  if (![x, baseline, width, height].every(Number.isFinite) || width <= 0 || height <= 0 || x === undefined || baseline === undefined) return null
  return { x, y: baseline, width, height }
}

export function findPdfTitleRectangles(items: readonly PdfTextItem[] | null | undefined, paperTitle: string, pageView?: readonly number[] | null): PdfPageRectangle[] {
  const textItems = (items || []).filter(item => compact(item.str) && itemRectangle(item) && item.transform.length >= 6)
  const target = compact(paperTitle)
  if (target.length >= 8) {
    let joined = ''
    const owner: number[] = []
    textItems.forEach((item, index) => {
      const value = compact(item.str)
      joined += value
      owner.push(...Array(value.length).fill(index))
    })
    const start = joined.indexOf(target)
    if (start >= 0) {
      const indices = new Set(owner.slice(start, start + target.length))
      return [...indices].flatMap(index => {
        const item = textItems[index]
        const rect = item ? itemRectangle(item) : null
        return rect ? [rect] : []
      })
    }
  }
  const pageBottom = pageView?.[1] || 0
  const pageTop = pageView?.[3] || 0
  const candidates = textItems.filter(item => item.str.trim().length >= 8 && (item.transform[5] || 0) > pageBottom + (pageTop - pageBottom) * .45)
  if (!candidates.length) return []
  const largest = Math.max(...candidates.map(item => itemRectangle(item)?.height || 0))
  const heading = candidates.find(item => (itemRectangle(item)?.height || 0) >= largest * .95)
  const rectangle = heading ? itemRectangle(heading) : null
  return rectangle ? [rectangle] : []
}
