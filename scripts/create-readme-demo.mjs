import { readFile, writeFile } from 'node:fs/promises'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createCommentedPdf } from '../app/features/review/pdfExport.ts'

const pdfPath = new URL('../public/sample-paper.pdf', import.meta.url)
const pdfBytes = new Uint8Array(await readFile(pdfPath))
const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(pdfBytes) }).promise
const annotations = [
  { id: 'demo-highlight-claim', kind: 'highlight', body: 'The authors state the central claim plainly, giving readers a useful frame for evaluating the evidence.', quote: 'Our central claim is simple:', page: 1, createdAt: 1 },
  { id: 'demo-strength-routine', kind: 'strength', body: 'A lightweight review routine gives readers a clear, repeatable way to track claims and evidence.', quote: 'This example proposes a small review routine.', page: 1, createdAt: 2 },
  { id: 'demo-major-method', kind: 'major', body: 'Please report how many records were excluded and compare their characteristics with the retained sample. This information is necessary to assess selection bias and reproduce the analysis.', quote: 'The study excludes incomplete records before analysis.', page: 2, createdAt: 3 },
  { id: 'demo-question-baselines', kind: 'question', body: 'Which baselines best represent current practice, and how were they selected?', quote: 'report enough detail for another', page: 2, createdAt: 4 },
  { id: 'demo-comment-interpretation', kind: 'comment', body: 'Could the discussion distinguish the measured result from the broader interpretation?', quote: 'A strong discussion separates observed results from interpretation.', page: 2, createdAt: 5 },
  { id: 'demo-minor-boundaries', kind: 'minor', body: 'Consider naming the disciplines or study settings where this routine is most applicable.', quote: 'First, mark passages that carry the main argument.', page: 1, createdAt: 6 },
  { id: 'demo-typo-passage', kind: 'typo', body: 'The comparison needs one more detail before another team can reproduce it.', quote: 'report enough detail for another', page: 2, createdAt: 7 },
  { id: 'demo-weakness-reproducibility', kind: 'weakness', body: 'The current description leaves key preprocessing decisions unclear, making it difficult to reproduce the evaluation.', quote: 'whether the excluded cases differ from', page: 2, createdAt: 8 }
]

const locations = {}
for (const number of [1, 2]) {
  const page = await pdf.getPage(number)
  const content = await page.getTextContent()
  const items = content.items.filter(item => 'str' in item && 'transform' in item && 'width' in item)
  const viewport = page.getViewport({ scale: 1 })
  for (const note of annotations.filter(item => item.page === number)) {
    const needle = note.quote.toLowerCase()
    const match = items.find(item => item.str.toLowerCase().includes(needle))
    if (!match) continue
    const start = match.str.toLowerCase().indexOf(needle)
    const x = match.transform[4] + match.width * Math.max(0, start) / Math.max(1, match.str.length)
    const baseline = match.transform[5]
    const height = Math.max(8, Math.hypot(match.transform[0], match.transform[1]))
    const width = Math.max(20, match.width * Math.min(1, needle.length / Math.max(1, match.str.length)))
    const top = baseline + height
    const p1 = viewport.convertToPdfPoint(x, viewport.height - top)
    const p2 = viewport.convertToPdfPoint(x + width, viewport.height - baseline)
    locations[note.id] = [{ x: Math.min(p1[0], p2[0]), y: Math.min(p1[1], p2[1]), width: Math.abs(p2[0] - p1[0]), height: Math.abs(p2[1] - p1[1]) }]
  }
}

const [regularFontBytes, boldFontBytes] = await Promise.all([
  readFile(new URL('../node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf', import.meta.url)),
  readFile(new URL('../node_modules/pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf', import.meta.url))
])
const output = await createCommentedPdf(pdfBytes, annotations, locations, {
  paperTitle: 'A Sample Paper on Research Practice',
  paperSummary: 'A demonstration paper on a practical, evidence-centered review routine.',
  overallRecommendation: 'Revise',
  regularFontBytes: new Uint8Array(regularFontBytes),
  boldFontBytes: new Uint8Array(boldFontBytes),
  sideNotes: true,
  pdfComments: false,
  appendix: true,
  colors: true,
  highlights: true
})
await writeFile(new URL('../screenshots/feature-tour-export.pdf', import.meta.url), output)
await writeFile(new URL('../screenshots/feature-tour-project.json', import.meta.url), JSON.stringify({
  app: 'PeerMage',
  version: 4,
  paper: 'A Sample Paper on Research Practice',
  projectName: 'PeerMage Feature Tour',
  fingerprint: pdf.fingerprints?.[0],
  exportedAt: new Date().toISOString(),
  pdf: { name: 'sample-paper.pdf', encoding: 'base64', data: Buffer.from(pdfBytes).toString('base64') },
  annotations,
  paperSummary: 'A practical, evidence-centered review routine gives readers a clear way to track claims, methods, and limitations across a paper.',
  overallRecommendation: 'Revise',
  relatedPapers: [{ id: 'demo-related-1', title: 'Making Research Reviews More Reproducible', authors: 'A. Reviewer and B. Scholar', year: 2024, venue: 'Journal of Research Practice', doi: '10.5555/peermage.demo.2024' }]
}, null, 2))
await pdf.destroy()
console.log(`Wrote a portable demo project and export with ${annotations.length} annotations.`)
