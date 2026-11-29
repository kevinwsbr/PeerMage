import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { mkdir, writeFile } from 'node:fs/promises'

const document = await PDFDocument.create()
document.setTitle('A Sample Paper on Research Practice')
document.setAuthor('PeerMage')
const serif = await document.embedFont(StandardFonts.TimesRoman)
const serifBold = await document.embedFont(StandardFonts.TimesRomanBold)
const sans = await document.embedFont(StandardFonts.Helvetica)
const sansBold = await document.embedFont(StandardFonts.HelveticaBold)
const ink = rgb(.12, .17, .15)
const muted = rgb(.36, .42, .38)
const green = rgb(.19, .35, .27)

function line(page, text, x, y, size = 10.6, font = serif, color = ink) {
  page.drawText(text, { x, y, size, font, color })
}
function wrap(text, maxWidth, font, size) {
  const words = text.split(/\s+/)
  const rows = []
  let row = ''
  for (const word of words) {
    const test = row ? `${row} ${word}` : word
    if (font.widthOfTextAtSize(test, size) > maxWidth && row) { rows.push(row); row = word }
    else row = test
  }
  if (row) rows.push(row)
  return rows
}
function paragraph(page, text, x, y, width = 474, size = 10.6, leading = 15.5) {
  for (const row of wrap(text, width, serif, size)) { line(page, row, x, y, size); y -= leading }
  return y - 10
}
function heading(page, text, y) {
  line(page, text, 68, y, 13, serifBold, green)
  return y - 26
}
function chrome(page, number) {
  page.drawLine({ start: { x: 68, y: 746 }, end: { x: 544, y: 746 }, thickness: .6, color: rgb(.76, .81, .75) })
  line(page, 'SAMPLE RESEARCH PAPER', 68, 756, 8, sansBold, green)
  page.drawLine({ start: { x: 68, y: 48 }, end: { x: 544, y: 48 }, thickness: .6, color: rgb(.76, .81, .75) })
  line(page, 'A sample paper for exploring the review workspace', 68, 35, 8, sans, muted)
  line(page, String(number), 535, 35, 8, sans, muted)
}

const first = document.addPage([612, 792])
chrome(first, 1)
line(first, 'A Sample Paper on', 68, 689, 25, serifBold, ink)
line(first, 'Research Practice', 68, 658, 25, serifBold, ink)
line(first, 'A DEMONSTRATION DOCUMENT  /  NOVEMBER 2026', 68, 625, 8, sansBold, green)
first.drawLine({ start: { x: 68, y: 609 }, end: { x: 544, y: 609 }, thickness: .7, color: rgb(.77, .82, .76) })
let y = heading(first, 'Abstract', 583)
y = paragraph(first, 'Reviewing academic work means moving between the precise details of a paper and the larger shape of its contribution. This sample document gives you a place to try comments, highlights, strengths, and weaknesses before opening your own PDF.', 68, y)
y = paragraph(first, 'Our central claim is simple: a useful review records evidence where it appears, then brings those observations together in a concise assessment. Page anchored notes help preserve context, while a review notebook makes patterns visible across the paper.', 68, y)
y -= 8
y = heading(first, '1. Introduction', y)
y = paragraph(first, 'Academic papers ask readers to track claims, methods, evidence, and limitations at once. A reviewer may notice a promising result in one section and a missing detail several pages later. Without a deliberate way to connect those observations, important concerns are easy to lose.', 68, y)
y = paragraph(first, 'This example proposes a small review routine. First, mark passages that carry the main argument. Second, identify strengths and weaknesses as they arise. Third, write a synthesis after the entire document has been read. The routine is intentionally lightweight and can adapt to many disciplines.', 68, y)
y -= 5
y = heading(first, '2. Review Questions', y)
y = paragraph(first, 'A careful review asks whether the question matters, whether the method can answer it, and whether the evidence supports the conclusion. It should also make room for uncertainty: an interesting finding can still need clearer boundaries or a stronger comparison.', 68, y)

const second = document.addPage([612, 792])
chrome(second, 2)
y = heading(second, '3. A Practical Evaluation', 710)
y = paragraph(second, 'Imagine a study that evaluates a new research tool across several datasets. A convincing evaluation would explain why those datasets were selected, identify meaningful baselines, and report enough detail for another team to reproduce the comparison.', 68, y)
y = paragraph(second, 'The strongest parts of such a paper are often specific: clear definitions, transparent measurements, and results that do not hide variation. A review should name those features explicitly. General praise gives authors little guidance about what works.', 68, y)
y -= 7
y = heading(second, '3.1 Sampling and preprocessing', y)
y = paragraph(second, 'The study excludes incomplete records before analysis. However, the exclusion criteria are not fully described in this example. A reviewer might ask how many records were removed, whether the excluded cases differ from the retained sample, and how sensitive the results are to this choice.', 68, y)
y = paragraph(second, 'That question belongs near the methods passage that prompted it. Attaching the note to the page makes the concern easier to revisit and easier to communicate in a final review.', 68, y)
y -= 7
y = heading(second, '4. Discussion', y)
y = paragraph(second, 'A strong discussion separates observed results from interpretation. It states where the findings may apply and where the evidence is still thin. The goal of a review is to help readers and authors see that boundary with greater precision.', 68, y)
y = paragraph(second, 'This document is fictional and exists only to demonstrate the review workspace. Open your own paper from the toolbar when you are ready to begin a real review.', 68, y)

await mkdir('public', { recursive: true })
await writeFile('public/sample-paper.pdf', await document.save())
