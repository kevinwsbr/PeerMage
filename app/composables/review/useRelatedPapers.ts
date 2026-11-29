import { ref } from 'vue'
import * as pdfjsLib from 'pdfjs-dist'
import type { RelatedPaper } from '../../features/review/types/domain.ts'

interface CrossrefAuthor { given?: string; family?: string }
interface CrossrefWork {
  title?: string[]
  author?: CrossrefAuthor[]
  published?: { 'date-parts'?: number[][] }
  issued?: { 'date-parts'?: number[][] }
  'container-title'?: string[]
  DOI?: string
}
interface PdfMetadataInfo { Title?: string; Author?: string }

export function useRelatedPapers() {
  const relatedPapers = ref<RelatedPaper[]>([])
  const relatedMode = ref<'doi' | 'title' | 'pdf'>('doi')
  const relatedQuery = ref('')
  const relatedResults = ref<RelatedPaper[]>([])
  const relatedLoading = ref(false)
  const relatedError = ref('')

  function crossrefPaper(work: CrossrefWork): RelatedPaper {
    const date = work.published?.['date-parts']?.[0] || work.issued?.['date-parts']?.[0]
    return {
      id: crypto.randomUUID(),
      title: work.title?.[0] || 'Untitled paper',
      authors: (work.author || []).map(author => [author.given, author.family].filter(Boolean).join(' ')).filter(Boolean).join(', '),
      ...(date?.[0] !== undefined ? { year: date[0] } : {}),
      venue: work['container-title']?.[0] || '',
      doi: work.DOI || '',
      url: work.DOI ? `https://doi.org/${work.DOI}` : '',
      source: 'Crossref'
    }
  }

  function sanitizeRelated(papers: unknown): RelatedPaper[] {
    if (!Array.isArray(papers)) return []
    return papers.filter((paper): paper is RelatedPaper => typeof paper?.id === 'string' && typeof paper.title === 'string').map(paper => {
      const doi = typeof paper.doi === 'string' && /^10\.\d{4,9}\/\S+$/i.test(paper.doi) ? paper.doi : ''
      return {
        id: paper.id,
        title: paper.title,
        authors: typeof paper.authors === 'string' ? paper.authors : '',
        year: Number.isInteger(paper.year) ? paper.year as number : null,
        venue: typeof paper.venue === 'string' ? paper.venue : '',
        doi,
        url: doi ? `https://doi.org/${encodeURIComponent(doi)}` : '',
        source: paper.source === 'Local PDF' ? 'Local PDF' : 'Crossref',
        fileName: typeof paper.fileName === 'string' ? paper.fileName : ''
      }
    })
  }

  function normalizeDoi(value: string): string {
    return value.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '')
  }

  async function lookupRelated() {
    const value = relatedQuery.value.trim()
    if (!value) return
    relatedLoading.value = true
    relatedError.value = ''
    relatedResults.value = []
    try {
      const doi = normalizeDoi(value)
      if (relatedMode.value === 'doi' && !/^10\.\d{4,9}\/\S+$/i.test(doi)) throw new Error('Enter a valid DOI, such as 10.1145/1234567.1234568.')
      const endpoint = relatedMode.value === 'doi'
        ? `https://api.crossref.org/works/${encodeURIComponent(doi)}`
        : `https://api.crossref.org/works?query.title=${encodeURIComponent(value)}&rows=5`
      const response = await fetch(endpoint)
      if (!response.ok) throw new Error(response.status === 404 ? 'No paper found for that DOI.' : 'The paper lookup failed. Try again.')
      const payload = await response.json()
      const works: CrossrefWork[] = relatedMode.value === 'doi' ? [payload.message] : payload.message.items
      relatedResults.value = works.map(crossrefPaper)
      if (!relatedResults.value.length) relatedError.value = 'No matching papers found.'
    } catch (cause) { relatedError.value = cause instanceof Error ? cause.message : 'The paper lookup failed.' }
    finally { relatedLoading.value = false }
  }

  function addRelated(paper: RelatedPaper) {
    if (relatedPapers.value.some(existing => paper.doi && existing.doi?.toLowerCase() === paper.doi.toLowerCase())) {
      relatedError.value = 'This paper is already in your list.'
      return
    }
    relatedPapers.value.push(paper)
    relatedResults.value = relatedResults.value.filter(result => result.id !== paper.id)
    relatedError.value = ''
  }

  async function addRelatedPdf(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    relatedLoading.value = true
    relatedError.value = ''
    try {
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) throw new Error('Choose a PDF file.')
      const document = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
      const metadata = await document.getMetadata().catch(() => null)
      const info = metadata?.info as PdfMetadataInfo | undefined
      const firstPage = await document.getPage(1)
      const content = await firstPage.getTextContent()
      const firstPageText = content.items.map(item => 'str' in item ? item.str : '').join(' ')
      const detectedDoi = firstPageText.match(/10\.\d{4,9}\/[._;()/:a-z0-9-]+/i)?.[0]?.replace(/[.,;]+$/, '') || ''
      const title = info?.Title?.trim() && !/^(untitled|microsoft word|document)$/i.test(info.Title.trim()) ? info.Title.trim() : file.name.replace(/\.pdf$/i, '')
      const paper: RelatedPaper = { id: crypto.randomUUID(), title, authors: info?.Author || '', year: null, venue: '', doi: detectedDoi, url: detectedDoi ? `https://doi.org/${detectedDoi}` : '', source: 'Local PDF', fileName: file.name }
      await document.destroy()
      addRelated(paper)
    } catch (cause) { relatedError.value = cause instanceof Error ? cause.message : 'This PDF could not be read.' }
    finally { relatedLoading.value = false; input.value = '' }
  }

  return { relatedPapers, relatedMode, relatedQuery, relatedResults, relatedLoading, relatedError, sanitizeRelated, lookupRelated, addRelated, addRelatedPdf }
}
