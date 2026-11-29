import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PDFDocument, PDFHexString, PDFName } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createCommentedPdf } from '../app/features/review/pdfExport.ts'

const GENERAL_ASSESSMENT = 'General assessment.'
import { findPdfTitleRectangles } from '../app/features/review/data/pdfTitleLocation.ts'

const fontOptions = {
  paperTitle: 'A Sample Paper on Research Practice',
  regularFontBytes: readFileSync(new URL('../node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf', import.meta.url)),
  boldFontBytes: readFileSync(new URL('../node_modules/pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf', import.meta.url))
}

test('commented PDF preserves pages and adds readable PDF comments', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  original.addPage([400, 500])
  const bytes = await createCommentedPdf(await original.save(), [
    { id: 'one', kind: 'typo', body: 'Use “receive” instead.', quote: 'recieve\n the result', page: 2, createdAt: 1 },
    { id: 'two', kind: 'major', body: 'Explain the baseline.', page: null, createdAt: 2 }
  ], { one: [{ x: 40, y: 200, width: 70, height: 12 }] }, fontOptions)

  const exported = await PDFDocument.load(bytes)
  assert.equal(exported.getPageCount(), 3)
  const pageOneComments = exported.getPage(0).node.Annots()
  const pageTwoComments = exported.getPage(1).node.Annots()
  assert.equal(pageOneComments.size(), 1)
  assert.equal(pageTwoComments.size(), 1)
  const typo = exported.context.lookup(pageTwoComments.get(0))
  assert.equal(typo.get(PDFName.of('Subtype')).toString(), '/Text')
  assert.equal(exported.getPage(1).getWidth(), 860)
  assert.equal(exported.getPage(1).getCropBox().x, -230)
  assert.equal(typo.lookup(PDFName.of('Rect')).get(0).asNumber(), -38)
  assert.equal(typo.get(PDFName.of('Contents')).decodeText(), 'recieve the result: Use “receive” instead.')
  assert.equal(typo.get(PDFName.of('T')).decodeText(), '2. Typo')
  assert.deepEqual(typo.lookup(PDFName.of('C')).asArray().map(value => value.asNumber()), [1, .84, .12])
  assert.ok(typo.get(PDFName.of('Contents')) instanceof PDFHexString)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  const markedPage = await (await reader.getPage(2)).getTextContent()
  const marginText = markedPage.items.filter(item => item.transform[4] < 0).map(item => item.str).join(' ')
  assert.match(marginText, /2\. Typo/)
  assert.match(marginText, /recieve the result: Use “receive” instead\./)
  const title = markedPage.items.find(item => item.str === '2. Typo')
  const body = markedPage.items.find(item => item.str.startsWith('recieve the result:'))
  assert.equal(title.transform[4], body.transform[4])
  const content = await (await reader.getPage(3)).getTextContent()
  const appendix = content.items.map(item => item.str).join(' ')
  assert.match(appendix, /Reviewer comments/)
  assert.match(appendix, /Major comments/)
  assert.match(appendix, /Typos/)
  assert.match(appendix, /recieve the result: Use “receive” instead/)
  await reader.destroy()
})

test('nearby comments get separate visible boxes with complete text', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const body = 'A detailed suggestion about the evidence and interpretation. '.repeat(7)
  const bytes = await createCommentedPdf(await original.save(), [
    { id: 'a', kind: 'major', body, page: 1, createdAt: 1 },
    { id: 'b', kind: 'minor', body: 'Check the reported value.', page: 1, createdAt: 2 }
  ], {
    a: [{ x: 50, y: 300, width: 100, height: 12 }],
    b: [{ x: 60, y: 295, width: 90, height: 12 }]
  }, fontOptions)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  const page = await reader.getPage(1)
  const content = await page.getTextContent()
  const margin = content.items.filter(item => item.transform[4] < 0)
  const text = margin.map(item => item.str).join(' ')
  assert.match(text, /1\. Major comment/)
  assert.match(text, /2\. Minor comment/)
  assert.match(text, /A detailed suggestion about the evidence/)
  assert.match(text, /Check the reported value\./)
  assert.equal((text.match(/interpretation\./g) || []).length, 7)
  assert.ok(margin.every(item => item.transform[4] >= page.view[0] + 12 && item.transform[4] + item.width < 0))
  assert.ok(margin.every(item => item.transform[5] >= 18 && item.transform[5] <= page.view[3] - 18))
  await reader.destroy()
})

test('comments use the nearest side and preserve the paper coordinates', async () => {
  const original = await PDFDocument.create()
  const paper = original.addPage([400, 500])
  original.registerFontkit(fontkit)
  const paperFont = await original.embedFont(fontOptions.regularFontBytes)
  paper.drawText('Original paper text', { x: 140, y: 350, size: 12, font: paperFont })
  const bytes = await createCommentedPdf(await original.save(), [
    { id: 'left', kind: 'comment', body: 'Left observation.', page: 1, createdAt: 1 },
    { id: 'right', kind: 'comment', body: 'Right observation.', page: 1, createdAt: 2 }
  ], {
    left: [{ x: 35, y: 300, width: 60, height: 12 }],
    right: [{ x: 305, y: 290, width: 60, height: 12 }]
  }, fontOptions)
  const exported = await PDFDocument.load(bytes)
  const page = exported.getPage(0)
  assert.deepEqual(page.getCropBox(), { x: -230, y: 0, width: 860, height: 500 })
  const comments = page.node.Annots()
  assert.equal(comments.size(), 2)
  const pdfComments = comments.asArray().map(ref => exported.context.lookup(ref)).filter(annotation => annotation.get(PDFName.of('Subtype')).toString() === '/Text')
  assert.ok(pdfComments[0].lookup(PDFName.of('Rect')).get(0).asNumber() < 0)
  assert.ok(pdfComments[1].lookup(PDFName.of('Rect')).get(0).asNumber() > 400)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  const content = await (await reader.getPage(1)).getTextContent()
  assert.ok(content.items.some(item => item.str === 'Original paper text' && item.transform[4] === 140))
  assert.ok(content.items.some(item => item.str === 'Left observation.' && item.transform[4] < 0))
  assert.ok(content.items.some(item => item.str === 'Right observation.' && item.transform[4] > 400))
  await reader.destroy()
})

test('general comments attach to the paper title in side notes and PDF icons', async () => {
  const original = await PDFDocument.create()
  const paper = original.addPage([400, 500])
  original.registerFontkit(fontkit)
  const paperFont = await original.embedFont(fontOptions.regularFontBytes)
  paper.drawText('A Sample Paper on Research Practice', { x: 30, y: 420, size: 14, font: paperFont })
  const source = await original.save()
  const sourceReader = await pdfjsLib.getDocument({ data: new Uint8Array(source) }).promise
  const sourcePage = await sourceReader.getPage(1)
  const title = findPdfTitleRectangles((await sourcePage.getTextContent()).items, fontOptions.paperTitle, sourcePage.view)
  await sourceReader.destroy()
  assert.equal(title.length, 1)
  const note = { id: 'general', kind: 'comment', page: null, body: GENERAL_ASSESSMENT, createdAt: 1 }

  const withMargin = await PDFDocument.load(await createCommentedPdf(source, [note], { general: title }, { ...fontOptions, appendix: false }))
  const marginIcon = withMargin.context.lookup(withMargin.getPage(0).node.Annots().get(0)).lookup(PDFName.of('Rect'))
  assert.ok(marginIcon.get(0).asNumber() < 0, 'the general note should use the title’s nearest margin')

  const withIcon = await PDFDocument.load(await createCommentedPdf(source, [note], { general: title }, { ...fontOptions, sideNotes: false, appendix: false }))
  const titleIcon = withIcon.context.lookup(withIcon.getPage(0).node.Annots().get(0)).lookup(PDFName.of('Rect'))
  assert.ok(titleIcon.get(0).asNumber() > title[0].x + title[0].width)
  assert.ok(Math.abs((titleIcon.get(1).asNumber() + titleIcon.get(3).asNumber()) / 2 - (title[0].y + title[0].height / 2)) < 1)
})

test('general margin heading is plain text and appendix link focuses its box', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const note = { id: 'general', kind: 'comment', page: null, body: GENERAL_ASSESSMENT, createdAt: 1 }
  const title = [{ x: 80, y: 420, width: 180, height: 20 }]
  const bytes = await createCommentedPdf(await original.save(), [note], { general: title }, fontOptions)
  const exported = await PDFDocument.load(bytes)
  const paper = exported.getPage(0)
  const appendix = exported.getPage(1)
  assert.equal(paper.node.Annots().size(), 1)
  assert.equal(exported.context.lookup(paper.node.Annots().get(0)).get(PDFName.of('Subtype')).toString(), '/Text')
  const links = appendix.node.Annots().asArray().map(ref => exported.context.lookup(ref)).filter(annotation => annotation.get(PDFName.of('Subtype')).toString() === '/Link')
  assert.equal(links.length, 1)
  const destination = links[0].lookup(PDFName.of('Dest'))
  assert.equal(destination.get(0).toString(), paper.ref.toString())
  assert.equal(destination.get(1).toString(), '/XYZ')
  assert.equal(destination.get(2).asNumber(), -214)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  for (const number of [1, 2]) {
    const links = (await (await reader.getPage(number)).getAnnotations()).filter(annotation => annotation.subtype === 'Link')
    assert.equal(links.length, number === 1 ? 0 : 1)
    if (number === 2) assert.equal(links[0].dest[2], -214)
  }
  await reader.destroy()
})

test('annotation box headings are plain text and every appendix entry focuses its box', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  original.addPage([400, 500])
  original.addPage([400, 500])
  const notes = [
    { id: 'general', kind: 'question', page: null, body: 'What is the contribution?', createdAt: 1 },
    { id: 'selected', kind: 'major', page: 2, quote: 'selected phrase', body: 'Explain this claim.', createdAt: 2 },
    { id: 'mark', kind: 'minor', page: 3, body: 'Check this region.', rect: { x: .2, y: .4, w: .03, h: .03 }, createdAt: 3 }
  ]
  const locations = {
    general: [{ x: 80, y: 420, width: 180, height: 20 }],
    selected: [{ x: 280, y: 200, width: 70, height: 12 }],
    mark: [{ x: 80, y: 280, width: 12, height: 12 }]
  }
  const bytes = await createCommentedPdf(await original.save(), notes, locations, { ...fontOptions, pdfComments: false })
  const exported = await PDFDocument.load(bytes)
  const expected = [0, 1, 2]
  const expectedBoxes = new Map()
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  for (let pageIndex = 0; pageIndex < 3; pageIndex++) {
    const links = exported.getPage(pageIndex).node.Annots()?.asArray().map(ref => exported.context.lookup(ref)).filter(annotation => annotation.get(PDFName.of('Subtype')).toString() === '/Link') || []
    assert.equal(links.length, 0)
    const content = await (await reader.getPage(pageIndex + 1)).getTextContent()
    const heading = content.items.find(item => item.str.startsWith(`${pageIndex + 1}. `))
    assert.ok(heading)
    expectedBoxes.set(exported.getPage(pageIndex).ref.toString(), { x: heading.transform[4] - 10, y: heading.transform[5] + 14 })
  }
  const appendixLinks = exported.getPages().slice(3).flatMap(page => page.node.Annots()?.asArray().map(ref => exported.context.lookup(ref)).filter(annotation => annotation.get(PDFName.of('Subtype')).toString() === '/Link') || [])
  assert.equal(appendixLinks.length, notes.length)
  assert.deepEqual(appendixLinks.map(link => link.lookup(PDFName.of('Dest')).get(0).toString()).sort(), expected.map(page => exported.getPage(page).ref.toString()).sort())
  for (const link of appendixLinks) {
    const destination = link.lookup(PDFName.of('Dest'))
    const box = expectedBoxes.get(destination.get(0).toString())
    assert.equal(destination.get(2).asNumber(), box.x)
    assert.equal(destination.get(3).asNumber(), box.y)
  }
  await reader.destroy()
})

test('paper-level questions and major comments draw connectors from the title', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const title = [{ x: 80, y: 420, width: 180, height: 20 }]
  const notes = [
    { id: 'question', kind: 'question', page: null, body: 'What is the main limitation?', createdAt: 1 },
    { id: 'major', kind: 'major', page: null, body: 'The evaluation needs work.', createdAt: 2 }
  ]
  const bytes = await createCommentedPdf(await original.save(), notes, { question: title, major: title }, { ...fontOptions, appendix: false, pdfComments: false })
  const exported = await PDFDocument.load(bytes)
  const links = exported.getPage(0).node.Annots()?.asArray() || []
  assert.equal(links.length, 0)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  const operators = await (await reader.getPage(1)).getOperatorList()
  const paths = operators.fnArray.flatMap((operation, index) => operation === pdfjsLib.OPS.constructPath ? [operators.argsArray[index][1]] : [])
  assert.ok(paths.some(points => points[0] === 80 && points[1] === 418 && points[4] === -9 && points[5] === 418), 'the leader line must start at the title')
  await reader.destroy()
})

test('paper-level notes underline every title line without shading it', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const source = await original.save()
  const note = { id: 'general', kind: 'comment', page: null, body: GENERAL_ASSESSMENT, createdAt: 1 }
  const title = { general: [{ x: 80, y: 420, width: 180, height: 20 }, { x: 90, y: 390, width: 150, height: 20 }] }
  const inlineBytes = await createCommentedPdf(source, [note], title, { ...fontOptions, sideNotes: false, pdfComments: false, appendix: false })
  const inlineReader = await pdfjsLib.getDocument({ data: new Uint8Array(inlineBytes) }).promise
  const inlineOperators = await (await inlineReader.getPage(1)).getOperatorList()
  const inlinePaths = inlineOperators.fnArray.flatMap((operation, index) => operation === pdfjsLib.OPS.constructPath ? [inlineOperators.argsArray[index][1]] : [])
  assert.ok(inlinePaths.some(points => points[0] === 80 && points[1] === 418 && points[4] === 260 && points[5] === 418))
  assert.ok(inlinePaths.some(points => points[0] === 90 && points[1] === 388 && points[4] === 240 && points[5] === 388))
  assert.ok(!inlineOperators.fnArray.includes(pdfjsLib.OPS.fill), 'the title should not receive a shaded highlight')
  await inlineReader.destroy()

  const marginBytes = await createCommentedPdf(source, [note], title, { ...fontOptions, appendix: false })
  const marginReader = await pdfjsLib.getDocument({ data: new Uint8Array(marginBytes) }).promise
  const marginOperators = await (await marginReader.getPage(1)).getOperatorList()
  const paths = marginOperators.fnArray.flatMap((operation, index) => operation === pdfjsLib.OPS.constructPath ? [marginOperators.argsArray[index][1]] : [])
  assert.ok(paths.some(points => points[0] === 90 && points[1] === 388 && points[4] === -9 && points[5] === 388), 'the title connector should remain')
  assert.ok(paths.some(points => points[0] === 80 && points[1] === 418 && points[4] === 260 && points[5] === 418))
  assert.ok(paths.some(points => points[0] === 90 && points[1] === 388 && points[4] === 240 && points[5] === 388))
  await marginReader.destroy()
})

test('PDF export still works without annotations', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const exported = await PDFDocument.load(await createCommentedPdf(await original.save(), [], {}, fontOptions))
  assert.equal(exported.getPageCount(), 2)
  assert.deepEqual(exported.getPage(0).getCropBox(), { x: -230, y: 0, width: 860, height: 500 })
  assert.deepEqual(exported.getPage(1).getCropBox(), { x: 0, y: 0, width: 860, height: 500 })
  assert.equal(exported.getPage(0).node.Annots()?.size() || 0, 0)
})

test('side note areas appear on every paper page even when a page has no annotations', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  original.addPage([400, 500])
  original.addPage([400, 500])
  const bytes = await createCommentedPdf(await original.save(), [
    { id: 'note', kind: 'comment', body: 'Check this.', page: 2, createdAt: 1 }
  ], { note: [{ x: 320, y: 200, width: 50, height: 12 }] }, { ...fontOptions, appendix: false })
  const exported = await PDFDocument.load(bytes)
  for (const page of exported.getPages()) {
    assert.deepEqual(page.getCropBox(), { x: -230, y: 0, width: 860, height: 500 })
    assert.deepEqual(page.getMediaBox(), { x: -230, y: 0, width: 860, height: 500 })
  }
  assert.equal(exported.getPage(0).node.Annots()?.size() || 0, 0)
  assert.equal(exported.getPage(2).node.Annots()?.size() || 0, 0)
})

test('appendix pages match the exported paper size', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  original.addPage([400, 500])
  const bytes = await createCommentedPdf(await original.save(), [
    { id: 'note', kind: 'comment', body: 'Check this.', page: 2, createdAt: 1 }
  ], { note: [{ x: 320, y: 200, width: 50, height: 12 }] }, fontOptions)
  const exported = await PDFDocument.load(bytes)
  const paperSize = exported.getPage(0).getSize()
  assert.equal(exported.getPageCount(), 3)
  for (const page of exported.getPages()) assert.deepEqual(page.getSize(), paperSize)
})

test('export settings can keep only yellow PDF comments without changing paper pages', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const bytes = await createCommentedPdf(await original.save(), [
    { id: 'note', kind: 'comment', body: 'Explain this.', quote: 'selected words', page: 1, createdAt: 1 }
  ], { note: [{ x: 40, y: 200, width: 75, height: 12 }] }, {
    ...fontOptions, sideNotes: false, appendix: false, highlights: false
  })
  const exported = await PDFDocument.load(bytes)
  assert.equal(exported.getPageCount(), 1)
  assert.deepEqual(exported.getPage(0).getCropBox(), { x: 0, y: 0, width: 400, height: 500 })
  const comment = exported.context.lookup(exported.getPage(0).node.Annots().get(0))
  assert.equal(comment.get(PDFName.of('Contents')).decodeText(), 'Explain this.\n\nPassage: “selected words”')
  assert.deepEqual(comment.lookup(PDFName.of('C')).asArray().map(value => value.asNumber()), [1, .84, .12])
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  const content = await (await reader.getPage(1)).getTextContent()
  assert.equal(content.items.length, 0)
  await reader.destroy()
})

test('export settings independently control side notes, colors, highlights, and PDF comments', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const note = { id: 'note', kind: 'major', body: 'Explain this.', page: 1, createdAt: 1 }
  const location = { note: [{ x: 40, y: 200, width: 75, height: 12 }] }
  const options = { ...fontOptions, appendix: false, pdfComments: false, colors: false, highlights: false }
  const bytes = await createCommentedPdf(await original.save(), [note], location, options)
  const exported = await PDFDocument.load(bytes)
  assert.equal(exported.getPageCount(), 1)
  assert.equal(exported.getPage(0).getCropBox().x, -230)
  assert.equal(exported.getPage(0).node.Annots()?.size() || 0, 0)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  const page = await reader.getPage(1)
  assert.match((await page.getTextContent()).items.map(item => item.str).join(' '), /Explain this\./)
  const operators = await page.getOperatorList()
  const colors = operators.fnArray.flatMap((operation, index) => operation === pdfjsLib.OPS.setFillRGBColor || operation === pdfjsLib.OPS.setStrokeRGBColor ? [Array.from(operators.argsArray[index])] : [])
  assert.ok(colors.some(color => color.length === 3 && color[0] === color[1] && color[1] === color[2]))
  assert.ok(colors.every(color => color.length !== 3 || color[0] === color[1] && color[1] === color[2]))
  await reader.destroy()

  const highlightBytes = await createCommentedPdf(await original.save(), [note], location, {
    ...options, sideNotes: false, highlights: true
  })
  const highlightReader = await pdfjsLib.getDocument({ data: new Uint8Array(highlightBytes) }).promise
  const highlightedPage = await highlightReader.getPage(1)
  const highlightOperators = await highlightedPage.getOperatorList()
  assert.equal(highlightedPage.view[0], 0)
  assert.ok(highlightOperators.fnArray.includes(pdfjsLib.OPS.constructPath))
  await highlightReader.destroy()
})

test('disabling every report layer leaves only the original paper pages', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const bytes = await createCommentedPdf(await original.save(), [
    { id: 'note', kind: 'question', body: 'Why?', page: 1, createdAt: 1 }
  ], { note: [{ x: 50, y: 220, width: 80, height: 12 }] }, {
    sideNotes: false, pdfComments: false, appendix: false, colors: false, highlights: false
  })
  const exported = await PDFDocument.load(bytes)
  assert.equal(exported.getPageCount(), 1)
  assert.deepEqual(exported.getPage(0).getCropBox(), { x: 0, y: 0, width: 400, height: 500 })
  assert.equal(exported.getPage(0).node.Annots()?.size() || 0, 0)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  assert.equal((await (await reader.getPage(1)).getTextContent()).items.length, 0)
  await reader.destroy()
})

test('PDF appendix includes a general comment without a selected passage', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const bytes = await createCommentedPdf(await original.save(), [{ id: 'general', kind: 'comment', page: null, body: 'Overall assessment of the paper.', createdAt: 1 }], {}, fontOptions)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  const content = await (await reader.getPage(2)).getTextContent()
  const appendix = content.items.map(item => item.str).join(' ')
  assert.match(appendix, /General comments/)
  assert.match(appendix, /Overall assessment of the paper/)
  await reader.destroy()
})

test('PDF appendix includes recommendation, paper summary, and general annotation', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const bytes = await createCommentedPdf(await original.save(), [{ id: 'general', kind: 'comment', page: null, body: 'The evaluation needs a stronger baseline.', createdAt: 1 }], {}, { ...fontOptions, paperSummary: 'The paper proposes a new review method.', overallRecommendation: 'major-revision' })
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  const content = await (await reader.getPage(2)).getTextContent()
  const appendix = content.items.map(item => item.str).join(' ')
  assert.match(appendix, /Overall recommendation/)
  assert.match(appendix, /Major revision/)
  assert.match(appendix, /Paper summary/)
  assert.match(appendix, /The paper proposes a new review method/)
  assert.match(appendix, /General comments/)
  assert.match(appendix, /The evaluation needs a stronger baseline/)
  await reader.destroy()
})

test('review appendix flows annotations through two columns on wide pages', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const notes = Array.from({ length: 8 }, (_, index) => ({
    id: `note-${index}`, kind: 'comment', page: null, body: `Column note ${index + 1}.`, createdAt: index
  }))
  const bytes = await createCommentedPdf(await original.save(), notes, {}, fontOptions)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  const appendix = await (await reader.getPage(2)).getTextContent()
  const noteItems = appendix.items.filter(item => /Column note \d+\./.test(item.str))
  assert.ok(noteItems.some(item => item.transform[4] < 430), 'first column should contain notes')
  assert.ok(noteItems.some(item => item.transform[4] > 430), 'second column should contain notes')
  assert.ok(noteItems.every(item => item.transform[4] >= 54 && item.transform[4] + item.width <= 806))
  await reader.destroy()
})

test('long appendix notes continue across columns and pages without clipping', async () => {
  const original = await PDFDocument.create()
  original.addPage([612, 792])
  const body = `${'Explain the evidence behind this claim. '.repeat(180)}Final check complete.`
  const bytes = await createCommentedPdf(await original.save(), [
    { id: 'long', kind: 'major', page: 1, body, createdAt: 1 }
  ], {}, { ...fontOptions, sideNotes: false })
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  assert.ok(reader.numPages >= 3)
  const xPositions = []
  let appendixText = ''
  for (let number = 2; number <= reader.numPages; number++) {
    const content = await (await reader.getPage(number)).getTextContent()
    for (const item of content.items) {
      if (!item.str) continue
      assert.ok(item.transform[4] >= 53.5, `Text exceeds left margin: ${item.str}`)
      assert.ok(item.transform[4] + item.width <= 558.5, `Text exceeds right margin: ${item.str}`)
      assert.ok(item.transform[5] >= 35 && item.transform[5] <= 746, `Text exceeds vertical margins: ${item.str}`)
      if (item.str.includes('Explain the evidence')) xPositions.push(item.transform[4])
    }
    appendixText += content.items.map(item => item.str).join(' ')
  }
  assert.ok(xPositions.some(x => x < 306))
  assert.ok(xPositions.some(x => x > 306))
  assert.match(appendixText.replace(/\s+/g, ' '), /Final check complete/)
  await reader.destroy()
})

test('long general comments stay within appendix margins', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const generalComments = `Overall assessment: ${'The evidence needs a clearer comparison and stronger explanation. '.repeat(180)}`
  const bytes = await createCommentedPdf(await original.save(), [{ id: 'general', kind: 'comment', page: null, body: generalComments, createdAt: 1 }], {}, { ...fontOptions, sideNotes: false })
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  assert.ok(reader.numPages >= 3)
  const exported = await PDFDocument.load(bytes)
  for (const page of exported.getPages()) assert.deepEqual(page.getSize(), { width: 400, height: 500 })
  for (let page = 2; page <= reader.numPages; page++) {
    const content = await (await reader.getPage(page)).getTextContent()
    for (const item of content.items) {
      if (!item.str) continue
      assert.ok(item.transform[4] >= 53.5, `Text exceeds left margin: ${item.str}`)
      assert.ok(item.transform[4] + item.width <= 346.5, `Text exceeds right margin: ${item.str}`)
      assert.ok(item.transform[5] >= 35 && item.transform[5] <= 454, `Text exceeds vertical margins: ${item.str}`)
    }
  }
  await reader.destroy()
})

test('long comments continue onto additional appendix pages', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const body = `${'Explain how this comparison was selected and checked. '.repeat(120)}Final recommendation: revise the evaluation.`
  const bytes = await createCommentedPdf(await original.save(), [
    { id: 'long', kind: 'major', body, quote: 'A long passage that describes the evaluation context. '.repeat(24), page: 1, createdAt: 1 }
  ], {}, { ...fontOptions, sideNotes: false })
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  assert.ok(reader.numPages >= 3)
  let appendix = ''
  for (let page = 2; page <= reader.numPages; page++) {
    const content = await (await reader.getPage(page)).getTextContent()
    appendix += content.items.map(item => item.str).join(' ')
    for (const item of content.items) {
      if (!item.str) continue
      assert.ok(item.transform[4] >= 53.5, `Text exceeds left margin: ${item.str}`)
      assert.ok(item.transform[4] + item.width <= 346.5, `Text exceeds right margin: ${item.str}`)
      assert.ok(item.transform[5] >= 35 && item.transform[5] <= 454, `Text exceeds vertical margins: ${item.str}`)
    }
  }
  assert.match(appendix, /CONTINUED/)
  assert.match(appendix.replace(/\s+/g, ' '), /Final recommendation: revise the evaluation/)
  await reader.destroy()
})

test('appendix follows review priority and identifies note locations', async () => {
  const original = await PDFDocument.create()
  original.addPage([400, 500])
  const kinds = ['question', 'typo', 'comment', 'minor', 'major', 'weakness', 'strength', 'highlight']
  const notes = kinds.map((kind, index) => ({ id: kind, kind, body: `${kind} observation`, page: 1, createdAt: index }))
  notes[0].quote = 'recieve the result'
  notes[1].rect = { x: .1, y: .1, w: 0, h: 0 }
  const bytes = await createCommentedPdf(await original.save(), notes, {}, fontOptions)
  const reader = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise
  let appendix = ''
  for (let page = 2; page <= reader.numPages; page++) {
    const content = await (await reader.getPage(page)).getTextContent()
    appendix += content.items.map(item => item.str).join(' ')
  }
  const headings = ['Strengths', 'Weaknesses', 'Major comments', 'Minor comments', 'General comments', 'Questions', 'Typos', 'Highlights']
  for (let index = 1; index < headings.length; index++) {
    assert.ok(appendix.indexOf(headings[index - 1]) < appendix.indexOf(headings[index]))
  }
  assert.match(appendix, /PAGE 01.*recieve the result/)
  assert.match(appendix, /PAGE 01.*UPPER LEFT/)
  await reader.destroy()
})
