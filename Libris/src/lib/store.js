// Chooses between the Neon database and the browser's localStorage.
// App and Reader call these helpers; they never talk to either backend directly.
import {
  addBookmark,
  addMark,
  deleteNovel,
  fetchBookmarks,
  fetchMarks,
  fetchNovels,
  fetchPreferences as fetchPreferencesDb,
  savePreferences as savePreferencesDb,
  fetchProgress,
  insertNovel,
  removeBookmark,
  removeMark,
  saveProgress,
  updateMarkNote,
  updateNovel as updateNovelDb,
} from './db'
import { cloudEnabled } from './neon'
import {
  loadAccount,
  loadBookmarks,
  loadLibrary,
  loadMarks,
  loadProgressMap,
  loadReaderSettings,
  loadSiteSettings,
  removeMarksFor,
  removeProgress,
  saveBookmarks,
  saveLibrary,
  saveMarks,
  saveProgress as saveLocalProgress,
  saveReaderSettings,
  saveSiteSettings,
  uid,
  DEFAULT_SETTINGS,
  DEFAULT_SITE_SETTINGS,
} from './storage'

export const usingCloud = cloudEnabled

export async function fetchLibrary() {
  return cloudEnabled ? fetchNovels() : loadLibrary()
}

export async function createNovel(draft) {
  if (cloudEnabled) return insertNovel(draft)

  const novel = { ...draft, id: uid(), createdAt: Date.now() }
  if (!saveLibrary([novel, ...loadLibrary()])) {
    const error = new Error('Local storage is full')
    error.code = 'local-full'
    throw error
  }
  return novel
}


export async function removeNovel(id) {
  if (cloudEnabled) {
    await deleteNovel(id)
    return
  }
  saveLibrary(loadLibrary().filter((novel) => novel.id !== id))
  removeProgress(id)
  removeMarksFor(id)
  saveBookmarks(loadBookmarks().filter((bookmark) => bookmark !== id))
}

export async function updateNovel(id, draft) {
  if (cloudEnabled) return updateNovelDb(id, draft)

  const list = loadLibrary()
  const index = list.findIndex((novel) => novel.id === id)
  if (index === -1) throw new Error('Novel not found')
  const updated = {
    ...list[index],
    title: draft.title,
    author: draft.author,
    description: draft.description,
    category: draft.category || 'Uncategorised',
    text: draft.text,
    chapterCount: draft.chapterCount,
    wordCount: draft.wordCount,
    ...(draft.coverUrl !== undefined ? { coverUrl: draft.coverUrl } : {}),
    ...(draft.coverPublicId !== undefined ? { coverPublicId: draft.coverPublicId } : {}),
  }
  const next = [...list]
  next[index] = updated
  saveLibrary(next)
  return updated
}

export async function fetchBookmarkIds() {
  if (!loadAccount()) return []
  return cloudEnabled ? fetchBookmarks() : loadBookmarks()
}

export async function setNovelBookmark(id, bookmarked) {
  if (!loadAccount()) return
  if (cloudEnabled) {
    if (bookmarked) await addBookmark(id)
    else await removeBookmark(id)
    return
  }
  const current = loadBookmarks()
  saveBookmarks(
    bookmarked ? [id, ...current.filter((bookmark) => bookmark !== id)] : current.filter((bookmark) => bookmark !== id),
  )
}

export async function fetchProgressMap() {
  return cloudEnabled ? fetchProgress() : loadProgressMap()
}

export async function persistProgress(id, progress) {
  if (cloudEnabled) {
    await saveProgress(id, progress)
    return
  }
  saveLocalProgress(id, progress)
}

function sortMarks(marks) {
  return [...marks].sort((a, b) => a.chapter - b.chapter || a.fraction - b.fraction)
}

export async function fetchNovelMarks(novelId) {
  return cloudEnabled ? fetchMarks(novelId) : sortMarks(loadMarks(novelId))
}

export async function createNovelMark(novelId, mark) {
  if (cloudEnabled) return addMark(novelId, mark)

  const stored = { ...mark, id: mark.id || uid() }
  saveMarks(novelId, sortMarks([...loadMarks(novelId), stored]))
  return stored
}

export async function removeNovelMark(novelId, markId) {
  if (cloudEnabled) {
    await removeMark(markId)
    return
  }
  saveMarks(
    novelId,
    loadMarks(novelId).filter((mark) => mark.id !== markId),
  )
}

export async function saveNovelMarkNote(novelId, markId, note) {
  if (cloudEnabled) {
    await updateMarkNote(markId, note)
    return
  }
  saveMarks(
    novelId,
    loadMarks(novelId).map((mark) => (mark.id === markId ? { ...mark, note } : mark)),
  )
}

export async function fetchPreferences() {
  if (cloudEnabled && loadAccount()) {
    try {
      const result = await fetchPreferencesDb()
      if (result) {
        return {
          siteSettings: { ...DEFAULT_SITE_SETTINGS, ...(result.siteSettings || {}) },
          readerSettings: { ...DEFAULT_SETTINGS, ...(result.readerSettings || {}) },
        }
      }
    } catch {
      // Fall back to local cache below.
    }
  }
  return { siteSettings: loadSiteSettings(), readerSettings: loadReaderSettings() }
}

export async function savePreferences(siteSettings, readerSettings) {
  if (!loadAccount()) return
  if (cloudEnabled) {
    await savePreferencesDb(siteSettings, readerSettings)
  }
  saveSiteSettings(siteSettings)
  saveReaderSettings(readerSettings)
}
