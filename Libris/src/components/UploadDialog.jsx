import { useRef, useState } from 'react'
import { CATEGORIES, UNCATEGORIZED } from '../lib/categories'
import {
  ACCEPTED_UPLOADS,
  extractUploadText,
  MAX_UPLOAD_BYTES,
  unsupportedMessage,
  uploadKind,
} from '../lib/extract'
import { parseNovel } from '../lib/parse'
import { uploadCoverImage, deleteCoverImage } from '../lib/cloudinary'

const MAX_CHARS = 1500000

function titleFromFilename(name) {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export default function UploadDialog({ initial, onClose, onSubmit, heading = 'Publish a novel', submitLabel = 'Publish to library' }) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [author, setAuthor] = useState(initial?.author ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [category, setCategory] = useState(initial?.category ?? UNCATEGORIZED)
  const [text, setText] = useState(initial?.text ?? '')
  const [fileName, setFileName] = useState(initial?.fileName ?? '')
  const [coverFile, setCoverFile] = useState(null)
  const [coverPreview, setCoverPreview] = useState(initial?.coverUrl ?? '')
  const [removeCover, setRemoveCover] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [mode, setMode] = useState('file')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const inputRef = useRef(null)

  async function readFile(file) {
    if (!file) return
    const kind = uploadKind(file.name)
    if (kind === 'unsupported' || kind === 'legacy-doc') {
      setError(unsupportedMessage(file.name))
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('That file is larger than 50 MB. Split it into smaller parts.')
      return
    }

    setReading(true)
    try {
      const { text: content } = await extractUploadText(file)
      if (content.length > MAX_CHARS) {
        setError('That novel is longer than 1.5 million characters. Split it into smaller parts.')
        return
      }
      setError('')
      setText(content)
      setFileName(file.name)
      setTitle((current) => current || titleFromFilename(file.name))
    } catch (error) {
      setError(error.message)
    } finally {
      setReading(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return

    const cleanText = text.trim()
    const cleanTitle = title.trim()

    if (!cleanText) {
      setError('Add a file or paste the text of the novel first.')
      return
    }
    if (!cleanTitle) {
      setError('Give the novel a title.')
      return
    }

    const { chapters, wordCount } = parseNovel(cleanText)
    if (!wordCount) {
      setError('That text does not seem to contain any words.')
      return
    }

    setBusy(true)
    let coverUrl = initial?.coverUrl
    let coverPublicId = initial?.coverPublicId
    if (removeCover) {
      coverUrl = null
      coverPublicId = null
    } else if (coverFile) {
      setUploadingCover(true)
      try {
        const uploaded = await uploadCoverImage(coverFile)
        coverUrl = uploaded.secureUrl
        coverPublicId = uploaded.publicId
      } catch (error) {
        setError(error.message)
        setUploadingCover(false)
        setBusy(false)
        return
      }
      setUploadingCover(false)
    }
    const result = await onSubmit({
      title: cleanTitle,
      author: author.trim(),
      description: description.trim(),
      text: cleanText,
      category,
      chapterCount: chapters.length,
      wordCount,
      coverUrl,
      coverPublicId,
    })
    setBusy(false)

    if (result) {
      setError(result)
    } else {
      if (initial?.coverPublicId && (coverFile || removeCover)) {
        deleteCoverImage(initial.coverPublicId)
      }
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <h2 id="upload-title">{heading}</h2>
            <p className="muted">
              Upload a text, Markdown, PDF or Word file and it joins the library for anyone to read.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <form className="modal-body" onSubmit={handleSubmit}>
          <div
            className={`dropzone${dragging ? ' is-dragging' : ''}`}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              readFile(event.dataTransfer.files?.[0])
            }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click()
            }}
          >
            <span className="dropzone-icon" aria-hidden="true">
              ⇪
            </span>
            <strong>{fileName || (reading ? 'Reading the file…' : 'Drop a .txt, .md, .pdf or .docx file here')}</strong>
            <span className="muted">
              {fileName
                ? 'Click to replace the file'
                : 'PDF and Word files are converted to text — up to 50 MB'}
            </span>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_UPLOADS}
              hidden
              onChange={(event) => readFile(event.target.files?.[0])}
            />
          </div>

          <label className="field">
            <span>Cover image (optional)</span>
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) return
                setCoverFile(file)
                setCoverPreview(URL.createObjectURL(file))
                setRemoveCover(false)
              }}
            />
            {coverPreview && (
              <img
                src={coverPreview}
                alt="Cover preview"
                style={{ width: '96px', height: '130px', objectFit: 'cover', borderRadius: '8px', marginTop: '6px' }}
              />
            )}
            {(coverPreview || initial?.coverUrl) && !removeCover && (
              <button
                type="button"
                className="btn ghost"
                style={{ marginTop: '6px', alignSelf: 'flex-start' }}
                onClick={() => {
                  setCoverFile(null)
                  setCoverPreview('')
                  setRemoveCover(true)
                }}
              >
                Remove cover
              </button>
            )}
          </label>

          <div className="field-row">
            <label className="field">
              <span>Title</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="The Long Night"
                maxLength={120}
              />
            </label>
            <label className="field">
              <span>Author</span>
              <input
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                placeholder="Optional"
                maxLength={80}
              />
            </label>
          </div>

          <label className="field">
            <span>Category</span>
            <select
              className="select"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value={UNCATEGORIZED}>No category</option>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Blurb</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="A sentence or two readers will see on the shelf."
              rows={2}
              maxLength={280}
            />
          </label>

          <div className="mode-switch">
            <button
              type="button"
              className={mode === 'file' ? 'is-active' : ''}
              onClick={() => setMode('file')}
            >
              File upload
            </button>
            <button
              type="button"
              className={mode === 'paste' ? 'is-active' : ''}
              onClick={() => setMode('paste')}
            >
              Paste text
            </button>
          </div>

          {mode === 'paste' && (
            <label className="field">
              <span>Novel text</span>
              <textarea
                className="paste-area"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Paste the full text here. Chapter headings such as “Chapter 1” start new chapters."
                rows={8}
              />
            </label>
          )}

          {text && mode === 'file' && (
            <p className="muted small">
              {text.length.toLocaleString()} characters loaded — chapter headings are detected
              automatically.
            </p>
          )}

          {error && <p className="form-error">{error}</p>}

          <footer className="modal-actions">
            <button type="button" className="btn ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={busy || reading || uploadingCover}>
              {uploadingCover ? 'Uploading cover…' : busy ? 'Saving…' : submitLabel}
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}
