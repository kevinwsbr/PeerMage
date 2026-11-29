import fontkit from '@pdf-lib/fontkit'
import type { PDFDocument, PDFPage } from 'pdf-lib'
import { recommendationLabel } from './data/recommendation.ts'
import { drawAppendixAnnotations } from './reviewAppendixAnnotations.ts'
import { ReviewAppendixLayout } from './reviewAppendixLayout.ts'
import type { Annotation } from './types/domain.ts'

interface AppendixTarget {
  page: PDFPage
  point: { x: number; y: number }
}

export async function appendReviewAppendix(
  document: PDFDocument,
  orderedNotes: readonly Annotation[],
  paperTitle: string | undefined,
  regularFontBytes: Uint8Array | undefined,
  boldFontBytes: Uint8Array | undefined,
  colors = true,
  paperSummary = '',
  overallRecommendation = '',
  paperPage: { width: number; height: number } | undefined = undefined,
  targets: Map<string, AppendixTarget> = new Map()
): Promise<void> {
  document.registerFontkit(fontkit)
  if (!regularFontBytes || !boldFontBytes) throw new Error('PDF appendix fonts are required.')

  const regular = await document.embedFont(regularFontBytes, { subset: true })
  const bold = await document.embedFont(boldFontBytes, { subset: true })
  const layout = new ReviewAppendixLayout({
    document,
    paperTitle,
    noteCount: orderedNotes.length,
    paperPage,
    colors,
    regular,
    bold
  })

  layout.addPage(true)
  if (isEmptyReview(orderedNotes, overallRecommendation, paperSummary)) layout.addEmptyNotice()

  layout.addPaperWideSection('Overall recommendation', recommendationLabel(overallRecommendation))
  layout.addPaperWideSection('Paper summary', paperSummary)
  if (orderedNotes.length && layout.y < 150) layout.addPage()

  drawAppendixAnnotations(document, layout, orderedNotes, colors, targets)
  layout.drawFooters()
}

function isEmptyReview(
  orderedNotes: readonly Annotation[],
  recommendation: string,
  paperSummary: string
): boolean {
  return !orderedNotes.length && !recommendationLabel(recommendation) && !paperSummary.trim()
}
