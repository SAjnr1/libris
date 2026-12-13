// Turns an uploaded novel file into plain text. PDF and DOCX are unpacked in
// the browser, so the library, the reader and Neon only ever see text.

export const ACCEPTED_UPLOADS =
  '.txt,.text,.md,.markdown,.pdf,.docx,text/plain,text/markdown,application/pdf,' +
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024

const TEXT_EXT = ['.txt', '.text', '.md', '.markdown']
const LEGACY_DOC = '.doc'

export function uploadKind(name = '') {
  const lower = name.toLowerCase()
  if (TEXT_EXT.some((ext) => lower.endsWith(ext))) return 'text'
  if (lower.endsWith('.pdf')) return 'pdf'
  if (lower.endsWith('.docx')) return 'docx'
  if (lower.endsWith(LEGACY_DOC)) return 'legacy-doc'
  return 'unsupported'
}

export function unsupportedMessage(name = '') {
  if (uploadKind(name) === 'legacy-doc') {
    return 'Old Word .doc files are not supported — open it in Word and save it as .docx.'
  }
  return 'Only .txt, .md, .pdf and .docx files are supported.'
}

function tidy(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00ad\u200b]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function pdfLines(content) {
  const lines = []
  let line = ''
  for (const item of content.items || []) {
    if (typeof item.str !== 'string') continue
    line += item.str
    if (item.hasEOL) {
      lines.push(line.replace(/\s+$/, ''))
      line = ''
    } else if (item.str && !/\s$/.test(item.str)) {
      line += ' '
    }
  }
  if (line.trim()) lines.push(line.replace(/\s+$/, ''))
  return lines.map((text) => text.replace(/[ \t]{2,}/g, ' '))
}

async function pdfToText(file) {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const doc = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
  }).promise

  try {
    const pages = []
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number)
      const content = await page.getTextContent()
      // A page break reads as a paragraph break, so keep pages separated.
      pages.push(pdfLines(content).join('\n'))
      page.cleanup()
    }
    return pages.join('\n\n')
  } finally {
    await doc.destroy()
  }
}

async function docxToText(file) {
  const module = await import('mammoth')
  const mammoth = module.default ?? module
  const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
  return value
}

/**
 * Reads a supported upload and returns its plain text.
 * Throws an Error with a reader-friendly message when it cannot be read.
 */
export async function extractUploadText(file) {
  const kind = uploadKind(file.name)
  if (kind === 'unsupported' || kind === 'legacy-doc') throw new Error(unsupportedMessage(file.name))
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('That file is larger than 50 MB.')

  let text
  try {
    if (kind === 'pdf') text = await pdfToText(file)
    else if (kind === 'docx') text = await docxToText(file)
    else text = await file.text()
  } catch {
    throw new Error(
      kind === 'pdf'
        ? 'That PDF could not be read — it may be a scan of pages. Try a text-based PDF.'
        : `That ${kind.toUpperCase()} file could not be read.`,
    )
  }

  const clean = tidy(text)
  if (!clean) {
    throw new Error(
      kind === 'pdf'
        ? 'No text was found in that PDF — scanned pages need OCR first.'
        : 'That file appears to be empty.',
    )
  }
  return { text: clean, kind, fileName: file.name }
}
