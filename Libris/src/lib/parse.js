// Splits uploaded text/markdown into chapters and paragraph blocks.

const KEYWORD_HEADING =
  /^(chapter|part|book|act|section|canto|prologue|epilogue|preface|foreword|introduction|afterword|interlude|appendix)\b/i

/**
 * Returns the chapter title if the line looks like a heading, otherwise null.
 */
export function headingOf(line) {
  const raw = line.trim()
  if (!raw || raw.length > 72) return null

  const markdown = /^#{1,2}\s+(.+)$/.exec(raw)
  if (markdown) return markdown[1].trim()

  if (!KEYWORD_HEADING.test(raw)) return null
  if (/[.,;]$/.test(raw)) return null
  if (raw.split(/\s+/).length > 7) return null

  return raw.replace(/\s+/g, ' ')
}

function toBlocks(lines) {
  const blocks = []
  let paragraph = []

  const flush = () => {
    if (paragraph.length) {
      blocks.push({ type: 'p', text: paragraph.join(' ') })
      paragraph = []
    }
  }

  for (const line of lines) {
    const trimmed = line.trim()

    if (!trimmed) {
      flush()
      continue
    }
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
      flush()
      blocks.push({ type: 'hr' })
      continue
    }
    if (/^>\s?/.test(trimmed)) {
      flush()
      blocks.push({ type: 'quote', text: trimmed.replace(/^>\s?/, '') })
      continue
    }
    paragraph.push(trimmed)
  }

  flush()
  return blocks
}

function splitLongBlock(block) {
  if (block.type !== 'p' || !block.text || block.text.length <= 8000) return [block]

  const sentences = block.text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [block.text]
  const parts = []
  let buffer = ''

  for (const sentence of sentences) {
    if (buffer && buffer.length + sentence.length > 8000) {
      parts.push({ type: 'p', text: buffer.trim() })
      buffer = ''
    }
    buffer += sentence
  }
  if (buffer.trim()) parts.push({ type: 'p', text: buffer.trim() })
  return parts
}

function chunkChapter(chapter) {
  const LIMIT = 12000
  const blocks = chapter.blocks.flatMap(splitLongBlock)
  const parts = []
  let current = []
  let size = 0

  for (const block of blocks) {
    const length = (block.text?.length || 0) + 200
    if (current.length && size + length > LIMIT) {
      parts.push(current)
      current = []
      size = 0
    }
    current.push(block)
    size += length
  }
  if (current.length) parts.push(current)

  if (parts.length <= 1) return [{ ...chapter, blocks }]
  return parts.map((blocks, index) => ({
    title: `Part ${index + 1} of ${parts.length}`,
    blocks,
  }))
}

export function countWords(text) {
  const trimmed = text.trim()
  return trimmed ? trimmed.split(/\s+/).length : 0
}

/**
 * @returns {{ chapters: { title: string, blocks: object[] }[], wordCount: number }}
 */
export function parseNovel(rawText) {
  const text = String(rawText ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')

  const segments = []
  let current = { title: null, lines: [] }

  for (const line of text.split('\n')) {
    const heading = headingOf(line)
    if (heading) {
      const hasContent = current.title !== null || current.lines.some((l) => l.trim())
      if (hasContent) segments.push(current)
      current = { title: heading, lines: [] }
    } else {
      current.lines.push(line)
    }
  }
  segments.push(current)

  const chapterCount = segments.length
  let chapters = segments
    .map((segment, index) => ({
      title:
        segment.title ||
        (chapterCount === 1 ? 'Full text' : `Section ${index + 1}`),
      blocks: toBlocks(segment.lines),
    }))
    .filter((chapter) => chapter.blocks.length > 0)

  if (chapters.length === 1) chapters = chunkChapter(chapters[0])

  if (!chapters.length) {
    chapters = [{ title: 'Text', blocks: [{ type: 'p', text: 'This file appears to be empty.' }] }]
  }

  return { chapters, wordCount: countWords(text) }
}
