import { nextTick, type Ref } from 'vue'

interface PdfViewportOptions {
  readerContent: Ref<HTMLElement | null>
  pageCount: Ref<number>
  currentPage: Ref<number>
  zoom: Ref<number>
  fitMode: Ref<string>
  pageBaseWidth: Ref<number>
}

export function usePdfViewport(options: PdfViewportOptions) {
  let pinchStartDistance = 0
  let pinchStartZoom = 1

  function goToPage(page: number): void {
    options.currentPage.value = Math.min(options.pageCount.value, Math.max(1, page))
    nextTick(() => {
      const reader = options.readerContent.value
      const pageElement = reader?.querySelector<HTMLElement>(`[data-page="${options.currentPage.value}"]`)
      if (!reader || !pageElement) return

      const offset = pageElement.getBoundingClientRect().top - reader.getBoundingClientRect().top
      reader.scrollTo({ top: reader.scrollTop + offset, behavior: 'smooth' })
    })
  }

  function setZoom(value: number): void {
    options.zoom.value = Math.min(2.5, Math.max(0.5, Math.round(value * 100) / 100))
  }

  function changeZoom(amount: number): void {
    options.fitMode.value = 'manual'
    setZoom(options.zoom.value + amount)
  }

  function fitPdfToReader(): void {
    const reader = options.readerContent.value
    if (options.fitMode.value !== 'width' || !reader || !options.pageBaseWidth.value) return

    const inset = window.matchMedia('(max-width: 620px)').matches ? 30 : 68
    setZoom((reader.clientWidth - inset) / options.pageBaseWidth.value)
  }

  function handlePdfWheel(event: WheelEvent): void {
    if (!event.ctrlKey) return
    event.preventDefault()
    options.fitMode.value = 'manual'
    setZoom(options.zoom.value * Math.exp(-event.deltaY * 0.008))
  }

  function touchDistance(touches: TouchList): number {
    const first = touches[0]
    const second = touches[1]
    if (!first || !second) return 0
    return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
  }

  function handlePdfTouchStart(event: TouchEvent): void {
    if (event.touches.length !== 2) return
    pinchStartDistance = touchDistance(event.touches)
    pinchStartZoom = options.zoom.value
    options.fitMode.value = 'manual'
  }

  function handlePdfTouchMove(event: TouchEvent): void {
    if (event.touches.length !== 2 || !pinchStartDistance) return
    event.preventDefault()
    setZoom(pinchStartZoom * touchDistance(event.touches) / pinchStartDistance)
  }

  function handlePdfTouchEnd(event: TouchEvent): void {
    if (event.touches.length < 2) pinchStartDistance = 0
  }

  return {
    goToPage,
    changeZoom,
    fitPdfToReader,
    handlePdfWheel,
    handlePdfTouchStart,
    handlePdfTouchMove,
    handlePdfTouchEnd
  }
}
